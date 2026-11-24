# Despliegue de UNA aplicacion .NET + Angular en IIS, por SSH, como el usuario de despliegue
# (sin privilegios de administrador). Se parametriza por proyecto: no hay nombres fijos.
#
# Convencion del servidor (una carpeta por proyecto bajo el sitio):
#   <Raiz>\app<Proyecto>   SPA Angular   ->  http://servidor/app<Proyecto>/
#   <Raiz>\api<Proyecto>   API .NET      ->  http://servidor/api<Proyecto>/
#
# Uso:
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:\despliegue\Vita-dev\desplegar.ps1 `
#       -Proyecto Vita -Entorno dev -Raiz C:\inetpub\sitios\vita-dev -UrlBase http://127.0.0.1:8091 `
#       -ApiDll MechanicCar.Api.dll -Zip C:\despliegue\Vita-dev\release.zip
# Revertir:
#   ... -Proyecto GestionMecanica -ApiDll Istpet.Plantilla.Api.dll -Rollback <carpeta de C:\respaldos-despliegue\<Proyecto>>
#
# Solo ASCII a proposito: Windows PowerShell 5.1 lee mal los scripts en UTF-8 sin BOM.
# Basado en el script probado en la .28 (AmmiOnline, 2026-10-21); NO se ha ejecutado aun contra la .10.
param(
    [Parameter(Mandatory = $true)][string]$Proyecto,
    [Parameter(Mandatory = $true)][string]$ApiDll,
    [string]$Zip,
    [string]$Rollback,
    [string]$Raiz = 'C:\inetpub\wwwroot',
    [string]$UrlBase = 'http://localhost',
    # Entorno (dev, stg, prod...). Develop y staging comparten servidor: sin esto, sus carpetas de
    # trabajo y de respaldo se pisarian. Con -Entorno quedan en <Proyecto>-<Entorno>.
    [string]$Entorno = '',
    [int]$Conservar = 5,
    # Solo para SPA que leen config.json al iniciar. Esta app compila la URL de la API (environment.ts): no se usa.
    [switch]$EscribirConfigSpa,
    # Produccion: no borra NADA en la carpeta de la SPA (sin espejo). Los archivos antiguos con hash quedan; solo se anade y sobrescribe.
    [switch]$SinPurgar
)
$ErrorActionPreference = 'Stop'

if ($Proyecto -notmatch '^[A-Za-z0-9]+$') { throw 'Proyecto: solo letras y numeros.' }
if ($Entorno -and $Entorno -notmatch '^[A-Za-z0-9]+$') { throw 'Entorno: solo letras y numeros.' }

$Api       = Join-Path $Raiz "api$Proyecto"
$App       = Join-Path $Raiz "app$Proyecto"
$Pwa       = Join-Path $Raiz "pwa$Proyecto"
$Sufijo    = if ($Entorno) { "-$Entorno" } else { '' }
$Trabajo   = "C:\despliegue\$Proyecto$Sufijo"
$Respaldo  = "C:\respaldos-despliegue\$Proyecto$Sufijo"
$UrlApp    = "$UrlBase/app$Proyecto/"
$UrlSalud  = "$UrlBase/api$Proyecto/health/live"
# Ruta con la que el navegador llega a la API; se escribe en config.json de la SPA.
$ApiBase   = "/api$Proyecto"

# Nunca se sobrescriben: configuracion del servidor (cadena de conexion), datos subidos y logs.
$NoTocarArchivos = @('appsettings*.json', 'web.config', 'app_offline.htm')
$NoTocarCarpetas = @('Uploads', 'logs', 'OLD')

New-Item -ItemType Directory -Force -Path $Trabajo, $Respaldo | Out-Null

