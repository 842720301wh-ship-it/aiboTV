$ErrorActionPreference = 'Stop'
$stage = $env:AIBOTV_STAGE
if (!$stage -or (Split-Path -Leaf $stage) -notmatch '^\.aiboTV-update-\d+$') { throw 'Invalid staging directory' }
$root = Split-Path -Parent $stage
$done = @()
$keep = $false
$launcher = Join-Path $root 'Kanjuba.exe'
Set-Location -LiteralPath $root
[Environment]::CurrentDirectory = $root
try {
    for ($i=0; $i -lt 100; $i++) {
        $mutex = $null
        if (![Threading.Mutex]::TryOpenExisting('KanjubaDesktop',[ref]$mutex)) { break }
        $mutex.Dispose()
        Start-Sleep -Milliseconds 200
    }
    if ($i -eq 100) { throw 'Desktop still running' }
    foreach ($name in $env:AIBOTV_FILES.Split(' ')) {
        $dest = Join-Path $root $name
        $src = Join-Path $stage $name
        for ($attempt=0; ; $attempt++) {
            try { [IO.File]::Replace($src,$dest,($src + '.old')); break }
            catch { if ($attempt -ge 20) { throw }; Start-Sleep -Milliseconds 200 }
        }
        $done += $name
    }
    Start-Process -FilePath $launcher -WorkingDirectory $root
} catch {
    foreach ($name in $done) {
        try { [IO.File]::Replace((Join-Path $stage ($name + '.old')),(Join-Path $root $name),(Join-Path $stage $name)) }
        catch { $keep = $true }
    }
    if (!$keep -and $i -lt 100) { Start-Process -FilePath $launcher -WorkingDirectory $root }
    Add-Type -AssemblyName System.Windows.Forms
    [Windows.Forms.MessageBox]::Show(('Update failed. Please reinstall aiboTV if needed. ' + $root))
} finally {
    if (!$keep) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
