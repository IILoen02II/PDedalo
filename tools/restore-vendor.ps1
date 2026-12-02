# Restauración de las MISMAS versiones. No ejecuta npm install ni scripts de paquetes.
# Ejecutar únicamente si falta una distribución. Un cambio de versión requiere revisión.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$lock = Get-Content -Raw -LiteralPath (Join-Path $projectRoot 'lib/INTEGRITY.json') | ConvertFrom-Json
$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ('dedalo-vendor-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempRoot | Out-Null
foreach ($package in $lock.packages) {
    $archive = Join-Path $tempRoot ($package.name + '.tgz')
    $extract = Join-Path $tempRoot $package.name
    New-Item -ItemType Directory -Path $extract | Out-Null
    Invoke-WebRequest -Uri $package.tarball -OutFile $archive
    tar -xf $archive -C $extract --strip-components=1
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo extraer el paquete' }
    $sourceFile = Join-Path $extract $package.originalFile
    if ($package.patch) {
        $derived = Join-Path $extract 'vendor-derived.js'
        node (Join-Path $projectRoot $package.patch) $sourceFile $derived
        if ($LASTEXITCODE -ne 0) { throw 'Falló la reproducción del parche de JSZip' }
        $sourceFile = $derived
    }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $sourceFile).Hash.ToLowerInvariant()
    if ($hash -ne $package.sha256) { throw 'El archivo descargado no coincide con el hash fijado' }
    $destination = Join-Path $projectRoot $package.file
    if (Test-Path -LiteralPath $destination) {
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash.ToLowerInvariant() -ne $hash) { throw 'Existe una distribución modificada; no se sobrescribe' }
    } else {
        New-Item -ItemType Directory -Force -Path (Split-Path $destination -Parent) | Out-Null
        Copy-Item -LiteralPath $sourceFile -Destination $destination
    }
    $license = Join-Path $projectRoot $package.licenseFile
    if (-not (Test-Path -LiteralPath $license)) { Copy-Item -LiteralPath (Join-Path $extract (Split-Path $license -Leaf)) -Destination $license }
}
Write-Output 'Distribuciones restauradas sin alterar las existentes. Los archivos temporales están en:'
Write-Output $tempRoot
