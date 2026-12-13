// Playback capture is part of the Play app by default; an explicit false is
// retained for diagnostic builds that need to isolate the other sources.
const captureEnabled = process.env.EXPO_PUBLIC_DEVICE_AUDIO_CAPTURE_ENABLED !== 'false';
const buildMode = process.env.SOUNDBOARD_PLAY_BUILD_MODE ?? 'prod';
if (!['prod', 'free', 'paid'].includes(buildMode)) {
  throw new Error(`Unsupported Stimmyz Play build mode: ${buildMode}`);
}

module.exports = ({ config }) => {
  const qa = buildMode !== 'prod';
  const tier = buildMode === 'paid' ? 'paid' : 'free';
  const qaPackageIds = {
    free: 'dev.sarunas.soundboard.play.qa.free',
    paid: 'dev.sarunas.soundboard.play.qa.paid',
  };
  return {
    ...config,
    name: qa ? `Stimmyz QA ${tier === 'paid' ? 'Paid' : 'Free'}` : config.name,
    android: {
      ...config.android,
      ...(qa ? { package: qaPackageIds[tier] } : {}),
    },
    extra: {
      ...config.extra,
      soundboardBuildMode: buildMode,
    },
    plugins: [
      ...(config.plugins ?? []),
      ...(captureEnabled ? ['./plugins/withDeviceAudioCapture'] : []),
    ],
  };
};
