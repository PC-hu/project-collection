# 6T SRAM 显微镜第二阶段 · 可寻址存储器与读写外围

本阶段交付目标是让用户在现有浏览器实验中通过 8 位地址读出 64 个 ROM 字节，逐相读写 16 个 SRAM 字节。从地址 `0x8F` 的字节读数，可以沿 WL15、位线对和实际访问管追到第 7 位的 Q / QB。交付到这里即可进入整机设计的下一里程碑。

**设计基线**取自 `PC-hu/project-collection` 的远端 `main`，提交为 `662b8f9c3ba1b75a4783c3f1e79021d11a79881f`。本稿及配套测试是设计阶段产物。未来的生产模块拟为 `SramLab/src/memory.ts`。[完整验收样例](../SramLab/design-tests/phase2.acceptance.ts)

## 1. 依据、现状和差距

| 证据 | 基线已经交付或明确写下的内容 | 本阶段的增量 |
| --- | --- | --- |
| [整机设计“存储与外设”“工作量与排期”第 2 项](8bit-computer-design.md) | 首版有 8 位地址/数据、第 2 项明确含 64 B ROM 和 16 B SRAM。SRAM 为 16 行 × 8 位，每位 6T。ROM 按镜像生成固定连接。未选行须保持，并能追踪到实际节点。 | 完成两个地址窗口、行译码、八列外围及字节总线。能查看所选字节与任一位。CPU、I/O 在后续里程碑。 |
| [MVP 产品稿](sram-mvp-product.md)、[技术稿及功能核对](sram-mvp-technical.md)、[项目入口约定](../SramLab/README.md) | 已有中文桌面实验、两行 × 一位、四相写/五相读、两行相反的初值、步进/播放、探针、缩放和平移。共享外围 16 MOS，加两组 6T 共 28 MOS。 | 保留教学入口和原例。在同一页面增加“可寻址存储器”模式。现有相序扩到整字节，ROM 增加独立的读取路径。 |
| [网表](../SramLab/src/netlist.ts)、[求解器](../SramLab/src/solver.ts)、[控制器](../SramLab/src/experiment.ts) | `Net` 枚举 18 根网络，`Row = 0 \| 1`。`solve` 枚举全局网络，只有 BL/BLB 保存电荷。控制器直接驱动 WL0/1。单元翻转、未知态、通道强弱与振荡已有电路模型。 | 网表自己列出网络、允许保留电荷的节点和可探查 ID。求解器接受该清单。由电路译码选中一行，一次采样八根输出。 |
| [固定布局](../SramLab/src/layout.ts)、[绘图](../SramLab/src/schematic.ts)、[页面控制器](../SramLab/src/main.ts) | 布局含两行固定坐标，渲染与探针读取同一快照。现有页面无字节地址、ROM 镜像或列选择。 | 生成重复单元的坐标与引脚映射，新增地址、写入字节与观察位选择。从快照读模块摘要与近景。 |
| [实验](../SramLab/tests/experiment.test.ts)、[求解](../SramLab/tests/solver.test.ts)、[连线](../SramLab/tests/layout.test.ts)测试 | 13 项覆盖 28 管拓扑、四组双行数据、相序、拆访问管、引脚几何、读出真值表、冲突与不收敛。 | 增加全容量寻址、字节隔离、ROM 固定连接和高位故障验收。旧套件继续从原入口运行。 |

**仓库明确要求**包括容量、地址图、6T 拓扑、ROM 固定连接、可见的电路因果，以及整机复位保留 RAM。**本稿建议**采用下文的 ROM 矩阵接法、输入契约、冷启动图样、空地址响应、控制器 API、ROM 两相时序和双模式界面。[教程第 10–11 节](computer-architecture-tutorial-outline.md)提供背景，其教学 RAM 容量示例没有改动整机规格。

## 2. 地址、命令与边界

| 8 位字节地址 | 个数 | 读 | 写 |
| --- | ---: | --- | --- |
| `00–3F` | 64 | ROM，偏移等于地址 | 忽略，保留固定连接 |
| `80–8F` | 16 | SRAM，行号等于地址减 `0x80` | 同一行八位并行写入 |
| `40–7F`、`90–FD` | 174 | 未映射 | 未映射 |
| `FE`、`FF` | 2 | 预留开关和 LED 地址 | 同左，留给外设里程碑 |

所有索引从 0 起，列 0 对应最低位，列 7 对应 `0x80` 掩码。显示十六进制时补齐两位。地址/数据须为有限整数 0…255。越界、小数和 NaN 均报 `RangeError`，验证先于状态修改。UI 在输入完整前不发命令。空洞和预留地址属于合法总线地址。读写它们或写 ROM 均产生一个可见的 `ignored` 相，显示目标与原因，历史采样保留，数据总线释放为 8 个 Z，所有存储字线关闭。`0x90` 不回绕到行 0。

