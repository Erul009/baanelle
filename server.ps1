param(
  [int]$Port = 4173,
  [string]$Root = $PSScriptRoot,
  [switch]$Open
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

$root       = (Resolve-Path $Root).Path
$dataDir    = Join-Path $root 'data'
$contentPath= Join-Path $dataDir 'content.json'
$authPath   = Join-Path $dataDir 'admin.json'
$messagesPath = Join-Path $dataDir 'messages.json'
$sitePath   = Join-Path $dataDir 'site.json'
$pagesPath  = Join-Path $dataDir 'pages.json'
$subsPath   = Join-Path $dataDir 'subscribers.json'
$logoDir    = Join-Path $root 'assets\images\site-logo'
$uploadDir  = Join-Path $root 'assets\images\uploads'
$contentJs  = Join-Path $root 'assets\js\content.js'
$cookieName = 'bb_admin'
$sessionHours = 8
$maxBody    = 14MB

# ---------------------------------------------------------------- AI (RouterPlus)
# ฟีเจอร์ AI ของหลังบ้านเรียกผ่าน gateway เดียว (API แบบ OpenAI-compatible)
# คีย์อ่านจาก environment เท่านั้น: ROUTERPLUS_API_KEY — ไม่เก็บคีย์ในไฟล์หรือใน git
# อยากกลับไปใช้ผู้ให้บริการเดิม: แค่ไม่ตั้งคีย์ ฟีเจอร์ AI จะปิดเอง เว็บและหลังบ้านทำงานเหมือนเดิม
# (หรือชี้ ROUTERPLUS_BASE_URL ไปยังบริการอื่นที่รองรับ OpenAI API)
$aiBaseUrl   = 'https://api.routerplus.com/v1'
$aiModel     = 'gpt-4o-mini'
$aiMaxTokens = 900
if ($env:ROUTERPLUS_BASE_URL) { $aiBaseUrl = ([string]$env:ROUTERPLUS_BASE_URL).TrimEnd('/') }
if ($env:ROUTERPLUS_MODEL) { $aiModel = [string]$env:ROUTERPLUS_MODEL }

$types = @{
  '.html'  = 'text/html; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.js'    = 'text/javascript; charset=utf-8'
  '.svg'   = 'image/svg+xml'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.png'   = 'image/png'
  '.webp'  = 'image/webp'
  '.avif'  = 'image/avif'
  '.gif'   = 'image/gif'
  '.woff2' = 'font/woff2'
  '.woff'  = 'font/woff'
  '.json'  = 'application/json; charset=utf-8'
  '.ico'   = 'image/x-icon'
  '.txt'   = 'text/plain; charset=utf-8'
}

foreach ($d in @($dataDir, $uploadDir, $logoDir)) {
  if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}

# ---------------------------------------------------------------- utilities
function Write-Utf8([string]$path, [string]$text) {
  [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))
}

function Read-JsonFile([string]$path) {
  if (-not (Test-Path $path)) { return $null }
  $raw = [System.IO.File]::ReadAllText($path)
  if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
  return $raw | ConvertFrom-Json
}

function Send-Bytes($stream, [string]$status, [string]$type, [byte[]]$body, $headers) {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append("HTTP/1.1 $status`r`n")
  [void]$sb.Append("Content-Type: $type`r`n")
  [void]$sb.Append("Content-Length: $($body.Length)`r`n")
  [void]$sb.Append("Cache-Control: no-store`r`n")
  [void]$sb.Append("X-Content-Type-Options: nosniff`r`n")
  if ($headers) {
    foreach ($k in $headers.Keys) { [void]$sb.Append("$k`: $($headers[$k])`r`n") }
  }
  [void]$sb.Append("Connection: close`r`n`r`n")
  $head = [System.Text.Encoding]::ASCII.GetBytes($sb.ToString())
  $stream.Write($head, 0, $head.Length)
  if ($body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
  $stream.Flush()
}

function Send-Json($stream, [string]$status, $obj, $headers) {
  $json = 'null'
  if ($null -ne $obj) { $json = $obj | ConvertTo-Json -Depth 24 -Compress }
  Send-Bytes $stream $status 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($json)) $headers
}

function Send-Text($stream, [string]$status, [string]$text) {
  Send-Bytes $stream $status 'text/plain; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($text)) $null
}

function ConvertTo-Slug([string]$text) {
  if (-not $text) { return '' }
  $s = $text.ToLowerInvariant()
  $s = [regex]::Replace($s, '[^a-z0-9]+', '-')
  $s = $s.Trim('-')
  if ($s.Length -gt 60) { $s = $s.Substring(0, 60).Trim('-') }
  return $s
}

function Test-ImagePath([string]$p) {
  if (-not $p) { return $false }
  if ($p -notmatch '^assets/images/[A-Za-z0-9._\-/]+$') { return $false }
  if ($p -match '\.\.') { return $false }
  return ($p -match '\.(jpe?g|png|webp|avif|gif|svg)$')
}

# ---------------------------------------------------------------- password
function Get-Bytes([string]$b64) {
  if (-not $b64) { return (New-Object byte[] 0) }
  return [System.Convert]::FromBase64String($b64)
}

function New-Hash([string]$password, [byte[]]$salt, [int]$iterations) {
  try {
    $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($password, $salt, $iterations, [System.Security.Cryptography.HashAlgorithmName]::SHA256)
    return $kdf.GetBytes(32)
  } catch {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $all = New-Object byte[] ($salt.Length + [System.Text.Encoding]::UTF8.GetByteCount($password))
    [System.Array]::Copy($salt, 0, $all, 0, $salt.Length)
    $pb = [System.Text.Encoding]::UTF8.GetBytes($password)
    [System.Array]::Copy($pb, 0, $all, $salt.Length, $pb.Length)
    return $sha.ComputeHash($all)
  }
}

function New-AuthFile([string]$password) {
  $salt = New-Object byte[] 16
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($salt)
  $iter = 100000
  $auth = [ordered]@{
    salt       = [System.Convert]::ToBase64String($salt)
    hash       = [System.Convert]::ToBase64String((New-Hash $password $salt $iter))
    iterations = $iter
    updatedAt  = (Get-Date).ToString('s')
  }
  Write-Utf8 $authPath ($auth | ConvertTo-Json -Depth 5)
  return $auth
}

