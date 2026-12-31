-- =====================================================================
-- Charoli Gestión - Stock de materias primas y productos
--
-- Los movimientos no se guardan: los calcula v_movimiento_stock a partir
-- de los documentos, así anular o editar uno corrige el stock solo. Un
-- movimiento positivo es una entrada. Fuentes:
--
--   remito_compra   +  materia prima  remito de compra recibido
--   factura_compra  +  materia prima  factura de compra confirmada, por los
--                                     renglones que no facturan un remito
--   produccion      +  producto       lo fabricado
--   consumo         -  materia prima  lo que usó una producción
--                      o producto     (materias primas y subgrupos)
--   remito_venta    -  producto       remito de venta emitido
--   factura_venta   -  producto       factura autorizada (producción o punto
--                                     de venta no electrónico), por los
--                                     ítems que no facturan un remito
--   ajuste          ±  los dos        ajustes y conteos
--
-- Las notas de crédito y débito no mueven stock (pueden ser sólo un
-- importe): una devolución física se carga como ajuste.
--
-- Fecha de inicio (stock_configuracion, una sola fila): los movimientos
-- anteriores no cuentan. Sin fila, el stock no empezó y no hay
-- movimientos. No cambia mientras haya ajustes o producciones vigentes.
--
-- Unidades: las materias primas van en su unidad de uso (la de las
-- recetas) y los productos en su unidad.
--   - Compras: cantidad × factor del artículo del proveedor × factor de la
--     materia prima. Se congela en stock_entrada_compra al recibir el
--     remito o confirmar la factura: corregir un factor después no cambia
--     lo ya ingresado.
--   - Ventas: cantidad × factor_stock, la presentación de venta del
--     producto (producto.factor_venta) copiada al ítem al guardarlo. Los
--     ítems anteriores a esta migración usan la del producto.
--
-- Factura y remito de la misma mercadería sin vincular: contarían dos
-- veces. stock_documento_excluido marca la factura cuya mercadería entra o
-- sale por remito; se pone y se saca en cualquier momento.
--
-- Producción: registrar_produccion guarda lo fabricado y lo consumido, que
-- queda congelado (cambiar la receta no lo altera). Producciones y ajustes
-- no se editan ni se borran: se anulan con motivo.
--
-- El stock negativo no se bloquea: se avisa en la pantalla.
--
-- Errores (SQLSTATE propio; el HINT repite el motivo en forma de clave):
--   ST001 inicio_bloqueado        (cambiar o borrar la fecha de inicio con
--                                  ajustes o producciones vigentes)
--   ST002 stock_sin_iniciar
--   ST003 fecha_anterior_al_inicio
--   ST004 fecha_futura
--   ST005 registro_inmutable      (cambiar un ajuste, una producción o su
--                                  consumo, salvo anular)
--   ST006 no_se_borra
--   ST007 motivo_requerido
--   ST008 transicion_invalida     (crear ya anulado, o una producción o un
--                                  consumo sin registrar_produccion)
--   ST009 produccion_sin_consumo
--   ST010 consumo_invalido        (el producto se consume a sí mismo, un
--                                  componente que no es un subgrupo, o
--                                  repetido)
--   ST011 conteo_invalido         (sin renglones, repetidos, negativos o
--                                  de un artículo que no existe)
--   ST012 producto_inactivo
-- =====================================================================

-- ----- Fecha de inicio ---------------------------------------------------

create table stock_configuracion (
  id              boolean primary key default true,
  fecha_inicio    date not null,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  constraint stock_configuracion_unica check (id)
);

comment on table stock_configuracion is
  'Una sola fila: desde cuándo se lleva stock. Los documentos con fecha anterior no cuentan';

create trigger trg_stock_configuracion_actualizado before update on stock_configuracion
  for each row execute function fn_set_actualizado_en();

-- ----- Stock mínimo ------------------------------------------------------

alter table materia_prima
  add column stock_minimo numeric(18,4),
  add constraint materia_prima_stock_minimo_check check (stock_minimo >= 0);
alter table producto
  add column stock_minimo numeric(18,4),
  add constraint producto_stock_minimo_check check (stock_minimo >= 0);

comment on column materia_prima.stock_minimo is
  'Stock mínimo, en la unidad de uso: por debajo se avisa. Vacío: sin aviso';
