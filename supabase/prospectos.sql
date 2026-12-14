-- Global Funding · Prospectos (formulario "Agende una reunión" de la web, 2 pasos)
-- Ejecutar en el MISMO proyecto de Supabase que la ficha, después de supabase/schema.sql
-- del repo gf-ficha-registro (usa su tabla public.staff y la función public.es_staff()).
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
  monto_rango text,                     -- p. ej. PEN_MENOS_35K, USD_30K_60K (ver RANGOS en main.js)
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
