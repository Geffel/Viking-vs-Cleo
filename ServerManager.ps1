param(
    [switch]$PerformanceEnabled,
    [switch]$NoStart,
    [switch]$Unlock
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot
. (Join-Path $ProjectRoot 'tools\local-node-runtime.ps1')

try {
    $lockPath = Join-Path $ProjectRoot '.server-manager\manager.lock'
    if (-not $Unlock -and (Test-Path -LiteralPath $lockPath)) {
        throw 'En manager kor redan eller lamnade ett las. Anvand den oppna panelen, eller -Unlock nar tidigare processer avslutats.'
    }
    # The panel uses only Node built-ins; starting the game also needs its deps.
    $runtime = if ($Unlock) {
        Install-VvcNodeRuntime -ProjectRoot $ProjectRoot
    } else {
        Initialize-VvcRuntime -ProjectRoot $ProjectRoot
    }
    $managerArguments = @((Join-Path $ProjectRoot 'tools\server-manager.mjs'))
    if (-not $NoStart -and -not $Unlock) { $managerArguments += '--start' }
    if ($PerformanceEnabled) { $managerArguments += '--performance' }
    if ($Unlock) { $managerArguments += '--unlock' }
    & $runtime.Node @managerArguments
    exit $LASTEXITCODE
}
catch {
    Write-Error $_.Exception.Message
    exit 1
}
