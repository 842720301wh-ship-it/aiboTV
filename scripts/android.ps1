$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$sdk = $env:ANDROID_HOME ?? $env:ANDROID_SDK_ROOT
if (!$sdk) { throw 'Set ANDROID_HOME to the Android SDK directory.' }
if (!$env:JAVA_HOME) { throw 'Set JAVA_HOME to the JDK directory.' }
$sdk = (Resolve-Path -LiteralPath $sdk).Path
$ndk = $env:ANDROID_NDK_HOME ?? "$sdk/ndk/28.2.13676358"
$tools = "$sdk/build-tools/36.0.0"
$jar = "$sdk/platforms/android-36/android.jar"
$env:PATH = "$env:JAVA_HOME/bin;$tools;$env:PATH"
$env:CGO_ENABLED = '1'
$env:GOOS = 'android'
$env:CGO_LDFLAGS = '-Wl,-z,max-page-size=16384'
$source = 'android/app/src/main'
$manifest = Get-Content "$source/AndroidManifest.xml" -Raw
$metadata = Get-Content package.json -Raw | ConvertFrom-Json
$manifest = $manifest.Replace('VERSION_NAME', $metadata.version).Replace('VERSION_CODE', [string]$metadata.androidVersionCode)
Set-Content work/AndroidManifest.xml -Value $manifest -Encoding utf8NoBOM

function Build-NativeLibrary($Arch, $ABI, $Compiler) {
    $env:GOARCH = $Arch
    $env:CC = "$ndk/toolchains/llvm/prebuilt/windows-x86_64/bin/$Compiler-clang.cmd"
    go build -tags embedded -buildmode=c-shared -ldflags "-s -w -X kanjuba/backend/internal/updates.Version=$($metadata.version)" -o "work/apk/lib/$ABI/libkanju.so" ./backend/cmd/kanjuba
}

function Publish-AndroidPackage($Name, $Library) {
    Push-Location work/apk
    try {
        aapt.exe add ../app.apk $Library
    } finally {
        Pop-Location
    }
    zipalign.exe -f 4 work/app.apk work/aligned.apk
    apksigner.bat sign --ks work/debug.jks --ks-pass pass:android --out work/signed.apk work/aligned.apk
    apksigner.bat verify --verbose work/signed.apk
    aapt.exe dump badging work/signed.apk | Select-String 'package:|native-code'
    Copy-Item work/signed.apk "release/看剧吧-$Name.apk" -Force
}

Build-NativeLibrary 'arm64' 'arm64-v8a' 'aarch64-linux-android26'
$env:GOARM = '7'
Build-NativeLibrary 'arm' 'armeabi-v7a' 'armv7a-linux-androideabi26'

New-Item -ItemType Directory -Force work/classes | Out-Null
$java = (Get-ChildItem "$source/java" -Filter *.java -Recurse).FullName
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$tools/core-lambda-stubs.jar" -d work/classes $java
$classes = (Get-ChildItem work/classes -Filter *.class -Recurse).FullName
d8.bat --min-api 26 --lib $jar --output work/apk $classes
Copy-Item $jar work/android.jar -Force
aapt.exe package -f -M work/AndroidManifest.xml -S "$source/res" -A frontend/public/about -I work/android.jar -F work/app.apk
Push-Location work/apk
try {
    aapt.exe add ../app.apk classes.dex
} finally {
    Pop-Location
}
if (!(Test-Path work/debug.jks)) {
    keytool.exe -genkeypair -keystore work/debug.jks -alias local -keyalg RSA -keysize 2048 -validity 9000 -dname "CN=Kanjuba Debug" -storepass android -keypass android
}
Publish-AndroidPackage 'arm64' 'lib/arm64-v8a/libkanju.so'
Publish-AndroidPackage '通用版' 'lib/armeabi-v7a/libkanju.so'
