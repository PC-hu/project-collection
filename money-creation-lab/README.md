# 钱从哪来 · 货币实验室

从银行发放一笔贷款开始，观察客户存款、银行准备金和美联储账本如何变化。模型用示例数字，不读实时利率，也不需要 API 或后端。

- 放贷 / 跨行转账 / 偿还本金：区分存款和准备金。
- 央行向银行或非银买债：对照相同的央行扩表为何对存款影响不同。
- QT：用一次非银认购新债为财政部筹款，再看持有在央行的旧债到期不续作。筹资支付路径是示例，不概括所有 QT。
- 利率：拖动示例政策利率，观察目标区间与管理利率。它不是对市场成交利率的预测。

```sh
npm run build
```

打开 `dist/index.html` 即可离线试用；Vercel 预览入口为 `/money-creation-lab/`。

## 调研参考

- [Fiducia](https://fiducia.1991computer.com/) 用联动的银行资产负债表演示逐笔记账。这里借鉴即时余额变化，从两家银行和一个核心问题开始。
- [OpenMacro](https://openmacro.org/) 把 QE 与央行资产负债表放在一起。这里增加银行卖债、非银卖债对存款的对照，并把准备金数量与政策利率拆成两个实验。
- [英格兰银行](https://www.bankofengland.co.uk/explainers/how-is-money-created)、[美联储](https://www.federalreserve.gov/newsevents/speech/waller20250710a.htm)、[纽约联储](https://www.newyorkfed.org/newsevents/speeches/2026/rem260212) 为模型机制提供参考。