function Test-Password([string]$password) {
  $auth = Read-JsonFile $authPath
  if (-not $auth) { return $false }
  $salt = Get-Bytes $auth.salt
  $iter = 100000
  if ($auth.iterations) { $iter = [int]$auth.iterations }
  $calc = [System.Convert]::ToBase64String((New-Hash $password $salt $iter))
  if ($calc.Length -ne ([string]$auth.hash).Length) { return $false }
  $diff = 0
  for ($i = 0; $i -lt $calc.Length; $i++) {
    $diff = $diff -bor ([int][char]$calc[$i] -bxor [int][char]([string]$auth.hash)[$i])
  }
  return ($diff -eq 0)
}

if (-not (Test-Path $authPath)) {
  New-AuthFile 'baanelle' | Out-Null
  Write-Host ''
  Write-Host '  ยังไม่มีรหัสผ่าน — ตั้งรหัสผ่านเริ่มต้นให้แล้ว: baanelle' -ForegroundColor Yellow
  Write-Host '  เข้า /admin.html แล้วเปลี่ยนรหัสผ่านได้ทันที' -ForegroundColor Yellow
}

# ---------------------------------------------------------------- content
$script:Sessions = @{}

function Get-DefaultContent {
  return [ordered]@{ rev = 0; updatedAt = (Get-Date).ToString('s'); categories = @(); works = @() }
}

function Normalize-Content($source) {
  $out = Get-DefaultContent
  if ($source -and $source.rev) { $out.rev = [int]$source.rev }

  $cats = @()
  $keys = @{}
  foreach ($c in @($source.categories)) {
    if (-not $c) { continue }
    $key = ConvertTo-Slug ([string]$c.key)
    if (-not $key) { $key = ConvertTo-Slug ([string]$c.label) }
    if (-not $key) { continue }
    if ($keys.ContainsKey($key)) { continue }
    $keys[$key] = $true
    $catImage = ''
    if (Test-ImagePath ([string]$c.image)) { $catImage = [string]$c.image }
    $cats += [ordered]@{
      key   = $key
      label = [string]$c.label
      blurb = [string]$c.blurb
      image = $catImage
    }
  }
  $out.categories = $cats

  $works = @()
  $slugs = @{}
  $i = 0
  foreach ($w in @($source.works)) {
    if (-not $w) { continue }
    $i++
    $name = ([string]$w.name).Trim()
    if (-not $name) { continue }

    $slug = ConvertTo-Slug ([string]$w.slug)
    if (-not $slug) { $slug = ConvertTo-Slug $name }
    if (-not $slug) { $slug = 'work-' + $i }
    $base = $slug
    $n = 2
    while ($slugs.ContainsKey($slug)) { $slug = "$base-$n"; $n++ }
    $slugs[$slug] = $true

    $cat = [string]$w.category
    if (-not $keys.ContainsKey($cat)) {
      if ($cats.Count -gt 0) { $cat = [string]$cats[0].key }
    }

    $images = @()
    foreach ($img in @($w.images)) {
      if ($images.Count -ge 8) { break }
      if (Test-ImagePath ([string]$img)) { $images += [string]$img }
    }
    if ($images.Count -eq 0 -and (Test-ImagePath ([string]$w.image))) { $images += [string]$w.image }

    $details = @()
    foreach ($d in @($w.details)) {
      $t = ([string]$d).Trim()
      if ($t) { $details += $t }
    }

    $price = 0
    if ($w.price) { try { $price = [int64]$w.price } catch { $price = 0 } }
    if ($price -lt 0) { $price = 0 }

    $year = 0
    if ($w.year) { try { $year = [int]$w.year } catch { $year = (Get-Date).Year } }
    if ($year -lt 1900 -or $year -gt 2200) { $year = (Get-Date).Year }

    $badge = [string]$w.badge
    if ($badge -ne 'ใหม่' -and $badge -ne 'ขายดี') { $badge = '' }

    $mainImage = ''
    if ($images.Count -gt 0) { $mainImage = [string]$images[0] }

    $item = [ordered]@{
      slug        = $slug
      name        = $name
      category    = $cat
      price       = $price
      image       = $mainImage
      images      = $images
      short       = ([string]$w.short).Trim()
      description = ([string]$w.description).Trim()
      materials   = ([string]$w.materials).Trim()
      dims        = ([string]$w.dims).Trim()
      lead        = ([string]$w.lead).Trim()
      details     = $details
      featured    = [bool]$w.featured
      year        = $year
    }
    if ($badge) { $item['badge'] = $badge }

    if ($w.options -and [string]$w.options.name -and @($w.options.values).Count -gt 0) {
      $vals = @()
      foreach ($v in @($w.options.values)) {
        $t = ([string]$v).Trim()
        if ($t) { $vals += $t }
      }
      if ($vals.Count -gt 0) {
        $item['options'] = [ordered]@{ name = [string]$w.options.name; values = $vals }
      }
    }
    $works += $item
  }
  $out.works = $works
  return $out
}

function Save-Content($raw) {
  $rev = 0
  if ($raw.rev) { $rev = [int]$raw.rev }

  $payload = [ordered]@{
    rev        = $rev + 1
    updatedAt  = (Get-Date).ToString('s')
    categories = [object[]]@($raw.categories)
    works      = [object[]]@($raw.works)
  }

  Write-Utf8 $contentPath ($payload | ConvertTo-Json -Depth 24)

  $js = "/* สร้างอัตโนมัติจากระบบหลังบ้าน — แก้ไขที่ /admin.html ไม่ใช่ไฟล์นี้ */`n"
  $js += 'window.BAANELLE_CONTENT = ' + ($payload | ConvertTo-Json -Depth 24 -Compress) + ';' + "`n"
  Write-Utf8 $contentJs $js
  return $payload
}

# ensure the public site has a content.js to read
if (-not (Test-Path $contentJs) -and (Test-Path $contentPath)) {
  $c = Read-JsonFile $contentPath
  if ($c) {
    $seed = [ordered]@{ rev = 0; categories = $c.categories; works = $c.works }
    Save-Content $seed | Out-Null
  }
}

# ---------------------------------------------------------------- messages
$script:ContactHits = New-Object System.Collections.ArrayList
$script:SubHits = New-Object System.Collections.ArrayList

