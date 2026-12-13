<#
  Install Osmium as a Windows service called Osmium.
  Uses the nssm binary already on this machine at ..\service\nssm.exe.
  Run from an elevated PowerShell. Safe to run again.
#>
[CmdletBinding()]
param(
    [string]$NodePath = '',
    [string]$NssmPath = '',
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'Osmium'
$Port = 9050

function Assert-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'This script needs administrator rights. Run it from an elevated PowerShell.'
    }
}

Assert-Administrator

if ($ServiceName -ne 'Osmium') {
    throw "Refusing to run for service name '$ServiceName'. This script only manages Osmium."
}

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$serverScript = Join-Path $repoRoot 'server.mjs'
$logDir = Join-Path $repoRoot 'logs'

if (-not (Test-Path -LiteralPath $serverScript)) {
    throw "Server entry point not found: $serverScript"
}
if (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'src\assets\app.css'))) {
    throw 'src\assets\app.css not found. The site files are missing.'
}

if (-not (Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

if (-not $NssmPath) {
    $NssmPath = Join-Path $repoRoot '..\service\nssm.exe'
}
$NssmPath = [IO.Path]::GetFullPath($NssmPath)
if (-not (Test-Path -LiteralPath $NssmPath)) {
    throw "nssm.exe not found at $NssmPath"
}

if (-not $NodePath) {
    $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCommand) {
        $NodePath = $nodeCommand.Source
    } elseif (Test-Path -LiteralPath 'C:\Program Files\nodejs\node.exe') {
        $NodePath = 'C:\Program Files\nodejs\node.exe'
    } else {
        throw 'node.exe not found. Install Node.js 20 or newer, or pass -NodePath.'
    }
}
if (-not (Test-Path -LiteralPath $NodePath)) {
    throw "node.exe not found at $NodePath"
}

# Stop a service instance of this name before rewriting it.
$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existing -and $existing.Status -ne 'Stopped') {
    & $NssmPath stop $ServiceName | Out-Null
    Start-Sleep -Seconds 2
}

if ($existing) {
    Write-Output "Service $ServiceName exists. Updating its settings."
} else {
    Write-Output "Installing service $ServiceName."
    & $NssmPath install $ServiceName $NodePath | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "nssm install failed with exit code $LASTEXITCODE" }
}

$quotedScript = '"{0}"' -f $serverScript
& $NssmPath set $ServiceName AppParameters $quotedScript | Out-Null
& $NssmPath set $ServiceName AppDirectory $repoRoot | Out-Null
& $NssmPath set $ServiceName DisplayName 'Osmium' | Out-Null
& $NssmPath set $ServiceName Description 'The Osmium arcade, served on 127.0.0.1:9050.' | Out-Null
& $NssmPath set $ServiceName AppStdout (Join-Path $logDir 'service-out.log') | Out-Null
& $NssmPath set $ServiceName AppStderr (Join-Path $logDir 'service-err.log') | Out-Null
& $NssmPath set $ServiceName AppRotateFiles 1 | Out-Null
& $NssmPath set $ServiceName AppRotateBytes 1048576 | Out-Null
& $NssmPath set $ServiceName AppStopMethodSkip 0 | Out-Null
& $NssmPath set $ServiceName AppExit Default Restart | Out-Null
& $NssmPath set $ServiceName AppRestartDelay 5000 | Out-Null
& $NssmPath set $ServiceName AppThrottle 10000 | Out-Null
& $NssmPath set $ServiceName Start SERVICE_AUTO_START | Out-Null
& $NssmPath set $ServiceName ObjectName 'LocalSystem' | Out-Null

Write-Output ''
Write-Output 'Current service configuration:'
& sc.exe qc $ServiceName
Write-Output ''

if ($NoStart) {
    Write-Output "Service installed but not started (-NoStart). Start it with: sc.exe start $ServiceName"
    return
}

Write-Output "Starting $ServiceName."
try {
    Start-Service -Name $ServiceName
} catch {
    Write-Output "Start-Service reported: $($_.Exception.Message)"
}

$healthUrl = "http://127.0.0.1:$Port/healthz"
$healthy = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 3
        if ($response.StatusCode -eq 200) {
            Write-Output "Health check OK after $($i + 1)s:"
            Write-Output $response.Content
            $healthy = $true
            break
        }
    } catch {
        # keep waiting
    }
}

if (-not $healthy) {
    Write-Output "Health check did not answer at $healthUrl within 20 s."
    Write-Output 'Check logs\service-err.log, and the service state with: sc.exe query Osmium'
    exit 1
}

Write-Output ''
Write-Output "Service $ServiceName is running on http://127.0.0.1:$Port/ (Automatic start)."
