/* Owner Tool — runs locally only (open owner.html by double-clicking it).
   Zero network requests. It builds the encrypted bank file from a CSV
   (question bank) and a user list (name, passphrase).
   Modes:
   (a) UPDATE — keep the existing data key and slots; re-encrypt only the
       bank with a fresh IV. Requires the existing bank file + one existing
       user's passphrase to unlock the data key. New users may be added.
   (b) REVOKE — generate a new data key and rebuild slots for the listed
       users only. Old passphrases stop working.
   Output: bank-<hash>.json + manifest.json (download both, copy into bank/).
   Passphrases < 12 characters are rejected. Nothing is uploaded anywhere. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function log(msg, isErr) {
    var el = $('log');
    el.textContent += (isErr ? '❌ ' : '✅ ') + msg + '\n';
  }
  function esc(s) { return String(s); }

  // Parse CSV: id,type,category,stem,options (A..E joined by |),correct,rationale
  // The stem / rationale may contain commas, so this parser honours quotes.
  // Every error reports the PHYSICAL line number in the CSV file (1-based):
  // blank lines count, and a multi-line quoted field counts all its lines.
  // A row's line number is the line where the row starts.
  function parseCSV(text) {
    var rows = []; // { fields: [...], line: <physical start line> }
    var cur = [''], inQuotes = false, field = 0;
    var line = 1, rowStartLine = 1;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '"') {
        if (inQuotes && text[i + 1] === '"') { cur[field] += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if ((ch === '\n' || ch === '\r') && inQuotes) {
        // Newline inside a quoted field: part of the field, but it is
        // still a physical line, so count it.
        if (ch === '\r' && text[i + 1] === '\n') { cur[field] += '\r\n'; i++; }
        else cur[field] += ch;
        line++;
      } else if (ch === ',' && !inQuotes) {
        cur.push(''); field++;
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        if (cur.join('').trim() !== '') rows.push({ fields: cur, line: rowStartLine });
        cur = ['']; field = 0;
        line++;
        rowStartLine = line;
      } else {
        cur[field] += ch;
      }
    }
    if (cur.join('').trim() !== '') rows.push({ fields: cur, line: rowStartLine });
    if (!rows.length) throw new Error('CSV 为空。');
    var header = rows[0].fields.map(function (h) { return h.trim().toLowerCase(); });
    var need = ['id', 'type', 'category', 'stem', 'options', 'correct', 'rationale'];
    need.forEach(function (n) { if (header.indexOf(n) === -1) throw new Error('第 ' + rows[0].line + ' 行（标题行）缺少列：' + n); });
    var seenIds = {};
    return rows.slice(1).map(function (rowObj) {
      var r = rowObj.fields, lineNo = rowObj.line;
      var o = {};
      header.forEach(function (h, j) { o[h] = (r[j] || '').trim(); });
      if (!o.id) throw new Error('第 ' + lineNo + ' 行缺少 id。');
      if (o.type !== 'MCQ' && o.type !== 'SATA') throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）的 type 必须是 MCQ 或 SATA。');
      var options = o.options.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
      if (options.length < 2) throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）的 options 至少需要 2 项，用 | 分隔。');
      var correct = o.correct.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!correct.length) throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）缺少 correct。');
      if (o.type === 'MCQ' && correct.length !== 1) throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）的 correct 只能有一个。');
      if (o.type === 'SATA') {
        var seenLetters = {};
        var dup = [];
        correct.forEach(function (letter) {
          if (seenLetters[letter]) { if (dup.indexOf(letter) === -1) dup.push(letter); }
          seenLetters[letter] = true;
        });
        if (dup.length) throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）的 correct 有重复字母：' + dup.join('、') + '。');
      }
      if (seenIds[o.id]) throw new Error('第 ' + lineNo + ' 行 id 重复：' + o.id + '。');
      seenIds[o.id] = true;
      var maxLetter = String.fromCharCode(65 + options.length - 1);
      correct.forEach(function (letter) {
        if (letter.length !== 1 || letter < 'A' || letter > maxLetter) throw new Error('第 ' + lineNo + ' 行（题目 ' + o.id + '）的 correct 包含不存在的选项 ' + letter + '，可用选项为 A-' + maxLetter + '。');
      });
      return { id: o.id, type: o.type, category: o.category, stem: o.stem, options: options, correct: correct, rationale: o.rationale };
    });
  }

  // Parse NGN JSON (optional): a JSON array of NGN items, validated by
  // NCLEXNGN.validateNGNBank. Returns [] when the box is empty (caller
  // decides whether that means "no NGN questions" or "keep the old ones").
  function parseNGN(text) {
    if (!text || !text.trim()) return [];
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (e) { throw new Error('NGN JSON 解析失败：' + e.message); }
    var errs = NCLEXNGN.validateNGNBank(parsed);
    if (errs.length) throw new Error('NGN 校验失败（' + errs.length + ' 处）：' + errs.slice(0, 5).join('；'));
    return parsed;
  }

  // Parse user list: one user per line, "Name,passphrase"
  // In UPDATE mode the list may be empty (no new users to add).
  function parseUsers(text, allowEmpty) {
    var users = [];
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var comma = line.indexOf(',');
      if (comma === -1) throw new Error('用户行格式错误（应为 姓名,口令）: ' + line);
      var name = line.slice(0, comma).trim();
      var pass = line.slice(comma + 1).trim();
      if (!name) throw new Error('用户行缺少姓名: ' + line);
      if (pass.length < 12) throw new Error('用户「' + name + '」的口令少于 12 个字符，已拒绝。');
      users.push({ name: name, passphrase: pass });
    });
    if (!users.length && !allowEmpty) throw new Error('用户列表为空。');
    var names = users.map(function (u) { return u.name; });
    if (new Set(names).size !== names.length) throw new Error('用户名不能重复。');
    return users;
  }

  async function sha256Hex(text) {
    var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function build() {
    $('log').textContent = '';
    $('outputArea').classList.add('hidden');
    try {
      var mode = document.querySelector('input[name="mode"]:checked').value;
      var questions = parseCSV($('csvInput').value);
      log('CSV 解析通过：' + questions.length + ' 道题。');
      var ngnText = $('ngnInput').value;
      var ngnGiven = !!(ngnText && ngnText.trim());
      var ngnQuestions = parseNGN(ngnText);
      if (ngnGiven) log('NGN JSON 校验通过：' + ngnQuestions.length + ' 道题。');
      var users = parseUsers($('usersInput').value, mode === 'update');
      log('用户列表通过：' + users.length + ' 人。');
      var version = 1;
      var dataKey, dataKeyRaw, slots;

      if (mode === 'update') {
        var file = $('existingBankInput').files[0];
        if (!file) throw new Error('UPDATE 模式需要先选择现有的题库文件（bank/bank-*.json）。');
        var existingPass = $('existingPassInput').value.trim();
        if (!existingPass) throw new Error('UPDATE 模式需要输入一位现有用户的口令来解锁数据密钥。');
        var existing = JSON.parse(await file.text());
        NCLEXDataLoader.validateBankFile(existing);
        var unlocked = await NCLEXCrypto.tryUnlock(existing, existingPass);
        if (!unlocked) throw new Error('现有口令不正确，无法解锁旧题库。');
        if (!ngnGiven) {
          ngnQuestions = (unlocked.bank && unlocked.bank.ngn) || [];
          log('NGN 框为空：保留旧题库里的 ' + ngnQuestions.length + ' 道 NGN 题。');
        }
        dataKey = unlocked.dataKey;
        dataKeyRaw = unlocked.dataKeyRaw;
        slots = existing.slots.slice(); // keep existing slots unchanged
        version = (existing.version || 1) + 1;
        log('已解锁旧数据密钥，保留 ' + slots.length + ' 个旧用户 slot，版本升至 ' + version + '。');
        // Add new users listed in the user box. Existing users are kept
        // automatically (their slots are copied above) — do NOT re-enter
        // existing users here. Slot names are encrypted, so the tool
        // cannot list old names; the unlocking user is skipped by name.
        // Find the unlocking user's name by trying slots.
        var unlockingName = null;
        for (var s = 0; s < existing.slots.length; s++) {
          try { unlockingName = (await NCLEXCrypto.unlockSlot(existing.slots[s], existingPass)).name; break; } catch (e) {}
        }
        for (var i = 0; i < users.length; i++) {
          if (users[i].name === unlockingName) { log('跳过已存在的用户：' + users[i].name + '（旧 slot 已保留）。'); continue; }
          slots.push(await NCLEXCrypto.createSlot(users[i].passphrase, users[i].name, dataKeyRaw));
          log('新增用户 slot：' + users[i].name);
        }
      } else {
        if (!ngnGiven) log('注意：REVOKE 模式且 NGN 框为空，新题库将不含 NGN 题；如需保留，请先填入 NGN JSON。', true);
        // REVOKE: brand-new data key, slots only for the listed users.
        dataKey = await NCLEXCrypto.generateDataKey();
        dataKeyRaw = await NCLEXCrypto.exportRawKey(dataKey);
        slots = [];
        for (var j = 0; j < users.length; j++) {
          slots.push(await NCLEXCrypto.createSlot(users[j].passphrase, users[j].name, dataKeyRaw));
        }
        log('REVOKE：已生成新数据密钥，旧口令全部失效；为 ' + users.length + ' 人重建 slot。');
      }

      var bankPayload = { questions: questions };
      if (ngnQuestions.length) bankPayload.ngn = ngnQuestions;
      var encBank = await NCLEXCrypto.encryptBank(dataKey, bankPayload);
      var bankFile = {
        version: version,
        created: new Date().toISOString(),
        mode: mode,
        bank: encBank,
        slots: slots
      };
      var bankText = JSON.stringify(bankFile, null, 2);
      var hash = (await sha256Hex(bankText)).slice(0, 12);
      var bankName = 'bank-' + hash + '.json';
      var manifest = { bank: bankName, version: version, updated: new Date().toISOString() };
      $('bankFileName').textContent = bankName;
      $('manifestText').textContent = JSON.stringify(manifest, null, 2);
      $('outputArea').classList.remove('hidden');
      $('downloadBankBtn').onclick = function () { download(bankName, bankText); };
      $('downloadManifestBtn').onclick = function () { download('manifest.json', JSON.stringify(manifest, null, 2)); };
      log('完成！请下载 ' + bankName + ' 和 manifest.json，放到仓库的 bank/ 文件夹里（替换旧文件）。');
      log('注意：不要把 CSV、用户列表或任何明文题库放进仓库。');
    } catch (e) {
      log(e.message || String(e), true);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('input[name="mode"]').forEach(function (r) {
      r.addEventListener('change', function () {
        var isUpdate = document.querySelector('input[name="mode"]:checked').value === 'update';
        $('updateFields').style.display = isUpdate ? '' : 'none';
      });
    });
    $('buildBtn').addEventListener('click', build);
    $('loadCsvBtn').addEventListener('click', function () {
      var f = $('csvFileInput').files[0];
      if (!f) { log('请先选择 CSV 文件。', true); return; }
      var reader = new FileReader();
      reader.onload = function () { $('csvInput').value = reader.result; log('CSV 已载入文本框。'); };
      reader.readAsText(f, 'UTF-8');
    });
    $('loadNgnBtn').addEventListener('click', function () {
      var f = $('ngnFileInput').files[0];
      if (!f) { log('请先选择 NGN JSON 文件。', true); return; }
      var reader = new FileReader();
      reader.onload = function () { $('ngnInput').value = reader.result; log('NGN JSON 已载入文本框。'); };
      reader.readAsText(f, 'UTF-8');
    });
  });
})();