comment on column producto.stock_minimo is
  'Stock mínimo, en la unidad del producto: por debajo se avisa. Vacío: sin aviso';

-- ----- Ajustes y conteos -------------------------------------------------

create table ajuste_stock (
  id                uuid primary key default gen_random_uuid(),
  fecha             date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  materia_prima_id  uuid references materia_prima(id) on delete restrict,
  producto_id       uuid references producto(id) on delete restrict,
  cantidad          numeric(18,6) not null,
  cantidad_contada  numeric(18,6),
  concepto          text not null,
  observacion       text,
  estado            text not null default 'vigente',
  anulado_en        timestamptz,
  motivo_anulacion  text,
  creado_por        uuid default auth.uid(),
  creado_en         timestamptz not null default clock_timestamp(),
  constraint ajuste_stock_articulo_check check (num_nonnulls(materia_prima_id, producto_id) = 1),
  constraint ajuste_stock_cantidad_check check (cantidad <> 0),
  constraint ajuste_stock_contada_check check (cantidad_contada >= 0),
  constraint ajuste_stock_concepto_check check (btrim(concepto) <> ''),
  constraint ajuste_stock_estado_check check (estado in ('vigente', 'anulado')),
  constraint ajuste_stock_anulado_check check (
    (estado = 'anulado') = (anulado_en is not null)
    and (estado = 'vigente' or btrim(coalesce(motivo_anulacion, '')) <> '')
  )
);

comment on table ajuste_stock is
  'Ajustes manuales y conteos de stock. No se editan ni se borran: se anulan con motivo';
comment on column ajuste_stock.cantidad is 'Positiva: entrada. Negativa: salida. En la unidad de stock del artículo';
comment on column ajuste_stock.cantidad_contada is
  'En un conteo, lo que se contó; cantidad es la diferencia con el saldo de ese momento. Vacía en un ajuste común';

create index ajuste_stock_materia_prima_idx on ajuste_stock (materia_prima_id, fecha) where materia_prima_id is not null;
create index ajuste_stock_producto_idx on ajuste_stock (producto_id, fecha) where producto_id is not null;

-- ----- Producción --------------------------------------------------------

create table produccion (
  id                uuid primary key default gen_random_uuid(),
  numero            bigint generated always as identity,
  fecha             date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  producto_id       uuid not null references producto(id) on delete restrict,
  cantidad          numeric(14,4) not null,
  observacion       text,
  estado            text not null default 'vigente',
  anulado_en        timestamptz,
  motivo_anulacion  text,
  creado_por        uuid default auth.uid(),
  creado_en         timestamptz not null default clock_timestamp(),
  constraint produccion_numero_unico unique (numero),
  constraint produccion_cantidad_check check (cantidad > 0),
  constraint produccion_estado_check check (estado in ('vigente', 'anulado')),
  constraint produccion_anulado_check check (
    (estado = 'anulado') = (anulado_en is not null)
    and (estado = 'vigente' or btrim(coalesce(motivo_anulacion, '')) <> '')
  )
);

comment on table produccion is
  'Producciones registradas: qué producto o subgrupo se fabricó y cuánto. No se editan ni se borran: se anulan con motivo';
comment on column produccion.numero is 'Número interno, correlativo (puede tener saltos)';

create index produccion_producto_idx on produccion (producto_id, fecha);
create index produccion_fecha_idx on produccion (fecha desc);

create table produccion_consumo (
  id                uuid primary key default gen_random_uuid(),
  produccion_id     uuid not null references produccion(id) on delete cascade,
  orden             integer not null default 0,
  materia_prima_id  uuid references materia_prima(id) on delete restrict,
  producto_id       uuid references producto(id) on delete restrict,
  cantidad          numeric(18,6) not null,
  cantidad_receta   numeric(18,6),
  constraint produccion_consumo_articulo_check check (num_nonnulls(materia_prima_id, producto_id) = 1),
  constraint produccion_consumo_cantidad_check check (cantidad >= 0),
  constraint produccion_consumo_materia_unica unique (produccion_id, materia_prima_id),
  constraint produccion_consumo_producto_unico unique (produccion_id, producto_id)
);

