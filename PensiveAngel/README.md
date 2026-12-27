# 沉思天使

在 [项目门户](../Portal/index.html) 进入「沉思天使」，或访问 `/pensive-angel/`。桌面拖动旋转，滚轮缩放，按住右键平移。触屏可单指旋转、双指缩放或平移。按 R 回到全貌，空格切换自动旋转。页面提供原色、石膏和青铜三种展示方式。

作品根据三张照片重建。银发、覆羽和飞羽、手中镂空铸面、单肩织物、首饰、石座与碎裂浮雕均为实体网格。三张照片缺少背面和实物尺寸，背侧、遮挡处与比例由可见结构推定。模型用于观赏，包含重叠和开放的表面，未为三维打印做封闭处理。

## 网页开发

使用 Node.js 22 或更新版本，在本目录运行以下命令。

```sh
npm ci
npm run dev
npm test
npm run build
```

开发地址为 http://localhost:54726/ 。根构建使用 `APP_BASE_PATH=/pensive-angel/`，部署文件已包含所有模型和解码器。网页需要 WebGL 2。镜头移动时展示轻量网格，静止后显示精细模型。下载按钮提供与网页相同的原色 `angel.glb`，需用支持 `EXT_meshopt_compression` 和 `KHR_mesh_quantization` 的查看器打开。

## 重新生成雕塑

网页构建直接使用 `public/` 内的 GLB。只有修改造型或导出未压缩文件时才需执行以下步骤。已使用 Linux、Python 3.12 和 gltfpack 1.3.0 验证。

```sh
python -m venv model/.venv
source model/.venv/bin/activate
python -m pip install -r model/requirements.txt
npm install --prefix model/tools gltfpack@1.3.0
python model/fetch_inputs.py
PATH="$PWD/model/tools/node_modules/.bin:$PATH" python model/bake.py --export model/sculpt.glb
```

`model/human.py` 使用双四元数蒙皮调整姿势与局部体量。`face.py` 从面部曲面取样，生成带内壁的银面具和填实眼睑的石像。`hair.py`、`wings.py`、`drapery.py`、`ornaments.py` 和 `stone.py` 分别生成其他部件。`bake.py` 烘焙环境遮蔽与柔光可见度，将遮蔽写入原色顶点色，同时在首组 UV 中保存遮蔽和光照信息供网页着色器使用。去掉 `--export model/sculpt.glb` 可只生成网页的两档模型。

人体基础拓扑、成年体型形变、骨架和权重来自 [MakeHuman 社区 CC0 数据](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)。下载脚本固定版本并逐文件校验 SHA-256。原始数据仅用于离线建模。照片及商场、路人、标识均未打包。
