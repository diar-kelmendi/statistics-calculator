# Ndihmes lokal: hap faqen dhe i percjell pyetjet te NVIDIA NIM.
# Punon vetem ne kete kompjuter (localhost). Celesi nuk shkon kurre te faqja.
param(
    [string]$Upstream = 'https://integrate.api.nvidia.com/v1/chat/completions',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::Expect100Continue = $false
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'skedaret'

function Read-Settings($name) {
    $path = Join-Path $PSScriptRoot $name
    if (-not (Test-Path -LiteralPath $path)) { return @() }
    @(Get-Content -LiteralPath $path | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith('#') })
}

$key = @(Read-Settings 'key.txt')[0]
if (-not $key) {
    Write-Host 'Nuk ka celes te ai\key.txt.'
    $key = "$(Read-Host 'Ngjitni celesin (nuk ruhet), ose shtypni Enter per te vazhduar pa AI')".Trim()
}
$models = @(Read-Settings 'models.txt')
$fastModels = @(Read-Settings 'models-fast.txt')
if (-not $fastModels) { $fastModels = $models }
if (-not $models) { Write-Host 'Mungon ai\models.txt.'; exit 1 }

$listener = $null
foreach ($port in 8765..8775) {
    try {
        $listener = New-Object System.Net.HttpListener
        $listener.Prefixes.Add("http://localhost:$port/")
        $listener.Start()
        break
    } catch { $listener = $null }
}
if (-not $listener) { Write-Host 'Nuk u gjet port i lire (8765-8775).'; exit 1 }

$address = "http://localhost:$port"
Write-Host "Faqja: $address/FaqjaKryesore.html"
Write-Host 'Lereni kete dritare hapur. Mbylleni kur te perfundoni.'
if (-not $NoBrowser) { Start-Process "$address/FaqjaKryesore.html" }

function Send-Bytes($response, $status, $type, [byte[]]$bytes) {
    $response.StatusCode = $status
    $response.ContentType = $type
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Send-Json($response, $status, $object) {
    Send-Bytes $response $status 'application/json; charset=utf-8' $utf8.GetBytes(($object | ConvertTo-Json -Compress))
}

# Vetem faqja, css/ dhe js/. Dosja ai/ (ku eshte celesi) nuk sherbehet kurre.
function Send-File($response, $path) {
    if ($path -eq '/') { $path = '/FaqjaKryesore.html' }
    if ($path -cnotmatch '^/(FaqjaKryesore\.html|(css|js)(/vendor)?/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.(css|js))$') {
        Send-Json $response 404 @{ error = 'Nuk u gjet.' }
        return
    }
    $file = Join-Path $root $path.Substring(1)
    if (-not (Test-Path -LiteralPath $file)) { Send-Json $response 404 @{ error = 'Nuk u gjet.' }; return }
    $type = @{ '.html' = 'text/html'; '.css' = 'text/css'; '.js' = 'text/javascript' }[[IO.Path]::GetExtension($file)]
    Send-Bytes $response 200 "$type; charset=utf-8" ([IO.File]::ReadAllBytes($file))
}

function Send-Chat($request, $response) {
    # Vetem faqja jone mund ta perdore celesin, jo faqe te tjera ne shfletues.
    if ($request.Headers['Origin'] -ne $address) { Send-Json $response 403 @{ error = 'Kerkese e palejuar.' }; return }
    if (-not $key) { Send-Json $response 401 @{ error = 'Mungon celesi.' }; return }
    if ($request.ContentLength64 -gt 100000) { Send-Json $response 413 @{ error = 'Pyetja eshte shume e gjate.' }; return }

    $body = (New-Object IO.StreamReader($request.InputStream, $utf8)).ReadToEnd() | ConvertFrom-Json
    $messages = @($body.messages | ForEach-Object { @{ role = [string]$_.role; content = [string]$_.content } })
    $lastError = 'Asnje model nuk u pergjigj.'
    $lastStatus = 502

    # "fast": modelet e shpejta dhe me pak pritje; perndryshe modelet me te forta.
    $fast = $body.mode -eq 'fast'
    $list = if ($fast) { $fastModels } else { $models }
    $wait = if ($fast) { 60000 } else { 300000 }

    foreach ($model in $list) {
        $payload = $utf8.GetBytes((@{ model = $model; messages = $messages; max_tokens = 16000; stream = $true } | ConvertTo-Json -Depth 5 -Compress))
        $upstreamResponse = $null
        try {
            $call = [Net.HttpWebRequest]::Create($Upstream)
            $call.Method = 'POST'
            $call.ContentType = 'application/json'
            $call.Accept = 'text/event-stream'
            $call.Headers['Authorization'] = "Bearer $key"
            $call.Timeout = $wait
            $call.ReadWriteTimeout = $wait
            $out = $call.GetRequestStream()
            $out.Write($payload, 0, $payload.Length)
            $out.Close()
            $upstreamResponse = $call.GetResponse()
        } catch {
            $failure = $_.Exception
            while ($failure -and -not ($failure -is [Net.WebException])) { $failure = $failure.InnerException }
            if ($failure -and $failure.Response) { $lastStatus = [int]$failure.Response.StatusCode }
            $lastError = "NVIDIA ($lastStatus): $($_.Exception.Message)"
            Write-Host "$model -> $lastError"
            # Celes i gabuar ose kufiri i kerkesave: modelet e tjera nuk ndihmojne.
            if (@(401, 403, 429) -contains $lastStatus) { break }
            continue
        }

        Write-Host "Pergjigje nga $model"
        $response.StatusCode = 200
        $response.ContentType = 'text/event-stream; charset=utf-8'
        $response.SendChunked = $true
        $stream = $upstreamResponse.GetResponseStream()
        $buffer = New-Object byte[] 4096
        try {
            while (($read = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
                $response.OutputStream.Write($buffer, 0, $read)
                $response.OutputStream.Flush()
            }
        } finally { $upstreamResponse.Close() }
        return
    }
    Send-Json $response $lastStatus @{ error = $lastError }
}

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response
    try {
        $path = $request.Url.AbsolutePath
        if ($path -eq '/api/status') { Send-Json $response 200 @{ ai = $true; model = $models[0] } }
        elseif ($path -eq '/api/chat' -and $request.HttpMethod -eq 'POST') { Send-Chat $request $response }
        elseif ($request.HttpMethod -eq 'GET') { Send-File $response $path }
        else { Send-Json $response 405 @{ error = 'Nuk lejohet.' } }
    } catch {
        Write-Host "Gabim: $($_.Exception.Message)"
    } finally {
        try { $response.Close() } catch {}
    }
}
