/* NGN 专项训练 — 题型定义、校验、评分与渲染（Stage 4）。
与现有架构一致：NGN 题放在同一个加密题库文件的 bank.ngn 数组里，
用同一把数据密钥加密、一次登录解锁；不需要新的加载文件
（js/data-loader.js 只校验外层文件结构，ngn 在加密载荷内）。
本文件不碰 js/crypto.js 与 js/data-loader.js。
浏览器 + Node 通用（UMD，与 js/crypto.js 相同的写法）。

计分规则（按《Strategies for Student Success on the NGN Test Items》
第 2 章与各章说明的总述，不复制书中任何题目）：
- 多数 NGN 题型按点给分（partial credit）：答对的点得分，答错的点不得分；
- Drop-Down Rationale 与 Drag-and-Drop Rationale：无部分分，必须整题全对才得分；
- Matrix（单选/多选）：每行独立计分；
- Bow-Tie：中间条件 1 分，每个正确行动 1 分，每个正确监测参数 1 分；
- Highlight：每个正确高亮 1 分，错选不得分（不扣分）；
- Ordering：每个位置放对 1 分；
- Select N：每选对一项 1 分，满分 = N。
本站只训练 NGN 题型格式，不是 CAT 自适应模拟，没有自适应算法与
校准题库，不预测 NCLEX 结果。

数据格式（每题）：
{
id: "NGN001", type: "bowtie" | "trend" | "matrix-choice" |
"matrix-response" | "dropdown-cloze" | "dropdown-rationale" |
"dropdown-table" | "drag-table" | "drag-cloze" | "drag-rationale" |
"highlight-text" | "highlight-table" | "select-n" | "ordering",
category: "Medical-Surgical", skill: "Recognize Cues"（六项之一）,
stem: "题干（指令）",
case: { title: "病例标题", tabs: { "Health History": "...",...}},
phase: "进入本阶段的新资料（仅 Unfolding Case Study 的后续题）",
caseId: "CASE-A", caseOrder: 1, // 仅 Unfolding Case Study 的题
data: {... 按题型}, answer: {... 按题型},
rationale: "解析", takeaway: "要点", difficulty: 1-3, sample: true
}
各题型的 data / answer 结构见 validateNGNItem 里的注释。 */
(function (root, factory) {
if (typeof module!== 'undefined' && module.exports) {
module.exports = factory();
} else {
root.NCLEXNGN = factory();
}
})(typeof self!== 'undefined'? self: globalThis, function () {
'use strict';

var TYPES = {
'bowtie': 'Bow-Tie（蝴蝶题）',
'trend': 'Trend（趋势题）',
'matrix-choice': 'Matrix 单选（矩阵单选）',
'matrix-response': 'Matrix 多选（矩阵多选）',
'dropdown-cloze': 'Drop-Down Cloze（下拉填空）',
'dropdown-rationale': 'Drop-Down Rationale（下拉推理）',
'dropdown-table': 'Drop-Down in Table（表格下拉）',
'drag-table': 'Drag-and-Drop in Table（拖拽表格）',
'drag-cloze': 'Drag-and-Drop Cloze（拖拽填空）',
'drag-rationale': 'Drag-and-Drop Rationale（拖拽推理）',
'highlight-text': 'Highlight in Text（文本高亮）',
'highlight-table': 'Highlight in Table（表格高亮）',
'select-n': 'Multiple Response Select N（选 N 项）',
'ordering': 'Ordering（排序题）'
};

var SKILLS = ['Recognize Cues', 'Analyze Cues', 'Prioritize Hypotheses',
'Generate Solutions', 'Take Action', 'Evaluate Outcomes'];
var SKILL_ZH = {
'Recognize Cues': '识别线索', 'Analyze Cues': '分析线索',
'Prioritize Hypotheses': '优先假设', 'Generate Solutions': '制定方案',
'Take Action': '采取行动', 'Evaluate Outcomes': '评价结果'
};

function isObj(x) { return x && typeof x === 'object' &&!Array.isArray(x);}
  // Handle whose getAnswer always reads the container's CURRENT render.
  function handleFor(container) {
    return { getAnswer: function () {
      var h = container._ngnHolder;
      return h && h.fn ? h.fn() : null;
    } };
  }
function isNonEmptyStr(x) { return typeof x === 'string' && x.trim().length > 0;}
function isStrArr(a) {
return Array.isArray(a) && a.length > 0 &&
a.every(function (s) { return isNonEmptyStr(s);});
}
function uniq(a) { return a.filter(function (v, i) { return a.indexOf(v) === i;});}

/* ---------- 校验 ---------- */
// 返回错误字符串数组；空数组 = 通过。
function validateNGNItem(q) {
var errs = [];
if (!isObj(q)) return ['题目不是对象。'];
if (!isNonEmptyStr(q.id)) errs.push('缺少 id。');
if (!TYPES[q.type]) errs.push('type 非法：' + q.type + '。');
if (!isNonEmptyStr(q.category)) errs.push(q.id + '：缺少 category。');
if (SKILLS.indexOf(q.skill) === -1) errs.push(q.id + '：skill 必须是六项临床判断技能之一。');
if (!isNonEmptyStr(q.stem)) errs.push(q.id + '：缺少 stem。');
if (!isNonEmptyStr(q.rationale)) errs.push(q.id + '：缺少 rationale（解析）。');
if (q.difficulty!== undefined && [1, 2, 3].indexOf(q.difficulty) === -1) errs.push(q.id + '：difficulty 必须是 1-3。');
if (q.case!== undefined) {
if (!isObj(q.case)) errs.push(q.id + '：case 必须是对象。'); else if (q.case.title !== undefined && !isNonEmptyStr(q.case.title)) errs.push(q.id + '：case.title 为空。');
if (q.case.tabs!== undefined &&!isObj(q.case.tabs)) errs.push(q.id + '：case.tabs 必须是对象。');
}
if (q.caseId!== undefined &&!isNonEmptyStr(q.caseId)) errs.push(q.id + '：caseId 为空。');
var d = q.data || {}, a = q.answer;
if (!isObj(d)) { errs.push(q.id + '：缺少 data。'); return errs;}
if (a === undefined) { errs.push(q.id + '：缺少 answer。'); return errs;}

function checkOptionsList(list, where) {
if (!isStrArr(list)) errs.push(q.id + '：' + where + ' 必须是非空字符串数组。');
else if (uniq(list).length!== list.length) errs.push(q.id + '：' + where + ' 有重复项。');
}
switch (q.type) {
case 'bowtie':
// data: {conditionOptions, actionOptions, parameterOptions,
// actionCount, parameterCount}
// answer: {condition, actions:[], parameters:[]}
checkOptionsList(d.conditionOptions, 'data.conditionOptions');
checkOptionsList(d.actionOptions, 'data.actionOptions');
checkOptionsList(d.parameterOptions, 'data.parameterOptions');
if (d.actionCount!== 2 || d.parameterCount!== 2) errs.push(q.id + '：Bow-Tie 行动与监测参数各选 2 项。');
if (!isObj(a)) errs.push(q.id + '：answer 必须是对象。');
else {
if (d.conditionOptions && d.conditionOptions.indexOf(a.condition) === -1) errs.push(q.id + '：answer.condition 不在选项中。');
if (!Array.isArray(a.actions) || a.actions.length!== 2) errs.push(q.id + '：answer.actions 必须是 2 项。');
else a.actions.forEach(function (x) { if (d.actionOptions.indexOf(x) === -1) errs.push(q.id + '：answer.actions 含非法项。');});
if (!Array.isArray(a.parameters) || a.parameters.length!== 2) errs.push(q.id + '：answer.parameters 必须是 2 项。');
else a.parameters.forEach(function (x) { if (d.parameterOptions.indexOf(x) === -1) errs.push(q.id + '：answer.parameters 含非法项。');});
}
break;
case 'trend':
// data: {table:{times:[], rows:[{label, values:[]}]}, notes}
// answer: {correct:[字母], selectN}（selectN 缺省 = 全选对）
if (!isObj(d.table) ||!isStrArr(d.table.times)) errs.push(q.id + '：data.table.times 缺失。');
if (!Array.isArray(d.table.rows) ||!d.table.rows.length) errs.push(q.id + '：data.table.rows 缺失。');
else d.table.rows.forEach(function (r, i) {
if (!isNonEmptyStr(r.label)) errs.push(q.id + '：table 第 ' + (i + 1) + ' 行缺少 label。');
if (!Array.isArray(r.values) || r.values.length!== d.table.times.length) errs.push(q.id + '：table 第 ' + (i + 1) + ' 行 values 长度必须等于时间点数。');
});
checkOptionsList(q.options, 'options');
checkSelectNAnswer(q, a, errs);
break;
case 'matrix-choice':
// data: {rows:[{label, options:[]}]} answer: [每行正确选项下标]
if (!Array.isArray(d.rows) || d.rows.length < 2) errs.push(q.id + '：matrix 至少需要 2 行。');
else d.rows.forEach(function (r, i) {
if (!isNonEmptyStr(r.label)) errs.push(q.id + '：第 ' + (i + 1) + ' 行缺少 label。');
checkOptionsList(r.options, '第 ' + (i + 1) + ' 行 options');
});
if (!Array.isArray(a) || a.length!== (d.rows || []).length) errs.push(q.id + '：answer 长度必须等于行数。');
else a.forEach(function (idx, i) {
if (typeof idx!== 'number' || idx < 0 || (d.rows[i] && idx >= d.rows[i].options.length)) errs.push(q.id + '：answer 第 ' + (i + 1) + ' 行下标越界。');
});
break;
case 'matrix-response':
// data 同 matrix-choice；answer: [[每行正确选项下标...],...]
if (!Array.isArray(d.rows) || d.rows.length < 2) errs.push(q.id + '：matrix 至少需要 2 行。');
else d.rows.forEach(function (r, i) {
if (!isNonEmptyStr(r.label)) errs.push(q.id + '：第 ' + (i + 1) + ' 行缺少 label。');
checkOptionsList(r.options, '第 ' + (i + 1) + ' 行 options');
});
if (!Array.isArray(a) || a.length!== (d.rows || []).length) errs.push(q.id + '：answer 长度必须等于行数。');
else a.forEach(function (rowAns, i) {
if (!Array.isArray(rowAns) ||!rowAns.length) errs.push(q.id + '：answer 第 ' + (i + 1) + ' 行至少选 1 项。');
else rowAns.forEach(function (idx) {
if (typeof idx!== 'number' || idx < 0 || (d.rows[i] && idx >= d.rows[i].options.length)) errs.push(q.id + '：answer 第 ' + (i + 1) + ' 行下标越界。');
});
});
break;
case 'dropdown-cloze': case 'dropdown-rationale':
case 'drag-cloze': case 'drag-rationale':
// data: {segments:[...], blanks:[{options:[]}]}
// segments 长度 = blanks 长度 + 1；answer: [每空正确选项下标]
if (!isStrArr(d.segments)) errs.push(q.id + '：data.segments 必须是非空字符串数组。');
if (!Array.isArray(d.blanks) ||!d.blanks.length) errs.push(q.id + '：data.blanks 至少 1 个空。');
else d.blanks.forEach(function (b, i) { checkOptionsList(b.options, '第 ' + (i + 1) + ' 空 options');});
if (Array.isArray(d.segments) && Array.isArray(d.blanks) && d.segments.length!== d.blanks.length + 1) errs.push(q.id + '：segments 数量必须 = blanks 数量 + 1。');
if (!Array.isArray(a) || a.length!== (d.blanks || []).length) errs.push(q.id + '：answer 长度必须等于空数。');
else a.forEach(function (idx, i) {
if (typeof idx!== 'number' || idx < 0 || (d.blanks[i] && idx >= d.blanks[i].options.length)) errs.push(q.id + '：answer 第 ' + (i + 1) + ' 空下标越界。');
});
break;
case 'dropdown-table': case 'drag-table':
// data: {rows:[{label, options:[]}]} answer: [每行正确选项下标]
if (!Array.isArray(d.rows) || d.rows.length < 2) errs.push(q.id + '：表格至少需要 2 行。');
else d.rows.forEach(function (r, i) {
if (!isNonEmptyStr(r.label)) errs.push(q.id + '：第 ' + (i + 1) + ' 行缺少 label。');
checkOptionsList(r.options, '第 ' + (i + 1) + ' 行 options');
});
if (!Array.isArray(a) || a.length!== (d.rows || []).length) errs.push(q.id + '：answer 长度必须等于行数。');
else a.forEach(function (idx, i) {
if (typeof idx!== 'number' || idx < 0 || (d.rows[i] && idx >= d.rows[i].options.length)) errs.push(q.id + '：answer 第 ' + (i + 1) + ' 行下标越界。');
});
break;
case 'highlight-text':
// data: {segments:[{text, correct}]} answer 由 correct 推导，不另设
if (!Array.isArray(d.segments) || d.segments.length < 2) errs.push(q.id + '：highlight-text 至少需要 2 个片段。');
else {
var nCorrect = 0;
d.segments.forEach(function (s, i) {
if (!isNonEmptyStr(s.text)) errs.push(q.id + '：第 ' + (i + 1) + ' 片段缺少 text。');
if (typeof s.correct!== 'boolean') errs.push(q.id + '：第 ' + (i + 1) + ' 片段 correct 必须是布尔值。');
if (s.correct) nCorrect++;
});
if (!nCorrect) errs.push(q.id + '：highlight-text 至少 1 个正确片段。');
if (nCorrect === d.segments.length) errs.push(q.id + '：highlight-text 不能全部片段都正确。');
}
break;
case 'highlight-table':
// data: {columns:[], rows:[{label, cells:[{text, correct}]}]}
if (!isStrArr(d.columns)) errs.push(q.id + '：data.columns 缺失。');
if (!Array.isArray(d.rows) ||!d.rows.length) errs.push(q.id + '：data.rows 缺失。');
else d.rows.forEach(function (r, i) {
if (!isNonEmptyStr(r.label)) errs.push(q.id + '：第 ' + (i + 1) + ' 行缺少 label。');
if (!Array.isArray(r.cells) || r.cells.length!== (d.columns || []).length) errs.push(q.id + '：第 ' + (i + 1) + ' 行 cells 数量必须等于列数。');
else r.cells.forEach(function (c, j) {
if (!isNonEmptyStr(c.text)) errs.push(q.id + '：第 ' + (i + 1) + ' 行第 ' + (j + 1) + ' 列缺少 text。');
if (typeof c.correct!== 'boolean') errs.push(q.id + '：第 ' + (i + 1) + ' 行第 ' + (j + 1) + ' 列 correct 必须是布尔值。');
});
});
break;
case 'select-n':
// options:[...] answer: {correct:[字母], selectN}
checkOptionsList(q.options, 'options');
checkSelectNAnswer(q, a, errs);
break;
case 'ordering':
// data: {items:[...]} answer: [按正确顺序排列的 items 下标]
checkOptionsList(d.items, 'data.items');
if (!Array.isArray(a) || a.length!== (d.items || []).length) errs.push(q.id + '：answer 长度必须等于 items 数量。');
else if (uniq(a).length!== a.length || a.some(function (x) { return typeof x!== 'number' || x < 0 || x >= d.items.length;})) errs.push(q.id + '：answer 必须是 items 下标的一个排列。');
break;
}
return errs;
}
function checkSelectNAnswer(q, a, errs) {
if (!isObj(a) ||!Array.isArray(a.correct) ||!a.correct.length) {
errs.push(q.id + '：answer.correct 必须是非空字母数组。'); return;
}
var maxLetter = String.fromCharCode(65 + (q.options || []).length - 1);
a.correct.forEach(function (letter) {
if (letter.length!== 1 || letter < 'A' || letter > maxLetter) errs.push(q.id + '：answer.correct 含不存在的选项 ' + letter + '。');
});
if (uniq(a.correct).length!== a.correct.length) errs.push(q.id + '：answer.correct 有重复。');
if (a.selectN!== undefined && a.selectN!== a.correct.length) errs.push(q.id + '：selectN 必须等于 correct 的数量。');
}
function validateNGNBank(list) {
var errs = [];
if (!Array.isArray(list)) return ['NGN 题库不是数组。'];
var seen = {};
list.forEach(function (q) {
if (q && q.id) {
if (seen[q.id]) errs.push('id 重复：' + q.id + '。');
seen[q.id] = true;
}
validateNGNItem(q).forEach(function (e) { errs.push(e);});
});
return errs;
}

/* ---------- 满分与计分说明 ---------- */
function maxPoints(q) {
var d = q.data || {};
switch (q.type) {
case 'bowtie': return 1 + d.actionCount + d.parameterCount;
case 'trend': case 'select-n': return (q.answer.correct || []).length;
case 'matrix-choice': return (d.rows || []).length;
case 'matrix-response': return (q.answer || []).reduce(function (s, r) { return s + r.length;}, 0);
case 'dropdown-cloze': case 'dropdown-rationale':
case 'drag-cloze': case 'drag-rationale': return (d.blanks || []).length;
case 'dropdown-table': case 'drag-table': return (d.rows || []).length;
case 'highlight-text': return (d.segments || []).filter(function (s) { return s.correct;}).length;
case 'highlight-table': {
var n = 0;
(d.rows || []).forEach(function (r) { (r.cells || []).forEach(function (c) { if (c.correct) n++;});});
return n;
}
case 'ordering': return (d.items || []).length;
default: return 0;
}
}
function scoringNote(q) {
switch (q.type) {
case 'dropdown-rationale': case 'drag-rationale':
return '计分：无部分分——必须全部填对才得分（整题 ' + maxPoints(q) + ' 分，全对得满分，否则 0 分）。';
case 'bowtie':
return '计分：按点给分——最可能的情况 1 分，每个正确行动 1 分，每个正确监测参数 1 分，共 ' + maxPoints(q) + ' 分。';
case 'matrix-choice': case 'matrix-response':
return '计分：按点给分——矩阵每行独立计分，共 ' + maxPoints(q) + ' 分。';
case 'ordering':
return '计分：按点给分——每个位置放对得 1 分，共 ' + maxPoints(q) + ' 分。';
default:
return '计分：按点给分——每选对 / 填对一项得 1 分，选错不得分（不扣分），共 ' + maxPoints(q) + ' 分。';
}
}

/* ---------- 评分（纯函数；answer 为用户作答，结构见各题型） ---------- */
// 返回 {earned, max, score(0..1), full, detail:[{label, correct}]}
function gradeNGN(q, ans) {
var max = maxPoints(q), earned = 0, detail = [];
var d = q.data || {}, a = q.answer;
function pt(label, ok) { detail.push({ label: label, correct:!!ok}); if (ok) earned++;}
switch (q.type) {
case 'bowtie': {
ans = ans || {};
pt('最可能的情况', ans.condition === a.condition);
(a.actions || []).forEach(function (x, i) {
pt('行动 ' + (i + 1), (ans.actions || []).indexOf(x)!== -1);
});
(a.parameters || []).forEach(function (x, i) {
pt('监测参数 ' + (i + 1), (ans.parameters || []).indexOf(x)!== -1);
});
break;
}
case 'trend': case 'select-n': {
ans = ans || [];
var sel = ans.map(String);
(a.correct || []).forEach(function (letter) { pt('选项 ' + letter, sel.indexOf(letter)!== -1);});
break;
}
case 'matrix-choice': {
ans = ans || [];
(d.rows || []).forEach(function (r, i) { pt(r.label, ans[i] === a[i]);});
break;
}
case 'matrix-response': {
ans = ans || [];
(d.rows || []).forEach(function (r, i) {
(a[i] || []).forEach(function (idx) {
pt(r.label + '：' + r.options[idx], (ans[i] || []).indexOf(idx)!== -1);
});
});
break;
}
case 'dropdown-cloze': case 'drag-cloze':
case 'dropdown-table': case 'drag-table': {
ans = ans || [];
var allOk = true;
(a || []).forEach(function (idx, i) {
var ok = ans[i] === idx;
if (!ok) allOk = false;
pt('第 ' + (i + 1) + ' 项', ok);
});
if (q.type === 'dropdown-table' || q.type === 'drag-table') { /* partial per row, nothing extra */}
break;
}
case 'dropdown-rationale': case 'drag-rationale': {
ans = ans || [];
var okAll = (a || []).every(function (idx, i) { return ans[i] === idx;}) && ans.length === a.length;
(a || []).forEach(function (idx, i) { pt('第 ' + (i + 1) + ' 空', ans[i] === idx);});
// 无部分分：不全对则 0 分。
if (!okAll) earned = 0;
break;
}
case 'highlight-text': {
ans = ans || [];
(d.segments || []).forEach(function (s, i) {
if (s.correct) pt('高亮：' + s.text.slice(0, 18), ans.indexOf(i)!== -1);
});
break;
}
case 'highlight-table': {
ans = ans || [];
(d.rows || []).forEach(function (r, i) {
(r.cells || []).forEach(function (c, j) {
if (c.correct) pt(r.label + ' / ' + c.text.slice(0, 18), ans.indexOf(i + ':' + j)!== -1);
});
});
break;
}
case 'ordering': {
ans = ans || [];
(a || []).forEach(function (idx, pos) { pt('第 ' + (pos + 1) + ' 位', ans[pos] === idx);});
break;
}
}
return { earned: earned, max: max, score: max? earned / max: 0, full: max > 0 && earned === max, detail: detail};
}

/* ---------- 渲染（浏览器 DOM；Node 测试用 jsdom） ---------- */
function esc(s) {
return String(s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
});
}
function el(tag, cls, text) {
var e = document.createElement(tag);
if (cls) e.className = cls;
if (text!== undefined && text!== null) e.textContent = text;
return e;
}
// 渲染病例（medical record 式标签页）。返回元素；无 case 时返回 null。
function renderCase(caseObj, phase) {
if (!caseObj &&!phase) return null;
var wrap = el('div', 'ngn-case');
if (caseObj) {
if (caseObj.title) wrap.appendChild(el('h3', 'ngn-case-title', caseObj.title));
var tabs = caseObj.tabs || {};
Object.keys(tabs).forEach(function (name) {
var sec = el('div', 'ngn-case-tab');
sec.appendChild(el('h4', '', name));
var p = el('p', '');
p.innerHTML = esc(tabs[name]).replace(/\n/g, '<br>');
sec.appendChild(p);
wrap.appendChild(sec);
});
}
if (phase) {
var ph = el('div', 'ngn-phase');
ph.appendChild(el('h4', '', '病情进展（新资料）'));
var pp = el('p', '');
pp.innerHTML = esc(phase).replace(/\n/g, '<br>');
ph.appendChild(pp);
wrap.appendChild(ph);
}
return wrap;
}

// renderNGNItem(container, q, opts) — opts: {answer, submitted, disabled}
// 返回 {getAnswer()}。作答结构与 gradeNGN 的 ans 参数一致。
function renderNGNItem(container, q, opts) {
opts = opts || {};
var submitted =!!opts.submitted;
var disabled = submitted ||!!opts.disabled;
var ans = opts.answer!== undefined? opts.answer: defaultAnswer(q);
container.innerHTML = '';
var d = q.data || {}, a = q.answer;
    // Live answer handle: drag / bow-tie interactions re-render the item,
    // so the handle returned to the app must always read the CURRENT
    // render's answer, not the first render's closure. Every render sets
    // container._ngnHolder.fn; H() delegates to it.
    if (!container._ngnHolder) container._ngnHolder = {};
    function H() {
      return { getAnswer: function () {
        var h = container._ngnHolder;
        return h && h.fn ? h.fn() : null;
      } };
    }

// 真拖拽（Pointer Events）：按下拖出 token，拖到空格松手放入；
// 轻点 token 再点空格的点选放入仍保留（触屏备用）。
// canDrop(slotEl) 判断该空格能否接受这个 token；onDrop(slotEl) 执行放入。
function attachTokenDrag(tokenEl, canDrop, onDrop) {
tokenEl.addEventListener('pointerdown', function (e) {
if (tokenEl.disabled) return;
if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
var startX = e.clientX, startY = e.clientY;
var dragging = false, ghost = null, overEl = null;
function clearHints() {
Array.prototype.forEach.call(container.querySelectorAll('.ngn-drop-hint'), function (s) { s.classList.remove('ngn-drop-hint'); });
Array.prototype.forEach.call(container.querySelectorAll('.ngn-drop-over'), function (s) { s.classList.remove('ngn-drop-over'); });
}
function slotFromEvent(ev) {
var t = ev.target && ev.target.closest ? ev.target.closest('.ngn-slot') : null;
if (t && container.contains(t)) return t;
if (typeof document.elementFromPoint === 'function' && ev.clientX !== undefined) {
var el2 = document.elementFromPoint(ev.clientX, ev.clientY);
var s2 = el2 && el2.closest ? el2.closest('.ngn-slot') : null;
if (s2 && container.contains(s2)) return s2;
}
return null;
}
function onMove(ev) {
var dx = (ev.clientX || 0) - (startX || 0), dy = (ev.clientY || 0) - (startY || 0);
if (!dragging && Math.sqrt(dx * dx + dy * dy) > 8) {
dragging = true;
ghost = document.createElement('div');
ghost.className = 'ngn-drag-ghost';
ghost.textContent = tokenEl.textContent;
document.body.appendChild(ghost);
tokenEl.classList.add('dragging');
Array.prototype.forEach.call(container.querySelectorAll('.ngn-slot'), function (s) {
if (!s.disabled && canDrop(s)) s.classList.add('ngn-drop-hint');
});
}
if (dragging) {
if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; }
var over = slotFromEvent(ev);
if (over !== overEl) {
if (overEl) overEl.classList.remove('ngn-drop-over');
overEl = over;
if (overEl && canDrop(overEl)) overEl.classList.add('ngn-drop-over');
}
}
}
function onUp(ev) {
window.removeEventListener('pointermove', onMove);
window.removeEventListener('pointerup', onUp);
window.removeEventListener('pointercancel', onUp);
tokenEl.classList.remove('dragging');
if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
clearHints();
if (dragging) {
var target = slotFromEvent(ev);
if (target && canDrop(target)) onDrop(target);
}
}
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
});
}

function markCorrectness(node, isCorrect, isChosen) {
if (!submitted) return;
if (isCorrect) node.classList.add('ngn-correct');
else if (isChosen) node.classList.add('ngn-wrong');
}
function note(text) {
var p = el('p', 'muted ngn-hint', text);
container.appendChild(p);
return p;
}

if (q.type === 'bowtie') {
note('拖动选项到同一类的空格，或点一个选项、再点空格；点已填的空格可清空。情况 1 项、行动 2 项、监测参数 2 项。');
var grid = el('div', 'ngn-bowtie-diagram');
var selected = container._ngnSel || null;
      function setSelected(v) { selected = v; container._ngnSel = v; Array.prototype.forEach.call(container.querySelectorAll('.ngn-token'), function (t) { t.classList.toggle('selected', t.textContent === v); }); }
var slots = { condition: ans.condition || null, actions: (ans.actions || []).slice(), parameters: (ans.parameters || []).slice()};
function syncSlots() {
ans = { condition: slots.condition, actions: slots.actions.slice(), parameters: slots.parameters.slice()};
}
function slotBox(title, key, capacity, cls) {
var box = el('div', 'ngn-slotbox' + (cls ? ' ' + cls : ''));
box.appendChild(el('h4', '', title));
var list = el('div', 'ngn-slots');
for (var i = 0; i < capacity; i++) {
(function (idx) {
var s = el('button', 'ngn-slot', '');
s.type = 'button';
s.disabled = disabled;
s.setAttribute('data-key', key);
var val = key === 'condition'? slots.condition: slots[key][idx];
s.textContent = val || '（点此处放入）';
if (submitted && val) markCorrectness(s, key === 'condition'? val === a.condition: (key === 'actions'? a.actions.indexOf(val)!== -1: a.parameters.indexOf(val)!== -1), true);
s.addEventListener('click', function () {
if (selected) {
var cat = d.conditionOptions.indexOf(selected)!== -1 ? 'condition' : d.actionOptions.indexOf(selected)!== -1 ? 'actions' : d.parameterOptions.indexOf(selected)!== -1 ? 'parameters' : null;
if (cat !== key) return;
if (key === 'condition') slots.condition = selected;
else {
var arr = slots[key];
if (arr.indexOf(selected) === -1) {
if (arr.length < capacity) arr.push(selected);
else arr[idx] = selected;
}
}
container._ngnSel = null; syncSlots(); renderNGNItem(container, q, { answer: ans, submitted: submitted});
} else {
if (key === 'condition') slots.condition = null;
else slots[key] = slots[key].filter(function (v, j) { return j!== idx;});
syncSlots(); renderNGNItem(container, q, { answer: ans, submitted: submitted});
}
});
list.appendChild(s);
})(i);
}
box.appendChild(list);
return box;
}
function tokenCol(title, options) {
var col = el('div', 'ngn-tokens');
col.appendChild(el('h4', '', title));
options.forEach(function (opt) {
var b = el('button', 'ngn-token' + (selected === opt? ' selected': ''), opt);
b.type = 'button';
b.disabled = disabled;
var placed = opt === slots.condition || slots.actions.indexOf(opt)!== -1 || slots.parameters.indexOf(opt)!== -1;
if (placed) b.classList.add('placed');
if (submitted) {
var isC = opt === a.condition || a.actions.indexOf(opt)!== -1 || a.parameters.indexOf(opt)!== -1;
markCorrectness(b, isC, placed);
}
b.addEventListener('click', function () { setSelected(selected === opt ? null : opt); });
(function (tok, val) {
var cat = d.conditionOptions.indexOf(val)!== -1 ? 'condition' : d.actionOptions.indexOf(val)!== -1 ? 'actions' : 'parameters';
attachTokenDrag(tok, function (slotEl) { return slotEl.getAttribute('data-key') === cat; }, function (slotEl) { setSelected(val); slotEl.click(); });
})(b, opt);
col.appendChild(b);
});
return col;
}
grid.appendChild(slotBox('护理行动（2 项）', 'actions', 2, 'ngn-wing ngn-wing-left'));
grid.appendChild(slotBox('最可能的情况（1 项）', 'condition', 1, 'ngn-knot'));
grid.appendChild(slotBox('监测参数（2 项）', 'parameters', 2, 'ngn-wing ngn-wing-right'));
container.appendChild(grid);
var tokRow = el('div', 'ngn-bowtie');
tokRow.appendChild(tokenCol('护理行动选项', d.actionOptions));
tokRow.appendChild(tokenCol('可能的情况选项', d.conditionOptions));
tokRow.appendChild(tokenCol('监测参数选项', d.parameterOptions));
container.appendChild(tokRow);
container._ngnHolder.fn = function () { return { condition: slots.condition, actions: slots.actions.slice(), parameters: slots.parameters.slice()};};
      return H();
}

if (q.type === 'trend') {
var table = el('table', 'data-table ngn-table');
var head = '<tr><th>项目</th>' + d.table.times.map(function (t) { return '<th>' + esc(t) + '</th>';}).join('') + '</tr>';
var body = d.table.rows.map(function (r) {
return '<tr><td>' + esc(r.label) + '</td>' + r.values.map(function (v) { return '<td>' + esc(v) + '</td>';}).join('') + '</tr>';
}).join('');
table.innerHTML = head + body;
container.appendChild(table);
if (d.notes) container.appendChild(el('p', 'muted', d.notes));
return renderOptions(container, q, ans, disabled, submitted, markCorrectness, a.selectN);
}

if (q.type === 'matrix-choice' || q.type === 'matrix-response') {
var multi = q.type === 'matrix-response';
note(multi? '每行可多选，至少选 1 项。': '每行选 1 项。');
var tbl = el('table', 'data-table ngn-table');
(d.rows || []).forEach(function (row, ri) {
var tr = document.createElement('tr');
var td0 = el('td', 'ngn-rowlabel', row.label);
tr.appendChild(td0);
row.options.forEach(function (opt, oi) {
var td = document.createElement('td');
var lab = el('label', 'ngn-matrix-cell');
var input = document.createElement('input');
input.type = multi? 'checkbox': 'radio';
input.name = 'ngn-mx-' + q.id + '-' + ri;
input.disabled = disabled;
input.checked = multi? (ans[ri] || []).indexOf(oi)!== -1: ans[ri] === oi;
input.addEventListener('change', function () {
if (multi) {
var cur = (ans[ri] || []).slice();
if (input.checked && cur.indexOf(oi) === -1) cur.push(oi);
if (!input.checked) cur = cur.filter(function (v) { return v!== oi;});
ans[ri] = cur;
} else ans[ri] = oi;
});
lab.appendChild(input);
lab.appendChild(document.createTextNode(' ' + opt));
if (submitted) markCorrectness(lab, multi? (a[ri] || []).indexOf(oi)!== -1: a[ri] === oi, input.checked);
td.appendChild(lab);
tr.appendChild(td);
});
tbl.appendChild(tr);
});
container.appendChild(tbl);
container._ngnHolder.fn = function () { return ans;};
      return H();
}

if (q.type === 'dropdown-cloze' || q.type === 'dropdown-rationale' ||
q.type === 'drag-cloze' || q.type === 'drag-rationale') {
var isDrag = q.type === 'drag-cloze' || q.type === 'drag-rationale';
var blanks = d.blanks || [];
var cur = (ans || []).slice();
while (cur.length < blanks.length) cur.push(-1);
if (isDrag) {
note('拖动选项到空格，或点一个选项、再点空格；点已填的空格可清空。');
var sel2 = container._ngnSel || null;
        function setSel2(v) { sel2 = v; container._ngnSel = v; Array.prototype.forEach.call(container.querySelectorAll('.ngn-token'), function (t) { t.classList.toggle('selected', t.textContent === v); }); }
var sent = el('div', 'ngn-cloze');
(d.segments || []).forEach(function (seg, i) {
sent.appendChild(document.createTextNode(seg + ' '));
if (i < blanks.length) {
(function (bi) {
var slot = el('button', 'ngn-slot inline', cur[bi] >= 0? blanks[bi].options[cur[bi]]: '选一项');
slot.type = 'button'; slot.disabled = disabled;
if (submitted && cur[bi] >= 0) markCorrectness(slot, cur[bi] === a[bi], true);
slot.addEventListener('click', function () {
if (sel2!== null && sel2!== undefined) { cur[bi] = blanks[bi].options.indexOf(sel2); container._ngnSel = null; }
else cur[bi] = -1;
renderNGNItem(container, q, { answer: cur.slice(), submitted: submitted});
});
sent.appendChild(slot);
sent.appendChild(document.createTextNode(' '));
})(i);
}
});
container.appendChild(sent);
var bank = el('div', 'ngn-tokens');
bank.appendChild(el('h4', '', '选项'));
var allOpts = [];
blanks.forEach(function (b) { b.options.forEach(function (o) { if (allOpts.indexOf(o) === -1) allOpts.push(o);});});
allOpts.forEach(function (opt) {
var b = el('button', 'ngn-token' + (sel2 === opt? ' selected': ''), opt);
b.type = 'button'; b.disabled = disabled;
b.addEventListener('click', function () { setSel2(opt); });
(function (tok, val) {
attachTokenDrag(tok, function (slotEl) { return slotEl.classList.contains('ngn-slot'); }, function (slotEl) { setSel2(val); slotEl.click(); });
})(b, opt);
bank.appendChild(b);
});
container.appendChild(bank);
container._ngnHolder.fn = function () { return cur.slice();};
        return H();
}
var sent2 = el('div', 'ngn-cloze');
(d.segments || []).forEach(function (seg, i) {
sent2.appendChild(document.createTextNode(seg + ' '));
if (i < blanks.length) {
(function (bi) {
var sel = document.createElement('select');
sel.disabled = disabled;
sel.setAttribute('aria-label', '第 ' + (bi + 1) + ' 空');
var def = document.createElement('option');
def.value = '-1'; def.textContent = '';
sel.appendChild(def);
blanks[bi].options.forEach(function (opt, oi) {
var o = document.createElement('option');
o.value = String(oi); o.textContent = opt;
if (cur[bi] === oi) o.selected = true;
sel.appendChild(o);
});
sel.addEventListener('change', function () { cur[bi] = parseInt(sel.value, 10);});
if (submitted) markCorrectness(sel, cur[bi] === a[bi], cur[bi] >= 0);
sent2.appendChild(sel);
sent2.appendChild(document.createTextNode(' '));
})(i);
}
});
container.appendChild(sent2);
      container._ngnHolder.fn = function () { return cur.slice();};
      return H();
}

if (q.type === 'dropdown-table' || q.type === 'drag-table') {
var isDragT = q.type === 'drag-table';
var curT = (ans || []).slice();
while (curT.length < (d.rows || []).length) curT.push(-1);
if (isDragT) {
note('拖动选项到每一行的空格，或点一个选项、再点空格；点已填的空格可清空。');
var selT = container._ngnSel || null;
        function setSelT(v) { selT = v; container._ngnSel = v; Array.prototype.forEach.call(container.querySelectorAll('.ngn-token'), function (t) { t.classList.toggle('selected', t.textContent === v); }); }
var tbl2 = el('table', 'data-table ngn-table');
(d.rows || []).forEach(function (row, ri) {
var tr = document.createElement('tr');
tr.appendChild(el('td', 'ngn-rowlabel', row.label));
var td = document.createElement('td');
(function (rri) {
var slot = el('button', 'ngn-slot inline', curT[rri] >= 0? row.options[curT[rri]]: '选一项');
slot.type = 'button'; slot.disabled = disabled;
if (submitted && curT[rri] >= 0) markCorrectness(slot, curT[rri] === a[rri], true);
slot.addEventListener('click', function () {
if (selT!== null && selT!== undefined) { curT[rri] = row.options.indexOf(selT); container._ngnSel = null; }
else curT[rri] = -1;
renderNGNItem(container, q, { answer: curT.slice(), submitted: submitted});
});
td.appendChild(slot);
})(ri);
tr.appendChild(td);
tbl2.appendChild(tr);
});
container.appendChild(tbl2);
var bank2 = el('div', 'ngn-tokens');
bank2.appendChild(el('h4', '', '选项（每行选一项）'));
var all2 = [];
(d.rows || []).forEach(function (r) { r.options.forEach(function (o) { if (all2.indexOf(o) === -1) all2.push(o);});});
all2.forEach(function (opt) {
var b = el('button', 'ngn-token' + (selT === opt? ' selected': ''), opt);
b.type = 'button'; b.disabled = disabled;
b.addEventListener('click', function () { setSelT(opt); });
(function (tok, val) {
attachTokenDrag(tok, function (slotEl) { return slotEl.classList.contains('ngn-slot'); }, function (slotEl) { setSelT(val); slotEl.click(); });
})(b, opt);
bank2.appendChild(b);
});
container.appendChild(bank2);
container._ngnHolder.fn = function () { return curT.slice();};
        return H();
}
var tbl3 = el('table', 'data-table ngn-table');
(d.rows || []).forEach(function (row, ri) {
var tr = document.createElement('tr');
tr.appendChild(el('td', 'ngn-rowlabel', row.label));
var td = document.createElement('td');
(function (rri) {
var sel = document.createElement('select');
sel.disabled = disabled;
sel.setAttribute('aria-label', row.label);
var def = document.createElement('option');
def.value = '-1'; def.textContent = '';
sel.appendChild(def);
row.options.forEach(function (opt, oi) {
var o = document.createElement('option');
o.value = String(oi); o.textContent = opt;
if (curT[rri] === oi) o.selected = true;
sel.appendChild(o);
});
sel.addEventListener('change', function () { curT[rri] = parseInt(sel.value, 10);});
if (submitted) markCorrectness(sel, curT[rri] === a[rri], curT[rri] >= 0);
td.appendChild(sel);
})(ri);
tr.appendChild(td);
tbl3.appendChild(tr);
});
container.appendChild(tbl3);
container._ngnHolder.fn = function () { return curT.slice();};
        return H();
}

if (q.type === 'highlight-text') {
note('点一下文字片段把它高亮（再点取消）。只高亮你认为正确的片段。');
var p = el('p', 'ngn-highlight-text');
var selH = (ans || []).slice();
(d.segments || []).forEach(function (seg, i) {
var b = el('button', 'ngn-seg' + (selH.indexOf(i)!== -1? ' on': ''), seg.text);
b.type = 'button'; b.disabled = disabled;
if (submitted) markCorrectness(b, seg.correct, selH.indexOf(i)!== -1);
b.addEventListener('click', function () {
var at = selH.indexOf(i);
if (at === -1) selH.push(i); else selH.splice(at, 1);
renderNGNItem(container, q, { answer: selH.slice(), submitted: submitted});
});
p.appendChild(b);
p.appendChild(document.createTextNode(' '));
});
container.appendChild(p);
container._ngnHolder.fn = function () { return selH.slice();};
      return H();
}

if (q.type === 'highlight-table') {
note('点一下单元格把它高亮（再点取消）。只高亮你认为异常 / 正确的单元格。');
var tbl4 = el('table', 'data-table ngn-table');
var selHT = (ans || []).slice();
var hr = document.createElement('tr');
hr.appendChild(el('th', '', '项目'));
(d.columns || []).forEach(function (c) { hr.appendChild(el('th', '', c));});
tbl4.appendChild(hr);
(d.rows || []).forEach(function (row, ri) {
var tr = document.createElement('tr');
tr.appendChild(el('td', 'ngn-rowlabel', row.label));
(row.cells || []).forEach(function (cell, ci) {
var td = document.createElement('td');
var key = ri + ':' + ci;
var b = el('button', 'ngn-seg' + (selHT.indexOf(key)!== -1? ' on': ''), cell.text);
b.type = 'button'; b.disabled = disabled;
if (submitted) markCorrectness(b, cell.correct, selHT.indexOf(key)!== -1);
b.addEventListener('click', function () {
var at = selHT.indexOf(key);
if (at === -1) selHT.push(key); else selHT.splice(at, 1);
renderNGNItem(container, q, { answer: selHT.slice(), submitted: submitted});
});
td.appendChild(b);
tr.appendChild(td);
});
tbl4.appendChild(tr);
});
container.appendChild(tbl4);
container._ngnHolder.fn = function () { return selHT.slice();};
      return H();
}

if (q.type === 'select-n') {
return renderOptions(container, q, ans, disabled, submitted, markCorrectness, a.selectN);
}

if (q.type === 'ordering') {
note('用 ↑ ↓ 调整顺序，从最先到最后排列。');
var order = (ans || []).slice();
if (!order.length) order = (d.items || []).map(function (_, i) { return i;});
var list = el('div', 'ngn-order');
order.forEach(function (idx, pos) {
var row = el('div', 'ngn-order-row');
row.appendChild(el('span', 'ngn-order-num', String(pos + 1)));
row.appendChild(el('span', 'grow', d.items[idx]));
var up = el('button', 'btn', '↑');
up.type = 'button'; up.disabled = disabled || pos === 0;
up.addEventListener('click', function () {
var t = order[pos - 1]; order[pos - 1] = order[pos]; order[pos] = t;
renderNGNItem(container, q, { answer: order.slice(), submitted: submitted});
});
var down = el('button', 'btn', '↓');
down.type = 'button'; down.disabled = disabled || pos === order.length - 1;
down.addEventListener('click', function () {
var t = order[pos + 1]; order[pos + 1] = order[pos]; order[pos] = t;
renderNGNItem(container, q, { answer: order.slice(), submitted: submitted});
});
row.appendChild(up);
row.appendChild(down);
if (submitted) {
var ok = a[pos] === idx;
row.classList.add(ok? 'ngn-correct': 'ngn-wrong');
row.appendChild(el('span', 'muted', ok? '✓ 位置正确': '正确位置：第 ' + (a.indexOf(idx) + 1) + ' 位'));
}
list.appendChild(row);
});
container.appendChild(list);
container._ngnHolder.fn = function () { return order.slice();};
      return H();
}

container.appendChild(el('p', 'error', '未知 NGN 题型：' + q.type));
    container._ngnHolder.fn = function () { return null;};
    return H();
}

