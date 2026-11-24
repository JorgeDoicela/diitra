#!/usr/bin/env bash
# Verifica, SOLO EN LECTURA, que un repositorio cumple el contrato de la plantilla global 2.0 (ADR 0009).
# Revisa únicamente los módulos activos (MODULO_* en .gitlab-ci.yml).
# Uso:  scripts/verificar-app-movil.sh <ruta-del-repo>
# Salida: [OK] cumple, [FALTA] bloquea el despliegue, [AVISO] revisar / crear un issue.
set -u
R="${1:?Uso: $0 <ruta-del-repo>}"
cd "$R" || exit 2
git rev-parse --git-dir >/dev/null 2>&1 || { echo "No es un repositorio git: $R"; exit 2; }
FALTA=0
ok()    { printf '[OK]    %s\n' "$1"; }
falta() { printf '[FALTA] %s\n' "$1"; FALTA=1; }
aviso() { printf '[AVISO] %s\n' "$1"; }
F="$(git ls-files)"
tiene() { printf '%s\n' "$F" | grep -Eq "$1"; }

# Lee una variable del bloque de configuración de .gitlab-ci.yml (valor entre comillas).
var() {
  [ -f .gitlab-ci.yml ] || return 0
  sed -n "s/^[[:space:]]*$1:[[:space:]]*[\"']\([^\"']*\)[\"'].*/\1/p" .gitlab-ci.yml | head -n1
}
activo() { [ "$(var "$1")" = "true" ]; }

# Comprueba el contrato de scripts de un componente JavaScript, salvo que tenga comando propio.
contrato() {
  local dir="$1" script="$2" propio="$3"
  if [ -n "$(var "$propio")" ]; then
    ok "$dir: '$script' reemplazado por $propio"
  elif [ ! -f "$dir/package.json" ]; then
    falta "$dir/package.json no existe y $propio está vacío"
  elif grep -q "\"$script\"" "$dir/package.json"; then
    ok "$dir/package.json define \"$script\""
  else
    falta "$dir/package.json no define \"$script\" (o define $propio)"
  fi
}

WEB_DIR="$(var WEB_DIR)"; WEB_DIR="${WEB_DIR:-web}"
MOBILE_DIR="$(var MOBILE_DIR)"; MOBILE_DIR="${MOBILE_DIR:-mobile}"

echo "== Repositorio: $(basename "$(pwd)")  (rama: $(git branch --show-current 2>/dev/null || echo 'desconocida'))"
echo "   Plantilla: $(var PLANTILLA_APPS_VERSION | sed 's/^$/(sin PLANTILLA_APPS_VERSION: 1.x)/')"

echo "-- Estructura General"
tiene '^\.gitlab-ci\.yml$' && ok ".gitlab-ci.yml" || falta "falta .gitlab-ci.yml"
tiene '^\.gitlab/ci/comun\.gitlab-ci\.yml$' && ok ".gitlab/ci/ de la plantilla 2.0" || falta "falta .gitlab/ci/comun.gitlab-ci.yml (copiar los módulos de la plantilla 2.0)"
tiene '^\.gitlab/merge_request_templates/' && ok ".gitlab/ (plantillas de MR e issue)" || falta "falta .gitlab/merge_request_templates/"
tiene '^deploy/iis/desplegar\.ps1$' && ok "deploy/iis/desplegar.ps1" || falta "falta deploy/iis/"
tiene '^deploy/ca/istpet-internal-ca\.crt$' && ok "deploy/ca (CA interna)" || falta "falta deploy/ca/istpet-internal-ca.crt"
tiene '^CHANGELOG\.md$' && ok "CHANGELOG.md" || falta "falta CHANGELOG.md"
tiene '^AGENTS\.md$' && ok "AGENTS.md" || aviso "sin AGENTS.md (copiar el de la plantilla y completarlo)"
[ "$(var APP_NOMBRE)" = "Plantilla" ] && aviso "APP_NOMBRE sigue en 'Plantilla' (correcto solo en la propia plantilla)" || ok "APP_NOMBRE = $(var APP_NOMBRE)"

