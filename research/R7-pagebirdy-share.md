# R7 — PageBirdy 分享通道的接入方式与边界

> 调研对象：`01_Projects/pagebirdy-lite`（对外 `pagebirdy.com`，下称 **PB-Lite**）与
> `01_Projects/pagebirdy`（对外 **TREELUMA Page**，`page.treeluma.com`，下称 **TREELUMA**）。
> 消费方：DSH 插件 `dsh-session-menu` 的「导出会话 → 一键分享」。
> 结论全部来自**只读**源码与文档，**没有向任何服务上传过内容**。
>
> 路径约定：本文的 `文件:行号` 均相对于本工作区 `01_Projects/`，例如
> `pagebirdy-lite/server/index.js:792` 即 `/Users/leon/Z_AI_WorkSpace/01_Projects/pagebirdy-lite/server/index.js:792`；
> `dsh-session-menu/client.js` 即本插件仓库的同名文件。

---

## 一、结论摘要

1. **上传接口是 `POST /api/pages`**，应用域 `pagebirdy.com`；请求体就是**原始 HTML 字节**（`Content-Type: text/html`），
   成功 `201` 返回 `{ id, url, expiresAt, deleteToken }`，分享链接 = `${PB_CONTENT_ORIGIN}/p/${id}`（生产即 `https://u.pagebirdy.com/p/<id>`）。
   证据：`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:211-215`（接口表）、`pagebirdy-lite/server/index.js:792-856`（实现）、
   `pagebirdy-lite/deploy/pagebirdy.env.example:4-5`（`PB_APP_ORIGIN=https://pagebirdy.com` / `PB_CONTENT_ORIGIN=https://u.pagebirdy.com`）。

2. **服务端没有任何鉴权**：无 API key、无账号、无 cookie。谁都能传，服务端只按 IP 限流。
   证据：`pagebirdy-lite/README.md:14`（「没有注册、没有登录、没有账号」）、
   `pagebirdy-lite/server/index.js:792-856`（handler 里没有读任何凭据）。

3. **CORS：不允许浏览器直发 —— 且不是「可能被拦」，是预检必然失败。**
   PB-Lite 的依赖只有 4 个，没有 `@fastify/cors`（`pagebirdy-lite/package.json` 的 `dependencies`：
   `@fastify/rate-limit`、`@fastify/static`、`better-sqlite3`、`fastify`），全仓库（含 `deploy/Caddyfile`、
   `deploy/coolify-compose.yaml`）没有任何 `Access-Control-Allow-*` 响应头。
   而上传请求**必然**带自定义头 `x-file-name`（`pagebirdy-lite/public/index.html:2425`），
   `Content-Type: text/html` 也不在 CORS 安全列表内 → 浏览器必发预检 `OPTIONS /api/pages`；
   该路由未注册，落到 `app.setNotFoundHandler` 返回 `404 {error:"not_found"}` 且无 ACAO
   （`pagebirdy-lite/server/index.js:1577-1583`）→ **预检失败，真实 POST 根本不会发出**。

4. **因此可行路线只有一条：宿主半（Node 侧）代发。** Node 没有同源策略；宿主半不需要用户凭据，
   但**必须由用户明确同意**（见风险 §四.1）。客户端半的 `fetch` 直发在 PB-Lite 这条通道上是死路。

5. **24 小时到期 ≠ 内容立刻消失。** 到期只在读取时判定并打 `dead_at` 标记，内容按
   「已失效 7 天 → 回收站 30 天 → 物理清除」保留（`pagebirdy-lite/docs/RETENTION_AND_METRICS.md:30-36`，
   实现见 `pagebirdy-lite/server/index.js:1396-1401` 的注释与 `server/index.js:1944-1955` 之后的三段 sweep）。
   对外表现：**到期 410、用户主动删 404**（`pagebirdy-lite/server/index.js:1358-1366`）。
   续期/恢复的入口只在 Ops 后台（`/_ops/api/pages/:id/expiry|revive`，`docs/TECH_ARCHITECTURE.md:233-234`），
   插件拿不到 —— 对插件而言「24 小时」是硬期限。

