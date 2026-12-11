param(
    [Parameter(Mandatory = $true)][string]$NodeDirectory,
    [string]$AiDirectory
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$runtime = (Resolve-Path -LiteralPath $NodeDirectory).Path
$node = Join-Path $runtime 'node.exe'
if ((& $node -p 'process.platform + process.arch') -ne 'win32x64') { throw 'Supply a Windows x64 Node runtime.' }
if ((& node -v) -ne (& $node -v)) { throw 'Build and packaged Node versions must match.' }
$license = Join-Path $runtime 'LICENSE'
if (!(Test-Path -LiteralPath $license)) { throw 'Supply the Node distribution LICENSE with the runtime.' }
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$stage = Join-Path $root ".npm-cache/windows-basti-$([guid]::NewGuid())"
$standalone = Join-Path $root '.next/standalone'
New-Item -ItemType Directory -Path "$stage/runtime","$stage/.next" | Out-Null
Get-ChildItem -LiteralPath $standalone -Force | Where-Object { $_.Name -notlike '.env*' } |
    Copy-Item -Destination $stage -Recurse -Force
Copy-Item -LiteralPath (Join-Path $root '.next/static') -Destination "$stage/.next/static" -Recurse
if (Test-Path -LiteralPath (Join-Path $root 'public')) {
    Copy-Item -LiteralPath (Join-Path $root 'public') -Destination $stage -Recurse
}
Copy-Item -LiteralPath $node,$license -Destination "$stage/runtime"
Copy-Item -LiteralPath "$root/LICENSE","$root/THIRD_PARTY_NOTICES.md","$root/release/Start Basti.cmd","$root/release/launch.cjs" -Destination $stage
Set-Content -LiteralPath "$stage/version.txt" -Value $version
Push-Location $stage
try {
    'require("better-sqlite3")(":memory:").close()' | & $node
    if ($LASTEXITCODE) { throw 'The packaged SQLite binary failed to load.' }
} finally { Pop-Location }
if ($AiDirectory) {
    $ai = (Resolve-Path -LiteralPath $AiDirectory).Path
    if (!(Test-Path -LiteralPath (Join-Path $ai 'ollama.exe'))) { throw 'Run prepare-bundled-ai.ps1 first.' }
    Copy-Item -LiteralPath $ai -Destination "$stage/ai" -Recurse
}
$filename = if ($AiDirectory) { 'Basti-windows-x64-ai.zip' } else { 'Basti-windows-x64.zip' }
New-Item -ItemType Directory -Path (Join-Path $root "dist") -Force | Out-Null
$zip = Join-Path $root "dist/$filename"
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip }
& tar.exe -a -cf $zip --options zip:compression=store -C $stage .
if ($LASTEXITCODE) { throw 'Cannot create Windows archive.' }
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$zip.sha256" -Value "$hash  $filename"
Write-Output $zip
