-- =====================================================================
-- Charoli Gestión - RLS de stock
-- Mismo patrón que el resto: acceso completo para authenticated y nada
-- para anon. Que ajustes y producciones no se editen ni se borren lo
-- imponen los triggers de 20261231000001_stock.sql. stock_entrada_compra
-- es de sólo lectura: la escriben los triggers (security definer).
-- =====================================================================

alter table public.stock_configuracion enable row level security;
create policy "stock_configuracion_select_autenticado" on public.stock_configuracion
  for select to authenticated using (true);
create policy "stock_configuracion_insert_autenticado" on public.stock_configuracion
  for insert to authenticated with check (true);
create policy "stock_configuracion_update_autenticado" on public.stock_configuracion
  for update to authenticated using (true) with check (true);
create policy "stock_configuracion_delete_autenticado" on public.stock_configuracion
  for delete to authenticated using (true);
revoke all on public.stock_configuracion from anon;
grant select, insert, update, delete on public.stock_configuracion to authenticated;

alter table public.ajuste_stock enable row level security;
create policy "ajuste_stock_select_autenticado" on public.ajuste_stock
  for select to authenticated using (true);
create policy "ajuste_stock_insert_autenticado" on public.ajuste_stock
  for insert to authenticated with check (true);
create policy "ajuste_stock_update_autenticado" on public.ajuste_stock
  for update to authenticated using (true) with check (true);
create policy "ajuste_stock_delete_autenticado" on public.ajuste_stock
  for delete to authenticated using (true);
revoke all on public.ajuste_stock from anon;
grant select, insert, update, delete on public.ajuste_stock to authenticated;

alter table public.produccion enable row level security;
create policy "produccion_select_autenticado" on public.produccion
  for select to authenticated using (true);
create policy "produccion_insert_autenticado" on public.produccion
  for insert to authenticated with check (true);
create policy "produccion_update_autenticado" on public.produccion
  for update to authenticated using (true) with check (true);
create policy "produccion_delete_autenticado" on public.produccion
  for delete to authenticated using (true);
revoke all on public.produccion from anon;
grant select, insert, update, delete on public.produccion to authenticated;

alter table public.produccion_consumo enable row level security;
create policy "produccion_consumo_select_autenticado" on public.produccion_consumo
  for select to authenticated using (true);
create policy "produccion_consumo_insert_autenticado" on public.produccion_consumo
  for insert to authenticated with check (true);
create policy "produccion_consumo_update_autenticado" on public.produccion_consumo
  for update to authenticated using (true) with check (true);
create policy "produccion_consumo_delete_autenticado" on public.produccion_consumo
  for delete to authenticated using (true);
revoke all on public.produccion_consumo from anon;
grant select, insert, update, delete on public.produccion_consumo to authenticated;

alter table public.stock_documento_excluido enable row level security;
create policy "stock_documento_excluido_select_autenticado" on public.stock_documento_excluido
  for select to authenticated using (true);
create policy "stock_documento_excluido_insert_autenticado" on public.stock_documento_excluido
  for insert to authenticated with check (true);
create policy "stock_documento_excluido_update_autenticado" on public.stock_documento_excluido
  for update to authenticated using (true) with check (true);
create policy "stock_documento_excluido_delete_autenticado" on public.stock_documento_excluido
  for delete to authenticated using (true);
revoke all on public.stock_documento_excluido from anon;
grant select, insert, update, delete on public.stock_documento_excluido to authenticated;

alter table public.stock_entrada_compra enable row level security;
create policy "stock_entrada_compra_select_autenticado" on public.stock_entrada_compra
  for select to authenticated using (true);
revoke all on public.stock_entrada_compra from anon, authenticated;
grant select on public.stock_entrada_compra to authenticated;

-- ----- Vistas ------------------------------------------------------------

revoke all on public.v_receta_consumo, public.v_movimiento_stock, public.v_stock_saldo from anon, authenticated;
grant select on public.v_receta_consumo, public.v_movimiento_stock, public.v_stock_saldo to authenticated;
