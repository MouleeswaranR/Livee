param(
    [ValidateSet('dev','test')][string]$Mode = 'dev',
    [ValidateSet('start','stop','restart','seed','reset','status')][string]$Action = 'start',
    [long]$Time = 1800000000000,
    [int]$QuietMs = 60000
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:DATEE_MODE = $Mode
$env:DATEE_PORT = if ($Mode -eq 'test') { '17350' } else { '7350' }
$env:DATEE_TIME = "$Time"
$env:DATEE_QUIET_MS = "$QuietMs"
$composeArgs = @('compose','-p',"datee-$Mode",'-f','infra/compose.yml')
function Assert-DateEExit { if ($LASTEXITCODE -ne 0) { throw "DateE command failed ($LASTEXITCODE)" } }
node infra/config.mjs $Mode
Assert-DateEExit
if ($Action -in @('seed','reset')) {
    if ($Mode -ne 'test') { throw 'Fixtures require the isolated test stack.' }
    node infra/seed.mjs $Action
    Assert-DateEExit
    exit
}
if ($Action -eq 'status') { docker @composeArgs ps; Assert-DateEExit; exit }
if ($Action -in @('restart','stop')) {
    docker @composeArgs down --timeout 120
    Assert-DateEExit
    if ($Action -eq 'stop') { exit }
}
node infra/build.mjs
Assert-DateEExit
docker @composeArgs up -d --wait --wait-timeout 240 --force-recreate nakama
Assert-DateEExit
Invoke-RestMethod "http://127.0.0.1:$($env:DATEE_PORT)/healthcheck" | Out-Null
if ($Mode -eq 'test') { node infra/seed.mjs seed; Assert-DateEExit }
