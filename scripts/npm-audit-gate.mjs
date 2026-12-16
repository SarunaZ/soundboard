import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nodeForgeResolution = 'npm:1.4.5';
const nodeForgeResolutionKey = 'node-forge@npm:^1.3.3';
const upstreamForgeRsaSha256 = '8e16bfec1e90ebdf93faeb9c043fcd8667a27e97bd20c897f005f2ae0336b52b';
const deepmergeResolution = 'patch:deepmerge@npm%3A4.3.1#./.yarn/patches/deepmerge-npm-4.3.1-security.patch';
const deepmergeResolutionKey = 'deepmerge@npm:^4.3.1';
const deepmergePatchPath = '.yarn/patches/deepmerge-npm-4.3.1-security.patch';
const deepmergePatchSha256 = '48cd8388e2a4b8b2df2f2c2b261784d749c51498986530e44b3cf2132adce01d';
const patchedDeepmergeFiles = {
  'index.js': 'f2141d0e3709615adf121d61c900e0689918ab326801f1f49a33a3e5d2c1c5ce',
  'dist/cjs.js': '19b736ecac2d03689504bff2b5301cf3cb242f3c840821cb8a9114da47c17cad',
  'dist/umd.js': 'c101b56949330c0c59760eea02f8006559fcbb1eb7e56602106ede2841d85e48',
};
const acceptedDeepmergeAdvisory = {
  packageName: 'deepmerge',
  id: 1243505,
  issue: 'deepmerge mergeObject() allows prototype poisoning of returned objects',
  url: 'https://github.com/advisories/GHSA-gcqx-w48m-w2h4',
  severity: 'low',
  vulnerableVersions: '>=4.2.0 <=4.3.1',
  version: '4.3.1',
  dependent: '@expo/config@npm:57.0.7',
};

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function parseAuditJsonLines(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.map((line, index) => {
    let record;
    try {
      record = JSON.parse(line);
    } catch (error) {
      throw new Error(`npm audit emitted invalid JSON on line ${index + 1}: ${error.message}`);
    }
    if (!record || typeof record !== 'object' || typeof record.value !== 'string' || !record.children || typeof record.children !== 'object') {
      throw new Error(`npm audit emitted an unexpected record on line ${index + 1}.`);
    }
    return record;
  });
}

function isExactDeepmergeAdvisory(record) {
  const issue = record.children;
  const versions = issue['Tree Versions'];
  const dependents = issue.Dependents;
  return record.value === acceptedDeepmergeAdvisory.packageName
    && issue.ID === acceptedDeepmergeAdvisory.id
    && issue.Issue === acceptedDeepmergeAdvisory.issue
    && issue.URL === acceptedDeepmergeAdvisory.url
    && issue.Severity === acceptedDeepmergeAdvisory.severity
    && issue['Vulnerable Versions'] === acceptedDeepmergeAdvisory.vulnerableVersions
    && Array.isArray(versions) && versions.length === 1 && versions[0] === acceptedDeepmergeAdvisory.version
    && Array.isArray(dependents) && dependents.length === 1 && dependents[0] === acceptedDeepmergeAdvisory.dependent;
}

export function evaluateAuditRecords(records, evidence) {
  validateNodeForgeEvidence(evidence?.nodeForge);
  validateDeepmergeEvidence(evidence?.deepmerge);
  const unexpected = records.filter((record) => !isExactDeepmergeAdvisory(record));
  if (unexpected.length) {
    const labels = unexpected.map((record) => `${record.value} ${record.children?.URL ?? 'unknown advisory'}`).join(', ');
    throw new Error(`npm audit found unapproved vulnerabilities: ${labels}`);
  }
  if (records.filter(isExactDeepmergeAdvisory).length > 1) throw new Error('npm audit returned duplicate locally mitigated deepmerge findings.');
  return { localMitigations: records.filter(isExactDeepmergeAdvisory).length };
}

export function validateAuditCommandResult(status, records) {
  if (status !== 0 && status !== 1) {
    throw new Error(`yarn npm audit failed with exit code ${status ?? 'unknown'}.`);
  }
  if (status === 1 && records.length === 0) {
    throw new Error('yarn npm audit exited with findings but returned no machine-readable audit records.');
  }
  if (status === 0 && records.length > 0) {
    throw new Error('yarn npm audit returned vulnerability records with a success exit code.');
  }
}

