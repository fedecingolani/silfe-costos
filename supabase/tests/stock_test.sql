-- =====================================================================
-- Tests de stock (20261231000001_stock.sql y 20261231000002_rls_stock.sql):
-- fecha de inicio, entradas por remito y factura de compra con la
-- conversión congelada, producción con subgrupos, ventas, conteos,
-- ajustes, exclusión de facturas, anulaciones, inmutabilidad y permisos.
-- Corre con `supabase test db`. Todo se deshace al final.
-- =====================================================================

begin;
create extension if not exists pgtap with schema extensions;

select no_plan();

-- La base puede tener ya stock cargado: se arranca sin nada.
set local session_replication_role = replica;
delete from stock_documento_excluido where true;
delete from produccion_consumo where true;
delete from produccion where true;
delete from ajuste_stock where true;
delete from stock_configuracion where true;
set local session_replication_role = origin;

-- ----- Permisos ------------------------------------------------------------

select is(
  (select count(*)::int from pg_class where relrowsecurity and relnamespace = 'public'::regnamespace and relname in
    ('stock_configuracion', 'ajuste_stock', 'produccion', 'produccion_consumo', 'stock_documento_excluido', 'stock_entrada_compra')),
  6, 'Todas las tablas de stock tienen RLS'
);
select ok(not has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete'), 'anon sin acceso a ' || t)
from unnest(array['stock_configuracion', 'ajuste_stock', 'produccion', 'produccion_consumo', 'stock_documento_excluido',
  'stock_entrada_compra', 'v_receta_consumo', 'v_movimiento_stock', 'v_stock_saldo']) t;
select ok(not has_table_privilege('authenticated', 'public.stock_entrada_compra', 'insert, update, delete'),
  'Las entradas por compras no se escriben a mano');
select ok(not has_function_privilege('anon', 'public.registrar_produccion(date, uuid, numeric, text, jsonb)', 'execute'),
  'anon no registra producciones');
select ok(not has_function_privilege('anon', 'public.registrar_conteo_stock(date, text, text, jsonb)', 'execute'),
  'anon no registra conteos');

select set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);
set local role authenticated;

create temp table hoy as select (now() at time zone 'America/Argentina/Buenos_Aires')::date as f;

-- ----- Fixtures --------------------------------------------------------------

-- Soga: se compra por kg y se usa por metro (1 kg = 20 m), merma 10%.
insert into materia_prima (id, codigo, nombre, unidad_compra_id, unidad_uso_id, factor_conversion, merma_pct) values
  ('00000000-0000-4000-8000-0000005c0001', 'ST-SOGA', 'Soga stock test',
   (select id from unidad_medida where codigo = 'kg'), (select id from unidad_medida where codigo = 'm'), 20, 10),
  ('00000000-0000-4000-8000-0000005c0002', 'ST-HEBILLA', 'Hebilla stock test',
   (select id from unidad_medida where codigo = 'u'), (select id from unidad_medida where codigo = 'u'), 1, 0);
insert into producto (id, codigo, nombre, tipo, factor_venta) values
  ('00000000-0000-4000-8000-0000005a0001', 'ST-BOLSO', 'Bolso stock test', 'TERMINADO', 12),
  ('00000000-0000-4000-8000-0000005a0002', 'ST-CORREA', 'Correa stock test', 'SUBGRUPO', 1);
-- Correa: 1,8 m de soga (con 10% de merma: 2 m). Bolso: 2 correas y 3 hebillas (25% de merma de uso: 4).
insert into producto_componente (producto_id, tipo, materia_prima_id, subgrupo_id, cantidad, merma_pct, orden) values
  ('00000000-0000-4000-8000-0000005a0002', 'MATERIA_PRIMA', '00000000-0000-4000-8000-0000005c0001', null, 1.8, 0, 0),
  ('00000000-0000-4000-8000-0000005a0001', 'SUBGRUPO', null, '00000000-0000-4000-8000-0000005a0002', 2, 0, 0),
  ('00000000-0000-4000-8000-0000005a0001', 'MATERIA_PRIMA', '00000000-0000-4000-8000-0000005c0002', null, 3, 25, 1);
