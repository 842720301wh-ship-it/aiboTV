# 软件发布与更新

[返回首页](../README.md) · [项目架构与扩展](architecture.md)

## 检查流程

应用启动时在后台请求正式版本。手动检查入口为「设置 → 软件更新」。同一次查询由启动提醒与设置页共享。

1. 优先请求 GitHub Releases API。请求失败或等待超过 650 毫秒时，尝试官方发布页和 Atom 订阅。
2. API 返回限流响应时暂停这条线路。查询总时限为 8 秒。普通查询缓存 5 分钟，强制刷新仍保留 3 秒的防重复窗口。
3. 仅在确认远端正式版本更高时显示启动提醒。断网、无发布、缓存过期或版本无法比较时保持静默。
4. 用户确认后，浏览器打开对应安装包地址。没有匹配安装包时打开官方发布页。应用不会静默安装。

## 签名与发布

1. 更新 [package.json](../package.json) 的 version 与 androidVersionCode，递增 Android 版本代码，并更新锁文件和 README 中的版本记录。
2. 执行 `npm ci` 和 `npm run build:all`，检查测试结果与 APK 签名。发布前应在真实设备验证首次安装和覆盖升级。
3. 使用与版本一致的标签，例如 v1.0.1。在 [GitHub Releases](https://github.com/842720301wh-ship-it/aiboTV/releases) 填写更新说明，上传以下文件。

| 附件 | 平台 |
| --- | --- |
| 看剧吧.exe | Windows x64 |
| 看剧吧-通用版.apk | Android ARMv7、ARM64 |
| 看剧吧-arm64.apk | Android ARM64 |

4. 正式发布后，用较低版本检查启动提醒和各平台的下载入口。需要附带源码包时执行 `npm run pack:source`。

仓库中的打包脚本用于本地调试。它会自动生成 work/debug.jks，公开版本应由维护者使用妥善保管的发行密钥签名。Android 覆盖安装要求新旧签名一致。不要把密钥、密码或个人配对文件提交到仓库。

## 验证范围

`npm run test:updates` 通过模拟数据验证弹窗、下载入口和静默分支。该测试不上传文件，也不替代正式发布后的下载验收。
