-- =====================================================================
-- Charoli Gestión - Versiones de las listas de precios
-- Una familia (ej. "Mayorista") agrupa las versiones de una lista. Cada
-- versión sigue siendo una lista inmutable: cambiar un precio, quitar un
-- artículo o agregar uno manual se guarda como la versión siguiente de la
-- misma familia, y los presupuestos, remitos y comprobantes siguen
-- apuntando a la versión exacta que usaron.
-- La vigente de cada familia es la de mayor número de versión.
-- La RLS y los permisos están en 20261130000002.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Familias
-- ---------------------------------------------------------------------

create table public.lista_precio_familia (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  creado_en   timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);

create unique index lista_precio_familia_nombre_key
  on public.lista_precio_familia (lower(btrim(nombre)));

comment on table public.lista_precio_familia is
  'Agrupa las versiones de una lista de precios. La vigente es la de mayor número de versión';
comment on column public.lista_precio_familia.nombre is
  'Nombre interno de la lista (ej. "Mayorista"), único sin distinguir mayúsculas';

-- ---------------------------------------------------------------------
-- Familia y número de versión de cada lista
-- ---------------------------------------------------------------------

alter table public.lista_precio
  add column familia_id uuid references public.lista_precio_familia(id) on delete restrict,
  add column version    int check (version >= 1);

-- Listas existentes: las que tienen el mismo nombre forman una familia,
-- con versiones en el orden en que se crearon.
insert into public.lista_precio_familia (nombre, creado_en, creado_por)
select distinct on (lower(btrim(l.nombre))) btrim(l.nombre), l.creado_en, l.creado_por
from public.lista_precio l
order by lower(btrim(l.nombre)), l.creado_en, l.id;

update public.lista_precio l
set familia_id = v.familia_id,
    version    = v.version
from (
  select l2.id,
         f.id as familia_id,
         row_number() over (partition by f.id order by l2.creado_en, l2.id)::int as version
  from public.lista_precio l2
  join public.lista_precio_familia f on lower(btrim(f.nombre)) = lower(btrim(l2.nombre))
) v
where v.id = l.id;

alter table public.lista_precio
  alter column familia_id set not null,
  alter column version    set not null,
  add constraint lista_precio_familia_version_key unique (familia_id, version);

comment on table public.lista_precio is
  'Versión de una lista de precios. Inmutable: para cambiarla se guarda la versión siguiente de su familia';
comment on column public.lista_precio.nombre is 'Nombre de la familia al guardar la versión';
comment on column public.lista_precio.familia_id is 'Familia a la que pertenece la versión';
comment on column public.lista_precio.version is 'Número de versión dentro de la familia: 1, 2, 3…';

-- ---------------------------------------------------------------------
-- Versión vigente de cada familia
-- ---------------------------------------------------------------------

create view public.v_lista_precio_vigente
with (security_invoker = true) as
select distinct on (l.familia_id)
  l.id,
  l.familia_id,
  f.nombre,
  l.version,
  l.titulo,
  l.notas,
  l.creado_en,
  l.creado_por
from public.lista_precio l
join public.lista_precio_familia f on f.id = l.familia_id
order by l.familia_id, l.version desc;

comment on view public.v_lista_precio_vigente is
  'Versión vigente (la de mayor número) de cada familia de listas de precios';

-- ---------------------------------------------------------------------
-- Guardado atómico de una versión
-- ---------------------------------------------------------------------

-- La firma cambia (se agrega la familia): se borra la anterior para que
-- no quede una vía que cree listas sin familia.
drop function public.crear_lista_precio(text, text, text, jsonb);

