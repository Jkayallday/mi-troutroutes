/**
 * Compute relative WCAG 2.1 luminance for a 3- or 6-digit hex color and pick
 * an ink color ('#040a08' or '#ffffff') that meets >= 4.5:1 text contrast.
 */
export function getReadableTextOnHex(hex: string): '#000000' | '#ffffff' {
  const clean = hex.trim().replace(/^#/, '');
  let normalized = clean;
  if (clean.length === 3) {
    normalized = clean
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return '#ffffff';
  }

  const r8 = Number.parseInt(normalized.slice(0, 2), 16) / 255;
  const g8 = Number.parseInt(normalized.slice(2, 4), 16) / 255;
  const b8 = Number.parseInt(normalized.slice(4, 6), 16) / 255;

  const toLinear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

  const luminance =
    0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);

  return luminance > 0.179 ? '#000000' : '#ffffff';
}
