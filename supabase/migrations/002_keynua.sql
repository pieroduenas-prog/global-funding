-- Solo si ya ejecutaste schema.sql antes de diciembre 2026: agrega lo necesario para la firma con Keynua.
alter table public.fichas_cliente add column if not exists keynua_contract_id text;
alter table public.fichas_cliente add column if not exists keynua_estado text;
alter table public.fichas_cliente add column if not exists keynua_actualizado timestamptz;
alter table public.fichas_cliente drop constraint if exists fichas_cliente_estado_check;
alter table public.fichas_cliente add constraint fichas_cliente_estado_check
  check (estado in ('borrador', 'enviada', 'revision', 'observada', 'aprobada', 'en_firma', 'firmada'));
create index if not exists fichas_cliente_keynua_idx on public.fichas_cliente (keynua_contract_id);