创建存储器实验时输入一份恰好 64 B 的 `Uint8Array`，复制其位值为固定连接。其他长度报错。UI 可内置确定性演示镜像（例如样例中的公式）。初建 SRAM 的 128 对 Q/QB 置 0/1，再以空闲引脚求稳。实验注明这是教学初值。存储器模式的“复位控制”释放引脚、清采样/计数、保留 SRAM 与所装 ROM。中途复位以最后一个已发布的稳定相为准。写建立相尚未改变单元，写选通相已经生效。先关字线再撤驱动。两行教学模式原有的“重置实验”仍恢复其 0、1 初始条件。

### 范围之外

CPU、取指/指令周期、ALU、汇编器、开关/LED 实现、整机级地图与时序记录器分别留给后续里程碑。此阶段用给定字节镜像装配 ROM，不要求在线编辑器、文件上传或运行中热换镜像。持续时间、模拟电压/电流、SPICE 和帧率目标超出原型验收。

## 3. 实施顺序和电路契约

### A. 抽取可复用的求解核心，再生成 SRAM

把网络枚举、外部固定源、可保存电荷的位线集合显式传入求解器。保留 `solve`、`createExperiment` 的现有调用和 28 管教学网表作为适配入口。继续使用 `Level`、`Signal`、`MosState`、现有强度顺序与双向传播规则。按行列生成稳定 ID，同一物理网只注册一次。16 根 WL 各跨 8 个单元，8 对列位线各跨 16 行。128 个单元各自有独立 Q、QB 和 6 个 MOS。只有这 768 只算在阵列内。外围可共享写使能反相等公共逻辑，验收不限定外围管数。

每列复用预充 PMOS、互补数据传输门和数字读出，DOUT[b] = BL[b] AND NOT BLB[b]。控制器只施加电源、地址、外部写数据及相位使能。字线由高位片选和低位译码驱动。RAM 使能且 A[7:4]=1000 时，用 A[3:0] 的真/反相组合产生最多一根 WL。ROM 读使能且 A[7:6]=00 时，用 A[5:0] 产生最多一根 ROM 字线。可用实际 CMOS 反相、NAND/反相级构造树状译码。公开 `decodeAddress` 供控制器选相表、供界面标注。字线、Q 和采样值均从求解后的网表取。改地址或切方向时先禁止字线，待地址与数据稳定再允许选通，避免前一地址在过渡中误写。

### B. 生成 ROM 并接到数据总线

本设计采用 64 根 ROM 字线、8 根独立 ROM 列线。镜像每位配置一个选通 MOS，栅接该字线，一端固定连 VDD 或 GND，另一端连该列。读到哪一行由译码决定。该行八个触点把电平送上八列。装配后修改调用者的镜像数组不会改变布线。每列经读使能连接公共数据总线。RAM 读时由各 DOUT 驱动，写时由实验台驱动输入 D[7:0]，空闲时数据口高阻。RAM 的 BL/BLB 残留电荷属于阵列内部。ROM 输出及数据总线不保存电荷。512 个 ROM 固定触点是本设计选定的电路形式，768 个 SRAM 单元器件才是原规格规定的阵列管数。

正常步进时，每次 `advance` 发布一个已求稳的快照，相序加一。相表最后一相 `busy=false`。首相校验命令并锁存副本，命令持续到最后一相。后续步进和播放共用同一控制器，忙时继续推进已锁存的命令。界面可从快照取得本相命令，缩放等视图动作仅重读快照。下表的“保留”指完整历史样本（含原地址、字节与相序）保持原值。

| 相（顺序即按钮次序） | PRE_N / WE，选通 | 对外观察与采样 |
| --- | --- | --- |
| 写 `write-data → write-select → write-isolate → write-release` | 四相依次为 1/1、1/1、1/1、1/0。仅第二相打开目标 RAM 字线 | 第一相八对 BL/BLB 建立 D / ~D，原 Q 保持。第二相一次写八位。第三相先关 WL。第四相释放写驱动，位线可保留电荷。其余 15 行每一相均保持。样本保留。 |
| 读 `read-precharge → read-release → read-select → read-sample → read-isolate` | 依次 0/0、1/0、1/0、1/0、1/0。仅第 3、4 相打开目标 RAM 字线 | 前两相八对位线均 1/1，来源从驱动转为电荷。选通后出现差分。第 4 相校验所有列，一次锁存总线上八个 DOUT 的值。第 5 相关 WL、释放总线。所有 Q/QB 保持。 |
| ROM `rom-sample → rom-release` | 两相均 1/0。仅首相打开目标 ROM 字线 | 首相从实际八根总线采样。末相关闭输出，样本保留。RAM 字线全零。 |
| `ignored` 或控制复位的 `idle` | 1/0，所有字线关闭 | 数据总线高阻。忽略访问不更新样本。复位另行清除样本。 |

