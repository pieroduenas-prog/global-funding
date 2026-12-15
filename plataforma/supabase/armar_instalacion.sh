#!/bin/sh
# Une en un solo archivo todo lo que hay que correr en un proyecto NUEVO de Supabase.
# Uso: sh supabase/armar_instalacion.sh [ruta a gf-web]   (por defecto ../gf-web)
set -e
cd "$(dirname "$0")"
WEB="${1:-../../gf-web}"
OUT=instalar_todo.sql
{
  echo "-- ============================================================================"
  echo "-- Global Funding · INSTALACIÓN COMPLETA DE LA BASE DE DATOS (un solo paso)"
  echo "-- Supabase → SQL Editor → New query → pega TODO este archivo → Run."
  echo "-- Úsalo en un proyecto NUEVO. Incluye, en orden: schema.sql, las migraciones 002 a 011"
  echo "-- de la ficha y las tablas de la web (gf-web: prospectos y reclamaciones)."
  echo "-- Generado con: sh supabase/armar_instalacion.sh (no editar a mano)."
  echo "-- ============================================================================"
  for f in schema.sql migrations/*.sql "$WEB/supabase/prospectos.sql" "$WEB/supabase/reclamaciones.sql"; do
    echo; echo "-- ----------------------------------------------------------------------------"
    echo "-- $(basename "$f")"
    echo "-- ----------------------------------------------------------------------------"
    cat "$f"
  done
} > "$OUT"
echo "Listo: supabase/$OUT"
