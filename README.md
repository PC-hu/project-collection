# 项目集合

本仓库使用一个 Git 仓库和一个 Vercel 项目。各子项目在独立目录开发，需要上线的 Web 项目共用一个域名，通过各自的 URL 路径访问。

开始新任务时，可按场景查[复盘速查表](docs/retrospectives/README.md)，找到最值得先验证的环节和可复用的测试。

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
5. 从仓库根目录运行下面两条命令，检查 `dist/my-app/index.html` 和资源路径。推送后用 Vercel Preview 验证页面入口、直接打开深链接和 API 响应。

```sh
npm run install:apps
npm run build
```

## 新项目交付检查

在 collection 云端环境完成新项目开发后，交付前按以下步骤检查。

1. 对可独立使用、准备上线的网页，同步更新 `Portal/index.html` 和下方项目表。门户使用同站相对路径，例如 `../my-app/`，让本地构建、预览和正式站各自打开对应版本。
2. 按上方「新增 Web 子项目」补齐根构建注册、资源前缀和必要的 Vercel 路由，再运行子项目测试、根安装和根构建。
3. 在浏览器打开构建后的 `/portal/`，实际点击项目入口，确认路径、资源加载、刷新和核心交互正常，再交付。可运行 `python3 scripts/check-portal.py` 检查所有已构建网页的入口和刷新，需 Python Playwright 与 Chromium（默认 `/usr/bin/chromium`，可用 `CHROMIUM` 指定）。该检查在本机临时端口提供 `dist/`，不验证线上 API。
4. 本地桌面应用、依赖本机凭据的内部工具和尚未完成验收的开发项目不放入生产门户。交付时说明未加入的原因。

以上步骤不授予自动合并主干或发布生产的权限。

## 项目复盘（Agent 提示词）

用户说「复盘」时，默认复盘当前项目或刚完成的任务，按下面两步执行：

1. **先在对话里回答，不为复盘调用工具。** 基于已经知道的内容，依次说明：
   - 创造过程：怎么从需求走到成品，哪些判断影响了实现。
   - 失败的测试或检查：哪里没通过、原因是什么、怎么处理的；没有就明说。
   - Agent 循环次数：先说明计数口径，再给次数；区分当前 Agent 的执行循环和派出的子 Agent。
   - 时间分布：时间主要花在哪些阶段，区分有效工作、等待和返工。
   - Token 消耗分布：主要花在什么环节。实测、估算和未知分开写，不为了凑数字去查日志或编造数据。
2. **回答后再用工具存档。** 把同一份复盘写到 `docs/retrospectives/YYYY-MM-DD-<project>.md`，提交 Git 并推送到当前项目的开发分支。回报文件路径和提交 SHA，便于跨项目比较。

## 项目

| 项目 | 运行方式 |
| --- | --- |
| [网站门户](Portal/index.html) | Vercel `/portal/`，也可直接用浏览器打开 HTML 文件，无需构建。 |
| [拼布小铺](quilt/README.md) | Vercel `/quilt/`，双盘拼图游戏，切换满格预设或绘制自己的拼块。 |
| [风屿回响](echoes-of-the-isles/README.md) | Vercel `/echoes-of-the-isles/`，单人 3D 海岛冒险，含六名角色与三个结局。 |
| [呈坎 · 水巷行](chengkan/README.md) | Vercel `/chengkan/`，桌面端步行与飞鸟漫游徽州古村，高精度三维场景。 |
| [沪上漫游](shanghai-open-world/README.md) | Vercel `/shanghai-open-world/`，步行、驾车或化身飞鸟探索上海两岸，支持横屏触控和 GLB 模型下载。 |
| [深圳导航](shenzhen-navigation/README.md) | Vercel `/shenzhen-navigation/`，深圳自定义路网、路线规划与实时 GPS 导航。 |
| [QuickGloss](QuickGloss/) | Windows 桌面取词助手，本地运行。 |
| [轻迹 LightTrack](LightTrack/README.md) | Android 15 原生离线运动记录，签名 APK 本机安装，不接入 Web 门户。 |
| [直传](P2PTransfer/README.md) | Vercel `/p2p-transfer/`，浏览器点对点文件与文字传输。 |
| [6T SRAM 显微镜](SramLab/README.md) | Vercel `/sram-lab/`，交互式 MOS 开关级读写实验。 |
| [尺度漫游](universe-scale-lab/README.md) | Vercel `/universe-scale-lab/`，从微观连续缩放到可观测宇宙。 |
| [鹈鹕骑自行车](PelicanRide/README.md) | Vercel `/pelican-ride/`，可离线播放的 SVG 动画。 |
| [芯片内部结构](ChipAssembly/README.md) | Vercel `/chip-assembly/`，交互式三维芯片装配与离线下载。 |
| [沉思天使](PensiveAngel/README.md) | Vercel `/pensive-angel/`，据照片重建的坐姿天使雕塑，支持细节特写、材质切换与 GLB 下载。 |
| [环航者](OrbitalArchive/README.md) | Vercel `/orbital-archive/`，参考图重建的多环飞船、交互观察与 GLB 下载。 |
| [天穹级旗舰](AegisFlagship/README.md) | Vercel `/aegis-flagship/`，层叠环形舰岛与长矛楔形舰体的三维查看器。 |
| [旋翼实验室](HelicopterLab/README.md) | Vercel `/helicopter-lab/`，拆解虚构民用直升机，慢放观察旋翼、倾斜盘与桨距杆的变距联动。 |
| [蓝曜凤蝶](Aurelia/README.md) | Vercel `/aurelia/`，桌面端观察机械凤蝶的鳞片、翅脉与齿轮，支持线框查看和 GLB 下载。 |
| [机械表工坊](MechanicalWatch/README.md) | Vercel `/mechanical-watch/`，手动上链、逐拍观察三维机械表的轮系、擒纵与摆轮。 |
| [天穹舰队](OrbitalFleet/README.md) | Vercel `/orbital-fleet/`，根据参考图重建的行星轨道舰队三维场景，可驾驶旗舰自由飞行、切换镜头及全屏观察。 |
| [网球音乐嘉年华](BaoanLive/README.md) | Vercel `/baoan-live/`，深圳宝安体育场演出现场三维漫游、跳跃和机位切换。 |
| [汐影 S1](TideS1/README.md) | Vercel `/tide-s1/`，跑车三维展厅与模型下载。 |
| [钱从哪来](money-creation-lab/README.md) | Vercel `/money-creation-lab/`，交互理解存款、准备金和政策利率。 |
| [旅行 AA 记账](travel-aa-ledger/README.md) | Vercel `/travel-aa-ledger/`，多币种消费分摊、结算与本地备份。 |
| [三体引力实验](three-body-lab/README.md) | Vercel `/three-body-lab/`，拖动天体、改变初值并比较三体轨道。 |
| [Codex Relay](CodexRelay/README.md) | 多 Agent 辩论与实时观测，使用本机 Codex CLI、SQLite 和 WebSocket 服务。 |
| [新家园](NewHome/README.md) | Linux 本地 CPU 渲染，生成带原创配乐的 7 秒星际飞船短片。 |
