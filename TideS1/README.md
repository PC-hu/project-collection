# 汐影 S1

双门跑车外观模型与 Three.js 展厅，门户路径为 `/tide-s1/`。支持四个视角、五种车漆、自动旋转和文件下载。深色车窗，未制作内饰。

## 构建与验证

使用 Node.js 22，在本目录执行 `npm ci && npm run build && npm test`。直接打开 `dist/S1.html` 可离线看车。查看器与离线打包使用 [Three Kit](../shared/three-kit/README.md)，灯光、车漆和模型加载保留在 viewer.js。根目录构建自动传入 APP_BASE_PATH，并将网页版复制到对应路径。

## 模型源文件

可在 Blender 4.3 中编辑 `assets/S1.blend`。如需根据参数重新生成，在本目录用带 Cycles 和 OpenImageDenoise 的 Blender 运行：

```sh
blender -b --factory-startup --python-exit-code 1 -P model/s1.py -- glb save render front,rear,side deliver fine prefix ../output/S1-
```

生成结果位于本目录的 output 文件夹。确认效果后，把要发布的 BLEND、GLB 和三张 PNG 更新到 assets，再重新构建。离线网页与下载包会在构建时生成。

[项目复盘与效率数据](../docs/retrospectives/2026-12-12-tide-s1.md)
