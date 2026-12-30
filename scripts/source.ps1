$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$files = @('go.mod','go.sum','package.json','package-lock.json','.prettierrc.json','.gitignore','README.md')
$files += @('channel-worker/index.ts','channel-worker/categories.js','channel-worker/guard.test.mjs','channel-worker/limits.js','channel-worker/budget.js','channel-worker/wrangler.toml','channel-worker/package.json','channel-worker/package-lock.json','channel-worker/README.md','channel-worker/upstream/LICENSE')
$folders = @('frontend','backend','android','scripts','tests','channel-worker/upstream/src')
New-Item -ItemType Directory -Force (Join-Path $root 'release') | Out-Null
$archive = Join-Path $root 'release/看剧吧-源码.zip'
$stream = [IO.File]::Open($archive, [IO.FileMode]::Create)
try {
    $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($folder in $folders) {
            foreach ($file in Get-ChildItem -LiteralPath (Join-Path $root $folder) -File -Recurse) {
                $path = [IO.Path]::GetRelativePath($root,$file.FullName).Replace('\','/')
                if ($path -notmatch '(^|/)(dist|node_modules|build|\.gradle|\.vite)/|\.(jks|keystore|apk|exe|log)$') {
                    $files += $path
                }
            }
        }
        foreach ($name in $files) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $root $name),$name) | Out-Null
        }
    } finally {
        $zip.Dispose()
    }
} finally {
    $stream.Dispose()
}
Get-Item $archive
