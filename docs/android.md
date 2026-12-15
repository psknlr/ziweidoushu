# Android App 构建指南

「紫析」(原名「紫微斗数工作台」)已通过 **Capacitor** 封装为原生 Android 工程(`apps/web/android/`)。

自 0.8.0 起,App 启动后打开的是**紫析在线版**(`https://zixi.impf.ai`,在 App 自己的 WebView 里):
账号登录(含真人验证)、Tao-R1 服务、保存在账号里的对话历史,在 App 里和浏览器里一样可用。
安装包里仍带着整套应用作为**本机副本**:连不上在线版时自动改用它,排盘引擎、全国城市真太阳时、六级运限下钻、
本地档案与合盘照常**离线运行**,不登录;在本机副本里,AI 解读用「直连模式」置入自己的 API Key
(存于设备本地;模型接口需允许跨域,默认的 MiniMax 接口已允许)。

## 在线版与本机副本(自 0.8.0)

**为什么这样做。** 登录用的是 `zixi.impf.ai` 这个地址下的会话 Cookie;账号服务、Tao-R1 中继和 Cloudflare
边缘规则都只认来自这个地址的页面;真人验证(Turnstile)的组件也只在登记过的主机名上工作。安装包里的页面
地址是 `https://localhost`(iOS 为 `capacitor://localhost`),这些都用不了。所以 App 不再把账号功能「搬进」
安装包,而是直接在 WebView 里打开在线版——服务端、TaoChronos 与 Cloudflare 的配置都不用改,真人验证照旧。

**启动过程**(`apps/web/src/main.tsx` → `src/lib/app-enter.ts`,规则在 `src/lib/app-shell.ts`):

1. WebView 载入安装包里的 `index.html`。页面的头几行先于应用本体运行:发现自己在安装包里,就转去在线版。
2. 在线版的头几行发现自己在 App 里(WebView 的 User-Agent 带着 `ZiXiApp/<版本> android`),接下安装包交来的
   内容(见下),然后显示应用。
3. 在线版打不开时,Capacitor 显示安装包里的 `app-offline.html`(`server.errorPath`),它转到本机副本:
   页头下方有一行说明,并有「连接在线版」按钮。连接页停留超过 4 秒时也会出现「改用本机副本」按钮。
   「打不开」在 Android 上有两种情况(`BridgeWebViewClient`):连不上(没有网络、域名解析不了);或者页面本身收到
   400 及以上的状态码(站点故障、Cloudflare 拦截或限流)。所以那行说明写的是「在线版暂时打不开」,不等于手机没有网络。
4. 两边互相跳转之前,都先等当前页面加载完(`load`;原因见 [iOS 指南](ios.md) 的「在线版与本机副本:iOS 的不同」)。
5. 应用本体是一个单独的脚本文件。它没有加载成功时(多半是网络中断),页面给出「重试」,在线版里还有「改用本机副本」,
   不会停在空白页。

`capacitor.config.ts` 里与此有关的三项,CI 在 `cap sync` 之后逐项核对:

| 配置 | 作用 |
|---|---|
| `server.allowNavigation: ['zixi.impf.ai']` | 在线版在 App 的 WebView 里打开(别的网址仍交给系统浏览器) |
| `server.errorPath: 'app-offline.html'` | 在线版打不开时显示安装包里的这一页,它转到本机副本 |
| `android.appendUserAgent: 'ZiXiApp/<版本> android'` | 在线版据此知道自己在 App 里,并在「我 → 设置 → 这个 App」显示安装包版本 |

**旧版数据怎么过去。** 旧版把档案、对话、营养档案与记录、设置都存在 `https://localhost` 名下,在线版的地址读不到。
安装包每次转去在线版时,把这些内容放在网址 `#` 之后的部分交过去(这一部分不会发给任何服务器),内容多时分几次、
来回几趟(本地实测 2.6 MB 的对话约 2 秒)。规则:

- 只带 `ziwei.` 开头的应用数据;**模型 API Key 与通道选择不带**(`ziwei.direct-providers.v1`、`ziwei.channel.v1`),
  它们留在本机副本里继续可用。
- 在线版对带来的每一项内容(有 id 的记录逐条,其余逐个条目)记下「带过来时的样子」(`zixi.app.imported.v1`),
  下一次据此处理:
  - 在线版没有、以前也没带来过:添加。
  - 以前带来过、在线版里已经删掉:不再带回来。
  - 在线版里的那一份还是带来时的样子,而本机副本里改过了:换成本机副本里的新版本。在本机副本里续写的对话、
    改过的设置、新记的饮食就是这样带过去的。
  - 两边都改过,或在线版里本来就有自己的一份:保留在线版的。本机副本里的那一份还在本机副本里,没有丢,但两份不会合并。
