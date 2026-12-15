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
