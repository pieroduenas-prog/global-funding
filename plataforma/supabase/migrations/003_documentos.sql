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
