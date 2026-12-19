// Results are decoded from the halted circuit. The assembly performs the arithmetic.
export type MathProgram = {
  title: string
  input: number
  expression: string
  hint: string
  editableOperand?: boolean
  result: (led: number, a: number, carry: number) => string
  source: string
}

export const mathPrograms = {
  triple: {
    title: '三倍 · 低 8 位',
    input: 100,
    expression: '100 × 3',
    hint: '开关值乘 3，LED 只保留低 8 位。',
    result: led => `三倍 · 低 8 位为 ${led}`,
    source: `LDA 0xFE
STA 0x80     ; 暂存开关值
LDB 0x80
ADD          ; 两倍
ADD          ; 三倍，只保留低 8 位
STA 0xFF
HLT`,
  },
  multiply: {
    title: '乘法 · 16 位积',
    input: 100,
    expression: '100 × 3',
    hint: '开关值乘以首条 LDI 的数。A 是积的高字节，LED 是低字节。',
    editableOperand: true,
    result: (led, a) => `积为 ${a * 256 + led}（A × 256 + LED）`,
    source: `LDI 3        ; 乘数
STA 0x80     ; 剩余次数
LDI 0
STA 0x81     ; 积的高字节
STA 0xFF     ; 积的低字节
LDB 0xFE     ; 只读一次开关
CHECK:
  LDA 0x80
  DEC
  JC MORE    ; 减 1 没借位，原计数至少为 1
  LDA 0x81
  HLT
MORE:
  STA 0x80
  LDA 0xFF
  ADD
  STA 0xFF
  JC CARRY
  JMP CHECK
CARRY:
  LDA 0x81
  INC
  STA 0x81
  JMP CHECK`,
  },
  divide: {
    title: '整数除法',
    input: 17,
    expression: '17 ÷ 5',
    hint: '开关值除以首条 LDI 的数。LED 显示商，A 显示余数。',
    editableOperand: true,
    result: (led, a) => led === 255 && a === 255 ? '除数不能为 0' : `商为 ${led}，余数为 ${a}`,
    source: `LDI 5        ; 除数
STA 0x80
LDB 0x80
OR           ; A 和 B 都是除数，OR 刷新零标志
JZ ERROR
LDI 0
STA 0xFF
LDA 0xFE
TRY:
  SUB
  JC COUNT   ; 减法没有借位，商可再加 1
  ADD        ; 最后多减了一次，加回除数得到余数
  HLT
COUNT:
  STA 0x81
  LDA 0xFF
  INC
  STA 0xFF
  LDA 0x81
  JMP TRY
ERROR:
  LDI 255    ; 除零时，A 和 LED 都是 0xFF
  STA 0xFF
  HLT`,
  },
  power: {
    title: '整数幂',
    input: 4,
    expression: '3⁴',
    hint: '首条 LDI 设置底数，开关值是指数。LED 显示结果，C = 1 表示溢出。',
    editableOperand: true,
    result: (led, _a, carry) => carry ? '整数幂溢出，结果超过 255' : `整数幂为 ${led}`,
    source: `LDI 3
STA 0x81     ; 底数
LDA 0xFE
STA 0x80     ; 剩余指数
LDI 1        ; 指数为 0 时返回 1，包括 0^0
STA 0xFF     ; 当前幂
POWER:
  LDA 0x80
  DEC
  JC MULTIPLY
  HLT        ; C=0，LED 是结果
MULTIPLY:
  STA 0x80
  LDB 0xFF   ; B 锁存上一次的幂
  LDI 0
  STA 0xFF
  LDA 0x81
LOOP:
  DEC
  JC ACCUMULATE
  JMP POWER
ACCUMULATE:
  STA 0x82
  LDA 0xFF
  ADD
  JC OVERFLOW
  STA 0xFF
  LDA 0x82
  JMP LOOP
OVERFLOW:
  LDI 255
  STA 0xFF
  HLT`,
  },
  log2: {
    title: '二进制对数 · 近似',
    input: 12,
    expression: 'log₂(12)',
    hint: '开关值取 1–255。LED 是 log₂ 的整数部分，A ÷ 256 近似表示小数部分。',
    result: (led, a) => led === 255 ? 'log₂(0) 无定义' : `log₂ 约为 ${Number((led + a / 256).toFixed(4))}（LED + A ÷ 256）`,
    source: `LDI 7        ; 最高有效位最远在 bit 7
STA 0xFF
LDA 0xFE
NORMALIZE:
  STA 0x80
  LDB 0x80
  ADD          ; 对自身做加法，相当于左移一位
  JC FRACTION  ; 最高位刚移出，A 中剩下尾数的小数位
  JZ ERROR     ; 无进位又得 0，只可能是输入 0
  STA 0x80
  LDA 0xFF
  DEC
  STA 0xFF
  LDA 0x80
  JMP NORMALIZE
ERROR:
  LDI 255
  STA 0xFF
  HLT
FRACTION:
  STA 0x80
  LDB 0x80     ; B = r，x = 2^LED × (1 + r/256)
  LDI 22
  ADD
  JC TOP       ; r >= 234
  LDI 238
  ADD
  JC MIDDLE    ; 18 <= r <= 232
  LDA 0x80     ; r < 18，直接用 r/256
  HLT
MIDDLE:
  LDI 14       ; 中段补上 14/256
  ADD
  HLT
TOP:
  LDI 247      ; 上段截平，让近似值随输入单调不减
  HLT`,
  },
  exp: {
    title: '自然指数 · 近似',
    input: 5,
    expression: 'e¹',
    hint: '开关值取 0–6，除以 5 得到指数 x。LED ÷ 64 近似表示 eˣ。',
    result: led => led === 255 ? '自然指数的开关值须在 0–6 之间' : `自然指数约为 ${led / 64}（LED ÷ 64）`,
    source: `LDI 64
STA 0xFF      ; y，初值代表 1.0
LDI 14
STA 0x81      ; 一阶差分 d
LDI 3
STA 0x82      ; 二阶差分 s
LDA 0xFE
LOOP:
  DEC
  JC NEXT
  HLT
NEXT:
  STA 0x80
  LDA 0xFF
  LDB 0x81
  ADD         ; y 加 d
  JC ERROR    ; 第 7 步必溢出
  STA 0xFF
  LDA 0x81
  LDB 0x82
  ADD         ; d 加 s
  STA 0x81
  LDA 0x82
  INC         ; s 加 1
  STA 0x82
  LDA 0x80
  JMP LOOP
ERROR:
  LDI 255
  STA 0xFF
  HLT`,
  },
} satisfies Record<string, MathProgram>