`ramWordEnable` 在写选通、读选通和读采样相为 1。`ramReadEnable` 仅在读选通与读采样相打开 RAM 输出。`romReadEnable` 仅在 ROM 采样相打开 ROM 译码和输出。三者在其他对应相均为 0，字线命中仍由地址电路决定。

只有求解稳定、恰好目标字线有效、总线八位均为 0/1 且读出被使能，才可采样。读 SRAM 还要求每列 BL/BLB 都是确定且互补的两位，DOUT 驱动对应总线位。任一列失败须标出列号及电平，保留整个旧样本。保持电荷的 1/1 即使令 DOUT=0 也不足以构成有效读取。求解不收敛则暴露相名及受影响节点，停止播放，阻止继续步进直至恢复。未知态沿用 X/Z 语义，禁止将其强制转成数字零。快照中各 net 的来源、各 MOS 的状态与采样来自同一相。后续步进不得改写已交给观察者的历史快照。

### C. 接入已有浏览器入口

复用 `/sram-lab/`、Vite 的 `APP_BASE_PATH`、原相机和探针交互。保留默认两行实验。存储器模式提供地址、读/写、写入字节和观察位选择。概览显示地址命中、选中字节、八根数据线的值、当前相和历史样本。RAM 近景由所选行列的布局模板生成，显示该 WL、BL/BLB、Q/QB 与六只实际 MOS。ROM 近景显示命中的字线及到八位输出的固定连接。端口、线段、探针和布线表使用相同 ID。镜头可裁剪可见器件，求解器始终接收完整存储电路。缩放、换观察位、回全景不发下一相，改观察位也不会改命令地址。沿用原页面对播放/暂停和取消计时器的处理。

## 4. TypeScript 契约

拟从 `SramLab/src/memory.ts` 导出以下接口。沿用现有模块的电平、器件和驱动类型，仅将固定网络联合扩为当前电路的 ID。通过 `circuit.mos` 注入删管/改接后的网表，与 MVP 的 `createExperiment(devices)` 一样可以检验电路依赖。布局索引允许指向测试刻意断开的原器件。求解时以传入的 MOS 集合为准。

```ts
import type { Mos } from './netlist'
import type { Signal, MosState } from './solver'

type NetId = string
type Device = Omit<Mos, 'gate' | 'a' | 'b'> & { gate: NetId; a: NetId; b: NetId }
type Role = 'P_Q' | 'N_Q' | 'P_QB' | 'N_QB' | 'A_Q' | 'A_QB'
type Cell = { q: NetId; qb: NetId; mos: Readonly<Record<Role, string>> }
type Column = { bl: NetId; blb: NetId; dout: NetId }
type Target = { kind: 'rom' | 'ram'; offset: number } | { kind: 'unmapped' | 'reserved' }

export interface MemoryCircuit {
  readonly nets: readonly NetId[]
  readonly mos: readonly Device[]
  readonly pins: {
    vdd: NetId; gnd: NetId; preN: NetId; we: NetId
    ramWordEnable: NetId; ramReadEnable: NetId; romReadEnable: NetId
    address: readonly NetId[]; data: readonly NetId[] // [bit], least significant first
  }
  readonly ram: {
    word: readonly NetId[]; columns: readonly Column[]
    cells: readonly (readonly Cell[])[] // [row][bit]
  }
  readonly rom: {
    word: readonly NetId[]; columns: readonly NetId[]
    taps: readonly (readonly string[])[] // [word][bit] -> MOS ID
  }
}

export type MemoryCommand = { op: 'read'; address: number }
  | { op: 'write'; address: number; value: number }
type Phase = 'idle' | 'ignored' | 'rom-sample' | 'rom-release'
  | 'write-data' | 'write-select' | 'write-isolate' | 'write-release'
  | 'read-precharge' | 'read-release' | 'read-select' | 'read-sample' | 'read-isolate'

export interface MemorySnapshot {
  readonly phase: Phase
  readonly sequence: number
  readonly busy: boolean
  readonly command: Readonly<MemoryCommand> | null
  readonly sample: Readonly<{ address: number; value: number; sequence: number }> | null
  readonly signals: Readonly<Record<NetId, Signal>>
  readonly mos: Readonly<Record<string, MosState>>
  readonly unstable: readonly NetId[]
}

export declare function decodeAddress(address: number): Target
export declare function buildMemory(image: Uint8Array): MemoryCircuit
export declare function createMemory(circuit: MemoryCircuit): {
  readonly snapshot: MemorySnapshot
  advance(command: MemoryCommand): MemorySnapshot
  resetControls(): MemorySnapshot
}
```

