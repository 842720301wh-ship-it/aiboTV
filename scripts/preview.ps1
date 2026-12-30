$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$env:GOCACHE="$PWD/work/cache"
$env:TMP="$PWD/work"
$env:TEMP="$PWD/work"
npm.cmd run build
npm.cmd test
New-Item -ItemType Directory -Force work/preview | Out-Null
Copy-Item work/windows/*.dll work/preview
go build -tags embedded -ldflags "-s -w -H windowsgui" -o work/preview/Service.exe ./backend/cmd/kanjuba
& "$PSScriptRoot/preview-window.ps1"
& "$PSScriptRoot/android.ps1" -Preview