// 选项列表（trend / select-n 共用）：多选 checkbox，字母 A..。
function renderOptions(container, q, ans, disabled, submitted, markCorrectness, selectN) {
var sel = (ans || []).slice();
if (selectN) {
var p = document.createElement('p');
p.className = 'muted ngn-hint';
p.textContent = '请选择 ' + selectN + ' 项。';
container.appendChild(p);
}
(q.options || []).forEach(function (opt, i) {
var letter = String.fromCharCode(65 + i);
var div = document.createElement('div');
div.className = 'option';
var input = document.createElement('input');
input.type = 'checkbox';
input.disabled = disabled;
input.checked = sel.indexOf(letter)!== -1;
input.addEventListener('change', function () {
if (input.checked && sel.indexOf(letter) === -1) sel.push(letter);
if (!input.checked) sel = sel.filter(function (v) { return v!== letter;});
});
var span = document.createElement('span');
span.className = 'opt-text';
span.innerHTML = '<strong>' + letter + '.</strong> ' + esc(opt);
span.addEventListener('click', function () {
if (disabled) return;
input.checked =!input.checked;
input.dispatchEvent(new window.Event('change'));
});
if (submitted) markCorrectness(div, (q.answer.correct || []).indexOf(letter)!== -1, sel.indexOf(letter)!== -1);
div.appendChild(input);
div.appendChild(span);
container.appendChild(div);
});
    container._ngnHolder.fn = function () { return sel.slice();};
    return handleFor(container);
}