insert into proveedor (id, nombre) values ('00000000-0000-4000-8000-0000005b0001', 'Proveedor stock test');
-- El proveedor vende rollos de 5 kg.
insert into proveedor_articulo (id, proveedor_id, codigo, descripcion, unidad, factor_conversion, materia_prima_id) values
  ('00000000-0000-4000-8000-0000005d0001', '00000000-0000-4000-8000-0000005b0001', 'R5', 'Rollo de soga', 'rollo', 5,
   '00000000-0000-4000-8000-0000005c0001');
insert into cliente (id, razon_social) values ('00000000-0000-4000-8000-0000005e0001', 'Cliente stock test');

create function pg_temp.stock(p_codigo text) returns numeric language sql as
  $$ select round(stock, 4) from public.v_stock_saldo where codigo = p_codigo $$;

-- ----- Fecha de inicio -------------------------------------------------------

select throws_ok(
  $$insert into ajuste_stock (materia_prima_id, cantidad, concepto) values ('00000000-0000-4000-8000-0000005c0001', 1, 'x')$$,
  'ST002', null, 'Sin fecha de inicio no hay ajustes');
insert into stock_configuracion (fecha_inicio) select f - 10 from hoy;
select throws_ok(
  $$insert into ajuste_stock (materia_prima_id, cantidad, concepto, fecha)
    values ('00000000-0000-4000-8000-0000005c0001', 1, 'x', (select f - 11 from hoy))$$,
  'ST003', null, 'Un ajuste no es anterior al inicio');
select throws_ok(
  $$insert into ajuste_stock (materia_prima_id, cantidad, concepto, fecha)
    values ('00000000-0000-4000-8000-0000005c0001', 1, 'x', (select f + 1 from hoy))$$,
  'ST004', null, 'Un ajuste no es futuro');
select lives_ok($$update stock_configuracion set fecha_inicio = fecha_inicio - 1 where id$$,
  'Sin registros la fecha de inicio se cambia');
update stock_configuracion set fecha_inicio = fecha_inicio + 1 where id;

-- ----- Entradas por compras --------------------------------------------------

create temp table docs (clave text primary key, id uuid);

insert into docs select 'rc_viejo', guardar_remito_compra(null, jsonb_build_object('proveedor_id', '00000000-0000-4000-8000-0000005b0001',
  'punto_venta', 1, 'numero', 90001, 'fecha', (select f - 11 from hoy)),
  '[{"proveedor_articulo_id": "00000000-0000-4000-8000-0000005d0001", "cantidad": 7}]');
select recibir_remito_compra((select id from docs where clave = 'rc_viejo'));
select is(pg_temp.stock('ST-SOGA'), 0::numeric, 'Un remito anterior al inicio no cuenta');

insert into docs select 'rc', guardar_remito_compra(null, jsonb_build_object('proveedor_id', '00000000-0000-4000-8000-0000005b0001',
  'punto_venta', 1, 'numero', 90002, 'fecha', (select f - 5 from hoy)),
  '[{"proveedor_articulo_id": "00000000-0000-4000-8000-0000005d0001", "cantidad": 2}]');
select is(pg_temp.stock('ST-SOGA'), 0::numeric, 'Un remito en borrador no mueve stock');
select recibir_remito_compra((select id from docs where clave = 'rc'));
select is(pg_temp.stock('ST-SOGA'), 200::numeric, 'Recibir 2 rollos de 5 kg suma 200 m');

update proveedor_articulo set factor_conversion = 6 where id = '00000000-0000-4000-8000-0000005d0001';
update materia_prima set factor_conversion = 25 where id = '00000000-0000-4000-8000-0000005c0001';
select is(pg_temp.stock('ST-SOGA'), 200::numeric, 'Corregir los factores no cambia lo ya ingresado');
update proveedor_articulo set factor_conversion = 5 where id = '00000000-0000-4000-8000-0000005d0001';
update materia_prima set factor_conversion = 20 where id = '00000000-0000-4000-8000-0000005c0001';

