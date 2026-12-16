const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  evaluateAuditRecords,
  parseAuditJsonLines,
  validateAuditCommandResult,
  validateDeepmergeEvidence,
  validateNodeForgeEvidence,
} = require('./npm-audit-gate.mjs');

const evidence = () => ({
  resolution: 'npm:1.4.5',
  lockfileHasUpstreamLocator: true,
  instances: [{
    path: '/repo/node_modules/node-forge',
    version: '1.4.5',
    rsaSha256: '8e16bfec1e90ebdf93faeb9c043fcd8667a27e97bd20c897f005f2ae0336b52b',
  }],
});

const deepmergeEvidence = () => ({
  resolution: 'patch:deepmerge@npm%3A4.3.1#./.yarn/patches/deepmerge-npm-4.3.1-security.patch',
  lockfileHasPatchedLocator: true,
  patchExists: true,
  patchSha256: '48cd8388e2a4b8b2df2f2c2b261784d749c51498986530e44b3cf2132adce01d',
  instances: [{
    path: '/repo/node_modules/deepmerge',
    version: '4.3.1',
    files: {
      'index.js': 'f2141d0e3709615adf121d61c900e0689918ab326801f1f49a33a3e5d2c1c5ce',
      'dist/cjs.js': '19b736ecac2d03689504bff2b5301cf3cb242f3c840821cb8a9114da47c17cad',
      'dist/umd.js': 'c101b56949330c0c59760eea02f8006559fcbb1eb7e56602106ede2841d85e48',
    },
  }],
});

const forgeFinding = () => ({
  value: 'node-forge',
  children: {
    ID: 1240912,
    Issue: 'node-forge RSA PKCS#1 v1.5 signature verification accepts extra nested DigestAlgorithm elements',
    URL: 'https://github.com/advisories/GHSA-86w9-cpqp-85rv',
    Severity: 'high',
    'Vulnerable Versions': '<=1.4.0',
    'Tree Versions': ['1.4.0'],
    Dependents: ['@expo/cli@virtual:abc123#npm:57.0.15'],
  },
});

const deepmergeFinding = () => ({
  value: 'deepmerge',
  children: {
    ID: 1243505,
    Issue: 'deepmerge mergeObject() allows prototype poisoning of returned objects',
    URL: 'https://github.com/advisories/GHSA-gcqx-w48m-w2h4',
    Severity: 'low',
    'Vulnerable Versions': '>=4.2.0 <=4.3.1',
    'Tree Versions': ['4.3.1'],
    Dependents: ['@expo/config@npm:57.0.7'],
  },
});

const completeEvidence = () => ({ nodeForge: evidence(), deepmerge: deepmergeEvidence() });

test('audit JSONL parser accepts Yarn records and rejects unrecognized output', () => {
  const finding = forgeFinding();
  assert.deepEqual(parseAuditJsonLines(`${JSON.stringify(finding)}\n`), [finding]);
  assert.deepEqual(parseAuditJsonLines(''), []);
  assert.throws(() => parseAuditJsonLines('Yarn audit failed'), /invalid JSON/);
  assert.throws(() => parseAuditJsonLines('{"auditReportVersion":2}'), /unexpected record/);
});

test('audit command status must agree with returned machine-readable findings', () => {
  assert.doesNotThrow(() => validateAuditCommandResult(0, []));
  assert.doesNotThrow(() => validateAuditCommandResult(1, [forgeFinding()]));
  assert.throws(() => validateAuditCommandResult(1, []), /findings but returned no machine-readable/);
  assert.throws(() => validateAuditCommandResult(0, [forgeFinding()]), /records with a success exit code/);
  assert.throws(() => validateAuditCommandResult(2, []), /failed with exit code 2/);
  assert.throws(() => validateAuditCommandResult(null, []), /failed with exit code unknown/);
});

test('upstream node-forge 1.4.5 is accepted and the formerly mitigated advisory is rejected', () => {
  assert.throws(() => evaluateAuditRecords([forgeFinding()], completeEvidence()), /unapproved vulnerabilities/);
  assert.deepEqual(evaluateAuditRecords([], completeEvidence()), { localMitigations: 0 });
});

