#!/bin/sh
# Une en un solo archivo todo lo que hay que correr en un proyecto NUEVO de Supabase.
# Uso: sh supabase/armar_instalacion.sh
set -e
cd "$(dirname "$0")"
OUT=instalar_todo.sql
{
  echo "-- ============================================================================"
  echo "-- Global Funding · INSTALACIÓN COMPLETA DE LA BASE DE DATOS (un solo paso)"
  echo "-- Supabase → SQL Editor → New query → pega TODO este archivo → Run."
  echo "-- Úsalo en un proyecto NUEVO. Incluye, en orden: schema.sql, las migraciones 002 a 013"
  echo "-- de la plataforma y las tablas de la web (prospectos y reclamaciones)."
  echo "-- Generado con: sh supabase/armar_instalacion.sh (no editar a mano)."
  echo "-- ============================================================================"
  for f in schema.sql migrations/*.sql prospectos.sql reclamaciones.sql; do
    echo; echo "-- ----------------------------------------------------------------------------"
    echo "-- $(basename "$f")"
    echo "-- ----------------------------------------------------------------------------"
    cat "$f"
  done
} > "$OUT"
echo "Listo: supabase/$OUT"
