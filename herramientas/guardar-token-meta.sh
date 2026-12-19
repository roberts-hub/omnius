#!/bin/bash
# SPECTRE · guarda el token de la Conversions API de Meta que está en el portapapeles (sin mostrarlo).
# Uso: en el Administrador de eventos → conjunto de datos SPECTRE → Configuración → "Generar token de acceso" → Copiar,
#   y luego: bash herramientas/guardar-token-meta.sh
# Lo prueba contra Meta (lectura del conjunto de datos) antes de guardarlo en privado/meta-capi-token.txt (permisos 600),
# respalda el anterior y borra el portapapeles. El token nunca se imprime.
set -euo pipefail
PRIV="$(cd "$(dirname "$0")/.." && pwd)/privado"
PIXEL="1174263741904459"
NUEVO=$(pbpaste | tr -d '[:space:]')

if [[ ! "$NUEVO" =~ ^EAA[A-Za-z0-9]{20,}$ ]]; then echo "✗ El portapapeles no tiene un token de Meta (debe empezar con EAA)."; exit 1; fi
CODIGO=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $NUEVO" "https://graph.facebook.com/v26.0/$PIXEL?fields=id,name")
if [[ "$CODIGO" != "200" ]]; then echo "✗ Meta rechazó el token (respuesta $CODIGO). No se cambió nada."; exit 1; fi

[[ -f "$PRIV/meta-capi-token.txt" ]] && cp "$PRIV/meta-capi-token.txt" "$PRIV/meta-capi-token-anterior.txt"
printf "%s" "$NUEVO" > "$PRIV/meta-capi-token.txt"
chmod 600 "$PRIV/meta-capi-token.txt" "$PRIV/meta-capi-token-anterior.txt" 2>/dev/null || true
printf "" | pbcopy
echo "✓ Token de Meta guardado y probado (${NUEVO:0:4}…, ${#NUEVO} caracteres). Portapapeles borrado."
