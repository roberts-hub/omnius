#!/bin/bash
# SPECTRE · guarda el token de la Conversions API de Meta que está en el portapapeles (sin mostrarlo).
# Uso: en el Administrador de eventos → conjunto de datos SPECTRE → Configuración → "Generar token de acceso" → Copiar,
#   y luego: bash herramientas/guardar-token-meta.sh
# Lo prueba contra Meta (un evento de prueba con test_event_code) antes de guardarlo en privado/meta-capi-token.txt (permisos 600),
# respalda el anterior y borra el portapapeles. El token nunca se imprime.
set -euo pipefail
PRIV="$(cd "$(dirname "$0")/.." && pwd)/privado"
PIXEL="1174263741904459"
NUEVO=$(pbpaste | tr -d '[:space:]')

if [[ ! "$NUEVO" =~ ^EAA[A-Za-z0-9]{20,}$ ]]; then echo "✗ El portapapeles no tiene un token de Meta (debe empezar con EAA)."; exit 1; fi
# El token de la API de conversiones solo sirve para ENVIAR eventos (no puede leer el conjunto de datos), así que la
# prueba es mandar un PageView marcado con test_event_code: solo aparece en "Probar eventos" y no cuenta para anuncios.
AHORA=$(date +%s)
CUERPO="{\"data\":[{\"event_name\":\"PageView\",\"event_time\":$AHORA,\"action_source\":\"website\",\"event_source_url\":\"https://spectrecolor.com/\",\"user_data\":{\"client_ip_address\":\"203.0.113.10\",\"client_user_agent\":\"SPECTRE prueba de token\"}}],\"test_event_code\":\"TEST$AHORA\"}"
RESP=$(curl -s -H "Authorization: Bearer $NUEVO" -H "Content-Type: application/json" -d "$CUERPO" "https://graph.facebook.com/v26.0/$PIXEL/events")
if [[ "$RESP" != *'"events_received":1'* ]]; then echo "✗ Meta no aceptó el evento de prueba: $(printf "%s" "$RESP" | sed -E 's/EAA[A-Za-z0-9]+/EAA…/g' | head -c 300). No se cambió nada."; exit 1; fi

[[ -f "$PRIV/meta-capi-token.txt" ]] && cp "$PRIV/meta-capi-token.txt" "$PRIV/meta-capi-token-anterior.txt"
printf "%s" "$NUEVO" > "$PRIV/meta-capi-token.txt"
chmod 600 "$PRIV/meta-capi-token.txt" "$PRIV/meta-capi-token-anterior.txt" 2>/dev/null || true
printf "" | pbcopy
echo "✓ Token de Meta guardado y probado (${NUEVO:0:4}…, ${#NUEVO} caracteres). Portapapeles borrado."
