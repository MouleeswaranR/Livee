param(
    [ValidateSet('dev','test','restore')][string]$Mode = 'dev',
    [ValidateSet('start','stop','restart','seed','reset','status')][string]$Action = 'start',
    [long]$Time = 1800000000000,
    [int]$QuietMs = 60000,
    [string]$Bind = '127.0.0.1'
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if ($Bind -ne '127.0.0.1') {
    if ($Bind -eq '0.0.0.0' -or $Bind -eq '::') { throw 'Wildcard bind refused. Use 127.0.0.1 or a private RFC1918 LAN IPv4 address.' }
    $m = [regex]::Match($Bind, '^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$')
    if (!$m.Success) { throw "Invalid bind IPv4: $Bind" }
    $a = [int]$m.Groups[1].Value; $b = [int]$m.Groups[2].Value
    $isPrivate = ($a -eq 10) -or ($a -eq 172 -and $b -ge 16 -and $b -le 31) -or ($a -eq 192 -and $b -eq 168)
    if (!$isPrivate) { throw "Public bind refused ($Bind). Only loopback or private RFC1918 LAN IPv4 addresses are allowed." }
}
$env:DATEE_MODE = $Mode
$env:DATEE_BIND = $Bind
$env:DATEE_PORT = switch ($Mode) { 'test' { '17350' } 'restore' { '27350' } default { '7350' } }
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
Invoke-RestMethod "http://$($env:DATEE_BIND):$($env:DATEE_PORT)/healthcheck" | Out-Null
if ($Mode -eq 'test') { node infra/seed.mjs seed; Assert-DateEExit }
