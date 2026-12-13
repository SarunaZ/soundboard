import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedDeviceAudioModuleFiles, allowedPlayBillingModuleFiles, isAllowedPath, forbiddenMarker, resolveLocalImport, validateRecordingPermissionPolicy, validateReleaseMetadata, verifyStage } from './verify-play-stage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('the Play stage accepts only declared profile inputs and explicit shared leaves', () => {
  assert.equal(isAllowedPath('app-play/App.tsx'), true);
  assert.equal(isAllowedPath('app-play/src/media/localAudio.ts'), true);
  assert.equal(isAllowedPath('app-play/src/monetization/limits.ts'), true);
  assert.equal(isAllowedPath('app-play/src/analytics/productAnalytics.ts'), false);
  assert.equal(isAllowedPath('app-play/src/onboarding/storage.ts'), true);
  assert.equal(isAllowedPath('app-play/src/onboarding/finalize.ts'), true);
  assert.equal(isAllowedPath('app-play/src/private.ts'), false);
  assert.equal(isAllowedPath('app-play/assets/stimyz/icon.png'), true);
  assert.equal(isAllowedPath('app-play/assets/stimyz/android-icon-foreground.png'), true);
  assert.equal(isAllowedPath('app-play/assets/stimyz/android-icon-monochrome.png'), true);
  assert.equal(isAllowedPath('app-play/assets/stimyz/stimmyz-logo-transparent.png'), true);
  assert.equal(isAllowedPath('app-play/assets/stimyz/extra.png'), false);
  assert.equal(isAllowedPath('app-client/src/audio/engine.ts'), true);
  assert.equal(isAllowedPath('app-client/src/transfer/folderTransfer.ts'), true);
  assert.equal(isAllowedPath('app-client/src/transfer/other.ts'), false);
  assert.equal(isAllowedPath('app-client/src/board/reorderGeometry.ts'), true);
  assert.equal(isAllowedPath('app-client/src/board/Board.tsx'), false);
  assert.equal(isAllowedPath('app-client/package.json'), true);
  assert.equal(isAllowedPath('service/package.json'), true);
  assert.equal(isAllowedPath('.yarn/patches/metro-npm-0.84.4-security.patch'), true);
  assert.equal(isAllowedPath('.yarn/patches/node-forge-npm-1.4.0-security.patch'), true);
  assert.equal(isAllowedPath('.yarn/patches/deepmerge-npm-4.3.1-security.patch'), true);
  assert.equal(isAllowedPath('.yarn/patches/unreviewed.patch'), false);
  assert.equal(isAllowedPath('.yarn/cache/unreviewed.zip'), false);
  assert.equal(isAllowedPath('scripts/native-ffmpeg/build-android.sh'), true);
  assert.equal(isAllowedPath('scripts/native-ffmpeg/README.md'), true);
  assert.equal(isAllowedPath('scripts/native-ffmpeg/LICENSE'), true);
  assert.equal(isAllowedPath('scripts/native-tests/ffmpeg_decode_probe.c'), true);
  assert.equal(isAllowedPath('scripts/assert-play-gradle-security-versions.cjs'), true);
  assert.equal(isAllowedPath('scripts/native-ffmpeg/unreviewed.sh'), false);
  assert.equal(isAllowedPath('app-client/src/editor/EditorScreen.tsx'), false);
  assert.equal(isAllowedPath('app-client/modules/soundboard-youtube/index.js'), false);
  assert.equal(isAllowedPath('app-play/android/app/build.gradle'), false);
  assert.equal(isAllowedPath('app-play/play-native-modules/soundboard-device-audio/android/build.gradle'), true);
  assert.equal(isAllowedPath('app-play/play-native-modules/foreign/android/build.gradle'), false);
  assert.equal(isAllowedPath('app-play/play-native-modules/soundboard-device-audio/android/src/main/AndroidManifest.xml'), false);
  assert.equal(isAllowedPath('app-play/.env.local'), false);
  for (const relative of [
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/cpp/CMakeLists.txt',
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/cpp/playback_dsp.h',
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/cpp/playback_dsp.cpp',
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/cpp/playback_dsp_jni.cpp',
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/java/dev/sarunas/soundboard/deviceaudio/PlaybackPreparation.kt',
    'app-play/play-native-modules/soundboard-device-audio/android/src/main/java/dev/sarunas/soundboard/deviceaudio/NativePlaybackDsp.kt',
    'app-play/play-native-modules/soundboard-device-audio/android/src/test/java/dev/sarunas/soundboard/deviceaudio/PlaybackPreparationTest.kt',
  ]) assert.ok(allowedDeviceAudioModuleFiles.has(relative), `missing Play native allowlist entry: ${relative}`);
  for (const relative of allowedPlayBillingModuleFiles) assert.equal(isAllowedPath(relative), true, `missing Play Billing allowlist entry: ${relative}`);
});

