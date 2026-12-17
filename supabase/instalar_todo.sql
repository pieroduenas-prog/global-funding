-- ============================================================================
-- Global Funding · INSTALACIÓN COMPLETA DE LA BASE DE DATOS (un solo paso)
-- Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Úsalo en un proyecto NUEVO. Incluye, en orden: schema.sql, las migraciones 002 a 013
-- de la plataforma y las tablas de la web (prospectos y reclamaciones).
-- Generado con: sh supabase/armar_instalacion.sh (no editar a mano).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- schema.sql
-- ----------------------------------------------------------------------------
-- Global Funding · Ficha de registro de cliente
-- Ejecutar una sola vez en Supabase: SQL Editor → New query → pegar y Run.

create extension if not exists pgcrypto;

-- Personal autorizado de Global Funding (puede ver y editar todas las fichas).
create table if not exists public.equipo_global_funding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text,
  created_at timestamptz not null default now()
);
alter table public.equipo_global_funding enable row level security;
-- Sin políticas: nadie la lee desde la web. Se administra desde el panel de Supabase.

create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipo_global_funding where user_id = auth.uid());
$$;
revoke all on function public.es_staff() from public;
grant execute on function public.es_staff() to anon, authenticated;

create table if not exists public.fichas_cliente (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  estado text not null default 'borrador'
    check (estado in ('borrador', 'enviada', 'revision', 'observada', 'aprobada', 'en_firma', 'firmada')),
  origen text not null default 'interno' check (origen in ('web', 'interno')),
  tipo_persona text not null default 'natural' check (tipo_persona in ('natural', 'juridica')),
  tipo_documento text,
  numero_documento text,
  nombre_completo text,
  email text,
  datos jsonb not null default '{}'::jsonb,
  keynua_contract_id text,
  keynua_estado text,
  keynua_actualizado timestamptz,
  updated_by uuid default auth.uid()
);

create index if not exists fichas_cliente_doc_idx on public.fichas_cliente (tipo_documento, numero_documento);
create index if not exists fichas_cliente_updated_idx on public.fichas_cliente (updated_at desc);

create or replace function public.tocar_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists fichas_cliente_updated on public.fichas_cliente;
create trigger fichas_cliente_updated before update on public.fichas_cliente
  for each row execute function public.tocar_updated_at();

-- Seguridad a nivel de fila
alter table public.fichas_cliente enable row level security;

-- El cliente (sin sesión) solo puede INSERTAR su ficha enviada. No puede leer ni modificar nada.
drop policy if exists "publico_envia_ficha" on public.fichas_cliente;
create policy "publico_envia_ficha" on public.fichas_cliente
  for insert to anon
  with check (estado = 'enviada' and origen = 'web');

-- El personal autorizado tiene acceso completo.
drop policy if exists "staff_todo" on public.fichas_cliente;
create policy "staff_todo" on public.fichas_cliente
  for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

revoke all on public.fichas_cliente from anon;
grant insert on public.fichas_cliente to anon;
grant select, insert, update, delete on public.fichas_cliente to authenticated;

