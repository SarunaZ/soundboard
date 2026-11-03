#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
BUILD_SCRIPT="$SCRIPT_DIR/build-android.sh"
CACHE=${1:?Usage: test-source-cache.sh VERIFIED_SOURCE_CACHE_DIR}
TEMP=$(mktemp -d)
trap 'rm -rf "$TEMP"' EXIT

run_verify() {
  FFMPEG_SOURCE_CACHE="$1" bash "$BUILD_SCRIPT" --output-root "$TEMP/output" --verify-source-only
}

run_verify "$CACHE"
if find "$TEMP/output" -type f -print -quit | grep -q .; then
  echo 'Source verification unexpectedly produced build artifacts.' >&2
  exit 1
fi

mkdir "$TEMP/missing"
cp "$CACHE/ffmpeg-8.0.3.tar.xz" "$CACHE/ffmpeg-8.0.3.tar.xz.asc" "$TEMP/missing/"
if run_verify "$TEMP/missing" >"$TEMP/missing.log" 2>&1; then
  echo 'Source verification accepted a cache missing ffmpeg-devel.asc.' >&2
  exit 1
fi

cp -a "$CACHE" "$TEMP/mutated-tar"
printf 'tamper' >> "$TEMP/mutated-tar/ffmpeg-8.0.3.tar.xz"
if run_verify "$TEMP/mutated-tar" >"$TEMP/mutated-tar.log" 2>&1; then
  echo 'Source verification accepted a modified FFmpeg tarball.' >&2
  exit 1
fi

cp -a "$CACHE" "$TEMP/mutated-key"
printf 'not a valid OpenPGP key\n' > "$TEMP/mutated-key/ffmpeg-devel.asc"
if run_verify "$TEMP/mutated-key" >"$TEMP/mutated-key.log" 2>&1; then
  echo 'Source verification accepted a modified signing key file.' >&2
  exit 1
fi

echo 'FFmpeg source-cache checks passed: valid evidence accepted; missing and mutated evidence rejected; no binaries built.'
