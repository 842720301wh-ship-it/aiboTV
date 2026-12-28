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
        $version=(Get-Content package.json -Raw|ConvertFrom-Json).version
        New-Item -ItemType Directory -Force work/windows | Out-Null
        go build -tags embedded -ldflags "-s -w -H windowsgui -X kanjuba/backend/internal/updates.Version=$version" -o work/windows/Service.exe ./backend/cmd/kanjuba
        & "$PSScriptRoot/windows/build.ps1"
        & "$PSScriptRoot/windows/archive.ps1" $version
    }
    if ($Target -ne 'Windows') {
        & "$PSScriptRoot/android.ps1"
    }
    $packages = @()
    if ($Target -ne 'Android') { $packages += 'aiboTV-Setup-x64.exe',"aiboTV-$version-full.zip",'latest.json' }
    if ($Target -ne 'Windows') { $packages += '看剧吧-arm64.apk','看剧吧-通用版.apk' }
    $packages | ForEach-Object {
        $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path release $_)).Hash.ToLowerInvariant()
        "$hash  $_"
    } | Set-Content release/SHA256SUMS -Encoding utf8NoBOM
} finally {
    Pop-Location
}