-- ---------------------------------------------------------------------------
-- Vistas para consultar los datos de los reportes desde Supabase.
-- (El panel web también exporta estos reportes a CSV con nombres de país.)
-- security_invoker hace que la vista respete las políticas de arriba.
-- ---------------------------------------------------------------------------
create or replace view public.v_reporte_crs with (security_invoker = true) as
select
  f.nombre_completo                                   as "Partícipe (R)",
  f.datos->>'fecha_nacimiento'                        as "Fecha de nacimiento",
  f.datos->>'pais_nacimiento'                         as "País natal",
  f.datos->>'ciudad_nacimiento'                       as "Ciudad natal",
  f.tipo_documento                                    as "Tipo Documento",
  f.numero_documento                                  as "N° Documento",
  coalesce(f.datos->>'id_tributario_pais_natal', f.datos->>'ruc', f.numero_documento) as "ID / RUC en país natal",
  f.datos->'cuentas_bancarias'->0->>'banco'           as "Banco Descripción",
  f.datos->'cuentas_bancarias'->0->>'numero_cuenta'   as "Número Cuenta",
  f.datos->'cuentas_bancarias'->0->>'cci'             as "CCI",
  f.email                                             as "Correo Electrónico",
  coalesce(f.datos->>'celular', f.datos->>'telefono_fijo') as "Teléfono",
  f.datos->>'direccion'                               as "Direccion Participe",
  f.datos->>'pais_residencia'                         as "País",
  coalesce(f.datos->>'departamento', f.datos->>'region_extranjero') as "Departamento",
  coalesce(f.datos->>'provincia', f.datos->>'ciudad_extranjero')    as "Provincia",
  f.datos->>'distrito'                                as "Distrito",
  f.datos->'residencias_fiscales'                     as "Residencias fiscales (país, NIT)",
  f.datos->>'es_us_person'                            as "US Person (FATCA)",
  f.estado, f.id
from public.fichas_cliente f
where f.tipo_persona = 'natural';

create or replace view public.v_reporte_ubo with (security_invoker = true) as
select
  f.datos->>'residente_peru'          as "Es residente",
  f.tipo_documento                    as "Tipo de Documento",
  f.numero_documento                  as "Número de Documento",
  f.nombre_completo                   as "Apellidos y Nombres",
  f.datos->>'pais_residencia'         as "País de Residencia",
  f.datos->>'fecha_nacimiento'        as "Fecha de nacimiento",
  f.datos->>'nacionalidad'            as "Nacionalidad",
  concat_ws(', ', f.datos->>'direccion', f.datos->>'distrito', f.datos->>'provincia', f.datos->>'departamento',
            f.datos->>'ciudad_extranjero', f.datos->>'region_extranjero') as "Domicilio",
  f.datos->>'ubo_relacion'            as "Relación con PPJJ / Ente Jurídico",
  coalesce(f.datos->>'celular', f.datos->>'telefono_fijo') as "Teléfono",
  f.email                             as "Correo Electrónico",
  f.datos->>'estado_civil'            as "Estado Civil",
  f.datos->>'conyuge_numero_documento' as "Documento Identidad Cónyugue",
  f.datos->>'regimen_patrimonial'     as "Regimen Patrimonial Conyugue",
  f.datos->>'ubo_tipo_propiedad'      as "Tipo de Propiedad",
  null::text                          as "Relación Pariente / Cónyugue / Mandatario",
  null::text                          as "Tipo Documento Titular",
  null::text                          as "Numero Documento Titular",
  f.datos->>'ubo_tipo_control'        as "Tipo de Control",
  f.datos->>'ubo_descripcion_control' as "Descripción del Tipo de Control",
  f.datos->>'ubo_componente_ente'     as "Componente Ente Jurídico",
  f.datos->>'ubo_tipo_valor'          as "Tipo Valor",
  f.datos->>'ubo_numero_valores'      as "Número de Valores",
  f.datos->>'ubo_porcentaje'          as "%Participación PJ",
  f.datos->>'ubo_valor_nominal'       as "Valor Unitario Nominal",
  f.datos->>'ubo_tipo_acciones'       as "Tipo de Acciones",
  f.datos->>'ubo_fecha_cierta'        as "Fecha Cierta",
  f.datos->>'ubo_lugar_custodia'      as "Lugar de Depósito o Custodia",
  f.datos->>'ubo_fecha_presentacion'  as "Fecha de presentación del formato o envío de la comunicación",
  f.estado, f.id
