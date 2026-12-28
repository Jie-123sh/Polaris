#!/usr/bin/env node
// 把填好的 docs/usability-record.csv 汇总成报告 6.2 / Table 6.2 / NFR-05 要用的数字。
// 用法：node docs/usability-summary.mjs [csv路径]   默认读取 docs/usability-record.csv
// 只读 CSV、只打印结果，不改任何报告文件；没有记录时直接退出并提示。

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const csvPath = resolve(process.cwd(), process.argv[2] ?? resolve(here, 'usability-record.csv'));

if (!existsSync(csvPath)) {
  console.error(`找不到 ${csvPath}；先把 usability-record-template.csv 复制为 usability-record.csv 并填好。`);
  process.exit(1);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

const raw = readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
const [header, ...body] = parseCsv(raw);
if (!header) { console.error('CSV 为空。'); process.exit(1); }
const cols = header.map((h) => h.trim());
const records = body
  .map((cells) => Object.fromEntries(cols.map((c, i) => [c, (cells[i] ?? '').trim()])))
  .filter((r) => r.participant_code);

if (records.length === 0) {
  console.log('CSV 里还没有参与者记录（participant_code 全为空），没法汇总。');
  process.exit(0);
}

const isYes = (v) => /^(y|yes|true|1|是)$/i.test(v ?? '');
const parseTime = (v) => {
  if (!v) return null;
  if (/dnf/i.test(v)) return { sec: null, label: v };
  const m = v.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return { sec: null, label: v };
  return { sec: Number(m[1]) * 60 + Number(m[2]), label: `${m[1].padStart(2, '0')}:${m[2]}` };
};
const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

const STEPS = [
  ['S1', 's1_register_done'],
  ['S2', 's2_add_material_done'],
  ['S3', 's3_generate_done'],
  ['S4', 's4_one_round_done'],
  ['S5', 's5_say_direction_done'],
];

const warnings = [];
const rows = records.map((r) => {
  const code = r.participant_code;
  const stepY = STEPS.filter(([, key]) => isYes(r[key])).length;
  const declared = r.steps_unaided_of_5 === '' ? stepY : Number(r.steps_unaided_of_5);
  if (Number.isNaN(declared) || declared !== stepY) {
    warnings.push(`${code}: steps_unaided_of_5=${r.steps_unaided_of_5 || '空'} 与五步 Y 计数 ${stepY} 不一致，按五步计数处理`);
  }
  const time = parseTime(r.time_to_first_direction);
  if (!time || time.sec === null) warnings.push(`${code}: time_to_first_direction="${r.time_to_first_direction}" 无法解析，按未达标计时处理`);
  const clarity = Number(r.clarity_1_5);
  if (!Number.isFinite(clarity) || clarity < 1 || clarity > 5) warnings.push(`${code}: clarity_1_5="${r.clarity_1_5}" 不在 1–5，均值不计入`);
  return {
    code,
    steps: stepY,
    complete: stepY === 5,
    timeText: r.time_to_first_direction || '待测',
    timeSec: time && time.sec !== null ? time.sec : null,
    within10: time && time.sec !== null && time.sec <= 600,
    blocking: r.blocking_step || '',
    blockingQuote: r.blocking_quote || '',
    clarity: Number.isFinite(clarity) && clarity >= 1 && clarity <= 5 ? clarity : null,
  };
});

const n = rows.length;
const completed = rows.filter((r) => r.complete).length;
const within10 = rows.filter((r) => r.complete && r.within10).length;
const pass = n === 3 && within10 === 3;
if (n !== 3) warnings.push(`参与者应为小组 3 人（P1–P3），当前记录数 n=${n}`);
const times = rows.map((r) => r.timeSec).filter((s) => s !== null).sort((a, b) => a - b);
const median = times.length === 0 ? null : times.length % 2 ? times[(times.length - 1) / 2] : (times[times.length / 2 - 1] + times[times.length / 2]) / 2;
const clarityVals = rows.map((r) => r.clarity).filter((c) => c !== null);
const clarityMean = clarityVals.length ? clarityVals.reduce((a, b) => a + b, 0) / clarityVals.length : null;
const blockCount = new Map();
for (const r of rows) if (r.blocking) blockCount.set(r.blocking, (blockCount.get(r.blocking) ?? 0) + 1);
const topBlock = [...blockCount.entries()].sort((a, b) => b[1] - a[1])[0];

console.log(`记录数 n = ${n}`);
console.log(`完成全部 5 步（独立）：${completed}/${n}；10 分钟内完成：${within10}/${n}`);
console.log(`首次看到方向耗时：中位数 ${median === null ? '—' : fmt(median)}，范围 ${times.length ? `${fmt(times[0])}–${fmt(times[times.length - 1])}` : '—'}`);
console.log(`清晰度：均值 ${clarityMean === null ? '—' : clarityMean.toFixed(1)}，范围 ${clarityVals.length ? `${Math.min(...clarityVals)}–${Math.max(...clarityVals)}` : '—'}`);
console.log(`最常卡点：${topBlock ? `${topBlock[0]}（${topBlock[1]} 人）` : '未记录'}`);
console.log(`NFR-05 建议状态：${pass ? 'Verified' : 'Partially verified'}（口径：小组 3 人内部走查，3/3 且均在 10 分钟内；报告里要注明不是独立用户研究）`);
for (const step of STEPS) {
  const key = step[1];
  const yes = records.filter((r) => isYes(r[key])).length;
  console.log(`  ${step[0]} 独立完成：${yes}/${n}`);
}
if (warnings.length) { console.log('\n数据口径提醒：'); for (const w of warnings) console.log(`- ${w}`); }

console.log('\n--- Table 6.2 行（直接粘贴） ---');
for (const r of rows) {
  const bp = r.blocking ? `${r.blocking}${r.blockingQuote ? `: "${r.blockingQuote}"` : ''}` : '—';
  console.log(`| ${r.code} | ${r.steps}/5 | ${r.timeText} | ${bp} | ${r.clarity ?? '—'} |`);
}

console.log('\n--- 6.2 正文数字 ---');
console.log(`${within10}/${n} team members (internal walkthrough) completed all five steps from a new account within 10 minutes; median time to first direction ${median === null ? '—' : fmt(median)} (range ${times.length ? `${fmt(times[0])}–${fmt(times[times.length - 1])}` : '—'}); clarity mean ${clarityMean === null ? '—' : clarityMean.toFixed(1)} (range ${clarityVals.length ? `${Math.min(...clarityVals)}–${Math.max(...clarityVals)}` : '—'}).`);
