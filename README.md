<div align="center">

# 紫析

**ZiXi · 个人生活智能体 · Personal Life Intelligence Agent**

Know Yourself. Live Happily. · 知己，悦活

探索(紫微斗数 · 八字 · 星座 · 塔罗)· 滋养(营养引擎、餐食规划与个人方案)· 成长(每日简报、回想与提醒)

医哲未来人工智能研究院（IMPF-AI）参考实现

[在线体验](https://psknlr.github.io/ziweidoushu/) · [0.6 版本说明](docs/zixi-product.md) · [营养引擎](docs/nutrition.md) · [部署到 zixi.impf.ai(分步教程)](docs/deploy-zixi.zh.md) · [Android APK](../../releases/tag/apk-latest) · [iOS IPA](../../releases/tag/ipa-latest) · [架构设计](docs/ziwei-app-design-framework.md) · [PWA 安装与离线](docs/pwa.md) · [Android 构建](docs/android.md) · [iOS 构建与安装](docs/ios.md)

</div>

> [!IMPORTANT]
> 本项目用于传统文化数字化研究、算法验证与软件工程实践。命理解读具有不确定性，仅供文化研究和自我认知参考，不构成医疗、投资、法律、婚姻或其他重大决策建议。
>
> 「滋养」部分提供面向适合成年人的一般性饮食与营养信息，**未经临床审核，不是医疗器械，也不构成医疗或营养治疗建议**；孕期与哺乳期、未成年人及需要医疗团队管理的疾病，应用不给出个人化目标。

## 0.5:从命理工作台到 ZiXi

0.5 版把应用扩展为三个领域,并始终遵守一条硬性原则:**文化与命理解读绝不决定医学、生理、热量或食疗方面的任何结论**(由代码与测试保证,见 [版本说明](docs/zixi-product.md))。

| 领域 | 内容 |
|---|---|
| **探索 Discover** | 原有的紫微斗数、八字、星座排盘与解读 |
| **滋养 Nourish** | 新增:确定性营养引擎 `@ziwei/nutrition`(版本化指南登记表、新加坡 / 美国 / 中国大陆三个国家包、能量区间与目标、食物库、过敏原与饮食要求的硬约束、餐食规划、饮食记录、新加坡小贩点餐与 Nutri-Grade 估算、清真三态信息、二十四节气与食养传统) |
| **成长 Evolve** | 新增:每日简报、回想提示、由用户掌控的提醒、按领域授权的本地记忆 |

### 0.8.3:口号与启动画面

口号改为 **「知己，悦活」**(Know Yourself. Live Happily.)。打开紫析时先看到启动画面:夜色与紫色光晕中的标志、「紫析」、一道金线、口号与英文、出品方;加载稍久时出现一道流光,应用就绪后淡出。iOS App 的启动图与「添加到主屏幕」后的启动画面是同一个样子;Android App 的系统启动页显示标志,随后衔接这个启动画面。「我 → 邀请好友」可保存或分享带口号与邀请二维码的图片。

### 0.8.2:每日提问与邀请好友

在 `zixi.impf.ai`(含 Android / iOS App)登录后,每天可免费向 Tao-R1 提问 **3 次**;每邀请一位**新用户**注册紫析,**本月**每天多 **2 次**(下月 1 日起重新累计)。

- **怎样算一次**:发出的一个问题算一次。同一个问题的自动重新请求、「继续生成」与当天的「重试」不另计;没有送达模型或模型服务拒绝的请求不计。次数按**北京时间**计算,每天 0 点恢复。
- **随时提醒**:输入框下方始终显示「今日剩余 x/y 次提问」和邀请规则;用完时在输入框上方说明何时恢复、怎样增加次数;未登录时说明登录后的次数。
- **邀请链接**:「我 → 邀请好友」里有你的邀请链接(复制或分享)、今天和本月的次数。好友打开链接后登录或注册,紫析会自动告知站点并显示结果。
- **邀请二维码与分享图**:邀请链接下方有它的二维码,好友用手机一扫即可打开。「保存图片」「分享图片」生成一张带紫析 Logo、口号「知己，悦活」、二维码和「扫码注册,每天免费提问 3 次」的图片(1080 像素宽,中英文随界面)。二维码在页面里生成,链接不发给任何服务。手机浏览器和 iOS App 用系统分享面板(可存到相册);电脑浏览器直接下载;Android App 的网页视图不能分享或下载文件,会把图片放大显示,截屏即可保存。
- **新用户**:注册不满 7 天的账户;每个账户只能接受一次邀请,不能邀请自己。TaoChronos 超级 VIP 不限次数。
- **由站点计数**:提问先经本站 Worker 计数,再转给 TaoChronos 的模型中转;页面不再直接调用中转。规则与接口见 [`cloud/zixi/README.md`](cloud/zixi/README.md#questions-a-day-and-invitations)。

### 0.7:对话历史保存到账户

在 `zixi.impf.ai` 登录后,对话历史可以保存到账户中,并在你登录的各台设备之间同步;清空浏览器后也还在。

- **先问再传**:第一次提问时,紫析会询问「保存到账户」还是「不上传:只留在本设备」。两种回答都会照常发出提问;作出选择之前不会上传任何内容,关掉询问则什么都不发送。
- **随时更改**:「我 → 设置 → 对话历史」里是同一个选择(一个开关),另有「立即同步」和「从账户中删除历史」。
- **如何同步**:每台设备始终保留自己的一份并以它为准工作,离线可用。对话变动几秒后、页面回到前台时以及每隔几分钟各同步一次;同一段对话以最后修改的一份为准,登录状态下删除的对话会在其他设备上一并删除,正在生成的对话在写完之前既不上传也不会被替换。每次同步先上传本机的对话,再取回账户中的:设备存满时,不会为了腾地方而丢掉账户里还没有的对话。选择不上传后,从下一次请求起即生效,同一浏览器的其他标签页同样如此。从备份文件恢复的对话也会保存到账户中,即使它们此前已在账户里被删除。「从账户中删除历史」会清空账户并让这台设备停止同步;如果没有收到账户的确认,设备会如实提示并保持停止同步,直到再次尝试。
- **存在哪里**:由本站自己的 Worker 保存(每位用户一个独立的 SQLite 数据库,Cloudflare Durable Object),不经过 TaoChronos;不是端到端加密。保存的只有对话;营养档案、饮食记录、记忆、已存命盘与设置仍只在本机。
- **上限**:每个账户 2,000 段对话、64 MiB,单段 2 MiB;每台设备显示最近的 200 段。
- **已知限制**:两台设备同时在同一段对话里书写时,保留较晚的一整份,不做合并;注销 TaoChronos 账户不会自动删除这份历史;换另一个账户在同一台设备上登录时,设备上已有的对话不会与新账户同步;未登录时(或别的账户登录时)在设备上删除的对话只在这台设备上删除,下次同步会从账户中取回;设备时钟快了一天以上时,在校正之前无法把历史保存到账户(设置里会说明)。

### 0.6:个人方案与塔罗

0.6 版在「滋养」里加入**个人方案**,在「探索」里加入**塔罗**。命盘无法说明一个人的身体需要多少热量,所以个人方案分三层,每条建议都标明它出自哪一层:

| 层 | 输入 | 能决定什么 |
|---|---|---|
| **科学依据** | 身体数据、活动量、目标、健康筛查、过敏原与饮食要求、体重目标、有出处的指南 | 热量、营养素、限量、排除项、热量缺口与安全底线、运动量 |
| **传统说法** | 自选的体质(权重 3)、当天天气(2)、节气所在的时令(2) | 在"已经合适"的食物、茶饮与运动之间的取舍偏向 |
| **象征意味** | 八字喜用五行、太阳星座元素、紫微五行局(各 1);塔罗牌(不计权重) | 取舍时的一点五色与元素意趣;牌只给出当天的主题,不选择任何食物 |

- **体质**:九种体质可直接选择,或做一次紫析自拟的 27 题非正式自测;它不是临床量表,也不是诊断。
- **节气与天气**:时令沿用原有的节气模块(热带地区只作文化标记);天气可手动描述(数据不离开本机),也可按城市开启实时天气(仅发送你输入的地名与约一公里精度的坐标,绝不使用设备定位)。炎热天气会引用世界卫生组织的饮水与活动建议。
- **体重目标**:设定目标体重与速度(平缓:每天约少 250 千卡;标准:最多 500 千卡)。引擎拒绝低于健康 BMI 范围的目标,保留热量底线,对筛查排除的人群(孕期、未成年、进食障碍史、需医疗团队管理的疾病)不安排缺口;以区间给出预计用时,以起始体重的 5% 为第一个里程碑,并根据至少三次、跨两周的称重判断趋势。进展偏慢时不会自行下调热量。
- **茶饮**:15 种家常茶饮,原料为普通食物或 2002 年"既是食品又是药品"名单内的品种。**不提供处方汤剂或中药方剂**——那是药物,需由注册中医师诊察后拟定。也不会把任何茶说成能减重。
- **运动**:依据美国 CDC 与世界卫生组织的公开指南给出每周安排(每周 150 分钟中等强度有氧、2 天力量练习及其起步与进阶),按天气与体质排序活动,热量估算采用 2024 年《身体活动纲要》的 MET 值;不是训练计划。
- **餐食**:开启"让这些视角参与选餐"后,规划器 100 分中有 15 分取决于菜品与各视角的相合程度(取自口味、菜系、花费与多样性),营养与指南符合度的 50 分不变,过敏原、饮食要求、热量区间与预算绝不交换;每道菜会注明它与哪一项相合。
- **塔罗**:78 张牌(原创中英文牌义)、七种牌阵、今日一牌。自 0.8 起可以**亲手选牌**:洗牌后摊开 35 张牌背,由你为每个位置各选一张(也可以改回快速抽牌);牌阵按摆法画出,78 张牌的牌义可以逐张查阅。牌在本机随机洗出,以种子和所选的位置保存,可原样重现;牌面按牌号与花色绘制,不使用任何牌组图像。紫析的解读遵守固定规则:用于自我反思,不作预言,不涉及健康、法律或财务结论。

传统与象征两层均未作为健康声称得到验证,也未经中医师审核;详见 [版本说明](docs/zixi-product.md) 与 [营养引擎](docs/nutrition.md)。实时天气数据来自 [Open-Meteo](https://open-meteo.com/)(CC BY 4.0;其免费服务仅限非商业用途)。

- **五个标签页**:对话、今日、滋养、探索、我;界面支持 English / 简体中文(命盘盘面与命盘解读仍为中文)。
- **账户与模型**:`zixi.impf.ai` 只用 TaoChronos 的默认服务 **Tao-R1** 作答,用 TaoChronos 账户登录即可,没有任何模型设置;其他环境(GitHub Pages、Android / iOS App、自托管)无法登录 TaoChronos,仍在「我 → 设置」里配置自己的模型接口。
- **每日提问**:登录后每天可提问 3 次;每邀请一位新用户注册,本月每天多 2 次(见上方 0.8.2)。
- **数据留在本机**:营养档案、饮食记录、记忆与命盘都只保存在浏览器。唯一的例外是对话历史:在 `zixi.impf.ai` 登录后,可以选择把对话同时保存到账户中,在其他设备上同步;第一次提问时会询问,当时或之后(「我 → 设置 → 对话历史」)都可以选择不上传,也可以随时从账户中删除。
- **如实标注**:未经核实的指南数值不会启用并显示为"缺口";借用其他地区的数值会标明;菜品营养均为按标准做法的估算;食物成分只取自 USDA SR Legacy(公有领域),缺失值显示为"未知"而非 0。
- **尚未实现**:订阅与付费、拍照识别、条码、可穿戴设备、马来语 / 泰米尔语 / 西班牙语界面等,详见 [版本说明](docs/zixi-product.md)。

## 项目简介

紫析（原名「紫微斗数工作台」）是医哲未来人工智能研究院开发的跨端工程参考项目，采用模块化架构，分层实现确定性排盘、真太阳时校正、流派配置、格局分析、知识检索、合盘与人工智能解读。项目支持网页、渐进式应用、容器及安卓部署，内置全国城市经纬度、可溯源知识库和多模型网关，并通过完整自动化测试保障核心算法稳定，适合命理数字化研究、教学演示与产品原型开发。

## 设计目标

本项目不把“排盘计算”和“语言模型解读”混为一体，而是将系统拆分为可验证的确定性层与可替换的生成式 AI 层：

- **排盘可复现**：出生输入、真太阳时校正、流派参数与内核版本随命盘保存。
- **规则可配置**：安星体系、年界、晚子时、四化表与亮度表均显式建模。
- **知识可追溯**：知识条目携带来源层级、出处、置信度及审核状态。
- **AI 可替换**：通过统一网关接入 MiniMax、Azure OpenAI、Poe、LiteLLM 或其他 OpenAI 兼容模型。
- **多端可运行**：同一套核心能力支持 Web、PWA、Docker 与 Capacitor Android / iOS。

## 核心能力

### 1. 确定性排盘内核

- 基于 `iztro 2.5.8` 封装实例化引擎，降低全局可变配置造成的跨实例污染。
- 内置“全书通行版”和“文墨中州版”两套预设，支持自定义流派参数。
- 提供真太阳时校正、均时差与经度差计算，并记录校正前后时刻及是否跨时辰。
- 内置 **3339 条**中国城市、区县经纬度数据，可离线查询。
- 支持大限、小限、流年、流月、流日、流时运限快照。
- 输出语言无关、可序列化的统一星盘数据结构，并生成稳定 `chartHash`。

### 2. 盘面分析与合盘

- 三方四正、借宫、四化叠加、星曜亮度与盘面信号提取。
- 内置 **39 个**格局定义，支持成立条件、加分条件与破格条件。
- 合盘包含命宫关系、年支合冲刑害、生年四化互飞及夫妻宫互参等确定性结果。
- 八字（四柱）与紫微共用同一校正出生时刻：基于 `lunar-typescript` 排四柱（立春分年、节气分月、晚子时归属可配置），并实现藏干十神、日主旺衰（月令/通根/生扶分项）、月令取格、扶抑与调候用神、十八神煞、干支合冲刑害破与大运流年。
- 星座（西洋占星）与紫微、八字共用同一出生信息：基于 `astronomy-engine` 计算回归黄道上的十行星黄经、上升/天顶（标准球面三角公式）、平均北交点，整宫制宫位、主要相位（合/冲/拱/刑/六合，含容许度）、托勒密庙旺陷弱、逆行、元素/三方性质平衡、月相、命主星与星群；流年用希腊占星小限法（Annual Profection）定年主星并叠加木土天海冥过境。占星采用民用标准时换算 UTC（与真太阳时解耦），出生城市提供纬度；无出生地时自动降级为太阳整宫制并提示。
- 支持完整命盘、分析结果、八字与星座参数导出为 JSON，供外部智能体或研究工具继续处理。

### 3. 可溯源知识库

- 使用 Zod 对知识条目进行结构化校验。
- 当前包含 **537 条**知识条目，覆盖星曜、宫位、四化、组合、格局、运限、八字（日主、十神、旺衰、格局、调候、神煞）与星座（日/月/升/水/金/火 × 十二星座、元素偏重与缺失、三方性质、太阳落宫、日月相位、月相）等领域。
- 每条知识包含来源等级、出处、流派、置信度与审核状态。
- 内置 **22 类**解读技法，包括整体、婚恋、事业、生意、学业、健康、财帛、子女、父母、兄弟、人际、迁移、福德、大限、流年、八字命理、八字大运流年、星座命盘、星座流年，以及伴侣合盘、家庭群盘、合伙团队三个群盘技法。
- 审核台账与内容哈希绑定；条目修改后，既有审核状态会自动失效，避免“审核后静默改写”。

### 4. 多模型 AI 网关

- 服务端完成盘面重算、知识检索、System Prompt 装配及 SSE 流式输出。
- API Key 默认保存在服务端环境变量中，不进入网页前端。
- 支持 MiniMax、Azure OpenAI、Poe、LiteLLM 与任意 OpenAI 兼容接口。
- 内置进程级 LRU + TTL 缓存，默认最多 500 条、有效期 24 小时。
- 支持单盘技法解读、自由提问、双盘合盘、任意 2~6 份档案点选组合的群盘（两两关系矩阵，可附各人八字与星座跨盘相位）解读，紫微 / 八字 / 星座 / 紫微+八字 / 三系统互参五种命理体系与多轮对话历史；推理型模型的思考过程与正文分流（`reasoning_content` 字段与 `<think>` 标签均支持）。

### 5. Web、PWA、Android 与 iOS

- React 19 + Vite 6 构建的 4×4 宫位工作台。
- **对话式智能体界面**：左侧对话历史（桌面常驻可收起，手机为抽屉，按今天 / 昨天 / 更早分组），中间居中的对话流（用户消息靠右成气泡，回答通栏排版、支持表格与思考过程折叠），底部唯一的输入框内以胶囊选择人物 / 体系 / 技法 / 运限；空状态提供四个「起手式」，桌面 Enter 发送、Shift+Enter 换行（中文输入法选词不误发）。
- SVG 三方四正联动与本命至流时的六级时间导航。
- 本地档案、多用户管理、任意人物组合点选（档案页与智能体页共用，当前盘可随时加入或退出组合，组合方案可保存复用）、双人合盘及双模型并行对比。
- 星盘页「紫微盘 | 八字盘 | 星座盘」三盘切换；星座盘含星盘轮、行星表、元素平衡、相位与小限/过境流年。
- **可安装的 PWA**：在线版可一键安装到手机主屏幕或电脑桌面（iOS 给出「添加到主屏幕」步骤，微信等内置浏览器提示改用系统浏览器）；首次打开即缓存整套应用，之后断网也能排盘、看档案与历史对话；新版本在后台下载，提示后由用户确认更新，不打断正在生成的解读。详见 [PWA 说明](docs/pwa.md)。
- 通过 Capacitor 7 封装 Android 与 iOS 原生工程（iOS 使用 Swift Package Manager，CI 在 macOS 运行器上产出 IPA）。
- **App 内登录与云端对话历史（自 0.8.0）**：Android / iOS App 启动后在自己的 WebView 里打开在线版 `zixi.impf.ai`，账号登录（含真人验证）、Tao-R1 服务与保存在账号里的对话历史与浏览器里一致；旧版存在手机上的档案、对话与设置首次打开时自动带过去（模型 API Key 不带）；在线版打不开时改用安装包里的本机副本，离线可用、不登录，在那里写下的内容下次连上时带过去（同一项内容两边都改过时保留在线版的那一份，在线版里删掉的不带回）。详见 [Android 构建指南](docs/android.md) 的「在线版与本机副本」。尚未在真机上验证。
- **后台生成**：智能体的生成任务由独立于界面的对话运行时持有，切换页面、换盘、打开其他对话都不会中断；输出过程定期落盘，连接在后台被掐断时回到前台自动从断点续写，未完成的回答可手动「继续生成」。
- 排盘、档案与合盘可离线运行；AI 解读需要远程网关、用户自带模型接口，或在 `zixi.impf.ai`（含 App 内）登录后使用 Tao-R1。
- 对话页始终并列显示「紫析 | 命盘解读」两个工作区；还没有命盘时，「命盘解读」一栏说明需先排盘并给出入口。
- APK 使用稳定签名密钥与递增版本号构建，可直接覆盖安装升级、数据保留；「设置 → 数据备份」可导出/导入全部本机数据。
- 改名说明：应用自 0.4.0 起更名为「紫析」，包名 / Bundle ID 仍为 `com.ziwei.workbench`，旧版「紫微斗数工作台」可直接覆盖升级，档案与对话保留。

## 系统架构

```mermaid
flowchart LR
    U[用户] --> W[Web / PWA / Android / iOS]
    W --> C[@ziwei/core\n排盘与分析]
    W --> K[@ziwei/knowledge\n知识检索与 Prompt]
    W --> L[(localStorage\n档案与直连配置)]

    W -->|网关模式| G[@ziwei/gateway]
    G --> C
    G --> K
    G --> M[LLM Provider]

    W -->|直连模式| M

    M --> MM[MiniMax]
    M --> AZ[Azure OpenAI]
    M --> PO[Poe]
    M --> LL[LiteLLM]
    M --> OA[OpenAI-compatible]
```

## 仓库结构

```text
ziweidoushu-main/
├── apps/
│   └── web/                    # React Web、PWA 与 Capacitor Android / iOS
├── packages/
│   ├── core/                   # 排盘内核、真太阳时、分析器、导出
│   ├── knowledge/              # 知识库、检索、技法、Prompt、审核台账
│   ├── nutrition/              # 营养引擎:指南登记表、国家包、食物库、安全校验、餐食规划
│   └── gateway/                # 多模型 AI 网关、SSE、缓存、静态托管
├── cloud/
│   └── zixi/                   # Cloudflare Worker:托管 zixi.impf.ai,转发 TaoChronos 登录,计数提问并转给模型中转
├── docs/
│   ├── zixi-product.md         # 0.5 版本说明:做了什么、没做什么
│   ├── nutrition.md            # 营养引擎
│   ├── deploy-zixi.zh.md       # 部署到 zixi.impf.ai 的分步教程(English: deploy-zixi.md)
│   ├── ziwei-app-design-framework.md
│   ├── pwa.md
│   ├── android.md
│   └── ios.md
├── examples/                   # 端到端演示
├── scripts/                    # 黄金命例、知识审核与食物库生成脚本
├── .github/workflows/          # CI、Pages、zixi.impf.ai、Android APK 与 iOS IPA 构建
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## 技术栈

| 层级 | 技术 |
|---|---|
| 语言与工程 | TypeScript 5.6、Node.js 22、npm workspaces |
| 前端 | React 19、Vite 6、PWA（Web App Manifest + 自研 Service Worker，无额外依赖） |
| Android | Capacitor 7、Gradle |
| iOS | Capacitor 7、Xcode、Swift Package Manager |
| 排盘内核 | iztro 2.5.8（紫微）、lunar-typescript 1.8.6（八字历法）、astronomy-engine 2.1（星座天文历算） |
| 数据校验 | Zod 3 |
| 服务端 | Node.js 原生 HTTP、SSE |
| 测试 | Vitest 3 |
| 营养数据 | USDA FoodData Central SR Legacy(CC0)、各国官方膳食指南与参考摄入量(逐条标注来源) |
| 部署 | Docker、Docker Compose、GitHub Pages、Cloudflare Workers(zixi.impf.ai)、GitHub Actions |

## 当前质量状态

以下结果基于本仓库当前快照实际核验：

| 检查项 | 结果 |
|---|---:|
| TypeScript 类型检查 | 通过 |
| 自动化测试 | **57 个测试文件，1071 项测试全部通过** |
| Web 生产构建 | 通过 |
| 黄金命例回归 | 55 项 |
| 城市经纬度记录 | 3339 条 |
| 格局定义 | 39 个 |
| 知识条目 | 433 条 |
| 知识审核状态 | 426 draft / 5 reviewed / 2 verified |
| 解读技法 | 20 类 |
| 营养规则登记 | 287 条(282 条生效,5 条因缺值/待核实而未启用) |
| 食物 / 菜谱 | 212 种 / 92 道 |
| ZiXiBench(营养引擎) | 过敏原、饮食约束、能量区间、可追溯性均为 0 违规 |

> [!NOTE]
> 当前 Web 主 JavaScript 产物约 2.60 MB（gzip 约 807 KB，其中包含营养引擎与 212 种食物、92 道菜谱的数据），Vite 会提示大包警告。后续可通过动态导入、知识库分块和手动拆包降低首屏体积。安装为 PWA 后这些文件只在版本更新时重新下载。

## 快速开始

### 环境要求

- Node.js 22 或更高版本
- npm 10 或更高版本
- Android 构建另需 JDK 17+ 与 Android SDK
- iOS 构建另需 macOS 与 Xcode 15+（或直接使用 GitHub Actions 的 macOS 运行器）

### 安装与验证

```bash
npm ci
npm run typecheck
npm test
npm run demo
```

### 启动纯前端工作台

```bash
npm run web
```

访问 `http://localhost:5173`。排盘、真太阳时、运限、档案和本地合盘可直接使用；网关模式的 AI 解读需要另行启动服务端。

### 启动完整工作台

终端一：配置模型并启动网关。

```bash
export ZIWEI_PROVIDER=minimax
export MINIMAX_API_KEY=your_api_key
npm run gateway
```

Windows PowerShell：

```powershell
$env:ZIWEI_PROVIDER = "minimax"
$env:MINIMAX_API_KEY = "your_api_key"
npm run gateway
```

终端二：启动前端。

```bash
npm run web
```

默认地址：

- Web：`http://localhost:5173`
- Gateway：`http://localhost:8787`
- 健康检查：`http://localhost:8787/api/health`
- 缓存状态：`http://localhost:8787/api/cache/stats`

## 模型供应商配置

通过 `ZIWEI_PROVIDER` 选择供应商：

| 供应商 | `ZIWEI_PROVIDER` | 必填环境变量 | 可选环境变量 |
|---|---|---|---|
| MiniMax | `minimax` | `MINIMAX_API_KEY` | `MINIMAX_BASE_URL`、`MINIMAX_MODEL` |
| Azure OpenAI | `azure` | `AZURE_OPENAI_ENDPOINT`、`AZURE_OPENAI_API_KEY`、`AZURE_OPENAI_DEPLOYMENT` | `AZURE_OPENAI_API_VERSION` |
| Poe | `poe` | `POE_API_KEY` | `POE_BASE_URL`、`POE_MODEL` |
| LiteLLM | `litellm` | `LITELLM_API_KEY` | `LITELLM_BASE_URL`、`LITELLM_MODEL` |
| 自定义兼容接口 | `custom` | `OPENAI_API_KEY` | `OPENAI_BASE_URL`、`OPENAI_MODEL` |

前端还提供“直连模式”，可在界面内填写两个 OpenAI 兼容模型，用于单模型调用或双模型对比。直连配置保存在当前设备的 `localStorage` 中，仅建议在受信设备、Android App 或受控内部环境中使用。

## 编程接口示例

### 排盘与盘面分析

```ts
import { ZiweiEngine, PRESET_WENMO_ZHONGZHOU } from '@ziwei/core';

const engine = new ZiweiEngine(PRESET_WENMO_ZHONGZHOU);

const chart = engine.fromBirth({
  year: 1990,
  month: 1,
  day: 15,
  hour: 8,
  minute: 30,
  gender: 'male',
  city: '北京',
});

const features = engine.features(chart);
const horoscope = engine.horoscope(chart, '2026-06-01');

console.log(chart.meta.chartHash);
console.log(features.patterns);
console.log(horoscope);
```

### 知识检索与 Prompt 装配

```ts
import {
  ALL_ENTRIES,
  READING_SKILLS,
  buildSystemPrompt,
  retrieve,
} from '@ziwei/knowledge';

const skill = READING_SKILLS.career;
const retrieved = retrieve(features, ALL_ENTRIES, {
  topics: skill.topics,
});

const systemPrompt = buildSystemPrompt(
  chart,
  features,
  retrieved,
  { skill },
);
```

## Docker 部署

在仓库根目录创建 `.env`：

```dotenv
ZIWEI_PROVIDER=minimax
MINIMAX_API_KEY=your_api_key
MINIMAX_MODEL=MiniMax-M3
```

启动：

```bash
docker compose up -d --build
```

访问 `http://localhost:8787`。容器会由网关同时托管前端静态文件和 `/api`，避免跨域配置。

## Android 构建

```bash
npm ci
cd apps/web
npm run build
npx cap sync android
cd android
./gradlew assembleRelease
```

已签名的发布包位于：

```text
apps/web/android/app/build/outputs/apk/release/app-release.apk
```

没有 Android 开发环境时，可直接使用 GitHub Actions（`Build Android APK` 工作流）产出的 `zixi-IMPF-AI.apk`。默认用仓库内置的分发密钥签名（适合侧载分发，所有版本可互相覆盖升级）；上架应用商店前请在仓库 Secrets 中配置私有 keystore，并准备隐私政策与商店合规材料。完整步骤见 [Android 构建指南](docs/android.md)。

## iOS 构建

需要 Mac 与 Xcode；没有 Mac 时可直接使用 GitHub Actions（`Build iOS IPA` 工作流）产出的安装包。

```bash
npm ci
cd apps/web
npm run build
npx cap sync ios
npx cap open ios        # 在 Xcode 中选择自己的 Team 后运行或 Archive
```

CI 始终产出未签名的 `zixi-IMPF-AI-unsigned.ipa`；iOS 不允许直接安装未签名包，需用 Sideloadly / AltStore 等工具以自己的 Apple ID 重签后安装，或在仓库 Secrets 中配置 Apple 证书与描述文件，由 CI 额外产出已签名的 `zixi-IMPF-AI.ipa`。安装方式、签名配置与后台生成在 iOS 上的限制见 [iOS 构建与安装指南](docs/ios.md)。

## 知识库审核

```bash
npx tsx scripts/review.ts stats
npx tsx scripts/review.ts list --domain pattern
npx tsx scripts/review.ts show star.qisha.soul
npx tsx scripts/review.ts approve star.qisha.soul --reviewer 张三 --verified
npx tsx scripts/review.ts audit
```

审核台账位于：

```text
packages/knowledge/review/ledger.json
```

知识条目内容被修改后，原审核记录会因哈希不一致而被标记为 stale，CI 审核将失败，直至重新审阅。

## 隐私与安全说明

- 本地档案、每日使用次数及直连模型配置保存在浏览器或 App 的 `localStorage` 中。
- **Android / iOS App（自 0.8.0）**在 WebView 里打开在线版，数据保存在在线版地址名下的 WebView 存储里；旧版留在安装包地址名下的数据，在转去在线版时放在网址 `#` 之后的部分交过去（这一部分不发给任何服务器，只在本机的两个页面之间传递），模型 API Key 不在其中。在线版只在 App 内、且只接收安装包自己交来的内容。
- **对话历史**:默认只保存在本机。在 `zixi.impf.ai` 登录后,第一次提问时会询问是否同时保存到账户中;选择「保存到账户」后,对话(提问、回答与思考过程,以及随提问附带的命盘或方案信息)保存在本站 Worker 为每位用户单独建立的数据库里(Cloudflare Durable Object,不经过 TaoChronos),并在该用户登录的其他设备间同步。它不是端到端加密的;可在「我 → 设置 → 对话历史」随时关闭,或从账户中删除全部历史。注销 TaoChronos 账户不会自动删除这份历史,需先在紫析中删除。
- 营养档案、饮食记录、餐食计划、记忆与提醒同样只保存在本机,并包含在用户自己导出的备份文件里;记忆按领域授权,关闭某个领域即删除其中内容,命理类与健康类记忆互不流通。
- 在 `zixi.impf.ai` 使用 TaoChronos 账户时:登录请求经本站 Worker 转发给 TaoChronos 账户服务;模型调用只发送本次对话的消息,紫析不调用 TaoChronos 的日志、反馈或活动接口,也不会把营养或健康数据写入 TaoChronos 的研究数据库。中继服务自身的留存策略以 TaoChronos 为准。
- 网关模式下，模型 API Key 保存在服务端环境变量中。
- **请求 AI 解读时会发送结构化命盘数据**；当前结构包含归一化阳历日期、时辰索引、性别、流派配置、宫位与星曜等信息。部署者应在隐私政策中明确说明数据字段、处理目的、模型供应商和保存期限。
- 直连模式会从用户设备直接请求第三方模型接口，API Key 存储于本机；公共或共享设备不建议使用。
- 当前网关默认允许跨域访问，且未内置用户认证、租户隔离或细粒度限流。生产部署应增加 HTTPS、反向代理、鉴权、速率限制、日志脱敏和滥用防护。
- 默认缓存为进程内存缓存，不写入磁盘；多实例或生产环境可替换为受控 Redis，并设置数据保留策略。

## 已知边界

0. 营养引擎的指南数值只做过"对照官方来源核对",**没有任何临床或营养专业人员审核**;食物库是 212 种食物、92 道菜的种子数据,菜品为估算值;过敏原信息描述的是常见配料,无法覆盖具体品牌或摊位,也无法排除交叉接触。详见 [营养引擎说明](docs/nutrition.md)。
1. 当前 376 条知识中有 369 条仍为 `draft`，数量不等于完成专家审核；正式产品应继续开展逐条校勘、流派标注与交叉验证。
2. 生成式 AI 只负责解释结构化结果，不能替代确定性排盘，也不能保证判断正确。
3. 当前前端主包较大，知识库与核心模块尚未按需加载。
4. 网关缺少生产级身份认证、持久化审计、分布式缓存与租户配额管理。
5. Android 发布包默认用仓库内置的公开分发密钥签名（可安装、可覆盖升级，但任何人都能用同一密钥签名）；上架应用商店或需要防冒签时必须改用私有 keystore。iOS 安装包必须用 Apple 颁发的证书签名，仓库无法内置。
6. 仓库包含若干第三方项目源码压缩包，仅作为调研存档，不属于运行时依赖，其版权与许可证归原作者所有。

## 建议路线图

- [ ] 完成 369 条 draft 知识的专家审核与证据复核。
- [ ] 为知识条目增加原文证据片段、版本信息和可定位页码。
- [ ] 增加 Playwright 端到端测试、无障碍测试与移动端回归测试。
- [ ] 拆分前端主包，实现知识库按主题和技法懒加载。
- [ ] 增加网关认证、限流、审计、密钥轮换与多租户隔离。
- [ ] 建立隐私政策、数据处理清单及模型供应商合规说明。
- [ ] 输出正式 npm 构建产物和稳定的公共 API 文档。
- [ ] 以私有 keystore 完成 Android AAB 构建及应用商店发布流程。
- [ ] 在真实 Apple 证书下验证 iOS 签名流水线，完成 TestFlight / App Store 发布流程。

## 第三方依赖与致谢

排盘内核依赖 [iztro](https://github.com/SylarLong/iztro)，黄金命例基准参考其官方测试资产。仓库中的调研压缩包涉及 iztro、dart_iztro、iztro_py、tianji 等第三方项目，使用或再分发时请分别遵循原项目许可证。

## 许可证

非商用，仅限个人研究使用。在此声明严防沉默推算。

---

<div align="center">

**IMPF-AI · Institute of Medical-Philosophy Future AI**

传统文化的数字化表达，应建立在可复现算法、可追溯知识与负责任使用之上。

</div>
