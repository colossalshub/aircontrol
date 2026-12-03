# Builds release\AirControl.exe. The file installs a one-folder app under
# %LOCALAPPDATA%\AirControl\app and starts it with PYTHONHOME cleared.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "Building one-folder AirControl..."
python -m PyInstaller --noconfirm --clean AirControl.spec
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$appDir = Join-Path $root "dist\AirControl"
if (-not (Test-Path (Join-Path $appDir "AirControl.exe"))) {
    throw "PyInstaller did not write dist\AirControl\AirControl.exe"
}

$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
    throw "The .NET Framework compiler is missing: $csc"
}

$launcherExe = Join-Path $env:TEMP ("AirControl-launcher-" + [guid]::NewGuid().ToString("n") + ".exe")
$icon = Join-Path $root "client\icons\icon.ico"
Write-Host "Compiling launcher..."
& $csc /nologo /optimize /target:winexe /platform:anycpu "/win32icon:$icon" `
    /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll `
    "/out:$launcherExe" (Join-Path $PSScriptRoot "launcher.cs")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$zip = Join-Path $env:TEMP ("AirControl-payload-" + [guid]::NewGuid().ToString("n") + ".zip")
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($appDir, $zip)

$release = Join-Path $root "release"
New-Item -ItemType Directory -Force -Path $release | Out-Null
$httpsSetup = Join-Path $PSScriptRoot "setup-local-https.ps1"
Copy-Item -Path $httpsSetup -Destination (Join-Path $release "setup-local-https.ps1") -Force
$out = Join-Path $release "AirControl.exe"
if (Test-Path $out) { Remove-Item $out -Force }

$sha = [System.Security.Cryptography.SHA256]::Create()
$hash = New-Object byte[] 32
$zipLength = [int64](Get-Item $zip).Length
$buffer = New-Object byte[] 65536
$inputStream = [System.IO.File]::OpenRead($zip)
try {
    while (($read = $inputStream.Read($buffer, 0, $buffer.Length)) -gt 0) {
        $sha.TransformBlock($buffer, 0, $read, $null, 0) | Out-Null
    }
    $sha.TransformFinalBlock($buffer, 0, 0) | Out-Null
    [Array]::Copy($sha.Hash, $hash, 32)
}
finally {
    $inputStream.Dispose()
    $sha.Dispose()
}

$magic = [byte[]][char[]]@('A', 'C', 'P', 'Y')
$lengthBytes = [BitConverter]::GetBytes([int64]$zipLength)
$output = [System.IO.File]::Create($out)
try {
    $launcherStream = [System.IO.File]::OpenRead($launcherExe)
    try { $launcherStream.CopyTo($output) }
    finally { $launcherStream.Dispose() }
    $zipStream = [System.IO.File]::OpenRead($zip)
    try { $zipStream.CopyTo($output) }
    finally { $zipStream.Dispose() }
    $output.Write($magic, 0, 4)
    $output.Write($hash, 0, 32)
    $output.Write($lengthBytes, 0, 8)
}
finally {
    $output.Dispose()
}

Remove-Item $zip -Force
Remove-Item $launcherExe -Force
Write-Host "Wrote $out"
