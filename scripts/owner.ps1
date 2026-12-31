$ErrorActionPreference = 'Stop'
$directory = Join-Path $env:LOCALAPPDATA 'SEEK'
$keyFile = Join-Path $directory 'owner.key'
$previous = $env:SEEK_OWNER_KEY
try {
    if (-not $previous) {
        [void][IO.Directory]::CreateDirectory($directory)
        if (-not (Test-Path -LiteralPath $keyFile)) {
            $bytes = New-Object byte[] 32
            $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
            $key = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
            [IO.File]::WriteAllText($keyFile, $key)
        }
        $env:SEEK_OWNER_KEY = [IO.File]::ReadAllText($keyFile).Trim()
        if ($env:SEEK_OWNER_KEY.Length -ne 64) { throw 'Invalid owner key file.' }
        Write-Host "Open http://127.0.0.1:8080/admin and select $keyFile"
    }
    & (Join-Path $PSScriptRoot '..\backend\build\seek.exe')
    if ($LASTEXITCODE) { throw 'SEEK stopped with an error.' }
} finally {
    $env:SEEK_OWNER_KEY = $previous
}