-- Una factura con un renglón del remito y otro suelto: sólo suma el suelto.
insert into docs select 'fc', guardar_comprobante_compra(null, jsonb_build_object('proveedor_id', '00000000-0000-4000-8000-0000005b0001',
  'tipo', 'factura', 'letra', 'A', 'punto_venta', 1, 'numero', 90003, 'fecha', (select f - 4 from hoy)),
  jsonb_build_array(
    jsonb_build_object('proveedor_articulo_id', '00000000-0000-4000-8000-0000005d0001', 'cantidad', 2, 'precio_unitario', 10, 'alicuota_iva', 21,
      'remito_compra_item_id', (select i.id from remito_compra_item i where i.remito_compra_id = (select id from docs where clave = 'rc'))),
    jsonb_build_object('proveedor_articulo_id', '00000000-0000-4000-8000-0000005d0001', 'cantidad', 1, 'precio_unitario', 10, 'alicuota_iva', 21),
    jsonb_build_object('descripcion', 'Flete', 'cantidad', 1, 'precio_unitario', 5, 'alicuota_iva', 21)
  ), '[]');
select is(pg_temp.stock('ST-SOGA'), 200::numeric, 'Una factura en borrador no mueve stock');
select confirmar_comprobante_compra((select id from docs where clave = 'fc'));
select is(pg_temp.stock('ST-SOGA'), 300::numeric, 'Al confirmar suma sólo el renglón sin remito');

insert into docs select 'nc', guardar_comprobante_compra(null, jsonb_build_object('proveedor_id', '00000000-0000-4000-8000-0000005b0001',
  'tipo', 'nota_credito', 'letra', 'A', 'punto_venta', 1, 'numero', 90004, 'fecha', (select f - 3 from hoy)),
  '[{"proveedor_articulo_id": "00000000-0000-4000-8000-0000005d0001", "cantidad": 1, "precio_unitario": 10, "alicuota_iva": 21}]', '[]');
select confirmar_comprobante_compra((select id from docs where clave = 'nc'));
select is(pg_temp.stock('ST-SOGA'), 300::numeric, 'Una nota de crédito no mueve stock');

insert into stock_documento_excluido (comprobante_compra_id) select id from docs where clave = 'fc';
select is(pg_temp.stock('ST-SOGA'), 200::numeric, 'Una factura marcada como "va por remito" no suma');
delete from stock_documento_excluido where comprobante_compra_id = (select id from docs where clave = 'fc');
select is(pg_temp.stock('ST-SOGA'), 300::numeric, 'Al sacar la marca vuelve a sumar');

-- ----- Receta y producción ---------------------------------------------------

select results_eq(
  $$select codigo, round(cantidad, 4) from v_receta_consumo where producto_id = '00000000-0000-4000-8000-0000005a0001' order by orden$$,
  $$values ('ST-CORREA'::text, 2::numeric), ('ST-HEBILLA', 4)$$,
  'La receta usa componentes directos, con la merma del uso');
select is((select round(cantidad, 4) from v_receta_consumo where producto_id = '00000000-0000-4000-8000-0000005a0002'),
  2::numeric, 'La receta incluye la merma del material');

create temp table prod as select * from registrar_produccion((select f - 2 from hoy), '00000000-0000-4000-8000-0000005a0002', 50, null,
  '[{"tipo": "materia_prima", "articulo_id": "00000000-0000-4000-8000-0000005c0001", "cantidad": 105}]');
select is(pg_temp.stock('ST-SOGA'), 195::numeric, 'Producir 50 correas baja la soga realmente usada');
select is(pg_temp.stock('ST-CORREA'), 50::numeric, 'Producir un subgrupo suma su stock');
select is((select round(cantidad_receta, 4) from produccion_consumo where produccion_id = (select id from prod)), 100::numeric,
  'Guarda también lo que indicaba la receta');

create temp table prod2 as select * from registrar_produccion((select f - 1 from hoy), '00000000-0000-4000-8000-0000005a0001', 24, null,
  '[{"tipo": "producto", "articulo_id": "00000000-0000-4000-8000-0000005a0002", "cantidad": 48}]');
select is(pg_temp.stock('ST-BOLSO'), 24::numeric, 'Armar bolsos suma el terminado');
select is(pg_temp.stock('ST-CORREA'), 2::numeric, 'Armar bolsos descuenta las correas ya hechas');
select is(pg_temp.stock('ST-SOGA'), 195::numeric, 'Armar bolsos no vuelve a descontar la soga');
select is((select cantidad from produccion_consumo where produccion_id = (select id from prod2) and materia_prima_id is not null),
  0::numeric, 'Un componente de la receta que no se usó queda en cero');

update producto_componente set cantidad = 99 where producto_id = '00000000-0000-4000-8000-0000005a0002';
select is(pg_temp.stock('ST-SOGA'), 195::numeric, 'Cambiar la receta no altera lo producido');

