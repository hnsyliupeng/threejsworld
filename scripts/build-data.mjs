// 把上游 mechanisms.wiki（MIT）的英文模型定义与中文译文合并为 assets/data.js。
// 数据源：data/movements.js（Brown 原文+家族）、movements/NNN/movement.js（零件/颜色/控件）、
//         i18n/zh/movements/NNN.js（中文标题/零件/工作原理）、i18n/zh/site.js（家族中文名）。
// 运行：node scripts/build-data.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const pad = n => String(n).padStart(3, '0');
function loadInSandbox(file, extra = {}) {
  const code = readFileSync(file, 'utf8');
  const sandbox = { window: {}, console, ...extra };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: file });
  return sandbox;
}

// 1) SITE + MOVEMENTS（英文主数据）
const s1 = loadInSandbox('data/movements.js');
const MOVEMENTS = s1.window.MOVEMENTS || s1.MOVEMENTS;
const familiesEn = (s1.window.SITE || {}).families || [];

// 2) 中文 UI 与家族名
const s2 = loadInSandbox('i18n/zh/site.js');
const I18N = s2.window.I18N || s2.I18N;
console.error('I18N families sample:', JSON.stringify(I18N.families).slice(0, 600));

// 3) 逐个合并模型定义与中文译文
const rows = [];
const missing = [];
for (const m of MOVEMENTS) {
  const n = m.n;
  let en = null, zh = null;
  try {
    let cap = null;
    loadInSandbox(`movements/${pad(n)}/movement.js`, { M507: { define: d => { cap = d; } } });
    en = cap;
  } catch (e) { /* 部分模型可能依赖辅助文件，失败则只用数据表 */ }
  try {
    let cap = null;
    loadInSandbox(`i18n/zh/movements/${pad(n)}.js`, { M507: { tr: (nn, o) => { cap = o; } } });
    zh = cap;
  } catch (e) { /* 缺译文时回退英文 */ }
  if (!en || !zh) missing.push({ n, en: !!en, zh: !!zh });

  const enParts = (en && en.parts) || [];
  const zhParts = (zh && zh.parts) || {};
  const parts = enParts.map(p => {
    const z = zhParts[p.key] || {};
    return { key: p.key, color: p.color || '#888', nameZh: z.name || p.name || '', noteZh: z.note || p.note || '' };
  });
  // 中文有但英文没有的零件
  for (const k of Object.keys(zhParts)) {
    if (!parts.some(p => p.key === k)) parts.push({ key: k, color: '#888', nameZh: zhParts[k].name || k, noteZh: zhParts[k].note || '' });
  }
  const controls = ((en && en.controls) || []).map(c => {
    const zc = (zh && zh.controls && zh.controls[c.id]) || {};
    return {
      id: c.id,
      labelZh: zc.label || c.label || c.id,
      labelEn: c.label || '',
      value: c.value != null ? String(c.value) : '',
      options: (c.options || []).map(o => ({
        v: String(o[0]),
        labelZh: (zc.options && zc.options[String(o[0])]) || String(o[1]),
        labelEn: String(o[1]),
      })),
    };
  });
  const readoutsZh = (zh && zh.readouts) || {};
  // 模型源码里写死的齿数参数（如 P.gear({teeth: 24})）——真实模型参数，标注来源
  let modelTeeth = [];
  try {
    modelTeeth = [...new Set([...readFileSync(`movements/${pad(n)}/movement.js`, 'utf8').matchAll(/teeth\s*:\s*(\d+)/g)].map(x => +x[1]))];
  } catch (e) { /* 无文件时留空 */ }
  // 模型源码中的命名数值参数（半径/齿数/行程/直径等），取自 movement.js 字面量并去重
  let srcParams = [];
  try {
    const src = readFileSync(`movements/${pad(n)}/movement.js`, 'utf8');
    const KW = /(teeth|radius|pitch|crank|stroke|bore|diameter|length|width|height|angle|count|spokes|grooves|slots|ratio|lead|screw|depth|thick|inner|outer)/i;
    for (const mm of src.matchAll(/([A-Za-z_$][\w$]*)\s*[:=]\s*(\d+(?:\.\d+)?)/g)) {
      const name = mm[1], val = parseFloat(mm[2]);
      if (!KW.test(name)) continue;
      if (!(val >= 2 || (val > 0 && val < 2 && /ratio|pitch|lead/i.test(name)))) continue;
      if (/^(id|n|number|value)$/i.test(name)) continue;
      if (!srcParams.some(q => q.name === name && q.v === val)) srcParams.push({ name, v: val });
      if (srcParams.length >= 10) break;
    }
  } catch (e) { /* 无文件时留空 */ }
  // Brown 英文原文中出现的数字（可能含图号引用），只作核对线索
  const textNums = [];
  for (const mm of (m.text || '').matchAll(/\d+(?:\.\d+)?/g)) {
    const ctx = (m.text || '').slice(Math.max(0, mm.index - 14), mm.index + mm[0].length + 10).replace(/\s+/g, ' ').trim();
    if (!textNums.some(t => t.v === mm[0] && t.ctx === ctx)) textNums.push({ v: mm[0], ctx });
    if (textNums.length >= 8) break;
  }
  rows.push({
    n, family: m.family,
    titleZh: (zh && zh.title) || m.title,
    titleEn: m.title,
    ledeZh: (zh && zh.lede) || (en && en.lede) || '',
    altZh: (zh && zh.alt) || (en && en.alt) || '',
    parts, controls, readoutsZh, modelTeeth, textNums, srcParams,
    howZh: (zh && zh.how) || (en && en.how) || [],
    noteZh: (zh && zh.note) || (en && en.note) || '',
    textZh: (zh && zh.text) || '',
    textEn: m.text || '',
    built: !!m.built,
  });
}

mkdirSync('assets', { recursive: true });
const payload = {
  generatedFrom: 'avsthiago/mechanisms-wiki (MIT) · i18n/zh 中文译文 · Brown 1868 原文（公有领域）',
  familiesEn, familiesZh: I18N.families || null, rows,
};
writeFileSync('assets/data.js',
  'window.MECH_DATA = ' + JSON.stringify(payload) + ';\n');
console.error(`rows=${rows.length} missing=${JSON.stringify(missing.slice(0, 20))} missingTotal=${missing.length}`);
console.error('sample#53:', JSON.stringify(rows.find(r => r.n === 53)).slice(0, 900));
