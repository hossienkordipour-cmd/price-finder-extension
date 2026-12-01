param([string] $work)
$ErrorActionPreference = "Stop"
$app = New-Object -ComObject PowerPoint.Application
$deck = $app.Presentations.Open((Join-Path $work 'design.pptx'), -1, -1, 0)
try {
  $deck.SaveAs((Join-Path $work 'ready.pptx'), 24, -1)
  $deck.SaveCopyAs((Join-Path $work 'ready.potx'), 26, -1)
  $render = Join-Path $work 'preview'
  New-Item -ItemType Directory -Path $render -Force | Out-Null
  foreach ($slide in $deck.Slides) {
    $file = 'slide-{0:d2}.png' -f $slide.SlideIndex
    $slide.Export((Join-Path $render $file), 'PNG', 1280, 720)
  }
  Write-Output ($deck.Slides.Count)
} finally {
  $deck.Close()
}
