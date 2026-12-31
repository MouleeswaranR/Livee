param(
    [switch]$SkipChecks
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Assert-DateEExit { if ($LASTEXITCODE -ne 0) { throw "Packaging command failed ($LASTEXITCODE)" } }

if (!$SkipChecks) {
    npm.cmd run lint; Assert-DateEExit
    npm.cmd run check; Assert-DateEExit
}
npm.cmd run build; Assert-DateEExit

$out = Resolve-Path '.local' | ForEach-Object { Join-Path $_ 'release' }
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force -Path $out | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $out 'modules') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $out 'infra') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $out 'docs') | Out-Null

Copy-Item -Recurse -Force 'dist' (Join-Path $out 'dist')
Copy-Item -Force '.local/modules/index.js' (Join-Path $out 'modules/index.js')
Copy-Item -Force 'infra/compose.yml','infra/config.mjs','infra/build.mjs','infra/stack.ps1','infra/pass.mjs','infra/operator.mjs','infra/seed.mjs','infra/backup.mjs','infra/restore.mjs' (Join-Path $out 'infra')
Copy-Item -Force 'Start.ps1','package.json','package-lock.json','.node-version' $out
foreach ($doc in @('docs/OPERATOR_GUIDE.md','docs/PERFORMANCE_BUDGET.md','docs/ASSET_LICENSES.md','docs/README.md')) {
    if (Test-Path $doc) { Copy-Item -Force $doc (Join-Path $out 'docs') }
}

$hashFile = { param($p) (Get-FileHash -Algorithm SHA256 -Path $p).Hash.ToLower() }
$manifest = @{
    packagedAt = (Get-Date).ToUniversalTime().ToString('o')
    nodeVersion = (Get-Content '.node-version' -Raw).Trim()
    files = @{
        'dist/index.html' = & $hashFile (Join-Path $out 'dist/index.html')
        'dist/sw.js' = & $hashFile (Join-Path $out 'dist/sw.js')
        'modules/index.js' = & $hashFile (Join-Path $out 'modules/index.js')
    }
    containsSecrets = $false
}
$manifest | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 (Join-Path $out 'release-manifest.json')
Write-Host "Local release bundle ready at $out (no secrets or database data included)."