comment on table produccion_consumo is
  'Lo que consumió cada producción: materias primas (en su unidad de uso) y subgrupos. Congelado al registrarla';
comment on column produccion_consumo.cantidad is 'Consumo real. Cero: estaba en la receta y no se usó';
comment on column produccion_consumo.cantidad_receta is
  'Lo que indicaba la receta al registrar, con mermas. Vacía: no estaba en la receta';

create index produccion_consumo_materia_idx on produccion_consumo (materia_prima_id) where materia_prima_id is not null;
create index produccion_consumo_producto_idx on produccion_consumo (producto_id) where producto_id is not null;

-- ----- Entradas por compras, ya convertidas ------------------------------

create table stock_entrada_compra (
  id                          uuid primary key default gen_random_uuid(),
  remito_compra_item_id       uuid unique references remito_compra_item(id) on delete cascade,
  comprobante_compra_item_id  uuid unique references comprobante_compra_item(id) on delete cascade,
  materia_prima_id            uuid not null references materia_prima(id) on delete restrict,
  cantidad                    numeric(24,6) not null,
  constraint stock_entrada_compra_origen_check check (num_nonnulls(remito_compra_item_id, comprobante_compra_item_id) = 1)
);

comment on table stock_entrada_compra is
  'Cantidad de cada renglón de compra en la unidad de uso de la materia prima, con los factores del momento de recibir o confirmar. La escriben los triggers';

create index stock_entrada_compra_materia_idx on stock_entrada_compra (materia_prima_id);

-- security definer: nadie escribe la tabla a mano, ni la app.
create or replace function public.fn_stock_remito_compra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stock_entrada_compra (remito_compra_item_id, materia_prima_id, cantidad)
  select i.id, i.materia_prima_id, i.cantidad * a.factor_conversion * mp.factor_conversion
  from public.remito_compra_item i
  join public.proveedor_articulo a on a.id = i.proveedor_articulo_id
  join public.materia_prima mp on mp.id = i.materia_prima_id
  where i.remito_compra_id = new.id
  on conflict (remito_compra_item_id) do nothing;
  return null;
end;
$$;

create trigger trg_stock_remito_compra after update of estado on remito_compra
  for each row when (old.estado = 'borrador' and new.estado = 'recibido')
  execute function public.fn_stock_remito_compra();

create or replace function public.fn_stock_factura_compra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stock_entrada_compra (comprobante_compra_item_id, materia_prima_id, cantidad)
  select i.id, i.materia_prima_id, i.cantidad * a.factor_conversion * mp.factor_conversion
  from public.comprobante_compra_item i
  join public.proveedor_articulo a on a.id = i.proveedor_articulo_id
  join public.materia_prima mp on mp.id = i.materia_prima_id
  where i.comprobante_compra_id = new.id
    and i.remito_compra_item_id is null
  on conflict (comprobante_compra_item_id) do nothing;
  return null;
end;
$$;

create trigger trg_stock_factura_compra after update of estado on comprobante_compra
  for each row when (new.tipo = 'factura' and old.estado = 'borrador' and new.estado = 'confirmado')
  execute function public.fn_stock_factura_compra();

-- Lo ya recibido y confirmado, con los factores de hoy: cuenta sólo si la
-- fecha de inicio que se elija lo alcanza.
insert into stock_entrada_compra (remito_compra_item_id, materia_prima_id, cantidad)
select i.id, i.materia_prima_id, i.cantidad * a.factor_conversion * mp.factor_conversion
from remito_compra_item i
join remito_compra r on r.id = i.remito_compra_id
join proveedor_articulo a on a.id = i.proveedor_articulo_id
join materia_prima mp on mp.id = i.materia_prima_id
where r.estado = 'recibido';

insert into stock_entrada_compra (comprobante_compra_item_id, materia_prima_id, cantidad)
select i.id, i.materia_prima_id, i.cantidad * a.factor_conversion * mp.factor_conversion
from comprobante_compra_item i
join comprobante_compra c on c.id = i.comprobante_compra_id
join proveedor_articulo a on a.id = i.proveedor_articulo_id
join materia_prima mp on mp.id = i.materia_prima_id
where c.tipo = 'factura' and c.estado = 'confirmado' and i.remito_compra_item_id is null;

-- ----- Presentación de venta en los ítems --------------------------------