function Limit-Text([string]$s, [int]$max) {
  $t = ([string]$s).Trim()
  if ($t.Length -gt $max) { $t = $t.Substring(0, $max) }
  return $t
}

# ---------------------------------------------------------------- AI (RouterPlus)
$script:AiHits = New-Object System.Collections.ArrayList

function Get-AiKey {
  $key = [string]$env:ROUTERPLUS_API_KEY
  if ([string]::IsNullOrWhiteSpace($key)) { return '' }
  return $key.Trim()
}

# เรียก POST /chat/completions บน gateway แล้วคืนข้อความที่โมเดลตอบ
# เรียก client RouterPlus (tools\routerplus-chat.js ผ่าน Windows Script Host)
function Invoke-AiChat([string]$systemPrompt, [string]$userPrompt) {
  if (-not (Get-AiKey)) { throw 'ยังไม่ได้ตั้งค่า ROUTERPLUS_API_KEY' }
  $client = Join-Path $root 'tools\routerplus-chat.js'
  if (-not (Test-Path $client)) { throw 'ไม่พบ client ของ RouterPlus (tools\routerplus-chat.js)' }
  $cscript = Join-Path $env:SystemRoot 'System32\cscript.exe'
  if (-not (Test-Path $cscript)) { $cscript = 'cscript.exe' }

  $payload = @{
    model       = $aiModel
    max_tokens  = $aiMaxTokens
    temperature = 0.7
    messages    = @(
      @{ role = 'system'; content = $systemPrompt },
      @{ role = 'user'; content = $userPrompt }
    )
  }

  $inFile  = [System.IO.Path]::GetTempFileName()
  $outFile = [System.IO.Path]::GetTempFileName()
  try {
    [System.IO.File]::WriteAllText($inFile, ($payload | ConvertTo-Json -Depth 8 -Compress), (New-Object System.Text.UTF8Encoding($false)))
    & $cscript //nologo //E:JScript $client $inFile $outFile | Out-Null

    $raw = [System.IO.File]::ReadAllText($outFile)
    $nl = $raw.IndexOf("`n")
    if ($nl -lt 1) { throw 'client ของ RouterPlus ไม่ได้ตอบกลับ' }
    $status = $raw.Substring(0, $nl).Trim()
    $body = $raw.Substring($nl + 1)
    if ($status -eq 'ERR') { throw $body.Trim() }

    $code = 0
    if (-not [int]::TryParse($status, [ref]$code)) { throw 'client ของ RouterPlus ตอบสถานะไม่ถูกต้อง' }
    if ($code -lt 200 -or $code -ge 300) {
      $msg = $body.Trim()
      try {
        $err = $msg | ConvertFrom-Json
        if ($err.error.message) { $msg = [string]$err.error.message }
      } catch { }
      throw ('RouterPlus ตอบ ' + $code + ': ' + (Limit-Text $msg 300))
    }

    $res = $body | ConvertFrom-Json
    $text = ''
    if ($res.choices -and $res.choices.Count -gt 0) { $text = [string]$res.choices[0].message.content }
    if ([string]::IsNullOrWhiteSpace($text)) { throw 'RouterPlus ตอบกลับมาโดยไม่มีข้อความ' }
    return @{
      text  = $text.Trim()
      model = [string]$res.model
      cost  = $res.usage.cost
    }
  } finally {
    Remove-Item $inFile -Force -ErrorAction SilentlyContinue
    Remove-Item $outFile -Force -ErrorAction SilentlyContinue
  }
}

# โมเดลอาจห่อ JSON ด้วย ``` — ตัดเอาเฉพาะก้อน JSON ก้อนแรก
function Get-AiJsonText([string]$text) {
  $t = [regex]::Replace(([string]$text), '```[a-zA-Z]*', '')
  $start = $t.IndexOf('{')
  $end   = $t.LastIndexOf('}')
  if ($start -ge 0 -and $end -gt $start) { $t = $t.Substring($start, $end - $start + 1) }
  return $t.Trim()
}

function Get-QueryValue([string]$query, [string]$name) {
  if (-not $query) { return '' }
  foreach ($pair in ($query -split '&')) {
    $kv = $pair -split '=', 2
    if ($kv.Length -eq 2 -and $kv[0] -eq $name) { return [System.Uri]::UnescapeDataString($kv[1]) }
  }
  return ''
}

function Read-Messages {
  $raw = Read-JsonFile $messagesPath
  if (-not $raw) { return @() }
  return @($raw)
}

function Save-Messages($items) {
  $json = ConvertTo-Json -InputObject ([object[]]@($items)) -Depth 6
  Write-Utf8 $messagesPath $json
}

function Get-UnreadCount($items) {
  $n = 0
  foreach ($m in $items) { if (-not $m.read) { $n++ } }
  return $n
}

function Set-MessageRead($item, [bool]$flag) {
  if ($item.PSObject.Properties['read']) { $item.read = $flag }
  else { $item | Add-Member -NotePropertyName read -NotePropertyValue $flag }
}

# ---------------------------------------------------------------- ผู้รับข่าวสาร
function Read-Subs {
  $raw = Read-JsonFile $subsPath
  if (-not $raw) { return @() }
  return @($raw)
}

function Save-Subs($items) {
  $json = ConvertTo-Json -InputObject ([object[]]@($items)) -Depth 6
  Write-Utf8 $subsPath $json
}

function Test-Email([string]$e) {
  if (-not $e -or $e.Length -gt 120) { return $false }
  return ($e -match '^[^@\s]{1,64}@[^@\s]+\.[A-Za-z]{2,10}$')
}

# ---------------------------------------------------------------- โลโก้เว็บ
function Read-Site {
  $raw = Read-JsonFile $sitePath
  $out = [ordered]@{ logo = ''; icon = ''; updated = '' }
  if ($raw) {
    if ($raw.logo) { $out.logo = [string]$raw.logo }
    if ($raw.icon) { $out.icon = [string]$raw.icon }
    if ($raw.updated) { $out.updated = [string]$raw.updated }
  }
  return $out
}

function Save-Site($site) {
  $obj = [ordered]@{
    logo    = [string]$site.logo
    icon    = [string]$site.icon
    updated = (Get-Date).ToString('s')
  }
  Write-Utf8 $sitePath ($obj | ConvertTo-Json -Depth 5 -Compress)
  return $obj
}

