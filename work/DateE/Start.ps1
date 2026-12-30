$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ((node -v) -ne 'v24.12.0' -or (npm.cmd -v) -notin @('11.6.2','11.7.0')) { throw 'Use Node 24.12.0 and npm 11.6.2 or 11.7.0' }
if (!(Test-Path node_modules/.package-lock.json)) {
    npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
}
& ./infra/stack.ps1 -Mode dev
npm.cmd run dev -- --open
