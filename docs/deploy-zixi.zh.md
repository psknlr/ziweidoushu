# 把紫析部署到 zixi.impf.ai:分步教程

[English](deploy-zixi.md)

全部步骤完成后:

- <https://zixi.impf.ai> 提供紫析应用;
- 用户可以用 TaoChronos 账户登录(与 chat.impf.ai 是同一个账户);
- 「对话」通过 TaoChronos 的模型服务作答,不需要填写 API Key。

**用时:** 约 15 分钟,只需做一次。**需要的权限:** `impf.ai` 所在的 Cloudflare 账户、仓库
`psknlr/ziweidoushu`、仓库 `psknlr/TaoChronos`,三者都要有所有者权限。所有操作都在浏览器里完成,文中的命令只是可选的检查手段。

| 部分 | 作用 | 在哪里操作 |
|---|---|---|
| [一](#第一部分让网站上线) | 让网站上线 | Cloudflare,以及本仓库的设置 |
| [二](#第二部分让-taochronos-接受这个网站) | 让 TaoChronos 接受来自本站的登录与模型调用 | TaoChronos 仓库,以及 Cloudflare |
| [三](#第三部分测试) | 测试结果 | 浏览器 |
| [四](#第四部分日常维护) | 更新、回滚、更换令牌 | — |

第一部分与第二部分互不依赖,先做哪个都可以。

## 各部分如何配合

```
浏览器
  │
  └─ https://zixi.impf.ai ───────────▶ Cloudflare Worker「zixi」(本仓库 cloud/zixi)
                                        ├─ 应用的静态文件:原样返回
                                        ├─ /auth/…  ─────▶ Worker「taochronos-console」(TaoChronos:账户)
                                        ├─ /api/me/… ────▶ 已登录用户的对话历史(由「zixi」自己保存)
                                        ├─ /api/promo… ──▶ 每日提问次数与邀请(由「zixi」自己保存)
                                        └─ /api/chat ────▶ 先计数,再 ▶ Worker「taochronos-relay」(TaoChronos) ──▶ 模型
```

页面只与 `zixi.impf.ai` 通信。每个提问先交给 Worker,按当天的提问次数计数——每天 3 次,每邀请一位新用户注册,
本月每天多 2 次(见 [`cloud/zixi/README.md`](../cloud/zixi/README.md#questions-a-day-and-invitations))——再经服务绑定
转给中转(relay);中转不在同一个 Cloudflare 账户时,经 `chat-api.impf.ai` 转发。

Worker `zixi` 保存两类数据:提问计数与邀请记录(所有人共用一个存储),以及已登录、并且选择了「保存到账户」的用户的对话历史(第一次提问时会询问,
当时或之后都可以在「我」→「设置」里选择不上传)。每个人的历史各有一个独立的数据库,存放在运行这个 Worker
的 Cloudflare 账户里。档案、饮食记录、记忆、已存命盘和设置都留在浏览器里;选择不上传或没有登录的人,
对话也只留在浏览器里。

## 随时查看还差哪一步

下面的脚本向线上服务发出只读请求,逐条列出哪些步骤已完成。它不修改任何东西,也不需要令牌。

```bash
bash cloud/zixi/check.sh
```

没有克隆仓库时:

```bash
curl -fsSL https://raw.githubusercontent.com/psknlr/ziweidoushu/main/cloud/zixi/check.sh | bash
```

脚本输出为英文。一步都没做时的输出如下:

```
ZiXi on https://zixi.impf.ai
  TO DO   1  the site does not answer: it is not deployed yet
          -> Part 1: add the two repository secrets, then run the workflow Deploy ZiXi
  look    2  sign-in requests on the site reach the account console
          -> can be checked only once the site is deployed (step 1)
  TO DO   3  the account console refuses sign-in from this site
          -> Part 2, step 1: the TaoChronos change must be on main, and its workflow 'platform' must have run
  TO DO   4  Cloudflare's edge rule stops model calls from this site before they reach the model service
          -> Part 2, step 2: TaoChronos -> Actions -> security -> Run workflow -> apply
  look    5  the human check (Turnstile) is on, and this script cannot read its list of hostnames
          -> Part 2, step 3: the widget must list impf.ai or zixi.impf.ai. The real test is to start a sign-in on the site
  look    6  conversation history kept in a person's account
          -> can be checked only once the site is deployed (step 1)
```

`done` 表示已完成,`TO DO` 表示待办(箭头后面是对应的步骤),`look` 表示脚本无法判断、需要你自己看一眼。
Part 1、Part 2 对应本文的第一、第二部分。

---

## 第一部分:让网站上线

工作流 **Deploy ZiXi**(`.github/workflows/deploy-zixi.yml`)负责构建应用并部署到 Cloudflare,每次推送到 `main`
都会运行。它需要两个只有你能提供的值,保存为仓库 Secrets。两个值没有配齐之前,它只构建、跳过部署,并给出警告
*“ZiXi is not deployed until the repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are set”*。

### 第 1 步　创建 Cloudflare API Token

如果你保存着 TaoChronos 部署用的那个令牌(例如在密码管理器里),可以直接复用,跳到第 2 步。GitHub
不会再次显示已保存的 Secret,所以无法从 TaoChronos 仓库里把它复制出来。

1. 登录 <https://dash.cloudflare.com>,点右上角头像 → **My Profile** → **API Tokens**,
   或直接打开 <https://dash.cloudflare.com/profile/api-tokens>。
   也可以建账户级令牌:**Manage Account** → **Account API Tokens**,其余步骤相同。
2. 点 **Create Token**,在模板列表里找到 **Edit Cloudflare Workers**,点 **Use template**。
3. **Permissions** 保持模板原样。部署用到其中三项:Account 的 *Workers Scripts: Edit* 与
   *Account Settings: Read*,Zone 的 *Workers Routes: Edit*。
4. 设置资源范围。这一步最容易漏:
   - **Account Resources**:`Include` → 选 `impf.ai` 所在的账户。
   - **Zone Resources**:`Include` → `Specific zone` → `impf.ai`。**必须选**:`zixi.impf.ai` 属于这个域名,
     漏选时部署无法绑定域名。
   - **Client IP Address Filtering**:留空。GitHub 构建机的出口地址不固定。
   - **TTL**:可以留空(长期有效)。若设了到期日,到期前要更换令牌(见[第四部分](#更换令牌))。
5. 可选:点令牌名旁的铅笔图标,改名为 `zixi (GitHub Actions)`。
6. 点 **Continue to summary**,核对账户和 `impf.ai` 都在列表里,再点 **Create Token**。
7. 立即复制令牌。**它只显示这一次**,丢了就删掉重建。

把令牌当作密码对待:不要贴到聊天、Issue、提交或截图里。它只进一个地方,就是第 3 步的 Secret。

### 第 2 步　复制 Cloudflare Account ID

下面三处任选一处:

- 左侧 **Workers & Pages** → 右侧 **Account Details** → 点 **Account ID** 旁的复制按钮;
- 按 `Ctrl + K`(Mac 上是 `⌘ + K`),输入 `Copy account ID`,回车;
- **Domains** → `impf.ai` → **Overview**,页面靠下的 **API** 区。

Account ID 是 32 位十六进制字符串(数字与字母 a–f)。它不算机密,但也不必公开。

### 第 3 步　把两个值存为仓库 Secrets

1. 打开 <https://github.com/psknlr/ziweidoushu/settings/secrets/actions>
   (仓库 → **Settings** → **Secrets and variables** → **Actions**)。
2. 在 **Secrets** 标签下点 **New repository secret**。
3. **Name** 填 `CLOUDFLARE_API_TOKEN`(全大写,一字不差),**Secret** 粘贴令牌,点 **Add secret**。
4. 再点一次 **New repository secret**。**Name** 填 `CLOUDFLARE_ACCOUNT_ID`,**Secret** 粘贴 Account ID,
   点 **Add secret**。
5. 完成后,**Repository secrets** 列表里应有这两项,只显示名称和更新时间。值不会再显示,这是正常的。

注意它们必须是 *Repository secrets*:不是 Variables,不是 Environment secrets,也不是 Dependabot 或 Codespaces
的 Secrets。值的前后如果多粘了空格或换行,就会出错。

### 第 4 步　确认 `zixi` 这个名字没有被占用

1. Cloudflare 控制台 → `impf.ai` → **DNS** → **Records**。
2. 在搜索框输入 `zixi`。
3. 列表里**不能有**名为 `zixi` 的记录(A、AAAA 或 CNAME)。如果以前建过,先删除。

第一次部署会自己创建 DNS 记录和证书。名字上已有你自己建的记录时,Cloudflare 会拒绝。

### 第 5 步　运行部署

1. 打开 <https://github.com/psknlr/ziweidoushu/actions/workflows/deploy-zixi.yml>。
2. 点右侧 **Run workflow**,分支保持 `main`,再点绿色的 **Run workflow**。
3. 几秒钟后列表顶部出现一条新的运行记录。点进去,再点作业 **deploy**。
4. 等待。平时一次运行大约两分钟。**第一次**可能长达十五分钟:Cloudflare 要创建 DNS 记录和证书,
   脚本会等网站开始响应(最多十分钟)。
5. 出现绿色对勾表示已部署并检查通过。展开 **Deploy the Worker (zixi.impf.ai)…** 这一步,
   日志里应能看到这四行:

   ```
   sign-in: taochronos-console
   https://zixi.impf.ai: the page, its headers and its service worker served by Cloudflare
   https://zixi.impf.ai: sign-in through the console, which accepts this origin
   https://zixi.impf.ai: conversation history is kept for signed-in people (it asks for a sign-in)
   ```

   对话历史所需的东西也由部署自动创建:一个名为 `UserHistory` 的 Durable Object 类(每人一个 SQLite 数据库)
   和一条限速规则。两者都不需要在控制台里做任何设置。

6. 打开 <https://zixi.impf.ai>,应用已经在线。

这一步里的黄色警告不会中断部署。每条警告对应一个还没完成的步骤:

| 警告 | 含义 | 怎么办 |
|---|---|---|
| `ZiXi is not deployed until the repository secrets … are set` | 工作流没有同时找到两个 Secret | 第 3 步:核对名称,并确认是 Repository secrets |
| `no sign-in on zixi.impf.ai: the account's console Worker (taochronos-console) is not there or the token may not read it (the API answered …)` | 网站已上线,但没有登录功能。`404`:这个账户里没有账户控制台 Worker;`401` 或 `403`:令牌或 Account ID 不对 | 改正 Secret,或先部署 TaoChronos 的账户控制台,然后重新运行工作流 |
| `the console does not accept https://zixi.impf.ai as an origin yet` | 在 TaoChronos 把本站加入名单之前,登录会被拒绝 | [第二部分](#第二部分让-taochronos-接受这个网站)第 1 步 |

此后,每次推送到 `main` 都会自动部署。

---

## 第二部分:让 TaoChronos 接受这个网站

TaoChronos 有四份名单,记录它为哪些网站服务。不在名单上的网站可以显示页面,但没有人能登录,也得不到模型的回答。

| 关卡 | 保护什么 | 名单 | 改动如何生效 |
|---|---|---|---|
| 账户控制台 | 登录 | `cloud/console/wrangler.toml` 的 `CONSOLE_ORIGIN` | 自动:改动进入 `main` 后,工作流 **platform** 运行 |
| 中转(relay) | 模型调用 | `relay/wrangler.toml` 的 `ALLOWED_ORIGINS` | 自动:改动进入 `main` 后,工作流 **relay** 运行 |
| Cloudflare 边缘规则 | 模型调用(在到达中转之前) | `security/rules.yaml` 的 `origins` | **手动**:工作流 **security**,action 选 `apply`(第 2 步) |
| Turnstile 组件 | 登录时的人机验证 | 主机名列表,在 Cloudflare 控制台 | **手动**,在控制台操作(第 3 步) |

### 第 1 步　仓库里的改动

这一步已经完成:[psknlr/TaoChronos#124](https://github.com/psknlr/TaoChronos/pull/124) 把
`https://zixi.impf.ai` 加进了前三份名单,并已合并进 `main`。合并触发了工作流 **platform** 与 **relay**,
它们带着新名单重新部署账户控制台和中转。

确认方法:打开 <https://github.com/psknlr/TaoChronos/actions>,查看 **platform** 与 **relay**
最近一次运行,两者都应为绿色。也可以直接问账户控制台:

```bash
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' -d '{}' https://console.impf.ai/auth/pass
```

回答 `{"error":"session",…} 401` 表示控制台已接受本站(它只是说当前没有人登录)。
回答 `{"error":"origin"} 403` 表示新名单还没部署:去看 **platform** 的运行记录。

### 第 2 步　应用边缘规则

推送不会改动 Cloudflare 的边缘规则,只有你明确要求时才会写入。

1. 打开 <https://github.com/psknlr/TaoChronos/actions/workflows/security.yml>。
2. 点 **Run workflow**,分支 `main`,**action** 选 `plan`,点 **Run workflow**。
   `plan` 只读,不写入任何东西,只列出 `apply` 会改什么。
3. 打开这次运行 → 作业 **edge** → 以 *The rules as code against the zone* 开头的那一步。
   应该只有一条规则发生变化,就是规定哪些网站可以调用模型的那一条:

   ```
   ~ tc-relay-origin: changed (expression)
   ```

   末尾是 `nothing written (plan); run with apply to write`。如果列出了你不认识的改动,先看清楚再继续:
   `apply` 会写入 plan 列出的全部内容。
4. 再点一次 **Run workflow**,这次 **action** 选 `apply`。日志里各项规则以 `written` 结尾。

这个工作流需要 TaoChronos 仓库的 Secret `CLOUDFLARE_SECURITY_TOKEN`。以前应用过规则的话,它已经在了。
如果运行失败并提示 *“the repository secret CLOUDFLARE_SECURITY_TOKEN is not set”*,请按 TaoChronos 的
`security/README.md` 设置;它与第一部分的部署令牌不是同一个。

完成这一步之前,已登录的用户在 zixi.impf.ai 提问会看到 *“无法连接 TaoChronos 模型服务”*:
Cloudflare 在请求到达中转之前就把它拦下了。

### 第 3 步　把主机名加入 Turnstile

Turnstile 是登录时显示的人机验证。一个组件只在它列表里的主机名上生效。

1. Cloudflare 控制台 → 左侧 **Turnstile**。
2. 选中账户控制台使用的那个组件。它的 **Sitekey** 就是
   <https://console.impf.ai/auth/config> 里 `turnstile` 的值。
3. 打开 **Settings**,找到 **Hostname Management**。
4. 看列表:
   - 如果里面有 `impf.ai`,就不用做任何事:一个主机名自动覆盖它的全部子域名。
   - 如果只有更长的名字(`console.impf.ai`、`chat.impf.ai`),点 **Add Hostnames**,输入
     `zixi.impf.ai`(不带 `https://`,不带路径),点 **Add**。

改动立即生效。完成之前,zixi.impf.ai 上谁也无法登录:登录表单里的人机验证框显示
*“Unable to connect to website”*(无法连接网站),表单提示 *“本站的人机验证还没有配置好(Turnstile 错误
110200:组件的主机名列表里没有本站)”*,浏览器控制台显示 `[Cloudflare Turnstile] Error: 110200`。

---

## 第三部分:测试

1. 运行本文开头的检查脚本。第 1 到第 4 项和第 6 项应显示 `done`。
2. 用无痕窗口打开 <https://zixi.impf.ai>(这样不会带着以前的状态)。
3. 进入「**我**」。「**账户**」卡片提供登录。用你的 TaoChronos 账户登录:密码、邮箱验证码或通行密钥均可。
   登录后卡片显示 *“已用 TaoChronos 账户登录”* 和 *“紫析使用 TaoChronos · Tao-R1 作答”*。
   不需要再设置什么:在这个网站上,「我」→「设置」里没有「AI 通道」一栏,Tao-R1 是唯一的模型。
4. 进入「**对话**」,提一个问题。第一次提问时,紫析会问 *“把对话历史保存到你的账户中?”*。选
   **保存到账户**(另一个选项 **不上传:只留在本设备** 同样会把问题发出去,只是什么都不上传)。
   回答应逐字出现;几秒钟后,对话列表底部显示 *“已与账户同步”*。
5. 再开一个无痕窗口或换一个浏览器打开网站,用同一个账户登录,在对话列表里选 **保存到账户**。
   第 4 步的那段对话会出现在这里。
6. 「我」→「设置」→「**对话历史**」里有同一个选择(一个开关)、**立即同步** 和 **从账户中删除历史**。
7. 在「我」→「账户」点 **退出登录**。卡片重新提供登录。
8. 在手机上:打开网站,添加到主屏幕(浏览器的“安装应用”或“添加到主屏幕”)。它会像 App 一样打开,
   除模型回答之外都可以离线使用。

不用脚本、手动做同样的检查:

```bash
curl -sI https://zixi.impf.ai/ | grep -iE '^(HTTP|server|content-security-policy)'
```

```bash
curl -s -w ' %{http_code}\n' https://zixi.impf.ai/auth/me
```

```bash
curl -s -w ' %{http_code}\n' -X POST -H 'Origin: https://zixi.impf.ai' -H 'Content-Type: application/json' -d '{}' https://chat-api.impf.ai/v1/chat/completions
```

第一条显示 `HTTP/2 200`、`server: cloudflare` 和一行 `content-security-policy`。第二条回答
`{"error":"session",…} 401`:已连到账户控制台,当前没有人登录。第三条回答
`{"error":{…,"type":"sign_in"}} 401`:边缘规则与中转都接受本站,并要求登录。更多检查见
[`cloud/zixi/README.md`](../cloud/zixi/README.md)。

---

## 第四部分:日常维护

### 更新网站

把改动合并进 `main`。**Deploy ZiXi** 会自动运行,几分钟后新版本上线。
正开着网站的用户会看到“有新版本”的提示,由他们自己决定何时切换。

手动部署:Actions → **Deploy ZiXi** → **Run workflow**。手动运行会把你选的分支部署到**正式网站**,
所以除非确实要发布别的分支,否则保持 `main`。

### 回到较早的版本

Cloudflare 控制台 → **Workers & Pages** → `zixi` → **Deployments** → 较早版本右侧的三个点 → **Rollback**。
几秒钟内生效。下一次从 `main` 部署会再次覆盖它,所以还要在仓库里撤销那次改动。

### 更换令牌

新建令牌(第一部分第 1 步)→ 更新 Secret `CLOUDFLARE_API_TOKEN`(点名称旁的铅笔)→ 运行 **Deploy ZiXi**
→ 变绿之后,到 Cloudflare 删除旧令牌。

### 下线网站

Cloudflare 控制台 → **Workers & Pages** → `zixi` → **Settings** → **Domains & Routes** → 移除
`zixi.impf.ai`。网站随即停止响应。为了不让它在下一次推送时又被部署,还要删除两个仓库 Secret,或删除工作流文件。

### 费用

Cloudflare 对 Worker 静态文件的请求不收费,而紫析的请求几乎全是这一类。只有登录请求(`/auth/…`)、
`/index.html` 和已登录用户的历史同步(`/api/me/…`)会运行 Worker,计入套餐的请求额度。每次历史同步还会运行
该用户的 Durable Object,保存的历史占用 Durable Object 存储;两者都计入套餐对 Durable Objects 的额度。
每个账户的历史上限为 2,000 段对话、64 MiB,单段对话上限为 2 MiB。

### 用户的对话历史存在哪里

存在 Worker `zixi` 的 Durable Object 类 `UserHistory` 里(Cloudflare 控制台 → **Workers & Pages** → `zixi`
→ **Durable Objects**):每人一个对象,以其账户 id 命名,各有一个独立的 SQLite 数据库。里面是用户选择保存的
对话(提问、回答与思考过程,以及随提问附带的命盘或方案信息);被删除的对话只留下它的 id 和删除时间,
保留 180 天,好让用户的其他设备也把它删掉。它不是端到端加密的:管理这个 Cloudflare 账户的人可以读取。
用户在「我」→「设置」→ **从账户中删除历史** 处删除。注销 TaoChronos 账户并不会删除它:紫析不会收到
注销的通知,因此应先在紫析里删除历史。移除这个 Worker 或它的 Durable Object 类,会删除所有人的历史。

### 保持不变的部分

- **GitHub Pages**(<https://psknlr.github.io/ziweidoushu/>)由它自己的工作流 **Deploy Pages** 在每次推送到
  `main` 时部署。那一份没有账户功能,也不会要求登录。
  GitHub 的 Pages 服务有时会在创建部署几秒后直接拒绝,提示 *“Deployment failed, try again later”*。
  这不是构建的问题。工作流会自动重试,最多三次。三次都失败时,打开那次运行,点 **Re-run failed jobs**。
  过了几小时仍然失败:仓库 → **Settings** → **Pages** → **Build and deployment** → 把 **Source** 改成
  *Deploy from a branch*,再改回 *GitHub Actions*,然后重新运行。还不行的话,把失败运行的地址发给 GitHub Support。
- **Android 与 iOS 应用**照常构建。它们无法登录 TaoChronos,所以使用用户在「我 → 设置」里配置的模型接口。
  只有 zixi.impf.ai 用 Tao-R1 作答,那里没有这些设置。

---

## 出了问题怎么办

工作流 **Deploy ZiXi** 里:

| 现象 | 原因 | 处理 |
|---|---|---|
| 运行是绿色的,摘要写着 *ZiXi was built, not deployed* | 两个 Secret 至少缺一个 | 第一部分第 3 步 |
| 部署步骤失败,报错提到 authentication、authorization 或 permission | 令牌不对、已过期,或缺少权限或资源范围;或 Account ID 属于另一个账户 | 按模板重建令牌,账户与 `impf.ai` 都要选上(第一部分第 1 步);核对 Account ID |
| `zixi.impf.ai already has a DNS record of the account's own…` | 部署之前已经有名为 `zixi` 的记录 | 删除该记录(第一部分第 4 步),重新运行工作流。Worker 已经上传,只差域名 |
| `https://zixi.impf.ai is not served by Cloudflare after 10 minutes` | DNS 记录或证书还没准备好 | Cloudflare → `impf.ai` → **SSL/TLS** → **Edge Certificates**:等 `zixi.impf.ai` 的证书变为 Active,再重新运行工作流 |
| `the page carries no Content-Security-Policy` 或 `… answers 307, not 200` | 部署不完整 | 重新运行工作流;反复出现时见 `cloud/zixi/README.md` |

网站上:

| 现象 | 原因 | 处理 |
|---|---|---|
| 浏览器找不到 zixi.impf.ai | 还没部署,或 DNS 记录才建了几分钟 | 第一部分;然后等几分钟 |
| 「我 → 账户」显示 *“这一份紫析没有账户功能”* 或 *“这个网站没有账户。”* | 部署时没有绑定账户控制台 | 重新运行 **Deploy ZiXi**,看以 `no sign-in` 开头的警告 |
| *“本站点尚未获准使用 TaoChronos 账户。”* | 账户控制台的名单里没有本站 | 第二部分第 1 步:**platform** 的运行记录 |
| 人机验证框显示 *“Unable to connect to website”*,表单提示 *“本站的人机验证还没有配置好(Turnstile 错误 110200……)”* | Turnstile 组件的列表里没有这个主机名 | 第二部分第 3 步 |
| *“本站的人机验证配置有误(Turnstile 错误 110100 / 110110 / 4000xx)”* | 账户控制台的 site key 不对,或组件已被删除 | TaoChronos:账户控制台的 `TURNSTILE_SITE_KEY`,以及 Cloudflare 控制台里的组件 |
| 人机验证已经打勾,仍提示 *“人机验证没有通过”* | 账户控制台拒绝了这个令牌:被用了两次,或组件的密钥与 site key 不配套 | 刷新后只登录一次;仍然如此时,检查 TaoChronos 的 Turnstile 密钥 |
| 对话页显示 *“登录后即可开始”* | 还没有登录:本站只用 Tao-R1 作答,需要账户 | 到「我」登录 |
| 控制台出现 *“Refused to load the script … cloudflareinsights.com/beacon.min.js”* | Cloudflare 的 Web Analytics 注入了一段本站策略不允许的脚本 | 不用处理,访客不受影响。想去掉这一行,可在 Cloudflare 控制台对这个主机名关闭 Web Analytics |
| *“人机验证加载失败”* | 内容拦截器或网络挡住了 Turnstile | 对本站关闭拦截器后刷新 |
| 已登录,但对话提示 *“TaoChronos 返回 403……”* | 中转的名单里没有本站,或(Worker 没有 `RELAY` 绑定时)边缘规则还没应用 | 第二部分第 1 步里 **relay** 的运行记录;再看第 2 步 |
| 已登录,但每次提问都提示 *“TaoChronos 返回 503。”* | Worker 没能从账户控制台取得中转的通行证(控制台的名单里没有本站,或控制台出错) | 第二部分第 1 步:**platform** 的运行记录;再看 Cloudflare → `zixi` → **Logs**(`pass`) |
| 对话提示 *“今天的 3 次提问已用完……”* | 每日提问次数已用完,北京时间 0 点恢复 | 不需要处理。每邀请一位新用户注册,本月每天多 2 次(「我」→「邀请好友」);TaoChronos 超级 VIP 不限次数 |
| 「我」里还显示今天有剩余次数,但提问被拒,提示 *“TaoChronos 返回 429”* | Worker 走的是中转的默认入口,TaoChronos 自己每天 3 次的计数叠加在紫析的计数之上(部署日志写着 *“questions: taochronos-relay by its default entry”*) | 等 TaoChronos 的 **relay** 部署完成后,再运行一次 **Deploy ZiXi**:日志会改为 *“its entry for ZiXi”* |
| 回答只显示了思考过程,随后提示 *“模型把这次回复的输出额度都用在了思考上,没有写出正文。”* | Tao-R1 的思考也计入单次回复的输出上限;这一次连同重新请求都把额度用完了 | 点「重试」;问题更短、更具体时,留给回答的空间会更多 |
| 已登录,但「对话」和「我」→「设置」里都没有提到对话历史 | 部署时没有接上账户控制台,或者线上还是旧版本 | 运行 **Deploy ZiXi**;检查脚本的第 6 项会说明是哪一种 |
| 对话历史提示 *“暂时无法连接账户中的历史,稍后会重试。”* | Worker、账户控制台或该用户的历史存储没有应答 | 会自动重试;一直如此时看 Cloudflare → **Workers & Pages** → `zixi` → **Logs** |
| 对话历史提示 *“账户中的历史已满”* | 已保存 2,000 段对话或 64 MiB | 删除一些对话;这期间设备上的内容不受影响 |
| 一段对话在一台设备上有,另一台上没有 | 另一台设备选择了不上传、还没同步,或已经存满(每台设备显示最近的 200 段) | 「我」→「设置」→「对话历史」:先看开关,再点 **立即同步** |
| 对话历史提示 *“这台设备的时钟快了一天以上”* | 设备的日期或时间不对,账户因此拒收它给出的时间 | 校正设备的日期和时间;设备上的内容不受影响,下次同步会把等待中的内容发出 |
| 「从账户中删除历史」提示 *“账户没有确认删除”* | 请求已发出但没有收到应答(连接中断),因此无法确定账户是否已清空 | 网络恢复后再点一次;这期间设备保留自己的那一份,并保持停止同步 |
| 对话历史提示 *“这个浏览器的存储空间已满”* | 浏览器留给本站的空间已用完,你的选择(或「这台设备停止同步」这条记录)没能保存 | 删除这台设备上的几段对话;一有空间,选择会自动保存,「从账户中删除历史」也可以再点一次(之前没有删除任何内容) |
| 已删除的对话又出现了 | 删除时没有登录,或当时登录的是另一个账户:这样的删除只在那台设备上生效 | 用这份历史所属的账户登录后再删除 |
| 部署之后仍显示旧版本 | 已安装的应用在你确认更新之前保留旧文件 | 点更新提示,或关闭后重新打开应用 |

以上都不符合时,运行检查脚本,并查看最近一次 **Deploy ZiXi** 的日志:两者都会指出缺的是哪一步。
