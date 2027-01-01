# 蓝曜凤蝶 · AURELIA

从[项目门户](../Portal/index.html)进入「蓝曜凤蝶」，或访问 `/aurelia/`。面向支持 WebGL 2 的桌面浏览器，建议开启硬件加速。

原创机械凤蝶的翼展约 123.4 毫米。完整模型由胸腹、左右前翅与左右后翅五组组成，有 1,784,166 个三角面和 1,187,163 个顶点。29,392 片独立鳞片使用带弧度与隆起棱线的网格，齿轮、镶爪、宝石、复眼和触角也有实体几何。面数由索引总数除以三得出，仅统计完整模型一次。

## 观察与导出

- 左键拖动旋转，右键拖动平移，滚轮在指针处缩放。双击模型上的任意位置即可聚焦。
- 「局部特写」可以查看复眼、翅根轮组、鳞片、蓝宝石眼斑和腹面机芯。
- 空格切换自动旋转，B 切换振翅，W 切换线框，R 复位，F 切换全屏。
- 「下载模型」导出原色、展翅状态的标准 GLB，采用米制坐标。文件保留几何、顶点色、接触阴影和 PBR 材质，查看器的灯光和动态效果只在网页中生效。
- 模型用于观赏。翅面与鳞片相互叠压，齿轮是装饰性零件，尚未针对实际传动、制造或封闭式三维打印处理。

温室使用静态背景图 `public/glasshouse.webp`。水面和光点由独立的 Three.js 场景渲染，放大查看细节时淡出并暂停。系统开启「减少动态效果」后，水纹和光点保持静止。离线版包含相同的背景，下载的 GLB 仅包含机械凤蝶。

浏览器使用本地打包的 Meshopt 解码器。首帧图由同一完整模型渲染。识别到软件渲染器后，仅在运动过程中临时使用轻量网格，停下时恢复完整模型。下载始终使用完整模型。

## 开发与测试

需要 Node.js 22 或更新版本。在本目录执行以下命令。

```sh
npm ci
npm test
npm run dev
```

开发地址为 http://localhost:54012/ 。`npm run build` 生成静态站点，采用仓库根构建传入的 `APP_BASE_PATH`。运行 `npm run offline` 可以生成独立的 `offline/Aurelia.html`，其中已内嵌模型和脚本。

## 重新生成模型

网页直接读取已提交的 `public/` 资源。只在需要修改几何时重新建模。以下是 Python 3.12 和 gltfpack 1.3.0 的构建步骤。

```sh
python3 -m venv model/.venv
model/.venv/bin/python -m pip install -r model/requirements.txt
npm install --prefix model/.venv/tools gltfpack@1.3.0
PATH="$PWD/model/.venv/tools/node_modules/.bin:$PATH" model/.venv/bin/python model/bake.py
```

`model/wings.py` 定义展翅曲面和叠片，`model/body.py` 生成躯干和附肢，`model/jewelry.py` 创建金工与宝石。`model/bake.py` 通过 Embree 计算环境遮蔽和局部阴影，并输出两个 GLB。可添加 `--raw model/aurelia.raw.glb` 保留量化前的浮点版。需要更新首帧图时，在开发服务器运行期间用安装了 Playwright 的 Python 执行 `python3 model/poster.py`，默认使用 `/usr/bin/chromium`，也可通过 `CHROMIUM` 指定路径。

在开发服务器运行时，`python3 tests/desktop.py` 通过 Playwright 检查载入、导出、缩放、双击和复位。使用 `--offline` 可以将离线 HTML 载入断网的 Chromium 页面。使用 `--portal --url http://localhost:端口/portal/` 可以从同站构建后的门户进入并刷新。
