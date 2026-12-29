-- =====================================================================
-- Tests de la aplicación a mano del saldo a favor de un cliente
-- (20261228000001_aplicar_saldo_a_favor_cliente.sql): recibos emitidos y
-- notas de crédito con algo sin imputar, a una factura que ya existía.
-- Corre con `supabase test db`. Todo se deshace al final.
-- =====================================================================

begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- ---------------------------------------------------------------------
-- Datos de prueba
-- ---------------------------------------------------------------------

insert into cliente (id, razon_social, condicion_iva) values
  ('ce000000-0000-4000-8000-000000000001', 'Saldo a favor 1', 'Responsable Inscripto'),
  ('ce000000-0000-4000-8000-000000000002', 'Saldo a favor 2', 'Responsable Inscripto');

insert into punto_venta (numero, nombre, electronico) values (9399, 'Interno saldo a favor', false);

select set_config(
  'request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}',
  true
);
insert into recibo_punto_venta (numero, nombre) values (29, 'Recibos saldo a favor');

set local role authenticated;

insert into cuenta_fondos (id, tipo, nombre)
values ('ce900000-0000-4000-8000-000000000001', 'caja', 'Caja saldo a favor ' || gen_random_uuid());

-- Comprobante X emitido (salvo p_emitir = false). La nota de crédito se
-- asocia a un período: no se imputa sola y queda entera a favor.
create function pg_temp.comprobante(
  p_id uuid, p_clase text, p_total numeric, p_fecha date, p_condicion text default 'cuenta_corriente',
  p_cliente uuid default 'ce000000-0000-4000-8000-000000000001', p_emitir boolean default true
)
returns void
language plpgsql
as $$
begin
  insert into comprobante (id, punto_venta, clase, letra, cliente_id, condicion_pago, neto, total, fecha,
    periodo_asoc_desde, periodo_asoc_hasta)
  values (p_id, 9399, p_clase, 'X', p_cliente, p_condicion, p_total, p_total, p_fecha,
    case when p_clase = 'nota_credito' then p_fecha end, case when p_clase = 'nota_credito' then p_fecha end);
  if p_emitir then
    perform autorizar_comprobante_interno(p_id);
  end if;
end;
$$;

-- Recibo en efectivo emitido, sin imputar.
create function pg_temp.recibo(
  p_id uuid, p_total numeric, p_fecha date, p_cliente uuid default 'ce000000-0000-4000-8000-000000000001'
)
returns void
language plpgsql
as $$
begin
  insert into recibo (id, punto_venta, cliente_id, fecha, total) values (p_id, 29, p_cliente, p_fecha, p_total);
  insert into recibo_medio (recibo_id, tipo, importe, cuenta_id)
  values (p_id, 'efectivo', p_total, 'ce900000-0000-4000-8000-000000000001');
  perform emitir_recibo(p_id);
end;
$$;

create function pg_temp.saldo(p_id uuid)
returns numeric
language sql
as $$ select saldo from v_comprobante_saldo where comprobante_id = p_id; $$;

create function pg_temp.a_favor(p_cliente uuid default 'ce000000-0000-4000-8000-000000000001')
returns numeric
language sql
as $$ select coalesce(sum(disponible), 0) from v_cliente_saldo_a_favor where cliente_id = p_cliente; $$;

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------

select has_function('public', 'aplicar_saldo_a_favor_cliente', array['uuid'], 'Existe aplicar_saldo_a_favor_cliente(uuid)');
select ok(
  has_function_privilege('authenticated', 'public.aplicar_saldo_a_favor_cliente(uuid)', 'execute'),
  'Un usuario con sesión la puede ejecutar'
);
select ok(
  not has_function_privilege('anon', 'public.aplicar_saldo_a_favor_cliente(uuid)', 'execute'),
  'Sin sesión, no'
);

-- ---------------------------------------------------------------------
-- La factura ya existía: el recibo y la nota de crédito quedan a favor
-- ---------------------------------------------------------------------

do $$ begin
  perform pg_temp.comprobante('ce100000-0000-4000-8000-000000000001', 'factura', 500, '2026-10-01');
end $$;

select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000001')$$,
  'CB023', null, 'Sin saldo a favor no hay nada que aplicar (CB023)'
);

