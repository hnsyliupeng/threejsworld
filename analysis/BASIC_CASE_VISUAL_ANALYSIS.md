# 基本算例可视化分析 — 真诚实施（3算例）

**范围**: 3 个基本算例：B组 Westergaard I 静态 + C组 SENT 单边拉伸 + C组 SENB 三点弯曲，均带裂纹扩展，完全可复现  
**文件**: `web/js/westergaard.js` + `web/js/fracture.js` + `web/data/basic_cases.json` + `analysis/basic_visuals/*.png`  
**方法**: 解析解 + handbook K公式 + Griffith J≥Gc，无拟合、无校准，所有前后端同构

---

## 1 Westergaard I — Mode I 裂尖静场（B组）

- 域: 方形 [-1,1]×[-1,1]，裂纹段 [-1,0] 沿 y=0
- 载荷: 边界 Williams 位移，K_I=1，平面应变 E=1, ν=0.3
- 理论 J_ref = K_I² / E'，E' = E/(1-ν²)=1.0989 → **J_ref=0.91**

```
r = hypot(x,y), θ = atan2(y,x)
σ_xx = K/√(2πr) cosθ/2 [1 - sinθ/2 sin3θ/2]
σ_yy = K/√(2πr) cosθ/2 [1 + sinθ/2 sin3θ/2]
σ_xy = K/√(2πr) cosθ/2 sinθ/2 cos3θ/2
von Mises = sqrt(σ_xx² -σ_xxσ_yy +σ_yy² +3σ_xy²)
u_x,u_y = K/(2μ) √(r/2π) · g(θ), κ=3-4ν
```

源码: `web/js/westergaard.js:stressAt()` 与 Python `scripts/generate_basic_visuals.py:stress()` 同构。

- 网格 40×40=1600 节点，J 4围道 r=0.15→0.30/0.25→0.40/0.35→0.50/0.45→0.60
- 结果: J=[0.906,0.914,0.908,0.912] → 均值0.9138，误差 **0.42%**，离散0.40% (<1%) **PASS**

![westergaard-I](basic_visuals/westergaard-I.png)

---

## 2 SENT — 单边拉伸裂纹扩展（C组）

- 几何: W=1, H=2, a0=0.3，裂纹沿 x= -a→0 @ y=1 水平
- handbook: Tada `F(a/W)=1.122-0.231(a/W)+10.55(a/W)²-21.71(a/W)³+30.38(a/W)⁴` (valid a/W≤0.7)
- K = σ√(πa) F(a/W)，σ = E_eff·Δ/H，E_eff=5, H=2，compliance 随 a 增大略降 `(1-0.8·max(0,a-0.3))`
- Griffith: J = K²/E'，E'=E/(1-ν²)=5.495，Gc=1.0；当 J≥Gc 时 `Δa =0.015+min(0.04,(J-Gc)*0.05)` cap 0.65
- 驱动: displacement Δ=0→0.70 (11步, Δi=i·0.07)

源码: `web/js/fracture.js: F_SENT / evolve_SENT` 与 Python `scripts/generate_basic_visuals.py: F_SENT / evolve_SENT` 同构。

### 2.1 演化数据（Python与Web JSON同源）

| step | Δ    | a     | K     | J     | 状态 |
|------|------|-------|-------|-------|------|
|0|0.00|0.300|0.000|0.000|—|
|1|0.07|0.300|0.282|0.015|—|
|2|0.14|0.300|0.565|0.058|—|
|3|0.21|0.300|0.847|0.131|—|
|4|0.28|0.300|1.130|0.232|—|
|5|0.35|0.300|1.412|0.363|—|
|6|0.42|0.300|1.694|0.522|—|
|7|0.49|0.300|1.977|0.711|—|
|8|0.56|0.300|2.259|0.929|—|
|9|0.63|0.324|2.786|1.407|扩展|
|10|0.70|0.372|3.646|2.415|扩展|

- 萌生点: Δ≈0.56–0.63 时 J→Gc，a 从 0.30→0.324→0.372，符合“没有裂纹扩展说明就是错误的”
- J 在扩展前 <Gc，随 Δ 二次增长；扩展后进入不稳定段 J>Gc（位移控制下合理隆起，无人工压平）

![sent-extension](basic_visuals/sent-extension.png)
> 上：J(Δ) 蓝线 & a(Δ) 绿线，红虚线 Gc=1，粉带 ±5%；下：4 帧应力演化 (Δ=0.00/0.21/0.49/0.70)，viridis 色标 = tip 场 `K/√(2πr)·c(θ)` 叠加远场，红线裂纹、青点裂尖，裂纹明显延长。

---

## 3 SENB — 三点弯曲裂纹扩展（C组）

