param(
    [string]$LanIp = ""
)

$ErrorActionPreference = "Stop"

$mkcert = Get-Command mkcert -ErrorAction SilentlyContinue
if (-not $mkcert) {
    throw "mkcert was not found. Install it with 'choco install mkcert' or 'scoop bucket add extras; scoop install mkcert', then reopen PowerShell."
}

if ([string]::IsNullOrWhiteSpace($LanIp)) {
    $udp = New-Object System.Net.Sockets.UdpClient
    try {
        $udp.Connect("8.8.8.8", 80)
        $LanIp = $udp.Client.LocalEndPoint.Address.ToString()
    }
    finally {
        $udp.Dispose()
    }
}

try {
    $parsedIp = [System.Net.IPAddress]::Parse($LanIp)
}
catch {
    throw "Could not determine a usable LAN IPv4 address. Re-run with -LanIp <AirControl-PC-address>."
}

if ($parsedIp.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or $LanIp -like "127.*" -or $LanIp -like "169.254.*") {
    throw "Could not determine a usable LAN IPv4 address. Re-run with -LanIp <AirControl-PC-address>."
}

$localAppData = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
if ([string]::IsNullOrWhiteSpace($localAppData)) {
    throw "Windows did not provide a Local AppData folder."
}

$certDirectory = Join-Path $localAppData "AirControl\certs"
New-Item -ItemType Directory -Force -Path $certDirectory | Out-Null
$certFile = Join-Path $certDirectory "aircontrol.pem"
$keyFile = Join-Path $certDirectory "aircontrol-key.pem"
$iosCaFile = Join-Path $certDirectory "aircontrol-rootCA.cer"

$caOutput = & $mkcert.Source -CAROOT
if ($LASTEXITCODE -ne 0) {
    throw "mkcert could not report its CA directory."
}
$caDirectory = ($caOutput | Select-Object -Last 1).Trim()
if ([string]::IsNullOrWhiteSpace($caDirectory)) {
    throw "mkcert returned an empty CA directory."
}
$rootCaFile = Join-Path $caDirectory "rootCA.pem"
$rootCaKeyFile = Join-Path $caDirectory "rootCA-key.pem"
$hasRootCa = Test-Path -LiteralPath $rootCaFile -PathType Leaf
$hasRootCaKey = Test-Path -LiteralPath $rootCaKeyFile -PathType Leaf
if ($hasRootCa -ne $hasRootCaKey) {
    throw "The mkcert CA is incomplete. Preserve the existing CA files and repair mkcert's CA directory before continuing."
}

Write-Host ""
Write-Host "mkcert will install or reuse its local CA in the Windows trusted root store."
Write-Host "This lets browsers on this PC trust certificates issued by this CA; it does not publish the CA."
if ($hasRootCa) {
    Write-Host "Existing mkcert CA will be reused from: $caDirectory"
}
else {
    Write-Host "No existing mkcert CA was found. mkcert will create one for this first setup."
}
$confirmation = Read-Host "Type YES to continue"
if ($confirmation -cne "YES") {
    throw "Cancelled. No CA trust-store changes or AirControl certificate generation were made."
}

& $mkcert.Source -install
if ($LASTEXITCODE -ne 0) {
    throw "mkcert could not install its local CA. Run PowerShell as your normal user and follow mkcert's Windows installation instructions."
}
if (-not (Test-Path -LiteralPath $rootCaFile -PathType Leaf) -or
    -not (Test-Path -LiteralPath $rootCaKeyFile -PathType Leaf)) {
    throw "mkcert did not leave a complete CA in its reported directory: $caDirectory"
}

$mkcertArgs = @(
    "-cert-file", $certFile,
    "-key-file", $keyFile,
    $LanIp,
    "localhost",
    "127.0.0.1",
    "::1"
)
& $mkcert.Source @mkcertArgs
if ($LASTEXITCODE -ne 0) {
    throw "mkcert could not create the AirControl certificate."
}

$certUtil = Get-Command certutil.exe -ErrorAction SilentlyContinue
if (-not $certUtil) {
    throw "certutil.exe was not found. It is required to convert the public CA certificate to DER for iOS."
}
& $certUtil.Source -decode $rootCaFile $iosCaFile | Out-Null
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $iosCaFile -PathType Leaf)) {
    throw "Could not create the DER-encoded iOS CA certificate at $iosCaFile."
}
try {
    $iosCertificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($iosCaFile)
    if ($iosCertificate.HasPrivateKey) {
        throw "The iOS certificate unexpectedly contains a private key."
    }
    $iosCertificate.Dispose()
}
catch {
    throw "The generated iOS CA file is not a valid public DER certificate: $($_.Exception.Message)"
}

[Environment]::SetEnvironmentVariable("AIRCONTROL_TLS_CERT", $certFile, "User")
[Environment]::SetEnvironmentVariable("AIRCONTROL_TLS_KEY", $keyFile, "User")
$env:AIRCONTROL_TLS_CERT = $certFile
$env:AIRCONTROL_TLS_KEY = $keyFile

Write-Host ""
Write-Host "AirControl HTTPS is configured for https://$LanIp`:8765/"
Write-Host "Certificate: $certFile"
Write-Host "Private key: $keyFile"
Write-Host "mkcert public root CA (PEM): $rootCaFile"
Write-Host "iPhone/iPad trust certificate (public DER): $iosCaFile"
Write-Host ""
Write-Host "AIRCONTROL_TLS_CERT and AIRCONTROL_TLS_KEY are saved for your Windows user."
Write-Host "Restart AirControl to use HTTPS. This certificate includes the selected LAN IPv4 address as an IP SAN."
Write-Host ""
Write-Host "iPhone/iPad setup:"
Write-Host "  1. Transfer only this public certificate to the iPhone using a USB drive readable in the Files app:"
Write-Host "     $iosCaFile"
Write-Host "  2. Open the .cer file and follow the prompts to install its configuration profile."
Write-Host "  3. In Settings, open General > VPN & Device Management and install/review the downloaded profile."
Write-Host "  4. In Settings, open General > About > Certificate Trust Settings and enable full trust for the AirControl root."
Write-Host "  5. Open the HTTPS AirControl address in Safari and proceed only if there is no certificate warning."
Write-Warning "Never transfer or share rootCA-key.pem. Never bypass browser certificate warnings."
