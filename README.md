# 丑东西，借过一下

## 部署到自己的服务器

使用 Node.js 24.2 或更高版本，无第三方依赖，无需 Python 构建。后端直接提供现有贺卡和收件箱。数据库为本机 SQLite，不会向其他站点同步记录。

在项目根目录运行以下命令。将示例域名换成实际 HTTPS 域名。仅本机调试时可以用 `npm run init`，默认地址为 `http://127.0.0.1:4173`。

```sh
npm run init -- https://gift.example.com
npm test
npm start
```

- 初始化只执行一次。生成的 `.env` 权限为 600，已有文件不会被覆盖。更改域名时编辑 `PUBLIC_ORIGIN` 后重启服务。
- 贺卡在 `/`，后台在 `/admin`。浏览器登录用户名为 `admin`，密码为服务器 `.env` 中的 `ADMIN_PASSWORD`。后台使用 HTTP Basic 身份验证，公网访问请只用 HTTPS。不要将密码放进 URL。
- 默认监听 `127.0.0.1:4173`。可在 `.env` 设置 `HOST`、`PORT` 及 `DATA_DIR`。用独立系统账号运行并用进程管理器守护 `npm start`。仅向公网开放 HTTPS 反向代理。
- 数据保存在 `data/gifts.sqlite`。备份数据库时请单独安全保存 `DATA_KEY`，丢失该密钥后无法恢复加密数据。`INBOX_TOKEN` 用于计算限流标识。切勿用静态服务器公开项目目录或上传 `.env` 与数据库。
- 仅在主动提交后记录所选礼物和收件信息。寄出后可在后台逐条删除。自托管版在启动、每小时、有效提交和读取时清理超过 14 天的记录。

### Nginx 示例

在对应域名的 HTTPS `server` 块内加入以下配置。代理覆盖客户端传入的 IP 头且后端仅允许受信代理访问时，可把 `TRUST_PROXY` 设为 `1`，否则保留默认值 `0`。自定义 HTTPS 端口需在 `PUBLIC_ORIGIN` 中保留端口号。

```nginx
location / {
    proxy_pass http://127.0.0.1:4173;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache off;
    client_max_body_size 4k;
}
```

### 后端接口

| 请求 | 说明 |
| --- | --- |
| `POST /api/deliveries` | 与贺卡同源的 JSON 提交。字段为 `id`（UUID v4）、`gift`（页面上的礼物名）、`recipient`、`phone` 和 `station`。成功返回 201，同一来源重试相同 ID 返回 200。 |
| `GET /admin/items` | 需要管理员身份，按时间倒序返回记录。 |
| `DELETE /admin/items/:id` | 需要管理员身份和同源请求，删除指定记录。 |

写入和删除均校验 `Origin` 与 `PUBLIC_ORIGIN`。同一来源 10 分钟最多新增 4 条，最多保留 100 条。访客无需登录，提交不代表身份已核实。

## 离线版

先运行 `python3 build.py`，再用 Safari 或 Chrome 打开 `dist/birthday-preview.html`。这是完整的单文件生日卡，可离线使用。若聊天软件只显示源码，请先保存到本地，再用浏览器打开。

戳一下丑东西，对话会自动推进。再点一下可跳过对话。点 Sweetie 或蛋糕再次放礼花，重播回到开场。默认静音，右上角可打开庆生提示音。支持键盘和系统减少动态效果偏好。

## 本地开发

打开 `index.html` 可预览静态版。运行 `npm start` 测试完整流程。

- `PLAN.md` 记录两幕的构思与时间安排。
- `config.js` 设置丑东西的两句回应。
- `assets/plush.webp` 固定展示左侧背影，`assets/sweetie.webp` 固定展示右侧猫咪贴纸。
- `styles.css` 控制舞台布景和转场，`app.js` 控制对话、礼花、音效及重播。

运行 `npm run check` 检查脚本语法，运行 `python3 build.py` 重新打包独立页面和 `dist/sweetie-source.zip`。构建只依赖 Python 标准库。

## 礼物彩蛋

生日祝福后点「还有一份礼物」。确认后只展示选中的礼物，可以重新挑选或回到贺卡。静态版和离线版只在当前页面展示选择。部署服务端后，寿星可以自愿填写收件信息，也可以选「下次再说」。网页不会自动下单或发短信。

商品图用作礼物示意，具体品牌和规格以两人商量为准。图片出处为[山姆烤鸡腿商品页](https://tao.hooos.com/goods_dBkDMXPSZtyQPQxTjD8cet3-OpRwwaFZR5XXVMDC8.html)、[HRYOUP 苹果干](https://www.umall.com.au/products/hryoup-dried-apple-slices-560g)和[无印良品睡眠喷雾](https://www.yami.com/en/p/fragrance-mist-sleeping-blend-0-95-fl-oz/1028427761)。

## 可选的 Cloudflare Worker 构建

同一个 Worker 提供公开贺卡与仅限所有者访问的收件箱。静态版不展示寄送表单。仓库不含运行密钥、收件数据或账号配置。

1. 运行 `python3 build.py` 和 `python3 server/build.py`，生成 `dist/card.mjs`。使用 Node.js 24 运行 `node server/test.mjs` 做本地集成测试。
2. 绑定 D1 数据库 `DB`，部署前应用 `drizzle/0000_deliveries.sql`。配置两项服务端机密 `INBOX_TOKEN` 和 `DATA_KEY`。分别独立生成 32 个随机字节，以十六进制表示，用于请求限流标识和数据加密。
3. 通过服务端机密 `INBOX_OWNER` 指定站点所有者的登录邮箱（小写）。仅在宿主验证身份并安全注入 `oai-authenticated-user-id` 和 `oai-authenticated-user-email` 时启用收件箱。普通服务器请使用上方 Node.js 入口，该入口独立校验管理员密码。后台路径为 `/admin`。
4. 仅在确认提交时发送礼物选项、取件称呼、手机号和驿站地址。数据库保存加密内容和限流所需的临时来源标识。寄出后请在收件箱删除记录。超过 14 天的记录在下次有效提交或读取时清理。更换数据密钥前先处理未完成的记录。