function defaultAnswer(q) {
switch (q.type) {
case 'bowtie': return { condition: null, actions: [], parameters: []};
case 'trend': case 'select-n': return [];
case 'matrix-choice': return (q.data.rows || []).map(function () { return -1;});
case 'matrix-response': return (q.data.rows || []).map(function () { return [];});
case 'dropdown-cloze': case 'dropdown-rationale':
case 'drag-cloze': case 'drag-rationale':
return (q.data.blanks || []).map(function () { return -1;});
case 'dropdown-table': case 'drag-table':
return (q.data.rows || []).map(function () { return -1;});
case 'highlight-text': case 'highlight-table': return [];
case 'ordering': return (q.data.items || []).map(function (_, i) { return i;});
default: return null;
}
}

// 正确答案的中文展示（用于答后反馈）。
function correctText(q) {
var d = q.data || {}, a = q.answer;
switch (q.type) {
case 'bowtie':
return '最可能的情况：' + a.condition + '；行动：' + a.actions.join('、') + '；监测参数：' + a.parameters.join('、');
case 'trend': case 'select-n':
return '正确答案：' + a.correct.join('、') + (a.selectN? '（共选 ' + a.selectN + ' 项）': '');
case 'matrix-choice':
return (d.rows || []).map(function (r, i) { return r.label + ' → ' + r.options[a[i]];}).join('；');
case 'matrix-response':
return (d.rows || []).map(function (r, i) { return r.label + ' → ' + (a[i] || []).map(function (x) { return r.options[x];}).join('、');}).join('；');
case 'dropdown-cloze': case 'dropdown-rationale':
case 'drag-cloze': case 'drag-rationale':
return (a || []).map(function (idx, i) { return '第 ' + (i + 1) + ' 空：' + d.blanks[i].options[idx];}).join('；');
case 'dropdown-table': case 'drag-table':
return (d.rows || []).map(function (r, i) { return r.label + ' → ' + r.options[a[i]];}).join('；');
case 'highlight-text':
return '应高亮：' + (d.segments || []).filter(function (s) { return s.correct;}).map(function (s) { return '「' + s.text + '」';}).join('、');
case 'highlight-table': {
var out = [];
(d.rows || []).forEach(function (r) { (r.cells || []).forEach(function (c) { if (c.correct) out.push(r.label + '：' + c.text);});});
return '应高亮：' + out.join('、');
}
case 'ordering':
return '正确顺序：' + (a || []).map(function (idx, i) { return (i + 1) + '. ' + d.items[idx];}).join(' → ');
default: return '';
}
}

function typeLabel(t) { return TYPES[t] || t;}
function skillLabel(s) { return (SKILL_ZH[s] || s) + '（' + s + '）';}

return {
TYPES: TYPES, SKILLS: SKILLS,
typeLabel: typeLabel, skillLabel: skillLabel,
validateNGNItem: validateNGNItem, validateNGNBank: validateNGNBank,
maxPoints: maxPoints, scoringNote: scoringNote, gradeNGN: gradeNGN,
renderCase: renderCase, renderNGNItem: renderNGNItem,
correctText: correctText, defaultAnswer: defaultAnswer
};
});
