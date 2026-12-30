(Get-Content scripts/windows/Desktop.cs -Raw).Replace('Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)','Application.StartupPath').Replace('AreDevToolsEnabled=false','AreDevToolsEnabled=true') | Set-Content work\preview\Desktop.cs
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /win32icon:frontend/public/favicon.ico /out:work/preview/Preview.exe /reference:work/windows/Microsoft.Web.WebView2.Core.dll /reference:work/windows/Microsoft.Web.WebView2.WinForms.dll work\preview\Desktop.cs

