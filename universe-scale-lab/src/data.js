// All lengths are in metres. Keep provenance beside each value so the in-app
// catalogue and the projection use exactly the same data.
export const LY = 9.46e15
const nano = ['美国国家纳米技术协调办公室 · 尺度示例', 'https://www.nano.gov/about-nanotechnology/just-how-small-is-nano/']
const doe = ['美国能源部 · The Scale of Things（NIST 存档）', 'https://www.nist.gov/document/doescaleofthingschartpdf']
const earth = ['NASA · 地球数据', 'https://science.nasa.gov/earth/facts/']
const sun = ['NASA · 太阳数据', 'https://science.nasa.gov/sun/facts/']
const year = ['NASA · 光年换算', 'https://science.nasa.gov/exoplanets/what-is-a-light-year/']
export const texture = ['NASA Earth Observatory · The Blue Marble (2002)', 'https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/']

function ref(id, name, m, measure, value, kind, note, ...sources) {
  return { id, name, m, x: Math.log10(m), measure, value, kind, note, sources }
}

export const refs = [
  ref('planck', '普朗克长度', 1.616255e-35, '自然长度单位', '1.616 × 10⁻³⁵ m', '理论参考',
    '由物理常数构成的长度，尚未证实它是最小长度。弦的尺度依赖理论模型，没有实测值。',
    ['NIST · CODATA 普朗克长度', 'https://physics.nist.gov/cgi-bin/cuu/Value?plkl='],
    ['Antoniadis 与 Pioline · 弦尺度的模型依赖性', 'https://arxiv.org/abs/hep-th/9902055']),
  ref('quark', '夸克有效半径', 4.3e-19, '95% 置信上限', '< 4.3 × 10⁻¹⁹ m', '实验约束',
    'ZEUS 团队利用 HERA 散射数据，在特定形状因子模型下给出了上限。虚线标示界值，实际半径未知。',
    ['ZEUS 合作组 · 2016 年论文', 'https://arxiv.org/abs/1604.01280']),
  ref('proton', '质子', 8.4075e-16, '均方根电荷半径', '0.841 fm', '实测推算',
    '这个半径描述正电荷的分布范围。质子没有球壳一样的硬边界。',
    ['NIST · CODATA 质子均方根电荷半径', 'https://physics.nist.gov/cgi-bin/cuu/Value?rp%7Csearch_for=charge']),
  ref('gold', '金原子', 1e-9 / 3, '近似直径', '0.33 nm', '典型值',
    '三个金原子并排，宽度约为一纳米。原子的直径会随定义和环境而异。', nano),
  ref('dna', 'DNA 双螺旋', 2.5e-9, '双链宽度', '2.5 nm', '典型值',
    '这里量的是横跨双螺旋的宽度。沿着螺旋展开，整条分子会长得多。', nano),
  ref('cell', '红细胞', 7.5e-6, '盘面直径', '7.5 μm', '典型值',
    '红细胞像一枚两面凹陷的圆盘。图中取 7 到 8 微米范围的中点。', doe),
  ref('hair', '头发', 9e-5, '发丝宽度', '90 μm', '典型值',
    '这根头发的宽度约等于 12 个红细胞并排。这里取 80 到 100 微米的中点。', nano),
  ref('ant', '蚂蚁', 5e-3, '体长', '5 mm', '典型值',
    '不同种类的蚂蚁大小差别很大。这里用一只体长约五毫米的蚂蚁作比较。', doe),
  ref('coin', '一角美元硬币', 0.01791, '标准直径', '17.91 mm', '规格值',
    '从硬币的一边经过圆心量到另一边，距离略小于两厘米。',
    ['美国铸币局 · Dime', 'https://www.usmint.gov/content/usmint/us/en/learn/coins-and-medals/circulating-coins/dime.html']),
  ref('metre', '米尺', 1, '刻度全长', '1 m', '单位定义',
    '从零刻度到一米刻度，是整条对数轴的零次幂位置。向右一个数量级，跨度就扩大十倍。',
    ['国际计量局 · 米的定义', 'https://www.bipm.org/en/measurement-units/si-base-units']),
  ref('iss', '国际空间站', 109, '端到端长度', '109 m', '工程尺寸',
    '从一端到另一端，比百米跑道还要多出约九米。',
    ['NASA · 空间站数据', 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/']),
  ref('race', '马拉松', 42195, '标准赛程', '42.195 km', '规格值',
    '把整条赛道拉成一条直线，长度相当于约 387 座国际空间站首尾相接。',
    ['世界田联 · 马拉松', 'https://worldathletics.org/disciplines/road-running/marathon']),
  ref('moon', '月球', 2 * 1740e3, '直径', '3,480 km', '观测推算',
    '由约 1,740 千米的半径换算而来。月球的直径略大于地球直径的四分之一。',
    ['NASA · 月球数据', 'https://science.nasa.gov/moon/facts/']),
  ref('earth', '地球', 12756e3, '赤道直径', '12,756 km', '观测推算',
    '沿赤道平面穿过地心，这段距离大约能排下 3.7 个月球。', earth, texture),
  ref('lunar', '地月距离', 384400e3, '平均距离', '384,400 km', '观测推算',
    '月球沿椭圆轨道绕地球运行。平均而言，两者中心相距约 30 个地球直径。', earth),
  ref('sun', '太阳', 1.4e9, '直径', '140 万 km', '观测推算',
    '把地球排成一列，大约需要 110 个才能横跨太阳。', sun),
  ref('orbit', '日地距离', 1.5e11, '平均距离', '1.5 亿 km', '观测推算',
    '阳光抵达地球需要约八分多钟。这里标出日地两者之间的平均距离。', sun),
  ref('neptune', '海王星轨道', 4.5e12, '平均日心距离', '45 亿 km', '观测推算',
    '从太阳到海王星的平均距离，约为日地平均距离的 30 倍。',
    ['NASA · 海王星数据', 'https://science.nasa.gov/neptune/neptune-facts/']),
  ref('light', '一光年', LY, '光在真空中的年行程', '9.46 × 10¹⁵ m', '单位换算',
    '光年是长度单位。一束光在真空中走一年，就走过约 9.46 万亿千米。', year),
  ref('proxima', '比邻星', 4.24 * LY, '距太阳', '4.24 光年', '观测推算',
    '比邻星是离太阳最近的恒星。即便以光速出发，也要四年多才能到达。', sun, year),
  ref('galaxy', '银河系', 1e5 * LY, '恒星盘直径量级', '10 万光年', '观测推算',
    '银河系的恒星盘横跨约十万光年。越往外围恒星越稀疏，星盘没有清晰的边缘。',
    ['NASA · 星系', 'https://science.nasa.gov/universe/galaxies/'], year),
  ref('andromeda', '仙女座星系', 2.5e6 * LY, '距地球', '250 万光年', '观测推算',
    '今晚抵达我们眼睛的仙女座星系之光，大约在 250 万年前出发。',
    ['NASA · 哈勃望远镜 M31 星表', 'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/'], year),
  ref('universe', '可观测宇宙', 92e9 * LY, '现今直径', '920 亿光年', '模型估计',
    '半径约 460 亿光年。光传播时空间也在膨胀。这里的边界代表我们可观测的范围，整个宇宙的大小仍未知。',
    ['NASA · How Big is Space?', 'https://www.nasa.gov/science-research/astrophysics/how-big-is-space-we-asked-a-nasa-expert-episode-61/'], year),
]
