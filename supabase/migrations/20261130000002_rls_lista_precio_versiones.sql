-- =====================================================================
-- Charoli Gestión - RLS de las versiones de listas de precios
-- Igual que las listas: los usuarios autenticados sólo leen; las familias
-- y versiones se crean sólo con crear_lista_precio (security definer).
-- =====================================================================

alter table public.lista_precio_familia enable row level security;

create policy "lista_precio_familia_select_autenticado" on public.lista_precio_familia
  for select to authenticated using (true);

revoke all on public.lista_precio_familia from anon, authenticated;
grant select on public.lista_precio_familia to authenticated;

revoke all on public.v_lista_precio_vigente from anon;
revoke insert, update, delete on public.v_lista_precio_vigente from authenticated;
grant select on public.v_lista_precio_vigente to authenticated;

revoke execute on function public.crear_lista_precio(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.crear_lista_precio(uuid, text, text, text, jsonb) to authenticated;
