# 从微观到可观测宇宙 · 连续缩放实验

## 数据与交互设计

- 一条长度轴，内部坐标为 x = log₁₀(L / 1 m)。左右端严格取普朗克长度和现今可观测宇宙直径的对数，初始对准地球赤道直径。横拖总览、滚轮、单指滑动、双指捏合和按键共用这一个浮点坐标。
- 取视图中央参考跨度 B 像素，则当前跨度为 10ˣ 米，长度 d 米的参照绘制为 B × d / 10ˣ 像素。图形只表示标出的那一维，不模拟真实空间位置。跨越稀疏区仍显示连续变化的十进制刻度，不为填补空白捏造物体。
- 目录和端点是定位快捷方式。连续缩放过程中允许随时反向或中断。读数分别标示动态跨度和参照本身的尺寸。
- src/data.js 记录米值、口径、依据类别、说明及出处。上限只定位界值，理论长度不表示观测到的物体。采用 NASA 的约 920 亿光年（现今直径）估计，1 光年按约 9.46 × 10¹⁵ m 换算。计算位数用于平滑投影，不代表测量精度。

## 运行

使用 Node.js ≥ 22，静态页面没有第三方运行时依赖。进入本目录后执行：

- `npm ci`，然后用 `npm run dev` 从 http://127.0.0.1:53729/ 打开（本地服务需要 Python 3）。
- `npm test` 运行数值测试。用 `npm run build` 生成独立的 dist/。默认相对路径，也支持 `APP_BASE_PATH=/universe-scale-lab/ npm run build`。
- 仓库根构建将产物复制到 `dist/universe-scale-lab/`。从 `/portal/` 点击「尺度漫游」进入 `/universe-scale-lab/`。单独预览时请使用本项目的默认构建。

滚轮、上下拖动、双指捏合都可缩放。拖动下方整条轴可跨越多个数量级。方向键、Shift + 方向键、加减号、Home、End 和 0 均可用。图鉴可查看每个参照，数据来源可查看口径、对齐和打开原文。

## 纹理与图示

地球使用 [NASA Earth Observatory · The Blue Marble (2002)](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) 的 [原始全球纹理](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/land_ocean_ice_cloud_2048.jpg)，由 Reto Stöckli 制作，Robert Simmon 增强，遵循 [NASA 地球科学素材再使用说明](https://science.nasa.gov/earth/faq/)。球面投影和光照在浏览器计算。其余图案及图标由本项目绘制。所有图形都是比例说明，星空背景、光晕与端点符号不参与长度计算。

## 浏览器验收

测试脚本需要 Python 版 Playwright 与 Chromium。启动上述开发服务，再在本目录执行 `python3 tests/browser.py`。可通过 `LAB_URL` 指向实际构建的 HTTP 入口，`CHROMIUM` 指定浏览器程序（默认 /usr/bin/chromium）。脚本检查读数、完整滚轮行程、平滑变化、图鉴、键盘、端点及横竖屏布局，通过 Chromium 的触控输入接口模拟单指、双指和拖轴。设备模拟无法覆盖所有手机浏览器的系统手势。
