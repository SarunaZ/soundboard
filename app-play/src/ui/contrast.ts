function luminance(hex: string): number {
  const channels = hex.slice(1).match(/.{2}/g)?.map((value) => parseInt(value, 16) / 255) ?? [0, 0, 0];
  const [red, green, blue] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

/** Blend two six digit hex colors while retaining the existing UI blend rounding. */
export function mixHex(foreground: string, background: string, foregroundWeight: number): string {
  const front = foreground.match(/^#([\da-f]{6})$/i)?.[1];
  const back = background.match(/^#([\da-f]{6})$/i)?.[1];
  if (!front || !back) return background;
  return `#${[0, 2, 4].map((offset) => Math.round(
    parseInt(back.slice(offset, offset + 2), 16) * (1 - foregroundWeight)
      + parseInt(front.slice(offset, offset + 2), 16) * foregroundWeight,
  ).toString(16).padStart(2, '0')).join('')}`;
}

export function contrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

/** Keep a preferred theme color only when it meets small-text contrast on every surface. */
export function textColorForBackground(preferred: string, fallback: string, backgrounds: readonly string[]): string {
  return backgrounds.every((background) => contrastRatio(preferred, background) >= 4.5) ? preferred : fallback;
}

/** Choose whichever of opaque black or white has the stronger WCAG contrast. */
export function contrastForeground(hex: string): string {
  const luminanceValue = luminance(hex);
  const againstBlack = (luminanceValue + 0.05) / 0.05;
  const againstWhite = 1.05 / (luminanceValue + 0.05);
  return againstBlack >= againstWhite ? '#000000' : '#ffffff';
}
