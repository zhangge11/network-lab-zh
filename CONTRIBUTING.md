# 参与贡献

建议每次只改一个实验或一项学习功能。需要提交问题时，请提供实验编号、浏览器版本、参数、复现步骤、预期结果和实际结果。请隐藏真实地址、凭据、个人笔记和备份内容。

## 项目结构

| 文件 | 职责 |
| --- | --- |
| `src/template.html`、`src/style.css` | 页面结构、移动布局和配色 |
| `src/graphics.js`、`src/scene.js` | 设备 SVG、连接路径和动画 |
| `src/models.js`、`src/course.js` | 基础实验模型、课程和题库 |
| `src/advanced.js`、`src/observations.js` | 进阶模型、参数、题目和观察面板 |
| `src/widgets.js`、`src/terminal.js` | 交互组件、挑战和只读终端示例 |
| `src/study.js`、`src/state.js` | 排障、自测、笔记、导出和旧记录迁移 |
| `src/sync.js`、`src/state.js` | 文件授权、变更合并、同步状态和冲突选择 |
| `src/cloud.js`、`src/cloud-crypto.js`、`src/cloud-view.js` | 云同步队列、浏览器加密与配对界面 |
| `cloud/` | 同步服务、SQL 表结构、可选自托管说明 |
| `vendor/` | 内置二维码生成库和许可证 |
| `src/worker.js` | 同一网址离线打开、页面版本校验和缓存修复 |
| `src/app.js` | 播放控制、导航、对话框和事件 |
| `scripts/build.cjs` | 按模块顺序生成根目录的 `index.html` 和 `sw.js` |
| `tests/` | 模型和浏览器回归测试 |

修改 `src/` 后运行 `npm run build`，并提交更新后的 `index.html` 和 `sw.js`。不要直接改生成文件。为保证单文件离线使用，所有实验图形、字体和脚本都应来自页面内资源或系统字体。只有 HTTP(S) 页面会注册离线缓存脚本。不要把真实网络访问或命令执行接入教学终端。

## 必跑检查

```sh
npm run build
npm test
```

如涉及云端接口，请同时在 Node.js 22.13 或更高版本上运行 `npm run test:worker`，使用本机临时 SQLite 库检查空间隔离、条件更新、容量与删除。测试不需要线上令牌。云同步的浏览器回归使用隔离的内存端点，并拦截其他出站请求。请勿把实际配对码、二维码截图、完整请求体、云端记录或私有部署配置加入仓库。

开发机器已有 Playwright 时可以额外跑浏览器测试。没有安装时，可在独立开发环境中使用以下命令准备浏览器。安装开发工具需要联网，实验运行本身不需要联网。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:browser
```

实验测试使用脱机浏览器上下文。默认调用 Playwright 的 Chromium，也可将环境变量 `LAB_CHROME` 指向本机 Chrome 可执行文件。将 `LAB_EDGE` 指向 Edge 可执行文件可追加第二款浏览器。测试使用隔离的模拟学习记录，不要将真实进度文件加入仓库。

可用 `npm run test:sync` 单独测试同步。浏览器测试会临时使用本机回环地址提供静态文件，检查断网、缓存修复与标签页同步。在无界面浏览器中，测试替代系统文件选择框，通过浏览器私有文件系统的真实写入流、IndexedDB 及测试适配器验证两端同步。人工复核时请仅使用测试文件，按[配对步骤](docs/guide.md#自动同步)检查系统授权提示。

## 新实验约定

1. 为每个步骤提供标题、解释、报文或状态、模拟时长和拓扑路径。反向边使用减号前缀，连续边应首尾相接。
2. 明确模型假设，至少给出一个对照场景、一个可解释的失败场景和相应测试。确保界面不会把未来结果提前显示为已发生。
3. 检查键盘、窄屏、明暗配色、单步、重置、记录迁移和导出。更新课程数量或题目顺序时一并设计旧存档映射。
4. 提交前检查差异，避免个人路径、终端历史、浏览器配置、访问令牌、个人笔记和未获授权的素材。
