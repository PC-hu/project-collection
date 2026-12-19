# 新家园

用 C++20、Embree 4 和 OpenMP 在 CPU 上渲染飞船越过卫星、发现新家园的七秒长镜头。Python 合成立体声配乐与引擎声，FFmpeg 输出 1920 × 1080、30 fps、210 帧的 H.264 / AAC 视频。

## 复现

参考环境为 Debian 13 x86-64、GCC 14、Embree 4.3.3、FFmpeg 7.1.5 和 Python 3.12。无需 GPU。建议预留 4 GB 可用内存和 1 GB 磁盘空间。先安装系统依赖，在 Debian 13 上可用有安装权限的账号执行以下命令。

```bash
apt-get update
apt-get install -y ca-certificates curl g++ libembree-dev ffmpeg python3-venv
```

从仓库根目录执行以下命令。首次运行会下载约 58 MB 的三份贴图并核对 SHA-256。用两核 CPU 渲染通常需要几分钟。

```bash
cd NewHome
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
./rebuild.sh
```

成片位于 `NewHome/out/New-Home.mp4`。再次运行会替换同名成片。不同 CPU 指令集、数学库和编码器版本可能导致少量像素或文件字节差异。

- 快速看构图可执行 `./rebuild.sh preview`，输出 0.8、3.3、6.9 秒处的三张 960 × 540 PNG。
- 如需检查成片，执行 `./verify.sh`。它生成 `out/summary.json`、`out/check.log` 和 15 帧分镜图 `out/review.jpg`，并检查解码、帧数、音画时长、黑帧和冻结帧。
- `assets/` 保存原始下载，`build/` 保存可重建的二进制和中间帧数据。两者与 `out/` 均不会提交到 Git。
- 已有素材可按下表文件名放入 `assets/` 离线使用。校验失败时请核对文件版本。只安装了 Debian amd64 版 `libembree4-4 4.3.3+dfsg-1` 的环境会额外下载同版开发包，校验后仅解压到项目内。

## 代码入口

| 文件 | 用途 |
| --- | --- |
| `src/core.h`、`src/geometry.h` | 相机、向量、噪声与 Embree 场景 |
| `src/space.cpp`、`src/space.h`、`src/moon.h` | 星云、海岸线、云层、月面网格和光照 |
| `src/model.h`、`src/vessel.h` | 飞船模型、材质、轨迹与引擎尾焰 |
| `src/shot.cpp`、`src/optics.h`、`src/film.h` | 逐帧渲染、运动模糊、镜头光效与输出 |
| `src/soundtrack.py` | 使用固定随机种子合成 48 kHz 立体声 |

## 素材与署名

| 本地文件 | 来源与处理 |
| --- | --- |
| `cloud3.jpg` | [Solar System Scope · 8K Earth Clouds](https://www.solarsystemscope.com/textures/)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。提取灰度、重新投影及打光。 |
| `ldem_16_uint.tif`、`lroc_color_poles_4k.tif` | [NASA Goddard SVS · CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/)，Ernie Wright、LRO、LROC 和 LOLA 团队。采样高程和反照率，调整地形尺度与光照。 |

素材下载地址和精确散列值记录在 [fetch.sh](fetch.sh)。成片的 MP4 元数据也包含来源和许可信息。
