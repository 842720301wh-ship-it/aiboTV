$ErrorActionPreference='Stop'
$nsis=$env:NSIS_HOME
if (!$nsis) {
    $nsis=(Get-ChildItem "$env:LOCALAPPDATA/electron-builder/Cache/nsis/*/makensis.exe" -ErrorAction SilentlyContinue | Select-Object -First 1).DirectoryName
}
$compiler=if ($nsis) {"$nsis/makensis.exe"} else {"makensis.exe"}
if (!(Test-Path work/webview2/WebView2Loader.dll)) {
    $v='1.0.3856.49'
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$v/microsoft.web.webview2.$v.nupkg" -OutFile work/sdk.zip
    Expand-Archive work/sdk.zip work/sdk -Force
    New-Item -Type Directory -Force work/webview2 | Out-Null
    Copy-Item work/sdk/lib/net462/Microsoft.Web.WebView2.*.dll,work/sdk/runtimes/win-x64/native/WebView2Loader.dll work/webview2
}
Copy-Item work/webview2/*.dll work/windows -Force
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /win32icon:frontend/public/favicon.ico /out:work/windows/Kanjuba.exe /reference:work/windows/Microsoft.Web.WebView2.Core.dll /reference:work/windows/Microsoft.Web.WebView2.WinForms.dll scripts\windows\Desktop.cs
if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
& $compiler /V2 /INPUTCHARSET UTF8 "/DVERSION=$version" scripts\windows\setup.nsi
if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