echo "-- Módulos activos"
for m in BACKEND WEB PWA ANDROID IOS; do printf '        MODULO_%-8s %s\n' "$m" "$(var MODULO_$m)"; done

if activo MODULO_BACKEND; then
  echo "-- Backend"
  tiene '^backend/' && ok "carpeta backend/ en la raíz" || falta "no hay backend/ en la raíz (mover con git mv)"
  SOL="$(var SOLUCION)"
  [ -n "$SOL" ] && [ -f "$SOL" ] && ok "SOLUCION existe ($SOL)" || falta "SOLUCION no existe: '$SOL'"
  ARR="$(var ARRANQUE)"
  [ -n "$ARR" ] && [ -d "$ARR" ] && ok "ARRANQUE existe ($ARR)" || falta "ARRANQUE no existe: '$ARR'"
  [ -n "$(var DOTNET_IMAGE)" ] && ok "DOTNET_IMAGE = $(var DOTNET_IMAGE)" || falta "DOTNET_IMAGE vacío"
fi

if activo MODULO_WEB; then
  echo "-- Web ($WEB_DIR/)"
  [ -d "$WEB_DIR" ] && ok "carpeta $WEB_DIR/" || falta "no existe $WEB_DIR/"
  contrato "$WEB_DIR" ci:test WEB_PRUEBAS
  contrato "$WEB_DIR" ci:build WEB_CONSTRUIR
fi

if activo MODULO_PWA || activo MODULO_ANDROID || activo MODULO_IOS; then
  echo "-- Móvil ($MOBILE_DIR/, framework: $(var MOVIL_FRAMEWORK))"
  [ -d "$MOBILE_DIR" ] && ok "carpeta $MOBILE_DIR/" || falta "no existe $MOBILE_DIR/"
  contrato "$MOBILE_DIR" ci:test MOBILE_PRUEBAS
fi

if activo MODULO_PWA; then
  echo "-- PWA"
  contrato "$MOBILE_DIR" ci:build PWA_CONSTRUIR
  tiene 'manifest\.json$' && ok "Manifiesto PWA detectado" || aviso "sin manifest.json (recomendado para PWA)"
fi

if activo MODULO_ANDROID || activo MODULO_IOS; then
  echo "-- Tiendas (Fastlane)"
  tiene "^$MOBILE_DIR/fastlane/Fastfile$" && ok "Fastlane configurado ($MOBILE_DIR/fastlane/Fastfile)" || falta "falta $MOBILE_DIR/fastlane/Fastfile (contrato de tiendas)"
  tiene "^$MOBILE_DIR/fastlane/Appfile$" && ok "$MOBILE_DIR/fastlane/Appfile" || falta "falta $MOBILE_DIR/fastlane/Appfile"
  tiene "^$MOBILE_DIR/Gemfile$" && ok "$MOBILE_DIR/Gemfile" || falta "falta $MOBILE_DIR/Gemfile (fastlane por bundler)"
fi

echo "-- Entornos IIS"
for e in DEV STG; do
  [ -n "$(var SITIO_RAIZ_$e)" ] && [ -n "$(var URL_BASE_$e)" ] && ok "SITIO_RAIZ_$e y URL_BASE_$e definidos" \
    || aviso "SITIO_RAIZ_$e / URL_BASE_$e vacíos en .gitlab-ci.yml (definirlos aquí o en Settings > CI/CD > Variables)"
done
grep -q 'vita-dev\|vita-stg' .gitlab-ci.yml 2>/dev/null && falta ".gitlab-ci.yml todavía apunta a los sitios de VITA" || true

echo "-- Seguridad del Repositorio (Cero llaves móviles expuestas)"
S=$(printf '%s\n' "$F" | grep -iE '\.(pfx|p12|key|jks|keystore|mobileprovision)$' || true)
[ -z "$S" ] && ok "cero archivos de llaves (.jks/.p12) versionados" || falta "LLAVES O CERTIFICADOS VERSIONADOS (eliminar del repo y subir a Secure Files): $S"

echo "-- Resumen: $([ $FALTA -eq 0 ] && echo 'sin bloqueos (Listo para GitLab)' || echo 'HAY BLOQUEOS ([FALTA])')"
exit $FALTA