function Remove-SiteImage([string]$rel) {
  if (-not $rel) { return }
  if ($rel -notmatch '^assets/images/site-logo/[A-Za-z0-9._\-]+$') { return }
  $p = Join-Path $root ($rel -replace '/', '\')
  if (Test-Path $p -PathType Leaf) { Remove-Item $p -Force -ErrorAction SilentlyContinue }
}

# ---------------------------------------------------------------- ข้อความหน้าเว็บ
function Test-PageKey([string]$k) {
  return ($k -match '^[A-Za-z0-9._\-]{1,60}$')
}

function Read-Pages {
  $raw = Read-JsonFile $pagesPath
  $out = [ordered]@{ rev = 0; t = [ordered]@{}; updated = '' }
  if ($raw) {
    if ($null -ne $raw.rev) { $out.rev = [int]$raw.rev }
    if ($raw.updated) { $out.updated = [string]$raw.updated }
    if ($raw.t) {
      $t = [ordered]@{}
      foreach ($p in $raw.t.PSObject.Properties) {
        $k = [string]$p.Name
        if (-not (Test-PageKey $k)) { continue }
        $v = [string]$p.Value
        if ($v.Length -gt 2000) { $v = $v.Substring(0, 2000) }
        $t[$k] = $v
      }
      $out.t = $t
    }
  }
  return $out
}

function Save-Pages($raw) {
  $rev = 0
  if ($null -ne $raw.rev) { $rev = [int]$raw.rev }
  $t = [ordered]@{}
  if ($raw.t) {
    foreach ($p in $raw.t.PSObject.Properties) {
      $k = [string]$p.Name
      if (-not (Test-PageKey $k)) { continue }
      $v = ([string]$p.Value).Trim()
      if (-not $v) { continue }
      if ($v.Length -gt 2000) { $v = $v.Substring(0, 2000) }
      $t[$k] = $v
    }
  }
  $obj = [ordered]@{
    rev     = $rev + 1
    updated = (Get-Date).ToString('s')
    t       = $t
  }
  Write-Utf8 $pagesPath ($obj | ConvertTo-Json -Depth 6)
  return $obj
}

function Test-ImageBytes([string]$ext, [byte[]]$bytes) {
  if ($bytes.Length -lt 16) { return $false }
  if ($ext -eq '.png') {
    return ($bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47)
  }
  if ($ext -eq '.jpg') {
    return ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8 -and $bytes[2] -eq 0xFF)
  }
  if ($ext -eq '.webp') {
    $head = [System.Text.Encoding]::ASCII.GetString($bytes, 0, 4)
    return ($head -eq 'RIFF')
  }
  return $false
}

# ---------------------------------------------------------------- request
function Read-Request($stream) {
  $buf = New-Object byte[] 8192
  $ms = New-Object System.IO.MemoryStream
  $headerEnd = -1
  $text = ''
  while ($headerEnd -lt 0) {
    $n = $stream.Read($buf, 0, $buf.Length)
    if ($n -le 0) { return $null }
    $ms.Write($buf, 0, $n)
    $text = [System.Text.Encoding]::ASCII.GetString($ms.ToArray())
    $headerEnd = $text.IndexOf("`r`n`r`n")
  }
  $head = $text.Substring(0, $headerEnd)
  $lines = $head -split "`r`n"
  $reqLine = $lines[0]
  $parts = $reqLine -split ' '
  if ($parts.Length -lt 2) { return $null }

  $headers = @{}
  for ($i = 1; $i -lt $lines.Length; $i++) {
    $idx = $lines[$i].IndexOf(':')
    if ($idx -gt 0) {
      $k = $lines[$i].Substring(0, $idx).Trim().ToLowerInvariant()
      $v = $lines[$i].Substring($idx + 1).Trim()
      if ($headers.ContainsKey($k)) { $headers[$k] = $headers[$k] + '; ' + $v } else { $headers[$k] = $v }
    }
  }

  $len = 0
  if ($headers['content-length']) { $len = [int]$headers['content-length'] }
  if ($len -gt $maxBody) { throw 'too-large' }

  $all = $ms.ToArray()
  $bodyStart = $headerEnd + 4
  $already = $all.Length - $bodyStart
  $bodyBytes = New-Object byte[] $len
  if ($already -gt 0) {
    $copy = [Math]::Min($already, $len)
    [System.Array]::Copy($all, $bodyStart, $bodyBytes, 0, $copy)
  }
  $read = [Math]::Max(0, $already)
  while ($read -lt $len) {
    $n = $stream.Read($bodyBytes, $read, [Math]::Min(8192, $len - $read))
    if ($n -le 0) { break }
    $read += $n
  }

  return @{
    method  = $parts[0].ToUpperInvariant()
    target  = $parts[1]
    path    = ($parts[1].Split('?')[0])
    query   = $(if ($parts[1].Contains('?')) { $parts[1].Substring($parts[1].IndexOf('?') + 1) } else { '' })
    headers = $headers
    body    = [System.Text.Encoding]::UTF8.GetString($bodyBytes)
  }
}

function Get-CookieToken($headers) {
  if (-not $headers['cookie']) { return $null }
  foreach ($part in ($headers['cookie'] -split ';')) {
    $kv = $part.Trim() -split '=', 2
    if ($kv.Length -eq 2 -and $kv[0] -eq $cookieName) { return $kv[1] }
  }
  return $null
}

function Test-Auth($req) {
  $t = Get-CookieToken $req.headers
  if (-not $t) { return $false }
  $s = $script:Sessions[$t]
  if (-not $s) { return $false }
  if ($s.exp -lt (Get-Date)) { $script:Sessions.Remove($t); return $false }
  $s.exp = (Get-Date).AddHours($sessionHours)
  return $true
}

function Test-SameOrigin($req) {
  $origin = $req.headers['origin']
  if (-not $origin) { return $true }
  return ($origin -match ('^http://(localhost|127\.0\.0\.1)(:\d+)?$'))
}

# ---------------------------------------------------------------- server
try {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
  $listener.Start()
} catch {
  Write-Host "เปิดพอร์ต $Port ไม่ได้ (อาจมีโปรแกรมอื่นใช้อยู่) — ลองใส่ -Port 4174" -ForegroundColor Red
  exit 1
}