from public.fichas_cliente f
where f.tipo_persona = 'natural'
union all
-- Cónyuge / conviviente y apoderado (mandatario), vinculados al titular
select null, f.datos->>'conyuge_tipo_documento', f.datos->>'conyuge_numero_documento', f.datos->>'conyuge_nombre',
  null, f.datos->>'conyuge_fecha_nacimiento', f.datos->>'conyuge_nacionalidad', null, null, null, null, null, null, null, null,
  case f.datos->>'estado_civil' when 'casado' then 'Cónyuge' else 'Conviviente' end,
  f.tipo_documento, f.numero_documento, null, null, null, null, null, null, null, null, null, null, null, f.estado, f.id
from public.fichas_cliente f
where f.tipo_persona = 'natural' and f.datos->>'estado_civil' in ('casado', 'conviviente')
union all
select null, f.datos->>'apoderado_tipo_documento', f.datos->>'apoderado_numero_documento', f.datos->>'apoderado_nombre',
  f.datos->>'apoderado_pais_residencia', f.datos->>'apoderado_fecha_nacimiento', f.datos->>'apoderado_nacionalidad',
  f.datos->>'apoderado_direccion', null, f.datos->>'apoderado_celular', f.datos->>'apoderado_email', null, null, null, null,
  'Mandatario', f.tipo_documento, f.numero_documento, null, null, null, null, null, null, null, null, null, null, null, f.estado, f.id
from public.fichas_cliente f
where f.tipo_persona = 'natural' and f.datos->>'tipo_titularidad' = 'apoderado';

revoke all on public.v_reporte_crs, public.v_reporte_ubo from anon;
grant select on public.v_reporte_crs, public.v_reporte_ubo to authenticated;

-- Adjuntos (bucket "documentos"): ejecutar también supabase/migrations/003_documentos.sql

-- ----------------------------------------------------------------------------
-- 002_keynua.sql
-- ----------------------------------------------------------------------------
-- Solo si ya ejecutaste schema.sql antes de diciembre 2026: agrega lo necesario para la firma con Keynua.
alter table public.fichas_cliente add column if not exists keynua_contract_id text;
alter table public.fichas_cliente add column if not exists keynua_estado text;
alter table public.fichas_cliente add column if not exists keynua_actualizado timestamptz;
alter table public.fichas_cliente drop constraint if exists fichas_cliente_estado_check;
alter table public.fichas_cliente add constraint fichas_cliente_estado_check
  check (estado in ('borrador', 'enviada', 'revision', 'observada', 'aprobada', 'en_firma', 'firmada'));
create index if not exists fichas_cliente_keynua_idx on public.fichas_cliente (keynua_contract_id);

-- ----------------------------------------------------------------------------
-- 003_documentos.sql
-- ----------------------------------------------------------------------------
-- Adjuntos de la ficha (p. ej. copia del poder del apoderado). Bucket privado de hasta 5 MB por archivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- El cliente (sin sesión) solo puede SUBIR archivos; no puede listarlos, verlos ni borrarlos.
drop policy if exists "publico_sube_documentos" on storage.objects;
create policy "publico_sube_documentos" on storage.objects
  for insert to anon with check (bucket_id = 'documentos');

-- El personal autorizado puede ver, subir y reemplazar.
drop policy if exists "staff_documentos" on storage.objects;
create policy "staff_documentos" on storage.objects
  for all to authenticated
  using (bucket_id = 'documentos' and public.es_staff())
  with check (bucket_id = 'documentos' and public.es_staff());

-- ----------------------------------------------------------------------------
-- 004_plataforma.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 005_actualizaciones.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 006_cuenta_inicial.sql
-- ----------------------------------------------------------------------------
-- Global Funding · La ficha de cliente abre la cuenta individual.
-- Ejecutar una vez en Supabase (SQL Editor), después de 005_actualizaciones.sql.
--
-- Esquema (Piero, dic. 2026): todo se llena en la ficha inicial, incluida la cuenta (apoderado, inversión y cuentas
-- bancarias). Al enviar la ficha se crea su cuenta individual, que queda firmada junto con la ficha (Keynua).
-- Desde la plataforma el cliente solo abre cuentas mancomunadas (con código al correo, como antes).

