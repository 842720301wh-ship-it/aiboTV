# 看剧吧 aiboTV v1.0.3

<img src="frontend/public/icon-512.png" alt="看剧吧图标" width="88" align="right">

看剧吧是一个面向 Windows 和 Android 的视频播放器。支持按片名搜索、选集、切换片源、倍速播放、收藏和断点续播。手机和电脑在同一局域网内配对后，可以接着上次的进度观看。

**v1.0.3** Windows 独立窗口、托盘和 Setup 安装。手机支持扫码配对。导航栏吸顶，滚动到底部自动翻页。

**v1.0.1** 新增设备配对和启动更新提醒。应用在后台检查 GitHub 正式版本，发现新版时显示更新说明。检查失败不会中断播放。安装包选择、备用线路和发版步骤见 [软件发布与更新](docs/software-updates.md)。

**v1.0.0** 提供分类浏览、搜索、多片源播放和本机观看记录。自动连播与断点续播默认开启。

前端使用 Vue 3、Element Plus 和 hls.js，后端使用 Go。Android 通过 WebView 加载本机服务，Windows 使用 WebView2 独立窗口。模块划分、接口和扩展位置见 [项目架构与扩展](docs/architecture.md)。

## 下载与运行

已发布版本见 [GitHub Releases](https://github.com/842720301wh-ship-it/aiboTV/releases)。如果页面暂无安装包，可按下文自行构建。

| 平台 | 文件 | 使用方式 |
| --- | --- | --- |
| Windows x64 | aiboTV-Setup-x64.exe | 运行安装向导，从开始菜单或桌面启动 |
| Android 8 及以上 | 看剧吧-通用版.apk | 兼容 ARMv7 和 ARM64，不确定架构时选此版本 |
| Android 8 及以上 ARM64 | 看剧吧-arm64.apk | 仅包含 64 位 ARM 库 |

Windows 首次使用请运行 aiboTV-Setup-x64.exe。需要 WebView2 运行时。关闭窗口时选择最小化到托盘可继续同步，双击托盘图标恢复。选择退出会同时关闭本机服务。桌面版使用独立存储，不自动导入旧浏览器的观看记录。

## 设备配对

1. 手机和电脑连接同一局域网，在电脑端打开「设置 → 设备配对 → 生成配对码」。
2. 手机端进入「设置 → 设备配对 → 扫一扫」，对准电脑二维码。也可手动填写电脑局域网 IPv4 地址，点击「连接电脑」。
3. 手动连接时核对两端设备识别码，确认一致后输入 6 位配对码。配对码 3 分钟内有效，只能使用一次。
4. 保持电脑端运行，收藏、历史和播放进度约每 5 秒合并一次。删除记录也会同步。

一台电脑同时配对一部手机。离线修改按设备时间合并，请保持两端时钟准确。手机离线解除配对后，还需在电脑端解除。连接失败时检查路由器的设备隔离设置及 Windows 专用网络防火墙对 TCP 17629 的入站限制。无需将端口映射至公网。

## 构建与运行

开发环境使用 Node.js 22、npm 10、Go 1.24 或更高版本。首次在仓库根目录安装依赖。

~~~powershell
npm ci
~~~

打开两个终端，分别运行以下命令。

~~~powershell
npm run dev:api
~~~

~~~powershell
npm run dev
~~~

打开 Vite 输出的地址。

### Windows 打包

使用 PowerShell 7，在项目根目录执行以下命令。成品位于 release 目录。

~~~powershell
npm run build:windows
~~~

### Android 打包

当前打包脚本运行在 Windows x64 上，使用 JDK 17、Android SDK Platform 36、Build Tools 36.0.0 和 NDK 28.2.13676358。设置 JAVA_HOME 与 ANDROID_HOME。使用其他 NDK 安装目录时设置 ANDROID_NDK_HOME。

~~~powershell
npm run build:android
~~~

执行 `npm run build:all` 可同时构建三个安装包。首次打包会生成本机调试签名文件。覆盖安装要求签名一致，详见 [签名与发布](docs/software-updates.md#签名与发布)。

## 检查

| 命令 | 检查内容 |
| --- | --- |
| `npm test` | Go 路由、片源解析、配对与更新回退，以及前端版本比较、安装包选择和时间格式 |
| `npm run test:ui` | 14 种视口下的导航、布局、选集与连播 |
| `npm run test:updates` | 模拟新版、旧版、无发布、预发布和网络错误 |
| `npm run test:pair` | 通过两个独立浏览器会话检查配对、收藏、删除、进度同步及解除配对 |

浏览器测试依赖 Windows 成品和本机 Chrome，使用同一端口，应依次运行。配对测试会连接第三方片源并实际播放视频。

## 实测边界

前端在 Chrome 模拟的手机、平板和桌面视口中测试。模拟测试不覆盖所有安卓机型、厂商桌面或 WebView 版本。两种 APK 已通过签名校验，尚未完成安卓真机验收。更新弹窗、下载取消、重试和安装交接使用模拟发布数据验证。运行 node tests/desktop.mjs 可检查吸顶、分页和模拟相机扫码。

## 数据与第三方内容

观看记录、收藏和同步日志保存在浏览器或 WebView 的本地存储。电脑端配对凭据保存在用户配置目录 Kanjuba/pair.json。请勿在公开反馈中附带配对码、凭据文件或浏览器存储内容。

搜索和播放会访问第三方服务，检查更新会访问 GitHub。仓库不包含视频文件。片单海报来自金鹰目录，横幅来自 images.metahub.space。片源可用性及内容授权由相应提供方决定。请仅访问有权观看的内容，重新分发前请核对素材授权。

本仓库暂未指定项目许可证。依赖许可见 [第三方许可文件](frontend/public/licenses.txt)。问题反馈请使用 [GitHub Issues](https://github.com/842720301wh-ship-it/aiboTV/issues)。


### Windows 安装器构建环境

需要 .NET Framework 4.8、NSIS 3 和 WebView2 SDK。将 NSIS_HOME 指向 makensis.exe 所在目录，或将其加入 PATH。首次构建从 NuGet 获取 WebView2 SDK。运行 npm run build:windows 生成安装器。
## 支持项目

如果这个项目对你有帮助，欢迎 Star，也可以自愿赞赏支持维护。

<p align="center">
  <img src="assets/sponsor-wechat.jpg" alt="微信赞赏码" width="320" />
</p>

问题反馈请通过仓库问题，或加入QQ交流群：345353411。
