#!/usr/bin/env bash
# Verifica, SOLO EN LECTURA, que un repositorio .NET + Angular cumple el contrato de la plantilla ISTPET.
# Uso:  scripts/verificar-app.sh <ruta-del-repo>
# Salida: [OK] cumple, [FALTA] bloquea el despliegue, [AVISO] revisar / crear un issue. Código de salida 1 si hay [FALTA].
# Solo mira archivos versionados (git ls-files): no lee .env ni appsettings reales ni imprime contenido de secretos.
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

echo "== Repositorio: $(basename "$(pwd)")  (rama: $(git branch --show-current))"
echo "-- Estructura"
tiene '^backend/' && ok "carpeta backend/ en la raíz" || falta "no hay backend/ en la raíz (mover con git mv; ver docs/incorporar-una-app.md)"
tiene '^web/package\.json$' && ok "SPA en web/ (package.json)" || falta "no hay web/package.json (mover la SPA a web/ con git mv)"
N=$(printf '%s\n' "$F" | grep -Ec '\.sln$'); [ "$N" -ge 1 ] && ok "solución .NET ($N .sln)" || falta "sin archivo .sln"
tiene '^\.gitlab-ci\.yml$' && ok ".gitlab-ci.yml" || falta "falta .gitlab-ci.yml (copiar el de la plantilla)"
tiene '^deploy/iis/desplegar\.ps1$' && ok "deploy/iis/desplegar.ps1" || falta "falta deploy/iis/ (copiar de la plantilla)"
tiene '^deploy/ca/istpet-internal-ca\.crt$' && ok "deploy/ca (CA interna)" || falta "falta deploy/ca/istpet-internal-ca.crt (publicar:production la necesita)"
tiene '^\.gitlab/merge_request_templates/' && ok ".gitlab/ (plantillas de MR e issue)" || falta "falta .gitlab/ (copiar de la plantilla)"
tiene '^CHANGELOG\.md$' && ok "CHANGELOG.md" || falta "falta CHANGELOG.md con la primera entrada '## [X.Y.Z]' (etiquetar:release la lee)"
tiene '^README\.md$' && ok "README.md" || aviso "sin README.md"
echo "-- Versiones"
TF=$(git ls-files '*.csproj' | while read -r f; do grep -hoE '<TargetFramework[s]?>[^<]+' "$f" 2>/dev/null; done | sed 's/<[^>]*>//' | sort -u | tr '\n' ' ')
case "$TF" in *net10.0*) ok ".NET: $TF";; *) aviso ".NET: ${TF:-no detectado} (objetivo: net10.0; issue de actualización)";; esac
PJ=$(git ls-files '*package.json' | grep -vE 'node_modules|opencode' | grep -E '(web|Web|Frontend|frontend)/package\.json$' | head -1)
if [ -n "$PJ" ]; then
  ANG=$(grep -oE '"@angular/core": *"[^"]+"' "$PJ" | grep -oE '[0-9]+' | head -1)
  [ "${ANG:-0}" -ge 22 ] 2>/dev/null && ok "Angular $ANG" || aviso "Angular ${ANG:-?} (objetivo: 22; issue de actualización)"
fi
EF=$(git ls-files '*.csproj' | while read -r f; do grep -hoE 'Pomelo\.EntityFrameworkCore\.MySql" Version="[^"]+"' "$f" 2>/dev/null; done | sort -u | tr '\n' ' ')
[ -n "$EF" ] && echo "[INFO]  Pomelo: $EF" || aviso "no se detectó Pomelo.EntityFrameworkCore.MySql (¿otra base de datos?)"
echo "-- Contrato de despliegue"
grep -rEqs 'MapHealthChecks\("/health/live"' --include=*.cs . 2>/dev/null && ok "GET /health/live" || falta "no hay MapHealthChecks(\"/health/live\"): el despliegue comprueba la salud ahí (anónimo, 200)"
grep -rEqs 'MapHealthChecks\("/health/ready"' --include=*.cs . 2>/dev/null && ok "GET /health/ready" || aviso "no hay /health/ready (comprueba la base de datos; informativo en el despliegue)"
grep -rEqs 'FallbackPolicy' --include=*.cs . 2>/dev/null && ok "autenticación por defecto (FallbackPolicy)" || aviso "sin FallbackPolicy: confirmar que todo endpoint exige usuario salvo los /health"
grep -rEqs 'AllowAnyOrigin' --include=*.cs . 2>/dev/null && aviso "CORS abierto (AllowAnyOrigin): restringir" || ok "sin CORS abierto"
EN=$(printf '%s\n' "$F" | grep -E 'environments?/environment[^/]*\.ts$|public/config\.json$' | tr '\n' ' '); echo "[INFO]  SPA, archivos de entorno versionados: ${EN:-ninguno}"
echo "-- Seguridad del repositorio"
S=$(printf '%s\n' "$F" | grep -iE '(^|/)\.env$|(^|/)\.env\.(prod|production|local)|\.(pfx|p12|key|jks|pem)$|(^|/)appsettings\.(Production|Staging)\.json$|(^|/)secrets?([./]|$)|(^|/)[^/]*(token|secret|password|credencial)[^/]*\.(md|txt|json|env|ya?ml)$' | grep -viE 'example|sample|\.pub$|public|^docs/|/docs/' || true)
[ -z "$S" ] && ok "ningún nombre de archivo sospechoso versionado" || { aviso "archivos con nombre sospechoso versionados (NO se leyeron; revisar con gitleaks):"; printf '          %s\n' $S; }
tiene '^\.github/workflows/' && aviso "tiene .github/workflows: se eliminan al migrar (los reemplaza .gitlab-ci.yml)"
tiene '(^|/)(node_modules|bin|obj|dist)/' && aviso "hay node_modules/bin/obj/dist versionados" || ok "sin node_modules/bin/obj/dist versionados"
command -v gitleaks >/dev/null 2>&1 && aviso "gitleaks instalado: ejecuta 'gitleaks detect --redact' sobre el HISTORIAL completo y avisa al responsable (no pegues hallazgos)" || aviso "gitleaks no instalado: el escaneo del historial lo hace el CI al subir (gitflow:secretos)"
echo "-- Resumen: $([ $FALTA -eq 0 ] && echo 'sin bloqueos' || echo 'HAY BLOQUEOS ([FALTA])')"
exit $FALTA
