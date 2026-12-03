Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot '../build'
New-Item -ItemType Directory -Force $dir | Out-Null
$bitmap = New-Object Drawing.Bitmap 256,256
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = 'AntiAlias'
$graphics.Clear([Drawing.Color]::FromArgb(24,22,37))
$purple = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(176,151,255)),15
$blue = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(113,162,255)),13
$points = [Drawing.Point[]]@([Drawing.Point]::new(128,34),[Drawing.Point]::new(209,81),[Drawing.Point]::new(209,175),[Drawing.Point]::new(128,222),[Drawing.Point]::new(47,175),[Drawing.Point]::new(47,81))
$graphics.DrawPolygon($purple,$points)
$graphics.DrawLines($blue,[Drawing.Point[]]@([Drawing.Point]::new(100,82),[Drawing.Point]::new(163,120),[Drawing.Point]::new(163,139),[Drawing.Point]::new(100,175),[Drawing.Point]::new(100,82)))
$stream = New-Object IO.MemoryStream
$bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
$bytes=$stream.ToArray()
$writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $dir 'icon.ico')))
try {
  $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]1)
  $writer.Write([uint32]0); $writer.Write([uint16]1); $writer.Write([uint16]32)
  $writer.Write([uint32]$bytes.Length); $writer.Write([uint32]22); $writer.Write($bytes)
} finally { $writer.Dispose(); $stream.Dispose(); $graphics.Dispose(); $bitmap.Dispose(); $purple.Dispose(); $blue.Dispose() }
