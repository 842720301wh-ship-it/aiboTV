# 看剧吧

Windows 首次使用请运行 aiboTV-Setup-x64.exe。需要 WebView2 运行时。关闭窗口时选择最小化到托盘可继续同步，双击托盘图标恢复。选择退出会同时关闭本机服务。桌面版使用独立存储，不自动导入旧浏览器的观看记录。

Android 8 及以上 ARM 手机可安装 release/看剧吧-通用版.apk，64 位 ARM 设备也可安装体积较小的 release/看剧吧-arm64.apk。使用系统 WebView，建议保持更新。两个 APK 都使用本地调试签名。

播放和搜索需要联网。默认自动连播、断点续播。历史与收藏保存在当前浏览器或 WebView 中。清除站点数据会删除本机记录和手机配对凭据。

## 浏览和播放

首页汇总优先级最高的四个启用源。发现页可指定片源，分类来自该源的目录。类型、地区和年份针对已加载结果，展开可查看其余选项。接近页尾时自动请求下一页，移动端顶部下拉可刷新。搜索默认查询所有启用源，最多同时请求五个来源。在「我的 → 片源管理」调整参与查询的来源。

跨源合并保留片源和原始编号。名称规范化后核对年份、类别和可用的外部编号。不同季和不同版本不会主动去掉名称后缀。来源元数据缺失或冲突时可能分列。换源按集名恢复进度，匹配失败请手动选集。

播放器快捷键包括空格切换播放、左右键跳转十秒、M 静音、F 全屏。跳过片头片尾在「我的」中按秒设置，对所有影片生效。追剧日历显示片源最近更新时间，不预测未来排期。

## 缓存与投播

播放器的「缓存本集」将允许跨域访问的普通直连视频或非加密 HLS 点播保存在当前设备。多码率 HLS 使用第一条变体，含有独立音轨、字节范围或初始化分片等复杂列表可能不支持。请仅缓存有权下载的内容。前往「我的 → 本地缓存」播放或移除。浏览器清理数据或回收缓存后需要重新下载。

已配对的手机可在播放页使用「投到电脑」。电脑在线时会收到一次播放邀请，确认后由电脑根据同步记录重新加载同一影片。这项功能不提供屏幕镜像。

## 设备配对

1. 手机与电脑连接同一局域网，电脑端进入「设置 → 设备配对 → 生成配对码」。
2. 手机端进入「设置 → 设备配对 → 扫一扫」，对准电脑二维码。也可手动填写电脑局域网 IPv4 地址，点击「连接电脑」。
3. 手动连接时核对两端设备识别码相同后，输入电脑显示的 6 位配对码。配对码 3 分钟有效，只能使用一次。
4. 电脑端保持运行。两端约每 5 秒合并收藏、观看历史和进度，离线更改以设备时间较新的记录为准。删除记录也会同步。

支持一台电脑配对一部手机。电脑地址改变时可在手机端更新。连接失败时检查局域网隔离和 Windows 防火墙对专用网络 TCP 17629 的入站限制。无需做公网端口映射。手机离线解除配对时，电脑端也要解除一次。电脑端凭据保存在用户配置目录 Kanjuba/pair.json。

## 软件更新