- 在线版只在 App 里接收,而且只认两种情况:一次启动的第一个页面(由安装包的头几行打开),或带着安装包自己生成、
  并在那样的第一个页面上出示过的密钥。别人发来的链接、模型回答里的链接都不起作用:在 App 里,页面上凡是带着交接内容、
  或指向安装包地址的链接一律不打开;本机副本里指向在线版的链接,走的是和「连接在线版」同一条路。普通浏览器完全不接收。
- 安装包里的原始数据不删除、不改动。在线版确认收齐之后,同样的内容不会再带第二次;本机副本里有了新内容,
  下次连接在线版时再带过去(本机副本里只要有一项变了,就会把全部内容重新交一遍,在线版按上面的规则只取需要的;
  内容很多时这一趟会慢一些)。收不到在线版的确认(例如站点还是旧版本)时,不算带过去:连续两次启动之后改为每天至多再试一次。
- 单条超过约 1.3 MB 的内容(极长的一段对话)带不过去,留在本机副本里。

带过去之后,在线版里登录账号,第一次提问时会询问是否把对话历史保存到账号(设备上已有的对话一并计入),
此后在各设备间同步,见 [0.6 版本说明](zixi-product.md) 的「Conversation history in the account」。

**在线版在 App 里的不同之处:**

- 没有「安装」入口与「应用与离线」面板;Service Worker 照常注册,所以断网后在线版仍能打开上次的界面与本机数据
  (Android 的 WebView 支持;iOS 见 [docs/ios.md](ios.md))。
- **通行密钥(Passkey)不可用**:WebView 用不了网站的通行密钥(需要应用商店层面把 App 与域名绑定)。App 内只提供
  密码与邮箱验证码登录;受通行密钥保护的账号在第二步请输入恢复码。
- 界面随在线版更新,不必为界面改动重装 App;安装包只在本机副本或原生外壳有变化时才需要更新。
- 「我 → 设置 → 这个 App」可随时「打开本机副本」;本机副本里的同一位置可「连接在线版」。

**尚未在真机上验证。** 以上流程在 Chromium 里用两个地址(安装包地址 + 本地运行的真实 Worker)做了端到端检查,
并有单元测试覆盖交接规则;Android WebView 与 iOS WKWebView 的外壳行为(`errorPath`、`allowNavigation`、
User-Agent)是按 Capacitor 7.6.8 的源码核对的,没有在真机或模拟器上跑过。首次安装后请先确认:能进入在线版、
能完成真人验证并登录、飞行模式下重新打开会进入本机副本或离线的在线版。

## 构建 APK

前置:Android Studio(或命令行 Android SDK + JDK 17)。

```bash
npm install                        # 仓库根目录
cd apps/web
npm run build                      # 构建 Web 产物 → dist/
npx cap sync android               # 拷贝产物与插件到原生工程

# 方式一:Android Studio
npx cap open android               # 打开工程,Run ▶ 即装机调试,Build → APK/AAB 发布

# 方式二:命令行
cd android
./gradlew assembleRelease          # 产物: app/build/outputs/apk/release/app-release.apk(内置分发密钥签名)
./gradlew assembleDebug            # 调试包同样用分发密钥签名,可与 CI 产物互相覆盖安装
./gradlew bundleRelease            # AAB(上架用,需用 Secrets/环境变量提供私有密钥)
```

## 签名与覆盖安装升级(不丢数据)

Android 只允许**同一签名密钥**且 **versionCode 递增**的 APK 覆盖安装;满足这两点,
档案/对话/设置(均在 WebView localStorage)在升级后原样保留。本仓库的做法:

| 项目 | 机制 |
|---|---|
| 签名 | `app/build.gradle` 的 `signingConfigs.dist`:优先读环境变量 `ZIWEI_KEYSTORE_FILE / ZIWEI_KEYSTORE_PASSWORD / ZIWEI_KEY_ALIAS / ZIWEI_KEY_PASSWORD`;未提供时回退到仓库内置分发密钥 `android/keystore/ziwei-dist.jks`(别名 `ziwei`,口令 `ziwei-dist-2026`) |
| 版本号 | `ZIWEI_VERSION_CODE`(CI 取 `1000 + GITHUB_RUN_NUMBER`)与 `ZIWEI_VERSION_NAME`(`包版本.构建号`,同时注入 `VITE_APP_VERSION` 显示在「设置 → 关于」) |
| CI | `.github/workflows/build-android.yml` 构建 `assembleRelease`,用 `apksigner` 校验签名、`aapt` 校验包名与应用名后上传 Artifact `zixi-apk`(文件 `zixi-IMPF-AI.apk`);`main` 分支的构建同时发布到 `apk-latest` |

