# Three Kit

芯片、汐影 S1 和两套模板共用的 Three.js 查看器与构建工具。项目通过本地 npm 包引用本目录，使用同一版本的 Three.js。每个项目独立安装依赖，部署和离线查看都不需要共享服务器。

## 从模板开始

在仓库根目录选用一条命令。

```sh
npm run new:3d -- ProductDemo --template showroom
npm run new:3d -- MechanicalWatch --template assembly
```

默认使用 showroom。名称以英文字母开头，允许字母、数字和连字符，最多 63 个字符。命令创建独立目录、分配可用高位端口、安装锁定依赖、构建并测试。用 `--skip-install` 可以只生成文件。已有目录会被保留。

- [产品展厅](../../templates/3d-showroom/model.js)以音箱展示换色。门户示例为 `/mono-studio/`，本地示例端口为 36528。
- [结构拆解](../../templates/3d-assembly/model.js)以散热器展示分组和连续拆解。门户示例为 `/cooling-unit/`，本地示例端口为 40405。
- 共用网页、样式和默认相机在 [templates/three](../../templates/three)。根安装和构建会根据这两套模板刷新 `.generated/MonoStudio` 和 `.generated/CoolingUnit`。改动示例请编辑模板。新命令创建的普通项目位于仓库根目录，保持独立，准备上线时按[交付检查](../../README.md#新项目交付检查)登记。

生成后先改 `model.js`。函数 `createModel()` 返回 Three.js 根对象 `object`、说明 `caption` 和可选的 `mount(panel, redraw)`。几何、材质和项目交互留在项目里。每次编辑后在项目目录执行 `npm run build && npm test`，用 `npm start` 打开生成的 README 所列本地地址。

## 查看器

```js
import { createViewer, frameObject } from '@collection/three-kit'

const viewer = createViewer(canvas, { spinButton, orbit: { enableDamping: true } })
viewer.scene.add(model)
viewer.resize()
const home = frameObject(viewer.camera, model)
viewer.setView({ ...home, yaw: 35, pitch: 20 })
resetButton.onclick = () => viewer.setView({ ...home, yaw: 35, pitch: 20 }, 450)
```

- 在模型和灯光就绪后调用 `resize()` 启动按需绘制。画布尺寸由 CSS 决定，容器变化后再次调用。可传 `width`、`height` 和 `pixelRatio`。模板保留改变窗口尺寸前的相对缩放。
- `setView` 使用角度和距离，或 `direction` 向量加距离。第二个参数为过渡毫秒数。用户开始拖动会取消过渡和自动旋转。系统减少动态效果时直接切换机位。
- 材质或对象状态改变后调用 `redraw()`。渲染前可用 `beforeRender({ moving })` 切换细节，首帧完成时触发 `onReady` 并将画布标为 `data-viewer="ready"`。项目自行处理初始化、加载异常和静态预览，帧内异常通过 `onError` 报告。
- 卸载时调用 `dispose()` 释放调度器、控制器与渲染器。项目自行释放创建的几何、纹理、材质和外部事件监听。

## 打包和验收

从 `@collection/three-kit/build` 导入 `buildPages`，在 HTML 中保留一个 `<!-- THREE_KIT -->`。工具只打包一次脚本，分别生成网页和独立 HTML。通过 `render(html, { offline, base })` 区分站内资源路径和离线内嵌资源。修改源码包时同步更新 `sourceArchive` 的文件清单。该函数会附带公共库并改写包内的本地依赖路径。所有输出准备好后调用 `writeDist`，它会替换当前项目的 `dist/`。

```sh
npm run install:apps
npm run build
npm run test:3d
python3 scripts/check-portal.py
```

浏览器检查需要 Python Playwright 与 Chromium。可通过环境变量 `CHROMIUM` 指定可执行文件。全套检查涵盖脚手架、四个项目的模型和打包、门户进入、交互、下载及离线触控模拟。单独检查刚生成的项目可在根目录运行 `npm run check:3d -- MechanicalWatch`。修改项目按钮和下载文件名时相应更新 [浏览器检查](../../scripts/check-3d.py)。