应用启动后在后台检查 [aiboTV 正式发布](https://github.com/842720301wh-ship-it/aiboTV/releases)。检测到更高的正式版本后弹窗，每次启动最多提醒一次。选择「稍后再说」后可在「设置 → 软件更新」手动检查。正在播放时，弹窗会等到退出播放器后再出现。

GitHub API 较慢或限流时自动查询官方 Releases 与 Atom。检查失败时不会主动弹窗。正式发布使用 v1.0.3 形式的标签，将 EXE、aiboTV-版本号-full.zip、latest.json、通用 APK、ARM64 APK 和 `npm run build:all` 生成的 SHA256SUMS 放在同一次发布下。

从 v1.0.2 起，点「立即更新」即可在应用内下载并校验 SHA-256。Windows 优先读取 latest.json，失败时回退到 GitHub 发布信息。下载完整 ZIP 后校验并替换五个程序文件，替换失败时尝试回滚，随后重启。保留 Setup 供首次安装和旧客户端升级。发布前递增 package.json 版本，标签使用 v 加版本号，可在根目录用 release-notes-版本号.md 提供更新说明。Android 会打开系统安装器，首次使用可能需要允许安装来自此应用的软件。请保留原签名并递增版本代码。v1.0.1 及更早版本需要先手动升级一次。

## 项目结构

仓库根目录统一管理 npm 依赖、Go 模块和版本信息。前后端通过 HTTP 通信。开发时分别启动，打包时将前端静态文件嵌入 Go 程序。

| 路径 | 职责 |
| --- | --- |
| frontend/src/app | 页面历史、返回导航 |
| frontend/src/api | 片源、更新、配对和心跳请求 |
| frontend/src/features | 片库、播放、设置页及各自的业务逻辑 |
| frontend/src/stores | 收藏、历史、同步状态 |
| frontend/src/shared、styles | 本机存储、平台识别、时间格式和样式 |
| frontend/public | 图标、二维码和依赖许可 |
| backend/cmd/kanjuba | Windows、Android 的 Go 启动入口 |
| backend/internal/server | 路由注册和桌面服务生命周期 |
| backend/internal/catalog | 目录查询、数据清洗和选集解析 |
| backend/internal/pairing | 局域网连接、配对凭据、同步日志 |
| backend/internal/updates | GitHub 查询、回退和缓存 |
| backend/internal/webui | 开发模式静态文件和生产模式资源嵌入 |
| android/app/src/main | Android 清单、Java 宿主和图标 |
| scripts | 构建、签名、源码归档 |
| tests | 前端单元测试及浏览器回归测试，Go 测试与包同目录 |

## 开发

使用 Node.js 22、Go 1.24 及以上版本。首次运行在根目录执行 npm ci。用两个终端分别启动服务。

~~~sh
npm run dev:api
~~~

~~~sh
npm run dev
~~~

打开 Vite 输出的地址。Vite 将 /api 代理至 127.0.0.1:17628。前端构建结果写入 backend/internal/webui/dist，此目录由 Vite 管理。

## 测试与构建

| 命令 | 用途 |
| --- | --- |
| npm test | Go 和前端单元测试 |
| npm run icons | 从 frontend/public/logo.svg 生成浏览器、Windows 和 Android 图标 |
| npm run build | 运行测试，将 Windows 安装包、ARM64 和通用版 APK 及 SHA256SUMS 输出到 release/ |
| npm run build:frontend | 仅构建前端并生成依赖许可文件 |
| npm run build:windows | 构建 Windows 安装包 |
| npm run build:android | 构建 ARM64 和双架构 APK |
| npm run build:all | 测试并生成全部安装包 |
| npm run test:updates | 用模拟发布数据检查启动弹窗和下载链接 |
| npm run test:ui | 在 14 种屏幕尺寸下验证界面和选集 |
| npm run test:pair | 用两个浏览器上下文验证配对、在线播放和记录同步 |
| npm run pack:source | 生成源码压缩包，排除构建缓存、安装包和密钥 |

图标资源已随源码提供。重新生成图标需要 Windows、Chrome 和 .NET Framework 4 的 cvtres.exe，以及 LLVM 的 llvm-objcopy。可通过 LLVM_OBJCOPY 或 ANDROID_NDK_HOME 指定工具路径。

安装包构建使用 Windows 自带的 PowerShell 5.1。浏览器测试依赖本机 Chrome 和 Windows 成品，请逐条运行，避免端口冲突。配对测试会访问真实片源，使用独立测试配置。

Android 打包使用 SDK 36、Build Tools 36.0.0、NDK 28 和 JDK 17。可设置 ANDROID_HOME、ANDROID_NDK_HOME 和 JAVA_HOME。未配置时沿用本机全能工作台与 HBuilderX 的工具目录。首次构建生成 work/debug.jks，覆盖安装需保留原签名。版本号与安卓版本代码在 package.json 的 version 和 androidVersionCode 中维护。

发布文件位于 release，临时文件位于 work。签名文件请单独备份，勿随源码分发。

## 来源

- 播放器 https://github.com/video-dev/hls.js
- 媒体库交互参考 https://github.com/jellyfin/jellyfin-web
- 片源地址由服务端 backend/internal/catalog/providers.json 管理。本机全能工作台数据库中的普通订阅与原有接口经合并和列表测试后导入。
- 影片和图片由启用的片源实时提供。安装包不附带片单或视频。公开发布前需确认素材及片源授权。
- 第三方许可见 frontend/public/licenses.txt。



### Windows 安装器构建环境

需要 .NET Framework 4.8、NSIS 3 和 WebView2 SDK。将 NSIS_HOME 指向 makensis.exe 所在目录，或将其加入 PATH。首次构建从 NuGet 获取 WebView2 SDK。运行 npm run build:windows 生成安装器。

## 支持项目

如果这个项目对你有帮助，欢迎 Star，也可以自愿赞赏支持维护。

<p align="center">
  <img src="assets/sponsor-wechat.jpg" alt="微信赞赏码" width="320" />
</p>

问题反馈请通过仓库问题，或加入QQ交流群：345353411。

