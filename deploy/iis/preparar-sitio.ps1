# Preparacion UNICA de un proyecto en un servidor IIS. La ejecuta un ADMINISTRADOR (no el usuario
# de despliegue). Crea las carpetas, el pool y las aplicaciones, y da al usuario de despliegue solo
# los permisos que necesita. NO se ha ejecutado aun: revisar cada paso antes de correrlo.
#
# Uso (PowerShell como administrador):
#   .\preparar-sitio.ps1 -Proyecto GestionMecanica -UsuarioDespliegue svc-vita-deploy -SitioIis 'Default Web Site'
#
# Solo ASCII a proposito (Windows PowerShell 5.1).
param(
    [Parameter(Mandatory = $true)][string]$Proyecto,
    [Parameter(Mandatory = $true)][string]$UsuarioDespliegue,
    [string]$SitioIis = 'Default Web Site',
    [string]$Raiz = 'C:\inetpub\wwwroot'
)
$ErrorActionPreference = 'Stop'
Import-Module WebAdministration

if ($Proyecto -notmatch '^[A-Za-z0-9]+$') { throw 'Proyecto: solo letras y numeros.' }

$api = Join-Path $Raiz "api$Proyecto"
$app = Join-Path $Raiz "app$Proyecto"
$pwa = Join-Path $Raiz "pwa$Proyecto"
$pool = "pool-$Proyecto"

New-Item -ItemType Directory -Force -Path $api, $app, $pwa, "C:\despliegue\$Proyecto", "C:\respaldos-despliegue\$Proyecto" | Out-Null

# Pool propio, sin codigo administrado: la API .NET corre con el modulo ASP.NET Core.
if (-not (Test-Path "IIS:\AppPools\$pool")) { New-WebAppPool -Name $pool | Out-Null }
Set-ItemProperty "IIS:\AppPools\$pool" -Name managedRuntimeVersion -Value ''

foreach ($par in @(@("api$Proyecto", $api), @("app$Proyecto", $app), @("pwa$Proyecto", $pwa))) {
    $ruta = "IIS:\Sites\$SitioIis\$($par[0])"
    if (-not (Test-Path $ruta)) { New-WebApplication -Name $par[0] -Site $SitioIis -PhysicalPath $par[1] -ApplicationPool $pool | Out-Null }
}

# El usuario de despliegue escribe en las carpetas del proyecto y en sus carpetas de trabajo, nada mas.
foreach ($carpeta in @($api, $app, $pwa, "C:\despliegue\$Proyecto", "C:\respaldos-despliegue\$Proyecto")) {
    icacls $carpeta /grant "${UsuarioDespliegue}:(OI)(CI)M" | Out-Null
}
# El pool lee el codigo y escribe logs y subidas de la API.
icacls $api /grant "IIS AppPool\${pool}:(OI)(CI)RX" | Out-Null
foreach ($sub in @('logs', 'Uploads')) {
    $d = Join-Path $api $sub
    New-Item -ItemType Directory -Force -Path $d | Out-Null
    icacls $d /grant "IIS AppPool\${pool}:(OI)(CI)M" | Out-Null
}

Write-Output "Listo: $api y $app sobre el pool $pool."
Write-Output "FALTA (manual): crear $api\appsettings.Production.json con ConnectionStrings:Principal (ver docs/despliegue.md)."
Write-Output "Despues de crearlo, limitar su lectura: icacls $api\appsettings.Production.json /inheritance:r /grant 'IIS AppPool\${pool}:R' 'Administrators:F'"