alter table public.cuentas add column if not exists inicial boolean not null default false;
create unique index if not exists cuentas_inicial_ficha_idx on public.cuentas (ficha_id) where inicial;

-- Solo los datos de la cuenta que vienen en la ficha.
create or replace function public.datos_cuenta_de_ficha(p jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) || '{"tipo_titularidad": "individual"}'::jsonb
  from jsonb_each(coalesce(p, '{}'::jsonb))
  where key in ('tiene_apoderado', 'moneda_inversion', 'monto_pen', 'monto_usd', 'cuentas_bancarias') or key like 'apoderado\_%';
$$;

create or replace function public.fichas_cuenta_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_cuenta uuid;
begin
  if new.user_id is null or new.estado = 'borrador' then return new; end if;
  select id into v_cuenta from public.cuentas where ficha_id = new.id and inicial;
  if v_cuenta is null then
    insert into public.cuentas (abierta_por, ficha_id, tipo, estado, inicial, datos)
    values (new.user_id, new.id, 'individual', 'por_revisar', true, public.datos_cuenta_de_ficha(new.datos))
    returning id into v_cuenta;
    insert into public.cuenta_titulares (cuenta_id, orden, rol, tipo_documento, numero_documento, nombre, email, porcentaje,
                                         user_id, ficha_id, aceptado_at, constancia)
    values (v_cuenta, 0, 'titular', coalesce(new.tipo_documento, ''), coalesce(new.numero_documento, ''), new.nombre_completo, new.email, 100,
            new.user_id, new.id, now(), jsonb_build_object('metodo', 'ficha_cliente', 'email', new.email, 'ficha_id', new.id));
  else
    -- Si el cliente corrige su ficha o actualiza sus datos (con código y anexo), la inversión individual toma los datos nuevos.
    update public.cuentas set datos = public.datos_cuenta_de_ficha(new.datos) where id = v_cuenta;
  end if;
  return new;
end $$;

drop trigger if exists fichas_cliente_cuenta_inicial on public.fichas_cliente;
create trigger fichas_cliente_cuenta_inicial after insert or update of datos, estado on public.fichas_cliente
  for each row execute function public.fichas_cuenta_inicial();

-- Desde la plataforma solo se agregan inversiones mancomunadas.
create or replace function public.abrir_cuenta_solo_mancomunada() returns trigger
language plpgsql as $$
begin
  if not new.inicial and new.tipo <> 'mancomunada' and not public.es_staff() then
    raise exception 'Desde la plataforma solo se agregan inversiones mancomunadas';
  end if;
  return new;
end $$;
drop trigger if exists cuentas_solo_mancomunada on public.cuentas;
create trigger cuentas_solo_mancomunada before insert on public.cuentas
  for each row execute function public.abrir_cuenta_solo_mancomunada();

-- ----------------------------------------------------------------------------
-- 007_codigos_modalidad.sql
-- ----------------------------------------------------------------------------
-- Global Funding · Folio de la ficha y códigos de inversión.
-- Ejecutar una vez en Supabase (SQL Editor), después de 006_cuenta_inicial.sql.
--
-- Esquema (Piero, dic. 2026): la individual y la mancomunada son MODALIDADES (a nombre de quién se invierte), no
-- inversiones efectivas. Ambas quedan listas para usar aunque el cliente nunca invierta. Códigos correlativos:
--   · GF01 + 6 dígitos (GF01000001…): folio de la ficha de cliente, asignado al enviarla. Es también el código de su
--     inversión individual.
--   · GF02 + 6 dígitos (GF02000001…): inversión mancomunada, asignado recién cuando todos los cotitulares la aceptaron.
-- Las operaciones (cada título valor emitido) se vincularán después desde el panel interno.
-- La columna cuentas.numero se mantiene como identificador interno.