内部可从 `circuit.ram.columns` 得到允许保存电荷的 16 根网络，沿用“上次电平、外部引脚、本相电荷 → 信号/MOS/不稳定节点”的求解接口。控制器只组装外部驱动与采样记录。渲染和测试经 `circuit.ram.cells[r][b]`、`circuit.rom.taps[w][b]` 找到 ID 后再读 `snapshot`。后续整机可通过同一地址/数据引脚接入。

## 5. 验收与交接

从仓库根目录进入 `SramLab`，Node.js ≥22，运行下列命令。最后一行是待实现契约的单独入口。`npm test` 仍只发现 `tests/*.test.ts`，生产构建的 TypeScript include 也不包含 `design-tests/`。

```sh
cd SramLab
npm ci
npm test
APP_BASE_PATH=/sram-lab/ npm run build
./node_modules/.bin/tsx --test design-tests/phase2.acceptance.ts
```

| 实现交付时的门槛 | 可复核的结果 |
| --- | --- |
| 1 · 全阵列拓扑 | 检查 128 位中每一位的六种角色、管型、栅和两端。768 个不同的单元 MOS ID，256 个不混用的内部节点，16 条 WL、8 对列线。所有 MOS 端点存在于网络清单。 |
| 2 · 全地址与 ROM | 穷举 256 个地址。64 字节按两份逐位互补镜像分别读取，512 个固定触点与镜像一致。写 ROM 后再次读回原值。向全部 174 个空洞及 2 个外设预留地址读写，确认高阻、无字线选通、无别名写入、无新样本。 |
| 3 · 字节相序和隔离 | 两遍不同且互补的 16 行图样，以置换顺序写入、逆序每行连读两次。每个读写相检查全部 128 对 Q/QB。各列预充/释放来源、差分、DOUT、采样时刻与数据一致。覆盖首末行、最高/最低位、两种翻转方向。 |
| 4 · 因果反例 | 断开 `0x8F` 的 bit 7 两只访问管，再写 FF。八根 BL 都为 1，单元实际只得到 7F。重读时该列 1/1，其他七列正常，整字节旧样本保留。单独改接 ROM 地址 3E 的 bit 2 固定端，只有该位翻转，3F 保持原值。 |
| 5 · 边界和控制 | 非法数值或非法镜像长度同步报错。对运行中的实例，错误前后快照深相等。写入途中换地址仍执行原命令。写选通后复位，字线关闭、历史清空、数据保持并可读回。 |
| 6 · 用户入口（Sol 实现后） | 从仓库 Portal 的 SRAM 链接进入 `/sram-lab/`，先走原两行写读。切到存储器模式，写 `80←5A`、`8F←A5`，分别读回。取 ROM 首末两字节与镜像核对。读 `90` 见未映射。再次读 8F，在 `read-select` 暂停，检查 bit 7 的 WL15=1、BL/BLB=1/0、Q/QB=1/0、两只访问管导通，切到 bit 6，Q/QB=0/1 且仍是同一相。固定该列探针，平移/回全景后 ID 和相序保持，下一相才产生 A5 样本。附同一相的概览和近景。 |

### 设计阶段核验

基线 13/13 功能测试通过，子项目与仓库根目录的生产构建均通过。用 Chromium 从构建产物的 Portal 点入 `/sram-lab/`，写 1 后成功读回。在本地 Chromium 的生产预览 `/sram-lab/` 已走通两行模式的写 1、固定 BL、缩放/全景、读回 1、重置。临时提取本稿的 TypeScript 声明，配合基线的类型和 `tsc --strict --noEmit`，已验证五项样例与接口匹配。实际单独运行样例在收集阶段返回 `ERR_MODULE_NOT_FOUND`（缺少 `src/memory.ts`），五项测试中的行为断言均待 Sol 的实现检验。将来纳入常规测试时，应保留全部断言并运行浏览器验收。

### Sol 交接

从设计提交另起实现分支。先保证旧套件全绿，按 A 建全规模 RAM，再按 B 接 ROM 与总线并运行独立验收，最后按 C 从原入口复核。提交实现时列出旧/新套件结果、全容量和故障注入结果，以及同一相的两张图。到此交回存储器里程碑。
