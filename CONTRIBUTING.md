# 参与贡献

建议每次只改一个实验或一项学习功能。需要提交问题时，请提供实验编号、浏览器版本、参数、复现步骤、预期结果和实际结果。请隐藏真实地址、凭据、个人笔记和备份内容。

## 项目结构

| 文件 | 职责 |
| --- | --- |
| `src/template.html`、`src/style.css` | 页面结构、移动布局和配色 |
| `src/graphics.js`、`src/scene.js` | 设备 SVG、连接路径和动画 |
| `src/models.js`、`src/course.js` | 基础实验模型、课程和题库 |
| `src/advanced.js`、`src/observations.js` | 进阶模型、参数、题目和观察面板 |
| `src/widgets.js`、`src/terminal.js` | 交互组件、挑战执行与只读终端示例 |
| `src/study.js`、`src/state.js` | 排障、自测、笔记、导出和旧记录迁移 |
| `src/sync.js`、`src/state.js` | 文件授权、变更合并、同步状态和冲突选择 |
| `src/cloud.js`、`src/cloud-crypto.js`、`src/cloud-view.js` | 云同步队列、浏览器加密与配对界面 |
| `cloud/` | 同步服务、SQL 表结构、可选自托管说明 |
| `vendor/` | 内置二维码生成库和许可证 |
| `src/pwa.js`、`src/worker.js` | 安装引导、更新检查、静态资源校验和离线缓存修复 |
| `src/manifest.webmanifest`、`src/icon.svg`、`icons/` | 应用清单模板、图标设计与各平台的 PNG 图标 |
| `src/app.js` | 播放控制、导航、对话框和事件 |
| `scripts/build.cjs`、`scripts/compact.cjs` | 注入站点与同步配置，精简源码，生成 `index.html`、`manifest.webmanifest` 和 `sw.js` |
| `tests/` | 模型和浏览器回归测试 |

修改 `src/` 后运行 `npm run build`，提交三个生成文件和涉及的图标。不要直接改生成文件。仅在修改图标时需要使用装有 `sharp` 的开发环境运行 `node scripts/icons.cjs`，再重新构建。常规构建直接校验已提交的 PNG。为保证单文件离线使用，所有实验图形、字体和脚本都应来自页面内资源或系统字体。只有 HTTP(S) 页面会加载安装清单、桌面图标和缓存脚本。不要把真实网络访问或命令执行接入教学终端。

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

可用 `npm run test:pwa` 单独检查安装界面、启动快捷入口、清单、缓存隔离和更新。测试会故意发布一份与清单不匹配的图标，再恢复正确版本，验证离线重开、自动升级、笔记选区和单文件兼容。无痕测试上下文会模拟浏览器安装事件，发布前请用临时用户配置在真实浏览器中另行检查安装、独立窗口和断网启动。

在 Windows 上验证 Edge 时，请使用有图形界面的临时浏览器配置。若未生成桌面图标，在 `edge://apps` 里选择“网络实验室 → 详细信息 → 创建桌面快捷方式”。关闭测试浏览器后，从这个图标断网启动，修改测试笔记，再联网核对进度。仅用 `--app=<网址>` 打开独立窗口无法验证系统快捷方式和已安装的应用 ID。

## 新实验约定

课程按注册顺序写入旧版存档。新增实验时，在 `src/advanced.js` 末尾调用一次 `registerLab({...})`，或在该模块的注册数组末尾追加一个对象。即使加入基础组，也要在已有记录之后追加。侧栏按 `group` 过滤，编号与存档位置仍由顺序决定。

- 参考已有实验填写唯一的 `id`、`group`（`basic` 或 `advanced`）、`name`、`icon`、`desc`、`model`、`params`、`cases`、`quiz` 等字段。在同一对象中提供 `task`、`drill` 和 `terms`。术语按所属实验自动生成链接，其他关联课用字符串 ID 指定。
- 旧案例的 `drill.slot` 是历史存档位置，不能按界面顺序重排。新案例省略 `slot`，自动追加。载入旧记录时，新增的实验与排障项从空白进度开始。
- `layout` 可提供小屏坐标 `mobile`、画布类型 `stage`、动态副标题 `subtitle` 和图表 `plot`。用 `isDisabled(paramId, params)` 控制参数可用性。
- 默认 `readMetrics(model, idx, params)` 复制模型的读数后调用可选的 `measure(values, context)`。后者能取得当前步骤 `step`、已执行步骤 `seen` 和事件判断 `has`。也可覆盖 `readMetrics` 返回整组读数。`renderExtra({ panel, model, idx, params, step, errors })` 负责附加观察面板。
- `tests/registration-test.cjs` 用临时的第 13 课验证注册和存档迁移。新增实际课程时同步更新测试里的课程数量、题目与挑战场景。

1. 为每个步骤提供标题、解释、报文或状态、模拟时长和拓扑路径。反向边使用减号前缀，连续边应首尾相接。
2. 明确模型假设，至少给出一个对照场景、一个可解释的失败场景和相应测试。确保界面不会把未来结果提前显示为已发生。
3. 检查键盘、窄屏、明暗配色、单步、重置、记录迁移和导出。更新课程数量或题目顺序时一并设计旧存档映射。
4. 提交前检查差异，避免个人路径、终端历史、浏览器配置、访问令牌、个人笔记和未获授权的素材。
