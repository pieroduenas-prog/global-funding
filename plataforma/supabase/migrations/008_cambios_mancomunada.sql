-- Global Funding · Cambios en los datos de una inversión mancomunada.
-- Ejecutar una vez en Supabase (SQL Editor), después de 007_codigos_modalidad.sql.
--
-- Esquema (Piero, dic. 2026): un titular propone cambiar los datos propios de una mancomunada ya aceptada
-- (apoderado, moneda y montos, cuentas bancarias; nunca titulares, forma ni participación). Lo confirma con su
-- código. El cambio se aplica a la inversión recién cuando TODOS los titulares lo aceptaron con su propio código;
-- mientras tanto se mantienen los datos vigentes. Cualquier titular puede rechazarlo (queda sin efecto).
-- Cada cambio queda como anexo (antes / después y aceptaciones). Un solo cambio pendiente por inversión.

create table if not exists public.cuentas_cambios (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  created_at timestamptz not null default now(),
  propuesto_por uuid not null references auth.users(id),
  propuesto_por_nombre text,
  datos_anteriores jsonb not null,
  datos_nuevos jsonb not null,
  cambios jsonb not null default '[]'::jsonb,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aplicado', 'rechazado')),
  aceptaciones jsonb not null default '[]'::jsonb,
  aplicado_at timestamptz,
  rechazado_por uuid references auth.users(id),
  rechazado_por_nombre text,
  rechazado_at timestamptz
);
create unique index if not exists cuentas_cambios_un_pendiente on public.cuentas_cambios (cuenta_id) where estado = 'pendiente';

alter table public.cuentas_cambios enable row level security;
drop policy if exists "miembros_ven_cambios" on public.cuentas_cambios;
create policy "miembros_ven_cambios" on public.cuentas_cambios for select to authenticated using (public.es_miembro(cuenta_id));
drop policy if exists "staff_cambios" on public.cuentas_cambios;
create policy "staff_cambios" on public.cuentas_cambios for all to authenticated using (public.es_staff()) with check (public.es_staff());
revoke all on public.cuentas_cambios from anon;
grant select, insert, update, delete on public.cuentas_cambios to authenticated;
-- Los clientes no escriben directo: usan las funciones de abajo.

-- Datos que se pueden cambiar.
create or replace function public.dato_cuenta_cambiable(k text) returns boolean
language sql immutable as $$
  select k in ('tiene_apoderado', 'moneda_inversion', 'monto_pen', 'monto_usd', 'cuentas_bancarias') or k like 'apoderado\_%';
$$;