create sequence if not exists public.codigo_gf01_seq;
create sequence if not exists public.codigo_gf02_seq;

alter table public.fichas_cliente add column if not exists folio text unique;
alter table public.cuentas add column if not exists codigo text unique;

-- Folio de la ficha: al dejar de ser borrador.
create or replace function public.fichas_asignar_folio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.folio is not null and new.folio is distinct from old.folio then
    raise exception 'El folio de la ficha no se puede cambiar';
  end if;
  if new.folio is null and new.estado <> 'borrador' then
    new.folio := 'GF01' || lpad(nextval('public.codigo_gf01_seq')::text, 6, '0');
  end if;
  return new;
end $$;

-- "a_" para que corra antes que los demás triggers BEFORE de la tabla.
drop trigger if exists a_fichas_folio on public.fichas_cliente;
create trigger a_fichas_folio before insert or update on public.fichas_cliente
  for each row execute function public.fichas_asignar_folio();

-- Código de la inversión: la individual toma el folio de su ficha; la mancomunada, GF02 cuando todos aceptaron.
create or replace function public.cuentas_asignar_codigo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.codigo is not null and new.codigo is distinct from old.codigo then
    raise exception 'El código de la inversión no se puede cambiar';
  end if;
  if new.codigo is null then
    if new.tipo = 'individual' then
      select folio into new.codigo from public.fichas_cliente where id = new.ficha_id;
    elsif new.estado <> 'pendiente_cotitulares' then
      new.codigo := 'GF02' || lpad(nextval('public.codigo_gf02_seq')::text, 6, '0');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists cuentas_codigo on public.cuentas;
create trigger cuentas_codigo before insert or update on public.cuentas
  for each row execute function public.cuentas_asignar_codigo();

-- Lo que ya existe, en el orden en que se creó.
do $$
declare r record;
begin
  for r in select id from public.fichas_cliente where folio is null and estado <> 'borrador' order by created_at loop
    update public.fichas_cliente set folio = 'GF01' || lpad(nextval('public.codigo_gf01_seq')::text, 6, '0') where id = r.id;
  end loop;
  update public.cuentas k set codigo = f.folio from public.fichas_cliente f
   where k.codigo is null and k.tipo = 'individual' and f.id = k.ficha_id and f.folio is not null;
  for r in select id from public.cuentas where codigo is null and tipo = 'mancomunada' and estado <> 'pendiente_cotitulares' order by numero loop
    update public.cuentas set codigo = 'GF02' || lpad(nextval('public.codigo_gf02_seq')::text, 6, '0') where id = r.id;
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 008_cambios_mancomunada.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 009_eliminar_mancomunada.sql
-- ----------------------------------------------------------------------------
-- Global Funding · Eliminar una inversión mancomunada que aún no tiene código.
-- Ejecutar una vez en Supabase (SQL Editor), después de 008_cambios_mancomunada.sql.
--
-- Piero (dic. 2026): quien agregó la mancomunada puede eliminarla desde la plataforma mientras no tenga código GF02
-- (es decir, mientras no la hayan aceptado todos los cotitulares). Con código, ya no se elimina.
-- Al borrar la cuenta se borran sus titulares (on delete cascade) y las invitaciones pendientes desaparecen.