alter table remito_item add column factor_stock numeric(18,6);
alter table comprobante_item add column factor_stock numeric(18,6);

comment on column remito_item.factor_stock is
  'Unidades de stock por unidad vendida (producto.factor_venta al guardar el ítem). Lo pone un trigger';
comment on column comprobante_item.factor_stock is
  'Unidades de stock por unidad vendida (producto.factor_venta al guardar el ítem). Lo pone un trigger';

create or replace function public.fn_stock_factor_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.factor_stock := (select p.factor_venta from public.producto p where p.id = new.producto_id);
  return new;
end;
$$;

create trigger trg_remito_item_factor_stock before insert or update of producto_id, factor_stock on remito_item
  for each row execute function public.fn_stock_factor_item();
create trigger trg_comprobante_item_factor_stock before insert or update of producto_id, factor_stock on comprobante_item
  for each row execute function public.fn_stock_factor_item();

-- ----- Facturas cuya mercadería va por remito ----------------------------

create table stock_documento_excluido (
  id                     uuid primary key default gen_random_uuid(),
  comprobante_id         uuid unique references comprobante(id) on delete cascade,
  comprobante_compra_id  uuid unique references comprobante_compra(id) on delete cascade,
  creado_por             uuid default auth.uid(),
  creado_en              timestamptz not null default now(),
  constraint stock_documento_excluido_check check (num_nonnulls(comprobante_id, comprobante_compra_id) = 1)
);

comment on table stock_documento_excluido is
  'Facturas que no mueven stock porque su mercadería entra o sale por un remito que no está vinculado';

-- ----- Validaciones ------------------------------------------------------

