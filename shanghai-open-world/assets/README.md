# 沪上漫游 · 3D 模型

独立模型由本项目原创的程序化几何和顶点色生成，可移植到其他游戏。无贴图、外部链接、品牌素材或音乐。GLB 使用 glTF 2.0，Y 朝上，单位为游戏米。地标为艺术化缩尺，非测绘模型。

## 导入模型

将压缩包解压，拖入 Blender 或支持 glTF 的游戏引擎即可。材质使用 COLOR_0 顶点色，需启用顶点色并配置环境光和方向光。人物、车辆和海鸥的正面朝向局部 -Z。海鸥以躯干为原点，客船的水线为 Y=0。其余模型大多以地面中心为原点。人物和鸟的部件有独立旋转轴，未烘焙动画。可绕 X 旋转 Arm1、Leg1、Arm-1、Leg-1，绕 Z 反向旋转 Wing1 与 Wing-1。部分导入器可能调整节点名。

| 文件名（省略 .glb） | 模型 |
| --- | --- |
| pearl / tower / jinmao / world | 东方明珠、上海中心、金茂大厦、环球金融中心 |
| aurora | 震旦大厦，弧面镀膜玻璃、横向分格与石材裙房，局部 +Z 朝江 |
| conference | 上海国际会议中心，双球玻璃幕墙、圆形裙楼和九跨拱廊，正面朝局部 +Z |
| bund / dome / peaceHotel | 海关钟楼、汇丰银行大楼风格的圆顶建筑、和平饭店 |
| walker / gull | 城市跑者、黑尾鸥 |
| coupe / ferry | 双门跑车、浦江客轮 |
| taxi / signal / kiosk | 双色出租车、悬臂信号灯、报刊亭 |
| bench / lamppost / planeTree / planter / railing | 长椅、外滩石座锥形灯、梧桐、花箱、四米斜撑钢索栏杆 |

## 从源代码复用

仓库 shanghai-open-world 下运行 `npm ci` 和 `npm run export:assets`，得到 exports/ 下的独立 GLB 及 ZIP。构建时会自动将 ZIP 放入发布目录。导出器逐个使用 GLTFLoader 回读。也可复制整个 assets/ 目录，在安装 three@0.180.0 的 ES 模块项目中直接调用，无需 DOM 和本游戏的运行时。

```js
import { coupe, gull, planeTree } from './assets/index.js'
const car = coupe(0x1888c9)
const bird = gull()
bird.position.y = 6
const tree = planeTree(9)
tree.position.x = 8
scene.add(car, bird, tree)
```

栏杆长边沿 X 轴，向局部 +Z 方向外挑。路灯的石材、烤漆金属和磨砂灯罩分别使用不同的金属度、粗糙度和自发光参数。游戏实例与 GLB 使用相同材质分组。`Model.surface(material)` 可在写入一组面之前指定材质，从首个面开始分组。

海关大楼正面朝局部 +X。四面钟盘、罗马数字、金属窗格和分层石材均为几何体，钟盘按定景时间固定为 14:20。

梧桐和花箱默认生成近景细节，包含分枝、树池篦子或垂藤、分瓣花朵。远景可调用 `planeTree(3, false)` 和 `planter(false)`。游戏根据距离在两组实例之间切换，模型包导出近景结构。

默认材质由多个模型共享。要改变单个物体的材质，请先克隆材质。多次放置静态模型可以使用 Three.js InstancedMesh 或 assets/kit.js 的 Model.place 批量合并。场景中的灯光、模拟逻辑和碰撞盒由游戏独立管理。
