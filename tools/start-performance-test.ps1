Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
# A separate loopback server and temporary data are managed by the panel.
# If a panel is already open, use its perf command instead.
& (Join-Path $ProjectRoot 'ServerManager.ps1') -PerformanceEnabled -NoStart
exit $LASTEXITCODE
