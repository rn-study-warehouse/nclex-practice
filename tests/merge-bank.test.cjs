/* Merged bank verification (Node). Run:
   LIVE_SAMPLE_PASSES='<Ethan口令>,<小明口令>,<小红口令>,<小刚口令>' \
     node tests/merge-bank.test.cjs
   Passphrases come ONLY from the environment (never stored in this file).
   Checks the merged bank (bank/manifest.json): 4 slots, version 2, and that
   all 4 sample users can unlock it, each seeing the same 5 MCQ/SATA
   questions (ids unchanged) + 65 NGN questions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NCLEXCrypto = require('../js/crypto.js');

const ROOT = path.join(__dirname, '..');
const EXPECTED_NAMES = ['Ethan', '小明', '小红', '小刚'];

async function main() {
  const passes = (process.env.LIVE_SAMPLE_PASSES || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (passes.length !== 4) { console.error('Set LIVE_SAMPLE_PASSES env var (4 passphrases, comma-separated).'); process.exit(2); }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'manifest.json'), 'utf8'));
  const bankFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', manifest.bank), 'utf8'));
  assert.equal(bankFile.version, 2, 'bank version must be 2, got ' + bankFile.version);
  assert.equal(manifest.version, 2, 'manifest version must be 2');
  assert.equal(bankFile.slots.length, 4, 'must keep 4 slots, got ' + bankFile.slots.length);
  console.log('PASS merged bank ' + manifest.bank + ': version 2, 4 slots');

  const names = [];
  for (let i = 0; i < passes.length; i++) {
    const r = await NCLEXCrypto.tryUnlock(bankFile, passes[i]);
    assert.ok(r, 'passphrase ' + (i + 1) + ' must unlock the bank');
    names.push(r.name);
    assert.equal(r.bank.questions.length, 5, 'must hold 5 MCQ/SATA questions');
    assert.deepEqual(r.bank.questions.map((q) => q.id), ['Q001', 'Q002', 'Q003', 'Q004', 'Q005'],
      'MCQ/SATA ids must be unchanged');
    assert.equal((r.bank.ngn || []).length, 65, 'must hold 65 NGN questions');
    const ngnIds = new Set(r.bank.ngn.map((q) => q.id));
    assert.equal(ngnIds.size, 65, 'NGN ids must be unique');
    console.log('PASS user ' + r.name + ' unlocks: 5 MCQ/SATA + 65 NGN');
  }
  assert.deepEqual(names.slice().sort(), EXPECTED_NAMES.slice().sort(), 'all 4 sample users must unlock, got ' + names.join(','));
  console.log('PASS all 4 sample users unlock the same merged bank');
  console.log('merge-bank: ALL TESTS PASSED');
}
main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
