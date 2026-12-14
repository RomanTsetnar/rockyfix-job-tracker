// Guards against drift: every line of src/logic.js (except comments and the
// export line) must still appear, unchanged, in index.html.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('src/logic.js matches the code in index.html', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const lines = fs.readFileSync(path.join(__dirname, '../../src/logic.js'), 'utf8')
    .split('\n')
    .filter(l => l.trim() && !l.startsWith('//') && !l.startsWith('module.exports'));
  const missing = lines.filter(l => !html.includes(l));
  assert.deepEqual(missing, [], 'These lines changed in index.html; copy them into src/logic.js again');
});
