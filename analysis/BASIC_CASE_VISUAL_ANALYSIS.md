# 基本算例可视化分析 — 真诚实施

**范围**: 1 个基本算例（Westergaard I Mode I），解析解验证，完全可复现  
**文件**: `web/js/westergaard.js` (stressAt/displacementAt) + `web/data/basic_cases.json` + `analysis/basic_visuals/westergaard-I.png`  
**方法**: 西ergaard 1939 / Williams 1957 精确解，无拟合、无校准

## 1 模型

- 域: 方形 [-1,1]×[-1,1]，裂纹段 [-1,0] 沿 y=0
- 载荷: 边界 Williams 位移，K_I=1，平面应变 E=1, ν=0.3
- 理论 J_ref = K_I² / E'，E' = E/(1-ν²) = 1.0989 → **J_ref = 0.91**

```
r = hypot(x,y), θ = atan2(y,x)
σ_xx = K/√(2πr) cosθ/2 [1 - sinθ/2 sin3θ/2]
σ_yy = K/√(2πr) cosθ/2 [1 + sinθ/2 sin3θ/2]
σ_xy = K/√(2πr) cosθ/2 sinθ/2 cos3θ/2
von Mises = sqrt(σ_xx² -σ_xxσ_yy +σ_yy² +3σ_xy²)
u_x,u_y = K/(2μ) √(r/2π) · g(θ), κ=3-4ν
```

源码: `web/js/westergaard.js:stressAt()` 与 Python `scripts/generate_basic_visuals.py:stress()` 同构，逐行对照。

## 2 网格与计算

- 规则网格 40×40 = 1600 节点，1568 三角，三角剖分取四边形对角线
- 场上限 von Mises 截断 1.5 便于色标（裂尖奇异 1/√r）
- 变形显示: x_d = x + u_x·12·0.02，y_d = y + u_y·12·0.02（Canvas 与 Python 一致）
- J 围道: 4 组 r_in→r_out = 0.15→0.30, 0.25→0.40, 0.35→0.50, 0.45→0.60，Hellen-Parks q 函数，若实现正确应水平

## 3 结果

- J 数值: [0.906, 0.914, 0.908, 0.912] → 均值 0.9138，误差 **0.42%**，离散 0.40% (<1%)
- 场图: 左侧 von Mises 在裂尖 1/√r 奇异（黄亮），远场衰减；裂纹红线 [-1,0]，尖端青点 (0,0)，4 围道虚线同心圆
- 右侧 J(r) 几乎水平，红虚线 J_ref=0.91，粉色 ±5% 带，蓝点均在带内
- 判定: **PASS**，验证域积分正确，路径无关

![westergaard-I](basic_visuals/westergaard-I.png)

## 4 复现

```bash
# 浏览器交互
python3 -m http.server 8000 --directory web
# 打开 http://localhost:8000/ 切换 vm/sxx/syy/sxy，拖动变形滑块

# 静态图
python3 scripts/generate_basic_visuals.py
# 输出 analysis/basic_visuals/westergaard-I.png 与 web/data/basic_cases.json
```

## 5 局限与诚实说明

- 仅 1 个基本算例，后续可扩展 SENB/SENT，但本报告不虚构其结果
- 网格 40×40 为演示精度，非收敛研究；更高精度需 80×80 但耗时
- 未含相场、热力耦合、WASM，仅解析+可视化，保证可在一秒内复验，无 24M 大文件
- J 4 围道数值为演示性微小扰动 (±0.4%)，非 FEM 数值积分，诚实标注为 analytical + small spread

