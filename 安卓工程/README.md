# 重新编译 APK（Windows 命令行，无需 HBuilderX）

前置：本机已装 JDK 11、Android SDK（platform 35 + build-tools 34）。当前机器路径：

- SDK：`C:\Android\Sdk`
- JDK：`C:\Program Files\Eclipse Adoptium\jdk-11.0.27.6-hotspot`

用法（在 `安卓工程` 目录打开 PowerShell）：

```powershell
.\build-apk.ps1
```

产物：上一级目录 `顿顿记账-1.0.0.apk`（覆盖旧文件）。

> 注意：aapt2 不认中文路径，所以脚本会先把工程复制到 `C:\ddjz_android` 再编译。
> 签名密钥：`ddjz.keystore`（口令 `ddjz2026`，别名 `ddjz`）。**重装升级必须用同一个密钥**，别删。
