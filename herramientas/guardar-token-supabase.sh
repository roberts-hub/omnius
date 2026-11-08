#!/bin/bash
# SPECTRE · guarda el token de administración de Supabase que está en el portapapeles (sin mostrarlo).
# Uso: copia el token nuevo (empieza con sbp_) y corre:
#   bash herramientas/guardar-token-supabase.sh            → token sin vencimiento
#   bash herramientas/guardar-token-supabase.sh 2027-11-08 → token que vence ese día
# Lo prueba contra Supabase antes de guardarlo, respalda el anterior y borra el portapapeles.
set -euo pipefail
PRIV="$(cd "$(dirname "$0")/.." && pwd)/privado"
REF=$(python3 -c "import json;print(json.load(open('$PRIV/supabase.json'))['ref'])")
NUEVO=$(pbpaste | tr -d '[:space:]')

if [[ "$NUEVO" != sbp_* ]]; then echo "✗ El portapapeles no tiene un token de Supabase (debe empezar con sbp_)."; exit 1; fi
CODIGO=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $NUEVO" "https://api.supabase.com/v1/projects/$REF")
if [[ "$CODIGO" != "200" ]]; then echo "✗ Supabase rechazó el token (respuesta $CODIGO). No se cambió nada."; exit 1; fi

[[ -f "$PRIV/supabase-token.txt" ]] && cp "$PRIV/supabase-token.txt" "$PRIV/supabase-token-anterior.txt"
printf "%s" "$NUEVO" > "$PRIV/supabase-token.txt"
chmod 600 "$PRIV/supabase-token.txt" "$PRIV/supabase-token-anterior.txt" 2>/dev/null || true
if [[ -n "${1:-}" ]]; then printf "%s" "$1" > "$PRIV/supabase-token-vence.txt"; else rm -f "$PRIV/supabase-token-vence.txt"; fi
printf "" | pbcopy
echo "✓ Token nuevo guardado y probado. Vence: ${1:-nunca}. Portapapeles borrado."