6. **「上传记录只存在浏览器 localStorage」对插件的含义**：`deleteToken` 服务端只存 sha256
   （`pagebirdy-lite/server/index.js:837`、`docs/TECH_ARCHITECTURE.md:419`），
   丢了就**永久失去删除能力**（`DELETE /api/pages/:id` 靠 `X-Delete-Token` 鉴权，`server/index.js:1409-1414`）。
   所以插件若要走分享，`deleteToken` 必须由插件自己持久化（宿主半落盘比浏览器 localStorage 稳），
   否则用户会得到一堆「管不了的公开链接」。

7. **TREELUMA Page 不适合当「长期分享」通道。** 它没有面向第三方的开放 API：
   `POST /api/pages` 需要 OIDC 会话 cookie（`pagebirdy/server/src/index.ts:441-452`），
   并且 `requireUser` 在 `oidc` 模式下**对一切非 GET/HEAD/OPTIONS 请求强制校验 `Origin` 必须等于
   `page.treeluma.com`**，否则 `403 UNTRUSTED_REQUEST_ORIGIN`（`pagebirdy/server/src/index.ts:433-440`）。
   它是编辑器产品（草稿 → 版本 → 发布），不是「传个 HTML 换条链接」的服务；
   发布还要过 `scanHtml` 且 fail-closed（`pagebirdy/server/src/index.ts:1599-1605`），并扣点数
   （`createPage: 5` 点，`pagebirdy/server/src/points.ts:48-49`）。要接它，只能让用户自己在浏览器里粘贴 —— 那就不叫「一键分享」了。

8. **最大风险是隐私，不是技术。** 导出文档里**含有本机绝对路径** `meta.cwd`
   （`dsh-session-menu/client.js:2294`）与全部工具输出/代码，公开链接 = 对外泄露。
   插件必须在分享前显式确认；PB-Lite 唯一的轻量缓解是 4 位访问密码
   （`POST /api/pages/:id/access`，`pagebirdy-lite/server/index.js:1428-1452`），但**密码强度只有 4 位字母数字**，
   且服务端**不按内容拦截**（`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:336-337`）。

9. **2 MB 是字节上限，长会话必然超限。** 导出是纯文本 HTML，中文 UTF-8 下约 3 字节/字符 → 约 70 万汉字就顶格。
   本机会话日志（zstd 压缩态）实测 0.9 MB – 8.2 MB（`~/.dsh/sessions/**/session.v4.jsonl.zstd`），
   解压后只会更大。**插件上传前必须按 `TextEncoder().encode(content).byteLength` 量字节**；
   注意现有 `characters` 字段是 UTF-16 长度（`dsh-session-menu/client.js:2459` 用 `content.length`），**不等于字节数**。

10. 结论一句话：**「快分享」= 宿主半代发 `POST https://pagebirdy.com/api/pages`，24 小时硬过期，无鉴权无 CORS；
    「长期分享」在 TREELUMA 侧目前没有可编程入口。**

---

## 二、接口原文（PB-Lite）

### 2.1 路由表（原文照抄）

`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:207-223`：

