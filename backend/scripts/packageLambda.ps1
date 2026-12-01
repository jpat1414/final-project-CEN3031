$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$stageRoot = Join-Path $env:TEMP ("weatherwindow-lambda-" + [guid]::NewGuid().ToString("N"))
$outputZip = Join-Path $repoRoot "weatherwindow-lambda.zip"

try {
    New-Item -ItemType Directory -Path $stageRoot | Out-Null

    Copy-Item -Path (Join-Path $repoRoot "backend\src") -Destination $stageRoot -Recurse
    Copy-Item -Path (Join-Path $repoRoot "package.json") -Destination $stageRoot
    Copy-Item -Path (Join-Path $repoRoot "package-lock.json") -Destination $stageRoot

    Push-Location $stageRoot
    try {
        & npm.cmd ci --omit=dev
        if ($LASTEXITCODE -ne 0) {
            throw "Production dependency installation failed"
        }
    }
    finally {
        Pop-Location
    }

    if (Test-Path -LiteralPath $outputZip) {
        Remove-Item -LiteralPath $outputZip -Force
    }

    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem

    $archive = [System.IO.Compression.ZipFile]::Open(
        $outputZip,
        [System.IO.Compression.ZipArchiveMode]::Create
    )
    try {
        Get-ChildItem -LiteralPath $stageRoot -Recurse -File -Force | ForEach-Object {
            $relativePath = $_.FullName.Substring($stageRoot.Length).TrimStart("\", "/")
            $entryName = $relativePath.Replace("\", "/")
            $entry = $archive.CreateEntry(
                $entryName,
                [System.IO.Compression.CompressionLevel]::Optimal
            )
            $source = [System.IO.File]::OpenRead($_.FullName)
            $destination = $entry.Open()
            try {
                $source.CopyTo($destination)
            }
            finally {
                $destination.Dispose()
                $source.Dispose()
            }
        }
    }
    finally {
        $archive.Dispose()
    }

    $archive = [System.IO.Compression.ZipFile]::OpenRead($outputZip)
    try {
        $entries = $archive.Entries | ForEach-Object { $_.FullName }
        if ($entries -notcontains "src/lambda.js") {
            throw "ZIP is missing src/lambda.js"
        }
        if ($entries -notcontains "node_modules/serverless-http/package.json") {
            throw "ZIP is missing the serverless-http production dependency"
        }
        $forbiddenEntries = @(
            $entries | Where-Object {
                $_ -match '(^|/)\.env($|/)|(^|/)frontend(/|$)'
            }
        )
        if ($forbiddenEntries.Count -gt 0) {
            throw "ZIP contains a forbidden environment or frontend file"
        }
    }
    finally {
        $archive.Dispose()
    }

    Write-Output "Created $outputZip"
}
finally {
    if (Test-Path -LiteralPath $stageRoot) {
        Remove-Item -LiteralPath $stageRoot -Recurse -Force
    }
}
