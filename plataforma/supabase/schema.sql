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
