# 项目集合

本仓库使用一个 Git 仓库和一个 Vercel 项目。各子项目在独立目录开发，需要上线的 Web 项目共用一个域名，通过各自的 URL 路径访问。

```text
project-collection/
├── api/                   # Vercel Function 入口
├── scripts/vercel-apps.mjs # Web 项目注册、安装和构建
├── vercel.json            # Vercel 构建配置和公开路由
├── project-a/
├── project-b/
└── ...
```

新项目如果需要本地调试服务，随机选一个未占用的高位端口，固定写入项目配置，并在该项目的 README 中注明访问地址。

## Vercel 部署

在 Vercel 导入此 Git 仓库，**Root Directory 选择仓库根目录**，Framework Preset 选择 **Other**，Node.js 使用 22或以上。已连接 Vercel 的仓库可在现有项目中修改这些设置。根目录 `vercel.json` 指定安装命令 `npm run install:apps`、构建命令 `npm run build` 及输出目录 `dist`。Vercel 一次构建并发布整个仓库中的已注册应用。[Vercel 项目配置](https://vercel.com/docs/project-configuration/vercel-json)

首页 `/` 会跳转到 `/portal/`。直传房间服务使用 `/p2p-transfer/api/rooms`。Redis 凭据统一配置在这个 Vercel 项目的环境变量中，变量名见[直传部署说明](P2PTransfer/README.md#部署到-vercel)。

## 新增 Web 子项目

1. 在仓库根目录新建子目录，选择唯一的小写 URL 前缀，例如 `/my-app/`。安装和构建所需的 `package.json`、`package-lock.json` 及业务代码都放在子目录。子项目提供 `npm run build`，将可发布的静态文件和 `index.html` 写入产物目录，默认使用 `dist/`。如需额外的构建步骤，由子项目的 `build` 脚本调用。
2. 在 `scripts/vercel-apps.mjs` 的 `apps` 中登记目录、URL 前缀（`slug`）和产物目录。根目录安装命令会在每个已登记目录运行 `npm ci --include=dev`。构建命令会设置 `APP_BASE_PATH=/my-app/`，调用子项目的 `npm run build`，再将产物复制到根目录的 `dist/my-app/`。
3. 前端构建读取 `APP_BASE_PATH`，用于静态资源、客户端路由、请求和 PWA 的路径。Vite 可将它设为 `base`，在浏览器代码中通过 `import.meta.env.BASE_URL` 拿到前缀。本地单独开发时可默认使用 `/`。为 `/my-app` 在根目录 `vercel.json` 添加跳转到 `/my-app/` 的规则。使用客户端路由的项目如果需要深链接回退，应在同一份配置中把回退规则限定在自己的路径范围，并保留 API 和静态资源的路由。
4. 如果需要后端，将业务处理器留在子项目中，在根目录 `api/my-app/` 里添加薄入口并导出处理器。入口默认对应 `/api/my-app/...`，在根目录 `vercel.json` 添加精确的 rewrite，即可通过 `/my-app/api/...` 访问。运行时依赖声明在子项目的 `dependencies` 中，生产环境变量按需配置在共用的 Vercel 项目里。[Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js)
5. 按下方「新项目交付检查」从根目录安装依赖（如有需要）并构建，检查 `dist/my-app/index.html` 和资源路径。推送后的预览检查也按下方流程执行，不重复本地验收。

```sh
npm run install:apps
npm run build
```

## 新项目交付检查

在 `collection` 开发时，项目完成或达到可交付的阶段性里程碑后，按 **接入 → 验收 → commit → push → 回报** 收尾。只有本地改动，没有推到远端，不算已交付。

1. **一次补齐入口。** 准备上线的新 Web 项目，在同一批改动里更新 `Portal/index.html`（使用 `../my-app/` 这样的同站相对链接）、下方项目表、`scripts/vercel-apps.mjs` 的构建登记和 `vercel.json` 的必要路由。桌面应用、内部工具和未准备上线的原型不加生产门户；交付时说明原因。
2. **按改动范围验收一次。** 新增上线项目或改动共享构建、部署路由时，缺依赖或锁文件变动才运行 `npm run install:apps`，然后跑一次根目录 `npm run build`。从 `/portal/` 点进新项目，确认资源加载和一个核心操作。新增或修改的深链接、API 各验证一条相关路径。可用 `python3 scripts/check-portal.py` 批量检查已构建页面的入口和刷新（需 Python Playwright 和 Chromium，可用 `CHROMIUM` 指定）；已通过的入口检查不再逐个手点。单项目功能改动只跑相关测试和核心操作；纯文档只检查 diff 和改动涉及的链接，不跑构建。
3. **提交并推送当前开发分支。** 只暂存本任务文件，提交前用 `git diff --cached --check` 和 `git diff --cached --stat` 检查一次范围和格式；再 `git commit -m "<说明本次改动>"`、`git push -u origin HEAD`。默认推项目开发分支；合并 `main` 和发布生产需另行授权。推送正常成功后，不再重复查询远端；若结果超时、含糊或提交被拒，先核对远端状态再决定是否重试，不强推。
4. **交付一次结果。** 报分支、提交 SHA、通过的检查和仍未验证的内容，有预览就附链接。如果需要检查 Vercel 部署，等其就绪后只做一次线上入口检查，不重复跑本地验收。改动未变时复用已有结果；修复后只重跑受影响的检查。除非用户要求独立复核或出现明确风险，不另派 Agent 重验，也不反复读取同一份文件或完整日志。

## 项目

| 项目 | 运行方式 |
| --- | --- |
| [网站门户](Portal/index.html) | Vercel `/portal/`，也可直接用浏览器打开 HTML 文件，无需构建。 |
| [QuickGloss](QuickGloss/README.md) | Windows 桌面取词助手，本地运行。 |
| [直传](P2PTransfer/README.md) | Vercel `/p2p-transfer/`，浏览器点对点文件与文字传输。 |
| [6T SRAM 显微镜](SramLab/README.md) | Vercel `/sram-lab/`，交互式 MOS 开关级读写实验。 |
| [尺度漫游](universe-scale-lab/README.md) | Vercel `/universe-scale-lab/`，从微观连续缩放到可观测宇宙。 |
| [鹈鹕骑自行车](PelicanRide/README.md) | Vercel `/pelican-ride/`，可离线播放的 SVG 动画。 |
| [芯片内部结构](ChipAssembly/README.md) | Vercel `/chip-assembly/`，交互式三维芯片装配与离线下载。 |
| [汐影 S1](TideS1/README.md) | Vercel `/tide-s1/`，跑车三维展厅与模型下载。 |
| [Codex Relay](CodexRelay/README.md) | 多 Agent 辩论与实时观测，使用本机 Codex CLI、SQLite 和 WebSocket 服务。 |