test('extractor and YouTube source markers are rejected case-insensitively', () => {
  for (const text of ['soundboard-youtube', 'yt-dlp', 'YoutubeExtractor', 'youtube.com/watch']) {
    assert.equal(forbiddenMarker.test(text), true, text);
  }
  assert.equal(forbiddenMarker.test('expo-audio'), false);
});

test('relative imports resolve from the staged file location', () => {
  const stageRoot = path.resolve(process.cwd(), 'temporary-stage');
  const board = path.join(stageRoot, 'app-play/src/ui/Board.tsx');
  const library = path.join(stageRoot, 'app-play/src/data/library.ts');
  const existing = new Set([board, library]);
  assert.equal(
    resolveLocalImport(board, '../data/library', (candidate) => existing.has(candidate)),
    library,
  );
  assert.equal(resolveLocalImport(board, '../unknown', () => false), null);
});

test('release metadata accepts the 1.0.5 Play update', () => {
  assert.doesNotThrow(() => validateReleaseMetadata({ version: '1.0.5', android: { versionCode: 6 } }));
});

test('release metadata rejects unsafe versions and non-positive or fractional codes', () => {
  for (const version of ['', 'v1.0.1', '1.0', '01.0.1', '1.0.1/evil', '1.0.1\n']) {
    assert.throws(() => validateReleaseMetadata({ version, android: { versionCode: 2 } }), /semantic version/);
  }
  for (const versionCode of [0, -1, 1.5, 2_100_000_001, Number.MAX_SAFE_INTEGER + 1, '2', null]) {
    assert.throws(() => validateReleaseMetadata({ version: '1.0.1', android: { versionCode } }), /positive integer/);
  }
});

test('Play recording policy requires foreground mic permission and keeps capture out of static app.json', () => {
  const config = {
    android: { blockedPermissions: ['android.permission.READ_MEDIA_AUDIO'], minSdkVersion: 24, targetSdkVersion: 36, compileSdkVersion: 36 },
    plugins: [['expo-audio', {
      microphonePermission: 'Stimmyz uses microphone access to record sounds you choose to save.',
      recordAudioAndroid: true,
      enableBackgroundRecording: false,
      enableBackgroundPlayback: false,
    }], ['react-native-audio-api', { androidPermissions: [], androidForegroundService: false, iosBackgroundMode: false }]],
  };
  assert.doesNotThrow(() => validateRecordingPermissionPolicy(config));
  assert.throws(() => validateRecordingPermissionPolicy({ ...config, android: { blockedPermissions: ['android.permission.RECORD_AUDIO'] } }), /allow RECORD_AUDIO/);
  const replaceAudio = (options) => ({ ...config, plugins: [['expo-audio', options], config.plugins[1]] });
  assert.throws(() => validateRecordingPermissionPolicy(replaceAudio({ ...config.plugins[0][1], recordAudioAndroid: false })), /enable Android recording/);
  assert.throws(() => validateRecordingPermissionPolicy(replaceAudio({ ...config.plugins[0][1], microphonePermission: false })), /iOS microphone/);
  assert.throws(() => validateRecordingPermissionPolicy(replaceAudio({ ...config.plugins[0][1], enableBackgroundRecording: true })), /background recording/);
  assert.throws(() => validateRecordingPermissionPolicy({ ...config, android: { blockedPermissions: ['android.permission.POST_NOTIFICATIONS'] } }), /allow notifications/);
  assert.throws(() => validateRecordingPermissionPolicy({ ...config, plugins: [] }), /expo-audio/);
  assert.throws(() => validateRecordingPermissionPolicy({ ...config, plugins: [config.plugins[0], ['react-native-audio-api', { ...config.plugins[1][1], androidForegroundService: true }]] }), /disable its optional background services/);
});

