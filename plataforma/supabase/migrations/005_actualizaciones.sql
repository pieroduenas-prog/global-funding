-- Global Funding · Actualización de datos desde la plataforma.
-- Ejecutar una vez en Supabase (SQL Editor), después de 004_plataforma.sql.
--
-- El cliente cambia sus datos desde la plataforma y confirma con un código enviado a su correo (como las cuentas).
-- La ficha queda con los datos nuevos y cada actualización se guarda como anexo: datos anteriores, datos nuevos,
-- lista de cambios y constancia del código. El equipo la revisa ("por_revisar" → "revisada" u "observada").
-- Documento, nombres, correo y datos de nacimiento no se cambian desde aquí (se piden al equipo con sustento).

create table if not exists public.fichas_actualizaciones (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ficha_id uuid not null references public.fichas_cliente(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  datos_anteriores jsonb not null,
  datos_nuevos jsonb not null,
  campos text[] not null,
  cambios jsonb not null default '[]'::jsonb,
  constancia jsonb not null,
  estado text not null default 'por_revisar' check (estado in ('por_revisar', 'revisada', 'observada')),
  revisado_at timestamptz,
  revisado_por uuid references auth.users(id)
);
create index if not exists fichas_actualizaciones_ficha_idx on public.fichas_actualizaciones (ficha_id, created_at desc);

alter table public.fichas_actualizaciones enable row level security;
drop policy if exists "cliente_ve_sus_actualizaciones" on public.fichas_actualizaciones;
create policy "cliente_ve_sus_actualizaciones" on public.fichas_actualizaciones
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "staff_actualizaciones" on public.fichas_actualizaciones;
create policy "staff_actualizaciones" on public.fichas_actualizaciones
  for all to authenticated using (public.es_staff()) with check (public.es_staff());
revoke all on public.fichas_actualizaciones from anon;
grant select, insert, update, delete on public.fichas_actualizaciones to authenticated;
-- El cliente no inserta directo (la política solo lo permite al equipo): usa actualizar_mis_datos.

-- p_datos: la ficha completa con los cambios. p_cambios: la lista legible (campo, antes, después) para mostrar.
create or replace function public.actualizar_mis_datos(p_datos jsonb, p_cambios jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fichas_cliente;
  v_nuevos jsonb;
  v_campos text[];
  v_id uuid;
  k text;
  v_fijos text[] := array['tipo_documento', 'tipo_documento_otro', 'numero_documento', 'nombres', 'apellido_paterno',
                            'apellido_materno', 'fecha_nacimiento', 'pais_nacimiento', 'ciudad_nacimiento', 'ciudad_nacimiento_ext'];
begin
  if auth.uid() is null then raise exception 'Inicia sesión para actualizar tus datos'; end if;
  select * into f from public.fichas_cliente where user_id = auth.uid() for update;
  if not found or f.estado = 'borrador' then raise exception 'Primero envía tu ficha de cliente'; end if;
  if f.estado = 'observada' then raise exception 'Tu ficha está observada: corrígela desde "Corregir mi ficha"'; end if;
  if public.codigo_verificado_reciente() is null then raise exception 'Confirma la actualización con el código enviado a tu correo'; end if;

  -- Los datos que identifican al cliente se conservan siempre.
  -- Si alguno estaba vacío, el cliente puede completarlo; si ya tenía valor, se conserva.
  v_nuevos := coalesce(p_datos, '{}'::jsonb) - 'email';
  foreach k in array v_fijos loop
    if coalesce(f.datos->>k, '') <> '' then v_nuevos := v_nuevos || jsonb_build_object(k, f.datos->k); end if;
  end loop;
  v_nuevos := v_nuevos || jsonb_build_object('email', f.email);

  select coalesce(array_agg(key order by key), '{}') into v_campos
    from (select key from jsonb_each(v_nuevos) union select key from jsonb_each(f.datos)) t
   where (v_nuevos->key) is distinct from (f.datos->key);
  if cardinality(v_campos) = 0 then raise exception 'No cambiaste ningún dato'; end if;

  insert into public.fichas_actualizaciones (ficha_id, user_id, datos_anteriores, datos_nuevos, campos, cambios, constancia)
  values (f.id, auth.uid(), f.datos, v_nuevos, v_campos, coalesce(p_cambios, '[]'::jsonb), public.constancia_aceptacion())
  returning id into v_id;
  update public.fichas_cliente set datos = v_nuevos where id = f.id;
  return jsonb_build_object('id', v_id, 'campos', to_jsonb(v_campos));
end $$;

revoke all on function public.actualizar_mis_datos(jsonb, jsonb) from public, anon;
grant execute on function public.actualizar_mis_datos(jsonb, jsonb) to authenticated;
