param([string] $source,[string] $target)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $target) { throw 'Output already exists' }
$app = New-Object -ComObject PowerPoint.Application
$deck = $app.Presentations.Open($source, -1, 0, 0)
try {
  $deck.SaveCopyAs($target, 32, 0)
  Write-Output $deck.Slides.Count
} finally {
  $deck.Close()
}
