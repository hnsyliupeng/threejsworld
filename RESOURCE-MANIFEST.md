# 资源清单（mechanisms.wiki 全量下载 · 入库情况）

来源：<https://mechanisms.wiki/>，其开源代码仓库
<https://github.com/avsthiago/mechanisms-wiki>（MIT 许可证）。
本地下载方式（沙箱/CI 无法直连 mechanisms.wiki 时，走 GitHub 克隆同一份资源）：

```bash
git clone --depth 1 https://github.com/avsthiago/mechanisms-wiki.git
```

上游仓库全量约 184 MB。本站按“应用运行所需”入库约 32 MB；未入库部分为
其他语种界面、社交分享大图与原书扫描件，均存放在同一上游仓库，克隆即可补全。

## 已入库（本站正在使用的资源）

| 路径 | 内容 | 规模 |
|---|---|---|
| `movements/NNN/movement.js` ×507 | 每个机构的 3D 模型定义（运动学计算：齿数比、连杆几何、凸轮轮廓等） | 约 5.4 MB |
| `thumbs/NNN.webp` ×507 | 每个机构的模型截图缩略图（图鉴卡片） | 约 15 MB |
| `engine/` | 观看器引擎（路由、渲染、零件库接口、UI） | 约 0.3 MB |
| — 其中 `engine/engine.js` | 上游原文件，本站仅增加一处 `/v/` 路径归一化适配（文件内有中文注释） | — |
| `vendor/` | three.js r128、OrbitControls、字体（MIT，见 `vendor/THREE-LICENSE`） | 约 0.7 MB |
| `data/movements.js`、`data/index.js` | 507 条主数据（编号/家族/英文标题/Brown 1868 原文）与布朗索引 | 约 0.2 MB |
| `i18n/zh/` | 全部 507 条中文译文（标题、零件清单、工作原理、术语）+ 中文 UI 与家族名 | 约 2.1 MB |
| `brown/*.html` ×507、`zh/brown/*.html` ×507、`zh/about.html` | 上游为搜索引擎生成的静态页（本站应用不依赖，保留作完整存档） | 约 10 MB |
| `v/index.html` | 上游中文观看器外壳（源自 `zh/index.html`，置于 `/v/` 下供本站内嵌） | — |
| `favicon.ico`、`favicon.svg`、`apple-touch-icon.png` | 站点图标 | — |
| `LICENSE` | 上游 MIT 许可证全文（署名保留） | — |

## 未入库（在上游仓库中，可按需补全）

| 上游路径 | 内容 | 规模 | 不入库原因 |
|---|---|---|---|
| `og/*.jpg` | 社交分享预览大图（每机构一张） | 约 21 MB | 本站不用，仅供分享卡片 |
| `ref/` | 原书插图扫描等参考资料 | 约 26 MB | 大体积参考件，非运行所需 |
| `i18n/de,es,fr,nl,pt-br,ru/` 及对应语言站点目录 | 德/西/法/荷/葡/俄语界面与译文 | 约 24 MB | 本站为中文版，其他语种非目标 |
| `docs/`、`scripts/`（除本站适配的服务逻辑） | 项目文档与构建脚本原件 | — | 本站构建脚本为 `scripts/build-data.mjs` |

## 本站新增（非上游资源）

| 路径 | 说明 |
|---|---|
| `index.html` | 中文拆解图鉴应用（检索、图鉴、拆解详情、内嵌 3D） |
| `assets/data.js` | 由 `scripts/build-data.mjs` 合并生成的 507 条中文拆解数据 |
| `assets/families-zh.js` | 14 篇家族导读（本站原创撰写） |
| `assets/featured-zh.js` | 12 张代表机构深度卡（本站原创撰写） |
| `assets/calc-zh.js` | 14 个家族的公式推导、参数表规则与交互计算器（本站原创撰写） |
| `assets/measured.js`、`assets/measured.jsonl`、`assets/exec-measured.jsonl` | 逐机构实测读数（浏览器采样 + 离线执行采样）与实测传动比 |
| `scripts/build-data.mjs` | 数据构建管线：`node scripts/build-data.mjs` 可重新生成 `assets/data.js` |
| `scripts/merge-measured.mjs` | 把实测采样整理为 `assets/measured.js` |
| `serve.py` | 本地服务器（静态文件 + `/v/` 与深层链接回退到观看器） |
| `README.md`、`RESOURCE-MANIFEST.md` | 项目说明（中文） |

## 授权

- 代码、模型与中文译文：MIT（上游项目，见 `LICENSE`）。
- Brown 原文与原书插图：公有领域（1868 年出版）。
- three.js：MIT（`vendor/THREE-LICENSE`）。
- 本站新增界面文字与导读：可自由使用，请保留上游署名。