function Copiar {
    param([string]$Origen, [string]$Destino, [bool]$Espejo)
    $modo = if ($Espejo) { '/MIR' } else { '/E' }   # /E no borra nada en el destino
    for ($i = 1; $i -le 3; $i++) {
        $salida = robocopy $Origen $Destino $modo /XF @NoTocarArchivos /XD @NoTocarCarpetas /R:3 /W:5 /NJH /NJS /NP /NDL
        if ($LASTEXITCODE -lt 8) { return }
        Write-Output "robocopy codigo $LASTEXITCODE (intento $i de 3) en ${Destino}."
        $salida | Where-Object { $_ -match 'ERROR|Error|Acceso|denegado|process cannot|proceso no' } | Select-Object -First 8 | ForEach-Object { Write-Output "   $_" }
        Start-Sleep -Seconds 10
    }
    throw "robocopy fallo tras 3 intentos: $Origen -> $Destino"
}

function Estado-Http {
    param([string]$Url)
    try {
        return [int](Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 30).StatusCode
    } catch [System.Net.WebException] {
        if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
        return 0
    }
}

function Comprobar-Salud {
    # Una API recien reciclada puede tardar en arrancar: hasta 6 intentos, 5 s entre ellos.
    # /health/live no toca la base de datos: comprueba que el proceso arranco. La base se
    # verifica con /health/ready, que aqui solo se informa (una BD caida no debe provocar un retroceso).
    $app = 0; $api = 0
    for ($i = 1; $i -le 6; $i++) {
        Start-Sleep -Seconds 5
        $app = Estado-Http $UrlApp
        $api = Estado-Http $UrlSalud
        Write-Output "Salud (intento $i): app=$app api=$api"
        if ($app -eq 200 -and $api -eq 200) {
            $listo = Estado-Http ($UrlSalud -replace 'live$', 'ready')
            Write-Output "Informativo: /health/ready = $listo (200 = la API llega a MySQL)"
            return
        }
    }
    throw "Salud incorrecta: app=$app api=$api"
}

function Esperar-Api-Liberada {
    # Tras app_offline.htm, IIS tarda en soltar los archivos. Se espera a poder abrir la DLL en exclusiva.
    $dll = Join-Path $Api $ApiDll
    if (-not (Test-Path $dll)) { return }
    for ($i = 1; $i -le 30; $i++) {
        try {
            $f = [System.IO.File]::Open($dll, 'Open', 'ReadWrite', 'None')
            $f.Close()
            return
        } catch { Start-Sleep -Seconds 2 }
    }
    Write-Output 'Aviso: la DLL de la API sigue bloqueada tras 60 s; se intenta copiar igualmente.'
}

