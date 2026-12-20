# Draws the app icons: a letter A in a spotlight, cut by six strings.
Add-Type -AssemblyName System.Drawing
$out = Join-Path (Split-Path $PSScriptRoot -Parent) 'icons'
New-Item -ItemType Directory -Force $out | Out-Null

function New-Icon([int]$size, [string]$name, [double]$letter) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(5, 3, 4))
  $s = $size / 100.0

  # Beam from above
  $beam = New-Object System.Drawing.Drawing2D.GraphicsPath
  $beam.AddPolygon([System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF (44 * $s), (-2 * $s)), (New-Object System.Drawing.PointF (56 * $s), (-2 * $s)),
    (New-Object System.Drawing.PointF (112 * $s), (101 * $s)), (New-Object System.Drawing.PointF (-12 * $s), (101 * $s))))
  $rect = New-Object System.Drawing.RectangleF 0, (-3 * $s), $size, (106 * $s)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 154, 31)), ([System.Drawing.Color]::FromArgb(255, 43, 22)), 90
  $g.FillPath($brush, $beam)

  # The A from glyphs.js
  $k = $letter * $size / 100.0
  $ox = $size / 2 - 31 * $k
  $oy = $size * 0.53 - 50 * $k
  $points = { param($list) [System.Drawing.PointF[]]@($list | ForEach-Object { New-Object System.Drawing.PointF ($ox + $_[0] * $k), ($oy + $_[1] * $k) }) }
  $a = New-Object System.Drawing.Drawing2D.GraphicsPath
  $a.AddPolygon((& $points @(@(0, 100), @(0, 14), @(14, 0), @(48, 0), @(62, 14), @(62, 100), @(40, 100), @(40, 68), @(22, 68), @(22, 100))))
  $a.AddPolygon((& $points @(@(22, 22), @(22, 47), @(40, 47), @(40, 22))))
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(5, 3, 4))), $a)

  # Strings
  for ($i = 0; $i -lt 6; $i++) {
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 241, 214)), ((2.1 - $i * 0.2) * $s)
    $y = $oy + (14 + $i * 14.5) * $k
    $g.DrawLine($pen, [single]0, [single]$y, [single]$size, [single]$y)
  }
  $g.Dispose()
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon 180 'icon-180.png' 0.72
New-Icon 192 'icon-192.png' 0.72
New-Icon 512 'icon-512.png' 0.72
New-Icon 512 'icon-maskable.png' 0.56
