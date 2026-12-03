$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:TEMP ("dex-install-" + [guid]::NewGuid())
$installer = (Resolve-Path "release/DEX-AI-Studio-Setup.exe").Path
$process = Start-Process $installer -ArgumentList "/S","/currentuser","/D=$dir" -PassThru -Wait
if ($process.ExitCode -ne 0) { throw "Installer exited $($process.ExitCode)" }
try {
  $env:DEX_TEST_EXE = Join-Path $dir 'DEX AI Studio.exe'
  node scripts/smoke.mjs
  if ($LASTEXITCODE -ne 0) { throw "Installed app smoke test failed" }
} finally {
  Remove-Item Env:DEX_TEST_EXE -ErrorAction SilentlyContinue
  $uninstaller = Join-Path $dir 'Uninstall DEX AI Studio.exe'
  if (Test-Path $uninstaller) {
    $process = Start-Process $uninstaller -ArgumentList '/S',"_?=$dir" -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "Uninstaller exited $($process.ExitCode)" }
  }
}
