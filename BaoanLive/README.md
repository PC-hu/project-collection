# 网球音乐嘉年华 · 深圳宝安体育场

在 [网站门户](../Portal/index.html) 选择「网球音乐嘉年华」，或打开站点的 `/baoan-live/`。页面使用 Three.js 和 WebGL 2，建议启用浏览器硬件加速。载入后直接站在内场，点右上角扬声器可开启音乐，再点一次暂停。相机按钮保存不含界面的 PNG。

## 现场漫游

| 操作 | 电脑 | 触屏 |
| --- | --- | --- |
| 行走和奔跑 | WASD 或方向键，按住 Shift 加速 | 左下摇杆，推到底加速 |
| 转动视角 | 按住鼠标拖动，滚轮调整视野 | 滑动画面 |
| 跳跃 | 空格 | 右侧箭头 |
| 切换机位 | 1–4 或「切换视角」 | 点小地图或「切换视角」 |
| 隐藏或显示界面 | H | 可直接用拍照按钮保存纯场景 |

四个机位依次为内场中区、前排舞台、侧面看台和全场鸟瞰。地面视角可沿跑道走上看台。舞台护栏和看台外沿限制移动，座椅区使用连续坡面近似台阶，观众在镜头靠近时让开。鸟瞰保持固定飞行高度，切回任一地面机位即可继续跳跃。

## 场馆与素材

- 参考 [gmp 的项目说明与图纸](https://www.gmp.de/cn/projects/539/bao-an-stadium-universiade-2011)、[结构设计方 sbp 的照片](https://www.sbp.de/en/project/baoan-stadium-shenzhen/) 及 [深圳市政府的场馆资料](https://www.sz.gov.cn/szzt2010/szwtt/wtcg/tycg/content/post_11117343.html)。按直径约 230 米、悬挑约 54 米、36 组径向索桁架的参数建模，包含双张力环、分片膜顶、绿色钢柱与双层看台。
- 舞台参考用户提供的两张演出照片。舞台尺寸、内场布局、观众数量和周边楼群按画面近似，未做测绘或卫星贴图配准。
- `assets/led.webp` 是为三块屏生成的图集，包含虚构歌手和复古电视、网球等图案。大屏使用静态素材及动态缩放与灯光。演出人物和观众为程序化三维模型。
- `assets/festival.mp3` 是用 Sound 生成的 48 秒原创器乐与现场氛围循环，导出时为结尾添加了 30 毫秒淡出。默认静音。

## 开发与验证

从本目录运行，开发地址为 <http://127.0.0.1:46361/>。

```sh
npm ci
npm test
npm run dev
```

`npm run build` 输出到 `dist/`，读取根构建传入的 `APP_BASE_PATH`。`npm run offline` 在本目录生成独立的 `BaoanLive.html`，内嵌脚本、样式、纹理和音频。仓库整站验证请在根目录执行以下命令。

```sh
npm run install:apps
npm run build
python3 scripts/check-portal.py
```