create or replace function public.eliminar_cuenta_pendiente(p_cuenta uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.cuentas
   where id = p_cuenta and tipo = 'mancomunada' and codigo is null and abierta_por = auth.uid();
  if not found then
    raise exception 'Solo puedes eliminar una inversión mancomunada que agregaste y que aún no tiene código';
  end if;
end $$;

revoke all on function public.eliminar_cuenta_pendiente(uuid) from public, anon;
grant execute on function public.eliminar_cuenta_pendiente(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 010_equipo_global_funding.sql
-- ----------------------------------------------------------------------------
-- Renombra la tabla del personal autorizado: staff → equipo_global_funding.
-- Solo hace falta si ejecutaste schema.sql antes de este cambio; si no, no hace nada.
do $$
begin
  if to_regclass('public.staff') is not null and to_regclass('public.equipo_global_funding') is null then
    alter table public.staff rename to equipo_global_funding;
  end if;
end $$;

create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipo_global_funding where user_id = auth.uid());
$$;

-- ----------------------------------------------------------------------------
-- 011_operaciones.sql
-- ----------------------------------------------------------------------------
-- Operaciones: cada título valor emitido a un cliente, vinculado por el equipo a una modalidad
-- (inversión individual GF01 o mancomunada GF02). Una modalidad puede tener "n" operaciones.
-- No se numeran en la plataforma; se identifican por su instrumento, serie y código del valor.

create table if not exists public.operaciones (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete restrict,
  instrumento text not null check (instrumento in ('cuotas_participacion', 'papeles_comerciales', 'bonos_corporativos')),
  fondo text,
  serie text,
  codigo_valor text,
  fecha_emision date not null,
  fecha_vencimiento date,
  moneda text not null check (moneda in ('PEN', 'USD')),
  monto numeric(16, 2) not null check (monto > 0),
  numero_valores integer check (numero_valores is null or numero_valores > 0),
  periodicidad_pago text check (periodicidad_pago in ('mensual', 'trimestral', 'semestral', 'anual', 'al_vencimiento')),
  tasa_anual numeric(7, 4) check (tasa_anual is null or tasa_anual >= 0),
  estado text not null default 'vigente' check (estado in ('vigente', 'pagada')),
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  creada_por uuid default auth.uid(),
  check (fecha_vencimiento is null or fecha_vencimiento >= fecha_emision)
);
create index if not exists operaciones_cuenta_idx on public.operaciones (cuenta_id, fecha_emision desc);

drop trigger if exists operaciones_updated on public.operaciones;
create trigger operaciones_updated before update on public.operaciones
  for each row execute function public.tocar_updated_at_simple();

-- Solo se vincula a una modalidad que ya tiene código (GF01 o GF02).
create or replace function public.operacion_con_codigo() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.cuentas where id = new.cuenta_id and codigo is not null) then
    raise exception 'La inversión aún no tiene código (GF01/GF02); no se le pueden vincular títulos valor';
  end if;
  return new;
end $$;
drop trigger if exists operaciones_con_codigo on public.operaciones;
create trigger operaciones_con_codigo before insert or update of cuenta_id on public.operaciones
  for each row execute function public.operacion_con_codigo();

alter table public.operaciones enable row level security;
-- El equipo ve y edita todo; los titulares de la modalidad solo ven sus operaciones (para "Mis inversiones").
drop policy if exists "staff_operaciones" on public.operaciones;
create policy "staff_operaciones" on public.operaciones for all to authenticated
  using (public.es_staff()) with check (public.es_staff());
drop policy if exists "miembros_ven_operaciones" on public.operaciones;
create policy "miembros_ven_operaciones" on public.operaciones for select to authenticated
  using (public.es_miembro(cuenta_id));

revoke all on public.operaciones from anon;
grant select, insert, update, delete on public.operaciones to authenticated;

-- ----------------------------------------------------------------------------
-- 012_codigo_por_correo.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 013_intranet.sql
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- prospectos.sql
-- ----------------------------------------------------------------------------
-- Global Funding · Prospectos (formulario "Agende una reunión" de la web, 2 pasos)
-- Ejecutar en el MISMO proyecto de Supabase que la ficha, después de supabase/schema.sql
-- de schema.sql (usa su tabla public.staff y la función public.es_staff()).
-- Supabase → SQL Editor → New query → pegar y Run.

create extension if not exists pgcrypto;

