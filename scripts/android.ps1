param([switch]$Preview, [string]$OutputDirectory = 'release')
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$sdk = $env:ANDROID_HOME
if (!$sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (!$sdk) { $sdk = '../../全能工作台/.workbench-local/android-sdk' }
$sdk = (Resolve-Path -LiteralPath $sdk).Path
if (!$env:JAVA_HOME) { $env:JAVA_HOME = 'D:/HBuilderX/plugins/amazon-corretto' }
$ndk = $env:ANDROID_NDK_HOME
if (!$ndk) { $ndk = "$sdk/ndk/28.2.13676358" }
$tools = "$sdk/build-tools/36.0.0"
$jar = "$sdk/platforms/android-36/android.jar"
$env:PATH = "$env:JAVA_HOME/bin;$tools;$env:PATH"
$env:CGO_ENABLED = '1'
$env:GOOS = 'android'
$env:CGO_LDFLAGS = '-Wl,-z,max-page-size=16384'
$source = 'android/app/src/main'
$manifest = Get-Content "$source/AndroidManifest.xml" -Raw -Encoding UTF8
$metadata = Get-Content package.json -Raw | ConvertFrom-Json
$manifest = $manifest.Replace('VERSION_NAME', $metadata.version).Replace('VERSION_CODE', [string]$metadata.androidVersionCode)
if($Preview){
 $manifest=$manifest.Replace('package="cn.kanjuba.app"','package="cn.kanjuba.preview"').Replace('android:name=".','android:name="cn.kanjuba.app.').Replace('cn.kanjuba.app.update','cn.kanjuba.preview.update').Replace('<application android:label="看剧吧"','<application android:debuggable="true" android:label="看剧吧测试"')
}
[IO.File]::WriteAllText("$PWD/work/AndroidManifest.xml", $manifest)

# anet v0.0.5 aliases two private Go caches. Keep its Android interface
# discovery but make those caches local without modifying the module cache.
$anetDir = go list -m -f '{{.Dir}}' github.com/wlynxg/anet
if ($LASTEXITCODE -ne 0) { throw "Cannot locate anet" }
if (!$anetDir) {
    go mod download github.com/wlynxg/anet
    $anetDir = go list -m -f '{{.Dir}}' github.com/wlynxg/anet
}
$original = Join-Path $anetDir 'interface_android.go'
$localAnet = Join-Path $PWD 'work/android-anet'
New-Item -ItemType Directory -Force $localAnet | Out-Null
Copy-Item "$anetDir/*.go","$anetDir/go.mod","$anetDir/LICENSE" -Destination $localAnet -Force
$patched = Join-Path $localAnet 'interface_android.go'
(Get-Item $patched).IsReadOnly = $false
$modfile = Join-Path $PWD 'work/android.mod'
$code = [IO.File]::ReadAllText($original) -replace '(?m)^//go:linkname zoneCacheX? [^\r\n]+',''
[IO.File]::WriteAllText($patched, $code)
Copy-Item go.mod $modfile -Force
Copy-Item go.sum work/android.sum -Force
go mod edit "-modfile=$modfile" "-replace=github.com/wlynxg/anet=$localAnet"
if ($LASTEXITCODE -ne 0) { throw "Cannot prepare Android module" }

function Build-NativeLibrary($Arch, $ABI, $Compiler) {
    $env:GOARCH = $Arch
    $env:CC = "$ndk/toolchains/llvm/prebuilt/windows-x86_64/bin/$Compiler-clang.cmd"
    # Keep cgo for JNI, but use the Go uTP implementation to avoid linking C++ on Android.
    go build "-modfile=$modfile" -tags "embedded,disable_libutp" -buildmode=c-shared -ldflags "-s -w -X kanjuba/backend/internal/updates.Version=$($metadata.version)" -o "work/apk/lib/$ABI/libkanju.so" ./backend/cmd/kanjuba
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
}

function Publish-AndroidPackage($Name, $Library) {
    Push-Location work/apk
    try {
        aapt.exe add ../app.apk $Library
        if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    } finally {
        Pop-Location
    }
    zipalign.exe -f 4 work/app.apk work/aligned.apk
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    apksigner.bat sign --ks work/debug.jks --ks-pass pass:android --out work/signed.apk work/aligned.apk
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    apksigner.bat verify --verbose work/signed.apk
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    aapt.exe dump badging work/signed.apk | Select-String 'package:|native-code'
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
    if($Preview){Copy-Item work/signed.apk work/preview/test.apk -Force;return}
    Copy-Item work/signed.apk (Join-Path $OutputDirectory "看剧吧-$Name.apk") -Force
}

Build-NativeLibrary 'arm64' 'arm64-v8a' 'aarch64-linux-android26'
$env:GOARM = '7'
Build-NativeLibrary 'arm' 'armeabi-v7a' 'armv7a-linux-androideabi26'

New-Item -ItemType Directory -Force work/classes | Out-Null
$java = (Get-ChildItem "$source/java" -Filter *.java -Recurse).FullName
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$tools/core-lambda-stubs.jar" -d work/classes $java
if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
$classes = (Get-ChildItem work/classes -Filter *.class -Recurse).FullName
d8.bat --min-api 26 --lib $jar --output work/apk $classes
if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
Copy-Item $jar work/android.jar -Force
& "$tools/aapt2.exe" compile --dir "$source/res" -o work/resources.zip
if ($LASTEXITCODE -ne 0) { throw "AAPT2 resource compilation failed in $source/res (exit code $LASTEXITCODE)" }
& "$tools/aapt2.exe" link -o work/app.apk --manifest work/AndroidManifest.xml -A frontend/public/about -I work/android.jar work/resources.zip
if ($LASTEXITCODE -ne 0) { throw "AAPT2 link failed for work/AndroidManifest.xml and work/resources.zip (exit code $LASTEXITCODE)" }
Push-Location work/apk
try {
    aapt.exe add ../app.apk classes.dex
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
} finally {
    Pop-Location
}
if (!(Test-Path work/debug.jks)) {
    keytool.exe -genkeypair -keystore work/debug.jks -alias local -keyalg RSA -keysize 2048 -validity 9000 -dname "CN=Kanjuba Debug" -storepass android -keypass android
    if ($LASTEXITCODE -ne 0) { throw "Build failed (exit code $LASTEXITCODE)" }
}
Publish-AndroidPackage 'arm64' 'lib/arm64-v8a/libkanju.so'
if($Preview){return}
Publish-AndroidPackage '通用版' 'lib/armeabi-v7a/libkanju.so'


