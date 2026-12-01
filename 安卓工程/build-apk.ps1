# 顿顿记账 APK 编译脚本（Windows / PowerShell）
# 用：在「安卓工程」目录执行  .\build-apk.ps1
# 产物：上一级目录 顿顿记账-1.0.0.apk

$ErrorActionPreference = 'Stop'

$SDK = 'C:\Android\Sdk'
$BT  = Join-Path $SDK 'build-tools\34.0.0'
$AJ  = Join-Path $SDK 'platforms\android-35\android.jar'
$JDK = 'C:\Program Files\Eclipse Adoptium\jdk-11.0.27.6-hotspot'

$env:JAVA_HOME = $JDK
$env:PATH = "$JDK\bin;$env:PATH"

$proj = $PSScriptRoot
$web  = Join-Path (Split-Path $proj -Parent) 'APK版'
$work = 'C:\ddjz_android'
$out  = Join-Path $work 'build'
$apk  = Join-Path (Split-Path $proj -Parent) '顿顿记账-1.0.0.apk'

foreach ($p in @($BT, $AJ, $JDK, $web)) {
  if (-not (Test-Path $p)) { throw "缺少依赖：$p" }
}

Write-Host '[0/6] 准备纯英文构建目录（aapt2 不认中文路径）'
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work, "$out\classes", "$out\dex", "$work\assets\www\css", "$work\assets\www\js" | Out-Null

Copy-Item "$proj\AndroidManifest.xml", "$proj\res", "$proj\src" -Destination $work -Recurse -Force
Copy-Item "$web\index.html" "$work\assets\www\index.html" -Force
Copy-Item "$web\css\*" "$work\assets\www\css\" -Force
Copy-Item "$web\js\*" "$work\assets\www\js\" -Force

Write-Host '[1/6] aapt2 compile'
& "$BT\aapt2.exe" compile --dir "$work\res" -o "$out\res.zip"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile 失败' }

Write-Host '[2/6] aapt2 link'
& "$BT\aapt2.exe" link -o "$out\base.apk" -I $AJ --manifest "$work\AndroidManifest.xml" -R "$out\res.zip" -A "$work\assets" --auto-add-overlay
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link 失败' }

Write-Host '[3/6] javac'
& "$JDK\bin\javac.exe" -encoding UTF-8 -source 1.8 -target 1.8 -classpath $AJ -d "$out\classes" "$work\src\com\ddjz\app\MainActivity.java"
if ($LASTEXITCODE -ne 0) { throw 'javac 失败' }

Write-Host '[4/6] d8'
$classes = (Get-ChildItem "$out\classes" -Recurse -Filter *.class).FullName
& "$BT\d8.bat" --release --min-api 23 --lib $AJ --output "$out\dex" $classes
if ($LASTEXITCODE -ne 0) { throw 'd8 失败' }

Write-Host '[5/6] 合并 assets/dex + 对齐'
python (Join-Path $proj 'pack.py') $out
if ($LASTEXITCODE -ne 0) { throw '打包失败' }
& "$BT\zipalign.exe" -f -p 4 "$out\app.apk" "$out\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'zipalign 失败' }

Write-Host '[6/6] 签名'
$ks = Join-Path $proj 'ddjz.keystore'
if (-not (Test-Path $ks)) {
  & "$JDK\bin\keytool.exe" -genkeypair -keystore $ks -alias ddjz -keyalg RSA -keysize 2048 `
    -validity 10000 -storetype JKS -storepass ddjz2026 -keypass ddjz2026 `
    -dname "CN=DDJZ, OU=Personal, O=DDJZ, L=Xiamen, ST=Fujian, C=CN"
  if ($LASTEXITCODE -ne 0) { throw '生成签名失败' }
}

& "$BT\apksigner.bat" sign --ks $ks --ks-pass pass:ddjz2026 --key-pass pass:ddjz2026 `
  --out "$out\signed.apk" "$out\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw '签名失败' }

& "$BT\apksigner.bat" verify "$out\signed.apk"
if ($LASTEXITCODE -ne 0) { throw '签名校验失败' }

Copy-Item "$out\signed.apk" $apk -Force
$size = [math]::Round((Get-Item $apk).Length / 1KB, 1)
Write-Host "完成：$apk（$size KB）"
(Get-FileHash $apk -Algorithm SHA256).Hash