select throws_ok($$select registrar_produccion((select f from hoy), '00000000-0000-4000-8000-0000005a0001', 1, null, '[]')$$,
  'ST009', null, 'Una producción consume algo');
select throws_ok($$select registrar_produccion((select f from hoy), '00000000-0000-4000-8000-0000005a0002', 1, null,
  '[{"tipo": "producto", "articulo_id": "00000000-0000-4000-8000-0000005a0002", "cantidad": 1}]')$$,
  'ST010', null, 'Un producto no se consume a sí mismo');
select throws_ok($$select registrar_produccion((select f from hoy), '00000000-0000-4000-8000-0000005a0002', 1, null,
  '[{"tipo": "producto", "articulo_id": "00000000-0000-4000-8000-0000005a0001", "cantidad": 1}]')$$,
  'ST010', null, 'Un terminado no es componente');
select throws_ok($$select registrar_produccion((select f from hoy), '00000000-0000-4000-8000-0000005a0001', 0, null,
  '[{"tipo": "materia_prima", "articulo_id": "00000000-0000-4000-8000-0000005c0002", "cantidad": 1}]')$$,
  '23514', null, 'La cantidad producida es mayor que cero');
select throws_ok($$insert into produccion (producto_id, cantidad) values ('00000000-0000-4000-8000-0000005a0001', 1)$$,
  'ST008', null, 'Una producción no se inserta a mano');
select throws_ok($$update produccion_consumo set cantidad = 1 where produccion_id = (select id from prod)$$,
  'ST005', null, 'El consumo no se modifica');
select throws_ok($$update produccion set cantidad = 1 where id = (select id from prod)$$,
  'ST005', null, 'Una producción no se modifica');
select throws_ok($$delete from produccion where id = (select id from prod)$$, 'ST006', null, 'Una producción no se borra');
select throws_ok($$update produccion set estado = 'anulado' where id = (select id from prod)$$,
  'ST007', null, 'Anular pide el motivo');

-- ----- Ventas ----------------------------------------------------------------

insert into punto_venta (numero, electronico, activo) values (99871, false, true);
insert into docs select 'rv', guardar_remito(null, jsonb_build_object('punto_venta', 99871,
  'cliente_id', '00000000-0000-4000-8000-0000005e0001', 'fecha', (select f from hoy), 'condicion_pago', 'cuenta_corriente'),
  '[{"producto_id": "00000000-0000-4000-8000-0000005a0001", "descripcion": "Bolso", "unidad": "doc", "cantidad": 1.5, "gravado": true, "alicuota_iva": 21},
    {"descripcion": "Libre", "cantidad": 3, "gravado": true, "alicuota_iva": 21}]');
select is(pg_temp.stock('ST-BOLSO'), 24::numeric, 'Un remito de venta en borrador no mueve stock');
select emitir_remito((select id from docs where clave = 'rv'));
select is(pg_temp.stock('ST-BOLSO'), 6::numeric, 'Emitir 1,5 docenas descuenta 18 bolsos');

update producto set factor_venta = 6 where id = '00000000-0000-4000-8000-0000005a0001';
select is(pg_temp.stock('ST-BOLSO'), 6::numeric, 'Cambiar la presentación no altera lo entregado');
update producto set factor_venta = 12 where id = '00000000-0000-4000-8000-0000005a0001';

update remito_item set cantidad = 3 where remito_id = (select id from docs where clave = 'rv') and producto_id is not null;
select is(pg_temp.stock('ST-BOLSO'), -12::numeric, 'Editar un remito emitido corrige el stock, que puede quedar negativo');
select anular_remito((select id from docs where clave = 'rv'));
select is(pg_temp.stock('ST-BOLSO'), 24::numeric, 'Anular el remito devuelve el stock');

-- Factura autorizada: se arma con los triggers apagados, que exigen ARCA.
reset role;
set local session_replication_role = replica;
insert into comprobante (id, punto_venta, estado, clase, letra, tipo_arca, numero, fecha, fecha_vencimiento_pago, cliente_id, ambiente)
select v.id::uuid, 99871, 'autorizado', v.clase, 'B', v.tipo, v.numero, f, f, '00000000-0000-4000-8000-0000005e0001', v.ambiente
from hoy, (values
  ('00000000-0000-4000-8000-0000005f0001', 'factura', 6, 90001, 'produccion'),
  ('00000000-0000-4000-8000-0000005f0002', 'factura', 6, 90002, 'homologacion'),
  ('00000000-0000-4000-8000-0000005f0003', 'nota_credito', 8, 90003, 'produccion')) v(id, clase, tipo, numero, ambiente);