$siteUrl = "http://localhost:$Port/"
$adminUrl = "http://localhost:$Port/admin.html"
Write-Host ''
Write-Host '  BAANELLE — เว็บไซต์ + ระบบหลังบ้าน' -ForegroundColor Green
Write-Host "  เว็บไซต์ : $siteUrl"
Write-Host "  หลังบ้าน  : $adminUrl"
Write-Host "  ข้อมูล    : data\content.json   รูปที่อัปโหลด: assets\images\uploads\"
Write-Host '  ปิดระบบ: กด Ctrl + C ในหน้าต่างนี้'
Write-Host ''

if ($Open) { Start-Process $siteUrl | Out-Null }

$lastLog = ''

while ($true) {
  $client = $null
  try {
    $client = $listener.AcceptTcpClient()
    $client.ReceiveTimeout = 15000
    $stream = $client.GetStream()
    $stream.ReadTimeout = 15000
    $stream.WriteTimeout = 15000

    $req = Read-Request $stream
    if (-not $req) { continue }

    $method = $req.method
    $path = $req.path.TrimEnd('/')
    if (-not $path) { $path = '' }

    # -------- api
    if ($path -like '/api/*') {
      if (-not (Test-SameOrigin $req)) {
        Send-Json $stream '403 Forbidden' @{ ok = $false; error = 'origin' } $null
        continue
      }

      switch -Regex ("$method $path") {
        '^GET /api/session$' {
          $authed = Test-Auth $req
          Send-Json $stream '200 OK' @{ ok = $true; authed = $authed } $null
          continue
        }
        '^POST /api/login$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch { }
          $pw = ''
          if ($data) { $pw = [string]$data.password }
          Start-Sleep -Milliseconds 250
          if (-not (Test-Password $pw)) {
            Send-Json $stream '401 Unauthorized' @{ ok = $false; error = 'รหัสผ่านไม่ถูกต้อง' } $null
            continue
          }
          $token = [guid]::NewGuid().ToString('N')
          $script:Sessions[$token] = @{ exp = (Get-Date).AddHours($sessionHours); created = (Get-Date) }
          $cookie = "$cookieName=$token; Path=/; HttpOnly; SameSite=Strict; Max-Age=$($sessionHours * 3600)"
          Send-Json $stream '200 OK' @{ ok = $true } @{ 'Set-Cookie' = $cookie }
          continue
        }
        '^POST /api/logout$' {
          $t = Get-CookieToken $req.headers
          if ($t) { $script:Sessions.Remove($t) }
          $cookie = "$cookieName=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
          Send-Json $stream '200 OK' @{ ok = $true } @{ 'Set-Cookie' = $cookie }
          continue
        }
        '^GET /api/content$' {
          $c = Read-JsonFile $contentPath
          if (-not $c) { $c = Get-DefaultContent }
          Send-Json $stream '200 OK' $c $null
          continue
        }
        '^GET /api/site$' {
          $s = Read-Site
          Send-Json $stream '200 OK' @{ ok = $true; logo = $s.logo; icon = $s.icon; updated = $s.updated } $null
          continue
        }
        '^GET /api/pages$' {
          $p = Read-Pages
          Send-Json $stream '200 OK' @{ ok = $true; rev = $p.rev; updated = $p.updated; t = $p.t } $null
          continue
        }
        '^POST /api/contact$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ข้อมูลไม่ถูกต้อง' } $null
            continue
          }

          # กันสแปม: รับได้ไม่เกิน 10 ข้อความใน 10 นาที
          $now = Get-Date
          while ($script:ContactHits.Count -gt 0 -and ($now - $script:ContactHits[0]).TotalMinutes -gt 10) {
            $script:ContactHits.RemoveAt(0)
          }
          if ($script:ContactHits.Count -ge 10) {
            Send-Json $stream '429 Too Many Requests' @{ ok = $false; error = 'ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' } $null
            continue
          }

          $sender = Limit-Text (([string]$data.name) -replace '\s+', ' ') 80
          $contact = Limit-Text (([string]$data.contact) -replace '\s+', ' ') 120
          if (-not $sender -or -not $contact) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'กรุณากรอกชื่อและช่องทางติดต่อ' } $null
            continue
          }

          $record = [ordered]@{
            id        = [guid]::NewGuid().ToString('N').Substring(0, 12)
            name      = $sender
            contact   = $contact
            piece     = Limit-Text ([string]$data.piece) 160
            message   = Limit-Text ([string]$data.message) 2000
            page      = Limit-Text ([string]$data.page) 160
            createdAt = (Get-Date).ToString('s')
            read      = $false
          }

          $items = @($record)
          $items += @(Read-Messages)
          if ($items.Count -gt 500) { $items = $items[0..499] }
          Save-Messages $items
          [void]$script:ContactHits.Add($now)
          Send-Json $stream '200 OK' @{ ok = $true; id = $record.id } $null
          continue
        }
        '^POST /api/subscribe$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ข้อมูลไม่ถูกต้อง' } $null
            continue
          }
          $email = Limit-Text (([string]$data.email).Trim().ToLowerInvariant()) 120
          if (-not (Test-Email $email)) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'อีเมลไม่ถูกต้อง' } $null
            continue
          }

          # กันสแปม: รับได้ไม่เกิน 20 ครั้งใน 10 นาที
          $now = Get-Date
          while ($script:SubHits.Count -gt 0 -and ($now - $script:SubHits[0]).TotalMinutes -gt 10) {
            $script:SubHits.RemoveAt(0)
          }
          if ($script:SubHits.Count -ge 20) {
            Send-Json $stream '429 Too Many Requests' @{ ok = $false; error = 'สมัครบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' } $null
            continue
          }

          $items = @(Read-Subs)
          $exists = $false
          foreach ($s in $items) { if ([string]$s.email -eq $email) { $exists = $true } }
          if (-not $exists) {
            $record = [ordered]@{
              id        = [guid]::NewGuid().ToString('N').Substring(0, 12)
              email     = $email
              createdAt = $now.ToString('s')
              source    = Limit-Text ([string]$data.page) 80
            }
            $items = @($record) + $items
            if ($items.Count -gt 2000) { $items = $items[0..1999] }
            Save-Subs $items
          }
          [void]$script:SubHits.Add($now)
          Send-Json $stream '200 OK' @{ ok = $true; already = $exists; total = $items.Count } $null
          continue
        }
      }

      if (-not (Test-Auth $req)) {
        Send-Json $stream '401 Unauthorized' @{ ok = $false; error = 'ต้องเข้าสู่ระบบก่อน' } $null
        continue
      }

      switch -Regex ("$method $path") {
        '^PUT /api/content$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'JSON ไม่ถูกต้อง' } $null
            continue
          }
          $current = Read-JsonFile $contentPath
          $curRev = 0
          if ($current) { $curRev = [int]$current.rev }
          if ($null -ne $data.baseRev -and [int]$data.baseRev -ne $curRev) {
            Send-Json $stream '409 Conflict' @{ ok = $false; error = 'ข้อมูลถูกแก้จากที่อื่น กรุณารีเฟรชหน้า'; rev = $curRev } $null
            continue
          }
          $norm = Normalize-Content $data
          $norm.rev = $curRev
          Save-Content $norm | Out-Null
          $saved = Read-JsonFile $contentPath
          Send-Json $stream '200 OK' $saved $null
          continue
        }
        '^PUT /api/pages$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'JSON ไม่ถูกต้อง' } $null
            continue
          }
          $current = Read-Pages
          if ($null -ne $data.baseRev -and [int]$data.baseRev -ne [int]$current.rev) {
            Send-Json $stream '409 Conflict' @{ ok = $false; error = 'ข้อมูลถูกแก้จากที่อื่น กรุณารีเฟรชหน้า'; rev = $current.rev } $null
            continue
          }
          if ($data.PSObject.Properties['rev']) { $data.rev = $current.rev }
          else { $data | Add-Member -NotePropertyName rev -NotePropertyValue $current.rev }
          $saved = Save-Pages $data
          Send-Json $stream '200 OK' @{ ok = $true; rev = $saved.rev; updated = $saved.updated; t = $saved.t } $null
          continue
        }
        '^POST /api/upload$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'JSON ไม่ถูกต้อง' } $null
            continue
          }
          $raw = [string]$data.data
          if ($raw -match '^data:') { $raw = $raw.Substring($raw.IndexOf(',') + 1) }
          $bytes = $null
          try { $bytes = [System.Convert]::FromBase64String($raw) } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไฟล์เสียหาย' } $null
            continue
          }
          if ($bytes.Length -gt 8MB) {
            Send-Json $stream '413 Payload Too Large' @{ ok = $false; error = 'ไฟล์ใหญ่เกิน 8 MB' } $null
            continue
          }
          $ext = [System.IO.Path]::GetExtension([string]$data.name).ToLowerInvariant()
          if ($ext -notin @('.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif')) {
            Send-Json $stream '415 Unsupported Media Type' @{ ok = $false; error = 'รับเฉพาะไฟล์ jpg, png, webp, avif' } $null
            continue
          }
          $base = ConvertTo-Slug ([System.IO.Path]::GetFileNameWithoutExtension([string]$data.name))
          if (-not $base) { $base = 'image' }
          if ($base.Length -gt 40) { $base = $base.Substring(0, 40).Trim('-') }
          $stamp = (Get-Date).ToString('yyyyMMdd-HHmmss')
          $rand = -join ((1..4) | ForEach-Object { 'abcdefghijkmnpqrstuvwxyz23456789'[(Get-Random -Maximum 32)] })
          $fileName = "$base-$stamp-$rand$ext"
          $target = Join-Path $uploadDir $fileName
          [System.IO.File]::WriteAllBytes($target, $bytes)
          Send-Json $stream '200 OK' @{ ok = $true; url = "assets/images/uploads/$fileName" } $null
          continue
        }
        '^POST /api/logo$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'JSON ไม่ถูกต้อง' } $null
            continue
          }
          $slot = [string]$data.slot
          if ($slot -ne 'logo' -and $slot -ne 'icon') {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'เลือกช่องโลโก้ไม่ถูกต้อง' } $null
            continue
          }
          $raw = [string]$data.data
          if (-not $raw) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไม่พบไฟล์รูป' } $null
            continue
          }
          if ($raw -match '^data:') { $raw = $raw.Substring($raw.IndexOf(',') + 1) }
          $bytes = $null
          try { $bytes = [System.Convert]::FromBase64String($raw) } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไฟล์เสียหาย' } $null
            continue
          }
          if ($bytes.Length -gt 3MB) {
            Send-Json $stream '413 Payload Too Large' @{ ok = $false; error = 'ไฟล์ใหญ่เกิน 3 MB กรุณาย่อรูปก่อน' } $null
            continue
          }
          $ext = [System.IO.Path]::GetExtension([string]$data.name).ToLowerInvariant()
          if ($ext -eq '.jpeg') { $ext = '.jpg' }
          if ($ext -notin @('.png', '.jpg', '.webp')) {
            Send-Json $stream '415 Unsupported Media Type' @{ ok = $false; error = 'รับเฉพาะไฟล์ png, jpg หรือ webp' } $null
            continue
          }
          if (-not (Test-ImageBytes $ext $bytes)) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไฟล์นี้ไม่ใช่รูปภาพที่อ่านได้' } $null
            continue
          }
          $site = Read-Site
          Remove-SiteImage ([string]$site[$slot])
          $fileName = "$slot-$(Get-Date -Format 'yyyyMMdd-HHmmss')$ext"
          [System.IO.File]::WriteAllBytes((Join-Path $logoDir $fileName), $bytes)
          $site[$slot] = "assets/images/site-logo/$fileName"
          $saved = Save-Site $site
          Send-Json $stream '200 OK' @{ ok = $true; site = $saved } $null
          continue
        }
        '^DELETE /api/logo$' {
          $slot = Get-QueryValue $req.query 'slot'
          if ($slot -ne 'logo' -and $slot -ne 'icon') {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'เลือกช่องโลโก้ไม่ถูกต้อง' } $null
            continue
          }
          $site = Read-Site
          Remove-SiteImage ([string]$site[$slot])
          $site[$slot] = ''
          $saved = Save-Site $site
          Send-Json $stream '200 OK' @{ ok = $true; site = $saved } $null
          continue
        }
        '^POST /api/password$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch { }
          $cur = ''
          $next = ''
          if ($data) { $cur = [string]$data.current; $next = [string]$data.next }
          if (-not (Test-Password $cur)) {
            Send-Json $stream '403 Forbidden' @{ ok = $false; error = 'รหัสผ่านเดิมไม่ถูกต้อง' } $null
            continue
          }
          if ($next.Length -lt 6) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร' } $null
            continue
          }
          New-AuthFile $next | Out-Null
          $script:Sessions.Clear()
          $cookie = "$cookieName=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
          Send-Json $stream '200 OK' @{ ok = $true } @{ 'Set-Cookie' = $cookie }
          continue
        }
        '^POST /api/ai/describe$' {
          if (-not (Get-AiKey)) {
            Send-Json $stream '503 Service Unavailable' @{ ok = $false; error = 'ยังไม่ได้ตั้งค่า ROUTERPLUS_API_KEY — ใส่คีย์แล้วเปิดเซิร์ฟเวอร์ใหม่' } $null
            continue
          }
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'JSON ไม่ถูกต้อง' } $null
            continue
          }
          $name = Limit-Text (([string]$data.name) -replace '\s+', ' ') 120
          if (-not $name) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'กรอกชื่อผลงานก่อน แล้วค่อยให้ AI ช่วยเขียน' } $null
            continue
          }

          # กันค่าใช้จ่าย: ไม่เกิน 20 ครั้งใน 10 นาที
          $now = Get-Date
          while ($script:AiHits.Count -gt 0 -and ($now - $script:AiHits[0]).TotalMinutes -gt 10) {
            $script:AiHits.RemoveAt(0)
          }
          if ($script:AiHits.Count -ge 20) {
            Send-Json $stream '429 Too Many Requests' @{ ok = $false; error = 'เรียก AI บ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' } $null
            continue
          }

          $facts = @('ชื่อผลงาน: ' + $name)
          $cat = Limit-Text ([string]$data.category) 80
          if ($cat) { $facts += 'หมวดหมู่: ' + $cat }
          $price = [string]$data.price
          if ($price -and $price -ne '0') { $facts += 'ราคาเริ่มต้น: ' + $price + ' บาท' }
          $lead = Limit-Text ([string]$data.lead) 60
          if ($lead) { $facts += 'ระยะผลิต: ' + $lead }
          $mat = Limit-Text ([string]$data.materials) 200
          if ($mat) { $facts += 'วัสดุ: ' + $mat }
          $dims = Limit-Text ([string]$data.dims) 200
          if ($dims) { $facts += 'ขนาด: ' + $dims }
          $old = Limit-Text ([string]$data.short) 120
          if ($old) { $facts += 'คำโปรยเดิม: ' + $old }

          $systemPrompt = 'คุณเป็นนักเขียนคำโฆษณาของ BAANELLE สตูดิโอเฟอร์นิเจอร์งานมือ ภาษาไทย โทนอบอุ่น เรียบ ตรงไปตรงมา ห้ามใช้ emoji ห้ามแต่งตัวเลขสเปกหรือราคาที่ไม่ได้ให้มา ตอบเป็น JSON เท่านั้นในรูปแบบ {"short":"...","description":"...","details":["..."],"materials":"...","dims":"..."} โดย short เป็นคำโปรยบรรทัดเดียวไม่เกิน 60 ตัวอักษร description ยาว 2-3 ประโยค details เป็น 4-5 ข้อสั้น ๆ ส่วน materials และ dims ใส่เฉพาะเมื่อมีข้อมูลจริง ไม่งั้นให้เป็นสตริงว่าง'
          $userPrompt = "เขียนคำอธิบายผลงานชิ้นนี้เป็นภาษาไทย:`n" + ($facts -join "`n")

          try {
            $reply = Invoke-AiChat $systemPrompt $userPrompt
          } catch {
            Send-Json $stream '502 Bad Gateway' @{ ok = $false; error = ('ติดต่อ RouterPlus ไม่สำเร็จ: ' + [string]$_.Exception.Message) } $null
            continue
          }
          [void]$script:AiHits.Add($now)

          $parsed = $null
          try { $parsed = (Get-AiJsonText $reply.text) | ConvertFrom-Json } catch { }

          $out = [ordered]@{ ok = $true; ai = $true; model = $reply.model; cost = $reply.cost }
          if ($parsed) {
            $out.short = Limit-Text ([string]$parsed.short) 120
            $out.description = Limit-Text ([string]$parsed.description) 900
            $details = @()
            foreach ($item in @($parsed.details)) {
              $line = Limit-Text ([string]$item) 160
              if ($line) { $details += $line }
            }
            if ($details.Count -gt 6) { $details = $details[0..5] }
            $out.details = $details
            $out.materials = Limit-Text ([string]$parsed.materials) 200
            $out.dims = Limit-Text ([string]$parsed.dims) 200
          } else {
            $out.description = Limit-Text $reply.text 900
          }
          Send-Json $stream '200 OK' $out $null
          continue
        }
        '^GET /api/messages$' {
          $items = @(Read-Messages)
          Send-Json $stream '200 OK' @{ ok = $true; items = $items; unread = (Get-UnreadCount $items) } $null
          continue
        }
        '^POST /api/messages/read$' {
          $data = $null
          try { $data = $req.body | ConvertFrom-Json } catch { }
          $items = @(Read-Messages)
          $flag = $true
          if ($data -and $null -ne $data.read) { $flag = [bool]$data.read }

          if ($data -and $data.all) {
            foreach ($m in $items) { Set-MessageRead $m $flag }
          } else {
            $id = Limit-Text ([string]$data.id) 40
            if (-not $id) {
              Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไม่พบข้อความนี้' } $null
              continue
            }
            $found = $false
            foreach ($m in $items) {
              if ([string]$m.id -eq $id) { Set-MessageRead $m $flag; $found = $true }
            }
            if (-not $found) {
              Send-Json $stream '404 Not Found' @{ ok = $false; error = 'ไม่พบข้อความนี้' } $null
              continue
            }
          }

          Save-Messages $items
          Send-Json $stream '200 OK' @{ ok = $true; items = $items; unread = (Get-UnreadCount $items) } $null
          continue
        }
        '^DELETE /api/messages$' {
          $id = Get-QueryValue $req.query 'id'
          if (-not $id) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไม่พบข้อความที่ต้องการลบ' } $null
            continue
          }
          $items = @(Read-Messages)
          $kept = @()
          $removed = $false
          foreach ($m in $items) {
            if ([string]$m.id -eq $id) { $removed = $true; continue }
            $kept += $m
          }
          if (-not $removed) {
            Send-Json $stream '404 Not Found' @{ ok = $false; error = 'ไม่พบข้อความนี้' } $null
            continue
          }
          Save-Messages $kept
          Send-Json $stream '200 OK' @{ ok = $true; items = $kept; unread = (Get-UnreadCount $kept) } $null
          continue
        }
        '^GET /api/subscribers$' {
          $items = @(Read-Subs)
          Send-Json $stream '200 OK' @{ ok = $true; items = $items; total = $items.Count } $null
          continue
        }
        '^DELETE /api/subscribers$' {
          $id = Get-QueryValue $req.query 'id'
          if (-not $id) {
            Send-Json $stream '400 Bad Request' @{ ok = $false; error = 'ไม่พบรายชื่อที่ต้องการลบ' } $null
            continue
          }
          $items = @(Read-Subs)
          $kept = @()
          $removed = $false
          foreach ($s in $items) {
            if ([string]$s.id -eq $id) { $removed = $true; continue }
            $kept += $s
          }
          if (-not $removed) {
            Send-Json $stream '404 Not Found' @{ ok = $false; error = 'ไม่พบรายชื่อนี้' } $null
            continue
          }
          Save-Subs $kept
          Send-Json $stream '200 OK' @{ ok = $true; items = $kept; total = $kept.Count } $null
          continue
        }
      }

      Send-Json $stream '404 Not Found' @{ ok = $false; error = 'ไม่พบ API นี้' } $null
      continue
    }

    # -------- sitemap / robots (สร้างจากข้อมูลจริงในหลังบ้าน)
    if (($method -eq 'GET' -or $method -eq 'HEAD') -and ($path -eq '/sitemap.xml' -or $path -eq '/robots.txt')) {
      $hostName = [string]$req.headers['host']
      if (-not $hostName) { $hostName = "localhost:$Port" }
      $base = "http://$hostName"

      if ($path -eq '/robots.txt') {
        $txt = "User-agent: *`nAllow: /`nDisallow: /admin.html`nDisallow: /api/`n`nSitemap: $base/sitemap.xml`n"
        $rb = [System.Text.Encoding]::UTF8.GetBytes($txt)
        if ($method -eq 'HEAD') { $rb = New-Object byte[] 0 }
        Send-Bytes $stream '200 OK' 'text/plain; charset=utf-8' $rb $null
        continue
      }

      $c = Read-JsonFile $contentPath
      $urls = New-Object System.Collections.ArrayList
      [void]$urls.Add($base + '/')
      foreach ($p in @('works.html', 'about.html', 'contact.html')) { [void]$urls.Add("$base/$p") }
      if ($c) {
        foreach ($w in @($c.works)) {
          $slug = [string]$w.slug
          if (-not $slug) { continue }
          [void]$urls.Add("$base/work.html?slug=" + [System.Uri]::EscapeDataString($slug))
        }
      }

      $sb = New-Object System.Text.StringBuilder
      [void]$sb.Append('<?xml version="1.0" encoding="UTF-8"?>' + "`n")
      [void]$sb.Append('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "`n")
      $lastMod = ''
      if ($c -and $c.updatedAt) { $lastMod = ([string]$c.updatedAt) }
      foreach ($u in $urls) {
        [void]$sb.Append('  <url><loc>' + [System.Security.SecurityElement]::Escape($u) + '</loc>')
        if ($lastMod) { [void]$sb.Append('<lastmod>' + [System.Security.SecurityElement]::Escape($lastMod) + '</lastmod>') }
        [void]$sb.Append("</url>`n")
      }
      [void]$sb.Append('</urlset>' + "`n")
      $xb = [System.Text.Encoding]::UTF8.GetBytes($sb.ToString())
      if ($method -eq 'HEAD') { $xb = New-Object byte[] 0 }
      Send-Bytes $stream '200 OK' 'application/xml; charset=utf-8' $xb $null
      continue
    }

    # -------- static
    $rel = [System.Uri]::UnescapeDataString($path).TrimStart('/')
    if ($rel -eq '' -or $rel -eq '.') { $rel = 'index.html' }
    if ($rel -eq 'admin') { $rel = 'admin.html' }

    if ($method -ne 'GET' -and $method -ne 'HEAD') {
      Send-Text $stream '405 Method Not Allowed' 'Method not allowed'
      continue
    }

    $full = [System.IO.Path]::GetFullPath((Join-Path $root ($rel -replace '/', '\')))
    $inside = $full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)

    # ไม่เสิร์ฟไฟล์ซ่อน (เช่น .freebuff) และไฟล์สคริปต์/ข้อมูลภายใน
    $blocked = $rel -match '(^|/)\.' -or $rel -like 'data/*' -or $rel -match '\.(ps1|cmd|bat|log)$'
    if ($blocked) {
      Send-Text $stream '403 Forbidden' 'Forbidden'
      continue
    }

    if ($inside -and (Test-Path $full -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $type = 'application/octet-stream'
      if ($types.ContainsKey($ext)) { $type = $types[$ext] }
      if ($method -eq 'HEAD') { $bytes = New-Object byte[] 0 }
      Send-Bytes $stream '200 OK' $type $bytes $null
    } else {
      $notFound = Join-Path $root '404.html'
      if (Test-Path $notFound -PathType Leaf) {
        $nf = [System.IO.File]::ReadAllBytes($notFound)
        if ($method -eq 'HEAD') { $nf = New-Object byte[] 0 }
        Send-Bytes $stream '404 Not Found' 'text/html; charset=utf-8' $nf $null
      } else {
        Send-Text $stream '404 Not Found' 'ไม่พบหน้าที่ต้องการ'
      }
    }
  } catch {
    $msg = $_.Exception.Message
    if ($msg -ne $lastLog) {
      Write-Host ("  ! " + $msg) -ForegroundColor DarkYellow
      $lastLog = $msg
    }
  } finally {
    if ($client) { try { $client.Close() } catch { } }
  }
}
