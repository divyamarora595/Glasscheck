// WCAG 2.x contrast math. Colours are [r, g, b] with 0 to 255 per channel.

const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Paint colour fg with opacity a over an opaque colour bg.
export const over = (fg, a, bg) => fg.map((c, i) => c * a + bg[i] * (1 - a));

// Large text is 24px or more, or 18.66px or more when bold.
export function required({ px, weight }, level = 'AA') {
  const large = px >= 24 || (px >= 18.66 && weight >= 700);
  if (level === 'AAA') return large ? 4.5 : 7;
  return large ? 3 : 4.5;
}

// Lowest contrast of text colour fg (rgb plus opacity a) over every pixel in a rectangle
// of an RGBA image. Returns the ratio and the background colour that caused it.
export function worstOver(img, rect, fg, a) {
  const x0 = Math.max(0, Math.floor(rect.x)), x1 = Math.min(img.width, Math.ceil(rect.x + rect.w));
  const y0 = Math.max(0, Math.floor(rect.y)), y1 = Math.min(img.height, Math.ceil(rect.y + rect.h));
  let worst = Infinity, bad = null;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4;
      const bg = [img.data[i], img.data[i + 1], img.data[i + 2]];
      const r = ratio(a < 1 ? over(fg, a, bg) : fg, bg);
      if (r < worst) { worst = r; bad = bg; }
    }
  }
  return bad ? { ratio: worst, bg: bad } : null;
}

export const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
