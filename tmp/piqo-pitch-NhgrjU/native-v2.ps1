param([string] $work)
$ErrorActionPreference = "Stop"
$app = New-Object -ComObject PowerPoint.Application
$deck = $app.Presentations.Open((Join-Path $work 'rtl-v2.pptx'), -1, -1, 0)
try {
  $deck.SaveAs((Join-Path $work 'embedded-v2.pptx'), 24, -1)
  $deck.SaveCopyAs((Join-Path $work 'embedded-v2.potx'), 26, -1)
  $render = Join-Path $work 'native-preview-v2'
  New-Item -ItemType Directory -Path $render -Force | Out-Null
  foreach ($slide in $deck.Slides) {
    $file = 'slide-{0:d2}.png' -f $slide.SlideIndex
    $slide.Export((Join-Path $render $file), 'PNG', 1280, 720)
  }
  Write-Output ($deck.Slides.Count)
} finally {
  $deck.Close()
}