function Escribir-Config-Spa {
    if (-not $EscribirConfigSpa) { return }
    # La SPA lee config.json al iniciar. En IIS la API cuelga de /api<Proyecto>.
    $json = '{ "apiBaseUrl": "' + $ApiBase + '" }'
    [System.IO.File]::WriteAllText((Join-Path $App 'config.json'), $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Primer-Web-Config {
    # web.config esta en la lista de "no tocar" (el servidor puede tener ajustes propios),
    # asi que solo se instala el del paquete si todavia no existe.
    param([string]$Origen, [string]$Destino)
    $o = Join-Path $Origen 'web.config'
    $d = Join-Path $Destino 'web.config'
    if ((Test-Path $o) -and -not (Test-Path $d)) {
        # El web.config de la SPA usa <rewrite> (URL Rewrite). Sin el modulo, IIS responde 500.19 y la app deja de funcionar.
        if ($Destino -eq $App -and -not (Test-Path (Join-Path $env:windir 'system32\inetsrv\rewrite.dll'))) {
            Write-Output "AVISO: no se instala el web.config de la SPA en $Destino porque falta el modulo URL Rewrite de IIS; la SPA queda sin reescritura de rutas."
            return
        }
        Copy-Item $o $d; Write-Output "web.config instalado en $Destino"
    }
}

function Restaurar {
    param([string]$Carpeta)
    Copiar (Join-Path $Carpeta 'api') $Api $false
    Copiar (Join-Path $Carpeta 'app') $App $true
    if (Test-Path (Join-Path $Carpeta 'pwa')) { Copiar (Join-Path $Carpeta 'pwa') $Pwa $true }
}

function Con-Api-Fuera-De-Linea {
    param([scriptblock]$Accion)
    $marca = Join-Path $Api 'app_offline.htm'
    Set-Content -Path $marca -Value '<html><body>Actualizando, vuelva en unos minutos.</body></html>' -Encoding ascii
    try {
        Esperar-Api-Liberada
        & $Accion
    } finally {
        Remove-Item $marca -Force -ErrorAction SilentlyContinue
        if (Test-Path $marca) { Write-Output "ATENCION: no se pudo borrar $marca; la API seguira en 503 hasta borrarlo." }
    }
}

if (-not (Test-Path $Api) -or -not (Test-Path $App)) {
    throw "Faltan las carpetas del sitio ($Api, $App). Las crea una vez un administrador con preparar-sitio.ps1."
}

if ($Rollback) {
    $carpeta = Join-Path $Respaldo $Rollback
    if (-not (Test-Path (Join-Path $carpeta 'api'))) { throw "No existe el respaldo $carpeta" }
    Con-Api-Fuera-De-Linea { Restaurar $carpeta }
    Escribir-Config-Spa
    Comprobar-Salud
    Write-Output "Revertido a $Rollback"
    exit 0
}

if (-not $Zip -or -not (Test-Path $Zip)) { throw 'Falta -Zip o el archivo no existe' }

$id = (Get-Date).ToString('yyyyMMdd-HHmmss')
$prep = Join-Path $Trabajo "preparado-$id"
$exito = $false
try {
    Expand-Archive -Path $Zip -DestinationPath $prep -Force
    if (-not (Test-Path (Join-Path $prep "api\$ApiDll"))) { throw "El paquete no trae la API ($ApiDll)" }
    if (-not (Test-Path (Join-Path $prep 'app\index.html'))) { throw 'El paquete no trae la app' }

    # 1. Respaldo del estado actual (codigo; no incluye Uploads, logs ni la configuracion del servidor).
    $copia = Join-Path $Respaldo $id
    Copiar $Api (Join-Path $copia 'api') $false
    Copiar $App (Join-Path $copia 'app') $false
    if (Test-Path $Pwa) { Copiar $Pwa (Join-Path $copia 'pwa') $false }
    Write-Output "Respaldo: $copia"

    # 2. Despliegue; si algo falla, se restaura el respaldo.
    try {
        Primer-Web-Config (Join-Path $prep 'api') $Api
        Primer-Web-Config (Join-Path $prep 'app') $App
        Con-Api-Fuera-De-Linea { Copiar (Join-Path $prep 'api') $Api $false }
        Copiar (Join-Path $prep 'app') $App (-not $SinPurgar)
        if (Test-Path (Join-Path $prep 'pwa')) {
            if (-not (Test-Path $Pwa)) { New-Item -ItemType Directory -Path $Pwa -Force | Out-Null }
            Primer-Web-Config (Join-Path $prep 'pwa') $Pwa
            Copiar (Join-Path $prep 'pwa') $Pwa (-not $SinPurgar)
            Write-Output "PWA desplegada en $Pwa"
        }
        Escribir-Config-Spa
        Comprobar-Salud
        $exito = $true
    } catch {
        Write-Output "FALLO: $($_.Exception.Message). Restaurando $id"
        Con-Api-Fuera-De-Linea { Restaurar $copia }
        Escribir-Config-Spa
        try { Comprobar-Salud; Write-Output 'Restaurado correctamente: el sitio esta como antes del intento.' }
        catch { Write-Output "ATENCION tras restaurar: $($_.Exception.Message). Un administrador debe reciclar el pool." }
    }
} finally {
    # Se limpia siempre el paquete preparado y el zip (el respaldo se conserva).
    Remove-Item $prep -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $Zip -Force -ErrorAction SilentlyContinue
}

if (-not $exito) { exit 1 }

# 3. Respaldos antiguos.
Get-ChildItem $Respaldo -Directory | Sort-Object Name -Descending | Select-Object -Skip $Conservar |
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Write-Output "Despliegue correcto: $id"