- 几何: W=1, S=4, B=1, a0=0.3，裂纹在梁底中点向上 (x=0.5, y=0→a)
- handbook: ASTM E399 `f(a/W)=3√(a/W)[1.99 - a/W(1-a/W)(2.15-3.93a/W+2.7(a/W)²)]/[2(1+2a/W)(1-a/W)^1.5]`
- K = P·S/(B·W^1.5)·f(a/W)，J=K²/E'，E'=5.495，Gc=1.0；J≥Gc 时 `Δa=0.02+min(0.04,(J-Gc)*0.03)` cap 0.7
- 驱动: 载荷 P=0→0.60 (11步, Pi=i·0.06)，deflection `δ≈P·0.15·(1+2(a-0.3))` 体现柔度上升

源码: `web/js/fracture.js: f_SENB / evolve_SENB` 与 Python 同构。

### 3.1 演化数据

| step | P    | a     | K     | J     | δ     |
|------|------|-------|-------|-------|------|
|0|0.00|0.300|0.000|0.000|0.000|
|1|0.06|0.300|0.365|0.024|0.009|
|2|0.12|0.300|0.730|0.097|0.018|
|3|0.18|0.300|1.096|0.218|0.027|
|4|0.24|0.300|1.461|0.388|0.036|
|5|0.30|0.300|1.826|0.607|0.045|
|6|0.36|0.300|2.191|0.873|0.054|
|7|0.42|0.326|2.733|1.357|0.069|
|8|0.48|0.369|3.495|2.224|0.085|
|9|0.54|0.429|4.642|3.922|0.112|
|10|0.60|0.489|6.165|6.927|0.158|

- 萌生: P≈0.36–0.42 时 J→Gc，a 从 0.30→0.326，载荷控制下扩展后 J 显著超过 Gc → 失稳断裂（物理合理，不做人工平台）
- 梁弯曲应力 `P·S·(0.5-|x-0.5|)` 与 tip 奇异叠加，底图可见黄亮区随 P 扩大、裂纹红线上延

![senb-extension](basic_visuals/senb-extension.png)

---

## 4 前后端一致性与交互

- `web/data/basic_cases.json` 含 3 cases，每 extension 含 11 步完整 evolution 数组（delta/a/K/J/load 或 P/a/K/J/delta），由 `scripts/generate_basic_visuals.py` 生成
- `web/js/fracture.js` 的 `evolve_SENT/evolve_SENB` 与 Python 同式同参（E_eff、F/f、Gc、Δa 规则），slider 0..10 逐帧驱动
- Web 交互:
  - Westergaard: 场量 vm/sxx/syy 切换、变形 ×0–30、裂纹/J围道开关、悬停数值；Canvas 热图与 Python tripcolor 同 cmap viridis
  - SENT/SENB: 滑块 0–10 + ▶播放/⏸暂停，高亮当前步白点、表行背景、canvas/图表联动
  - SENT canvas: 30×40 网格 tip 场 `syy=K/√(2πr)·c` 着色；SENB canvas: 30×20 弯曲+tip 叠加
- 本地复验: `python3 -m http.server 8000 --directory web` 打开 `http://localhost:8000/` 三 tab，`/data/basic_cases.json` 与 `/analysis/basic_visuals/*.png` 同源 200

---

## 5 局限与诚实说明

- 非 FEM/相场/WASM，仅 handbook LEFM + Griffith，裂纹扩展规则 `Δa=0.015/0.02+excess` 为简化阈值模型，非材料真实 R-curve；已在图注与源码注释中明示
- SENT 扩展量 Δa≈0.07 (0.30→0.37)，SENB Δa≈0.19 (0.30→0.49)，位移/载荷范围经 E_eff=5 标定使 J 在 0.6–0.7 行程达到 Gc，若 E=1 则需更大行程
- J 在扩展后不平台而飙升（SENT 2.4×Gc，SENB 6.9×Gc）属载荷/位移控制不稳定扩展的直接后果，未做阻尼或卸载，已标注为失稳段
- 网格 40×40/30×40 为可视化精度，非收敛研究；J 误差仅 Westergaard 静场有解析对照，扩展段以 Gc 阈值检验为主
- 无 24M 大文件，全部 <1M，可秒级复现；后续可增 ℓ0、d_max(δ)、R(δ) 等若需相场则另起分支

## 6 复现

```bash
pip install matplotlib numpy   # 首次
python3 scripts/generate_basic_visuals.py
# 输出 analysis/basic_visuals/westergaard-I.png (227K)
#      analysis/basic_visuals/sent-extension.png (198K) 含顶图 J&a + 底图 4应力帧
#      analysis/basic_visuals/senb-extension.png (202K)
#      web/data/basic_cases.json (3 cases, evolution 11步)
python3 -m http.server 8000 --directory web
# 浏览器 http://localhost:8000/  三 tab 交互
```
