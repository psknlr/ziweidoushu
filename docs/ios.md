# iOS App 构建与安装指南

「紫析」(原名「紫微斗数工作台」)通过 **Capacitor 7** 封装为原生 iOS 工程(`apps/web/ios/`),与 Android 版共用同一套界面与功能:
紫微盘 · 八字盘 · 星座盘、智能体多轮对话(切换页面后台继续生成)、档案与群盘、数据备份。
自 0.8.0 起,App 启动后在 WKWebView 里打开**紫析在线版**(`https://zixi.impf.ai`):账号登录(含真人验证)、
Tao-R1 服务与保存在账号里的对话历史在 App 里可用;连不上时改用安装包里的**本机副本**(排盘、档案、合盘离线运行,
不登录;AI 解读走「直连模式」,自己的 API Key 仅存本机)。原理、数据怎么从旧版带到在线版、以及限制,
见 [Android 构建指南](android.md) 的「在线版与本机副本」一节,两个平台相同;iOS 的不同之处见下文「在线版与本机副本:iOS 的不同」。

| 项目 | 值 |
|---|---|
| 显示名称 | 紫析(`CFBundleDisplayName`) |
| Bundle ID | `com.ziwei.workbench`(改名后保持不变,旧版可覆盖升级) |
| 最低系统 | iOS 14.0(iPhone / iPad,arm64) |
| 依赖管理 | Swift Package Manager(不需要 CocoaPods) |
| 版本号 | `CFBundleShortVersionString` = `apps/web/package.json` 的版本;`CFBundleVersion` = `1000 + CI 运行序号` |

## 获取安装包(IPA)

`.github/workflows/build-ios.yml` 在 GitHub 的 macOS 运行器上构建,推送 `main` 或在 Actions 页手动触发(Run workflow):

- **Artifact**:每次运行都会上传 `zixi-ipa`(Actions → 对应运行 → Artifacts)。
- **Release**:`main` 分支的构建同时发布/更新到 [`ipa-latest`](../../releases/tag/ipa-latest)。

产物有两种:

| 文件 | 何时生成 | 说明 |
|---|---|---|
| `zixi-IMPF-AI-unsigned.ipa` | 始终 | **未签名**。iOS 不允许直接安装未签名包,需按下文「方式一」重签后安装 |
| `zixi-IMPF-AI.ipa` | 仓库配置了 Apple 签名 Secrets 时 | 已签名,可按描述文件类型直接安装或分发(见「方式二」) |

> Apple 的规则:任何装到真机上的 App 都必须用 Apple 颁发的证书签名。仓库无法内置一把「通用密钥」
> (这与 Android 可以自带分发密钥不同),所以默认产物是未签名包,签名这一步由使用者用自己的 Apple ID 完成。

## 安装方式

### 方式一:未签名 IPA + 自己的 Apple ID 重签(无需付费开发者账号)

