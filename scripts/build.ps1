param(
    [ValidateSet('Windows', 'Android', 'All')]
    [string]$Target = 'All'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    New-Item -ItemType Directory -Force work, release | Out-Null
    $env:GOCACHE = "$PWD/work/cache"
    $env:TMP = "$PWD/work"
    $env:TEMP = "$PWD/work"
    npm.cmd run build
    npm.cmd test
    if ($Target -ne 'Android') {
        go build -tags embedded -ldflags '-s -w -H windowsgui' -o release/看剧吧.exe ./backend/cmd/kanjuba
    }
    if ($Target -ne 'Windows') {
        & "$PSScriptRoot/android.ps1"
    }
} finally {
    Pop-Location
}
