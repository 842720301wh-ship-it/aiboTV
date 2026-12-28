param([string]$Version)
$ErrorActionPreference='Stop'
$files = 'Kanjuba.exe','Service.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'
$name = "aiboTV-$Version-full.zip"
$paths = $files | ForEach-Object { Join-Path work/windows $_ }
Compress-Archive -LiteralPath $paths -DestinationPath "release/$name" -Force
$hash = (Get-FileHash "release/$name" -Algorithm SHA256).Hash
$notes = "aiboTV v$Version"
if (Test-Path "release-notes-$Version.md") { $notes = Get-Content "release-notes-$Version.md" -Raw -Encoding UTF8 }
$json = [ordered]@{
    schema_version=1
    tag_name="v$Version"
    version=$Version
    body=$notes
    published_at=[datetime]::UtcNow.ToString('o')
    archive=$name
    archiveSha256=$hash
    assets=@(@{
        name=$name
        browser_download_url="https://github.com/842720301wh-ship-it/aiboTV/releases/download/v$Version/$name"
        size=(Get-Item "release/$name").Length
        digest="sha256:" + $hash.ToLowerInvariant()
    })
} | ConvertTo-Json -Depth 5
[IO.File]::WriteAllText("$PWD/release/latest.json",$json,[Text.UTF8Encoding]::new($false))
