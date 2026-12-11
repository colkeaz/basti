param(
    [string]$CacheDirectory = '.npm-cache/bundled-ai',
    [string]$ExistingModelCache = "$env:USERPROFILE/.ollama/models"
)
$ErrorActionPreference = 'Stop'
$runtimeSha = 'd52aea2d323bdd324bf66a4b1226844aa5fb665cc5974fbcceceda1ce3d934eb'
$manifestSha = '359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7'
$registry = 'https://registry.ollama.ai/v2/library/qwen3'
New-Item -Path $CacheDirectory -ItemType Directory -Force | Out-Null
$cache = (Resolve-Path -LiteralPath $CacheDirectory).Path
function Read-Digest([string]$Path) {
    if (Test-Path -LiteralPath $Path -PathType Leaf) {
        return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
    }
    return ''
}
function Get-VerifiedFile([string]$Url, [string]$Path, [string]$Sha, [string]$Local = '') {
    if ((Read-Digest $Path) -eq $Sha) { return }
    $partial = "$Path.partial"
    if ($Local -and (Read-Digest $Local) -eq $Sha) {
        Copy-Item -LiteralPath $Local -Destination $partial -Force
    } else {
        & curl.exe -fL --retry 3 --silent --show-error $Url -o $partial
        if ($LASTEXITCODE) { throw "Cannot fetch $Url." }
    }
    if ((Read-Digest $partial) -ne $Sha) { throw "Checksum mismatch for $Url." }
    Move-Item -LiteralPath $partial -Destination $Path -Force
}
$archive = Join-Path $cache 'ollama-windows-amd64.zip'
Get-VerifiedFile 'https://github.com/ollama/ollama/releases/download/v0.40.10/ollama-windows-amd64.zip' $archive $runtimeSha
$ai = Join-Path $cache 'ai'
New-Item -Path $ai -ItemType Directory -Force | Out-Null
if (!(Test-Path -LiteralPath (Join-Path $ai 'ollama.exe'))) {
    & tar.exe -xf $archive -C $ai
    if ($LASTEXITCODE) { throw 'Cannot extract the Ollama runtime.' }
}
if (!(Test-Path -LiteralPath (Join-Path $ai 'ollama.exe'))) { throw 'Ollama executable is missing.' }
$blobs = Join-Path $ai 'models/blobs'
$manifests = Join-Path $ai 'models/manifests/registry.ollama.ai/library/qwen3'
New-Item -Path $blobs,$manifests -ItemType Directory -Force | Out-Null
$manifestPath = Join-Path $manifests '4b'
Get-VerifiedFile "$registry/manifests/4b" $manifestPath $manifestSha
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
foreach ($layer in (@($manifest.config) + @($manifest.layers))) {
    $hash = $layer.digest.Substring(7)
    $filename = "sha256-$hash"
    Get-VerifiedFile "$registry/blobs/$($layer.digest)" (Join-Path $blobs $filename) $hash (Join-Path $ExistingModelCache "blobs/$filename")
    if ($layer.mediaType -eq 'application/vnd.ollama.image.license') {
        Copy-Item -LiteralPath (Join-Path $blobs $filename) -Destination (Join-Path $ai 'LICENSE-Qwen3') -Force
    }
}
& curl.exe -fsSL 'https://raw.githubusercontent.com/ollama/ollama/v0.40.10/LICENSE' -o (Join-Path $ai 'LICENSE-Ollama')
if ($LASTEXITCODE) { throw 'Cannot fetch runtime license.' }
Write-Output $ai