export function validateNodeForgeEvidence(evidence) {
  if (!evidence || evidence.resolution !== nodeForgeResolution || evidence.lockfileHasUpstreamLocator !== true) {
    throw new Error('node-forge is not pinned to the exact reviewed upstream 1.4.5 locator.');
  }
  if (evidence.instances?.length !== 1) {
    throw new Error(`Expected exactly one installed node-forge instance; found ${evidence.instances?.length ?? 0}.`);
  }
  for (const instance of evidence.instances) {
    if (instance.version !== '1.4.5' || instance.rsaSha256 !== upstreamForgeRsaSha256) {
      throw new Error(`Installed node-forge is not the reviewed upstream 1.4.5 instance: ${instance.path ?? 'unknown path'}.`);
    }
  }
}

export function validateDeepmergeEvidence(evidence) {
  if (!evidence || evidence.resolution !== deepmergeResolution || evidence.lockfileHasPatchedLocator !== true) {
    throw new Error('deepmerge is not pinned to the exact reviewed Yarn patch locator.');
  }
  if (evidence.patchExists !== true || evidence.patchSha256 !== deepmergePatchSha256) {
    throw new Error('The reviewed deepmerge patch is missing or has changed.');
  }
  if (evidence.instances?.length !== 1) {
    throw new Error(`Expected exactly one installed deepmerge instance; found ${evidence.instances?.length ?? 0}.`);
  }
  for (const instance of evidence.instances) {
    if (instance.version !== acceptedDeepmergeAdvisory.version || Object.entries(patchedDeepmergeFiles).some(([file, hash]) => instance.files?.[file] !== hash)) {
      throw new Error(`Installed deepmerge is not the reviewed patched 4.3.1 instance: ${instance.path ?? 'unknown path'}.`);
    }
  }
}

function readPackageJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function collectPackageInstances(projectRoot, packageName, packageFiles) {
  const instances = [];
  const visitedModulesDirectories = new Set();
  let visitedPackages = 0;

  function visitNodeModules(modulesDirectory) {
    if (!fs.existsSync(modulesDirectory)) return;
    let realModulesDirectory;
    try {
      realModulesDirectory = fs.realpathSync(modulesDirectory);
    } catch {
      return;
    }
    if (visitedModulesDirectories.has(realModulesDirectory)) return;
    visitedModulesDirectories.add(realModulesDirectory);
    if (visitedModulesDirectories.size > 10_000) throw new Error('Dependency traversal exceeded the node_modules directory limit.');

    for (const entry of fs.readdirSync(realModulesDirectory, { withFileTypes: true })) {
      if (entry.name === '.bin') continue;
      const entryPath = path.join(realModulesDirectory, entry.name);
      const packageDirectories = entry.name.startsWith('@') && entry.isDirectory()
        ? fs.readdirSync(entryPath, { withFileTypes: true }).map((child) => path.join(entryPath, child.name))
        : [entryPath];

      for (const packageDirectory of packageDirectories) {
        let realPackageDirectory;
        try {
          realPackageDirectory = fs.realpathSync(packageDirectory);
        } catch {
          continue;
        }
        let stat;
        try {
          stat = fs.statSync(realPackageDirectory);
        } catch {
          continue;
        }
        if (!stat.isDirectory()) continue;
        visitedPackages += 1;
        if (visitedPackages > 100_000) throw new Error('Dependency traversal exceeded the installed package limit.');

        const manifestPath = path.join(realPackageDirectory, 'package.json');
        if (fs.existsSync(manifestPath)) {
          let manifest;
          try {
            manifest = readPackageJson(manifestPath);
          } catch (error) {
            throw new Error(`Could not read installed dependency manifest ${manifestPath}: ${error.message}`);
          }
          if (manifest.name === packageName) {
            const files = {};
            for (const relative of packageFiles) {
              const filePath = path.join(realPackageDirectory, relative);
              if (!fs.existsSync(filePath)) throw new Error(`Installed ${packageName} is missing ${relative}: ${realPackageDirectory}`);
              files[relative] = sha256(fs.readFileSync(filePath));
            }
            instances.push({ path: realPackageDirectory, version: manifest.version, files });
          }
        }

        visitNodeModules(path.join(realPackageDirectory, 'node_modules'));
      }
    }
  }

  visitNodeModules(path.join(projectRoot, 'node_modules'));
  for (const workspace of ['shared', 'service', 'worker', 'app-client', 'app-play']) {
    visitNodeModules(path.join(projectRoot, workspace, 'node_modules'));
  }
  return instances;
}

