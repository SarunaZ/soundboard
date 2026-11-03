const test = require('node:test');
const assert = require('node:assert/strict');
const { assertSelectedVersions, selectedVersionsFromReport } = require('./assert-play-gradle-security-versions.cjs');

const secureReport = [
  'releaseRuntimeClasspath - Runtime classpath of compilation \'release\'.',
  '|    +--- commons-io:commons-io:1.4 -> 2.22.0',
  '|    +--- commons-io:commons-io:2.22.0',
  '|    +--- com.google.code.gson:gson:2.8.6 -> 2.14.0',
  '\\--- com.google.code.gson:gson:2.14.0 (*)',
  '|    +--- com.google.guava:guava:33.3.1-android -> 33.7.2-android',
  '\\--- com.google.guava:guava:33.7.2-android (*)',
  '|    +--- com.android.billingclient:billing:8.0.0 -> 9.1.0',
  '\\--- com.android.billingclient:billing:9.1.0 (*)',
].join('\n');

test('accepts old requested versions when every selected Gradle version is patched', () => {
  assert.deepEqual(assertSelectedVersions(secureReport), {
    'commons-io:commons-io': '2.22.0',
    'com.google.code.gson:gson': '2.14.0',
    'com.google.guava:guava': '33.7.2-android',
    'com.android.billingclient:billing': '9.1.0',
  });
});

test('fails if a security-sensitive dependency is missing from the graph report', () => {
  assert.throws(() => assertSelectedVersions('|--- commons-io:commons-io:2.22.0'), /gson.*no resolved version/);
});

test('fails closed when a module has multiple selected versions', () => {
  assert.throws(() => assertSelectedVersions(`${secureReport}\n|--- commons-io:commons-io:2.6`), /commons-io.*2.22.0.*2.6/);
});

test('reports only resolved targets after Gradle conflict arrows', () => {
  assert.deepEqual(selectedVersionsFromReport(secureReport), {
    'commons-io:commons-io': ['2.22.0'],
    'com.google.code.gson:gson': ['2.14.0'],
    'com.google.guava:guava': ['33.7.2-android'],
    'com.android.billingclient:billing': ['9.1.0'],
  });
});

test('rejects vulnerable Guava Android when it remains selected in the resolved graph', () => {
  const vulnerableReport = secureReport.replace('33.7.2-android (*)', '33.3.1-android (*)');
  assert.throws(() => assertSelectedVersions(vulnerableReport), /Expected com\.google\.guava:guava to resolve only to 33\.7\.2-android; got .*33\.3\.1-android/);
});

test('requires Play Billing 9.1.0 and rejects any selected 7.x client', () => {
  const report = secureReport.replace('billing:8.0.0 -> 9.1.0', 'billing:7.1.1 -> 7.1.1').replace('billing:9.1.0 (*)', 'billing:7.1.1 (*)');
  assert.throws(() => assertSelectedVersions(report), /Expected com\.android\.billingclient:billing to resolve only to 9\.1\.0; got 7\.1\.1/);
  const missingBilling = secureReport.split('\n').filter((line) => !line.includes('com.android.billingclient:billing')).join('\n');
  assert.throws(() => assertSelectedVersions(missingBilling), /com\.android\.billingclient:billing.*no resolved version/);
});
