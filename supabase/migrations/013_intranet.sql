-- Intranet del equipo: accesos del equipo y registro de actividad.
-- Ejecutar una vez en Supabase → SQL Editor (después de 010_equipo_global_funding.sql).

-- 1) Registro de actividad (bitácora). Solo se agregan filas: nadie puede editarlas ni borrarlas desde la web.
create table if not exists public.bitacora_intranet (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  email text,
  accion text not null,
  detalle text
);
create index if not exists bitacora_intranet_created_idx on public.bitacora_intranet (created_at desc);
alter table public.bitacora_intranet enable row level security;

drop policy if exists "equipo_lee_bitacora" on public.bitacora_intranet;
create policy "equipo_lee_bitacora" on public.bitacora_intranet
  for select to authenticated using (public.es_staff());
revoke all on public.bitacora_intranet from anon, authenticated;
grant select on public.bitacora_intranet to authenticated;

-- Se escribe solo con esta función: usuario, correo y hora los pone la base de datos.
create or replace function public.registrar_actividad(p_accion text, p_detalle text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_staff() then raise exception 'Sin acceso'; end if;
  insert into public.bitacora_intranet (user_id, email, accion, detalle)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), left(p_accion, 60), left(p_detalle, 500));
end $$;
revoke all on function public.registrar_actividad(text, text) from public, anon;
grant execute on function public.registrar_actividad(text, text) to authenticated;

-- 2) Equipo con acceso: lista con correo y último ingreso.
create or replace function public.equipo_listar()
returns table (user_id uuid, nombre text, email text, desde timestamptz, ultimo_ingreso timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_staff() then raise exception 'Sin acceso'; end if;
  return query
    select e.user_id, e.nombre, u.email::text, e.created_at, u.last_sign_in_at
    from public.equipo_global_funding e join auth.users u on u.id = e.user_id
    order by e.created_at;
end $$;
revoke all on function public.equipo_listar() from public, anon;
grant execute on function public.equipo_listar() to authenticated;

-- Dar acceso a un usuario que ya existe (creado en Supabase → Authentication → Users).
create or replace function public.equipo_dar_acceso(p_email text, p_nombre text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.es_staff() then raise exception 'Sin acceso'; end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'No existe un usuario con ese correo. Créalo primero en Supabase (Authentication → Users).'; end if;
  insert into public.equipo_global_funding (user_id, nombre) values (v_id, nullif(trim(p_nombre), ''))
  on conflict (user_id) do update set nombre = coalesce(excluded.nombre, public.equipo_global_funding.nombre);
  perform public.registrar_actividad('acceso_otorgado', lower(trim(p_email)));
end $$;
revoke all on function public.equipo_dar_acceso(text, text) from public, anon;
grant execute on function public.equipo_dar_acceso(text, text) to authenticated;

-- Retirar el acceso (no a uno mismo, para no quedarse sin nadie).
create or replace function public.equipo_retirar_acceso(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if not public.es_staff() then raise exception 'Sin acceso'; end if;
  if p_user_id = auth.uid() then raise exception 'No puedes retirarte el acceso a ti mismo'; end if;
  select email into v_email from auth.users where id = p_user_id;
  delete from public.equipo_global_funding where user_id = p_user_id;
  perform public.registrar_actividad('acceso_retirado', v_email);
end $$;
revoke all on function public.equipo_retirar_acceso(uuid) from public, anon;
grant execute on function public.equipo_retirar_acceso(uuid) to authenticated;
