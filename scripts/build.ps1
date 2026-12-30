param(
    [ValidateSet('Windows', 'Android', 'All')]
    [string]$Target = 'All'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    Import-Module "$PSHOME/Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1" -ErrorAction Stop
    New-Item -ItemType Directory -Force work, release | Out-Null
    $env:GOCACHE = "$PWD/work/cache"
    $env:TMP = "$PWD/work"
    $env:TEMP = "$PWD/work"
    npm.cmd run build:frontend
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    if ($Target -ne 'Android') {
        $version=(Get-Content package.json -Raw|ConvertFrom-Json).version
        New-Item -ItemType Directory -Force work/windows | Out-Null
        go build -tags embedded -ldflags "-s -w -H windowsgui -X kanjuba/backend/internal/updates.Version=$version" -o work/windows/Service.exe ./backend/cmd/kanjuba
        if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
        & "$PSScriptRoot/windows/build.ps1"
        & "$PSScriptRoot/windows/archive.ps1" $version
    }
    if ($Target -ne 'Windows') {
        & "$PSScriptRoot/android.ps1"
    }
    & "$PSScriptRoot/checksums.ps1" $Target
} finally {
    Pop-Location
}
