# 直传

直传使用 WebRTC DataChannel 在两台设备的浏览器间加密传输文字与文件。房间服务只在配对期间交换 SDP 和 ICE 候选信息，房间在 10 分钟后自动过期。

## 本地运行

```sh
cd P2PTransfer
npm ci
npm run dev
```

HTTP 调试地址为 `http://localhost:24469/`。用两个浏览器窗口打开这个地址即可测试配对。本地 Vite 默认使用进程内房间存储，重启后房间清空。若要在本地接入实际 Redis，可按 `.env.example` 设置环境变量。

体验 PWA 离线缓存时，运行 `npm run build` 和 `npm run preview`，待页面底部显示「网页已缓存，可离线打开」再断网。跨设备使用需要 HTTPS，`localhost` 适合在同一台电脑上测试。

### 本地 HTTPS

在 `P2PTransfer` 目录运行 `npm run dev:https`。电脑可以打开 `https://localhost:24469/`。手机和电脑连接同一个 Wi-Fi 后，两台设备都用 Vite 打印的 `Network` HTTPS 地址打开页面，再创建房间。这样生成的链接和二维码也能在手机上打开。

`.cert` 目录需要包含 `dev-cert.pem` 和 `dev-key.pem`，证书需包含电脑的局域网 IP。没有证书或电脑 IP 变化时，可安装 mkcert 后在 PowerShell 中运行下面的命令，将示例 IP 换成电脑的实际 IP。[mkcert 使用说明](https://github.com/FiloSottile/mkcert#readme)

```powershell
New-Item -ItemType Directory -Force .cert/ca | Out-Null
$env:CAROOT = (Resolve-Path .cert/ca).Path
mkcert -install
mkcert -cert-file .cert/dev-cert.pem -key-file .cert/dev-key.pem localhost 127.0.0.1 ::1 192.168.1.20
npm run dev:https
```

手机扫码需要先让手机信任签发证书的开发 CA。只把 `.cert/ca/rootCA.pem` 导入手机。iOS 安装证书描述文件后，还要在「设置 → 通用 → 关于本机 → 证书信任设置」中开启完全信任。`.cert` 已被 Git 忽略，私钥留在电脑上。[mkcert 移动设备配置](https://github.com/FiloSottile/mkcert#mobile-devices)

## 配对与传输

- **在线房间**。一台设备创建房间，另一台输入房间码、打开邀请链接或扫描二维码。核对两台设备上的六位验证码，再分别确认。连接建立后，浏览器通过 DataChannel 互传。
- **离线配对**。两台设备需提前缓存网页，并连上同一个允许设备互访的局域网。发起端生成邀请，接收端导入邀请并生成回复，发起端再导入回复。两步都可用二维码或配对文字交换。二维码有多张时，逐张扫描或导入图片。
- **接收文件**。接收方在传输记录中确认。支持时可直接选择保存位置，也可以先接收到浏览器的本地暂存区，校验通过后点击「保存文件」。大文件受设备存储配额限制。没有可用的磁盘暂存接口时，页面最多使用 16 MiB 内存暂存。
- **连接恢复**。短暂网络异常时会等待原连接恢复。在线房间连接失效后，发起方可使用原房间码重新发起，另一台设备重新连接即可。离线连接失效后需重新交换信令。连接中断前未完成的文件需要重新发送。

离线配对失败时，可在两台设备上打开「连接诊断」，对照失败阶段、候选地址和 ICE 探测响应。发起端点击「生成新邀请」，接收端扫码或粘贴新邀请，再把回复交给发起端。如果 ICE 检查失败，先确认发起端已导入回复，再尝试切换到允许设备互访的 Wi-Fi。地址标有 mDNS 表示浏览器用本地主机名提供候选。

## 部署到 Vercel

1. 按[仓库根目录的部署说明](../README.md#vercel-部署)配置共用的 Vercel 项目。「直传」通过 `/p2p-transfer/` 访问，房间请求走 `/p2p-transfer/api/rooms`，由根目录的 `api/p2p-transfer/rooms.ts` 导出该子项目的处理器。
2. 在 Vercel Marketplace 连接 Upstash Redis，检查 `UPSTASH_REDIS_REST_URL` 和 `UPSTASH_REDIS_REST_TOKEN` 是否已注入部署环境。也支持 `KV_REST_API_URL` 与 `KV_REST_API_TOKEN`。这些凭据只用于服务端。
3. 部署后使用站点的 HTTPS 地址。默认使用 STUN，并由 ICE 选择可用路径。需要 TURN 时，可通过 `VITE_ICE_SERVERS` 提供 `RTCIceServer[]` JSON。该配置会进入浏览器构建产物，长期 TURN 密钥应留在服务端，通过短期凭证接入。

局域网直连后，即使外网断开，只要两台设备仍能在局域网中互访，已建立的通道便可继续传输。访客 Wi-Fi 的客户端隔离和部分 NAT 可能阻止直连，跨公网场景可配置 TURN。［[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Upstash Redis SDK](https://upstash.com/docs/redis/sdks/ts/overview)］

## 模块

- `src/lib/signaling.ts` 定义可替换的 HTTP 信令接口。`api/rooms.ts` 和 `server/rooms.ts` 实现带 TTL、请求限流和原子应答占位的房间服务。
- `src/lib/peer.ts` 管理 ICE、数据通道、配对确认和连接诊断。`src/lib/offline.ts` 处理独立于服务端的信令编解码和二维码分片。
- `src/lib/protocol.ts`、`files.ts`、`storage.ts` 负责消息格式、文件传输和本地保存。每条数据通道独立管理收发队列，后续可为多设备分别实例化。
- `server/sw.js` 在构建时注入资源清单，提前缓存页面和扫码模块。房间 API 不进入离线缓存。
