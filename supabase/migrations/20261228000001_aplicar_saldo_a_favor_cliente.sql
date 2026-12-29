-- =====================================================================
-- Aplicar a mano el saldo a favor de un cliente
--
-- aplicar_saldo_a_favor_cliente(p_comprobante_id): aplica el saldo a favor
-- del cliente (recibos emitidos y notas de crédito con algo sin imputar) a
-- una factura o nota de débito pendiente, con la misma regla que la
-- aplicación automática al autorizar (fn_comprobante_aplicar_creditos):
-- del crédito más viejo al más nuevo, hasta cubrir el débito o agotarlos.
-- Sirve para lo que quedó a favor después de emitir el débito (un recibo
-- sin imputar, por ejemplo). Es la equivalente de
-- aplicar_saldo_a_favor_compra (20261106000004).
--
-- Las imputaciones se marcan automatica = true: es la única forma de
-- imputar un recibo ya emitido (fn_imputacion_validar). No hay
-- "desaplicar": las de un recibo se deshacen anulándolo.
--
-- Errores (los anteriores, en 20261026000001 y 20261028000001):
--   CB007 debito_invalido       (no es factura o ND autorizada)
--   CB015 contado_invalido      (contado no consume saldo a favor)
--   CB023 sin_saldo_a_favor     (el cliente no tiene créditos disponibles)
--   CB024 debito_sin_saldo      (el débito ya está cancelado)
-- =====================================================================

create or replace function public.aplicar_saldo_a_favor_cliente(p_comprobante_id uuid)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deb record;
  v_restante numeric;
  v_importe numeric;
  v_aplicado numeric := 0;
  v_fila record;
begin
  select c.id, c.clase, c.estado, c.ambiente, c.cliente_id, c.condicion_pago, c.total into v_deb
  from public.comprobante c
  where c.id = p_comprobante_id;
  if not found or not public.fn_es_debito_cc(v_deb.clase, v_deb.estado, v_deb.ambiente) then
    raise exception 'Sólo se aplica saldo a favor a facturas y notas de débito autorizadas de producción o de puntos de venta no electrónicos.'
      using errcode = 'CB007', hint = 'debito_invalido';
  end if;
  if v_deb.condicion_pago <> 'cuenta_corriente' then
    raise exception 'Una factura de contado no consume saldo a favor.'
      using errcode = 'CB015', hint = 'contado_invalido';
  end if;

  -- El mismo candado que la aplicación al autorizar: serializa con ella.
  perform pg_advisory_xact_lock(hashtextextended('saldo_a_favor:' || v_deb.cliente_id::text, 0));

  v_restante := v_deb.total - public.fn_imputado_debito(v_deb.id, null, null);
  if v_restante <= 0 then
    raise exception 'El comprobante ya no tiene saldo pendiente.'
      using errcode = 'CB024', hint = 'debito_sin_saldo';
  end if;

  for v_fila in
    select f.recibo_id, f.nota_credito_id, f.disponible
    from public.v_cliente_saldo_a_favor f
    where f.cliente_id = v_deb.cliente_id
    order by f.fecha, f.creado_en, coalesce(f.recibo_id, f.nota_credito_id)
  loop
    exit when v_restante <= 0;
    v_importe := least(v_restante, v_fila.disponible);
    insert into public.imputacion (recibo_id, nota_credito_id, comprobante_id, importe, automatica)
    values (v_fila.recibo_id, v_fila.nota_credito_id, v_deb.id, v_importe, true);
    v_restante := v_restante - v_importe;
    v_aplicado := v_aplicado + v_importe;
  end loop;

  if v_aplicado = 0 then
    raise exception 'El cliente no tiene saldo a favor para aplicar.'
      using errcode = 'CB023', hint = 'sin_saldo_a_favor';
  end if;
  return v_aplicado;
end;
$$;

comment on function public.aplicar_saldo_a_favor_cliente(uuid) is
  'Aplica el saldo a favor del cliente (recibos y NC) a un débito pendiente de cuenta corriente, del crédito más viejo al más nuevo. Devuelve lo aplicado';

revoke execute on function public.aplicar_saldo_a_favor_cliente(uuid) from public, anon;
grant execute on function public.aplicar_saldo_a_favor_cliente(uuid) to authenticated;
