import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function readActualPalettes() {
  const path = new URL('./theme.ts', import.meta.url);
  const source = readFileSync(path, 'utf8')
    .replace("import { useColorScheme } from 'react-native';", '')
    .replace("export { contrastForeground } from './contrast';", '')
    .replaceAll('export const ', 'const ')
    .replaceAll('export function ', 'function ');
  const javascript = stripTypeScriptTypes(source, { mode: 'strip' });
  const context = { useColorScheme: () => null };
  runInNewContext(`${javascript}\nglobalThis.actualThemes = themes;`, context);
  return Object.values(context.actualThemes);
}

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(left, right) {
  const values = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('Pro action foreground and privacy copy meet 4.5:1 on all nine themes', async () => {
  const { contrastForeground } = await import('./contrast.ts');
  const palettes = readActualPalettes();
  assert.equal(palettes.length, 9, 'test every actual named theme');
  for (const theme of palettes) {
    assert.ok(ratio(contrastForeground(theme.accent), theme.accent) >= 4.5, `${theme.name} action text on accent`);
    assert.ok(ratio(theme.text, theme.surface) >= 4.5, `${theme.name} privacy copy and links on card surface`);
    assert.ok(ratio(theme.text, theme.background) >= 4.5, `${theme.name} onboarding copy on screen background`);
  }
});

test('small Pro copy uses theme colors that meet 4.5:1 on actual Pro surfaces across all nine themes', async () => {
  const { textColorForBackground } = await import('./contrast.ts');
  const palettes = readActualPalettes();
  assert.equal(palettes.length, 9, 'test every actual named theme');
  for (const theme of palettes) {
    const contexts = [
      ['Pro hero supporting copy', theme.muted, theme.softGradient],
      ['Pro hero kicker', theme.accent, theme.softGradient],
      ['Pro card supporting copy', theme.muted, [theme.surface]],
      ['Pro card accent text', theme.accent, [theme.surface]],
      ['Pro screen supporting copy', theme.muted, [theme.background]],
      ['Pro limit dialog supporting copy', theme.muted, [theme.surface]],
      ['Pro limit dialog kicker', theme.accent, [theme.surface]],
      ['locked playback supporting copy', theme.muted, [theme.surface]],
      ['locked playback row detail', theme.muted, [theme.surfaceAlt]],
      ['locked playback row accent', theme.accent, [theme.surfaceAlt]],
    ];
    for (const [label, preferred, backgrounds] of contexts) {
      const color = textColorForBackground(preferred, theme.text, backgrounds);
      for (const background of backgrounds) {
        assert.ok(ratio(color, background) >= 4.5, `${theme.name} ${label}: ${color} on ${background}`);
      }
      assert.equal(color, backgrounds.every((background) => ratio(preferred, background) >= 4.5) ? preferred : theme.text,
        `${theme.name} ${label} should retain an accessible preferred color or fall back to theme text`);
    }
  }
});
