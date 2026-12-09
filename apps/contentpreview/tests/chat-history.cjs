const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(require.resolve('../lib/chat-history.ts'), 'utf8');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject });

const { refreshChatHistory, prependChatHistory } = exportsObject;
const page = (before, ...ids) => ({ before, messages: ids.map(id => ({ id })) });
const ids = result => Array.from(result.messages, message => message.id);

test('refresh keeps loaded history and reconciles the overlapping server window', () => {
  const refreshed = refreshChatHistory(page(3, 3, 4, 5, 6, 7, 8), page(6, 6, 8, 9));
  assert.deepEqual(ids(refreshed), [3, 4, 5, 6, 8, 9]);
  assert.equal(refreshed.before, 3);
});

test('an older page merges without duplicate rows or changes from a stale cursor', () => {
  const current = page(4, 4, 5, 6);
  const older = prependChatHistory(current, page(2, 2, 3, 4), 4);
  assert.deepEqual(ids(older), [2, 3, 4, 5, 6]);
  assert.equal(prependChatHistory(older, page(2, 2, 3, 4), 4), older);
  const restrictedPage = prependChatHistory(older, page(1), 2);
  assert.deepEqual(ids(restrictedPage), [2, 3, 4, 5, 6]);
  assert.equal(restrictedPage.before, 1);
});

test('refresh removes a message that was deleted on an already-loaded older page', () => {
  const refreshed = refreshChatHistory(page(3, 3, 4, 5, 6, 7), { ...page(6, 6, 7, 8), deletedIds: [3, 5] });
  assert.deepEqual(ids(refreshed), [4, 6, 7, 8]);
  assert.equal(refreshed.before, 3);
});

test('a complete refresh replaces history and a new, disjoint window remains pageable', () => {
  const current = page(null, 1, 2, 3);
  const complete = page(null, 1, 3, 4);
  const later = page(6, 6, 7, 8);
  assert.equal(refreshChatHistory(current, complete), complete);
  assert.equal(refreshChatHistory(current, later), later);
});