-- Sin p_familia_id crea una familia nueva llamada p_nombre y guarda su
-- versión 1; si ya hay una familia con ese nombre falla con LP001. Con
-- p_familia_id guarda la versión siguiente de esa familia (p_nombre se
-- ignora); si la familia no existe falla con LP002.
--
-- p_items es un arreglo de objetos con: orden (opcional, por defecto la
-- posición en el arreglo), es_repuesto, producto_id, codigo, descripcion,
-- presentacion, alicuota_iva (21 por defecto), precio_sugerido y
-- precio_final. Los datos de los ítems de producto se guardan tal como
-- llegan: son la foto que el usuario revisó y editó en pantalla.
--
-- security definer: los usuarios autenticados no tienen permiso de
-- insert sobre las tablas, así que esta función es la única vía para
-- crear una lista. Por eso search_path vacío y nombres calificados.
create function public.crear_lista_precio(
  p_familia_id uuid,
  p_nombre     text,
  p_titulo     text,
  p_notas      text,
  p_items      jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_familia_id  uuid;
  v_nombre      text;
  v_version     int;
  v_lista_id    uuid;
  v_item        jsonb;
  v_posicion    bigint;
  v_final       numeric;
  v_sugerido    numeric;
begin
  if p_familia_id is null and (p_nombre is null or btrim(p_nombre) = '') then
    raise exception 'La lista necesita un nombre';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La lista necesita al menos un ítem';
  end if;

  for v_item, v_posicion in
    select e.value, e.ordinality from jsonb_array_elements(p_items) with ordinality as e
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'El ítem % no es válido', v_posicion;
    end if;

    if coalesce(btrim(v_item ->> 'descripcion'), '') = '' then
      raise exception 'El ítem % necesita una descripción', v_posicion;
    end if;

    v_final := (v_item ->> 'precio_final')::numeric;
    if v_final is null or v_final < 0
       or v_final in ('NaN'::numeric, 'Infinity'::numeric) then
      raise exception 'El ítem % necesita un precio final mayor o igual a 0', v_posicion;
    end if;

    v_sugerido := (v_item ->> 'precio_sugerido')::numeric;
    if v_sugerido is not null
       and (v_sugerido < 0 or v_sugerido in ('NaN'::numeric, 'Infinity'::numeric)) then
      raise exception 'El ítem % tiene un precio sugerido inválido: tiene que ser un número mayor o igual a 0', v_posicion;
    end if;
  end loop;

  if p_familia_id is null then
    if exists (
      select 1 from public.lista_precio_familia f
      where lower(btrim(f.nombre)) = lower(btrim(p_nombre))
    ) then
      raise exception 'Ya hay una lista llamada "%"', btrim(p_nombre)
        using errcode = 'LP001',
              hint = 'Para cambiarla, guardá una versión nueva desde esa lista';
    end if;

    begin
      insert into public.lista_precio_familia (nombre)
      values (btrim(p_nombre))
      returning id, nombre into v_familia_id, v_nombre;
    exception when unique_violation then
      -- Otra sesión creó la misma familia entre el control y el insert.
      raise exception 'Ya hay una lista llamada "%"', btrim(p_nombre)
        using errcode = 'LP001',
              hint = 'Para cambiarla, guardá una versión nueva desde esa lista';
    end;
    v_version := 1;
  else
    -- El bloqueo de la familia serializa dos versiones guardadas a la vez:
    -- la segunda espera y toma el número siguiente.
    select f.id, f.nombre into v_familia_id, v_nombre
    from public.lista_precio_familia f
    where f.id = p_familia_id
    for update;

    if v_familia_id is null then
      raise exception 'La lista ya no existe' using errcode = 'LP002';
    end if;

    select coalesce(max(l.version), 0) + 1 into v_version
    from public.lista_precio l
    where l.familia_id = v_familia_id;
  end if;

  insert into public.lista_precio (familia_id, version, nombre, titulo, notas)
  values (v_familia_id, v_version, v_nombre, nullif(btrim(p_titulo), ''), nullif(btrim(p_notas), ''))
  returning id into v_lista_id;

  insert into public.lista_precio_item (
    lista_id, orden, es_repuesto, producto_id, codigo, descripcion,
    presentacion, alicuota_iva, precio_sugerido, precio_final
  )
  select
    v_lista_id,
    coalesce((e.value ->> 'orden')::int, e.ordinality::int),
    coalesce((e.value ->> 'es_repuesto')::boolean, false),
    (e.value ->> 'producto_id')::uuid,
    nullif(btrim(e.value ->> 'codigo'), ''),
    btrim(e.value ->> 'descripcion'),
    nullif(btrim(e.value ->> 'presentacion'), ''),
    coalesce((e.value ->> 'alicuota_iva')::numeric, 21),
    (e.value ->> 'precio_sugerido')::numeric,
    (e.value ->> 'precio_final')::numeric
  from jsonb_array_elements(p_items) with ordinality as e;

  return v_lista_id;
end;
$$;

comment on function public.crear_lista_precio(uuid, text, text, text, jsonb) is
  'Guarda una versión de una lista de precios (la 1 de una familia nueva, o la siguiente de una existente) con todos sus ítems en una sola transacción';
