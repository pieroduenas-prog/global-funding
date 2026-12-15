-- Global Funding · Plataforma del inversionista: usuarios, ficha de cliente única y cuentas.
-- Ejecutar una vez en Supabase (SQL Editor), después de schema.sql y las migraciones 002 y 003.
--
-- Modelo:
--  · Cada usuario (Supabase Auth, correo y contraseña) tiene UNA ficha de cliente (fichas_cliente.user_id).
--    La ficha se firma una sola vez con sus anexos (Keynua) e incluye la autorización para abrir cuentas.
--  · Desde la plataforma abre cuentas (individuales o mancomunadas, con o sin apoderado). Cada cuenta es un
--    anexo de la ficha: se acepta con un código enviado al correo, no con una nueva firma.
--  · En una cuenta mancomunada, cada cotitular debe ser cliente registrado y aceptarla con su propio código.
--    Mientras falte alguno, la cuenta queda "pendiente_cotitulares".

-- ---------------------------------------------------------------------------
-- Ficha de cliente ligada al usuario
-- ---------------------------------------------------------------------------
alter table public.fichas_cliente add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists fichas_cliente_user_idx on public.fichas_cliente (user_id) where user_id is not null;

-- El registro ahora exige una cuenta de usuario: el público sin sesión ya no inserta fichas.
drop policy if exists "publico_envia_ficha" on public.fichas_cliente;
revoke insert on public.fichas_cliente from anon;

drop policy if exists "cliente_ve_su_ficha" on public.fichas_cliente;
create policy "cliente_ve_su_ficha" on public.fichas_cliente
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "cliente_envia_su_ficha" on public.fichas_cliente;
create policy "cliente_envia_su_ficha" on public.fichas_cliente
  for insert to authenticated
  with check (user_id = auth.uid() and estado = 'enviada' and origen = 'web');

-- Solo puede corregirla si el equipo la marcó como "observada"; al reenviarla vuelve a "enviada".
drop policy if exists "cliente_corrige_su_ficha" on public.fichas_cliente;
create policy "cliente_corrige_su_ficha" on public.fichas_cliente
  for update to authenticated
  using (user_id = auth.uid() and estado = 'observada')
  with check (user_id = auth.uid() and estado = 'enviada');

-- Un cliente no puede tocar las columnas que maneja el equipo (firma, origen, dueño).
create or replace function public.fichas_proteger_columnas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_staff() then
    new.user_id := old.user_id;
    new.origen := old.origen;
    new.keynua_contract_id := old.keynua_contract_id;
    new.keynua_estado := old.keynua_estado;
    new.keynua_actualizado := old.keynua_actualizado;
  end if;
  return new;
end $$;
drop trigger if exists fichas_cliente_proteger on public.fichas_cliente;
create trigger fichas_cliente_proteger before update on public.fichas_cliente
  for each row execute function public.fichas_proteger_columnas();

-- ---------------------------------------------------------------------------
-- Cuentas y sus titulares
-- ---------------------------------------------------------------------------
create sequence if not exists public.cuentas_numero_seq;

