# 丑东西，借过一下

先运行 `python3 build.py`，再用 Safari 或 Chrome 打开 `dist/birthday-preview.html`。这是完整的单文件生日卡，可离线使用。若聊天软件只显示源码，请先保存到本地，再用浏览器打开。

戳一下丑东西，对话会自动推进。再点一下可跳过对话。点 Sweetie 或蛋糕再次放礼花，重播回到开场。默认静音，右上角可打开庆生提示音。支持键盘和系统减少动态效果偏好。

## 本地开发

打开 `index.html` 或运行 `npm run dev`。无需安装前端依赖。

- `PLAN.md` 记录两幕的构思与时间安排。
- `config.js` 设置丑东西的两句回应。
- `assets/plush.webp` 固定展示左侧背影，`assets/sweetie.webp` 固定展示右侧猫咪贴纸。
- `styles.css` 控制舞台布景和转场，`app.js` 控制对话、礼花、音效及重播。

运行 `npm run check` 检查脚本语法，运行 `python3 build.py` 重新打包独立页面和 `dist/sweetie-source.zip`。构建只依赖 Python 标准库。

## 礼物彩蛋

生日祝福后点「还有一份礼物」。确认后只展示选中的礼物，可以重新挑选或回到贺卡。静态版和离线版只在当前页面展示选择。部署服务端后，寿星可以自愿填写收件信息，也可以选「下次再说」。网页不会自动下单或发短信。

商品图用作礼物示意，具体品牌和规格以两人商量为准。图片出处为[山姆烤鸡腿商品页](https://tao.hooos.com/goods_dBkDMXPSZtyQPQxTjD8cet3-OpRwwaFZR5XXVMDC8.html)、[HRYOUP 苹果干](https://www.umall.com.au/products/hryoup-dried-apple-slices-560g)和[无印良品睡眠喷雾](https://www.yami.com/en/p/fragrance-mist-sleeping-blend-0-95-fl-oz/1028427761)。

## 可选的寄送功能

同一个 Worker 提供公开贺卡与仅限所有者访问的收件箱。静态版不展示寄送表单。仓库不含运行密钥、收件数据或账号配置。

1. 运行 `python3 build.py` 和 `python3 server/build.py`，生成 `dist/card.mjs`。使用 Node.js 24 运行 `node server/test.mjs` 做本地集成测试。
2. 绑定 D1 数据库 `DB`，部署前应用 `drizzle/0000_deliveries.sql`。配置两项服务端机密 `INBOX_TOKEN` 和 `DATA_KEY`。分别独立生成 32 个随机字节，以十六进制表示，用于请求限流标识和数据加密。
3. 通过服务端机密 `INBOX_OWNER` 指定站点所有者的登录邮箱（小写）。仅在宿主验证身份并安全注入 `oai-authenticated-user-id` 和 `oai-authenticated-user-email` 时启用收件箱。若自行托管，先接入等效的身份校验并确保外部请求不能伪造身份头。后台路径为 `/admin`。
4. 仅在确认提交时发送礼物选项、取件称呼、手机号和驿站地址。数据库保存加密内容和限流所需的临时来源标识。寄出后请在收件箱删除记录。超过 14 天的记录在下次有效提交或读取时清理。更换数据密钥前先处理未完成的记录。