function collectNodeForgeInstances(projectRoot) {
  return collectPackageInstances(projectRoot, 'node-forge', ['lib/rsa.js']).map((instance) => ({
    path: instance.path, version: instance.version, rsaSha256: instance.files['lib/rsa.js'],
  }));
}

function collectDeepmergeInstances(projectRoot) {
  return collectPackageInstances(projectRoot, 'deepmerge', Object.keys(patchedDeepmergeFiles));
}

export function collectNodeForgeEvidence(projectRoot = root) {
  const packageJson = readPackageJson(path.join(projectRoot, 'package.json'));
  const lockfile = fs.readFileSync(path.join(projectRoot, 'yarn.lock'), 'utf8');
  return {
    resolution: packageJson.resolutions?.[nodeForgeResolutionKey],
    lockfileHasUpstreamLocator: /"node-forge@npm:1\.4\.5":\s+version: 1\.4\.5\s+resolution: "node-forge@npm:1\.4\.5"/.test(lockfile),
    instances: collectNodeForgeInstances(projectRoot),
  };
}

export function collectDeepmergeEvidence(projectRoot = root) {
  const packageJson = readPackageJson(path.join(projectRoot, 'package.json'));
  const lockfile = fs.readFileSync(path.join(projectRoot, 'yarn.lock'), 'utf8');
  const patchPath = path.join(projectRoot, deepmergePatchPath);
  const patchExists = fs.existsSync(patchPath);
  const patchSha256 = patchExists ? sha256(fs.readFileSync(patchPath)) : null;
  const patchLocator = 'deepmerge@patch:deepmerge@npm%3A4.3.1#./.yarn/patches/deepmerge-npm-4.3.1-security.patch';
  return {
    resolution: packageJson.resolutions?.[deepmergeResolutionKey],
    lockfileHasPatchedLocator: lockfile.includes(patchLocator),
    patchExists,
    patchSha256,
    instances: collectDeepmergeInstances(projectRoot),
  };
}

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  return result;
}

export function runAuditGate(projectRoot = root) {
  const evidence = { nodeForge: collectNodeForgeEvidence(projectRoot), deepmerge: collectDeepmergeEvidence(projectRoot) };
  validateNodeForgeEvidence(evidence.nodeForge);
  validateDeepmergeEvidence(evidence.deepmerge);

  const regression = run(process.execPath, ['--test', 'scripts/node-forge-security.test.cjs'], projectRoot);
  if (regression.stdout) process.stdout.write(regression.stdout);
  if (regression.stderr) process.stderr.write(regression.stderr);
  if (regression.status !== 0) throw new Error('The node-forge security regression test did not pass.');

  const deepmergeRegression = run(process.execPath, ['--test', 'scripts/deepmerge-security.test.cjs'], projectRoot);
  if (deepmergeRegression.stdout) process.stdout.write(deepmergeRegression.stdout);
  if (deepmergeRegression.stderr) process.stderr.write(deepmergeRegression.stderr);
  if (deepmergeRegression.status !== 0) throw new Error('The deepmerge security regression test did not pass.');

  const audit = run('yarn', ['npm', 'audit', '--all', '--recursive', '--json'], projectRoot);
  if (audit.stderr) process.stderr.write(audit.stderr);
  if (audit.stdout) process.stdout.write(audit.stdout);
  const records = parseAuditJsonLines(audit.stdout ?? '');
  validateAuditCommandResult(audit.status, records);
  const result = evaluateAuditRecords(records, evidence);
  if (result.localMitigations > 0) {
    process.stdout.write(`npm audit reported ${result.localMitigations} exact deepmerge finding(s); upstream Forge and local deepmerge mitigations are verified.\n`);
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runAuditGate();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