内置分发密钥在公开仓库中,**只适用于侧载分发**(任何人都能用它签名)。正式上架请在 GitHub
仓库 Settings → Secrets 添加 `ANDROID_KEYSTORE_BASE64`(`base64 -w0 your.jks`)、
`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`,CI 会自动改用私有密钥;
注意换密钥后已装机的用户需卸载重装一次(可先用「设置 → 数据备份」导出再恢复)。

**改名与升级**:应用自 0.4.0 起更名为「紫析」并换用紫玉璧图标(0.8.1 起换成新标志),包名 `com.ziwei.workbench` 与签名密钥都没有变,
旧版「紫微斗数工作台」直接覆盖安装即可,档案、对话与设置全部保留(桌面图标与名称随之更新)。

**从旧版升级**:2026-09-17 之前的 CI 产物每次构建用随机 debug 密钥签名,首次升级到稳定签名版本
必须先卸载旧版;旧版可在「智能体 → 历史 → 导出全部历史」保存对话,档案需重新录入。此后所有版本
均可直接覆盖安装。

**升级后仍显示旧界面(0.1.0.12 及以前)**:这些版本在 App 内也注册了「缓存优先」的 Service Worker,
缓存名固定且 `sw.js` 内容每版相同,覆盖安装后 WebView 继续用旧缓存顶替新界面(例如看不到「星座盘」)。
自 0.2.0 起:
- App 内(Capacitor 原生)不再使用 Service Worker,启动时注销旧 SW 并删除 `ziwei*` 缓存;
- `sw.js` 每次构建写入唯一构建号(`vite.config.ts` 的 `sw-assets` 插件),旧版 App 的旧代码一检测到新 `sw.js`
  就会安装新 SW;新 SW 发现自己运行在 App 的 WebView 里(源为 `https://localhost`)时不做任何缓存,
  而是删除旧缓存、注销自己,并把旧页面刷新到安装包里的新版本(首次打开会自动刷新一次);
- 网页版(PWA)的离线缓存与更新流程与 App 无关,见 [PWA 说明](pwa.md);
- 兜底:「设置 → 关于 → 清除页面缓存并重新载入」。

确认版本:「我 → 设置 → 这个 App」显示「安装包版本 0.9.3.<构建号> · Android」,桌面名称为「紫析」
(「关于」里的版本号是在线版界面的版本,两者各自更新)。

## 图标与启动页

- 桌面图标:`res/mipmap-*/ic_launcher*.png`(旧版系统的方形 / 圆形图标)与自适应图标
  (`mipmap-anydpi-v26/ic_launcher.xml`:前景 `ic_launcher_foreground.png` 为标志(0.8.1 起换成紫色玉环、银环与粉色四芒星),底色 `@color/ic_launcher_background`)。
- 启动页:`values/styles.xml` 的 `AppTheme.NoActionBarLaunch`(androidx core-splashscreen),夜色底
  (`@color/splash_background`)+ 居中的 `drawable-*/splash_icon.png`;Android 12+ 由系统启动页呈现,
  更早的版本由兼容库按同一组属性绘制。替换图片时保持画布比例(288dp 画布,图形落在中央 192dp 圆内)。
  系统启动页只能显示图标;随后打开的页面先显示网页启动画面(标志、「紫析」、口号「知己，悦活」,见 `docs/pwa.md`),
  底色相同,标志位置相近,两者衔接成一个启动过程。

## 数据备份

「设置 → 数据备份」可导出/导入全部本机数据(档案、对话、模型配置、通道与流派、研究权限)为 JSON;
移动端走系统分享面板保存到文件或云盘,导入支持「合并」(按 id 去重)与「整体替换」。

## App 内的 AI 通道

在线版里(App 的常态)只有一种:登录 TaoChronos 账号后由 **Tao-R1** 回答,没有 Key 要填。

**自 0.9.2 起,日常问题由手机直连作答**:登录后,生活与规划、塔罗牌阵、一般的饮食问题由 WebView 直接向模型服务
(默认 MiniMax-M3,`https://api.minimax.io`)提问,不经过紫析的 Worker 与 TaoChronos 的中继,不计入每天的提问次数,回答标注
「MiniMax-M3 · Direct」;命盘解读、用到个人营养方案的问题、医疗与身体不适、可能涉及自伤的话仍由 Tao-R1 回答。
模型服务的地址与 Key 由网站在登录后交给 App(`GET /api/direct`,只答 User-Agent 带 `ZiXiApp/<版本> android|ios` 的已登录请求),
只放在页面内存里,不写进存储与备份,每次启动重新取;Key 是 Cloudflare 上 Worker 的密钥 `DIRECT_KEY`,换掉即对所有手机生效,
不需要发新安装包。没设 `DIRECT_KEY` 时一切照旧(全部由 Tao-R1 回答)。详见 `cloud/zixi/README.md`「Everyday questions from the app」。

