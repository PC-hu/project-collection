# 三体引力实验

从 Collection 的 `/three-body-lab/` 打开。选择经典 8 字、等边三角形或毕达哥拉斯三体，播放、暂停、缩放，或拖动天体并修改位置、速度、质量。「微扰对照」会从同一初值重跑，给 A 加微小横向速度，同时调整 B 以保持总动量不变，虚线显示对照轨道。

无运行依赖。运行 `npm run build`，通过任意静态 HTTP 服务访问 `dist/`。

无量纲单位 G=1，平面牛顿引力，固定步长 1/360 的跃蛙积分。近距离使用软化长度 0.018，防止数学奇点，不模拟实体碰撞。8 字初值及三角形仅为近似周期轨道；毕达哥拉斯预设将标准 3-4-5 三角形等比缩放，便于观察，不主张精确复现未软化的长期轨道。

8 字初值来源：[Chenciner 与 Montgomery，Annals of Mathematics (2000)，图 1](https://www.maths.tcd.ie/EMIS/journals/Annals/152_3/chencine.pdf)。
