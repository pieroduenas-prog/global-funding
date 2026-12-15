-- Global Funding · Libro de reclamaciones virtual (libro-reclamaciones.html)
-- Ejecutar en el MISMO proyecto de Supabase que la ficha, después de supabase/schema.sql
-- del repo gf-ficha-registro (usa public.es_staff()). Supabase → SQL Editor → Run.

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
