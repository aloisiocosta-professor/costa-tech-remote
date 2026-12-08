# Windows PowerShell 5.1, na sessão interativa do proprietário. Sem perfil ou elevação.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::ASCII
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
while ($null -ne ($line = [Console]::ReadLine())) {
    if ($line -ne 'FRAME') { break }
    $bitmap = $scaled = $graphics = $stream = $null
    try {
        $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
        if ($bounds.Width -le 0 -or $bounds.Height -le 0 -or [long]$bounds.Width * $bounds.Height -gt 40000000) {
            throw 'Unsupported display size'
        }
        $bitmap = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
        $ratio = [Math]::Min(1.0, [Math]::Min(960.0 / $bounds.Width, 540.0 / $bounds.Height))
        $width = [Math]::Max(1, [int][Math]::Floor($bounds.Width * $ratio))
        $height = [Math]::Max(1, [int][Math]::Floor($bounds.Height * $ratio))
        $scaled = New-Object System.Drawing.Bitmap($bitmap, $width, $height)
        $stream = New-Object System.IO.MemoryStream
        $scaled.Save($stream, [System.Drawing.Imaging.ImageFormat]::Jpeg)
        [Console]::WriteLine('JPEG:' + [Convert]::ToBase64String($stream.ToArray()))
    } catch { [Console]::WriteLine('ERROR') }
    finally {
        foreach ($resource in @($stream,$scaled,$graphics,$bitmap)) {
            if ($null -ne $resource) { $resource.Dispose() }
        }
    }
}
