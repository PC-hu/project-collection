# 轻迹 LightTrack

Android 15 (API 35)+ 自用离线运动记录器。纯 Java / 原生 View、Canvas、LocationManager 与 SQLite，不依赖 Google Play Services、地图 SDK、登录、网络或后端。APK 直接侧载，不加入网页 Portal。

- 起停、暂停/继续，GPS 类型前台服务与常驻通知，屏幕关闭时继续采集；安卓系统强制停止或设备异常关机可使记录中断，已存轨迹仍保留。
- 标准 1 Hz、省电 0.2 Hz、高频 5 Hz（请求值，实际由芯片/系统决定）。定位质量门槛、跳点过滤、漂移阈值、分段和原生定位速度。
- 实时时速、里程、运动时长、平均/最高速度、海拔、累计爬升（GPS 高度经过简单平滑，非测量级精度）。Canvas 无底图轨迹可拖动、缩放，历史回看、删除、GPX 导出。仅用户点击开始后采集，无网络权限。
- SQLite 每个有效点与运动统计同事务落盘；定期保存经过时长。暂停、GPS 丢失后重新定位不跨段连线。

## 构建

JDK 17+（或 Java 运行环境加 `ECJ_JAR`）、Android SDK Platform 35、Build Tools 35.0.0、zip、bash。Linux 环境执行：

```bash
keytool -genkeypair -keystore lighttrack.jks -alias lighttrack -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=LightTrack'
export ANDROID_HOME=/path/to/android-sdk KEYSTORE="$PWD/lighttrack.jks"
bash build.sh
```

产物 `out/lighttrack.apk`。签名时输入本地密钥库密码；可选 `KEYSTORE_PASS` / `KEY_PASS` 使用 apksigner 的 `env:变量名` 参数供 CI 使用。密钥不提交。更新 APK 必须沿用同一签名，否则系统会拒绝覆盖安装。

## 验收

云端验证：Java 编译、D8 dex、aapt2 打包、zipalign、APK 签名验证和包名/API/权限检查。实际 Android 15 安装、室外 GPS、长时间锁屏、耗电和轨迹误差需实机验证，尤其是厂商省电策略。