-- Fecha de un ajuste o de una producción. for share: la fecha de inicio no
-- cambia mientras se registra.
create or replace function public.fn_stock_validar_fecha(p_fecha date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_inicio date;
begin
  select c.fecha_inicio into v_inicio from public.stock_configuracion c where c.id for share;
  if not found then
    raise exception 'Todavía no se empezó a llevar stock: falta la fecha de inicio.'
      using errcode = 'ST002', hint = 'stock_sin_iniciar';
  end if;
  if p_fecha < v_inicio then
    raise exception 'La fecha es anterior al inicio del stock (%).', to_char(v_inicio, 'DD/MM/YYYY')
      using errcode = 'ST003', hint = 'fecha_anterior_al_inicio';
  end if;
  if p_fecha > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'La fecha no puede ser futura.'
      using errcode = 'ST004', hint = 'fecha_futura';
  end if;
end;
$$;

create or replace function public.fn_stock_configuracion_validar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.fecha_inicio = old.fecha_inicio then
    return new;
  end if;
  if exists (select 1 from public.ajuste_stock a where a.estado = 'vigente')
    or exists (select 1 from public.produccion p where p.estado = 'vigente')
  then
    raise exception 'Ya hay ajustes o producciones: la fecha de inicio no se puede cambiar.'
      using errcode = 'ST001', hint = 'inicio_bloqueado';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger trg_stock_configuracion_validar before update or delete on stock_configuracion
  for each row execute function public.fn_stock_configuracion_validar();

-- Ajustes y producciones: se crean vigentes y después sólo se anulan, con
-- motivo. La usan las dos tablas; una producción, además, nace sólo de
-- registrar_produccion (marca stock.registrando_produccion = id).
create or replace function public.fn_stock_registro_validar()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ignorar text[] := array['estado', 'anulado_en', 'motivo_anulacion'];
begin
  if tg_op = 'DELETE' then
    raise exception 'Los ajustes y las producciones no se borran: se anulan con un motivo.'
      using errcode = 'ST006', hint = 'no_se_borra';
  end if;

  if tg_op = 'INSERT' then
    if new.estado <> 'vigente' or new.anulado_en is not null or new.motivo_anulacion is not null then
      raise exception 'Un registro nuevo no puede nacer anulado.'
        using errcode = 'ST008', hint = 'transicion_invalida';
    end if;
    if tg_table_name = 'produccion'
      and coalesce(current_setting('stock.registrando_produccion', true), '') <> new.id::text
    then
      raise exception 'Una producción se registra sólo con registrar_produccion.'
        using errcode = 'ST008', hint = 'transicion_invalida';
    end if;
    perform public.fn_stock_validar_fecha(new.fecha);
    new.observacion := nullif(btrim(new.observacion), '');
    return new;
  end if;

  if old.estado = 'anulado'
    or new.estado <> 'anulado'
    or (to_jsonb(new) - v_ignorar) is distinct from (to_jsonb(old) - v_ignorar)
  then
    raise exception 'El registro no se modifica: sólo se anula, y uno anulado ya no cambia.'
      using errcode = 'ST005', hint = 'registro_inmutable';
  end if;
  if btrim(coalesce(new.motivo_anulacion, '')) = '' then
    raise exception 'El motivo de la anulación es obligatorio.'
      using errcode = 'ST007', hint = 'motivo_requerido';
  end if;
  new.motivo_anulacion := btrim(new.motivo_anulacion);
  new.anulado_en := now();
  return new;
end;
$$;

create trigger trg_ajuste_stock_validar before insert or update or delete on ajuste_stock
  for each row execute function public.fn_stock_registro_validar();
create trigger trg_produccion_validar before insert or update or delete on produccion
  for each row execute function public.fn_stock_registro_validar();

create or replace function public.fn_produccion_consumo_validar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'El consumo de una producción no se modifica.'
      using errcode = 'ST005', hint = 'registro_inmutable';
  end if;
  if coalesce(current_setting('stock.registrando_produccion', true), '') <> new.produccion_id::text then
    raise exception 'El consumo se registra sólo con registrar_produccion.'
      using errcode = 'ST008', hint = 'transicion_invalida';
  end if;
  return new;
end;
$$;

create trigger trg_produccion_consumo_validar before insert or update or delete on produccion_consumo
  for each row execute function public.fn_produccion_consumo_validar();

-- ----- Receta ------------------------------------------------------------

create view v_receta_consumo
with (security_invoker = true) as
select
  pc.producto_id,
  case when pc.materia_prima_id is not null then 'materia_prima' else 'producto' end as tipo,
  coalesce(pc.materia_prima_id, pc.subgrupo_id) as articulo_id,
  coalesce(mp.codigo, s.codigo) as codigo,
  coalesce(mp.nombre, s.nombre) as nombre,
  coalesce(um.codigo, us.codigo, 'u') as unidad,
  min(pc.orden) as orden,
  sum(pc.cantidad / (1 - pc.merma_pct / 100.0) / (1 - coalesce(mp.merma_pct, 0) / 100.0)) as cantidad
from producto_componente pc
left join materia_prima mp on mp.id = pc.materia_prima_id
left join unidad_medida um on um.id = mp.unidad_uso_id
left join producto s on s.id = pc.subgrupo_id
left join unidad_medida us on us.id = s.unidad_id
group by pc.producto_id, pc.materia_prima_id, pc.subgrupo_id, mp.id, s.id, um.id, us.id;

comment on view v_receta_consumo is
  'Lo que consume fabricar una unidad de cada producto: sus componentes directos (un subgrupo cuenta como subgrupo, no como sus materias primas), con la merma del uso y la del material';

-- ----- Movimientos y saldos ----------------------------------------------

create view v_movimiento_stock
with (security_invoker = true) as
with documentos as (
  select 'materia_prima'::text as tipo, e.materia_prima_id as articulo_id, r.fecha, r.recibido_en as creado_en,
         'remito_compra'::text as origen, r.id as origen_id,
         'Remito de compra ' || lpad(r.punto_venta::text, 5, '0') || '-' || lpad(r.numero::text, 8, '0')
           || ' · ' || p.nombre as descripcion,
         r.observaciones as observacion,
         sum(e.cantidad) as cantidad
  from stock_entrada_compra e
  join remito_compra_item i on i.id = e.remito_compra_item_id
  join remito_compra r on r.id = i.remito_compra_id
  join proveedor p on p.id = r.proveedor_id
  where r.estado = 'recibido'
  group by e.materia_prima_id, r.id, p.id
  union all
  select 'materia_prima', e.materia_prima_id, c.fecha, c.confirmado_en, 'factura_compra', c.id,
         'Factura de compra ' || c.letra || ' ' || lpad(c.punto_venta::text, 5, '0') || '-' || lpad(c.numero::text, 8, '0')
           || ' · ' || p.nombre,
         c.observaciones,
         sum(e.cantidad)
  from stock_entrada_compra e
  join comprobante_compra_item i on i.id = e.comprobante_compra_item_id
  join comprobante_compra c on c.id = i.comprobante_compra_id
  join proveedor p on p.id = c.proveedor_id
  where c.estado = 'confirmado'
    and not exists (select 1 from stock_documento_excluido x where x.comprobante_compra_id = c.id)
  group by e.materia_prima_id, c.id, p.id
  union all
  select 'producto', pr.producto_id, pr.fecha, pr.creado_en, 'produccion', pr.id,
         'Producción N° ' || pr.numero, pr.observacion, pr.cantidad
  from produccion pr
  where pr.estado = 'vigente'
  union all
  select case when pc.materia_prima_id is not null then 'materia_prima' else 'producto' end,
         coalesce(pc.materia_prima_id, pc.producto_id), pr.fecha, pr.creado_en, 'consumo', pr.id,
         'Producción N° ' || pr.numero || ' · ' || f.nombre, pr.observacion, -pc.cantidad
  from produccion_consumo pc
  join produccion pr on pr.id = pc.produccion_id
  join producto f on f.id = pr.producto_id
  where pr.estado = 'vigente' and pc.cantidad > 0
  union all
  select 'producto', i.producto_id, r.fecha, r.emitido_en, 'remito_venta', r.id,
         'Remito R-' || lpad(r.punto_venta::text, 5, '0') || '-' || lpad(r.numero::text, 8, '0')
           || ' · ' || cl.razon_social,
         r.observaciones,
         -sum(i.cantidad * coalesce(i.factor_stock, p.factor_venta))
  from remito_item i
  join remito r on r.id = i.remito_id
  join producto p on p.id = i.producto_id
  join cliente cl on cl.id = r.cliente_id
  where r.estado = 'emitido'
  group by i.producto_id, r.id, cl.id
  union all
  select 'producto', i.producto_id, c.fecha, coalesce(c.autorizado_en, c.creado_en), 'factura_venta', c.id,
         'Factura ' || c.letra || '-' || lpad(c.punto_venta::text, 5, '0') || '-' || lpad(c.numero::text, 8, '0')
           || ' · ' || cl.razon_social,
         c.observaciones,
         -sum(i.cantidad * coalesce(i.factor_stock, p.factor_venta))
  from comprobante_item i
  join comprobante c on c.id = i.comprobante_id
  join producto p on p.id = i.producto_id
  join cliente cl on cl.id = c.cliente_id
  where c.clase = 'factura'
    and c.estado = 'autorizado'
    and (c.ambiente is null or c.ambiente = 'produccion')
    and i.remito_item_id is null
    and not exists (select 1 from stock_documento_excluido x where x.comprobante_id = c.id)
  group by i.producto_id, c.id, cl.id
  union all
  select case when a.materia_prima_id is not null then 'materia_prima' else 'producto' end,
         coalesce(a.materia_prima_id, a.producto_id), a.fecha, a.creado_en, 'ajuste', a.id,
         a.concepto, a.observacion, a.cantidad
  from ajuste_stock a
  where a.estado = 'vigente'
)
select d.tipo, d.articulo_id, d.fecha, d.creado_en, d.origen, d.origen_id, d.descripcion, d.observacion,
       d.cantidad,
       greatest(d.cantidad, 0) as entrada,
       greatest(-d.cantidad, 0) as salida,
       sum(d.cantidad) over (
         partition by d.tipo, d.articulo_id order by d.fecha, d.creado_en, d.origen_id, d.origen
         rows between unbounded preceding and current row
       ) as saldo
from documentos d
join stock_configuracion cfg on d.fecha >= cfg.fecha_inicio;

comment on view v_movimiento_stock is
  'Movimientos de stock desde la fecha de inicio, con saldo acumulado por artículo (positivo = entrada). Materias primas en su unidad de uso; productos en su unidad';

create view v_stock_saldo
with (security_invoker = true) as
with saldos as (
  select m.tipo, m.articulo_id, sum(m.cantidad) as stock, max(m.fecha) as ultimo_movimiento
  from v_movimiento_stock m
  where m.fecha <= (now() at time zone 'America/Argentina/Buenos_Aires')::date
  group by m.tipo, m.articulo_id
), articulos as (
  select 'materia_prima'::text as tipo, mp.id as articulo_id, mp.codigo, mp.nombre, mp.categoria,
         null::text as tipo_producto, u.codigo as unidad, uc.codigo as unidad_compra, mp.factor_conversion,
         mp.stock_minimo, mp.activo
  from materia_prima mp
  join unidad_medida u on u.id = mp.unidad_uso_id
  join unidad_medida uc on uc.id = mp.unidad_compra_id
  union all
  select 'producto', p.id, p.codigo, p.nombre, null, p.tipo::text, coalesce(u.codigo, 'u'), null, null,
         p.stock_minimo, p.activo
  from producto p
  left join unidad_medida u on u.id = p.unidad_id
)
select a.*,
       coalesce(s.stock, 0) as stock,
       s.ultimo_movimiento,
       coalesce(coalesce(s.stock, 0) < a.stock_minimo, false) as bajo_minimo
from articulos a
left join saldos s on s.tipo = a.tipo and s.articulo_id = a.articulo_id;

comment on view v_stock_saldo is
  'Stock a hoy de cada materia prima (en su unidad de uso) y cada producto o subgrupo, con su mínimo';

-- ----- Registrar una producción ------------------------------------------

-- p_consumos: [{ tipo: 'materia_prima' | 'producto', articulo_id, cantidad }].
-- Un componente de la receta que no viene se guarda con consumo cero, para
-- que quede a la vista que no se usó.
create or replace function public.registrar_produccion(
  p_fecha date,
  p_producto_id uuid,
  p_cantidad numeric,
  p_observacion text,
  p_consumos jsonb
)
returns public.produccion
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_produccion public.produccion;
  v_activo boolean;
  v_nombre text;
begin
  select p.activo, p.nombre into v_activo, v_nombre from public.producto p where p.id = p_producto_id for share;
  if not v_activo then
    raise exception 'El producto "%" está inactivo.', v_nombre
      using errcode = 'ST012', hint = 'producto_inactivo';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(coalesce(p_consumos, '[]'::jsonb)) as e(c)
    where (e.c->>'cantidad')::numeric > 0
  ) then
    raise exception 'La producción no consume nada: cargá la receta del producto o agregá lo que se usó.'
      using errcode = 'ST009', hint = 'produccion_sin_consumo';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_consumos) as e(c)
    group by e.c->>'tipo', e.c->>'articulo_id'
    having count(*) > 1
  ) then
    raise exception 'Hay un componente repetido en el consumo.'
      using errcode = 'ST010', hint = 'consumo_invalido';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_consumos) as e(c)
    left join public.producto s on s.id = (e.c->>'articulo_id')::uuid
    where e.c->>'tipo' is distinct from 'materia_prima'
      and (e.c->>'tipo' is distinct from 'producto' or s.tipo is distinct from 'SUBGRUPO' or s.id = p_producto_id)
  ) then
    raise exception 'Una producción consume materias primas y otros subgrupos.'
      using errcode = 'ST010', hint = 'consumo_invalido';
  end if;

  perform set_config('stock.registrando_produccion', v_id::text, true);

  insert into public.produccion (id, fecha, producto_id, cantidad, observacion)
  values (v_id, p_fecha, p_producto_id, p_cantidad, p_observacion)
  returning * into v_produccion;

  insert into public.produccion_consumo (produccion_id, orden, materia_prima_id, producto_id, cantidad, cantidad_receta)
  select v_id,
         (row_number() over (order by r.orden nulls last, c.orden))::integer - 1,
         case when coalesce(c.tipo, r.tipo) = 'materia_prima' then coalesce(c.articulo_id, r.articulo_id) end,
         case when coalesce(c.tipo, r.tipo) = 'producto' then coalesce(c.articulo_id, r.articulo_id) end,
         coalesce(c.cantidad, 0),
         r.cantidad * p_cantidad
  from (
    select e.c->>'tipo' as tipo, (e.c->>'articulo_id')::uuid as articulo_id,
           coalesce((e.c->>'cantidad')::numeric, 0) as cantidad, e.orden
    from jsonb_array_elements(p_consumos) with ordinality as e(c, orden)
  ) c
  full join (
    select rc.* from public.v_receta_consumo rc where rc.producto_id = p_producto_id
  ) r on r.tipo = c.tipo and r.articulo_id = c.articulo_id;

  perform set_config('stock.registrando_produccion', '', true);
  return v_produccion;