```
应用域 `pagebirdy.com`：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | 单页应用，一个静态 HTML，无构建 |
| `POST` | `/api/pages` | body 是原始 HTML（`text/html`），返回 `{ id, url, expiresAt, deleteToken }` |
| `DELETE` | `/api/pages/:id` | header 带 `X-Delete-Token`，校验 hash 后删除 |

内容域 `u.pagebirdy.com`：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/p/:id` | 返回用户 HTML；不存在 `404`，已过期 `410` |
```

内容域是白名单门：只放行 `/p/*`、`/api/reports`、`/api/feedback`、`/brand/*`，其余一律 404
（`pagebirdy-lite/server/index.js:727-737`）。

### 2.2 上传约束（原文照抄）

`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:326-340`：

```
## 上传约束

**只有三条硬限制，全部与内容无关：**

- 单文件 ≤ 2 MB
- 只接受 `text/html`，只接受 `.html` / `.htm`
- 单 IP 每小时 20 次上传（`@fastify/rate-limit`，key 取 `CF-Connecting-IP`）

外加一道全局容量闸：库超过阈值（如 5 GB）时拒绝新上传并告警，防止小鸡被写满。

**不按内容拦截。** `<iframe>`、`<form>`、`<meta http-equiv="refresh">` 全部放行 ——
扫描依然跑，但结果只写进 `flags` 字段，用于在 Ops 后台里排序，不阻止上传。
```

常量落点：`MAX_BYTES = 2 * 1024 * 1024`（`pagebirdy-lite/server/index.js:25`）、
`TTL_MS = 24 * 60 * 60 * 1000`（`server/index.js:26`）、
`UPLOADS_PER_HOUR` 默认 20（`server/index.js:38`，可用 `PB_UPLOADS_PER_HOUR` 覆盖，生产是 `"20"`：
`deploy/coolify-compose.yaml:64`）；Fastify `bodyLimit: MAX_BYTES + 4096`（`server/index.js:689`）。

### 2.3 handler 原文（实现即契约）

`pagebirdy-lite/server/index.js:792-856`（节选，逐字）：

```js
app.post("/api/pages", {
  config: { rateLimit: { max: UPLOADS_PER_HOUR, timeWindow: "1 hour" } },
}, async (req, reply) => {
  const raw = req.body;
  if (!Buffer.isBuffer(raw) || raw.length === 0) {
    return reply.code(415).send({ error: "not_html" });
  }
  if (raw.length > MAX_BYTES) {
    return reply.code(413).send({ error: "too_big", limit: MAX_BYTES, size: raw.length });
  }
  const name = String(req.headers["x-file-name"] || "");
  if (name && !/\.html?$/i.test(name)) {
    return reply.code(415).send({ error: "not_html" });
  }
  ...
  return reply.code(201).send({
    id,
    url: `${CONTENT_ORIGIN}/p/${id}`,
    expiresAt: now + TTL_MS,
    deleteToken,
  });
});
```

要点逐条对应：

| 项 | 值 | 证据 |
| --- | --- | --- |
| method + path | `POST /api/pages` | `pagebirdy-lite/server/index.js:792` |
| Content-Type | 只收 `text/html`（也接受 `application/octet-stream`） | `pagebirdy-lite/server/index.js:710` |
| 请求体 | **原始 HTML 字节**，不是 JSON、不是 multipart | 同上 + `public/index.html:2420-2457`（`Uint8Array` 直发） |
| 可选头 `x-file-name` | 传了就必须匹配 `\.html?$`（前端会 `encodeURIComponent`） | `server/index.js:802-805`；`public/index.html:2425` |
| 可选头 `x-browser-id` / `x-browser-first` / `x-browser-today` | 只用于统计口径，**不影响上传成败** | `server/index.js:822-833` |
| 成功 | `201 { id, url, expiresAt, deleteToken }` | `server/index.js:850-855` |
| 大小超限 | `413 { error: "too_big", limit: 2097152, size: <bytes> }` | `server/index.js:799-801`；`bodyLimit` 触发时由 `setErrorHandler` 归一成同一形状，`server/index.js:1944-1948` |
| 类型不对 | `415 { error: "not_html" }` | `server/index.js:796-798`、`1949-1951` |
| 限流 | `429 { error: "rate_limited" }` + `Retry-After`（前端按该头提示分钟数） | `server/index.js:1952`；`public/index.html:2451-2454` |
| 容量闸 | `507 { error: "capacity" }` | `server/index.js:810-815` |
| 鉴权 | **无** | `server/index.js:792-856` 全程没读凭据 |
| 限流键 | `clientIp(req)`（`PB_TRUST_PROXY=1` 时取 `CF-Connecting-IP`） | `server/index.js:715-718`、`deploy/pagebirdy.env.example:7-8` |
| 未注册路径 | `404 { error: "not_found" }`，**无 CORS 头** | `server/index.js:1577-1583` |

补充：`POST /api/pages/status`（body `{ ids: [...] }`，最多 50 个）只回有效期，用来刷新本地那份历史快照
（`server/index.js:858-880`）；`DELETE /api/pages/:id` 要 `X-Delete-Token`，错令牌 `403 { error: "bad_token" }`，
成功 `204`（`server/index.js:1402-1417`）。**删除是软删**：标 `dead_reason='user'`，内容同样保留 7 天 + 30 天
（`server/index.js:1396-1401`）。

### 2.4 内容页响应头（原文照抄）

`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:389-396`：

```
Content-Type: text/html; charset=utf-8
Content-Security-Policy: form-action 'none'; frame-ancestors 'none'; base-uri 'none'
X-Robots-Tag: noindex, nofollow
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: public, max-age=60
```

`X-Robots-Tag: noindex, nofollow` 是隐私侧唯一的正面因素（不被搜索引擎收录）；
`Cache-Control: public, max-age=60` 意味着过期最多晚 60 秒生效（同文件 `:406-407`）。
另外该文档明确：**不做 sandbox、不限制 `script-src`**，用户 JS 必须能跑（`:403-404`）。

### 2.5 浏览器侧记账（原文照抄）

`pagebirdy-lite/docs/TECH_ARCHITECTURE.md:414-423`：

```
// key: pagebirdy.pages
[{ id, url, expiresAt, deleteToken }]
```

> `deleteToken` 是明文随机串，**只存在用户浏览器**，服务端只存它的 sha256。
> 要如实告诉用户的代价：**清了浏览器，链接还活着，只是你管不了它了。**

### 2.6 访问密码（PB-Lite 唯一的隐私开关）

`pagebirdy-lite/server/index.js:1421-1452`：`POST /api/pages/:id/access`，body `{ password: "k7q2" }` 上锁、
空密码解锁；同一套 `X-Delete-Token` 授权模型；密码**固定 4 位 `[a-z0-9]`**（`:1444`），
连错有 `10/小时` 限流（`server/index.js:1298`）。访客侧走 `/p/:id/unlock` 换 cookie
（`server/index.js:1276-1313`）。**这是插件能给用户的最实际的「别让链接被随手打开」手段，但强度不能当保密用。**

---

## 三、从 DSH 插件调用它的两条路线

前提约束（本仓库 `AGENTS.md:52`）：客户端半**只能 `require` 平台 seed 表里的 9 个包**，
其余依赖走 Cordis 服务注入；`fetch` 是浏览器全局、不算「引包」，所以**限制客户端路线的不是包表，而是 CORS**。

### 路线 A：客户端半 `fetch` 直发 —— ❌ 不可行（硬阻塞）

- PB-Lite **没有装 CORS 插件**（`pagebirdy-lite/package.json` 的 `dependencies` 只有 4 个，
  无 `@fastify/cors`；全仓库 grep `access-control` 只命中 `index.html` 里字体用的 `crossorigin` 属性）。
- 上传**必须**带 `x-file-name`（自定义头，`public/index.html:2425`）且 `Content-Type: text/html`
  （`public/index.html:2424`）—— 两者都使请求成为「非简单请求」，浏览器必发预检 `OPTIONS /api/pages`。
- 服务端对 `OPTIONS /api/pages` 没有路由 → `setNotFoundHandler` 返回 `404 {error:"not_found"}`，
  且**不附任何 `Access-Control-Allow-Origin`**（`server/index.js:1577-1583`）→ 预检失败，
  浏览器不会发出真实 POST。**没有绕法**：把 Content-Type 降级成 `text/plain` 可以躲开预检，
  但服务端的内容类型解析器只接受 `text/html` / `application/octet-stream`（`server/index.js:710`），
  会直接 `415 not_html`。
- 反向代理层也没有补救：`deploy/Caddyfile:32-35`、`:47` 只加了 HSTS / `X-Frame-Options`，
  `deploy/coolify-compose.yaml:140-143` 同样只有 HSTS 与 frame-options。
- 结论：**任何从 DSH Web GUI 页面（`http://127.0.0.1:60021`）发出的跨域 POST 都会死在预检上。**
  这条路不用再试。附注：DSH GUI 自身是否还设了 CSP（`connect-src`）本轮无法确认
  （直接 `curl` 该端口返回 401，看不到响应头）—— 但它已经不是决定性因素。

### 路线 B：宿主半（Node 侧）代发 —— ✅ 可行，推荐

- 宿主半是普通 Cordis/Node 插件，可直接用 `node:https` 或 Node 18+ 的全局 `fetch`；**没有同源策略**。
- 不需要用户凭据（服务端本来就无鉴权）；只需要用户点击确认。
- 上传用前面的契约即可，示意（**英文注释，仅示意，未执行过**）：

```js
// Host half: raw HTML bytes, no auth, no CORS involved.
const res = await fetch("https://pagebirdy.com/api/pages", {
  method: "POST",
  headers: { "content-type": "text/html", "x-file-name": "session.html" },
  body: Buffer.from(html, "utf8"),
  signal: AbortSignal.timeout(60_000),
});
// 201 -> { id, url, expiresAt, deleteToken }; 413 too_big; 415 not_html; 429 rate_limited; 507 capacity
```

- 体积：**在宿主半按字节量**（`Buffer.byteLength(html, "utf8")`），> 2 MB 就别发，直接告诉用户；
  客户端半的 `characters` 是 UTF-16 长度，会低估中文内容的字节数（`dsh-session-menu/client.js:2459`）。
- 超时：接口本身没有服务端超时约定；跨太平洋上传 2 MB 需要留足时间，建议 30–60 s abort，失败可重试一次。
- 限流：**20 次/小时/IP** 是按上传方的公网 IP 算的（`server/index.js:715-718`）——
  走宿主半还是走浏览器，出口 IP 都是用户这台机器，额度共享；团队内多人共用一个出口网络时会互相挤占。
- 凭据：**不需要**。`deleteToken` 是响应体给的、不是预置的；宿主半应把它落盘（例如 profile 目录下的一个 JSON），
  否则用户失去删除能力。
- 数据流：客户端半已经**手里就有完整 HTML 字符串**（`dsh-session-menu/client.js:2450` 的 `content`），
  经既有 Remote 通道传给宿主半即可；**注意 Remote 报文本身可能另有体积限制，本轮未验证（见 §五）**。

### 路线 C：不接 API，让用户手动粘贴 —— ⚠️ 兜底

PB-Lite 页面本身支持「直接粘贴 HTML 源码」（`pagebirdy-lite/README.md:11`）。
插件已经实现「复制 Markdown」（`dsh-session-menu/client.js:73`），照抄一个「复制 HTML 源码并打开 pagebirdy.com」
成本很低、零隐私争议，但用户要手动点上传 —— 与「一键分享」的预期不符，只适合做降级方案。

### 关于「长期分享」：TREELUMA Page —— ❌ 不适合

- 形态不对：它是受控 HTML 编辑器 + 版本 + 发布（`pagebirdy/README.md:3-4`），
  没有「上传单文件换链接」的入口；最接近的是 `POST /api/pages`，body 是
  `{ title, slug, draftHtml }` 的 JSON（`pagebirdy/server/src/index.ts:994-1000`），
  且创建后要再走 `/versions` → `/publish` 才会对外可见（`pagebirdy/server/src/index.ts:1576`）。
- 鉴权不合用：`requireUser` 在 `oidc` 模式下要求**非 GET 请求的 `Origin` 必须精确等于 `page.treeluma.com`**，
  否则 `403 UNTRUSTED_REQUEST_ORIGIN`（`pagebirdy/server/src/index.ts:433-440`），
  之后还要求有效的 OIDC 会话 cookie（`:441-452`）。**从 DSH 插件（无论客户端半还是宿主半）调用，
  要么被 403 挡掉，要么就得伪造 Origin 绕过 CSRF 防线 —— 后者不该做。**
- 成本与门槛：`createPage` 扣 5 点（`pagebirdy/server/src/points.ts:48-49`），
  需要 Platform Commerce 权益（`server/src/db.ts:624`）。
- 内容还会被拦：`scanHtml` 把 `script/iframe/object/embed/frame/frameset/applet/portal` 列为 blocked
  （`pagebirdy/server/src/scanner.ts:34-43`），`form` 进 review（`:45-47`），
  且**发布时按当前规则重扫、fail closed**（`pagebirdy/server/src/index.ts:1599-1605`）。
  当前导出（`dsh-session-menu/client.js:2303-2318`：只有 `<!doctype>`/`meta`/`title`/`style` + 转义文本，
  **无 `<script>`、无 `<iframe>`**）大概率能过扫描，但一旦导出格式里将来加了脚本就会被拒。
- 结论：**TREELUMA 侧没有可编程入口，本轮不应把它写进「一键分享」的实现范围。**
  若确实需要长期链接，正确做法是去 TREELUMA 仓库提需求（开放 personal access token + 明确的发布 API），
  而不是在插件里绕。

---

## 四、风险

1. **隐私（最高）**：导出内容含本机绝对路径 `meta.cwd`（`dsh-session-menu/client.js:2294`）、
   全部工具调用输出与代码（`client.js:2300` 把 tool 文本放进 `<code>`），一旦上传即**公开可访问**，
   且链接是 12 位 Crockford Base32 随机 id、60 bit 熵、不可枚举（`pagebirdy-lite/server/index.js:568-574`），
   但**可被任何拿到链接的人转发**。
   插件必须：分享前弹确认（明确写出「内容将公开在互联网上、24 小时后失效」）、
   提供「省略本机路径」选项、默认不勾选自动分享。PB-Lite 的 4 位密码（`server/index.js:1428-1452`）可作为可选缓解，
   但不能当作保密手段。
2. **体积**：2 MB 字节硬上限（`server/index.js:25`、`:799-801`）。本机会话日志压缩态已达 0.9–8.2 MB，
   长会话必然超限；**上传前必须按字节判**，超限时给可操作的提示（建议「只导最近 N 条」）。
3. **不可撤销窗口**：删除要 `deleteToken`（`server/index.js:1409-1414`），令牌丢失即无法删除；
   24 小时内链接受 `Cache-Control: public, max-age=60` 影响，撤下最多滞后 60 秒（`docs/TECH_ARCHITECTURE.md:406-407`）。
   过期后内容仍留 37 天（7 + 30，`docs/RETENTION_AND_METRICS.md:30-36`），
   期间 Ops 能看到快照（`docs/TECH_ARCHITECTURE.md:231`）——**「过期就没了」应如实表述为「对外打不开」。**
4. **无鉴权 + 无限流键归属 = 滥用与归因**：任何人不经认证就能往 `pagebirdy.com` 传任意 HTML；
   服务端**不按内容拦截**（`docs/TECH_ARCHITECTURE.md:336-337`），只打 `flags` 供后台排序。
   插件如果做成自动/静默上传，等于给这条通道加了一个批量出口；应保持「一次点击一次上传」且带确认。
5. **限流共享**：20 次/小时按出口 IP（`server/index.js:715-718`），与浏览器共用同一额度，
   CI/多人共用出口时会突然 429；插件需要把 429 的 `Retry-After` 如实转成「还要等 N 分钟」。
6. **域名可达性**：`pagebirdy.com` 是自有 VPS + Caddy + Let's Encrypt（`deploy/Caddyfile:1-47`），
   内容域 `u.pagebirdy.com` 同样直连 —— **没有 CDN 兜底时大陆网络质量未知，本轮未实测**（见 §五）。
   可达性失败在插件侧应表现为可重试的网络错误，而不是「分享成功但链接打不开」。
7. **合规**：内容为公开 UGC，PB-Lite 条款写明「可以随时让任何页面失效」并可删除违规内容
   （`pagebirdy-lite/public/terms.html:212`，另见 `:203` 的中文「公开链接」表述）。
   插件应在文案上避免承诺「私密分享」，并在 README 的已知限制里写明这是第三方公开托管。
8. **顺带发现（不属于本任务，未改任何代码）**：`pagebirdy-lite/server/index.js:1343` 有一行
   `console.log("[pv-debug]", ...)`，会把管理员预览令牌的 `sig`/`want` 打进服务端日志。
   建议由 PB-Lite 的所有者自行处理；本报告只做记录。

---

## 五、未知项 / 待验证

| # | 未知 | 为什么没结论 | 怎么验证 |
| --- | --- | --- | --- |
| 1 | DSH GUI 页面自身是否设置了限制跨域 `fetch` 的 CSP | 直接 `curl http://127.0.0.1:60021/` 返回 **401**，看不到 `index.html` 的响应头；在 `app.asar` 里 grep CSP 命中的多是 Electron/Chromium 内部字符串，不可靠 | 在已登录的页面 DevTools 里看 `document` 的 CSP，或拿一次真实失败请求的 console 报错 |
| 2 | DSH Remote（客户端 → 宿主半）单次报文的体积上限 | 未验证；2 MB 的 HTML 字符串经 Remote 传给宿主半可能被截断或拒绝 | 造一个 ~2 MB 的假 HTML 走 `callHost()` 往返一次，量实际到达字节数 |
| 3 | 宿主半的出网能力（是否有代理/防火墙约束） | 未在真实运行环境验证 | 宿主半加一个临时探针 Remote 方法请求 `https://pagebirdy.com/api/health` 之类的只读端点 |
| 4 | `pagebirdy.com` 在大陆网络的可达性与耗时 | 未实测，且不该由本调研触发真实上传 | 只读 `GET https://pagebirdy.com/` 计时（HEAD/GET 首页，不涉及上传） |
| 5 | PB-Lite 是否有计划开放「第三方上传」的正式 API（如带 API key / 更高配额） | `docs/NEXT_STEPS.md` 未提及对外开放接口；`README.md:27-28` 反而明确本阶段「刻意不做」更多功能 | 由 PB-Lite 所有者确认路线图 |
| 6 | TREELUMA 是否有面向个人的 token 化发布入口（脱离浏览器 cookie） | 源码里 `/internal/v1/*` 与 `Bearer` 只用于服务间（`pagebirdy/server/src/index.ts:1996-1998` 的 webhook 式校验），未见面向用户的 PAT | 读 `pagebirdy/docs/` 的身份/开放平台相关文档，或直接问所有者 |
| 7 | 上传 2 MB 时的真实端到端耗时（决定 abort 超时取值） | 会构成真实上传，本轮明确不做 | 上线后由插件自身度量，或所有者用测试文件自测 |
| 8 | `pagebirdy-lite` 的 `dist`/部署产物与 `server/` 源码是否严格一致 | 本次只读源码；生产跑的是 Coolify 上的容器镜像（`deploy/coolify-compose.yaml`） | 比对镜像内 `server/index.js` 与仓库版本 |

---

## 六、给实现的一句话建议（仅供参考，不属于本调研结论）

「一键分享」在 PB-Lite 这条通道上应当是：**客户端半收集 HTML 字符串 → 用户确认（含「公开 + 24 小时 + 含本机路径」提示）
→ 宿主半按字节校验（≤ 2 MB）后 `POST https://pagebirdy.com/api/pages` → 返回 `url` 复制到剪贴板，
`deleteToken` 落盘供「撤销分享」。** 客户端半的 `fetch` 直发路线不要实现（CORS 必挂）。
