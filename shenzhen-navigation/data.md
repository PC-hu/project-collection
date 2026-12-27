# 深圳基础路网与地名数据

`public/data/graph.bin.gz` 和 `map.zip` 来自 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，由 [Geofabrik 广东提取包](https://download.geofabrik.de/asia/china/guangdong.html) 生成。两个衍生数据库按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。分发数据请保留署名和许可，提供相应衍生数据库或重建方式。

## 本次快照

PBF 标记的更新时间为 2026-12-25 21:21:35 UTC。文件 `guangdong-261225.osm.pbf` 共 177,623,016 字节，已核对 Geofabrik 发布的校验和。SHA-256 为 `e67df6d011e8d84452c01c6a4b348eabdd34c487cf9a06591e9acddc884a2ff0`。

| 计量 | 数值 |
| --- | ---: |
| 路网与地名合计，gzip | 5,588,969 字节（5.33 MiB） |
| 解压后，未计运行时索引 | 13,062,655 字节 |
| 图节点 | 165,276 |
| 路段 | 226,355 |
| 线形中间点 | 550,321 |
| 地名、别名和道路搜索记录 | 68,061 |
| 经节点的转向规则，含障碍物通行规则 | 1,912 |
| 经一条或多条道路的转向规则 | 11 |

底图单独打包，按视野加载。路网取自 [OSM 深圳市行政边界关系 3464353](https://www.openstreetmap.org/relation/3464353)，含深汕特别合作区。外扩约 1 公里保留边缘路口，超出范围的道路会截断。跨惠州连接深圳与深汕的线路不在覆盖范围内。

## 如何更新

常规开发、构建和部署直接使用仓库中的成品。只有更新数据时才需要预处理。以下命令在 `shenzhen-navigation/` 下执行，使用 Python 3.12。建议保留原始 PBF，Geofabrik 会定期轮换历史快照。

```sh
python3 -m venv ../../osm-env
. ../../osm-env/bin/activate
python -m pip install osmium==4.4.0 numpy==2.5.5 shapely==2.2.0
curl -fL https://download.geofabrik.de/asia/china/guangdong/guangdong-261225.osm.pbf -o ../../guangdong.osm.pbf
python -m unittest discover -s scripts -v
python scripts/build_graph.py ../../guangdong.osm.pbf
npm test
```

要获取新快照，可改用 [guangdong-latest.osm.pbf](https://download.geofabrik.de/asia/china/guangdong-latest.osm.pbf)。更新底图时还需提供带 MVT 写入支持的 GDAL 命令 `ogr2ogr`，然后用同一份 PBF 执行 `python scripts/map.py ../../guangdong.osm.pbf`。发布前运行应用构建并比对道路与底图位置。更新后的图索引可能不同，勿将旧版本拉黑记录的数字 ID 直接套用到新图。

## 建图方法和边界

- 保留 WGS84 经纬度，量化到百万分之一度。按 OSM way 端点、共享节点、禁转点及障碍物切段。立交桥等未共享节点的线形相交处保持分离。保留断开的道路，允许用户明确添加虚拟路接通。
- 区分道路类型，依据 `access`、`vehicle`、`motor_vehicle`、`motorcar`、`bicycle`、`foot` 及方向标签生成正反向掩码。车辆单行默认不影响步行。私有、需许可、只到访、需下车推行等限制按保守方式排除受限模式。高快速路默认仅供驾车，普通人行道和台阶默认仅供步行，自行车道默认仅供骑行。
- 使用可解析的静态 `no_*`、`only_*` 转向关系、车型例外及障碍物通行规则。限制关系缺少必要成员、成员无法衔接、临时封路、时段和特殊车种条件均可能造成误差。驾车速度优先采用数值型 `maxspeed`，缺失时按道路等级估算。无实时交通流量，预计时间不含等灯和拥堵。
- 搜索收录有名称的 OSM 节点、建筑与设施、部分多边形关系及可通行道路。密集同名结果会合并。建筑代表点可能偏离实际入口，机场优先使用同名交通站点。搜索不到时可直接点图。
- `SZN1` 小端二进制由 [build_graph.py](scripts/build_graph.py) 写入、[decode.js](scripts/decode.js) 解码。前 20 字节依次包含标识、节点数、路段数、中间点数和 JSON 字节数。后续列存节点坐标、路段起终点、路名索引、线形偏移和坐标、路型、速度与两个方向的通行掩码（步行 1、骑行 2、驾车 4）。末尾 UTF-8 JSON 含地名、道路字典、环岛和禁转信息。单个有向路段编号为路段索引乘 2，反向再加 1。
