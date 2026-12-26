# 旋翼实验室 · KITE-04

原创虚构轻型民用直升机。桌面浏览器使用 Three.js 与 WebGL 2 实时绘制，几何、涂装、光照均在本地生成。建议开启硬件加速。观景视图使用固定的设备像素比例（最高 2×），街机飞行使用手动选择的渲染比例。

```sh
npm ci
npm run dev
npm test
npm run build
```

在本目录运行，开发地址为 http://localhost:60676/ 。根构建使用 `APP_BASE_PATH` 指定资源前缀，从 `/portal/` 打开「旋翼实验室」，路径为 `/helicopter-lab/`。

## 观察方法

- 拖动旋转，滚轮对准部件缩放，右键拖动平移。取景框按钮恢复当前视角。分解视图自动显示引线标签，各层可单独隐藏或恢复。
- 在旋翼特写中把周期变距归零，拖动总距。倾斜盘整体升降，四片桨叶一起改变桨距。
- 增大周期变距，选择 0.25× 或 0.1× 慢放，跟随一根橙色桨距杆。倾斜盘下环的倾斜方向保持不变，上环随旋翼旋转。桨距杆带动桨叶绕自身长轴翻转，每转一圈回到原来的桨距。
- 可拖动播放条、单步前进、按空格暂停或播放。变距百分比表示动画输入幅度，播放条角度表示当前动画方位。

概念参考 FAA [《Helicopter Flying Handbook》第三章](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/helicopter_flying_handbook/hfh_ch03.pdf)和[第四章](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/helicopter_flying_handbook/hfh_ch04.pdf)。几何、配色、比例和运动均为自定义示意。连杆随端点伸缩，分解时留有展示间隔。模型省略真实机构约束、气动力、传动与飞行动力学，仅用于观赏与概念教学。

## 街机飞行 · 暮光环谷

从顶部选择「街机飞行」。按住 ↑ 起飞，WASD 移动，Q / E 转向，↓ 降低高度。松开控制键后，KITE-04 逐渐悬停。近距离按空格释放环形光脉冲，依次点亮航线图上的 4 枚浮标，每枚得 100 分。返回发光平台并落地再得 150 分，完成挑战。

C 切换追尾与第一人称视角，Esc 暂停，R 重开挑战。底部可选柔和、标准或灵敏转向，以及 75%、100%、150%、200% 的渲染比例。画质保持在所选比例，切回观景页后可继续原观察状态，再次进入街机页会接续当前挑战。

需要桌面键盘和 WebGL 2。使用虚构地形、游戏单位、简化移动和纯视觉光脉冲，适合街机游玩。

## 复用模型

`src/model/helicopter.js` 的 `createHelicopter()` 不依赖 DOM、相机、渲染器和演示时间轴。将返回的 `root` 作为一个对象挂在 Three.js 场景或游戏角色下，外部可自由移动、旋转、缩放。传入可选的 `{ serial, wordmark }` 材质可显示文字涂装。通过 `layers` 控制可见性，调用 `update({ phase, collective, cyclic, spread })` 更新姿态。动画方位使用弧度，其余三项在 0 到 1 之间。组件之间共享部分几何与材质，释放时可按对象去重。
