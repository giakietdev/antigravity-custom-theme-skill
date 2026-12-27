(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const PREVIEW_STYLE_ID = 'agy-native-preview-vars';
  const CALLOUT_STORAGE_KEY = 'agy_native_callout_dismissed_v3';
  const MAX_THEMES = 32;
  const MAX_SVG_BYTES = 512 * 1024;
  const MAX_RASTER_BYTES = 4 * 1024 * 1024;

  const HEX_STRICT_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const THEME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
  const WIN_RESERVED_DEVICE_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const SAFE_ASSET_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
  const ALLOWED_WP_EXTS = new Set(['.svg', '.webp', '.png', '.jpg', '.jpeg']);

  const RESERVED_LABELS = [
    'Default', 'Catppuccin', 'Everforest', 'Gruvbox Material',
    'Default Light', 'Legacy Light', 'One Light', 'Solarized Light',
    'Default Dark', 'Legacy Dark', 'Dracula', 'Monokai', 'Nord',
    'One Dark Pro', 'Solarized Dark', 'Tokyo Night', 'Vesper'
  ];
  const RESERVED_LABELS_LOWER = new Set(RESERVED_LABELS.map((l) => l.toLowerCase()));

  const CORE_SEEDS = [
    { key: 'background', cssVar: '--background', minContrast: 0 },
    { key: 'foreground', cssVar: '--foreground', minContrast: 4.5 },
    { key: 'primary', cssVar: '--primary', minContrast: 3.0 },
    { key: 'primaryForeground', cssVar: '--primary-foreground', minContrast: 4.5 },
    { key: 'codeForeground', cssVar: '--code-foreground', minContrast: 4.5 }
  ];

  const EXTRA_SEEDS_BASE = [
    { key: 'sidebar', cssVar: '--sidebar' },
    { key: 'card', cssVar: '--card' },
    { key: 'homeGlow', cssVar: '--home-glow' },
    { key: 'border', cssVar: '--border' },
    { key: 'cardBorder', cssVar: '--card-border' },
    { key: 'link', cssVar: '--link' },
    { key: 'success', cssVar: '--success' },
    { key: 'warning', cssVar: '--warning' },
    { key: 'error', cssVar: '--error' }
  ];

  const EXTRA_SEEDS_STRONG = [
    { key: 'sidebarStrong', cssVar: '--sidebar-strong' },
    { key: 'cardStrong', cssVar: '--card-strong' },
    { key: 'borderStrong', cssVar: '--border-strong' },
    { key: 'cardBorderStrong', cssVar: '--card-border-strong' }
  ];

  const ALL_EXTRA_SEEDS = EXTRA_SEEDS_BASE.concat(EXTRA_SEEDS_STRONG);

  const SYNTAX_GROUPS = [
    {
      id: 'comments',
      tokens: [
        { key: 'comment', cssVar: '--syntax-comment' },
        { key: 'punctuation', cssVar: '--syntax-punctuation' }
      ]
    },
    {
      id: 'keywords',
      tokens: [
        { key: 'keyword', cssVar: '--syntax-keyword' },
        { key: 'operator', cssVar: '--syntax-operator' },
        { key: 'builtin', cssVar: '--syntax-builtin' },
        { key: 'tag', cssVar: '--syntax-tag' }
      ]
    },
    {
      id: 'literals',
      tokens: [
        { key: 'string', cssVar: '--syntax-string' },
        { key: 'number', cssVar: '--syntax-number' },
        { key: 'constant', cssVar: '--syntax-constant' },
        { key: 'regex', cssVar: '--syntax-regex' },
        { key: 'attrName', cssVar: '--syntax-attr-name' },
        { key: 'attrValue', cssVar: '--syntax-attr-value' }
      ]
    },
    {
      id: 'symbols',
      tokens: [
        { key: 'function', cssVar: '--syntax-function' },
        { key: 'className', cssVar: '--syntax-class-name' },
        { key: 'variable', cssVar: '--syntax-variable' },
        { key: 'property', cssVar: '--syntax-property' },
        { key: 'inserted', cssVar: '--syntax-inserted' },
        { key: 'deleted', cssVar: '--syntax-deleted' }
      ]
    }
  ];

  const ALL_SYNTAX_TOKENS = SYNTAX_GROUPS.reduce((acc, g) => acc.concat(g.tokens), []);
  const WALLPAPER_SURFACES = ['home', 'chat', 'chatColumn'];

  // Module state (reset cleanly when destroyed or reloaded)
  let draft = null;
  let idTouched = false;
  let livePreviewEnabled = false;
  let previewRafId = 0;
  let proExpanded = false;
  let strongExpanded = false;
  let installedThemes = [];
  let selectedThemeId = '';
  let pluginDirName = 'antigravity-custom-theme-studio';
  let listLoaded = false;
  let listLoading = false;
  let listError = '';
  let localBlobPreviews = Object.create(null);

  function hasOwn(obj, k) {
    return Boolean(obj && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k));
  }

  function esc(str) {
    return typeof AGY.escapeHtml === 'function'
      ? AGY.escapeHtml(str)
      : String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
  }

  function t(key, params) {
    return typeof AGY.t === 'function' ? AGY.t(key, params) : key;
  }

  function pal() {
    return AGY.mod.palette || {};
  }

  function clamp(v, min, max) {
    return !Number.isFinite(v) ? min : v < min ? min : v > max ? max : v;
  }

  function toRgba(c) {
    const p = pal();
    if (typeof p.toRgbaTuple === 'function') return p.toRgbaTuple(c);
    if (typeof c === 'string') {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(c.trim());
      if (m) {
        return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16), m[4] ? parseInt(m[4], 16) / 255 : 1];
      }
    }
    return null;
  }

  function rgbToHex(rgb) {
    const r = clamp(Math.round(rgb[0]), 0, 255);
    const g = clamp(Math.round(rgb[1]), 0, 255);
    const b = clamp(Math.round(rgb[2]), 0, 255);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function rgbaToHex(rgb, alpha) {
    const base = rgbToHex(rgb);
    const a = clamp(alpha, 0, 1);
    if (a >= 0.998) return base;
    return base + clamp(Math.round(a * 255), 0, 255).toString(16).padStart(2, '0');
  }

  function mixRgb(a, b, k) {
    const t0 = clamp(k, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * t0),
      Math.round(a[1] + (b[1] - a[1]) * t0),
      Math.round(a[2] + (b[2] - a[2]) * t0)
    ];
  }

  function rgbToHsl(rgb) {
    const r = clamp(rgb[0], 0, 255) / 255;
    const g = clamp(rgb[1], 0, 255) / 255;
    const b = clamp(rgb[2], 0, 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    const hh = ((h % 360) + 360) % 360;
    const ss = clamp(s, 0, 1);
    const ll = clamp(l, 0, 1);
    const c = (1 - Math.abs(2 * ll - 1)) * ss;
    const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    const m = ll - c / 2;
    let r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; }
    else if (hh < 120) { r = x; g = c; }
    else if (hh < 180) { g = c; b = x; }
    else if (hh < 240) { g = x; b = c; }
    else if (hh < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function relLum(rgb) {
    const p = pal();
    if (typeof p.relLuminance === 'function') return p.relLuminance(rgb);
    const lin = (c) => {
      const s = clamp(c, 0, 255) / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  }

  function contrastRatio(c1, c2) {
    const l1 = relLum(c1);
    const l2 = relLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function worstContrast(cand, bgs) {
    let w = Infinity;
    for (let i = 0; i < bgs.length; i++) {
      const cr = contrastRatio(cand, bgs[i]);
      if (cr < w) w = cr;
    }
    return w;
  }

  function ensureContrast(rgb, backgrounds, minRatio, preferDark) {
    const bgs = Array.isArray(backgrounds[0]) ? backgrounds : [backgrounds];
    if (worstContrast(rgb, bgs) >= minRatio) return rgb;
    const [h, s, l0] = rgbToHsl(rgb);
    const dir = preferDark ? -1 : 1;
    let best = rgb;
    let bestMin = worstContrast(rgb, bgs);
    for (let pass = 0; pass < 2; pass++) {
      const d = pass === 0 ? dir : -dir;
      for (let step = 1; step <= 28; step++) {
        const l = clamp(l0 + d * (step / 28), 0.02, 0.98);
        const sat = step > 18 ? s * (1 - (step - 18) / 14) : s;
        const cand = hslToRgb(h, sat, l);
        const w = worstContrast(cand, bgs);
        if (w >= minRatio) return cand;
        if (w > bestMin) { bestMin = w; best = cand; }
      }
    }
    const darkFb = [11, 16, 28];
    const lightFb = [248, 250, 252];
    const wDark = worstContrast(darkFb, bgs);
    const wLight = worstContrast(lightFb, bgs);
    const fb = wDark >= wLight ? darkFb : lightFb;
    return Math.max(wDark, wLight) > bestMin ? fb : best;
  }

  // Strict hex validator for CSS injection protection (P0-01)
  function sanitizeHexStrict(val, fallback) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (HEX_STRICT_RE.test(trimmed)) return trimmed.toLowerCase();
    }
    return fallback !== undefined ? fallback : '';
  }

  function coerceOpaqueHex(val, backdropRgb, fallback) {
    const parsed = toRgba(val);
    if (!parsed) return sanitizeHexStrict(fallback, '#0b1020');
    const rgb = [parsed[0], parsed[1], parsed[2]];
    if (parsed[3] < 0.998 && Array.isArray(backdropRgb)) {
      return rgbToHex(mixRgb(backdropRgb, rgb, parsed[3]));
    }
    return rgbToHex(rgb);
  }

  function coerceExtraHex(val, fallback) {
    const direct = sanitizeHexStrict(val, '');
    if (direct) return direct;
    const parsed = toRgba(val);
    if (!parsed) return sanitizeHexStrict(fallback, '#1e293b');
    return rgbaToHex([parsed[0], parsed[1], parsed[2]], parsed[3]);
  }

  function resolveOverBg(hex, bgRgb) {
    const parsed = toRgba(hex);
    if (!parsed) return bgRgb;
    if (parsed[3] < 0.998) return mixRgb(bgRgb, [parsed[0], parsed[1], parsed[2]], parsed[3]);
    return [parsed[0], parsed[1], parsed[2]];
  }

  function splitHexAlpha(hex, fallbackHex) {
    const parsed = toRgba(hex) || toRgba(fallbackHex) || [30, 41, 59, 1];
    return {
      rgbHex: rgbToHex([parsed[0], parsed[1], parsed[2]]),
      alphaPct: clamp(Math.round(parsed[3] * 100), 0, 100)
    };
  }

  function joinHexAlpha(rgbHex, alphaPct) {
    const parsed = toRgba(rgbHex) || [30, 41, 59, 1];
    return rgbaToHex([parsed[0], parsed[1], parsed[2]], clamp(Number(alphaPct) / 100, 0, 1));
  }

  function isReservedLabel(label) {
    if (typeof label !== 'string') return false;
    return RESERVED_LABELS_LOWER.has(label.trim().toLowerCase());
  }

  function disambiguateLabel(label, suffix) {
    const suf = typeof suffix === 'string' ? suffix : ' (Studio)';
    const clean = String(label || '').replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) {
      return { label: 'Custom Studio Theme', disambiguated: true, original: '' };
    }
    if (isReservedLabel(clean)) {
      return { label: (clean + suf).slice(0, 64), disambiguated: true, original: clean };
    }
    return { label: clean.slice(0, 64), disambiguated: false, original: clean };
  }

  function resolveEffectiveMode(mode, bgHex) {
    const m = String(mode || 'dark').toLowerCase();
    if (m === 'light') return 'light';
    if (m === 'dark') return 'dark';
    const bgTuple = toRgba(bgHex);
    if (bgTuple) {
      return relLum([bgTuple[0], bgTuple[1], bgTuple[2]]) > 0.45 ? 'light' : 'dark';
    }
    return 'dark';
  }

  function slugifyThemeId(input, fallback) {
    let slug = String(input || '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 48);
    if (!slug || !/^[a-z0-9]/.test(slug)) slug = fallback || 'custom-studio';
    if (WIN_RESERVED_DEVICE_RE.test(slug)) slug = slug + '-theme';
    return slug.slice(0, 48);
  }

  function buildPairedThemeIds(baseId) {
    const normalized = slugifyThemeId(baseId, 'studio-pair');
    // Cap stem at 42 chars (48 - '-light'.length) so darkId and lightId never collide or truncate
    let stem = normalized.replace(/-(?:dark|light)$/, '').slice(0, 42).replace(/[-_]+$/g, '');
    if (!stem || !/^[a-z0-9]/.test(stem)) stem = 'studio-pair';
    return {
      darkId: stem + '-dark',
      lightId: stem + '-light'
    };
  }

  function revokeAllLocalBlobPreviews() {
    Object.keys(localBlobPreviews).forEach((k) => {
      try { URL.revokeObjectURL(localBlobPreviews[k]); } catch (e) {}
      delete localBlobPreviews[k];
    });
  }

  function isValidThemeId(id) {
    return typeof id === 'string' && THEME_ID_RE.test(id) && !WIN_RESERVED_DEVICE_RE.test(id);
  }

  function getApi() {
    const api = window.__AGY_MEDIA_API__;
    if (api && api.baseUrl && api.token && api.nativePluginApi) {
      return api;
    }
    return null;
  }

  function isCalloutDismissed() {
    try { return localStorage.getItem(CALLOUT_STORAGE_KEY) === '1'; } catch (e) { return false; }
  }

  function dismissCallout() {
    try { localStorage.setItem(CALLOUT_STORAGE_KEY, '1'); } catch (e) {}
  }

  // Synthesize all 18 Prism syntax tokens meeting WCAG AA over both background and card
  function synthesizeSyntax(seeds, mode, secondaryHint) {
    const isLight = mode === 'light';
    const bgRgb = (toRgba(seeds.background) || (isLight ? [248, 250, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const cardRgb = seeds.card ? resolveOverBg(seeds.card, bgRgb) : (isLight ? mixRgb(bgRgb, [255, 255, 255], 0.5) : mixRgb(bgRgb, [30, 41, 59], 0.3));
    const fgRgb = (toRgba(seeds.foreground) || (isLight ? [15, 23, 42, 1] : [241, 245, 249, 1])).slice(0, 3);
    const priRgb = (toRgba(seeds.primary) || (isLight ? [37, 99, 235, 1] : [56, 189, 248, 1])).slice(0, 3);
    const [pH, pS] = rgbToHsl(priRgb);
    const secParsed = secondaryHint ? toRgba(secondaryHint) : (seeds.link ? toRgba(seeds.link) : null);
    const secRgb = secParsed
      ? secParsed.slice(0, 3)
      : hslToRgb((pH + 140) % 360, clamp(Math.max(pS, 0.58), 0.45, 0.85), isLight ? 0.38 : 0.68);
    const [sH] = rgbToHsl(secRgb);

    const targets = [bgRgb, cardRgb];
    const baseL = isLight ? 0.37 : 0.72;
    const altL = isLight ? 0.34 : 0.76;

    const raw = {
      comment: mixRgb(fgRgb, bgRgb, isLight ? 0.44 : 0.46),
      punctuation: mixRgb(fgRgb, priRgb, 0.24),
      property: hslToRgb((pH + 15) % 360, isLight ? 0.68 : 0.74, baseL),
      deleted: hslToRgb(354, isLight ? 0.74 : 0.80, baseL),
      inserted: hslToRgb(148, isLight ? 0.68 : 0.66, baseL),
      tag: hslToRgb(346, isLight ? 0.70 : 0.78, baseL),
      constant: hslToRgb(26, isLight ? 0.78 : 0.84, baseL),
      number: hslToRgb(36, isLight ? 0.80 : 0.86, baseL),
      string: hslToRgb(152, isLight ? 0.66 : 0.64, baseL),
      attrName: hslToRgb((sH + 28) % 360, isLight ? 0.64 : 0.72, baseL),
      builtin: hslToRgb(306, isLight ? 0.64 : 0.74, baseL),
      operator: hslToRgb(192, isLight ? 0.74 : 0.78, baseL),
      variable: mixRgb(fgRgb, secRgb, 0.26),
      attrValue: hslToRgb(172, isLight ? 0.68 : 0.68, baseL),
      keyword: hslToRgb((pH + 265) % 360, isLight ? 0.70 : 0.78, altL),
      function: priRgb,
      className: hslToRgb((pH + 45) % 360, isLight ? 0.72 : 0.80, altL),
      regex: hslToRgb(14, isLight ? 0.76 : 0.82, baseL)
    };

    const out = {};
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const key = ALL_SYNTAX_TOKENS[i].key;
      const minR = (key === 'comment' || key === 'punctuation') ? 3.2 : 3.8;
      out[key] = rgbToHex(ensureContrast(raw[key], targets, minR, isLight));
    }
    return out;
  }

  function buildExtraSeedsFromCore(coreSeeds, mode, secondaryHint) {
    const isLight = mode === 'light';
    const bgRgb = (toRgba(coreSeeds.background) || (isLight ? [248, 250, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const fgRgb = (toRgba(coreSeeds.foreground) || (isLight ? [15, 23, 42, 1] : [241, 245, 249, 1])).slice(0, 3);
    const priRgb = (toRgba(coreSeeds.primary) || (isLight ? [37, 99, 235, 1] : [56, 189, 248, 1])).slice(0, 3);
    const [pH] = rgbToHsl(priRgb);
    const secParsed = secondaryHint ? toRgba(secondaryHint) : null;
    const secRgb = secParsed ? secParsed.slice(0, 3) : hslToRgb((pH + 140) % 360, 0.68, isLight ? 0.38 : 0.68);

    const cardRgb = isLight ? mixRgb(bgRgb, [255, 255, 255], 0.52) : mixRgb(bgRgb, [30, 41, 59], 0.34);
    const sidebarRgb = isLight ? mixRgb(bgRgb, [226, 232, 240], 0.35) : mixRgb(bgRgb, [4, 7, 15], 0.32);

    return {
      sidebar: rgbToHex(sidebarRgb),
      card: rgbToHex(cardRgb),
      homeGlow: rgbaToHex(priRgb, isLight ? 0.16 : 0.24),
      border: rgbaToHex(mixRgb(fgRgb, priRgb, 0.28), isLight ? 0.16 : 0.18),
      cardBorder: rgbaToHex(mixRgb(fgRgb, priRgb, 0.32), isLight ? 0.18 : 0.22),
      link: rgbToHex(ensureContrast(secRgb, [bgRgb, cardRgb], 4.5, isLight)),
      success: rgbToHex(ensureContrast(hslToRgb(148, 0.68, isLight ? 0.34 : 0.64), [bgRgb, cardRgb], 3.5, isLight)),
      warning: rgbToHex(ensureContrast(hslToRgb(38, 0.84, isLight ? 0.38 : 0.66), [bgRgb, cardRgb], 3.5, isLight)),
      error: rgbToHex(ensureContrast(hslToRgb(354, 0.78, isLight ? 0.42 : 0.68), [bgRgb, cardRgb], 3.5, isLight)),
      sidebarStrong: rgbToHex(isLight ? mixRgb(sidebarRgb, [203, 213, 225], 0.35) : mixRgb(sidebarRgb, [0, 0, 0], 0.25)),
      cardStrong: rgbToHex(isLight ? mixRgb(cardRgb, [255, 255, 255], 0.35) : mixRgb(cardRgb, [45, 58, 84], 0.25)),
      borderStrong: rgbaToHex(mixRgb(fgRgb, priRgb, 0.35), isLight ? 0.34 : 0.38),
      cardBorderStrong: rgbaToHex(mixRgb(fgRgb, priRgb, 0.38), isLight ? 0.36 : 0.42)
    };
  }

  function createDefaultDraft(mode) {
    const m = mode === 'light' ? 'light' : (mode === 'pair' ? 'pair' : 'dark');
    const effMode = m === 'light' ? 'light' : 'dark';
    const isLight = effMode === 'light';
    const core = isLight
      ? {
          background: '#f8fafc',
          foreground: '#0f172a',
          primary: '#2563eb',
          primaryForeground: '#ffffff',
          codeForeground: '#1e293b'
        }
      : {
          background: '#0b1020',
          foreground: '#f1f5f9',
          primary: '#38bdf8',
          primaryForeground: '#090d16',
          codeForeground: '#e2e8f0'
        };
    const extras = buildExtraSeedsFromCore(core, effMode);
    const seeds = { ...core, ...extras };
    const syntax = synthesizeSyntax(seeds, effMode);
    return {
      id: 'studio-custom',
      label: 'Studio Custom',
      mode: m,
      seeds,
      syntax,
      wallpapers: {}
    };
  }

  function sanitizeWallpaperEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const rawSrc = typeof entry.src === 'string' ? entry.src.trim() : '';
    if (!rawSrc || !rawSrc.startsWith('assets/') || rawSrc.includes('..') || rawSrc.includes('\\')) return null;
    const name = rawSrc.slice('assets/'.length);
    if (!SAFE_ASSET_NAME_RE.test(name) || name.includes('/')) return null;
    const dot = name.lastIndexOf('.');
    const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
    if (!ALLOWED_WP_EXTS.has(ext)) return null;
    const op = Number(entry.opacity);
    return {
      src: 'assets/' + name,
      opacity: Number.isFinite(op) && op > 0 && op <= 1 ? Number(op.toFixed(3)) : 1,
      rendering: entry.rendering === 'pixelated' ? 'pixelated' : 'auto'
    };
  }

  function normalizeDraft(raw) {
    const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const rawMode = String(r.mode || 'dark').toLowerCase();
    const mode = rawMode === 'light' ? 'light' : (rawMode === 'pair' ? 'pair' : 'dark');
    const inSeeds = (r.seeds && typeof r.seeds === 'object') ? r.seeds : {};
    const effMode = resolveEffectiveMode(mode, inSeeds.background);
    const base = createDefaultDraft(effMode);
    const label = typeof r.label === 'string' && r.label.trim() ? r.label.replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').trim().slice(0, 64) : base.label;
    const id = typeof r.id === 'string' && r.id.trim() ? slugifyThemeId(r.id, base.id) : slugifyThemeId(label, base.id);
    const bgHex = coerceOpaqueHex(inSeeds.background, null, base.seeds.background);
    const bgRgb = (toRgba(bgHex) || [11, 16, 30, 1]).slice(0, 3);
    const core = {
      background: bgHex,
      foreground: coerceOpaqueHex(inSeeds.foreground, bgRgb, base.seeds.foreground),
      primary: coerceOpaqueHex(inSeeds.primary, bgRgb, base.seeds.primary),
      primaryForeground: coerceOpaqueHex(inSeeds.primaryForeground, bgRgb, base.seeds.primaryForeground),
      codeForeground: coerceOpaqueHex(inSeeds.codeForeground, bgRgb, base.seeds.codeForeground)
    };
    const fallbackExtras = buildExtraSeedsFromCore(core, effMode, inSeeds.link);
    const seeds = { ...core };
    for (let i = 0; i < ALL_EXTRA_SEEDS.length; i++) {
      const k = ALL_EXTRA_SEEDS[i].key;
      seeds[k] = hasOwn(inSeeds, k) && inSeeds[k] ? coerceExtraHex(inSeeds[k], fallbackExtras[k]) : fallbackExtras[k];
    }
    const baseSyntax = synthesizeSyntax(seeds, effMode, seeds.link);
    const inSyntax = (r.syntax && typeof r.syntax === 'object') ? r.syntax : {};
    const syntax = {};
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const k = ALL_SYNTAX_TOKENS[i].key;
      syntax[k] = hasOwn(inSyntax, k) && inSyntax[k] ? coerceOpaqueHex(inSyntax[k], bgRgb, baseSyntax[k]) : baseSyntax[k];
    }
    const wallpapers = {};
    if (r.wallpapers && typeof r.wallpapers === 'object') {
      for (let i = 0; i < WALLPAPER_SURFACES.length; i++) {
        const s = WALLPAPER_SURFACES[i];
        const cleanWp = sanitizeWallpaperEntry(r.wallpapers[s]);
        if (cleanWp) wallpapers[s] = cleanWp;
      }
    }
    return { id, label, mode, seeds, syntax, wallpapers };
  }

  function ensureDraft() {
    if (!draft) {
      draft = cloneFromHost(true);
    }
    return draft;
  }

  function getDraft() {
    return ensureDraft();
  }

  function setDraft(nextDraft) {
    revokeAllLocalBlobPreviews();
    draft = normalizeDraft(nextDraft);
    if (livePreviewEnabled) applyLivePreview(draft);
    return draft;
  }

  function cloneFromHost(silent) {
    const hb = AGY.mod.hostBridge || null;
    const wasPreview = livePreviewEnabled;
    let prevStyleHadContent = false;
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      const existingPreview = document.getElementById(PREVIEW_STYLE_ID);
      if (existingPreview) {
        prevStyleHadContent = Boolean(existingPreview.textContent);
        try { existingPreview.disabled = true; } catch (e) {}
        try { existingPreview.remove(); } catch (e) {}
      }
    }
    let rawHost = null;
    let hostTheme = null;
    let hostSyntax = {};
    try {
      rawHost = hb && typeof hb.readRawHostTokens === 'function' ? hb.readRawHostTokens() : null;
      hostTheme = hb && typeof hb.readHostTheme === 'function' ? hb.readHostTheme() : null;
      hostSyntax = hb && typeof hb.readHostSyntaxTokens === 'function' ? hb.readHostSyntaxTokens() : {};
    } finally {
      if (wasPreview && (silent || prevStyleHadContent) && draft) {
        writePreviewStyleNow(draft);
      }
    }
    const isLight = Boolean((rawHost && rawHost.isLight) || (hostTheme && hostTheme.isLight));
    const mode = isLight ? 'light' : 'dark';
    const base = createDefaultDraft(mode);
    const bgHex = coerceOpaqueHex(rawHost && rawHost.background, null, base.seeds.background);
    const bgRgb = (toRgba(bgHex) || (isLight ? [248, 250, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const fgHex = coerceOpaqueHex((rawHost && rawHost.foreground) || (hostTheme && hostTheme.textColor), bgRgb, base.seeds.foreground);
    const priHex = coerceOpaqueHex((rawHost && rawHost.primary) || (hostTheme && hostTheme.primary), bgRgb, base.seeds.primary);
    const priRgb = (toRgba(priHex) || [56, 189, 248, 1]).slice(0, 3);
    const autoPriFg = contrastRatio([11, 16, 28], priRgb) >= contrastRatio([248, 250, 252], priRgb) ? '#0b101c' : '#f8fafc';
    const priFgHex = coerceOpaqueHex(rawHost && rawHost.primaryFg, priRgb, autoPriFg);
    const core = {
      background: bgHex,
      foreground: fgHex,
      primary: priHex,
      primaryForeground: priFgHex,
      codeForeground: fgHex
    };
    const extras = buildExtraSeedsFromCore(core, mode, (rawHost && rawHost.link) || (hostTheme && hostTheme.secondary));
    const seeds = { ...core, ...extras };
    if (rawHost) {
      if (rawHost.sidebar) seeds.sidebar = coerceExtraHex(rawHost.sidebar, extras.sidebar);
      if (rawHost.card) seeds.card = coerceExtraHex(rawHost.card, extras.card);
      if (rawHost.cardBorder) seeds.cardBorder = coerceExtraHex(rawHost.cardBorder, extras.cardBorder);
      if (rawHost.border) seeds.border = coerceExtraHex(rawHost.border, extras.border);
      if (rawHost.link) seeds.link = coerceExtraHex(rawHost.link, extras.link);
      if (rawHost.homeGlow) seeds.homeGlow = coerceExtraHex(rawHost.homeGlow, extras.homeGlow);
    }
    const mergedSyntax = { ...synthesizeSyntax(seeds, mode, seeds.link), ...(hostSyntax || {}) };
    const next = normalizeDraft({
      id: isLight ? 'host-clone-light' : 'host-clone-dark',
      label: isLight ? 'Host Clone Light' : 'Host Clone Dark',
      mode,
      seeds,
      syntax: mergedSyntax,
      wallpapers: {}
    });
    if (!silent) {
      revokeAllLocalBlobPreviews();
      draft = next;
      idTouched = false;
      selectedThemeId = '';
      if (livePreviewEnabled) applyLivePreview(draft, true);
    }
    return next;
  }

  function importBuiltInPreset(presetName) {
    const THEMES = AGY.THEMES || {};
    if (!hasOwn(THEMES, presetName)) return null;
    const p = THEMES[presetName];
    const isLight = Boolean(p.isLight);
    const mode = isLight ? 'light' : 'dark';
    const bgTuple = toRgba(p.overlayRgb ? `rgb(${p.overlayRgb})` : '') || (isLight ? [246, 248, 252, 1] : [9, 13, 24, 1]);
    const bgRgb = bgTuple.slice(0, 3);
    const bgHex = rgbToHex(bgRgb);
    const fgHex = coerceOpaqueHex(p.uiTextColor || p.textColor, bgRgb, isLight ? '#0f172a' : '#f8fafc');
    const priHex = coerceOpaqueHex(p.primary, bgRgb, isLight ? '#2563eb' : '#38bdf8');
    const priRgb = (toRgba(priHex) || [56, 189, 248, 1]).slice(0, 3);
    const priFgHex = contrastRatio([11, 16, 28], priRgb) >= contrastRatio([248, 250, 252], priRgb) ? '#0b101c' : '#f8fafc';
    const core = {
      background: bgHex,
      foreground: fgHex,
      primary: priHex,
      primaryForeground: priFgHex,
      codeForeground: fgHex
    };
    const extras = buildExtraSeedsFromCore(core, mode, p.secondary);
    if (p.aiCardBg || p.cardBg) extras.card = rgbToHex(resolveOverBg(coerceExtraHex(p.aiCardBg || p.cardBg, extras.card), bgRgb));
    if (p.sidebarBg) extras.sidebar = rgbToHex(resolveOverBg(coerceExtraHex(p.sidebarBg, extras.sidebar), bgRgb));
    if (p.borderColor) extras.border = coerceExtraHex(p.borderColor, extras.border);
    if (p.aiCardBorder) extras.cardBorder = coerceExtraHex(p.aiCardBorder, extras.cardBorder);
    if (p.glow) extras.homeGlow = coerceExtraHex(p.glow, extras.homeGlow);
    const seeds = { ...core, ...extras };
    const syntax = synthesizeSyntax(seeds, mode, p.secondary);
    revokeAllLocalBlobPreviews();
    draft = normalizeDraft({
      id: slugifyThemeId(presetName, 'preset-theme'),
      label: presetName,
      mode,
      seeds,
      syntax,
      wallpapers: {}
    });
    idTouched = false;
    selectedThemeId = '';
    if (livePreviewEnabled) applyLivePreview(draft);
    return draft;
  }

  function auditDraftContrast(target) {
    const d = target || ensureDraft();
    const s = d.seeds || {};
    const bgRgb = (toRgba(s.background) || [11, 16, 30, 1]).slice(0, 3);
    const cardRgb = s.card ? resolveOverBg(s.card, bgRgb) : bgRgb;
    const fgRgb = (toRgba(s.foreground) || [241, 245, 249, 1]).slice(0, 3);
    const priRgb = (toRgba(s.primary) || [56, 189, 248, 1]).slice(0, 3);
    const priFgRgb = (toRgba(s.primaryForeground) || [9, 13, 22, 1]).slice(0, 3);
    const codeFgRgb = (toRgba(s.codeForeground) || fgRgb).slice(0, 3);

    const core = {
      foreground: Number(Math.min(contrastRatio(fgRgb, bgRgb), contrastRatio(fgRgb, cardRgb)).toFixed(2)),
      primary: Number(Math.min(contrastRatio(priRgb, bgRgb), contrastRatio(priRgb, cardRgb)).toFixed(2)),
      primaryForeground: Number(contrastRatio(priFgRgb, priRgb).toFixed(2)),
      codeForeground: Number(Math.min(contrastRatio(codeFgRgb, bgRgb), contrastRatio(codeFgRgb, cardRgb)).toFixed(2))
    };

    const syntax = {};
    let syntaxPassCount = 0;
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const k = ALL_SYNTAX_TOKENS[i].key;
      const rgb = resolveOverBg((d.syntax && d.syntax[k]) || s.foreground, bgRgb);
      const r = Number(Math.min(contrastRatio(rgb, bgRgb), contrastRatio(rgb, cardRgb)).toFixed(2));
      syntax[k] = r;
      if (r >= 3.0) syntaxPassCount++;
    }
    const corePass = core.foreground >= 4.5 && core.primary >= 3.0 && core.primaryForeground >= 4.5 && core.codeForeground >= 4.5;
    return { core, syntax, corePass, syntaxPassCount, totalSyntax: ALL_SYNTAX_TOKENS.length };
  }

  function autoFixDraftContrast(target) {
    const d = target || ensureDraft();
    const isLight = resolveEffectiveMode(d.mode, d.seeds && d.seeds.background) === 'light';
    const bgRgb = (toRgba(d.seeds.background) || (isLight ? [248, 250, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const cardRgb = d.seeds.card ? resolveOverBg(d.seeds.card, bgRgb) : bgRgb;
    const targets = [bgRgb, cardRgb];

    d.seeds.background = rgbToHex(bgRgb);
    d.seeds.foreground = rgbToHex(ensureContrast((toRgba(d.seeds.foreground) || [241, 245, 249, 1]).slice(0, 3), targets, 4.5, isLight));
    d.seeds.primary = rgbToHex(ensureContrast((toRgba(d.seeds.primary) || [56, 189, 248, 1]).slice(0, 3), targets, 3.2, isLight));
    const priRgb = (toRgba(d.seeds.primary) || [56, 189, 248, 1]).slice(0, 3);
    const autoPriFg = contrastRatio([11, 16, 28], priRgb) >= contrastRatio([248, 250, 252], priRgb) ? [11, 16, 28] : [248, 250, 252];
    const curPriFg = (toRgba(d.seeds.primaryForeground) || autoPriFg).slice(0, 3);
    d.seeds.primaryForeground = rgbToHex(ensureContrast(curPriFg, [priRgb], 4.5, relLum(priRgb) > 0.38));
    d.seeds.codeForeground = rgbToHex(ensureContrast((toRgba(d.seeds.codeForeground) || (toRgba(d.seeds.foreground) || [241, 245, 249, 1])).slice(0, 3), targets, 4.5, isLight));

    ['link', 'success', 'warning', 'error'].forEach((k) => {
      if (d.seeds[k]) {
        const eff = resolveOverBg(d.seeds[k], bgRgb);
        d.seeds[k] = rgbToHex(ensureContrast(eff, targets, k === 'link' ? 4.5 : 3.5, isLight));
      }
    });

    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const k = ALL_SYNTAX_TOKENS[i].key;
      const curRgb = resolveOverBg((d.syntax && d.syntax[k]) || d.seeds.foreground, bgRgb);
      d.syntax[k] = rgbToHex(ensureContrast(curRgb, targets, (k === 'comment' || k === 'punctuation') ? 3.2 : 3.8, isLight));
    }
    if (livePreviewEnabled && d === draft) applyLivePreview(d);
    return d;
  }

  function harmonizeDraftSyntax(target) {
    const d = target || ensureDraft();
    const effMode = resolveEffectiveMode(d.mode, d.seeds && d.seeds.background);
    d.syntax = synthesizeSyntax(d.seeds, effMode, d.seeds.link);
    if (livePreviewEnabled && d === draft) applyLivePreview(d);
    return d;
  }

  function synthesizeOppositeMode(baseDraft, targetMode) {
    const isLight = targetMode === 'light';
    const priRgb = (toRgba(baseDraft.seeds.primary) || (isLight ? [37, 99, 235, 1] : [56, 189, 248, 1])).slice(0, 3);
    const [pH, pS] = rgbToHsl(priRgb);
    const bgRgb = isLight
      ? mixRgb([248, 250, 252], hslToRgb(pH, 0.35, 0.94), 0.35)
      : mixRgb([9, 13, 24], hslToRgb(pH, 0.40, 0.10), 0.35);
    const priOpp = hslToRgb(pH, clamp(Math.max(pS, 0.55), 0.45, 0.88), isLight ? 0.38 : 0.66);
    const core = {
      background: rgbToHex(bgRgb),
      foreground: isLight ? '#0f172a' : '#f1f5f9',
      primary: rgbToHex(priOpp),
      primaryForeground: isLight ? '#ffffff' : '#090d16',
      codeForeground: isLight ? '#1e293b' : '#e2e8f0'
    };
    const extras = buildExtraSeedsFromCore(core, targetMode, baseDraft.seeds.link);
    const seeds = { ...core, ...extras };
    const syntax = synthesizeSyntax(seeds, targetMode, seeds.link);
    const opp = normalizeDraft({
      id: baseDraft.id,
      label: baseDraft.label,
      mode: targetMode,
      seeds,
      syntax,
      wallpapers: baseDraft.wallpapers
    });
    return autoFixDraftContrast(opp);
  }

  function toCleanNativeThemeObj(d, overrideId, overrideMode) {
    const effMode = overrideMode || resolveEffectiveMode(d.mode, d.seeds && d.seeds.background);
    const clean = normalizeDraft({
      ...d,
      id: overrideId || d.id,
      mode: effMode
    });
    const safeLabel = disambiguateLabel(clean.label).label;
    const out = {
      id: clean.id,
      label: safeLabel,
      mode: clean.mode === 'light' ? 'light' : 'dark',
      seeds: { ...clean.seeds },
      syntax: { ...clean.syntax }
    };
    if (clean.wallpapers && Object.keys(clean.wallpapers).length > 0) {
      out.wallpapers = { ...clean.wallpapers };
    }
    return out;
  }

  function buildPairedThemes(target) {
    const d = target || ensureDraft();
    const { darkId, lightId } = buildPairedThemeIds(d.id);
    const draftIsLight = resolveEffectiveMode('pair', d.seeds && d.seeds.background) === 'light';
    const darkDraft = draftIsLight ? synthesizeOppositeMode(d, 'dark') : d;
    const lightDraft = draftIsLight ? d : synthesizeOppositeMode(d, 'light');
    return [
      toCleanNativeThemeObj(darkDraft, darkId, 'dark'),
      toCleanNativeThemeObj(lightDraft, lightId, 'light')
    ];
  }

  // Bidirectional .agytheme.json conversion
  function draftToAgyThemePack(target) {
    const d = normalizeDraft(target || ensureDraft());
    const effMode = resolveEffectiveMode(d.mode, d.seeds && d.seeds.background);
    const isLight = effMode === 'light';
    const bgRgb = (toRgba(d.seeds.background) || (isLight ? [248, 250, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const cardRgb = resolveOverBg(d.seeds.card, bgRgb);
    const sideRgb = resolveOverBg(d.seeds.sidebar, bgRgb);
    const priRgb = (toRgba(d.seeds.primary) || [56, 189, 248, 1]).slice(0, 3);
    const secRgb = resolveOverBg(d.seeds.link || d.seeds.primary, bgRgb);
    const fgRgb = (toRgba(d.seeds.foreground) || (isLight ? [15, 23, 42, 1] : [241, 245, 249, 1])).slice(0, 3);
    const mutedRgb = mixRgb(fgRgb, bgRgb, 0.35);
    const rgba = (rgb, a) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
    const basePreset = isLight && hasOwn(AGY.THEMES, 'Porcelain Daylight')
      ? 'Porcelain Daylight'
      : (hasOwn(AGY.THEMES, 'Midnight Obsidian') ? 'Midnight Obsidian' : (AGY.DEFAULT_THEME_KEY || 'Default'));

    return {
      version: 3,
      schema: '3.0',
      exportedAt: new Date().toISOString(),
      name: d.label,
      config: {
        themeName: basePreset,
        bubbleName: basePreset,
        colorMode: 'preset',
        accentMode: 'theme',
        horizonGlow: false,
        customPalette: {
          isLight,
          primary: d.seeds.primary,
          secondary: rgbToHex(secRgb),
          glow: rgba(priRgb, isLight ? 0.2 : 0.28),
          secondaryGlow: rgba(secRgb, isLight ? 0.16 : 0.22),
          overlayRgb: `${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}`,
          textColor: d.seeds.foreground,
          uiTextColor: d.seeds.foreground,
          uiMutedColor: rgbToHex(mutedRgb),
          sidebarBg: rgba(sideRgb, isLight ? 0.88 : 0.76),
          aiCardBg: rgba(cardRgb, isLight ? 0.90 : 0.82),
          cardBg: rgba(cardRgb, isLight ? 0.92 : 0.86),
          modalBg: rgba(bgRgb, 0.97),
          borderColor: rgba(priRgb, 0.34)
        }
      },
      nativeTheme: toCleanNativeThemeObj(d, d.id, effMode)
    };
  }

  function agyThemePackToDraft(rawObj) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      throw new Error(t('status.configMustBeObj'));
    }
    // 1) Native theme embedded in v3 .agytheme.json pack
    if (rawObj.nativeTheme && typeof rawObj.nativeTheme === 'object' && rawObj.nativeTheme.seeds) {
      return normalizeDraft(rawObj.nativeTheme);
    }
    // 2) Direct Antigravity /theme JSON file
    if (rawObj.seeds && typeof rawObj.seeds === 'object') {
      return normalizeDraft(rawObj);
    }
    // 3) Legacy v1/v2 .agytheme.json pack
    const cfg = (rawObj.config && typeof rawObj.config === 'object') ? rawObj.config : rawObj;
    const THEMES = AGY.THEMES || {};
    const themeName = typeof cfg.themeName === 'string' && hasOwn(THEMES, cfg.themeName) ? cfg.themeName : (AGY.DEFAULT_THEME_KEY || 'Default');
    const basePreset = hasOwn(THEMES, themeName) ? THEMES[themeName] : { isLight: false, primary: '#38bdf8', secondary: '#818cf8', overlayRgb: '11, 16, 30', textColor: '#f8fafc' };
    const merged = (cfg.customPalette && typeof cfg.customPalette === 'object') ? { ...basePreset, ...cfg.customPalette } : { ...basePreset };
    const isLight = Boolean(merged.isLight);
    const mode = isLight ? 'light' : 'dark';
    const bgRgb = (toRgba(merged.overlayRgb ? `rgb(${merged.overlayRgb})` : '') || (isLight ? [246, 248, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
    const fgHex = coerceOpaqueHex(merged.uiTextColor || merged.textColor, bgRgb, isLight ? '#0f172a' : '#f8fafc');
    const priHex = coerceOpaqueHex(merged.primary, bgRgb, isLight ? '#2563eb' : '#38bdf8');
    const priRgb = (toRgba(priHex) || [56, 189, 248, 1]).slice(0, 3);
    const priFgHex = contrastRatio([11, 16, 28], priRgb) >= contrastRatio([248, 250, 252], priRgb) ? '#0b101c' : '#f8fafc';
    const core = {
      background: rgbToHex(bgRgb),
      foreground: fgHex,
      primary: priHex,
      primaryForeground: priFgHex,
      codeForeground: fgHex
    };
    const extras = buildExtraSeedsFromCore(core, mode, merged.secondary);
    if (merged.aiCardBg || merged.cardBg) extras.card = rgbToHex(resolveOverBg(coerceExtraHex(merged.aiCardBg || merged.cardBg, extras.card), bgRgb));
    if (merged.sidebarBg) extras.sidebar = rgbToHex(resolveOverBg(coerceExtraHex(merged.sidebarBg, extras.sidebar), bgRgb));
    const seeds = { ...core, ...extras };
    const syntax = synthesizeSyntax(seeds, mode, merged.secondary);
    const label = (typeof rawObj.name === 'string' && rawObj.name.trim()) ? rawObj.name.trim() : `${themeName} Pack`;
    return normalizeDraft({ id: slugifyThemeId(label, 'imported-pack'), label, mode, seeds, syntax, wallpapers: {} });
  }

  // Strictly sanitized CSS builder for <style id="agy-native-preview-vars">
  function buildPreviewCss(target) {
    const d = target || ensureDraft();
    const isLight = resolveEffectiveMode(d.mode, d.seeds && d.seeds.background) === 'light';
    const lines = [`color-scheme: ${isLight ? 'light' : 'dark'};`];
    const seeds = d.seeds || {};
    const syntax = d.syntax || {};

    for (let i = 0; i < CORE_SEEDS.length; i++) {
      const safe = sanitizeHexStrict(seeds[CORE_SEEDS[i].key], '');
      if (safe) lines.push(`${CORE_SEEDS[i].cssVar}: ${safe};`);
    }
    for (let i = 0; i < ALL_EXTRA_SEEDS.length; i++) {
      const safe = sanitizeHexStrict(seeds[ALL_EXTRA_SEEDS[i].key], '');
      if (safe) lines.push(`${ALL_EXTRA_SEEDS[i].cssVar}: ${safe};`);
    }
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const safe = sanitizeHexStrict(syntax[ALL_SYNTAX_TOKENS[i].key], '');
      if (safe) lines.push(`${ALL_SYNTAX_TOKENS[i].cssVar}: ${safe};`);
    }
    return `:root { ${lines.join(' ')} }`;
  }

  function writePreviewStyleNow(target) {
    if (typeof document === 'undefined') return;
    const styleRoot = document.head || document.documentElement;
    if (!styleRoot) return;
    let el = document.getElementById(PREVIEW_STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = PREVIEW_STYLE_ID;
      styleRoot.appendChild(el);
    }
    el.textContent = buildPreviewCss(target || ensureDraft());
  }

  function applyLivePreview(target, syncImmediate) {
    const d = target || ensureDraft();
    livePreviewEnabled = true;
    if (syncImmediate || typeof requestAnimationFrame !== 'function') {
      if (previewRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(previewRafId);
        previewRafId = 0;
      }
      writePreviewStyleNow(d);
      return;
    }
    if (previewRafId) return;
    previewRafId = requestAnimationFrame(() => {
      previewRafId = 0;
      if (livePreviewEnabled) writePreviewStyleNow(draft || d);
    });
  }

  // Zero-residue rollback: removes <style id="agy-native-preview-vars"> and never touches :root inline style
  function clearLivePreview() {
    livePreviewEnabled = false;
    if (previewRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(previewRafId);
      previewRafId = 0;
    }
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      const el = document.getElementById(PREVIEW_STYLE_ID);
      if (el) el.remove();
    }
  }

  function buildCodePreviewStyleAttr(d) {
    const s = d.seeds || {};
    const sy = d.syntax || {};
    const pairs = [
      ['--np-bg', sanitizeHexStrict(s.background, '#0b1020')],
      ['--np-card', sanitizeHexStrict(s.card, '#141c2f')],
      ['--np-fg', sanitizeHexStrict(s.foreground, '#f1f5f9')],
      ['--np-code', sanitizeHexStrict(s.codeForeground, '#e2e8f0')],
      ['--np-pri', sanitizeHexStrict(s.primary, '#38bdf8')],
      ['--np-pri-fg', sanitizeHexStrict(s.primaryForeground, '#090d16')],
      ['--np-border', sanitizeHexStrict(s.cardBorder || s.border, '#334155')]
    ];
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const tok = ALL_SYNTAX_TOKENS[i];
      pairs.push([tok.cssVar, sanitizeHexStrict(sy[tok.key], '#e2e8f0')]);
    }
    return pairs.map(([k, v]) => `${k}:${v}`).join(';');
  }

  function updateCodePreviewInPlace(body) {
    if (!body) return;
    const card = body.querySelector('#agy-native-code-preview');
    if (!card) return;
    const d = ensureDraft();
    const s = d.seeds || {};
    const sy = d.syntax || {};
    card.style.setProperty('--np-bg', sanitizeHexStrict(s.background, '#0b1020'));
    card.style.setProperty('--np-card', sanitizeHexStrict(s.card, '#141c2f'));
    card.style.setProperty('--np-fg', sanitizeHexStrict(s.foreground, '#f1f5f9'));
    card.style.setProperty('--np-code', sanitizeHexStrict(s.codeForeground, '#e2e8f0'));
    card.style.setProperty('--np-pri', sanitizeHexStrict(s.primary, '#38bdf8'));
    card.style.setProperty('--np-pri-fg', sanitizeHexStrict(s.primaryForeground, '#090d16'));
    card.style.setProperty('--np-border', sanitizeHexStrict(s.cardBorder || s.border, '#334155'));
    for (let i = 0; i < ALL_SYNTAX_TOKENS.length; i++) {
      const tok = ALL_SYNTAX_TOKENS[i];
      card.style.setProperty(tok.cssVar, sanitizeHexStrict(sy[tok.key], '#e2e8f0'));
    }
  }

  function downloadJsonFile(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fetchInstalledThemes(ctx) {
    const api = getApi();
    if (!api) {
      listLoaded = true;
      listLoading = false;
      installedThemes = [];
      return;
    }
    if (listLoading) return;
    listLoading = true;
    listError = '';
    try {
      const res = await fetch(`${api.baseUrl}/native-themes`, {
        method: 'GET',
        headers: { 'X-Agy-Token': api.token }
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error((data && data.error) || `HTTP ${res.status}`);
      }
      installedThemes = Array.isArray(data.themes) ? data.themes : [];
      if (typeof data.pluginDirName === 'string' && data.pluginDirName) {
        pluginDirName = data.pluginDirName;
      }
      listLoaded = true;
    } catch (err) {
      listError = err && err.message ? err.message : String(err);
      listLoaded = true;
    } finally {
      listLoading = false;
      if (ctx && typeof ctx.rerender === 'function') ctx.rerender(false);
    }
  }

  async function loadInstalledTheme(id, ctx) {
    const api = getApi();
    if (!api || !isValidThemeId(id)) return;
    try {
      const res = await fetch(`${api.baseUrl}/native-themes/${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { 'X-Agy-Token': api.token }
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.theme) {
        throw new Error((data && data.error) || `HTTP ${res.status}`);
      }
      revokeAllLocalBlobPreviews();
      draft = normalizeDraft(data.theme);
      selectedThemeId = id;
      idTouched = true;
      if (livePreviewEnabled) applyLivePreview(draft);
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.loaded', { label: draft.label }), false);
      }
    } catch (err) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.loadFailed', { error: err.message || String(err) }), true);
      }
    }
  }

  async function saveDraftToPlugin(ctx) {
    const d = ensureDraft();
    const api = getApi();
    if (!isValidThemeId(d.id)) {
      if (ctx && typeof ctx.setStatus === 'function') ctx.setStatus(t('native.status.invalidId'), true);
      return;
    }
    const effMode = resolveEffectiveMode(d.mode, d.seeds && d.seeds.background);
    const items = d.mode === 'pair' ? buildPairedThemes(d) : [toCleanNativeThemeObj(d, d.id, effMode)];

    // Graceful standalone mode without daemon
    if (!api) {
      items.forEach((item) => downloadJsonFile(`${item.id}.json`, item));
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.downloadedJson', { count: items.length, name: items[0].id + '.json' }), false);
      }
      return;
    }

    // Pre-check 32-theme quota before writing paired files so we never leave half a pair on disk
    if (!listLoaded) {
      await fetchInstalledThemes(null);
    }
    const existingIds = new Set(installedThemes.map((x) => x && x.id).filter(Boolean));
    const netNew = items.filter((item) => !existingIds.has(item.id)).length;
    if (installedThemes.length + netNew > MAX_THEMES) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(
          t('native.status.saveFailed', {
            error: `Plugin theme limit reached (${installedThemes.length}/${MAX_THEMES}; saving requires ${netNew} additional slot(s)).`
          }),
          true
        );
      }
      return;
    }

    const savedIds = [];
    const savedThemes = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const res = await fetch(`${api.baseUrl}/native-themes/${encodeURIComponent(item.id)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Agy-Token': api.token
          },
          body: JSON.stringify(item)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error((data && data.error) || `HTTP ${res.status}`);
        }
        savedIds.push(item.id);
        if (data.theme && typeof data.theme === 'object') {
          savedThemes.push(data.theme);
        }
      }
      selectedThemeId = savedIds[0];
      if (savedThemes.length > 0) {
        if (d.mode === 'pair') {
          const primarySaved = savedThemes.find((stItem) => stItem.mode === effMode) || savedThemes[0];
          draft = normalizeDraft({
            ...primarySaved,
            id: d.id,
            mode: 'pair'
          });
        } else {
          draft = normalizeDraft(savedThemes[0]);
        }
        if (livePreviewEnabled) applyLivePreview(draft);
      }
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.saved', { ids: savedIds.join(', ') }), false);
      }
      if (ctx && typeof ctx.rerender === 'function') {
        ctx.rerender(false);
      }
    } catch (err) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.saveFailed', { error: err.message || String(err) }), true);
      }
    } finally {
      if (savedIds.length > 0) {
        listLoaded = false;
        await fetchInstalledThemes(null);
        if (ctx && typeof ctx.rerender === 'function') {
          ctx.rerender(false);
        }
      }
    }
  }

  async function deleteSelectedTheme(ctx) {
    const api = getApi();
    const targetId = selectedThemeId || (draft && draft.id) || '';
    if (!api || !isValidThemeId(targetId)) return;
    if (typeof window.confirm === 'function' && !window.confirm(t('native.deleteConfirm', { id: targetId }))) {
      return;
    }
    const keepNames = [];
    if (draft && draft.wallpapers && typeof draft.wallpapers === 'object') {
      for (let i = 0; i < WALLPAPER_SURFACES.length; i++) {
        const ent = draft.wallpapers[WALLPAPER_SURFACES[i]];
        if (ent && typeof ent.src === 'string' && ent.src.startsWith('assets/')) {
          const fname = ent.src.slice('assets/'.length);
          if (fname && !keepNames.includes(fname)) keepNames.push(fname);
        }
      }
    }
    const keepQuery = keepNames.length > 0 ? `?keep=${encodeURIComponent(keepNames.join(','))}` : '';
    try {
      const res = await fetch(`${api.baseUrl}/native-themes/${encodeURIComponent(targetId)}${keepQuery}`, {
        method: 'DELETE',
        headers: { 'X-Agy-Token': api.token }
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error((data && data.error) || `HTTP ${res.status}`);
      }
      selectedThemeId = '';
      listLoaded = false;
      await fetchInstalledThemes(null);
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.deleted', { id: targetId }), false);
      }
    } catch (err) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.deleteFailed', { error: err.message || String(err) }), true);
      }
    }
  }

  async function uploadWallpaperAsset(surface, file, ctx) {
    if (!file || !WALLPAPER_SURFACES.includes(surface)) return;
    const name = String(file.name || '');
    const dot = name.lastIndexOf('.');
    const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
    if (ext === '.gif') {
      if (ctx && typeof ctx.setStatus === 'function') ctx.setStatus(t('native.status.gifBlocked'), true);
      return;
    }
    if (!ALLOWED_WP_EXTS.has(ext)) {
      if (ctx && typeof ctx.setStatus === 'function') ctx.setStatus(t('native.status.wpBadExt'), true);
      return;
    }
    const maxBytes = ext === '.svg' ? MAX_SVG_BYTES : MAX_RASTER_BYTES;
    if (file.size > maxBytes) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.wpTooLarge', { limit: ext === '.svg' ? '512 KiB' : '4 MiB' }), true);
      }
      return;
    }

    const api = getApi();
    const stem = (dot >= 0 ? name.slice(0, dot) : name).replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 36) || surface;
    const safeName = `${surface}_${Date.now()}_${stem}${ext}`;

    if (!api) {
      // Standalone preview via local blob URL
      if (localBlobPreviews[surface]) {
        try { URL.revokeObjectURL(localBlobPreviews[surface]); } catch (e) {}
      }
      localBlobPreviews[surface] = URL.createObjectURL(file);
      const d = ensureDraft();
      const prev = d.wallpapers[surface] || { opacity: 1, rendering: 'auto' };
      d.wallpapers[surface] = { src: `assets/${safeName}`, opacity: prev.opacity, rendering: prev.rendering };
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.wpStandalone', { name: safeName }), false);
      }
      return;
    }

    try {
      const res = await fetch(`${api.baseUrl}/native-themes/assets?name=${encodeURIComponent(safeName)}`, {
        method: 'POST',
        headers: { 'X-Agy-Token': api.token },
        body: file
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error((data && data.error) || `HTTP ${res.status}`);
      }
      const d = ensureDraft();
      const prev = d.wallpapers[surface] || { opacity: 1, rendering: 'auto' };
      d.wallpapers[surface] = { src: data.src || `assets/${data.filename}`, opacity: prev.opacity, rendering: prev.rendering };
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.wpUploaded', { surface, name: data.filename || safeName }), false);
      }
    } catch (err) {
      if (ctx && typeof ctx.setStatus === 'function') {
        ctx.setStatus(t('native.status.wpFailed', { error: err.message || String(err) }), true);
      }
    }
  }

  function extractDraftFromImageFile(file, ctx) {
    if (!file) return;
    const p = pal();
    if (typeof p.extractFromImage !== 'function') {
      if (ctx && typeof ctx.setStatus === 'function') ctx.setStatus(t('status.paletteMissing'), true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      p.extractFromImage(dataUrl, (extracted, err) => {
        if (err || !extracted) {
          if (ctx && typeof ctx.setStatus === 'function') {
            ctx.setStatus(t('status.autoMatchFailed', { error: (err && err.message) || t('status.autoMatchUnknown') }), true);
          }
          return;
        }
        const d = ensureDraft();
        const isLight = Boolean(extracted.isLight);
        const effMode = d.mode === 'pair' ? 'pair' : (isLight ? 'light' : 'dark');
        const bgRgb = (toRgba(extracted.overlayRgb ? `rgb(${extracted.overlayRgb})` : '') || (isLight ? [246, 248, 252, 1] : [11, 16, 30, 1])).slice(0, 3);
        const priRgb = (toRgba(extracted.primary) || (isLight ? [37, 99, 235, 1] : [56, 189, 248, 1])).slice(0, 3);
        const priFgHex = contrastRatio([11, 16, 28], priRgb) >= contrastRatio([248, 250, 252], priRgb) ? '#0b101c' : '#f8fafc';
        const core = {
          background: rgbToHex(bgRgb),
          foreground: coerceOpaqueHex(extracted.uiTextColor || extracted.textColor, bgRgb, isLight ? '#0f172a' : '#f8fafc'),
          primary: rgbToHex(priRgb),
          primaryForeground: priFgHex,
          codeForeground: coerceOpaqueHex(extracted.textColor, bgRgb, isLight ? '#1e293b' : '#e2e8f0')
        };
        const extras = buildExtraSeedsFromCore(core, isLight ? 'light' : 'dark', extracted.secondary);
        d.mode = effMode;
        d.seeds = { ...core, ...extras };
        d.syntax = synthesizeSyntax(d.seeds, isLight ? 'light' : 'dark', extracted.secondary);
        autoFixDraftContrast(d);
        if (livePreviewEnabled) applyLivePreview(d);
        if (ctx && typeof ctx.setStatus === 'function') {
          ctx.setStatus(t('native.status.extracted', { mode: isLight ? t('app.light') : t('app.dark') }), false);
        }
      });
    };
    reader.readAsDataURL(file);
  }

  function resolveWallpaperThumb(surface, entry) {
    if (!entry || !entry.src) return '';
    if (localBlobPreviews[surface]) return localBlobPreviews[surface];
    const api = getApi();
    if (!api) return '';
    const filename = entry.src.startsWith('assets/') ? entry.src.slice('assets/'.length) : '';
    if (!SAFE_ASSET_NAME_RE.test(filename)) return '';
    return `${api.baseUrl}/native-themes/assets/${encodeURIComponent(filename)}?t=${encodeURIComponent(api.token)}`;
  }

  function renderCodePreviewCard(d, c) {
    const styleVars = buildCodePreviewStyleAttr(d);
    return `
      <div id="agy-native-code-preview" style="${esc(styleVars)};background:var(--np-bg);color:var(--np-fg);border:1px solid var(--np-border);border-radius:11px;overflow:hidden;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 11px;background:var(--np-card);border-bottom:1px solid var(--np-border);">
          <span style="font-size:11px;font-weight:600;color:var(--np-fg);">${esc(t('native.codePreviewTitle'))}</span>
          <span style="font-size:10.5px;font-weight:600;padding:1.5px 8px;border-radius:9999px;background:var(--np-pri);color:var(--np-pri-fg);">${esc(d.label || 'Preview')}</span>
        </div>
        <pre style="margin:0;padding:10px 12px;color:var(--np-code);overflow-x:auto;background:transparent;"><span style="color:var(--syntax-comment)">// WCAG AA live 18-token Prism syntax preview</span>
<span style="color:var(--syntax-keyword)">export</span> <span style="color:var(--syntax-keyword)">class</span> <span style="color:var(--syntax-class-name)">ThemeStudio</span> <span style="color:var(--syntax-punctuation)">{</span>
  <span style="color:var(--syntax-function)">apply</span><span style="color:var(--syntax-punctuation)">(</span><span style="color:var(--syntax-variable)">cfg</span><span style="color:var(--syntax-punctuation)">)</span> <span style="color:var(--syntax-punctuation)">{</span>
    <span style="color:var(--syntax-keyword)">const</span> <span style="color:var(--syntax-constant)">MAX</span> <span style="color:var(--syntax-operator)">=</span> <span style="color:var(--syntax-number)">32</span><span style="color:var(--syntax-punctuation)">;</span> <span style="color:var(--syntax-builtin)">Map</span><span style="color:var(--syntax-punctuation)">.</span><span style="color:var(--syntax-property)">size</span> <span style="color:var(--syntax-operator)">&lt;=</span> <span style="color:var(--syntax-constant)">MAX</span><span style="color:var(--syntax-punctuation)">;</span>
    <span style="color:var(--syntax-keyword)">return</span> <span style="color:var(--syntax-string)">"native"</span><span style="color:var(--syntax-punctuation)">.</span><span style="color:var(--syntax-function)">match</span><span style="color:var(--syntax-punctuation)">(</span><span style="color:var(--syntax-regex)">/^[a-z0-9-]+$/i</span><span style="color:var(--syntax-punctuation)">);</span>
  <span style="color:var(--syntax-punctuation)">}</span>
<span style="color:var(--syntax-punctuation)">}</span>
<span style="color:var(--syntax-tag)">&lt;theme</span> <span style="color:var(--syntax-attr-name)">mode</span><span style="color:var(--syntax-operator)">=</span><span style="color:var(--syntax-attr-value)">"${esc(d.mode)}"</span> <span style="color:var(--syntax-tag)">/&gt;</span>
<span style="color:var(--syntax-inserted)">+ added: crisp syntax contrast</span>
<span style="color:var(--syntax-deleted)">- removed: low-contrast token</span></pre>
      </div>
    `;
  }

  function renderExtraSeedRow(item, d, c) {
    const val = d.seeds[item.key] || '#1e293b';
    const parts = splitHexAlpha(val, '#1e293b');
    return `
      <div style="display:flex;flex-direction:column;gap:4px;padding:7px 9px;border-radius:9px;border:1px solid ${c.border};background:${c.inputBg};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-size:11.5px;font-weight:600;color:${c.text};">${esc(item.key)}</span>
          <span class="agy-extra-hex-val" data-seed="${esc(item.key)}" style="font-family:monospace;font-size:10.5px;color:${c.muted};">${esc(val)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <input class="agy-extra-color" data-seed="${esc(item.key)}" type="color" value="${esc(parts.rgbHex)}" style="width:28px;height:22px;padding:0;border:1px solid ${c.border};border-radius:5px;background:transparent;cursor:pointer;" />
          <input class="agy-extra-alpha" data-seed="${esc(item.key)}" type="range" min="0" max="100" value="${parts.alphaPct}" style="flex:1;accent-color:${c.primary};cursor:pointer;height:4px;" />
          <span class="agy-extra-alpha-val" data-seed="${esc(item.key)}" style="font-size:10.5px;min-width:28px;text-align:right;color:${c.muted};">${parts.alphaPct}%</span>
        </div>
      </div>
    `;
  }

  function render(st, theme, c) {
    const d = ensureDraft();
    const api = getApi();
    const hasApi = Boolean(api);
    const audit = auditDraftContrast(d);
    const reservedWarn = isReservedLabel(d.label);
    const idValid = isValidThemeId(d.id);
    const THEMES = AGY.THEMES || {};
    const presetKeys = Object.keys(THEMES);
    const showCallout = !isCalloutDismissed();
    const canDelete = hasApi && Boolean(selectedThemeId || installedThemes.some((x) => x.id === d.id));

    const ratioBadge = (ratio, min) => {
      const ok = ratio >= min;
      return `<span style="font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:9999px;border:1px solid ${ok ? c.accentBorder : c.dangerBorder};background:${ok ? c.btnBg : c.dangerBg};color:${ok ? c.okText : c.dangerText};">${ok ? esc(t('native.wcagPass')) : esc(t('native.wcagWarn'))} ${ratio.toFixed(1)}:1</span>`;
    };

    return `
      ${showCallout ? `
        <div id="agy-native-callout" style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:11px;border:1px solid ${c.accentBorder};background:${c.cardBg};margin-bottom:14px;font-size:12px;color:${c.label};line-height:1.45;">
          <div>
            <strong style="color:${c.heading};">${esc(t('native.calloutTitle'))}</strong>
            ${esc(t('native.calloutBody', { dir: pluginDirName }))}
          </div>
          <button id="agy-native-callout-dismiss" class="agy-btn" type="button" aria-label="${esc(t('app.hintDismiss'))}" style="background:transparent;border:1px solid ${c.border};color:${c.muted};padding:3px 7px;flex-shrink:0;">✕</button>
        </div>
      ` : ''}

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:13px 16px;margin-bottom:14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:13.5px;font-weight:600;color:${c.heading};">${esc(t('native.managerTitle'))}</span>
            <span style="font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.border};color:${hasApi ? c.primary : c.muted};">
              ${hasApi ? esc(`${installedThemes.length} / ${MAX_THEMES}`) : esc(t('native.standaloneBadge'))}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${hasApi ? `
              <select id="agy-native-theme-select" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:8px;padding:4px 8px;font-size:12px;max-width:210px;">
                <option value="">${esc(listLoading ? t('native.loading') : t('native.selectInstalled'))}</option>
                ${installedThemes.map((item) => `<option value="${esc(item.id)}" ${selectedThemeId === item.id ? 'selected' : ''}>${esc(item.label)} (${esc(item.mode)})</option>`).join('')}
              </select>
            ` : ''}
            <button id="agy-native-new-btn" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('native.newBtn'))}</button>
            <button id="agy-native-clone-host-btn" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('native.cloneHostBtn'))}</button>
            ${canDelete ? `<button id="agy-native-delete-btn" class="agy-btn" type="button" style="background:${c.dangerBg};border:1px solid ${c.dangerBorder};color:${c.dangerText};">${esc(t('native.deleteBtn'))}</button>` : ''}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid ${c.divider};">
          <select id="agy-native-preset-import" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:8px;padding:4px 8px;font-size:12px;">
            <option value="">${esc(t('native.importPresetPlaceholder'))}</option>
            ${presetKeys.map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}
          </select>
          <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">
            ${esc(t('native.importPackBtn'))}
            <input id="agy-native-pack-import" type="file" accept=".json,.agytheme.json,application/json" style="display:none;" />
          </label>
          <label class="agy-btn" style="background:${c.primary};border:1px solid transparent;color:${c.onPrimary || '#090d16'};font-weight:600;">
            ${esc(t('native.extractImgBtn'))}
            <input id="agy-native-img-extract" type="file" accept="image/*" style="display:none;" />
          </label>
          ${listError ? `<span style="font-size:11.5px;color:${c.dangerText};">${esc(listError)}</span>` : ''}
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 16px;margin-bottom:14px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};">${esc(t('native.quickTitle'))}</div>
            <div style="font-size:11.5px;color:${c.muted};">${esc(t('native.quickDesc'))}</div>
          </div>
          <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;color:${livePreviewEnabled ? c.primary : c.label};cursor:pointer;padding:4px 10px;border-radius:8px;border:1px solid ${livePreviewEnabled ? c.primary : c.border};background:${c.inputBg};">
            <input id="agy-native-live-toggle" type="checkbox" ${livePreviewEnabled ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;" />
            <span>${esc(t('native.livePreviewToggle'))}</span>
          </label>
        </div>

        <div class="agy-grid-3">
          <label style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:${c.muted};">
            <span>${esc(t('native.labelField'))}</span>
            <input id="agy-native-label" type="text" maxlength="64" value="${esc(d.label)}" style="background:${c.inputBg};color:${c.text};border:1px solid ${reservedWarn ? c.dangerBorder : c.border};border-radius:8px;padding:5px 9px;font-size:12.5px;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:${c.muted};">
            <span>${esc(t('native.idField'))}</span>
            <input id="agy-native-id" type="text" maxlength="48" value="${esc(d.id)}" style="background:${c.inputBg};color:${c.text};border:1px solid ${idValid ? c.border : c.dangerBorder};border-radius:8px;padding:5px 9px;font-size:12.5px;font-family:monospace;" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:${c.muted};">
            <span>${esc(t('native.modeField'))}</span>
            <select id="agy-native-mode" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:8px;padding:5px 9px;font-size:12.5px;">
              <option value="dark" ${d.mode === 'dark' ? 'selected' : ''}>${esc(t('native.mode.dark'))}</option>
              <option value="light" ${d.mode === 'light' ? 'selected' : ''}>${esc(t('native.mode.light'))}</option>
              <option value="pair" ${d.mode === 'pair' ? 'selected' : ''}>${esc(t('native.mode.pair'))}</option>
            </select>
          </label>
        </div>

        ${reservedWarn ? `
          <div style="font-size:11.5px;padding:6px 10px;border-radius:8px;background:${c.dangerBg};border:1px solid ${c.dangerBorder};color:${c.dangerText};">
            ${esc(t('native.reservedWarn', { label: d.label }))}
          </div>
        ` : ''}

        <div class="agy-grid-2" style="align-items:start;">
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-size:12.5px;font-weight:600;color:${c.label};">${esc(t('native.coreSeedsTitle'))}</span>
              <button id="agy-native-autofix-btn" class="agy-pill-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('native.autoFixBtn'))}</button>
            </div>
            ${CORE_SEEDS.map((item) => {
              const val = sanitizeHexStrict(d.seeds[item.key], '#0b1020');
              const ratio = item.minContrast > 0 ? audit.core[item.key] : 0;
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 9px;border-radius:9px;border:1px solid ${c.border};background:${c.inputBg};">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <input class="agy-core-color" data-seed="${esc(item.key)}" type="color" value="${esc(val.slice(0, 7))}" style="width:28px;height:24px;padding:0;border:1px solid ${c.border};border-radius:6px;background:transparent;cursor:pointer;flex-shrink:0;" />
                    <div style="min-width:0;">
                      <div style="font-size:12px;font-weight:600;color:${c.text};">${esc(item.key)}</div>
                      <div style="font-size:10.5px;font-family:monospace;color:${c.muted};">${esc(item.cssVar)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    ${item.minContrast > 0 ? ratioBadge(ratio, item.minContrast) : ''}
                    <input class="agy-core-hex" data-seed="${esc(item.key)}" type="text" maxlength="7" value="${esc(val.slice(0, 7))}" style="width:68px;background:${c.cardBg};color:${c.text};border:1px solid ${c.border};border-radius:6px;padding:3px 6px;font-family:monospace;font-size:11.5px;" />
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            ${renderCodePreviewCard(d, c)}
            <div style="font-size:11px;color:${c.muted};display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span>${esc(t('native.syntaxAuditSummary', { pass: audit.syntaxPassCount, total: audit.totalSyntax }))}</span>
              <button id="agy-native-harmonize-quick" class="agy-pill-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('native.reharmonizeBtn'))}</button>
            </div>
          </div>
        </div>
      </div>

      <div style="border:1px solid ${c.border};background:${c.cardBg};border-radius:12px;padding:12px 16px;margin-bottom:14px;">
        <button id="agy-native-pro-toggle" type="button" aria-expanded="${proExpanded ? 'true' : 'false'}" style="width:100%;appearance:none;border:none;background:transparent;color:${c.heading};display:flex;justify-content:space-between;align-items:center;cursor:pointer;padding:2px 0;font-size:13.5px;font-weight:600;">
          <span>${esc(t('native.proDrawerTitle'))}</span>
          <span style="font-size:12px;color:${c.muted};">${proExpanded ? esc(t('native.collapse')) : esc(t('native.expand'))}</span>
        </button>

        ${proExpanded ? `
          <div style="display:flex;flex-direction:column;gap:14px;padding-top:12px;margin-top:10px;border-top:1px solid ${c.divider};">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span style="font-size:12.5px;font-weight:600;color:${c.label};">${esc(t('native.extraSeedsTitle'))}</span>
                <button id="agy-native-strong-toggle" class="agy-pill-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.muted};">
                  ${strongExpanded ? esc(t('native.hideStrong')) : esc(t('native.showStrong'))}
                </button>
              </div>
              <div class="agy-grid-3">
                ${EXTRA_SEEDS_BASE.map((item) => renderExtraSeedRow(item, d, c)).join('')}
              </div>
              ${strongExpanded ? `
                <div class="agy-grid-2" style="margin-top:8px;padding-top:8px;border-top:1px dashed ${c.divider};">
                  ${EXTRA_SEEDS_STRONG.map((item) => renderExtraSeedRow(item, d, c)).join('')}
                </div>
              ` : ''}
            </div>

            <div style="padding-top:10px;border-top:1px solid ${c.divider};">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12.5px;font-weight:600;color:${c.label};">${esc(t('native.syntaxTitle'))}</span>
                <button id="agy-native-harmonize-pro" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('native.reharmonizeBtn'))}</button>
              </div>
              <div class="agy-grid-2">
                ${SYNTAX_GROUPS.map((grp) => `
                  <div style="border:1px solid ${c.border};background:${c.inputBg};border-radius:10px;padding:9px 10px;display:flex;flex-direction:column;gap:6px;">
                    <div style="font-size:11.5px;font-weight:600;color:${c.heading};">${esc(t('native.syntaxGroup.' + grp.id))}</div>
                    ${grp.tokens.map((tok) => {
                      const val = sanitizeHexStrict(d.syntax[tok.key], '#e2e8f0').slice(0, 7);
                      const r = audit.syntax[tok.key] || 0;
                      const ok = r >= 3.0;
                      return `
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                            <input class="agy-syntax-color" data-token="${esc(tok.key)}" type="color" value="${esc(val)}" style="width:24px;height:20px;padding:0;border:1px solid ${c.border};border-radius:4px;background:transparent;cursor:pointer;" />
                            <span style="font-size:11.5px;color:${c.text};">${esc(tok.key)}</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:5px;">
                            <span style="font-family:monospace;font-size:10.5px;color:${c.muted};">${esc(val)}</span>
                            <span style="font-size:10px;font-weight:600;color:${ok ? c.okText : c.dangerText};">${r.toFixed(1)}</span>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `).join('')}
              </div>
            </div>

            <div style="padding-top:10px;border-top:1px solid ${c.divider};">
              <div style="font-size:12.5px;font-weight:600;color:${c.label};margin-bottom:4px;">${esc(t('native.wallpapersTitle'))}</div>
              <div style="font-size:11px;color:${c.muted};margin-bottom:8px;">${esc(t('native.wallpapersDesc'))}</div>
              <div class="agy-grid-3">
                ${WALLPAPER_SURFACES.map((surface) => {
                  const entry = d.wallpapers && d.wallpapers[surface] ? d.wallpapers[surface] : null;
                  const thumb = entry ? resolveWallpaperThumb(surface, entry) : '';
                  const op = entry ? entry.opacity : 1;
                  const rend = entry ? entry.rendering : 'auto';
                  return `
                    <div style="border:1px solid ${c.border};background:${c.inputBg};border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:12px;font-weight:600;color:${c.text};">${esc(t('native.surface.' + surface))}</span>
                        ${entry ? `<button class="agy-nwp-clear agy-pill-btn" type="button" data-surface="${esc(surface)}" style="background:transparent;border:1px solid ${c.border};color:${c.muted};padding:1px 7px;font-size:10.5px;">${esc(t('comp.clear'))}</button>` : ''}
                      </div>
                      <div style="height:56px;border-radius:7px;border:1px solid ${c.border};background:${c.btnBg};display:flex;align-items:center;justify-content:center;overflow:hidden;">
                        ${thumb ? `<img src="${esc(thumb)}" alt="${esc(surface)}" style="width:100%;height:100%;object-fit:cover;opacity:${op};image-rendering:${rend === 'pixelated' ? 'pixelated' : 'auto'};" />` : `<span style="font-size:11px;color:${c.muted};">${esc(entry ? entry.src : t('comp.empty'))}</span>`}
                      </div>
                      <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};justify-content:center;padding:4px 8px;font-size:11.5px;">
                        ${esc(t('comp.upload'))}
                        <input class="agy-nwp-upload" data-surface="${esc(surface)}" type="file" accept=".svg,.webp,.png,.jpg,.jpeg,image/svg+xml,image/webp,image/png,image/jpeg" style="display:none;" />
                      </label>
                      ${entry ? `
                        <label style="display:flex;align-items:center;gap:5px;font-size:11px;color:${c.muted};">
                          <span>${esc(t('native.opacity'))}</span>
                          <input class="agy-nwp-opacity" data-surface="${esc(surface)}" type="range" min="1" max="100" value="${Math.round(op * 100)}" style="flex:1;accent-color:${c.primary};cursor:pointer;height:4px;" />
                          <span class="agy-nwp-op-val" data-surface="${esc(surface)}" style="min-width:30px;text-align:right;color:${c.text};">${op.toFixed(2)}</span>
                        </label>
                        <select class="agy-nwp-rendering" data-surface="${esc(surface)}" style="background:${c.cardBg};color:${c.text};border:1px solid ${c.border};border-radius:6px;padding:3px 6px;font-size:11px;">
                          <option value="auto" ${rend === 'auto' ? 'selected' : ''}>rendering: auto</option>
                          <option value="pixelated" ${rend === 'pixelated' ? 'selected' : ''}>rendering: pixelated</option>
                        </select>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        ` : ''}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 16px;border-radius:12px;border:1px solid ${c.accentBorder};background:${c.cardBg};">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button id="agy-native-save-btn" class="agy-btn" type="button" style="background:${c.primary};color:${c.onPrimary || '#090d16'};border:1px solid transparent;font-weight:600;">
            ${hasApi ? esc(t('native.savePluginBtn')) : esc(t('native.downloadJsonBtn'))}
          </button>
          <button id="agy-native-export-pack-btn" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('native.exportPackBtn'))}</button>
        </div>
        <button id="agy-native-revert-btn" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.label};">${esc(t('native.revertPreviewBtn'))}</button>
      </div>
    `;
  }

  function bind(body, st, theme, c, ctx) {
    const rerender = (resetScroll) => {
      if (ctx && typeof ctx.rerender === 'function') ctx.rerender(Boolean(resetScroll));
    };
    const setStatus = (msg, isErr) => {
      if (ctx && typeof ctx.setStatus === 'function') ctx.setStatus(msg, Boolean(isErr));
    };

    if (!listLoaded && !listLoading && getApi()) {
      fetchInstalledThemes(ctx);
    }

    const dismissBtn = body.querySelector('#agy-native-callout-dismiss');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        dismissCallout();
        rerender(false);
      });
    }

    const themeSel = body.querySelector('#agy-native-theme-select');
    if (themeSel) {
      themeSel.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val) loadInstalledTheme(val, ctx);
      });
    }

    const newBtn = body.querySelector('#agy-native-new-btn');
    if (newBtn) {
      newBtn.addEventListener('click', () => {
        revokeAllLocalBlobPreviews();
        const curMode = draft && draft.mode === 'light' ? 'light' : 'dark';
        draft = createDefaultDraft(curMode);
        selectedThemeId = '';
        idTouched = false;
        if (livePreviewEnabled) applyLivePreview(draft);
        setStatus(t('native.status.newDraft'), false);
      });
    }

    const cloneBtn = body.querySelector('#agy-native-clone-host-btn');
    if (cloneBtn) {
      cloneBtn.addEventListener('click', () => {
        cloneFromHost(false);
        setStatus(t('native.status.clonedHost'), false);
      });
    }

    const deleteBtn = body.querySelector('#agy-native-delete-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => deleteSelectedTheme(ctx));
    }

    const presetSel = body.querySelector('#agy-native-preset-import');
    if (presetSel) {
      presetSel.addEventListener('change', (e) => {
        const name = e.target.value;
        if (!name) return;
        const imported = importBuiltInPreset(name);
        if (imported) setStatus(t('native.status.importedPreset', { name }), false);
      });
    }

    const packInput = body.querySelector('#agy-native-pack-import');
    if (packInput) {
      packInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '').replace(/^\uFEFF/, ''));
            revokeAllLocalBlobPreviews();
            draft = agyThemePackToDraft(parsed);
            selectedThemeId = '';
            idTouched = false;
            if (livePreviewEnabled) applyLivePreview(draft);
            setStatus(t('native.status.importedPack', { name: file.name }), false);
          } catch (err) {
            setStatus(t('status.packImportFailed', { error: err.message || String(err) }), true);
          }
        };
        reader.readAsText(file);
      });
    }

    const imgInput = body.querySelector('#agy-native-img-extract');
    if (imgInput) {
      imgInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) extractDraftFromImageFile(file, ctx);
      });
    }

    const liveToggle = body.querySelector('#agy-native-live-toggle');
    if (liveToggle) {
      liveToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
          applyLivePreview(ensureDraft(), true);
        } else {
          clearLivePreview();
        }
        rerender(false);
      });
    }

    const labelInput = body.querySelector('#agy-native-label');
    const idInput = body.querySelector('#agy-native-id');
    if (labelInput) {
      labelInput.addEventListener('input', (e) => {
        const d = ensureDraft();
        d.label = String(e.target.value || '').slice(0, 64);
        if (!idTouched) {
          d.id = slugifyThemeId(d.label, 'studio-custom');
          if (idInput) idInput.value = d.id;
        }
      });
      labelInput.addEventListener('change', () => rerender(false));
    }

    if (idInput) {
      idInput.addEventListener('input', (e) => {
        const d = ensureDraft();
        idTouched = true;
        d.id = String(e.target.value || '').trim().toLowerCase().slice(0, 48);
      });
      idInput.addEventListener('change', () => rerender(false));
    }

    const modeSel = body.querySelector('#agy-native-mode');
    if (modeSel) {
      modeSel.addEventListener('change', (e) => {
        const d = ensureDraft();
        const nextMode = e.target.value;
        d.mode = nextMode === 'light' ? 'light' : (nextMode === 'pair' ? 'pair' : 'dark');
        if (livePreviewEnabled) applyLivePreview(d);
        rerender(false);
      });
    }

    const autofixBtn = body.querySelector('#agy-native-autofix-btn');
    if (autofixBtn) {
      autofixBtn.addEventListener('click', () => {
        autoFixDraftContrast(ensureDraft());
        setStatus(t('native.status.autoFixed'), false);
      });
    }

    const handleHarmonize = () => {
      harmonizeDraftSyntax(ensureDraft());
      setStatus(t('native.status.harmonized'), false);
    };
    const harmQuick = body.querySelector('#agy-native-harmonize-quick');
    if (harmQuick) harmQuick.addEventListener('click', handleHarmonize);
    const harmPro = body.querySelector('#agy-native-harmonize-pro');
    if (harmPro) harmPro.addEventListener('click', handleHarmonize);

    body.querySelectorAll('.agy-core-color').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const k = inp.dataset.seed;
        const safe = sanitizeHexStrict(e.target.value, '');
        if (!k || !safe) return;
        const d = ensureDraft();
        d.seeds[k] = safe.slice(0, 7);
        const hexEl = body.querySelector(`.agy-core-hex[data-seed="${k}"]`);
        if (hexEl) hexEl.value = d.seeds[k];
        updateCodePreviewInPlace(body);
        if (livePreviewEnabled) applyLivePreview(d);
      });
      inp.addEventListener('change', () => rerender(false));
    });

    body.querySelectorAll('.agy-core-hex').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const k = inp.dataset.seed;
        const safe = sanitizeHexStrict(e.target.value, '');
        if (!k || !safe) {
          rerender(false);
          return;
        }
        const d = ensureDraft();
        d.seeds[k] = safe.slice(0, 7);
        if (livePreviewEnabled) applyLivePreview(d);
        rerender(false);
      });
    });

    const proToggle = body.querySelector('#agy-native-pro-toggle');
    if (proToggle) {
      proToggle.addEventListener('click', () => {
        proExpanded = !proExpanded;
        rerender(false);
      });
    }

    const strongToggle = body.querySelector('#agy-native-strong-toggle');
    if (strongToggle) {
      strongToggle.addEventListener('click', () => {
        strongExpanded = !strongExpanded;
        rerender(false);
      });
    }

    const updateExtraSeed = (k, rgbHex, alphaPct) => {
      const d = ensureDraft();
      const combined = joinHexAlpha(rgbHex, alphaPct);
      d.seeds[k] = combined;
      const hexLabel = body.querySelector(`.agy-extra-hex-val[data-seed="${k}"]`);
      if (hexLabel) hexLabel.textContent = combined;
      const aLabel = body.querySelector(`.agy-extra-alpha-val[data-seed="${k}"]`);
      if (aLabel) aLabel.textContent = `${alphaPct}%`;
      updateCodePreviewInPlace(body);
      if (livePreviewEnabled) applyLivePreview(d);
    };

    body.querySelectorAll('.agy-extra-color').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const k = inp.dataset.seed;
        const alphaEl = body.querySelector(`.agy-extra-alpha[data-seed="${k}"]`);
        const aPct = alphaEl ? parseInt(alphaEl.value, 10) : 100;
        updateExtraSeed(k, e.target.value, aPct);
      });
      inp.addEventListener('change', () => rerender(false));
    });

    body.querySelectorAll('.agy-extra-alpha').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const k = inp.dataset.seed;
        const colEl = body.querySelector(`.agy-extra-color[data-seed="${k}"]`);
        const rgbHex = colEl ? colEl.value : '#1e293b';
        updateExtraSeed(k, rgbHex, parseInt(e.target.value, 10));
      });
      inp.addEventListener('change', () => rerender(false));
    });

    body.querySelectorAll('.agy-syntax-color').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const tok = inp.dataset.token;
        const safe = sanitizeHexStrict(e.target.value, '');
        if (!tok || !safe) return;
        const d = ensureDraft();
        d.syntax[tok] = safe.slice(0, 7);
        updateCodePreviewInPlace(body);
        if (livePreviewEnabled) applyLivePreview(d);
      });
      inp.addEventListener('change', () => rerender(false));
    });

    body.querySelectorAll('.agy-nwp-upload').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const surface = inp.dataset.surface;
        const file = e.target.files && e.target.files[0];
        if (surface && file) uploadWallpaperAsset(surface, file, ctx);
      });
    });

    body.querySelectorAll('.agy-nwp-clear').forEach((btn) => {
      btn.addEventListener('click', () => {
        const surface = btn.dataset.surface;
        const d = ensureDraft();
        if (surface && d.wallpapers && hasOwn(d.wallpapers, surface)) {
          delete d.wallpapers[surface];
          if (localBlobPreviews[surface]) {
            try { URL.revokeObjectURL(localBlobPreviews[surface]); } catch (e) {}
            delete localBlobPreviews[surface];
          }
          rerender(false);
        }
      });
    });

    body.querySelectorAll('.agy-nwp-opacity').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const surface = inp.dataset.surface;
        const d = ensureDraft();
        if (!surface || !d.wallpapers[surface]) return;
        const op = clamp(parseInt(e.target.value, 10) / 100, 0.01, 1);
        d.wallpapers[surface].opacity = Number(op.toFixed(2));
        const lbl = body.querySelector(`.agy-nwp-op-val[data-surface="${surface}"]`);
        if (lbl) lbl.textContent = d.wallpapers[surface].opacity.toFixed(2);
      });
    });

    body.querySelectorAll('.agy-nwp-rendering').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const surface = sel.dataset.surface;
        const d = ensureDraft();
        if (!surface || !d.wallpapers[surface]) return;
        d.wallpapers[surface].rendering = e.target.value === 'pixelated' ? 'pixelated' : 'auto';
        rerender(false);
      });
    });

    const saveBtn = body.querySelector('#agy-native-save-btn');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => saveDraftToPlugin(ctx));
    }

    const exportBtn = body.querySelector('#agy-native-export-pack-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const pack = draftToAgyThemePack(ensureDraft());
        const filename = `${slugifyThemeId(ensureDraft().id, 'native-theme')}.agytheme.json`;
        downloadJsonFile(filename, pack);
        setStatus(t('status.packExported', { name: filename }), false);
      });
    }

    const revertBtn = body.querySelector('#agy-native-revert-btn');
    if (revertBtn) {
      revertBtn.addEventListener('click', () => {
        clearLivePreview();
        setStatus(t('native.status.reverted'), false);
      });
    }
  }

  function destroy() {
    clearLivePreview();
    revokeAllLocalBlobPreviews();
  }

  AGY.mod.nativeEditor = {
    PREVIEW_STYLE_ID,
    RESERVED_LABELS,
    render,
    bind,
    clearLivePreview,
    applyLivePreview,
    buildPreviewCss,
    getDraft,
    setDraft,
    cloneFromHost,
    importBuiltInPreset,
    auditDraftContrast,
    autoFixDraftContrast,
    harmonizeDraftSyntax,
    toCleanNativeThemeObj,
    buildPairedThemes,
    buildPairedThemeIds,
    draftToAgyThemePack,
    agyThemePackToDraft,
    isReservedLabel,
    disambiguateLabel,
    resolveEffectiveMode,
    slugifyThemeId,
    isValidThemeId,
    sanitizeHexStrict,
    sanitizeWallpaperEntry,
    destroy
  };
})();
