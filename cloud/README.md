# 网络实验室云同步服务

前端在 [GitHub Pages](https://zhangge11.github.io/network-lab-zh/#cloud) 运行，下载的 HTML 也可配对。默认使用[网络实验室的同步服务](https://netlab-zh-sync.immensetrout16.chatgpt.site)。此目录提供同一份请求处理代码和数据库表结构。实验课本身不依赖此服务。

## 使用范围与费用

配对面向所有访客开放，个人学习无需注册账号、提供访问令牌或安装软件。如果只在本机学习，保持云同步关闭即可。网络中断、服务不可用或用量达到上限时，原有课程与本机记录仍可用。

当前托管于 ChatGPT Sites。按[官方费用与额度说明](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites)，托管免费期截至 2027 年 1 月 31 日，之后的政策和可用性以平台为准。不要将本服务作为唯一备份。自托管可参考 [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) 和 [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) 的限额。

## 数据与权限

- 云同步默认关闭。生成配对码、加密与解密都在浏览器本地完成。配对码由安全随机源生成，包含 32 个 Base32 字符，提供 160 位随机性。只在你信任的设备和浏览器配置上配对。
- 使用 Web Crypto 的 HKDF-SHA-256 从配对码分别派生访问凭据与 AES-256-GCM 密钥。每次加密使用新的 96 位随机 IV，版本号和格式标识作为附加认证数据。请求通过 HTTPS 发送。参考 [HKDF](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) 与 [AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams)。
- 二维码由内置的 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 生成，不调用远程制码服务。配对码放在网址片段中，页面读取后移除。相机、剪贴板或浏览器历史仍可能记录它。任何持码者均可读写及删除整个空间。没有账号找回或按设备撤销功能。
- 数据库每个空间只保存一份最新密文、访问凭据的摘要、版本、创建与修改时间。平台仍会处理请求时间、IP、请求大小等网络元数据。不要记录请求体。客户端传递的访问凭据可用于读写密文，应按密钥保护，切勿写入 URL、日志或错误报告。
- 浏览器在 IndexedDB 中保留用于重连的配对码，在本机存储中保留明文进度与同步基线。相同来源的脚本可能访问这些数据，部署时请使用可信且隔离的来源。不要把配对码、同步文件或进度备份放入仓库。明文笔记、JSON 备份和同步文件由学习者自行保管。
- 同步使用三方合并。已完成的题目、挑战和排障取并集，流程次数保留较大值。错题、上次课程与笔记参考上次共同版本。双方独立修改同一篇笔记时，分别保留两份，等待本人确认。云端版本冲突会重新读取再合并。失败后在页面可用时逐步延长重试间隔。
- 断开本机只在当前浏览器解除配对。删除云端空间要求二次确认并校验版本，其他设备不会自动重建已删除的空间。删除后本地记录仍在。删除数据库当前记录不代表托管平台的灾备副本同步消失。

## 接口与测试

`GET /api/v1/status` 返回服务名称和协议版本。`POST /api/v1/sync` 接收 JSON 文本，仅提供新建、读取单个空间、带版本号写入和带版本号删除。不会通过 API 返回空间列表。并发更新依赖 SQL 条件写入，旧版本返回 409。服务有请求大小、创建频率和空间数量上限。面向更多用户部署前，请按需要设置平台限流与容量监控。

在仓库根目录运行测试。服务端 SQL 测试使用 Node.js 22.13 或更新版本内置的 SQLite。浏览器测试需要 Playwright，使用模拟端点，不访问线上数据库。

```sh
npm test
npm run test:worker
npm run test:sync
```

## 可选的自托管

如果要使用自己的 Cloudflare Workers 与 D1，请先阅读 [D1 入门](https://developers.cloudflare.com/d1/get-started/) 和 [Wrangler D1 命令说明](https://developers.cloudflare.com/d1/wrangler-commands/)。以下步骤只对你新建的测试库执行，不要在已有正式库重复执行建表脚本。

1. 进入 `cloud/`，使用自己的 Cloudflare 账号登录并新建空数据库。

   ```sh
   npx wrangler login
   npx wrangler d1 create network-lab-sync
   ```

2. 复制 `wrangler.example.toml` 为 `wrangler.toml`，将数据库 ID 替换为刚创建的值，绑定名称保持 `DB`。把 `APP_ORIGIN` 改为自己的网页来源，只写协议和主机名，不带路径或末尾斜杠。将此文件保留在本地。
3. 核对账号、配置与数据库后，向新库应用一次表结构并部署。不要把任何 Cloudflare 凭据写进前端。

   ```sh
   npx wrangler d1 execute network-lab-sync --remote --file=./schema.sql
   npx wrangler deploy
   ```

4. 回到仓库根目录。将 `src/cloud.js` 的 `endpoint` 与 `src/template.html` 的 `connect-src` 同步改为新服务的完整 HTTPS 地址，保留 `/api/v1/sync`。将 `src/cloud-view.js` 的 `host` 改为自己部署的实验室网址，保留尾部斜杠。同步更新服务说明、前端链接和测试中的模拟地址。
5. 执行 `npm run build`，将生成的 `index.html` 和 `sw.js` 部署到受信任的 HTTPS 站点。请先用无私人内容的测试笔记验证两台设备的配对、离线修改、重连与删除。

### 已有用户迁移到新服务

先在旧服务确认所有设备都已同步，并处理笔记冲突。通过“学习记录”导出 JSON 备份，再断开原配对。在新服务的页面导入备份，或保留同一浏览器中已有的记录，重新创建空间。其余设备使用新的配对码连接。确认所有笔记和进度都已迁移后，再决定是否删除旧空间。新旧服务不会在后台彼此传递数据。
