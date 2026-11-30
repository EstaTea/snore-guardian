# 鼾声守护 · Snore Guardian

睡眠与疑似鼾声的本地声音分析。当前声音分期与分贝是未经临床验证／声压校准的估算，不用于诊断。原始音频不保存、不上传；统计记录保存在设备本地。

## 在 Mac 上更新并运行 iOS

可直接解压导出的源码 ZIP，也可以在 Lovable「项目设置 → Git」连接自己的 GitHub 仓库后，下载最新代码。ZIP 是导出时的快照，之后不会自动更新。源码包不是可直接安装的 `.ipa`，也不包含生成的 Xcode 工程；iOS 工程在 Mac 上创建。

先从已连接的 GitHub 仓库下载或更新最新代码。需要 Xcode、对应 Capacitor 8 的受支持 Node.js（22+）以及 Python 3（iOS 配置脚本使用）。

解压后，在 Mac 的终端进入包含 `package.json` 的 `snore-guardian` 文件夹，再执行下面的命令。使用 ZIP 时，无需先连接 GitHub。

```bash
npm install
# 仅首次：创建 iOS 项目；已有 ios 目录时跳过
npx cap add ios
# 首次或升级原生依赖时运行
npx cap update ios
npm run build
npx cap sync ios
npm run ios:prepare
npx cap open ios
```

每次修改原生功能后，先更新本地项目，再运行 `npm install`、`npm run build`、`npx cap sync ios` 和 `npm run ios:prepare`。准备脚本在生成的工程内添加麦克风权限说明及 App 图标，不添加后台模式。

在 Xcode 的 Signing & Capabilities 中选自己的 Team，连接 iPhone 并运行。授权麦克风后，开始监测应阻止屏幕自动休眠；停止或离开监测页应释放麦克风并恢复系统休眠设置。拒绝权限后应显示错误，且不进入监测。请用真机验证这些行为，模拟器不能验证整夜录音可靠性。

## 图标

`public/app-icon-1024.png` 为不透明 1024×1024 PNG，无预制圆角。`ios:prepare` 将其配置到 Xcode 的 AppIcon 图标集；iOS 自行裁切圆角。网页图标及 Apple Touch 图标来自同一设计。

## 隐私政策

应用首页可打开 `/privacy`。发布后地址为 `https://snore-guardian.lovable.app/privacy`。运营者与联系邮箱已确认并填写；政策仍为模板，生效日期及政策内容需在正式发布前确认后再提交审核。模板按当前开启的 Lovable 网页访问统计和点击统计撰写；更改统计或采集行为时需同步更新。没有 Cookie 选择横幅；Global Privacy Control 会限制互动统计，基本访问统计仍计数且不使用 Cookie。

## 发布 App Store 前

- 当前 Capacitor 的远程 `server` 配置保持注释，发布时使用随包资源；不要将开发预览地址用于发布。
- 更新本地代码，运行上面的构建／同步／准备命令，在 Xcode 配置签名、版本和构建号，检查图标及 `NSMicrophoneUsageDescription`。
- App Store Connect 需要完整政策网址、截图、应用隐私问卷和审核说明。隐私问卷根据实际提交版本填写：仅在设备内处理音频不等同于向开发者收集音频；如果引入其他服务或远程网页，需重新评估。不要宣称临床睡眠分期、医疗诊断或经校准分贝。
- 真机测试授权、拒绝、再次授权、监测停止、切换页卡、来电／音频中断和整夜耗电情况，再 Archive 上传，优先通过 TestFlight 验证。

## 已知限制

原生麦克风插件只用于权限检查与申请；实时样本仍由 WKWebView 的 getUserMedia 和 Web Audio 分析，未实现原生后台音频引擎。屏幕常亮只能防止自动锁屏，不能保证手动锁屏、切换应用或系统中断后继续采集。智能闹钟也是前台功能，不是系统后台闹钟；请设置独立的系统闹钟。声音分期、鼾声识别以及电量 API 的 iOS 支持需要真机验证。助眠扬声器声音可能干扰麦克风分析。

详见 [Lovable 移动开发博客](https://lovable.dev/blog/lovable-native-mobile-apps)。