create table if not exists public.cuentas (
  id uuid primary key default gen_random_uuid(),
  numero int not null unique default nextval('public.cuentas_numero_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  abierta_por uuid not null references auth.users(id),
  ficha_id uuid references public.fichas_cliente(id) on delete set null,
  tipo text not null check (tipo in ('individual', 'mancomunada')),
  forma text check (forma in ('Y', 'O')),
  estado text not null default 'pendiente_cotitulares'
    check (estado in ('pendiente_cotitulares', 'por_revisar', 'activa', 'observada', 'anulada')),
  datos jsonb not null default '{}'::jsonb
);

create table if not exists public.cuenta_titulares (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  orden int not null default 0,
  rol text not null check (rol in ('titular', 'cotitular')),
  tipo_documento text not null,
  numero_documento text not null,
  nombre text,
  email text,
  relacion text,
  porcentaje numeric,
  user_id uuid references auth.users(id) on delete set null,
  ficha_id uuid references public.fichas_cliente(id) on delete set null,
  aceptado_at timestamptz,
  constancia jsonb,
  unique (cuenta_id, tipo_documento, numero_documento)
);
create index if not exists cuenta_titulares_user_idx on public.cuenta_titulares (user_id);
create index if not exists cuenta_titulares_doc_idx on public.cuenta_titulares (tipo_documento, numero_documento);

drop trigger if exists cuentas_updated on public.cuentas;
create or replace function public.tocar_updated_at_simple() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger cuentas_updated before update on public.cuentas
  for each row execute function public.tocar_updated_at_simple();

create or replace function public.es_miembro(p_cuenta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cuenta_titulares where cuenta_id = p_cuenta and user_id = auth.uid());
$$;
revoke all on function public.es_miembro(uuid) from public;
grant execute on function public.es_miembro(uuid) to authenticated;

alter table public.cuentas enable row level security;
alter table public.cuenta_titulares enable row level security;

-- Los miembros (titular y cotitulares ya vinculados) ven la cuenta; el equipo ve y edita todo.
drop policy if exists "miembros_ven_cuenta" on public.cuentas;
create policy "miembros_ven_cuenta" on public.cuentas for select to authenticated using (public.es_miembro(id));
drop policy if exists "staff_cuentas" on public.cuentas;
create policy "staff_cuentas" on public.cuentas for all to authenticated using (public.es_staff()) with check (public.es_staff());

drop policy if exists "miembros_ven_titulares" on public.cuenta_titulares;
create policy "miembros_ven_titulares" on public.cuenta_titulares for select to authenticated using (public.es_miembro(cuenta_id));
drop policy if exists "staff_titulares" on public.cuenta_titulares;
create policy "staff_titulares" on public.cuenta_titulares for all to authenticated using (public.es_staff()) with check (public.es_staff());

revoke all on public.cuentas, public.cuenta_titulares from anon;
grant select, insert, update, delete on public.cuentas, public.cuenta_titulares to authenticated;
-- Los clientes no escriben directo en estas tablas (las políticas solo lo permiten al equipo):
-- abren y aceptan cuentas con las funciones de abajo.

-- ---------------------------------------------------------------------------
-- Aceptación con código al correo
-- ---------------------------------------------------------------------------
-- El navegador pide un código con supabase.auth.signInWithOtp y lo verifica con verifyOtp. Esa verificación
-- deja en el token de sesión (claim "amr") el método "otp" con su hora. Aquí se exige que haya ocurrido hace
-- menos de 15 minutos: así la aceptación no depende de lo que diga el navegador.
create or replace function public.codigo_verificado_reciente() returns jsonb
language sql stable set search_path = public as $$
  select a
  from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
  where a->>'method' in ('otp', 'magiclink')
    and to_timestamp((a->>'timestamp')::double precision) > now() - interval '15 minutes'
  order by (a->>'timestamp')::double precision desc
  limit 1;
$$;

create or replace function public.constancia_aceptacion() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'metodo', 'codigo_correo',
    'email', auth.jwt()->>'email',
    'codigo_verificado_at', to_timestamp((public.codigo_verificado_reciente()->>'timestamp')::double precision),
    'aceptado_at', now(),
    'sesion', auth.jwt()->>'session_id');
$$;

