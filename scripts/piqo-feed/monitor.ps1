param([switch]$Send,[string]$Expire,[string]$Code)
$ErrorActionPreference='Stop'
$proxy=[System.Net.WebRequest]::DefaultWebProxy.GetProxy([uri]'https://api.telegram.org')
if ($proxy.IsLoopback) { $env:HTTPS_PROXY=$proxy.AbsoluteUri }
$scriptPath=Join-Path $PSScriptRoot 'monitor.mjs'
if ($Send -or $Expire) {
    $secret=Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'PiqoFeed.token') | ConvertTo-SecureString
    $env:PIQO_TOKEN=[Net.NetworkCredential]::new('', $secret).Password
    try {
        if ($Expire) {node --use-env-proxy (Join-Path $PSScriptRoot 'expire.mjs') $Expire $Code --confirmed}
        else {node --use-env-proxy $scriptPath --send}
    }
    finally {Remove-Item Env:PIQO_TOKEN}
} else {node --use-env-proxy $scriptPath}
