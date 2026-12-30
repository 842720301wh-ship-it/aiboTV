param([switch]$DesktopOnly)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$env:APPDATA="$PWD/work/preview/data"
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=19321"
$desktop=Start-Process -FilePath "$PWD/work/preview/Preview.exe" -PassThru
$desktop.Id | Set-Content work/preview/pid.txt
if($DesktopOnly){return}
$adb='D:/MuMuPlayer/nx_main/adb.exe'
$device='127.0.0.1:16384'
& $adb -s $device install -r work/preview/test.apk
& $adb -s $device shell am start -W -n cn.kanjuba.preview/cn.kanjuba.app.MainActivity
Start-Sleep 3
$appPid=(& $adb -s $device shell pidof cn.kanjuba.preview).Trim()
& $adb -s $device forward tcp:19322 "localabstract:webview_devtools_remote_$appPid"
foreach($port in 19321,19322){
 (Invoke-RestMethod -NoProxy "http://127.0.0.1:$port/json/list").url
}