-- ---------------------------------------------------------------------------
-- Funciones para el cliente
-- ---------------------------------------------------------------------------
-- Abre una cuenta con los datos del formulario de apertura. El titular la acepta en el mismo acto (código).
create or replace function public.abrir_cuenta(p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fichas_cliente;
  c jsonb;
  v_tipo text := p_datos->>'tipo_titularidad';
  v_cuenta public.cuentas;
  v_orden int := 1;
  v_cot public.fichas_cliente;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para abrir una cuenta'; end if;
  select * into f from public.fichas_cliente where user_id = auth.uid();
  if not found or f.estado = 'borrador' then raise exception 'Primero envía tu ficha de cliente'; end if;
  if public.codigo_verificado_reciente() is null then raise exception 'Confirma la apertura con el código enviado a tu correo'; end if;
  if v_tipo not in ('individual', 'mancomunada') then raise exception 'Tipo de cuenta no válido'; end if;
  if v_tipo = 'mancomunada' and jsonb_array_length(coalesce(p_datos->'cotitulares', '[]'::jsonb)) = 0 then
    raise exception 'Agrega al menos un cotitular';
  end if;

  insert into public.cuentas (abierta_por, ficha_id, tipo, forma, estado, datos)
  values (auth.uid(), f.id, v_tipo, case when v_tipo = 'mancomunada' then p_datos->>'tipo_mancomunada' end,
          case when v_tipo = 'individual' then 'por_revisar' else 'pendiente_cotitulares' end, p_datos)
  returning * into v_cuenta;

  insert into public.cuenta_titulares (cuenta_id, orden, rol, tipo_documento, numero_documento, nombre, email, porcentaje,
                                       user_id, ficha_id, aceptado_at, constancia)
  values (v_cuenta.id, 0, 'titular', f.tipo_documento, f.numero_documento, f.nombre_completo, f.email,
          case when v_tipo = 'mancomunada' then nullif(p_datos->>'porcentaje_titular', '')::numeric else 100 end,
          auth.uid(), f.id, now(), public.constancia_aceptacion());

  if v_tipo = 'mancomunada' then
    for c in select * from jsonb_array_elements(p_datos->'cotitulares') loop
      if c->>'tipo_documento' = f.tipo_documento and c->>'numero_documento' = f.numero_documento then
        raise exception 'No puedes agregarte a ti mismo como cotitular';
      end if;
      -- Se vincula de inmediato si ya es cliente con el mismo documento y correo.
      select * into v_cot from public.fichas_cliente
       where user_id is not null and tipo_documento = c->>'tipo_documento' and numero_documento = c->>'numero_documento'
         and lower(email) = lower(c->>'email') and estado <> 'borrador'
       limit 1;
      insert into public.cuenta_titulares (cuenta_id, orden, rol, tipo_documento, numero_documento, nombre, email, relacion,
                                           porcentaje, user_id, ficha_id)
      values (v_cuenta.id, v_orden, 'cotitular', c->>'tipo_documento', c->>'numero_documento', c->>'nombre', c->>'email',
              c->>'relacion', nullif(c->>'porcentaje', '')::numeric, v_cot.user_id, v_cot.id);
      v_orden := v_orden + 1;
    end loop;
  end if;
  return jsonb_build_object('id', v_cuenta.id, 'numero', v_cuenta.numero, 'estado', v_cuenta.estado);
end $$;

-- Invitaciones pendientes del usuario: cuentas mancomunadas donde figura como cotitular.
-- Se vinculan por documento y correo con su ficha de cliente (ya enviada).
create or replace function public.mis_invitaciones() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fichas_cliente;
begin
  select * into f from public.fichas_cliente where user_id = auth.uid();
  if not found or f.estado = 'borrador' then return '[]'::jsonb; end if;
  update public.cuenta_titulares t set user_id = auth.uid(), ficha_id = f.id
   where t.user_id is null and t.rol = 'cotitular' and t.tipo_documento = f.tipo_documento
     and t.numero_documento = f.numero_documento and lower(t.email) = lower(f.email);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'cuenta_id', k.id, 'numero', k.numero, 'tipo', k.tipo, 'forma', k.forma, 'created_at', k.created_at,
      'porcentaje', t.porcentaje, 'abierta_por', (select nombre from public.cuenta_titulares where cuenta_id = k.id and rol = 'titular'))
      order by k.created_at)
    from public.cuenta_titulares t join public.cuentas k on k.id = t.cuenta_id
    where t.user_id = auth.uid() and t.aceptado_at is null and k.estado = 'pendiente_cotitulares'), '[]'::jsonb);
end $$;

-- El cotitular acepta la cuenta con su código. Cuando todos aceptaron, pasa a revisión del equipo.
create or replace function public.aceptar_cuenta(p_cuenta uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_estado text;
begin
  if public.codigo_verificado_reciente() is null then raise exception 'Confirma con el código enviado a tu correo'; end if;
  update public.cuenta_titulares set aceptado_at = now(), constancia = public.constancia_aceptacion()
   where cuenta_id = p_cuenta and user_id = auth.uid() and aceptado_at is null;
  if not found then raise exception 'No tienes una invitación pendiente para esta cuenta'; end if;
  update public.cuentas set estado = 'por_revisar'
   where id = p_cuenta and estado = 'pendiente_cotitulares'
     and not exists (select 1 from public.cuenta_titulares where cuenta_id = p_cuenta and aceptado_at is null);
  select estado into v_estado from public.cuentas where id = p_cuenta;
  return jsonb_build_object('estado', v_estado);
end $$;

revoke all on function public.abrir_cuenta(jsonb), public.mis_invitaciones(), public.aceptar_cuenta(uuid) from public, anon;
grant execute on function public.abrir_cuenta(jsonb), public.mis_invitaciones(), public.aceptar_cuenta(uuid) to authenticated;
revoke all on function public.codigo_verificado_reciente(), public.constancia_aceptacion() from public, anon;
grant execute on function public.codigo_verificado_reciente(), public.constancia_aceptacion() to authenticated;

-- Adjuntos: ahora los suben clientes con sesión (p. ej. el poder del apoderado al abrir una cuenta).
drop policy if exists "clientes_suben_documentos" on storage.objects;
create policy "clientes_suben_documentos" on storage.objects
  for insert to authenticated with check (bucket_id = 'documentos');