end;
$$;

comment on function public.registrar_produccion(date, uuid, numeric, text, jsonb) is
  'Registra una producción con su consumo real y lo que indicaba la receta. Devuelve la producción';

-- ----- Registrar un conteo -----------------------------------------------

-- p_items: [{ tipo, articulo_id, cantidad }], la cantidad contada. Por cada
-- artículo cuyo saldo a esa fecha no coincide crea un ajuste por la
-- diferencia. Devuelve cuántos creó. El candado evita que dos conteos a la
-- vez ajusten la misma diferencia dos veces.
create or replace function public.registrar_conteo_stock(
  p_fecha date,
  p_concepto text,
  p_observacion text,
  p_items jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_creados integer;
begin
  perform pg_advisory_xact_lock(hashtext('stock.conteo'));
  perform public.fn_stock_validar_fecha(p_fecha);

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0
    or exists (
      select 1 from jsonb_array_elements(p_items) as e(c)
      group by e.c->>'tipo', e.c->>'articulo_id' having count(*) > 1
    )
    or exists (
      select 1 from jsonb_array_elements(p_items) as e(c)
      where coalesce((e.c->>'cantidad')::numeric, -1) < 0
        or not exists (
          select 1 from public.v_stock_saldo s
          where s.tipo = e.c->>'tipo' and s.articulo_id = (e.c->>'articulo_id')::uuid
        )
    )
  then
    raise exception 'El conteo no es válido: cada artículo va una sola vez, con una cantidad de cero o más.'
      using errcode = 'ST011', hint = 'conteo_invalido';
  end if;

  insert into public.ajuste_stock (fecha, materia_prima_id, producto_id, cantidad, cantidad_contada, concepto, observacion)
  select p_fecha,
         case when d.tipo = 'materia_prima' then d.articulo_id end,
         case when d.tipo = 'producto' then d.articulo_id end,
         d.diferencia, d.contada, p_concepto, p_observacion
  from (
    select c.tipo, c.articulo_id, c.contada,
           round(c.contada - coalesce((
             select sum(m.cantidad) from public.v_movimiento_stock m
             where m.tipo = c.tipo and m.articulo_id = c.articulo_id and m.fecha <= p_fecha
           ), 0), 6) as diferencia
    from (
      select e.c->>'tipo' as tipo, (e.c->>'articulo_id')::uuid as articulo_id,
             round((e.c->>'cantidad')::numeric, 6) as contada
      from jsonb_array_elements(p_items) as e(c)
    ) c
  ) d
  where d.diferencia <> 0;
  get diagnostics v_creados = row_count;
  return v_creados;
end;
$$;

comment on function public.registrar_conteo_stock(date, text, text, jsonb) is
  'Registra un conteo: crea un ajuste por la diferencia de cada artículo que no coincide. Devuelve cuántos creó';

-- ----- Permisos de funciones ---------------------------------------------

revoke execute on function public.fn_stock_remito_compra() from public, anon, authenticated;
revoke execute on function public.fn_stock_factura_compra() from public, anon, authenticated;
revoke execute on function public.fn_stock_factor_item() from public, anon, authenticated;
revoke execute on function public.fn_stock_configuracion_validar() from public, anon, authenticated;
revoke execute on function public.fn_stock_registro_validar() from public, anon, authenticated;
revoke execute on function public.fn_produccion_consumo_validar() from public, anon, authenticated;
-- La llaman el trigger y el conteo con el rol de quien escribe.
revoke execute on function public.fn_stock_validar_fecha(date) from public, anon;
revoke execute on function public.registrar_produccion(date, uuid, numeric, text, jsonb) from public, anon;
revoke execute on function public.registrar_conteo_stock(date, text, text, jsonb) from public, anon;
grant execute on function public.fn_stock_validar_fecha(date) to authenticated;
grant execute on function public.registrar_produccion(date, uuid, numeric, text, jsonb) to authenticated;
grant execute on function public.registrar_conteo_stock(date, text, text, jsonb) to authenticated;
