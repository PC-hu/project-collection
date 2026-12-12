# {{name}}

本项目从 {{template}} 模板生成。在 model.js 的 createModel() 中替换示例模型，返回 Three.js 对象 object、说明 caption 和可选的 mount(panel, redraw) 控件初始化函数。改变材质或几何后调用 redraw()。

使用 Node.js 22 或更高版本。在当前目录运行 npm ci、npm run build、npm test。用 Python 3 和 npm start 在 http://127.0.0.1:{{port}}/ 打开。鼠标或触屏旋转和缩放，数字 1 至 3 切换视角，Home 复位。

- dist/index.html 为网页入口。
- dist/{{slug}}.html 可以直接离线打开。
- dist/{{slug}}-source.zip 包含独立构建所需的源码、公共库和锁文件。

增加源文件时同步更新 build.mjs 的源码清单。仓库开发版引用 {{kit}}，下载包使用包内的 three-kit。正式上线前按仓库 README 接入 /{{slug}}/。