test('stage verifier accepts the isolated Play profile and rejects extractor source', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'soundboard-play-stage-'));
  const reviewedPatches = new Map([
    ['.yarn/patches/metro-npm-0.84.4-security.patch', '.yarn/patches/metro-npm-0.84.4-security.patch'],
    ['.yarn/patches/node-forge-npm-1.4.0-security.patch', '.yarn/patches/node-forge-npm-1.4.0-security.patch'],
    ['.yarn/patches/deepmerge-npm-4.3.1-security.patch', '.yarn/patches/deepmerge-npm-4.3.1-security.patch'],
  ]);
  const write = (relative, value) => {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, value);
  };
  try {
    write('package.json', JSON.stringify({ workspaces: ['app-play'] }));
    for (const [relative, source] of reviewedPatches) {
      write(relative, fs.readFileSync(path.resolve(__dirname, '..', source)));
    }
    for (const [relative, name] of [
      ['shared/package.json', '@soundboard/shared'],
      ['service/package.json', '@soundboard/service'],
      ['worker/package.json', '@soundboard/media-worker'],
      ['app-client/package.json', 'app-client'],
    ]) write(relative, JSON.stringify({ name, scripts: relative === 'app-client/package.json' ? { test: 'onDeviceYoutube.test.mjs' } : {} }));
    write('app-play/app.json', JSON.stringify({ expo: {
      version: '1.0.5',
      icon: './assets/stimyz/icon.png',
      android: {
        package: 'dev.sarunas.soundboard.play', versionCode: 6, allowBackup: false, usesCleartextTraffic: false,
        minSdkVersion: 24, targetSdkVersion: 36, compileSdkVersion: 36,
        adaptiveIcon: {
          foregroundImage: './assets/stimyz/android-icon-foreground.png',
          monochromeImage: './assets/stimyz/android-icon-monochrome.png',
        },
      },
      plugins: [['expo-audio', { microphonePermission: 'Record local sounds.', recordAudioAndroid: true, enableBackgroundRecording: false, enableBackgroundPlayback: false }], ['react-native-audio-api', { androidPermissions: [], androidForegroundService: false, iosBackgroundMode: false }]],
    } }));
    write('app-play/app.config.js', "const enabled = process.env.EXPO_PUBLIC_DEVICE_AUDIO_CAPTURE_ENABLED !== 'false'; const ids = ['dev.sarunas.soundboard.play.qa.free','dev.sarunas.soundboard.play.qa.paid'];\nmodule.exports = ({ config }) => ({ ...config, name: 'Stimmyz QA', plugins: [...(config.plugins ?? []), ...(enabled ? ['./plugins/withDeviceAudioCapture'] : [])] });\n");
    write('app-play/package.json', JSON.stringify({
      dependencies: { expo: '~57.0.13' },
      expo: { autolinking: {
        nativeModulesDir: './play-native-modules',
        android: { exclude: ['soundboard-youtube'] },
        ios: { exclude: ['soundboard-youtube'] },
      } },
    }));
    write('app-play/index.ts', "import { registerRootComponent } from 'expo'; import App from './App'; registerRootComponent(App);\n");
    write('app-play/src/monetization/playBilling.ts', "const adapter = createBillingAdapter(native); export { adapter };\n");
    write('app-play/App.tsx', 'export default function App() {}\n');
    write('app-play/assets/stimyz/icon.png', 'test-icon');
    write('app-play/assets/stimyz/android-icon-foreground.png', 'test-foreground');
    write('app-play/assets/stimyz/android-icon-monochrome.png', 'test-monochrome');
    write('app-play/assets/stimyz/stimmyz-logo-transparent.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    write('app-play/src/ui/BrandHeader.tsx', "const logo = require('../../assets/stimyz/stimmyz-logo-transparent.png');\n");
    write('app-play/src/monetization/limits.ts', 'export const freeLimit = 50;\n');
    write('app-play/src/onboarding/storage.ts', 'export const completionVersion = 1;\n');
    write('app-play/plugins/withDeviceAudioCapture.js', 'module.exports = () => {};\n');
    for (const relative of allowedDeviceAudioModuleFiles) {
      write(relative, relative.endsWith('.json') ? '{}' : '// device audio module test fixture\n');
    }
    for (const relative of allowedPlayBillingModuleFiles) {
      write(relative, relative.endsWith('.json') ? '{}' : '// Play Billing module test fixture\n');
    }
    write('play-stage-inventory.json', JSON.stringify({ profile: 'prod' }));
    assert.deepEqual(verifyStage(root), { files: 48, sourceFiles: 12 });

    write('.yarn/patches/metro-npm-0.84.4-security.patch', 'changed patch');
    assert.throws(() => verifyStage(root), /Reviewed Yarn patch hash changed/);
    write('.yarn/patches/metro-npm-0.84.4-security.patch', fs.readFileSync(path.resolve(__dirname, '..', '.yarn/patches/metro-npm-0.84.4-security.patch')));

    fs.rmSync(path.join(root, 'app-play/assets/stimyz/icon.png'));
    assert.throws(() => verifyStage(root), /Play icon asset is missing from the stage/);
    write('app-play/assets/stimyz/icon.png', 'test-icon');
    fs.rmSync(path.join(root, 'app-play/assets/stimyz/stimmyz-logo-transparent.png'));
    assert.throws(() => verifyStage(root), /Play transparent Stimmyz logo asset is missing from the stage/);
    write('app-play/assets/stimyz/stimmyz-logo-transparent.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

    write('app-play/app.json', JSON.stringify({ expo: {
      version: '1.0.1',
      android: { package: 'dev.sarunas.soundboard', versionCode: 3, allowBackup: false, usesCleartextTraffic: false },
    } }));
    assert.throws(() => verifyStage(root), /Play Android package/);
    write('app-play/app.json', JSON.stringify({ expo: {
      version: '1.0.1',
      android: { package: 'dev.sarunas.soundboard.play', versionCode: 3, allowBackup: false, usesCleartextTraffic: false },
    } }));

    write('app-play/src/ui/Bad.tsx', 'const source = "yt-dlp";\n');
    assert.throws(() => verifyStage(root), /Forbidden extractor marker in staged file/);
    fs.rmSync(path.join(root, 'app-play/src'), { recursive: true, force: true });
    write('app-client/modules/soundboard-youtube/index.js', 'module.exports = {};\n');
    assert.throws(() => verifyStage(root), /outside the Play build allowlist/);
    fs.rmSync(path.join(root, 'app-client'), { recursive: true, force: true });
    write('app-play/play-native-modules/soundboard-device-audio/android/src/main/AndroidManifest.xml', '<manifest />');
    assert.throws(() => verifyStage(root), /outside the Play build allowlist/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Play build staging removes product analytics and includes the billing native module', () => {
  const repo = path.resolve(__dirname, '..');
  const script = fs.readFileSync(path.join(repo, 'scripts', 'build-play-android.ps1'), 'utf8');
  assert.doesNotMatch(script, /EXPO_PUBLIC_PRODUCT_ANALYTICS|EnableProductAnalytics|AnalyticsDiagnostics/);
  assert.match(script, /src\/monetization/);
  assert.match(script, /soundboard-play-billing/);
  assert.ok(allowedPlayBillingModuleFiles.has('app-play/play-native-modules/soundboard-play-billing/android/src/main/java/dev/sarunas/soundboard/playbilling/BillingOfflineGracePolicy.kt'));
  assert.ok(allowedPlayBillingModuleFiles.has('app-play/play-native-modules/soundboard-play-billing/android/src/test/java/dev/sarunas/soundboard/playbilling/BillingOfflineGracePolicyTest.kt'));
  assert.match(script, /com\.android\.vending\.BILLING/);
  assert.match(script, /SoundboardDeviceAudioModule/);
  assert.match(script, /SoundboardPlayBillingModule/);
  assert.match(script, /ExpoModulesPackageList\.kt/);
  assert.ok(script.includes('posthog[-.]android'));
  assert.ok(script.includes('(us|eu)\\.i\\.posthog\\.com'));
  assert.ok(script.includes('app\\.posthog\\.com'));
  assert.match(script, /nativeModuleAutolinking=device-audio\+play-billing/);
  assert.doesNotMatch(script, /nativeModuleAutolinking=device-audio-only/);
  assert.match(script, /:soundboard-play-billing:testReleaseUnitTest/);
  assert.match(script, /billing-native-tests/);
  assert.match(script, /Billing native unit-test XML reports are missing/);
});

test('QA modes use distinct app IDs and production excludes the simulator source', () => {
  const repo = path.resolve(__dirname, '..');
  const script = fs.readFileSync(path.join(repo, 'scripts', 'build-play-android.ps1'), 'utf8');
  const config = fs.readFileSync(path.join(repo, 'app-play', 'app.config.js'), 'utf8');
  const qaAdapter = fs.readFileSync(path.join(repo, 'app-play', 'src', 'monetization', 'qaBuildAdapter.ts'), 'utf8');
  assert.match(script, /ValidateSet\('free', 'paid', 'prod'\)/);
  assert.match(script, /qaBuildAdapter\.ts/);
  assert.match(script, /STIMMYZ_INTERNAL_QA_ADAPTER/);
  assert.match(config, /dev\.sarunas\.soundboard\.play\.qa\.free/);
  assert.match(config, /dev\.sarunas\.soundboard\.play\.qa\.paid/);
  assert.match(config, /Stimmyz QA/);
  assert.match(qaAdapter, /publishEntitlement\(entitlement\)/);
  assert.match(qaAdapter, /EXPO_PUBLIC_SOUNDBOARD_PLAY_BUILD_MODE/);
  assert.doesNotMatch(qaAdapter, /AsyncStorage|SecureStore|SharedPreferences|DataStore/);
});