create table if not exists public.prospectos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nombre text,
  tipo_documento text not null,
  numero_documento text not null,
  celular text not null,
  email text,                           -- opcional en el formulario de la web
  moneda text check (moneda in ('PEN', 'USD')),
  monto_rango text,                     -- p. ej. PEN_MENOS_35K, USD_30K_MAS (ver RANGOS en main.js)
  acepta_terminos boolean not null,
  acepta_declaracion boolean not null,  -- Declaración de conocimiento (declaracion.html)
  origen text not null default 'web',
  estado text not null default 'nuevo'
    check (estado in ('nuevo', 'contactado', 'cita_agendada', 'inscrito', 'descartado')),
  notas text
);
create index if not exists prospectos_created_idx on public.prospectos (created_at desc);

-- Si la tabla ya existía con la versión anterior (con correo obligatorio):
alter table public.prospectos alter column email drop not null;
alter table public.prospectos add column if not exists moneda text check (moneda in ('PEN', 'USD'));
alter table public.prospectos add column if not exists monto_rango text;

alter table public.prospectos enable row level security;

-- La web (sin sesión) solo puede INSERTAR un prospecto nuevo. No puede leer nada.
drop policy if exists "web_registra_prospecto" on public.prospectos;
create policy "web_registra_prospecto" on public.prospectos
  for insert to anon
  with check (estado = 'nuevo' and origen = 'web' and acepta_terminos and acepta_declaracion);

-- El personal autorizado ve y gestiona los prospectos.
drop policy if exists "staff_prospectos" on public.prospectos;
create policy "staff_prospectos" on public.prospectos
  for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

revoke all on public.prospectos from anon;
grant insert on public.prospectos to anon;
grant select, insert, update, delete on public.prospectos to authenticated;

-- ----------------------------------------------------------------------------
-- reclamaciones.sql
-- ----------------------------------------------------------------------------
-- Global Funding · Libro de reclamaciones virtual (libro-reclamaciones.html)
-- Ejecutar en el MISMO proyecto de Supabase que la ficha, después de supabase/schema.sql
-- de schema.sql (usa public.es_staff()). Supabase → SQL Editor → Run.

create extension if not exists pgcrypto;

create table if not exists public.reclamaciones (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity,     -- correlativo de la hoja
  created_at timestamptz not null default now(),
  codigo text not null unique,                    -- código que ve el consumidor (LR-AAAA-XXXXXX)
  nombres text not null,
  apellidos text not null,
  email text not null,
  telefono text not null,
  tipo_documento text not null,
  numero_documento text not null,
  departamento text not null,
  provincia text not null,
  distrito text not null,
  direccion text not null,
  menor_edad boolean not null default false,
  apoderado text,
  producto text not null check (producto in ('producto', 'servicio')),
  fecha_hecho date not null,
  moneda text check (moneda in ('PEN', 'USD')),
  monto numeric(14, 2),
  descripcion text not null,
  tipo text not null check (tipo in ('reclamo', 'queja')),
  detalle text not null,
  pedido text not null,
  conforme boolean not null,
  acepta_privacidad boolean not null,
  estado text not null default 'recibido' check (estado in ('recibido', 'en_atencion', 'respondido')),
  respuesta text,                                 -- observaciones y acciones adoptadas por el proveedor
  fecha_respuesta date
);
create index if not exists reclamaciones_created_idx on public.reclamaciones (created_at desc);

alter table public.reclamaciones enable row level security;

-- La web (sin sesión) solo puede INSERTAR una hoja nueva. No puede leer nada.
drop policy if exists "web_registra_reclamo" on public.reclamaciones;
create policy "web_registra_reclamo" on public.reclamaciones
  for insert to anon
  with check (estado = 'recibido' and conforme and acepta_privacidad and respuesta is null);

-- El personal autorizado ve y responde las hojas.
drop policy if exists "staff_gestiona_reclamos" on public.reclamaciones;
create policy "staff_gestiona_reclamos" on public.reclamaciones
  for all to authenticated
  using (public.es_staff()) with check (public.es_staff());