insert into comprobante_item (comprobante_id, producto_id, descripcion, cantidad, alicuota_iva, factor_stock)
select c.id, '00000000-0000-4000-8000-0000005a0001', 'Bolso', 1, 21, 12
from comprobante c where c.punto_venta = 99871;
set local session_replication_role = origin;
set local role authenticated;
select is(pg_temp.stock('ST-BOLSO'), 12::numeric,
  'Una factura de producción sin remito descuenta; la de homologación y la nota de crédito, no');
insert into stock_documento_excluido (comprobante_id) values ('00000000-0000-4000-8000-0000005f0001');
select is(pg_temp.stock('ST-BOLSO'), 24::numeric, 'Una factura de venta marcada como "va por remito" no descuenta');

-- ----- Conteos y ajustes -----------------------------------------------------

select is(registrar_conteo_stock((select f from hoy), 'Conteo', null,
  '[{"tipo": "materia_prima", "articulo_id": "00000000-0000-4000-8000-0000005c0001", "cantidad": 180},
    {"tipo": "producto", "articulo_id": "00000000-0000-4000-8000-0000005a0002", "cantidad": 2}]'),
  1, 'El conteo sólo ajusta lo que no coincide');
select is(pg_temp.stock('ST-SOGA'), 180::numeric, 'El conteo deja el stock contado');
select is((select cantidad from ajuste_stock where materia_prima_id = '00000000-0000-4000-8000-0000005c0001'), -15::numeric,
  'El ajuste del conteo es la diferencia');
select throws_ok($$select registrar_conteo_stock((select f from hoy), 'Conteo', null, '[]')$$, 'ST011', null, 'Un conteo tiene renglones');
select throws_ok($$select registrar_conteo_stock((select f from hoy), 'Conteo', null,
  '[{"tipo": "producto", "articulo_id": "00000000-0000-4000-8000-0000005a0002", "cantidad": -1}]')$$,
  'ST011', null, 'No se cuenta en negativo');
select throws_ok($$insert into ajuste_stock (cantidad, concepto) values (1, 'x')$$, '23514', null, 'Un ajuste es de un artículo');
select throws_ok($$update stock_configuracion set fecha_inicio = fecha_inicio + 1 where id$$, 'ST001', null,
  'Con registros la fecha de inicio no cambia');

update producto set stock_minimo = 3 where id = '00000000-0000-4000-8000-0000005a0002';
select ok((select bajo_minimo from v_stock_saldo where codigo = 'ST-CORREA'), 'Avisa cuando está bajo el mínimo');
select ok(not (select bajo_minimo from v_stock_saldo where codigo = 'ST-HEBILLA'), 'Sin mínimo no avisa');

-- ----- Anulaciones -----------------------------------------------------------

update ajuste_stock set estado = 'anulado', motivo_anulacion = 'error' where materia_prima_id = '00000000-0000-4000-8000-0000005c0001';
select is(pg_temp.stock('ST-SOGA'), 195::numeric, 'Anular el ajuste lo revierte');
update produccion set estado = 'anulado', motivo_anulacion = 'error' where id = (select id from prod);
select is(pg_temp.stock('ST-SOGA'), 300::numeric, 'Anular una producción devuelve lo consumido');
select is(pg_temp.stock('ST-CORREA'), -48::numeric, 'y saca lo producido');
select anular_comprobante_compra((select id from docs where clave = 'fc'));
select is(pg_temp.stock('ST-SOGA'), 200::numeric, 'Anular la factura saca su entrada');
select anular_remito_compra((select id from docs where clave = 'rc'));
select is(pg_temp.stock('ST-SOGA'), 0::numeric, 'Anular el remito de compra saca su entrada');
select is(
  (select count(*)::int from (select tipo, articulo_id, sum(cantidad) s from v_movimiento_stock group by 1, 2) t
   join v_stock_saldo v using (tipo, articulo_id) where v.stock <> t.s),
  0, 'El saldo coincide con la suma de los movimientos');

select * from finish();
rollback;