-- El más nuevo se carga primero: manda la fecha, no el orden de carga.
do $$ begin
  perform pg_temp.comprobante('ce100000-0000-4000-8000-000000000002', 'nota_credito', 150, '2026-10-05');
  perform pg_temp.recibo('ce200000-0000-4000-8000-000000000001', 200, '2026-10-03');
  perform pg_temp.recibo('ce200000-0000-4000-8000-000000000002', 999, '2026-10-02', 'ce000000-0000-4000-8000-000000000002');
end $$;

select is(pg_temp.a_favor(), 350.00::numeric, 'Emitirlos no los imputa a la factura que ya existía');
select is(
  aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000001'), 350.00::numeric,
  'Aplica hasta agotar lo que hay a favor y devuelve lo aplicado'
);
select is(pg_temp.saldo('ce100000-0000-4000-8000-000000000001'), 150.00::numeric, 'El resto queda pendiente');
select is(pg_temp.a_favor(), 0::numeric, 'Y no queda nada a favor');
select results_eq(
  $$select coalesce(recibo_id, nota_credito_id), importe, automatica from imputacion
    where comprobante_id = 'ce100000-0000-4000-8000-000000000001' order by importe desc$$,
  $$values ('ce200000-0000-4000-8000-000000000001'::uuid, 200.00::numeric(14,2), true),
           ('ce100000-0000-4000-8000-000000000002'::uuid, 150.00::numeric(14,2), true)$$,
  'Imputa el recibo y la nota de crédito, como la aplicación automática'
);
select is(
  pg_temp.a_favor('ce000000-0000-4000-8000-000000000002'), 999.00::numeric,
  'No usa el recibo de otro cliente'
);

-- Sobra crédito: cubre la factura y el resto sigue a favor.
do $$ begin
  perform pg_temp.recibo('ce200000-0000-4000-8000-000000000004', 1000, '2026-10-07');
  perform pg_temp.recibo('ce200000-0000-4000-8000-000000000003', 100, '2026-10-06');
end $$;

select is(
  aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000001'), 150.00::numeric,
  'Aplica sólo hasta el saldo de la factura'
);
select is(pg_temp.saldo('ce100000-0000-4000-8000-000000000001'), 0::numeric, 'La factura queda cancelada');
select results_eq(
  $$select recibo_id, disponible from v_cliente_saldo_a_favor
    where cliente_id = 'ce000000-0000-4000-8000-000000000001'$$,
  $$values ('ce200000-0000-4000-8000-000000000004'::uuid, 950.00::numeric)$$,
  'Consume primero el recibo más viejo y lo que sobra del otro sigue a favor'
);
select is(
  (select saldo from v_cliente_saldo where cliente_id = 'ce000000-0000-4000-8000-000000000001'),
  -950.00::numeric,
  'El saldo neto del cliente es deuda menos lo que queda a favor'
);
select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000001')$$,
  'CB024', null, 'Una factura sin saldo pendiente no se aplica (CB024)'
);

-- ---------------------------------------------------------------------
-- Comprobantes que no admiten saldo a favor
-- ---------------------------------------------------------------------

do $$ begin
  perform pg_temp.comprobante('ce100000-0000-4000-8000-000000000003', 'factura', 40, '2026-10-08', 'contado');
  perform pg_temp.comprobante('ce100000-0000-4000-8000-000000000004', 'factura', 40, '2026-10-08', p_emitir => false);
end $$;

select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000003')$$,
  'CB015', null, 'Una factura de contado no consume saldo a favor (CB015)'
);
select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000004')$$,
  'CB007', null, 'Un borrador no es un débito (CB007)'
);
select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('ce100000-0000-4000-8000-000000000002')$$,
  'CB007', null, 'Una nota de crédito tampoco (CB007)'
);
select throws_ok(
  $$select aplicar_saldo_a_favor_cliente('00000000-0000-4000-8000-000000000000')$$,
  'CB007', null, 'Ni un comprobante inexistente (CB007)'
);
select is(pg_temp.a_favor(), 950.00::numeric, 'Los rechazos no consumen saldo a favor');

-- ---------------------------------------------------------------------
-- Deshacer: anular el recibo
-- ---------------------------------------------------------------------

select lives_ok(
  $$select anular_recibo('ce200000-0000-4000-8000-000000000001', 'Prueba')$$,
  'Un recibo aplicado a mano se puede anular'
);
select is(
  pg_temp.saldo('ce100000-0000-4000-8000-000000000001'), 200.00::numeric,
  'Y la factura vuelve a deber lo que ese recibo cubría'
);

select * from finish();
rollback;
