# 项目架构与扩展

[返回首页](../README.md) · [软件发布与更新](software-updates.md)

## 运行方式

Windows 的 scripts/windows/Desktop.cs 启动 Go 子进程，通过 WebView2 显示界面。Android 通过 JNI 调用同一套 Go 服务，在 WebView 内加载界面。前端请求本机 HTTP 接口，播放器按片源返回的地址请求视频。

~~~text
Windows WebView2 / Android WebView
  └─ Vue 3
      ├─ 片库、播放、设置
      ├─ 收藏、历史、同步日志
      └─ /api
          └─ Go 本机服务
              ├─ catalog   片源搜索与详情
              ├─ updates   GitHub 正式发布
              └─ pairing   局域网配对与记录合并
~~~

## 从哪里开始改

| 修改范围 | 入口 |
| --- | --- |
| 页面切换与返回 | [useNavigation.js](../frontend/src/app/useNavigation.js) |
| 请求封装 | [api/index.js](../frontend/src/api/index.js) |
| 频道、首页与搜索 | [catalog](../frontend/src/features/catalog) |
| 播放、换源和进度 | [usePlayer.js](../frontend/src/features/player/usePlayer.js) |
| 设置和启动更新 | [settings](../frontend/src/features/settings) |
| 收藏、历史及同步 | [stores](../frontend/src/stores) |
| 屏幕适配 | [responsive.css](../frontend/src/styles/responsive.css) |
| 本机服务入口 | [main.go](../backend/cmd/kanjuba/main.go) |
| 路由注册 | [router.go](../backend/internal/server/router.go) |
| Android 宿主 | [MainActivity.java](../android/app/src/main/java/cn/kanjuba/app/MainActivity.java) |

## 本机接口

| 请求 | 用途 |
| --- | --- |
| GET /api/catalog | 按 src 选择片源，wd 搜索，t 筛选分类，pg 翻页，ids 获取详情 |
| GET /api/updates | 检查正式版。refresh=1 请求刷新 |
| POST /api/updates/install | 按已检查的 tag 和附件名下载，逐行返回 JSON 进度。只接受同源应用请求 |
| GET /api/version | Windows 重启后核对正在运行的版本 |
| POST /api/pair | 设备配对、同步和解除。仅接受指定本机 Host 和自定义请求头 |
| GET /api/alive | 桌面页面心跳 |

桌面服务监听 127.0.0.1:17630，Android 和开发服务监听 127.0.0.1:17628。Vite 在开发时转发 /api，并改写 Host。启用配对时，电脑另开 TCP 17629 供局域网设备连接，手机核对设备识别码后保存对应凭据。请勿把这个端口暴露到公网。

## 修改片源

在 [Go 片源配置](../backend/internal/catalog/handler.go) 登记接口，在 [前端频道配置](../frontend/src/features/catalog/config.js) 更新片源列表和回退顺序。不同服务使用的影片编号可能不同。修改内置片单时，应同时检查 [featured.json](../frontend/src/features/catalog/featured.json) 中的主片源编号和备用编号。

修改解析器后运行 `go test ./backend/internal/catalog`。播放测试应覆盖多集、断点续播、线路失效和空列表。

## 资源和产物

Vite 输出到 backend/internal/webui/dist。生产构建使用 embedded 标签把静态资源编入 Go 程序，开发时直接读取文件。此目录可以重新生成，不要手工维护。

应用标志来自 [logo.svg](../frontend/public/logo.svg)。仓库已包含浏览器图标、Windows 资源对象和 Android 自适应图标。更换标志时使用 `npm run icons`。生成脚本在 Windows 上调用 Chrome、.NET Framework 的 cvtres.exe 和 llvm-objcopy。可设置 LLVM_OBJCOPY 指定可执行文件，或设置 ANDROID_NDK_HOME 使用 NDK 内的版本。
