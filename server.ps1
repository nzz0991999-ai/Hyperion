param(
  [int]$Port = 8765
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path $PSScriptRoot).Path.TrimEnd('\')

$mimeTypes = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.mjs'  = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.ico'  = 'image/x-icon'
  '.wasm' = 'application/wasm'
  '.mp3'  = 'audio/mpeg'
  '.wav'  = 'audio/wav'
  '.ogg'  = 'audio/ogg'
}

$listener = New-Object System.Net.HttpListener
$boundPrefix = "http://127.0.0.1:$Port/"
try {
  $listener.Prefixes.Add($boundPrefix)
  $listener.Start()
} catch {
  # Fallback for strict Windows URLACL environments
  $listener = New-Object System.Net.HttpListener
  $boundPrefix = "http://localhost:$Port/"
  $listener.Prefixes.Add($boundPrefix)
  $listener.Start()
}

Write-Output "HYPERION PowerShell Server listening on $boundPrefix"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    try {
      $rawPath = $req.Url.AbsolutePath
      if ([string]::IsNullOrEmpty($rawPath) -or $rawPath -eq '/') {
        $rawPath = '/index.html'
      }

      $relPath = [System.Uri]::UnescapeDataString($rawPath.TrimStart('/')).Replace('/', '\')
      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relPath))

      if (-not $fullPath.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        $res.StatusCode = 404
        $notFound = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
        $res.ContentType = 'text/plain; charset=utf-8'
        $res.ContentLength64 = $notFound.Length
        $res.OutputStream.Write($notFound, 0, $notFound.Length)
      } else {
        $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
        $res.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
        $res.Headers['Cache-Control'] = 'no-store, no-cache, must-revalidate'
        $res.StatusCode = 200

        $bytes = [System.IO.File]::ReadAllBytes($fullPath)
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
      }
    } catch {
      # Ignore broken pipe / client abort cleanly
      try { $res.StatusCode = 500 } catch {}
    } finally {
      try { $res.OutputStream.Close() } catch {}
      try { $res.Close() } catch {}
    }
  }
} finally {
  try { $listener.Stop() } catch {}
  try { $listener.Close() } catch {}
}
