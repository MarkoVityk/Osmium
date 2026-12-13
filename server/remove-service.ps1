<#
  Stop and remove the Osmium Windows service. Leaves the site files alone.
#>
[CmdletBinding()]
param([string]$NssmPath = '')

$ErrorActionPreference = 'Stop'
$ServiceName = 'Osmium'

if ($ServiceName -ne 'Osmium') {
    throw "Refusing to run for service name '$ServiceName'. This script only manages Osmium."
}

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'This script needs administrator rights.'
}

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (-not $NssmPath) { $NssmPath = Join-Path $repoRoot '..\service\nssm.exe' }

if (-not (Test-Path -LiteralPath $NssmPath)) {
    throw "nssm.exe not found at $NssmPath"
}

$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $existing) {
    Write-Output "Service $ServiceName is not installed. Nothing to do."
    return
}

& $NssmPath stop $ServiceName | Out-Null
Start-Sleep -Seconds 2
& $NssmPath remove $ServiceName confirm | Out-Null
Write-Output "Service $ServiceName removed. The site files and logs are unchanged."
