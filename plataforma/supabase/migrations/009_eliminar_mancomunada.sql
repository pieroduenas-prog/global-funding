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