-- Aplica el cambio si todos los titulares ya lo aceptaron.
create or replace function public.aplicar_cambio_cuenta(p_cambio uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cb public.cuentas_cambios;
begin
  select * into cb from public.cuentas_cambios where id = p_cambio and estado = 'pendiente' for update;
  if not found then return; end if;
  if exists (
    select 1 from public.cuenta_titulares t
     where t.cuenta_id = cb.cuenta_id
       and (t.user_id is null or not exists (select 1 from jsonb_array_elements(cb.aceptaciones) a where a->>'user_id' = t.user_id::text))
  ) then return; end if;
  update public.cuentas set datos = cb.datos_nuevos where id = cb.cuenta_id;
  update public.cuentas_cambios set estado = 'aplicado', aplicado_at = now() where id = p_cambio;
end $$;

create or replace function public.proponer_cambio_cuenta(p_cuenta uuid, p_datos jsonb, p_cambios jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k public.cuentas;
  t public.cuenta_titulares;
  v_id uuid;
  v_nuevos jsonb;
begin
  if public.codigo_verificado_reciente() is null then raise exception 'Confirma el cambio con el código enviado a tu correo'; end if;
  select * into k from public.cuentas where id = p_cuenta;
  select * into t from public.cuenta_titulares where cuenta_id = p_cuenta and user_id = auth.uid();
  if k.id is null or t.id is null then raise exception 'No eres titular de esta inversión'; end if;
  if k.tipo <> 'mancomunada' or k.codigo is null then
    raise exception 'Solo se modifica una inversión mancomunada aceptada por todos sus titulares';
  end if;
  if exists (select 1 from public.cuentas_cambios where cuenta_id = p_cuenta and estado = 'pendiente') then
    raise exception 'Esta inversión ya tiene un cambio pendiente';
  end if;
  select coalesce((select jsonb_object_agg(key, value) from jsonb_each(k.datos) where not public.dato_cuenta_cambiable(key)), '{}'::jsonb)
      || coalesce((select jsonb_object_agg(key, value) from jsonb_each(coalesce(p_datos, '{}'::jsonb)) where public.dato_cuenta_cambiable(key)), '{}'::jsonb)
    into v_nuevos;
  insert into public.cuentas_cambios (cuenta_id, propuesto_por, propuesto_por_nombre, datos_anteriores, datos_nuevos, cambios, aceptaciones)
  values (p_cuenta, auth.uid(), t.nombre, k.datos, v_nuevos, coalesce(p_cambios, '[]'::jsonb),
          jsonb_build_array(public.constancia_aceptacion() || jsonb_build_object('user_id', auth.uid(), 'nombre', t.nombre)))
  returning id into v_id;
  perform public.aplicar_cambio_cuenta(v_id);
  return (select to_jsonb(x) from public.cuentas_cambios x where id = v_id);
end $$;

create or replace function public.aceptar_cambio_cuenta(p_cambio uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cb public.cuentas_cambios;
  t public.cuenta_titulares;
begin
  if public.codigo_verificado_reciente() is null then raise exception 'Confirma con el código enviado a tu correo'; end if;
  select * into cb from public.cuentas_cambios where id = p_cambio for update;
  select * into t from public.cuenta_titulares where cuenta_id = cb.cuenta_id and user_id = auth.uid();
  if cb.id is null or cb.estado <> 'pendiente' or t.id is null
     or exists (select 1 from jsonb_array_elements(cb.aceptaciones) a where a->>'user_id' = auth.uid()::text) then
    raise exception 'No tienes un cambio pendiente de aceptar';
  end if;
  update public.cuentas_cambios
     set aceptaciones = aceptaciones || jsonb_build_array(public.constancia_aceptacion() || jsonb_build_object('user_id', auth.uid(), 'nombre', t.nombre))
   where id = p_cambio;
  perform public.aplicar_cambio_cuenta(p_cambio);
  return (select to_jsonb(x) from public.cuentas_cambios x where id = p_cambio);
end $$;

create or replace function public.rechazar_cambio_cuenta(p_cambio uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cb public.cuentas_cambios;
  t public.cuenta_titulares;
begin
  select * into cb from public.cuentas_cambios where id = p_cambio for update;
  select * into t from public.cuenta_titulares where cuenta_id = cb.cuenta_id and user_id = auth.uid();
  if cb.id is null or cb.estado <> 'pendiente' or t.id is null then raise exception 'Este cambio ya no está pendiente'; end if;
  update public.cuentas_cambios set estado = 'rechazado', rechazado_por = auth.uid(), rechazado_por_nombre = t.nombre, rechazado_at = now()
   where id = p_cambio;
  return (select to_jsonb(x) from public.cuentas_cambios x where id = p_cambio);
end $$;

revoke all on function public.aplicar_cambio_cuenta(uuid), public.dato_cuenta_cambiable(text) from public, anon, authenticated;
revoke all on function public.proponer_cambio_cuenta(uuid, jsonb, jsonb), public.aceptar_cambio_cuenta(uuid), public.rechazar_cambio_cuenta(uuid) from public, anon;
grant execute on function public.proponer_cambio_cuenta(uuid, jsonb, jsonb), public.aceptar_cambio_cuenta(uuid), public.rechazar_cambio_cuenta(uuid) to authenticated;
