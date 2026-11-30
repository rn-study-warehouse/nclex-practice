/* NGN port smoke test on the v5 codebase (jsdom). Run:
   LIVE_SAMPLE_PASS='<Ethan sample passphrase>' node tests/ngn-v5.test.cjs
   The passphrase comes ONLY from the environment (never stored here).
   Needs jsdom: run `npm install --no-save --no-package-lock jsdom` once
   in this project (node_modules/ is gitignored, never pushed).
   Loads the real index.html + scripts, stubs fetch() to serve bank/ from
   disk, logs in, opens the NGN module, drives Unfolding Case A (6 items)
   to full marks through the DOM, drives one item of each of the 14
   standalone NGN types to full marks, finishes the case, then answers
   one NGN item wrong and checks the wrong-question book lists it with a
   working "重做" jump back into the NGN module. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const NCLEXCrypto = require('../js/crypto.js');
const NCLEXNGN = require('../js/ngn.js');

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
  assert.ok(unlocked, 'sample passphrase must unlock the merged bank');
  const ngnById = {};
  (unlocked.bank.ngn || []).forEach((q) => { ngnById[q.id] = q; });
  assert.equal(Object.keys(ngnById).length, 65, 'merged bank must hold 65 NGN items');

  // Inline every local <script src="..."> so jsdom runs the real app code
  // without fetching subresources over the network.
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

  await waitFor(() => $('bankStatus') && /题库已加载/.test($('bankStatus').textContent), 10000, 'bank load');
  console.log('PASS app boots and loads the merged encrypted bank');

  $('passInput').value = PASS;
  $('noticeCheck').checked = true;
  $('loginBtn').click();
  await waitFor(() => !$('appScreen').classList.contains('hidden'), 60000, 'login');
  await waitFor(() => /第 1 \/ 5 题/.test($('qCounter').textContent), 5000, 'practice counter');
  console.log('PASS login unlocks 5 MCQ/SATA questions (practice shows 1/5)');

  // ---- DOM drivers: answer one NGN item fully correctly through the UI ----
  function q(sel) { return doc.querySelector(sel); }
  function qa(sel) { return Array.from(doc.querySelectorAll(sel)); }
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
  function answerFull(item) {
    const d = item.data || {};
    const a = item.answer;
    switch (item.type) {
      case 'bowtie': {
        // DOM slot order: actions(0,1), condition(2), parameters(3,4).
        clickToken(a.condition); clickSlot(2);
        a.actions.forEach((x, i) => { clickToken(x); clickSlot(i); });
        a.parameters.forEach((x, i) => { clickToken(x); clickSlot(3 + i); });
        break;
      }
      case 'trend': case 'select-n': {
        const boxes = qa('#ngnBody input[type=checkbox]');
        a.correct.forEach((letter) => {
          const idx = letter.charCodeAt(0) - 65;
          assert.ok(boxes[idx], 'checkbox ' + letter + ' missing');
          if (!boxes[idx].checked) boxes[idx].click();
        });
        break;
      }
      case 'matrix-choice': {
        (d.rows || []).forEach((row, ri) => {
          const radios = qa('input[name="ngn-mx-' + item.id + '-' + ri + '"]');
          assert.ok(radios[a[ri]], 'matrix radio missing row ' + ri);
          radios[a[ri]].click();
        });
        break;
      }
      case 'matrix-response': {
        (d.rows || []).forEach((row, ri) => {
          const boxes = qa('input[name="ngn-mx-' + item.id + '-' + ri + '"]');
          (a[ri] || []).forEach((idx) => { if (!boxes[idx].checked) boxes[idx].click(); });
        });
        break;
      }
      case 'dropdown-cloze': case 'dropdown-rationale': case 'dropdown-table': {
        const sels = qa('#ngnBody select');
        assert.equal(sels.length, a.length, 'select count mismatch for ' + item.id);
        a.forEach((idx, bi) => {
          sels[bi].value = String(idx);
          sels[bi].dispatchEvent(new window.Event('change', { bubbles: true }));
        });
        break;
      }
      case 'drag-table': {
        (d.rows || []).forEach((row, ri) => {
          clickToken(row.options[a[ri]]);
          clickSlot(ri);
        });
        break;
      }
      case 'drag-cloze': case 'drag-rationale': {
        (d.blanks || []).forEach((b, bi) => {
          clickToken(b.options[a[bi]]);
          clickSlot(bi);
        });
        break;
      }
      case 'highlight-text': {
        (d.segments || []).forEach((s, i) => {
          if (s.correct) qa('#ngnBody .ngn-seg')[i].click();
        });
        break;
      }
      case 'highlight-table': {
        let n = 0;
        (d.rows || []).forEach((r) => {
          (r.cells || []).forEach((c) => {
            if (c.correct) qa('#ngnBody .ngn-seg')[n].click();
            n++;
          });
        });
        break;
      }
      case 'ordering': {
        const orderOf = () => qa('#ngnBody .ngn-order-row').map((row) => row.querySelector('.grow').textContent);
        for (let pos = 0; pos < a.length; pos++) {
          const want = d.items[a[pos]];
          let guard = 0;
          for (;;) {
            const cur = orderOf();
            const p = cur.indexOf(want);
            assert.ok(p >= 0, 'ordering item not found: ' + want);
            if (p <= pos) break;
            const rows = qa('#ngnBody .ngn-order-row');
            rows[p].querySelectorAll('button')[0].click(); // move up one
            if (++guard > 20) throw new Error('ordering stuck at ' + item.id);
          }
        }
        break;
      }
      default: throw new Error('no DOM driver for type ' + item.type);
    }
  }
  async function submitAndExpectFull(item) {
    $('ngnSubmitBtn').click();
    await waitFor(() => !$('ngnFeedback').classList.contains('hidden'), 5000, 'feedback for ' + item.id);
    assert.ok(/满分/.test($('ngnFeedback').textContent), item.id + ' should grade full, got: ' + $('ngnFeedback').textContent.slice(0, 100));
  }
  function openNGN() {
    q('#moduleNav [data-module="ngn"]').click();
    return waitFor(() => !$('view-ngn').classList.contains('hidden'), 5000, 'ngn view');
  }

  // ---- NGN home ----
  await openNGN();
  assert.equal($('ngnCaseList').children.length, 2, 'NGN home must list 2 unfolding cases');
  assert.equal($('ngnTypeList').children.length, 14, 'NGN home must list 14 standalone types');
  assert.ok(/不是 CAT 自适应模拟/.test($('view-ngn').textContent), 'NGN home must carry the not-a-CAT disclaimer');
  console.log('PASS NGN home lists 2 cases + 14 types with the not-a-CAT disclaimer');

  // ---- Unfolding Case A: all 6 items to full marks, then finish ----
  $('ngnCaseList').querySelector('button').click();
  await waitFor(() => !$('ngnQuizCard').classList.contains('hidden'), 5000, 'case quiz card');
  const caseA = ['NGN-A01', 'NGN-A02', 'NGN-A03', 'NGN-A04', 'NGN-A05', 'NGN-A06'].map((id) => ngnById[id]);
  let expectedMax = 0;
  for (let i = 0; i < caseA.length; i++) {
    const item = caseA[i];
    assert.ok(new RegExp('第 ' + (i + 1) + ' / 6 题').test($('ngnCounter').textContent), 'case A counter at item ' + (i + 1));
    assert.ok($('ngnCasePanel').textContent.indexOf('病例 A') !== -1, 'case panel shows case A');
    expectedMax += NCLEXNGN.maxPoints(item);
    answerFull(item);
    await submitAndExpectFull(item);
    if (i < caseA.length - 1) {
      $('ngnNextBtn').click();
      await waitFor(() => new RegExp('第 ' + (i + 2) + ' / 6 题').test($('ngnCounter').textContent), 5000, 'case item ' + (i + 2));
    }
  }
  $('ngnNextBtn').click(); // last item's button finishes the quiz
  await waitFor(() => !$('ngnResultsScreen').classList.contains('hidden'), 5000, 'case results');
  assert.ok(new RegExp('满分 6 / 6 题').test($('ngnResultsScreen').textContent), 'case A results must show 6/6 full');
  assert.ok($('ngnResultsScreen').textContent.indexOf('成绩：' + expectedMax + ' / ' + expectedMax + ' 分') !== -1,
    'case A results must show full points ' + expectedMax + '/' + expectedMax);
  assert.ok(/不能预测 NCLEX/.test($('ngnResultsScreen').textContent), 'results must carry the no-prediction note');
  console.log('PASS Unfolding Case A: 6/6 items full marks, finish shows ' + expectedMax + '/' + expectedMax + ' points');
  $('ngnBackBtn2').click();
  await waitFor(() => $('ngnCaseList').children.length === 2, 5000, 'back to ngn home');

  // ---- One item of each standalone type, to full marks ----
  const typeRows = Array.from($('ngnTypeList').children);
  assert.equal(typeRows.length, 14, 'must have 14 standalone type rows');
  const doneTypes = new Set();
  for (let r = 0; r < typeRows.length; r++) {
    const row = $('ngnTypeList').children[r];
    row.querySelector('button').click();
    await waitFor(() => !$('ngnQuizCard').classList.contains('hidden'), 5000, 'type quiz card');
    const label = $('ngnTypeBadge').textContent;
    doneTypes.add(label);
    const meta = $('ngnMeta').textContent;
    const id = (meta.match(/NGN-[A-Z]\d+/) || [])[0];
    assert.ok(id && ngnById[id], 'could not identify first item of type ' + label);
    answerFull(ngnById[id]);
    await submitAndExpectFull(ngnById[id]);
    $('ngnBackBtn').click();
    await waitFor(() => $('ngnTypeList').children.length === 14, 5000, 'back to ngn home after ' + label);
  }
  assert.equal(doneTypes.size, 14, 'must cover 14 distinct types, got ' + doneTypes.size);
  console.log('PASS one item of each of the 14 standalone NGN types answered to full marks');

  // ---- Wrong answer lands in the wrong-question book with a working redo ----
  const selRow = Array.from($('ngnTypeList').children).find((row) => row.textContent.indexOf('选 N 项') !== -1);
  assert.ok(selRow, 'select-n row must exist');
  selRow.querySelector('button').click();
  await waitFor(() => !$('ngnQuizCard').classList.contains('hidden'), 5000, 'select-n quiz');
  const wrongId = ($('ngnMeta').textContent.match(/NGN-[A-Z]\d+/) || [])[0];
  assert.ok(wrongId, 'could not identify the select-n item');
  $('ngnSubmitBtn').click(); // submit with nothing selected -> 0 points
  await waitFor(() => !$('ngnFeedback').classList.contains('hidden'), 5000, 'wrong feedback');
  assert.ok(/得分 0 \//.test($('ngnFeedback').textContent), 'empty select-n must score 0');
  q('#moduleNav [data-module="review"]').click();
  await waitFor(() => !$('view-review').classList.contains('hidden'), 5000, 'review view');
  assert.ok($('view-review').textContent.indexOf(wrongId) !== -1, 'wrong-question book must list ' + wrongId);
  const redo = q('#view-review [data-redo="' + wrongId + '"]');
  assert.ok(redo, 'redo button for ' + wrongId + ' must exist');
  redo.click();
  await waitFor(() => !$('view-ngn').classList.contains('hidden'), 5000, 'redo jumps to ngn');
  await waitFor(() => new RegExp('第 1 / 1 题').test($('ngnCounter').textContent), 5000, 'redo starts single-item quiz');
  assert.ok($('ngnMeta').textContent.indexOf(wrongId) !== -1, 'redo must open ' + wrongId);
  console.log('PASS wrong NGN answer appears in the wrong-question book; redo jumps back into NGN practice');

  console.log('ngn-v5: ALL TESTS PASSED');
  window.close();
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
