const assert = require('node:assert/strict');
const { test } = require('node:test');
const Module = require('node:module');
const merge = require('deepmerge');
const originalLoad = Module._load;
let sourceMerge;
Module._load = function (request, parent, isMain) {
  if (request === 'is-mergeable-object' && parent?.filename.replaceAll('\\', '/').endsWith('/deepmerge/index.js')) {
    return (value) => value !== null && typeof value === 'object' && !(value instanceof Date) && !(value instanceof RegExp);
  }
  return originalLoad.call(this, request, parent, isMain);
};
try { sourceMerge = require('deepmerge/index.js'); }
finally { Module._load = originalLoad; }
const entryPoints = [
  ['main', merge],
  ['source', sourceMerge],
  ['CommonJS bundle', require('deepmerge/dist/cjs.js')],
  ['UMD bundle', require('deepmerge/dist/umd.js')],
];

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

for (const [label, mergeEntry] of entryPoints) test(`${label}: null-prototype targets cannot let source __proto__ change the returned prototype`, () => {
  const target = Object.create(null);
  target.safe = true;
  const source = JSON.parse('{"__proto__":{"isAdmin":true},"added":1}');
  const result = mergeEntry(target, source);

  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(result.isAdmin, undefined);
  assert.equal(hasOwn(result, '__proto__'), false);
  assert.equal(result.safe, true);
  assert.equal(result.added, 1);
  assert.equal(({}).isAdmin, undefined);
});

for (const [label, mergeEntry] of entryPoints) test(`${label}: an enumerable own __proto__ on the target is not copied`, () => {
  const target = JSON.parse('{"__proto__":{"isAdmin":true},"safe":true}');
  const result = mergeEntry(target, {});

  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(result.isAdmin, undefined);
  assert.equal(hasOwn(result, '__proto__'), false);
  assert.equal(result.safe, true);
  assert.equal(({}).isAdmin, undefined);
});

for (const [label, mergeEntry] of entryPoints) test(`${label}: nested source __proto__ cannot change a recursive result prototype`, () => {
  const target = { session: null };
  const source = JSON.parse('{"session":{"__proto__":{"isAdmin":true},"name":"member"}}');
  const result = mergeEntry(target, source);

  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(Object.getPrototypeOf(result.session), Object.prototype);
  assert.equal(result.session.isAdmin, undefined);
  assert.equal(hasOwn(result.session, '__proto__'), false);
  assert.equal(result.session.name, 'member');
  assert.equal(({}).isAdmin, undefined);
});

test('ordinary nested merge, custom merge, arrays and enumerable symbols retain existing behavior', () => {
  const key = Symbol('kept');
  const left = { nested: { first: 1, list: ['left'] }, custom: { left: true } };
  const right = { nested: { second: 2, list: ['right'] }, custom: { right: true } };
  left[key] = { left: true };
  right[key] = { right: true };

  const result = merge(left, right, {
    customMerge: (property) => property === 'custom'
      ? (target, source) => ({ ...target, ...source, mergedByCustomHandler: true })
      : undefined,
  });

  assert.deepEqual(result.nested, { first: 1, second: 2, list: ['left', 'right'] });
  assert.deepEqual(result.custom, { left: true, right: true, mergedByCustomHandler: true });
  assert.deepEqual(result[key], { left: true, right: true });
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
});
