# 机构拆解图鉴 · threejsworld

**看机器是怎么动的。** 1868 年亨利·T·布朗（Henry T. Brown）在
《Five Hundred and Seven Mechanical Movements》中画下 507 个机构；
本站把这 507 个机构全部做成**可转动、可运行、可调参数的 3D 模型**，
并为每一个机构提供中文拆解：零件清单、工作原理、布朗原话、家族通则与观察任务。

资源来源是 mechanisms.wiki 及其开源仓库
[avsthiago/mechanisms-wiki](https://github.com/avsthiago/mechanisms-wiki)（MIT）——
全部模型、缩略图、观看器与中文译文已下载入库本仓库，资源明细见
[RESOURCE-MANIFEST.md](RESOURCE-MANIFEST.md)。本站在其上新增了中文图鉴应用与原创导读。

## 快速开始

不需要构建，没有服务器代码（一个可选的本地静态服务器除外）：

```bash
python3 serve.py 8000
# 打开 http://127.0.0.1:8000/
```

- 首页：搜索（中文/英文/编号）、14 个家族筛选、代表机构、家族导读、全部 507 张图鉴卡片。
- 点开任意机构：左侧是真实 3D 模型（拖拽旋转、滚轮缩放、点零件看说明、用模型内控件改变工作方式），
  右侧是逐件拆解——一句话原理、零件清单（颜色与模型对应）、工作原理步骤、
  **计算推导与参数分析**（家族公式推导 + 本机构真实参数表 + 可拖动参数实时计算与曲线）、
  布朗原话（中英对照）、家族通则（原理/公式/观察任务/应用）；12 个代表机构另有深度卡。
- 小提示：也可以直接双击 `index.html` 浏览图鉴与拆解文字，但内嵌 3D 需要上面的 HTTP 服务器。

## 动漫版 🎬

`anime.html` 是与标准版（根目录 `index.html`）功能完全一致的动漫风格版本：
漫画粗边框与硬阴影、糖果配色、贴纸徽章与吉祥物动画，数据与全部功能
（图鉴、拆解、3D、计算推导、实测读数）共用同一套资源，直接打开即可。
标准版顶部导航也有「🎨 动漫版」入口可互相切换。

## 数据如何构建

```bash
node scripts/build-data.mjs   # 重新生成 assets/data.js
```

构建脚本把三份上游数据合并为每机构一条中文拆解记录：英文模型定义
（`movements/NNN/movement.js`，提供零件与颜色）、中文译文
（`i18n/zh/movements/NNN.js`，提供中文标题/零件/步骤）与主数据表
（`data/movements.js`，提供家族与 Brown 原文）。家族导读、代表机构深度卡与计算推导库为本站原创，
分别位于 `assets/families-zh.js`、`assets/featured-zh.js`、`assets/calc-zh.js`。
参数表中的“实测读数”来自逐个打开模型采集其 HUD 实时读数（`scripts/merge-measured.mjs`，
原始采样见 `assets/measured.jsonl`，浏览器缺失时以离线执行模型代码的采样兜底），
由此计算每机构的实测传动比并预设到交互计算器中。

## 目录

```
index.html                  中文拆解图鉴应用（本站原创）
assets/                     data.js（构建产物）+ 家族导读 + 代表机构深度卡 + 计算推导库 calc-zh.js
movements/NNN/movement.js   507 个机构的 3D 模型（上游，MIT）
thumbs/NNN.webp             507 张模型截图（上游）
engine/  vendor/            观看器引擎与 three.js（上游，MIT；engine.js 有一处 /v/ 路径适配，见注释）
i18n/zh/  data/             中文译文与主数据（上游，MIT）
v/index.html                观看器外壳（上游中文版，置于 /v/ 供本站内嵌）
brown/  zh/                 上游静态页存档
serve.py                    本地服务器（含深层链接回退规则）
scripts/build-data.mjs      数据构建管线
RESOURCE-MANIFEST.md        全量资源入库清单
```

## 授权与出处

- 模型代码、英文说明与中文译文：上游项目 MIT 许可证（`LICENSE`），three.js MIT（`vendor/THREE-LICENSE`）。
- Brown 原文与原书插图：公有领域（1868）。
- 本站界面、家族导读与深度卡：原创撰写，可自由使用，请保留上游署名。

> 说明：有 5 个机构（No. 218、263、295、301、446）的模型文件依赖辅助加载脚本，
> 自动提取时取到了其中文零件清单但未取到英文控件定义；其 3D 模型本身完整可用。
