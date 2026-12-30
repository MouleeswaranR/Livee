param()
$ErrorActionPreference = 'Stop'
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$scripts = 'C:\Users\ffmou\Desktop\plans\DateE\work\DateE\scripts\blender'

Write-Host "=== Optimizing Phase 1 & 2 GLBs (merge static by material) ==="
& $blender --background --python-exit-code 1 --python "$scripts\optimize_exports.py"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== Running Phase 3: Modular Asset Libraries ==="
& $blender --background --python-exit-code 1 --python "$scripts\build_phase3_libraries.py"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== Running Phases 4-6: Districts 02-12 & Fantasy Realms ==="
& $blender --background --python-exit-code 1 --python "$scripts\build_phase4_districts.py"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== Running Asset Validation Pipeline ==="
node (Join-Path (Split-Path $scripts -Parent) 'asset-pipeline\validate_assets.mjs')
exit $LASTEXITCODE
