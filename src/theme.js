// Theme engine: neutral base for light/dark, a palette on top, and automatic contrast.

const BASE = {
  dark: { bg: '#111112', chrome: '#0A0A0B', panel: '#161617', card: '#1C1C1E', rule: '#2C2C2F', text: '#EDEAE3', muted: '#8F8D88', soft: '#BEBBB4', line: '#4A4946', hover: '#29292C', off: '#2E2E32' },
  light: { bg: '#F5F3EE', chrome: '#ECE9E2', panel: '#FAF9F6', card: '#FFFFFF', rule: '#DDD9D0', text: '#141415', muted: '#625F59', soft: '#47453F', line: '#B5B0A4', hover: '#E3DFD6', off: '#DDD9D0' }
};

export const PALETTES = {
  greenbound: { name: 'Greenbound', best: 'The signature theme: green leather cover, cream pages, green-pen ink.', sw: ['#2E4A3C', '#1F7A4D', '#2E6FA8', '#D0833A', '#E6DFCC'], acc: '#2E4A3C', B: '#2E6FA8', O: '#D0833A', G: '#3E9A5C', acc2: '#E6DFCC', tint: '#2E4A3C', ink: '#1F7A4D', leather: true, paper: { bg: '#F3EFE4', chrome: '#EAE4D5', panel: '#F8F5EC', card: '#FCFAF4', hover: '#E4DDCC', rule: '#DDD5C3' } },
  redshift: { name: 'Redshift', best: 'Closest to the colors in printed NGSS.', sw: ['#BC3C29', '#0072B5', '#E18727', '#20854E', '#7876B1'], acc: '#BC3C29', B: '#0072B5', O: '#E18727', G: '#20854E', acc2: '#7876B1' },
  daylight: { name: 'Daylight', best: 'Easiest to tell apart with red-green color blindness.', sw: ['#0073C2', '#EFC000', '#868686', '#CD534C', '#7AA6DC'], acc: '#CD534C', B: '#0073C2', O: '#EFC000', G: '#7AA6DC', acc2: '#868686' },
  mission: { name: 'Mission Control', best: 'Most vivid. Holds up on washed-out classroom projectors.', sw: ['#631879', '#3B4992', '#EE0000', '#008B45', '#008280'], acc: '#EE0000', B: '#3B4992', O: '#631879', G: '#008B45', acc2: '#008280', tint: '#3B4992' }
};

const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lum = (h) => { const c = hx(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, q) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * q)); };
export const rgba = (h, a) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${a})`; };

export function makeTheme(settings, systemDark) {
  const mode = settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;
  const dark = mode === 'dark';
  const P = PALETTES[settings.palette] || PALETTES.greenbound;
  const fit = (c, bg, min) => { let out = c; for (let i = 1; i <= 20 && contrast(out, bg) < min; i++) out = mix(c, dark ? '#FFFFFF' : '#000000', i * 0.05); return out; };
  const base = { ...BASE[mode] };
  if (P.paper && !dark) Object.assign(base, P.paper);
  else if (P.tint) ['bg', 'chrome', 'panel', 'card', 'hover', 'rule'].forEach((k) => { base[k] = mix(base[k], P.tint, dark ? 0.13 : 0.05); });
  if (settings.hc) { base.muted = base.soft; base.rule = mix(base.rule, base.text, 0.35); base.line = mix(base.line, base.text, 0.45); }
  const t = { ...base, acc: fit(P.acc, base.bg, 3), B: fit(P.B, base.card, 4.5), O: fit(P.O, base.card, 3), G: fit(P.G, base.card, 3), acc2: fit(P.acc2, base.bg, 3) };
  t.onAcc = contrast('#FFFFFF', t.acc) >= contrast('#111112', t.acc) ? '#FFFFFF' : '#111112';
  t.onAcc2 = contrast('#FFFFFF', t.acc2) >= contrast('#111112', t.acc2) ? '#FFFFFF' : '#111112';
  t.ink = P.ink ? fit(P.ink, base.bg, 4.5) : t.text;
  let cover = P.sw[0];
  for (let k = 1; k <= 20 && contrast('#F4F1EA', cover) < 7; k++) cover = mix(P.sw[0], '#000000', k * 0.04);
  t.cover = cover;
  // One tint for everything you can tap: the palette's first color, the same as the sidebar.
  t.tint = fit(P.sw[0], base.bg, 4.5);
  t.tintFill = dark ? fit(P.sw[0], base.bg, 3) : cover;
  t.onTint = contrast('#FFFFFF', t.tintFill) >= contrast('#111112', t.tintFill) ? '#FFFFFF' : '#111112';
  t.tintSoft = rgba(t.tint, dark ? 0.2 : 0.12);
  t.band = P.leather ? '#1B2D24' : 'transparent';
  t.glass = rgba(base.card, 0.78);
  t.glassPanel = rgba(base.panel, 0.88);
  t.hl = dark ? 'rgba(239,192,0,0.32)' : 'rgba(239,192,0,0.4)';
  return { mode, dark, t, P };
}

export function themeVars(t) {
  const v = {};
  for (const [k, val] of Object.entries(t)) v['--' + k] = val;
  return v;
}
