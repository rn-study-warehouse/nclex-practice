/* NGN 修复测试：首页卡/做题卡显隐、蝴蝶图结构、真拖拽（jsdom）。
   Run: LIVE_SAMPLE_PASS='<Ethan sample passphrase>' node tests/ngn-fix.test.cjs
   Passphrase comes ONLY from the environment (never stored here).
   Needs jsdom: run `npm install --no-save --no-package-lock jsdom` once
   in this project (node_modules/ is gitignored, never pushed).
   Loads the real index.html + scripts, stubs fetch() to serve bank/ from
   disk, logs in, then checks: (1) 点“练这组”后首页卡隐藏、做题卡显示且
   第一题已渲染；返回首页后恢复；空组回首页并提示；(2) 蝴蝶题渲染出
   结 + 左右翼结构；(3) Pointer Events 拖拽放 token 能得分，点选放入
   仍可用；提示文案与机制一致。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const NCLEXCrypto = require('../js/crypto.js');

const ROOT = path.join(__dirname, '..');
const PASS = process.env.LIVE_SAMPLE_PASS;
if (!PASS) { console.error('Set LIVE_SAMPLE_PASS env var.'); process.exit(2); }

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  for (;;) {
    try { const v = fn(); if (v) return v; } catch (e) { /* retry */ }
    if (Date.now() - t0 > timeoutMs) throw new Error('timeout waiting for ' + label);
    await sleep(150);
  }
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'manifest.json'), 'utf8'));
  const bankText = fs.readFileSync(path.join(ROOT, 'bank', manifest.bank), 'utf8');
  const bankFile = JSON.parse(bankText);
  const unlocked = await NCLEXCrypto.tryUnlock(bankFile, PASS);
  assert.ok(unlocked, 'sample passphrase must unlock the bank');
  const ngn = unlocked.bank.ngn || [];
  assert.ok(ngn.length >= 65, 'bank must hold the NGN items');
  const standalone = ngn.filter((q) => !q.caseId);
  const byType = {};
  standalone.forEach((q) => { (byType[q.type] = byType[q.type] || []).push(q); });

  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const p = path.join(ROOT, src);
    return '<script>\n' + fs.readFileSync(p, 'utf8') + '\n</script>';
  });

  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      try { Object.defineProperty(window, 'crypto', { value: globalThis.crypto }); } catch (e) { window.crypto = globalThis.crypto; }
      window.fetch = async (url) => {
        const u = String(url);
        if (u === 'bank/manifest.json') {
          return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(manifest)) };
        }
        if (u === 'bank/' + manifest.bank) {
          return { ok: true, status: 200, json: async () => JSON.parse(bankText) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      };
    },
  });
  const { window } = dom;
  const doc = window.document;
  const $ = (id) => doc.getElementById(id);
  function q(sel) { return doc.querySelector(sel); }
  function qa(sel) { return Array.from(doc.querySelectorAll(sel)); }
  function hidden(id) { return $(id).classList.contains('hidden'); }

  await waitFor(() => $('bankStatus') && /题库已加载/.test($('bankStatus').textContent), 10000, 'bank load');
  $('passInput').value = PASS;
  $('noticeCheck').checked = true;
  $('loginBtn').click();
  await waitFor(() => !$('appScreen').classList.contains('hidden'), 60000, 'login');
  q('#moduleNav [data-module="ngn"]').click();
  await waitFor(() => !$('view-ngn').classList.contains('hidden'), 5000, 'ngn view');
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'ngn home');

  // ---- 1. 显隐：点“练这组”后首页卡隐藏、做题卡显示、第一题已渲染 ----
  $('ngnTypeList').children[0].querySelector('button').click();
  await waitFor(() => !hidden('ngnQuizCard'), 5000, 'quiz card shows');
  assert.ok(hidden('ngnHomeCard'), 'home card must hide when quiz starts (was the reported bug)');
  assert.ok(!hidden('ngnQuizCard'), 'quiz card must show when quiz starts');
  assert.ok(hidden('ngnResultsScreen'), 'results card must stay hidden during quiz');
  assert.ok(/第 1 \/ \d+ 题/.test($('ngnCounter').textContent), 'counter must show item 1, got: ' + $('ngnCounter').textContent);
  assert.ok($('ngnBody').children.length > 0, 'first question must render into ngnBody');
  assert.ok($('ngnStem').textContent.trim().length > 0, 'stem must render');
  console.log('PASS enter group: home hidden, quiz shown, first question rendered');

  $('ngnBackBtn').click();
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back to ngn home');
  assert.ok(!hidden('ngnHomeCard'), 'home card must show again after back');
  assert.ok(hidden('ngnQuizCard'), 'quiz card must hide after back');
  console.log('PASS back to home: home shown, quiz hidden');

  // 病例入口同样：首页卡隐藏、做题卡显示。
  $('ngnCaseList').querySelector('button').click();
  await waitFor(() => !hidden('ngnQuizCard'), 5000, 'case quiz card');
  assert.ok(hidden('ngnHomeCard'), 'home card must hide when a case starts');
  assert.ok(/第 1 \/ 6 题/.test($('ngnCounter').textContent), 'case must start at item 1/6');
  console.log('PASS start case: home hidden, quiz shown at 1/6');
  $('ngnBackBtn').click();
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back home after case');

  // 交卷后：成绩卡显示，做题卡与首页卡隐藏。
  const selItem = byType['select-n'][0];
  window.NCLEXNGNModule.jumpToQuestion(selItem.id);
  await waitFor(() => !hidden('ngnQuizCard'), 5000, 'single-item quiz');
  assert.ok(hidden('ngnHomeCard'), 'home card must stay hidden in single-item quiz');
  $('ngnNextBtn').click(); // only item -> finish
  await waitFor(() => !hidden('ngnResultsScreen'), 5000, 'results screen');
  assert.ok(hidden('ngnQuizCard'), 'quiz card must hide after finish');
  assert.ok(hidden('ngnHomeCard'), 'home card must stay hidden on results');
  assert.ok(/成绩：/.test($('ngnResultsScreen').textContent), 'results must show the score');
  console.log('PASS finish: results shown, quiz and home hidden');
  $('ngnBackBtn2').click();
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back home after results');

  // 空组保护：startQuiz([]) 不得显示空白，回首页并提示。
  window.NCLEXNGNModule.startQuiz([]);
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'empty group back home');
  assert.ok(!hidden('ngnHomeCard'), 'empty group must return to home');
  assert.ok(hidden('ngnQuizCard'), 'empty group must not show an empty quiz card');
  assert.ok(/这组没有题目/.test($('view-ngn').textContent), 'empty group must show a clear note');
  console.log('PASS empty group: back to home with a clear note, no blank quiz');

  // ---- 2. 蝴蝶图结构 ----
  function clickTypeRow(type) {
    const row = Array.from($('ngnTypeList').children).find((r) => {
      const label = r.querySelector('.grow strong').textContent;
      return label.indexOf(type) !== -1;
    });
    assert.ok(row, 'type row not found: ' + type);
    row.querySelector('button').click();
    return waitFor(() => !hidden('ngnQuizCard'), 5000, 'quiz for ' + type);
  }
  function clickToken(text) {
    const t = qa('#ngnBody .ngn-token').find((b) => b.textContent === text);
    assert.ok(t, 'token not found: ' + text);
    t.click();
  }
  function clickSlot(i) {
    const s = qa('#ngnBody .ngn-slot')[i];
    assert.ok(s, 'slot ' + i + ' not found');
    s.click();
  }
  // Pointer Events 拖拽：按下 token，拖动，松手到空格上。
  function dragTokenToSlot(text, slotIndex) {
    const token = qa('#ngnBody .ngn-token').find((b) => b.textContent === text);
    assert.ok(token, 'drag token not found: ' + text);
    const slot = qa('#ngnBody .ngn-slot')[slotIndex];
    assert.ok(slot, 'drag slot ' + slotIndex + ' not found');
    const pd = new window.Event('pointerdown', { bubbles: true });
    pd.clientX = 0; pd.clientY = 0;
    token.dispatchEvent(pd);
    const pm = new window.Event('pointermove', { bubbles: true });
    pm.clientX = 60; pm.clientY = 60;
    window.dispatchEvent(pm);
    assert.ok(doc.querySelector('.ngn-drag-ghost'), 'drag ghost must follow the pointer');
    const pu = new window.Event('pointerup', { bubbles: true });
    pu.clientX = 60; pu.clientY = 60;
    slot.dispatchEvent(pu);
    assert.ok(!doc.querySelector('.ngn-drag-ghost'), 'drag ghost must be removed after drop');
  }
  async function submitAndExpectFull(item) {
    $('ngnSubmitBtn').click();
    await waitFor(() => !$('ngnFeedback').classList.contains('hidden'), 5000, 'feedback for ' + item.id);
    assert.ok(/满分/.test($('ngnFeedback').textContent), item.id + ' should grade full, got: ' + $('ngnFeedback').textContent.slice(0, 100));
  }

  await clickTypeRow('Bow-Tie');
  const bow = byType.bowtie[0];
  assert.ok(q('#ngnBody .ngn-bowtie-diagram'), 'bow-tie must render as a diagram, not a plain row');
  const leftSlots = qa('#ngnBody .ngn-wing-left .ngn-slot');
  const knotSlots = qa('#ngnBody .ngn-knot .ngn-slot');
  const rightSlots = qa('#ngnBody .ngn-wing-right .ngn-slot');
  assert.equal(leftSlots.length, 2, 'left wing must hold 2 action slots');
  assert.equal(knotSlots.length, 1, 'knot must hold 1 condition slot');
  assert.equal(rightSlots.length, 2, 'right wing must hold 2 parameter slots');
  const keyOrder = qa('#ngnBody .ngn-slot').map((s) => s.getAttribute('data-key'));
  assert.deepEqual(keyOrder, ['actions', 'actions', 'condition', 'parameters', 'parameters'],
    'slot DOM order must stay actions/condition/parameters, got ' + keyOrder.join(','));
  assert.ok(/拖动选项到同一类的空格/.test($('ngnBody').textContent), 'bow-tie hint must describe drag or click');
  console.log('PASS bow-tie renders knot + left/right wings, slot order preserved');

  // 蝴蝶题：拖放情况到结，点选放行动与监测参数，满分。
  dragTokenToSlot(bow.answer.condition, 2);
  assert.equal(qa('#ngnBody .ngn-slot')[2].textContent, bow.answer.condition, 'dragged condition must land in the knot');
  bow.answer.actions.forEach((x, i) => { clickToken(x); clickSlot(i); });
  bow.answer.parameters.forEach((x, i) => { clickToken(x); clickSlot(3 + i); });
  await submitAndExpectFull(bow);
  console.log('PASS bow-tie: drag condition into the knot + click-place actions/parameters = full marks');
  $('ngnBackBtn').click();
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back home after bow-tie');

  // ---- 3. 拖拽填空：Pointer 拖放 + 点选两条路 ----
  await clickTypeRow('Drag-and-Drop Cloze');
  const dc = byType['drag-cloze'][0];
  assert.ok(/拖动选项到空格，或点一个选项/.test($('ngnBody').textContent), 'drag hint must match the real mechanism');
  const firstToken = dc.data.blanks[0].options[dc.answer[0]];
  dragTokenToSlot(firstToken, 0);
  assert.equal(qa('#ngnBody .ngn-slot')[0].textContent, firstToken, 'dragged token must land in blank 0');
  dc.data.blanks.forEach((b, bi) => {
    if (bi === 0) return;
    clickToken(b.options[dc.answer[bi]]);
    clickSlot(bi);
  });
  await submitAndExpectFull(dc);
  console.log('PASS drag-cloze: pointer drag places a token, click-place fills the rest, full marks');
  $('ngnBackBtn').click();
  await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back home after drag-cloze');

  // 拖拽表格：拖放一行，满分。
  await clickTypeRow('Drag-and-Drop in Table');
  const dt = byType['drag-table'][0];
  const rowToken = dt.data.rows[0].options[dt.answer[0]];
  dragTokenToSlot(rowToken, 0);
  assert.equal(qa('#ngnBody .ngn-slot')[0].textContent, rowToken, 'dragged token must land in table row 0');
  dt.data.rows.forEach((row, ri) => {
    if (ri === 0) return;
    clickToken(row.options[dt.answer[ri]]);
    clickSlot(ri);
  });
  await submitAndExpectFull(dt);
  console.log('PASS drag-table: pointer drag places a token, full marks');

  console.log('ngn-fix: ALL TESTS PASSED');
  window.close();
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
