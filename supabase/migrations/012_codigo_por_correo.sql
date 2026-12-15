-- ============================================================================
-- 012 · Interruptor del código por correo
-- ============================================================================
-- Mientras no haya un correo propio (SMTP) configurado en Supabase, los códigos de 6 dígitos no llegan.
-- Con este interruptor en "false", las confirmaciones (actualizar datos, aceptar o abrir una inversión
-- mancomunada, cambios en una mancomunada) se hacen con el botón "Confirmar" del usuario ya
-- identificado con su contraseña, y la constancia queda con método "confirmacion_plataforma".
-- Cuando el correo esté listo, se vuelve a encender con:
--   update public.ajustes set valor = 'true', updated_at = now() where clave = 'codigo_por_correo';
-- (o desde Table Editor → ajustes). La plataforma lo detecta sola; no hay que publicar nada.

create table if not exists public.ajustes (
  clave text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon;
grant select, update on public.ajustes to authenticated;
drop policy if exists "equipo lee ajustes" on public.ajustes;
create policy "equipo lee ajustes" on public.ajustes for select to authenticated using (public.es_staff());
drop policy if exists "equipo cambia ajustes" on public.ajustes;
create policy "equipo cambia ajustes" on public.ajustes for update to authenticated using (public.es_staff()) with check (public.es_staff());

-- Apagado por ahora (sin SMTP propio).
insert into public.ajustes (clave, valor) values ('codigo_por_correo', 'false') on conflict (clave) do nothing;

-- true = se exige el código por correo (lo normal). Si falta el ajuste, se exige.
create or replace function public.codigo_por_correo_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (valor #>> '{}')::boolean from public.ajustes where clave = 'codigo_por_correo'), true);
$$;
revoke all on function public.codigo_por_correo_activo() from public;
grant execute on function public.codigo_por_correo_activo() to anon, authenticated;

-- Con el código apagado, basta con que el usuario haya iniciado sesión.
create or replace function public.codigo_verificado_reciente() returns jsonb
language sql stable set search_path = public as $$
  select case
    when not public.codigo_por_correo_activo() and auth.uid() is not null
      then jsonb_build_object('method', 'confirmacion_plataforma', 'timestamp', extract(epoch from now()))
    else (
      select a
      from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
      where a->>'method' in ('otp', 'magiclink')
        and to_timestamp((a->>'timestamp')::double precision) > now() - interval '15 minutes'
      order by (a->>'timestamp')::double precision desc
      limit 1)
  end;
$$;

create or replace function public.constancia_aceptacion() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'metodo', case when public.codigo_por_correo_activo() then 'codigo_correo' else 'confirmacion_plataforma' end,
    'email', auth.jwt()->>'email',
    'codigo_verificado_at', case when public.codigo_por_correo_activo()
      then to_timestamp((public.codigo_verificado_reciente()->>'timestamp')::double precision) end,
    'aceptado_at', now(),
    'sesion', auth.jwt()->>'session_id');
$$;
revoke all on function public.codigo_verificado_reciente(), public.constancia_aceptacion() from public, anon;
grant execute on function public.codigo_verificado_reciente(), public.constancia_aceptacion() to authenticated;
