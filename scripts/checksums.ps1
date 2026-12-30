param([ValidateSet('Windows','Android','All')][string]$Target='All')
$ErrorActionPreference='Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content "$root/package.json" -Raw | ConvertFrom-Json).version
$release = Join-Path $root 'release'
$windows = @('aiboTV-Setup-x64.exe',"aiboTV-$version-full.zip",'latest.json')
$android = @('看剧吧-arm64.apk','看剧吧-通用版.apk')
# GitHub normalized these two asset names on the v1.1.0 release.
$aliases = @{'看剧吧-arm64.apk'='-arm64.apk'; '看剧吧-通用版.apk'='-.apk'}
$lines = foreach ($name in ($windows + $android)) {
    $path = Join-Path $release $name
    $required = $Target -eq 'All' -or ($Target -eq 'Windows' -and $name -in $windows) -or ($Target -eq 'Android' -and $name -in $android)
    if (!$required -and !(Test-Path -LiteralPath $path)) { continue }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant()
    "$hash  $name"
    if ($aliases.ContainsKey($name)) { "$hash  $($aliases[$name])" }
}
[IO.File]::WriteAllLines((Join-Path $release 'SHA256SUMS'),[string[]]$lines,[Text.UTF8Encoding]::new($false))