**拍照记录饮食(0.9.3)**:「滋养 → 记录」的「拍照识别」由 WebView 打开系统相机应用拍照(Capacitor 的
`BridgeWebChromeClient` 处理 `<input type="file" capture>`),照片识别与日常问题走同一条路:登录后由手机直连模型服务,不计入提问次数。
`AndroidManifest.xml` 的 `<queries>` 声明了 `android.media.action.IMAGE_CAPTURE`:Android 11 起不声明就找不到相机应用,
「拍照识别」只能打开相册。清单里没有 `CAMERA` 权限,所以用的是相机应用,App 本身不需要相机权限;以后若加上 `CAMERA` 权限,
就必须在运行时申请,否则拍照会失败。旧版安装包里「拍照识别」打开的是相册,选照片照常可用。

本机副本里(连不上在线版,或在「这个 App」里主动打开)沿用旧版的两种通道:

| 通道 | 配置 | 说明 |
|---|---|---|
| 直连模式 | 本机副本「设置 → AI 通道」填 Base URL/模型/Key | Key 仅存设备 localStorage,不会带到在线版;请求从 WebView 发出,OpenAI 兼容端点需允许跨域(CORS),默认的 MiniMax 接口已允许;自建 LiteLLM/Ollama 网关可自行开启 |
| 远程网关 | 构建时注入 `VITE_GATEWAY_URL=https://你的网关` | Key 在服务端,见 docker 部署 |

## 后台生成

智能体的生成任务不属于某个页面:在 App 内切换「档案 / 星盘 / 智能体 / 设置」、换盘、打开别的对话,生成都继续,
完成时有提示。把 App 整个切到后台时,已生成内容立即落盘;若系统掐断了连接,回到前台会自动从断点续写,
仍未完成的回答可点「继续生成」。iOS 版的说明见 [docs/ios.md](ios.md)。

## 多用户档案与本地配对

「本地档案」将多位用户出生资料存于设备(localStorage,随 App 数据保留);
勾选两人即可本地合盘(命宫/年支合冲刑害、四化互飞、夫妻宫互参为确定性计算,
不联网即可看结构结论;AI 深度合盘解读走上述任一通道)。

## 常见问题

- **改了 Web 代码 App 没变化**:App 的常态是在线版,界面以 `zixi.impf.ai` 上部署的为准;本机副本的改动才需要
  重新 `npm run build && npx cap sync android`。
- **每次打开都停在「正在连接紫析在线服务」**:网络打不开 `zixi.impf.ai`。等 4 秒点「改用本机副本」,或检查网络 / 代理。
- **登录时真人验证出不来**:验证组件来自 `challenges.cloudflare.com`,网络需能访问它;在浏览器里打开
  `https://zixi.impf.ai` 能登录而 App 里不能时,请带上 Android 与系统 WebView 版本反馈。
- **旧数据没有出现在在线版里**:在「我 → 设置 → 这个 App」打开本机副本确认数据还在,再点「连接在线版」;
  在线版的存储已满时会接不下(先在在线版里清理或导出)。
- **打开后是本机副本,提示「在线版暂时打不开」,可手机明明有网络**:页面本身收到了错误状态(站点故障,或 Cloudflare
  拦截、要求整页验证)。Android 的 WebView 会把这样的页面换成本机副本,所以针对整页的验证在 App 里过不了
  (登录时页面内的真人验证不受影响)。点「连接在线版」重试;一直如此时,用浏览器打开 `https://zixi.impf.ai`,
  把看到的页面一并反馈。
- **想调试本机副本与在线版的来回**:构建时可用 `VITE_APP_REMOTE`(在线版地址)与 `VITE_APP_LOCAL`(安装包地址)
  指向测试环境(`src/lib/app-shell.ts` 的 `appRemote` / `appHome`);测试站点的主机名还要加进 `capacitor.config.ts`
  的 `server.allowNavigation`,否则 WebView 会把它交给系统浏览器。
- **WebView 版本过旧**:Capacitor 要求 Android 5.1+ 且系统 WebView 较新;建议 Android 8+。
- **国产 ROM 网络权限**:直连模式首次调用若失败,检查系统是否拦截了 App 联网。
