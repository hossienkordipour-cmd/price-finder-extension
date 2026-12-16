param([switch]$Setup,[switch]$Publish,[switch]$Preview)
$ErrorActionPreference = 'Stop'
$proxy = [System.Net.WebRequest]::DefaultWebProxy.GetProxy([uri]'https://api.telegram.org')
if ($proxy.IsLoopback -and $proxy.Scheme -eq 'http') {
    $env:HTTPS_PROXY = $proxy.AbsoluteUri
    $env:NODE_USE_ENV_PROXY = '1'
}
if ($Preview) {
    node (Join-Path $PSScriptRoot 'feed.mjs') --watch
    return
}
$file = Join-Path $env:LOCALAPPDATA 'PiqoFeed.token'
if ($Setup) {
    Add-Type -AssemblyName System.Windows.Forms
    $form = New-Object Windows.Forms.Form
    $form.Text = 'Piqo | @PiqoApp'
    $form.Width = 470
    $form.Height = 180
    $form.StartPosition = 'CenterScreen'
    $label = New-Object Windows.Forms.Label
    $label.SetBounds(14,12,420,28)
    $label.Text = 'Paste BotFather token to save encrypted for this Windows user.'
    $box = New-Object Windows.Forms.TextBox
    $box.SetBounds(14,45,420,26)
    $box.UseSystemPasswordChar = $true
    $button = New-Object Windows.Forms.Button
    $button.SetBounds(14,84,420,32)
    $button.Text = 'Save and check access (no post)'
    $button.DialogResult = 'OK'
    $form.Controls.AddRange(@($label,$box,$button))
    $form.AcceptButton = $button
    if ($form.ShowDialog() -ne 'OK') {exit}
    if ($box.Text.Trim() -notmatch '^\d+:[A-Za-z0-9_-]{25,}$') {
        [void][Windows.Forms.MessageBox]::Show('Invalid token format. Nothing saved.')
        exit 1
    }
    ConvertTo-SecureString $box.Text.Trim() -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $file
    $box.Clear()
    $form.Dispose()
}
$secret = Get-Content -LiteralPath $file | ConvertTo-SecureString
$token = [Net.NetworkCredential]::new('', $secret).Password
$channel = (Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'local.json') | ConvertFrom-Json).channel
$ready = $false
try {
    $base = "https://api.telegram.org/bot$token"
    $bot = (Invoke-RestMethod "$base/getMe" -TimeoutSec 15 -MaximumRedirection 0).result
    $member = (Invoke-RestMethod "$base/getChatMember" -Method Post -Body @{chat_id=$channel;user_id=$bot.id} -TimeoutSec 15 -MaximumRedirection 0).result
    $ready = $member.status -eq 'administrator' -and $member.can_post_messages -eq $true
    $message = "Bot @$($bot.username) can post to $channel = $ready"
} catch {
    $message = 'Token saved locally. Telegram access check failed. Check connection and bot settings.'
}
if ($Setup) { [void][Windows.Forms.MessageBox]::Show($message) }
Write-Output $message
if ($Publish -and $ready) {
    $env:PIQO_TOKEN = $token
    try { node (Join-Path $PSScriptRoot 'feed.mjs') --watch --publish }
    finally { Remove-Item Env:PIQO_TOKEN }
}