test('only the exact patched deepmerge advisory and exact dependent are accepted', () => {
  assert.deepEqual(evaluateAuditRecords([deepmergeFinding()], completeEvidence()), { localMitigations: 1 });
  assert.deepEqual(evaluateAuditRecords([deepmergeFinding()], completeEvidence()), { localMitigations: 1 });
  const changedId = deepmergeFinding(); changedId.children.ID += 1;
  assert.throws(() => evaluateAuditRecords([changedId], completeEvidence()), /unapproved vulnerabilities/);
  const changedDependent = deepmergeFinding(); changedDependent.children.Dependents.push('@expo/config@npm:57.0.8');
  assert.throws(() => evaluateAuditRecords([changedDependent], completeEvidence()), /unapproved vulnerabilities/);
  assert.throws(() => evaluateAuditRecords([deepmergeFinding(), deepmergeFinding()], completeEvidence()), /duplicate locally mitigated deepmerge/);
});

test('unknown advisories and mismatched IDs or dependents fail', () => {
  const unknown = { value: 'zod', children: { ID: 1243066, URL: 'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5' } };
  assert.throws(() => evaluateAuditRecords([unknown], completeEvidence()), /unapproved vulnerabilities/);
  const wrongId = forgeFinding();
  wrongId.children.ID += 1;
  assert.throws(() => evaluateAuditRecords([wrongId], completeEvidence()), /unapproved vulnerabilities/);
  const changedTitle = forgeFinding();
  changedTitle.children.Issue = 'changed advisory title';
  assert.throws(() => evaluateAuditRecords([changedTitle], completeEvidence()), /unapproved vulnerabilities/);
  const changedRange = forgeFinding();
  changedRange.children['Vulnerable Versions'] = '<1.4.0';
  assert.throws(() => evaluateAuditRecords([changedRange], completeEvidence()), /unapproved vulnerabilities/);
  const extraDependent = forgeFinding();
  extraDependent.children.Dependents.push('new-consumer@npm:1.0.0');
  assert.throws(() => evaluateAuditRecords([extraDependent], completeEvidence()), /unapproved vulnerabilities/);
});

test('unexpected upstream node-forge version, source, or duplicate copies fail', () => {
  const wrongVersion = evidence();
  wrongVersion.instances[0].version = '1.4.1';
  assert.throws(() => validateNodeForgeEvidence(wrongVersion), /not the reviewed upstream/);
  const changedSource = evidence();
  changedSource.instances[0].rsaSha256 = '0'.repeat(64);
  assert.throws(() => validateNodeForgeEvidence(changedSource), /not the reviewed upstream/);
  const duplicate = evidence();
  duplicate.instances.push(structuredClone(duplicate.instances[0]));
  assert.throws(() => validateNodeForgeEvidence(duplicate), /exactly one installed/);
});

test('lockfile and exact root resolution must reference upstream node-forge 1.4.5', () => {
  const wrongResolution = evidence();
  wrongResolution.resolution = 'patch:node-forge@npm%3A1.4.0#old.patch';
  assert.throws(() => validateNodeForgeEvidence(wrongResolution), /exact reviewed upstream/);
  const missingLocator = evidence();
  missingLocator.lockfileHasUpstreamLocator = false;
  assert.throws(() => validateNodeForgeEvidence(missingLocator), /exact reviewed upstream/);
});

test('deepmerge evidence rejects missing patch, changed entry source, duplicates, or changed lock locator', () => {
  const missing = deepmergeEvidence(); missing.patchExists = false;
  assert.throws(() => validateDeepmergeEvidence(missing), /missing or has changed/);
  const changedPatch = deepmergeEvidence(); changedPatch.patchSha256 = '0'.repeat(64);
  assert.throws(() => validateDeepmergeEvidence(changedPatch), /missing or has changed/);
  const changedSource = deepmergeEvidence(); changedSource.instances[0].files['dist/umd.js'] = '0'.repeat(64);
  assert.throws(() => validateDeepmergeEvidence(changedSource), /not the reviewed patched/);
  const duplicate = deepmergeEvidence(); duplicate.instances.push(structuredClone(duplicate.instances[0]));
  assert.throws(() => validateDeepmergeEvidence(duplicate), /exactly one installed deepmerge/);
  const wrongResolution = deepmergeEvidence(); wrongResolution.resolution = 'npm:4.3.1';
  assert.throws(() => validateDeepmergeEvidence(wrongResolution), /exact reviewed Yarn patch locator/);
  const missingLocator = deepmergeEvidence(); missingLocator.lockfileHasPatchedLocator = false;
  assert.throws(() => validateDeepmergeEvidence(missingLocator), /exact reviewed Yarn patch locator/);
});
