-- Enlace de Google Maps del lugar de entrega de un remito.
--
-- Se pega al cargar el remito (no se guarda en el cliente) y el PDF lo
-- imprime como un código QR, para que quien entrega lo abra con el teléfono.
-- Es opcional: sin enlace, el remito sale sin QR.

alter table remito
  add column ubicacion_url text,
  add constraint remito_ubicacion_url_valida
    check (ubicacion_url is null or (ubicacion_url ~* '^https?://[^[:space:]]+$' and char_length(ubicacion_url) <= 1000));

comment on column remito.ubicacion_url is
  'Enlace (http o https) a la ubicación de entrega, por ejemplo de Google Maps. El PDF lo imprime como QR. Vacío: sin QR';

-- ----- Guardar un remito -----------------------------------------------------

-- Igual que en 20261104000003, más ubicacion_url en p_remito (vacío: sin enlace).
create or replace function public.guardar_remito(
  p_id uuid,
  p_remito jsonb,
  p_items jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_estado text;
  v_fecha date := coalesce(
    (p_remito->>'fecha')::date,
    (now() at time zone 'America/Argentina/Buenos_Aires')::date
  );
begin
  if v_id is not null then
    select r.estado into v_estado
    from public.remito r
    where r.id = v_id
    for update;
    if not found then
      raise exception 'No se encontró el remito.'
        using errcode = 'RM004', hint = 'remito_inexistente';
    end if;
    if v_estado = 'anulado' then
      raise exception 'El remito está anulado: no se puede modificar.'
        using errcode = 'RM001', hint = 'remito_anulado_inmutable';
    end if;
    if exists (
      select 1
      from public.comprobante_item ci
      join public.remito_item ri on ri.id = ci.remito_item_id
      where ri.remito_id = v_id
    ) then
      raise exception 'El remito tiene cantidades facturadas: no se puede modificar. Borrá antes los borradores de factura que lo usan.'
        using errcode = 'RM008', hint = 'remito_facturado';
    end if;
  end if;

  if v_id is null then
    insert into public.remito (
      punto_venta, cliente_id, fecha, fecha_vencimiento_pago, condicion_pago, lista_precio_id, transporte_id,
      domicilio_entrega, ubicacion_url, observaciones, valor_declarado, neto, no_gravado, iva, total
    )
    values (
      (p_remito->>'punto_venta')::integer,
      (p_remito->>'cliente_id')::uuid,
      v_fecha,
      (p_remito->>'fecha_vencimiento_pago')::date,
      coalesce(p_remito->>'condicion_pago', 'cuenta_corriente'),
      (p_remito->>'lista_precio_id')::uuid,
      (p_remito->>'transporte_id')::uuid,
      p_remito->>'domicilio_entrega',
      nullif(btrim(p_remito->>'ubicacion_url'), ''),
      p_remito->>'observaciones',
      coalesce((p_remito->>'valor_declarado')::numeric, 0),
      coalesce((p_remito->>'neto')::numeric, 0),
      coalesce((p_remito->>'no_gravado')::numeric, 0),
      coalesce((p_remito->>'iva')::numeric, 0),
      coalesce((p_remito->>'total')::numeric, 0)
    )
    returning id into v_id;
  else
    update public.remito
    set punto_venta = (p_remito->>'punto_venta')::integer,
        cliente_id = (p_remito->>'cliente_id')::uuid,
        fecha = v_fecha,
        fecha_vencimiento_pago = (p_remito->>'fecha_vencimiento_pago')::date,
        condicion_pago = coalesce(p_remito->>'condicion_pago', 'cuenta_corriente'),
        lista_precio_id = (p_remito->>'lista_precio_id')::uuid,
        transporte_id = (p_remito->>'transporte_id')::uuid,
        domicilio_entrega = p_remito->>'domicilio_entrega',
        ubicacion_url = nullif(btrim(p_remito->>'ubicacion_url'), ''),
        observaciones = p_remito->>'observaciones',
        valor_declarado = coalesce((p_remito->>'valor_declarado')::numeric, 0),
        neto = coalesce((p_remito->>'neto')::numeric, 0),
        no_gravado = coalesce((p_remito->>'no_gravado')::numeric, 0),
        iva = coalesce((p_remito->>'iva')::numeric, 0),
        total = coalesce((p_remito->>'total')::numeric, 0)
    where id = v_id;

    delete from public.remito_item where remito_id = v_id;
  end if;

  insert into public.remito_item (
    remito_id, orden, producto_id, codigo, descripcion, observaciones, unidad, cantidad,
    precio_unitario, descuento_pct, gravado, alicuota_iva, importe, iva, bultos
  )
  select
    v_id,
    (e.orden - 1)::integer,
    (e.item->>'producto_id')::uuid,
    e.item->>'codigo',
    e.item->>'descripcion',
    e.item->>'observaciones',
    e.item->>'unidad',
    (e.item->>'cantidad')::numeric,
    coalesce((e.item->>'precio_unitario')::numeric, 0),
    coalesce((e.item->>'descuento_pct')::numeric, 0),
    coalesce((e.item->>'gravado')::boolean, true),
    (e.item->>'alicuota_iva')::numeric,
    coalesce((e.item->>'importe')::numeric, 0),
    coalesce((e.item->>'iva')::numeric, 0),
    coalesce((e.item->>'bultos')::integer, 0)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as e(item, orden);

  return v_id;
end;
$$;