1. 从 Release 或 Artifact 下载 `zixi-IMPF-AI-unsigned.ipa`。
2. 电脑上安装 [Sideloadly](https://sideloadly.io/)(Windows / macOS)或 [AltStore](https://altstore.io/),用数据线连接 iPhone / iPad。
3. 把 IPA 拖进工具,登录自己的 Apple ID,开始安装;工具会用该 Apple ID 签发的证书重签并装到设备上。
4. 首次打开前,在 iPhone「设置 → 通用 → VPN 与设备管理」里信任该开发者;iOS 16 及以上还需在
   「设置 → 隐私与安全性 → 开发者模式」打开开发者模式并重启。

注意:

- **免费 Apple ID 的签名 7 天后过期**,届时 App 无法打开;用同一 Apple ID 重签一次即可,数据保留。
  付费开发者账号(Apple Developer Program)签名有效期为一年。
- 免费 Apple ID 同时最多签 3 个 App、每 7 天最多新建 10 个 App ID。
- 重签工具通常会把 Bundle ID 改成带团队后缀的形式。之后每次都用**同一个 Apple ID** 重签,才会被系统视为同一个 App、
  覆盖安装并保留数据;换 Apple ID 等于装了一个新 App。

### 方式二:CI 直接产出已签名 IPA(需要 Apple Developer Program)

在仓库 Settings → Secrets and variables → Actions 添加:

| Secret | 内容 |
|---|---|
| `IOS_CERTIFICATE_P12_BASE64` | 签名证书(Apple Development 或 Apple Distribution)导出的 `.p12` 文件的 base64 |
| `IOS_CERTIFICATE_PASSWORD` | 导出 `.p12` 时设置的口令 |
| `IOS_PROVISIONING_PROFILE_BASE64` | 描述文件 `.mobileprovision` 的 base64(Ad Hoc / Development / App Store 均可) |

```bash
base64 -i 证书.p12 | pbcopy                    # macOS:复制 base64 到剪贴板
base64 -i 描述文件.mobileprovision | pbcopy
```

配置后重新运行工作流(Actions → Build iOS IPA → Run workflow),会额外生成 `zixi-IMPF-AI.ipa`:

- Bundle ID 与权限(entitlements)以描述文件为准;通配描述文件(`TEAMID.*`)则保留 `com.ziwei.workbench`。
- **Ad Hoc / Development** 描述文件:只能装到描述文件里登记过 UDID 的设备,用 Apple Configurator、Xcode
  (Window → Devices and Simulators)或 Finder 拖入安装。
- **App Store** 描述文件:用 Transporter 上传到 App Store Connect,走 TestFlight 或上架。

签名由 `apps/web/ios/sign-ipa.sh` 完成(临时钥匙串 → 导入证书 → 从描述文件取权限 → 先签框架再签 App →
`codesign --verify` → 打包),有 Mac 时也可以不经 CI、直接在本机给未签名包签名:

```bash
P12_PASSWORD='证书口令' apps/web/ios/sign-ipa.sh \
  --in zixi-IMPF-AI-unsigned.ipa --p12 证书.p12 --profile 描述文件.mobileprovision --out zixi-IMPF-AI.ipa
```

脚本会打印签名身份、描述文件名称与到期日、最终的 Bundle ID,并在「证书不在描述文件里」时给出警告
(这种包签得上、装不上)。

排查时加 `SIGN_TRACE=1` 可逐步打印进行到哪一步。

> 仓库里没有 Apple 证书时,CI 会用一张临时自签名证书把这个脚本完整走一遍(工作流里的
> "Signing pipeline self-test" 步骤:导入证书 → 核对证书与描述文件是否配套 → 写入权限 → 签名 →
> `codesign --verify` → 打包),用来确认流水线本身可用;自检产物不可安装、也不会上传。
> **真实 Apple 证书下的签名与真机安装尚未验证**,首次配置 Secrets 后请留意工作流日志。

### 方式三:Xcode 本机构建(需要 Mac)

```bash
npm install                        # 仓库根目录
cd apps/web
npm run build                      # 构建 Web 产物 → dist/
npx cap sync ios                   # 拷贝产物到原生工程,解析 Swift 包
npx cap open ios                   # 打开 Xcode 工程
```

在 Xcode 中选中 `App` target → Signing & Capabilities → 勾选 Automatically manage signing 并选择自己的 Team
(免费 Apple ID 亦可),连上设备点 ▶ 即可装机调试;Product → Archive 可导出正式包。

命令行构建未签名包(与 CI 相同):

```bash
cd apps/web/ios/App
xcodebuild archive -project App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/App.xcarchive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
mkdir -p build/Payload && cp -R build/App.xcarchive/Products/Applications/App.app build/Payload/
(cd build && zip -qry zixi-unsigned.ipa Payload)
```

### 方式四:不装包,添加到主屏幕(PWA)

用 iPhone 的 **Safari** 打开[在线版](https://psknlr.github.io/ziweidoushu/),点「分享 → 添加到主屏幕」
(页头的「安装」按钮与「设置 → 应用与离线」里有图示步骤)。
得到的图标以全屏方式运行、离线可排盘与查看历史对话,不需要任何签名,也不会过期,新版本发布后在应用内提示更新。

注意两点:主屏幕应用的数据与 Safari 里的网页**彼此独立**,先在 Safari 里用过的话,请导出备份后到主屏幕应用里导入;
系统可能在长期不使用后清理站点数据,请定期用「设置 → 数据备份」导出。完整说明见 [PWA:安装、离线与更新](pwa.md)。

## 升级与数据

档案、对话、模型配置都保存在 App 的 WKWebView 本地存储里,随 App 容器保留:

- 同一 Bundle ID、同一签名团队的新包**覆盖安装**即可升级,数据保留。
- 删除 App、或改用另一个 Apple ID / 团队签名安装,数据不会带过去 —— 先在「设置 → 数据备份」导出 JSON,装好后再导入。
- 「我 → 设置 → 这个 App」显示安装包版本(`包版本.构建序号 · iOS`);「关于」里是在线版界面的版本,并提供 iOS 安装包的更新入口。
- 升级到 0.8.0 后首次打开(需要联网),旧版存在本机的档案、对话、营养数据与设置自动带到在线版;模型 API Key 不带,留在本机副本里。

## 在线版与本机副本:iOS 的不同

- 安装包的地址是 `capacitor://localhost`;在线版据 User-Agent 里的 `ZiXiApp/<版本> ios`(`ios.appendUserAgent`)知道自己在 App 里。
- **WKWebView 里没有 Service Worker**(需要 App-Bound Domains,本工程未启用),所以断网时在线版打不开,
  App 会显示本机副本:那里只有存在这台设备上、由安装包地址保存的内容,**没有**在线版里的对话与账号。
  联网后点「连接在线版」回去;在本机副本里新写的内容随之带过去。
- **站点自己的错误页。** iOS 不把带错误状态码的页面当作加载失败(Capacitor 在 iOS 上没有这个回调),站点或 Cloudflare
  的错误页会原样显示,而且从那里回不到本机副本。所以在 iOS 上,App 自动启动时先用站点的一张小图(`favicon.png`)
  问一下在线版是否应答(至多等 8 秒):不应答就直接显示本机副本,并提示「在线版暂时打不开」。点「连接在线版」时
  不做这一步,直接打开在线版——这一步误判时(例如网络只放行页面、不放行图片)用它绕过。
- **被打断的加载。** iOS 把「还没加载完就被下一次跳转打断」的页面也报告为加载失败,Capacitor 随即显示
  `app-offline.html`。为此两边互相跳转之前都先等当前页面加载完(`load`;安装包一侧至多等 3 秒,在线版一侧至多 20 秒)。
- 通行密钥(Passkey)在 App 内不可用(需要 Associated Domains 与正式签名);用密码或邮箱验证码登录,
  受通行密钥保护的账号在第二步输入恢复码。
- 以上外壳行为按 Capacitor 7.6.8 的源码核对,**没有在真机或模拟器上验证**(构建环境没有 iOS 设备)。重点确认两件事:
  在线版处理完交接后要跳回 `capacitor://localhost/…` 告知安装包「已收齐」——如果 WKWebView 不允许从 https 页面
  跳到这个地址,在线版会在 2.5 秒后照常显示;安装包收不到回应,就不把数据当作已带过去——连续两次之后改为每天至多再试一次
(这种情况下每次只带得过去第一段,约 400 KB,其余留在本机副本);
  「这个 App → 打开本机副本」是否能跳转;以及是否会出现「明明有网络却进了本机副本」(上面两条针对的情况,
  出现时点「连接在线版」即可,并请反馈)。

## 后台生成与 iOS 的限制

智能体的生成任务不属于某个页面:在 App 内切换「档案 / 星盘 / 智能体 / 设置」、换盘、打开别的对话,生成都继续,
完成时底部有提示,导航上有标记。

把 **App 整个切到后台**(回主屏幕、切到别的 App、锁屏)则受 iOS 约束:系统通常在几秒到几十秒内挂起 WebView,
长时间后可能掐断网络连接。紫析的处理方式:

1. 进入后台的瞬间,把已生成的内容立即落盘;生成过程中也每隔约 1.5 秒落盘一次,因此即便 App 被系统终止,已输出的部分也不会丢。
2. 回到前台时,若连接还在,输出自动接着显示;若连接已被掐断,自动从断点请求模型续写(同一条回答最多自动续写 2 次)。
3. 仍未完成的回答会标为「未完成」,保留已有内容,可点「继续生成」;App 被终止后重新打开,在「历史」里也能续写。
4. 生成期间会尝试请求屏幕常亮,减少自动锁屏导致的中断(取决于系统版本与省电模式,不保证生效)。

想让一段长解读不被打断,最稳妥的做法仍是:生成期间让 App 留在前台(可以随意切换 App 内的页面)。

## App 内的 AI 通道

| 通道 | 配置 | 说明 |
|---|---|---|
| 在线版(常态) | 登录 TaoChronos 账号 | 由 Tao-R1 回答,没有 Key 要填;自 0.9.2 起日常问题由手机直连作答(见下) |
| 直连模式(本机副本) | 本机副本「设置 → AI 通道」填 Base URL / 模型名 / API Key | Key 仅存本机,不会带到在线版。请求从 WKWebView 发出(来源 `capacitor://localhost`),**模型接口需允许跨域(CORS)**;默认的 MiniMax 国内版接口已允许 |
| 远程网关 | 构建时注入 `VITE_GATEWAY_URL=https://你的网关` | Key 在服务端;接口不允许跨域的模型走这条路 |

**日常问题由手机直连作答(0.9.2)**:与 Android 相同(见 `docs/android.md`「App 内的 AI 通道」)。在线版据 User-Agent 里的
`ZiXiApp/<版本> ios` 知道自己在 App 里,登录后向网站取模型服务的地址与 Key(`GET /api/direct`,只放在页面内存里),
生活与规划、塔罗牌阵、一般的饮食问题由 WKWebView 直接提问(来源 `https://zixi.impf.ai`,MiniMax 接口允许跨域),
不计入每天的提问次数;命盘、个人营养方案、医疗与情绪危机仍由 Tao-R1 回答。

**拍照记录饮食(0.9.3)**:「滋养 → 记录」的「拍照识别」由 WKWebView 弹出系统的「拍照 / 照片图库」菜单。
`Info.plist` 自 0.9.3 起有 `NSCameraUsageDescription`(首次拍照时系统询问相机权限时显示);**缺了这一项,iOS 会在选「拍照」时直接关闭 App**。
所以在线版据 User-Agent 判断:iOS App 低于 0.9.3 时不显示拍照入口,只提示更新(`apps/web/src/lib/meal-photo.ts` 的 `photoBlocked`)。
选照片用的是系统照片选择器,不需要相册权限。

## 工程说明

- `apps/web/ios/App/App.xcodeproj`:Xcode 工程,共享 Scheme `App`;`CapApp-SPM/Package.swift` 声明 Capacitor 的 Swift 包依赖。
- `App/App/Info.plist`:深色界面(`UIUserInterfaceStyle = Dark`,状态栏文字为浅色)、中文本地化、
  `ITSAppUsesNonExemptEncryption = false`(只用系统 HTTPS,免出口合规问卷)、`NSCameraUsageDescription`(拍照记录饮食,0.9.3 起)。
- `capacitor.config.ts`:`ios.contentInset = 'never'`,页面用 `env(safe-area-inset-*)` 自行避让刘海、灵动岛与底部横条;
  `server.allowNavigation`、`server.errorPath` 与 `ios.appendUserAgent` 让 App 打开在线版并在打不开时回到本机副本(CI 在 `cap sync` 后核对)。
- `App/App/public/` 与 `capacitor.config.json` 由 `npx cap sync ios` 生成,不入库。
- 图标 `Assets.xcassets/AppIcon.appiconset`(1024×1024 单图,0.8.1 起为紫色玉环与粉色四芒星的新标志)与启动图 `Splash.imageset`(0.8.3 起与网页启动画面同一个样子:标志、「紫析」、金线、口号「知己，悦活」与英文、出品方;按手机竖屏 844 点高绘制在 2732 像素上,竖屏显示整幅高度、中间一条宽度)可直接替换同名文件。

## 常见问题

- **「无法安装」「完整性无法验证」**:装的是未签名包,或签名已过期 / 设备不在描述文件内。按方式一重签,或检查描述文件的设备列表。
- **打开闪退或提示「不受信任的开发者」**:到「设置 → 通用 → VPN 与设备管理」信任开发者;iOS 16+ 需开启开发者模式。
- **7 天后打不开**:免费 Apple ID 签名到期,用同一 Apple ID 重签即可。
- **改了 Web 代码 App 没变化**:App 的常态是在线版,界面以 `zixi.impf.ai` 上部署的为准;本机副本的改动才需要重新 `npm run build && npx cap sync ios` 后再构建。
- **每次打开都停在「正在连接紫析在线服务」**:网络打不开 `zixi.impf.ai`;等 4 秒点「改用本机副本」。
- **直连调用失败**(本机副本):确认 API Key 与 Base URL;若模型接口不允许跨域,改用网关通道。
- **输入框聚焦时页面被放大**:本版已将触屏输入字号统一为 16px,不再触发 iOS 的自动放大;若仍出现,请在「设置 → 关于」清除页面缓存并重新载入。
