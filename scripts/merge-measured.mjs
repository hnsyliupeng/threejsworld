// 把实测读数整理成 assets/measured.js。
// 数据来源（按优先级）：
//   1) 浏览器实测 assets/measured.jsonl —— 无头 Chromium 逐个打开模型页面采样 HUD 读数
//   2) 离线执行 assets/exec-measured.jsonl —— 在 Node 中 stub 渲染层、真实运行模型 step() 收集 S.set 读数（浏览器缺失时兜底）
// 每条记录：rows=[[标签,末值,最小,最大,单位]...]；in/out（或恰好两个同单位读数）可算传动比时给出 ratio。
// 运行：node scripts/merge-measured.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

function loadJsonl(path) {
  const map = new Map();
  if (!existsSync(path)) return map;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      if (o && o.n && o.readouts && o.readouts.length) map.set(o.n, o);
    } catch { /* 跳过坏行 */ }
  }
  return map;
}

const browser = loadJsonl('assets/measured.jsonl');
const exec = loadJsonl('assets/exec-measured.jsonl');

function normUnit(u) {
  return String(u || '').replace(/^[-−–]/, '').trim();
}
function signedVal(r) {
  if (!Number.isFinite(r.last)) return r.last;
  const u = String(r.unit || '');
  return /^[-−–]/.test(u.trim()) ? -Math.abs(r.last) : r.last;
}
function rateOf(rec) {
  const rs = (rec.readouts || []).filter(r => Number.isFinite(r.last) && r.last !== 0)
    .map(r => ({ ...r, last: signedVal(r) }));
  if (rs.length < 2) return null;
  const byId = {}; rs.forEach(r => { byId[r.id] = r; });
  let a = byId.in, b = byId.out;
  if (!a || !b) {
    if (rs.length === 2 && normUnit(rs[0].unit) === normUnit(rs[1].unit)) { a = rs[0]; b = rs[1]; }
    else return null;
  }
  if (normUnit(a.unit) !== normUnit(b.unit)) return null;
  return { outIn: b.last / a.last, inLabel: a.label, outLabel: b.label, inV: a.last, outV: b.last, unit: normUnit(a.unit) };
}

const out = {};
let nBrowser = 0, nExec = 0, nRatio = 0;
const all = new Set([...browser.keys(), ...exec.keys()]);
for (const n of all) {
  const fromBrowser = browser.get(n);
  const rec = fromBrowser || exec.get(n);
  if (fromBrowser) nBrowser++; else nExec++;
  const rows = rec.readouts.filter(r => r.label).map(r => {
    const sv = signedVal(r);
    const neg = /^[-−–]/.test(String(r.unit || '').trim());
    const adj = v => (Number.isFinite(v) ? (neg ? -Math.abs(v) : v) : null);
    return [r.label, Number.isFinite(sv) ? sv : null, adj(r.min), adj(r.max), normUnit(r.unit)];
  });
  const ratio = rateOf(rec);
  if (ratio) nRatio++;
  out[n] = { rows, ratio, src: fromBrowser ? 'browser' : 'exec' };
}
writeFileSync('assets/measured.js', 'window.MEASURED = ' + JSON.stringify(out) + ';\n');
console.error(`entries=${Object.keys(out).length} browser=${nBrowser} execFallback=${nExec} withRatio=${nRatio}`);
