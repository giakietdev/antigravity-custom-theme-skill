(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const ROOT_ID = 'agy-companion-root';
  const STYLE_ID = 'agy-companion-style';
  const POS_KEY = 'agy_companion_pos_v2';
  const SLEEP_MS = 90000;
  const DONE_MS = 2600;
  const POKE_MS = 2800;
  const DEFAULT_SIZE = 68;

  const FALLBACK_ILLUSTRATED = new Set(['lumina_chibi', 'kitsune_miko', 'astral_neko']);
  const FALLBACK_PIXEL = new Set(['pixel_neko', 'pixel_bot', 'pixel_spirit']);
  const FALLBACK_PRESETS = new Set([
    'lumina_chibi', 'kitsune_miko', 'astral_neko',
    'pixel_neko', 'pixel_bot', 'pixel_spirit',
    'astro_cat', 'cyber_fox', 'cosmic_wisp',
    'builder', 'custom'
  ]);
  const FALLBACK_SVG_MAP = {
    lumina_chibi: 'cosmic_wisp',
    kitsune_miko: 'cyber_fox',
    astral_neko: 'astro_cat',
    pixel_neko: 'astro_cat',
    pixel_bot: 'astro_cat',
    pixel_spirit: 'cosmic_wisp'
  };
  const PACK_POSES = ['idle', 'working', 'done', 'sleeping'];

  function getPackInfo(id) {
    if (Array.isArray(AGY.COMPANION_PACKS)) {
      for (let i = 0; i < AGY.COMPANION_PACKS.length; i++) {
        if (AGY.COMPANION_PACKS[i] && AGY.COMPANION_PACKS[i].id === id) return AGY.COMPANION_PACKS[i];
      }
      return null;
    }
    if (!FALLBACK_PRESETS.has(id)) return null;
    const isIll = FALLBACK_ILLUSTRATED.has(id);
    const isPix = FALLBACK_PIXEL.has(id);
    return {
      id,
      kind: isIll ? 'illustrated' : isPix ? 'pixel' : (id === 'builder' || id === 'custom' ? id : 'svg'),
      pixelated: isPix,
      fallbackSvg: FALLBACK_SVG_MAP[id] || 'astro_cat'
    };
  }

  function isValidPreset(id) {
    return Boolean(getPackInfo(id));
  }

  function isIllustratedPack(id) {
    const p = getPackInfo(id);
    return Boolean(p && p.kind === 'illustrated');
  }

  function isPixelPack(id) {
    const p = getPackInfo(id);
    return Boolean(p && p.pixelated);
  }

  function getPackFallbackSvg(id) {
    const p = getPackInfo(id);
    return (p && p.fallbackSvg) || FALLBACK_SVG_MAP[id] || 'astro_cat';
  }

  function snapPixelSize(rawSize) {
    return Math.max(48, Math.min(128, Math.round(rawSize / 16) * 16));
  }

  function getRenderedSize() {
    return isPixelPack(preset) ? snapPixelSize(size) : size;
  }

  const QUIPS = [
    'Zero live blur, silky FPS!',
    'Commit before refactor!',
    'Cache locality FTW!',
    'Need a coffee break?',
    'Tests green, vibes clean.',
    'Ship small, ship often.'
  ];
  const DONE_QUIPS = ['Done!', 'Ready to review!', 'All set!'];

  let enabled = false, mode = 'idle', preset = 'astro_cat', dock = 'composer';
  let size = DEFAULT_SIZE, quipsOn = true, wasWorking = false, previewLock = false, quipIdx = 0;
  let customSlots = { idle: '', working: '', done: '' };
  let companionChar = null;
  let ac = null, ro = null, observedComposer = null, observedShell = null;
  let sleepTimer = 0, doneTimer = 0, bubbleTimer = 0, previewTimer = 0, posRaf = 0;
  let lastPosKey = '', dragState = null, cornerPos = null, justDragged = false;
  let accentOverride = null;
  const preloadedPacks = new Set();

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

  function tr(key, fallback) {
    if (typeof AGY.t === 'function') {
      const val = AGY.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }

  function getLocalizedQuips() {
    if (preset === 'builder' && companionChar && AGY.mod.charBuilder && typeof AGY.mod.charBuilder.parseCustomQuips === 'function') {
      const custom = AGY.mod.charBuilder.parseCustomQuips(companionChar.customQuips);
      if (custom.length > 0) return custom;
    }
    if (AGY.mod.i18n && typeof AGY.mod.i18n.getQuips === 'function') {
      const list = AGY.mod.i18n.getQuips();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    return QUIPS;
  }

  function getLocalizedDoneQuips() {
    if (AGY.mod.i18n && typeof AGY.mod.i18n.getDoneQuips === 'function') {
      const list = AGY.mod.i18n.getDoneQuips();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    return DONE_QUIPS;
  }

  function refreshLocalizedAttrs(root) {
    if (!root) return;
    const ariaLabel = tr('comp.ariaLabel', 'Agent companion');
    const hideLabel = tr('comp.hide', 'Hide companion');
    const stage = root.querySelector('.agy-pet-stage');
    if (stage) {
      stage.setAttribute('aria-label', ariaLabel);
      const img = stage.querySelector('img.agy-pet-sprite');
      if (img) img.alt = ariaLabel;
    }
    const closeBtn = root.querySelector('.agy-pet-close');
    if (closeBtn) {
      closeBtn.setAttribute('aria-label', hideLabel);
      closeBtn.title = hideLabel;
    }
  }

  function loadCornerPos() {
    try {
      const obj = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (obj && Number.isFinite(obj.x) && Number.isFinite(obj.y)) return { x: obj.x, y: obj.y };
    } catch (e) {}
    return null;
  }

  function saveCornerPos(pos) {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })); } catch (e) {}
  }

  function resolveMediaUrl(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    if (s.startsWith('data:') || s.startsWith('http://') || s.startsWith('https://')) return s;
    const api = window.__AGY_MEDIA_API__;
    return (api && api.baseUrl && api.token)
      ? `${api.baseUrl}/media/${encodeURIComponent(s)}?t=${encodeURIComponent(api.token)}`
      : '';
  }

  function resolveAssetUrl(relPath) {
    const clean = String(relPath || '').trim().replace(/^\/+/, '');
    if (!clean || clean.includes('..') || clean.includes('://')) return '';
    if (typeof AGY.resolveAssetUrl === 'function') {
      const resolved = AGY.resolveAssetUrl(clean);
      if (resolved) return resolved;
    }
    const api = window.__AGY_MEDIA_API__;
    return (api && api.baseUrl && api.token)
      ? `${api.baseUrl}/assets/${clean}?t=${encodeURIComponent(api.token)}`
      : '';
  }

  function getPoseForMode(m) {
    if (m === 'working') return 'working';
    if (m === 'done' || m === 'poke') return 'done';
    if (m === 'sleeping') return 'sleeping';
    return 'idle';
  }

  function preloadIllustratedPack(packName) {
    if (!isIllustratedPack(packName) || typeof Image === 'undefined') return;
    const idleUrl = resolveAssetUrl(`companions/${packName}/idle.webp`);
    if (!idleUrl || preloadedPacks.has(idleUrl)) return;
    preloadedPacks.add(idleUrl);
    for (let i = 0; i < PACK_POSES.length; i++) {
      const url = resolveAssetUrl(`companions/${packName}/${PACK_POSES[i]}.webp`);
      if (url) {
        const pre = new Image();
        pre.decoding = 'async';
        pre.src = url;
      }
    }
  }

  /* Shared Anime Chibi Cel-Shaded expression & sparkle layers for built-in 128x128 SVG presets */
  function buildPresetExpressions(opts) {
    const ink = opts.faceInk || '#241934';
    const outline = opts.outline || '#241934';
    const iris = opts.iris || 'var(--agy-pet-primary)';
    const eyeBase = opts.onDarkFace ? '#1e293b' : '#241934';
    const lash = opts.onDarkFace ? iris : '#241934';

    const eyePair = (lx, rx, cy) => ''
      + `<ellipse cx="${lx}" cy="${cy}" rx="7.2" ry="8.8" fill="${eyeBase}"/>`
      + `<path d="M${lx - 5.6} ${cy + 2.2} A6.2 6.6 0 0 0 ${lx + 5.6} ${cy + 2.2} Q${lx} ${cy + 5.4} ${lx - 5.6} ${cy + 2.2} Z" fill="${iris}" opacity="0.94"/>`
      + `<path d="M${lx - 8.2} ${cy - 3.6} Q${lx} ${cy - 10.6} ${lx + 8.2} ${cy - 3.6}" fill="none" stroke="${lash}" stroke-width="2.9" stroke-linecap="round"/>`
      + `<circle cx="${lx + 2.4}" cy="${cy - 3.2}" r="2.7" fill="#ffffff"/>`
      + `<circle cx="${lx - 2.6}" cy="${cy + 3.4}" r="1.25" fill="#ffffff" opacity="0.92"/>`
      + `<ellipse cx="${rx}" cy="${cy}" rx="7.2" ry="8.8" fill="${eyeBase}"/>`
      + `<path d="M${rx - 5.6} ${cy + 2.2} A6.2 6.6 0 0 0 ${rx + 5.6} ${cy + 2.2} Q${rx} ${cy + 5.4} ${rx - 5.6} ${cy + 2.2} Z" fill="${iris}" opacity="0.94"/>`
      + `<path d="M${rx - 8.2} ${cy - 3.6} Q${rx} ${cy - 10.6} ${rx + 8.2} ${cy - 3.6}" fill="none" stroke="${lash}" stroke-width="2.9" stroke-linecap="round"/>`
      + `<circle cx="${rx + 2.4}" cy="${cy - 3.2}" r="2.7" fill="#ffffff"/>`
      + `<circle cx="${rx - 2.6}" cy="${cy + 3.4}" r="1.25" fill="#ffffff" opacity="0.92"/>`;

    const defMouth = opts.mouth === 'cat'
      ? `<polygon points="61.6,61.8 66.4,61.8 64,64.4" fill="#fb7185"/>`
        + `<path d="M55.5 66.2 Q59.7 71.2 64 66.4 Q68.3 71.2 72.5 66.2" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
      : opts.mouth === 'fang'
        ? `<path d="M56.5 66.5 Q64 71.5 71.5 65" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`
          + `<polygon points="68,66.6 70.2,65.5 69.8,69" fill="#ffffff"/>`
        : `<path d="M56.5 65.8 Q64 71.8 71.5 65.8" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round"/>`;

    const defExpr = `<g class="agy-expr-default"><g class="agy-pet-eyes">${eyePair(48, 80, 54.5)}</g>${defMouth}</g>`;

    const workExpr = `<g class="agy-expr-working">`
      + `<path d="M40 43.5 L55.5 46.8" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`
      + `<path d="M88 43.5 L72.5 46.8" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`
      + eyePair(48.5, 79.5, 55)
      + `<path d="M59 67.5 Q64 65.5 69 67.5" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`
      + `<path d="M95 36 C95 36 101 44.5 101 48.2 A6 6 0 0 1 89 48.2 C89 44.5 95 36 95 36 Z" fill="#7dd3fc" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>`
      + `<circle cx="93.2" cy="46.8" r="1.5" fill="#ffffff"/>`
      + `</g>`;

    const doneExpr = `<g class="agy-expr-done">`
      + `<path d="M39.5 56.5 Q48 45 56.5 56.5" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`
      + `<path d="M71.5 56.5 Q80 45 88.5 56.5" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`
      + `<path d="M55.5 64 H72.5 Q72.5 75.5 64 75.5 Q55.5 75.5 55.5 64 Z" fill="#4c1d3d" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`
      + `<path d="M58.8 71.8 Q64 67.8 69.2 71.8 Q64 74.8 58.8 71.8 Z" fill="#fb7185"/>`
      + `</g>`;

    const sleepExpr = `<g class="agy-expr-sleeping">`
      + `<path d="M40.5 54 Q48 61.2 55.5 54" fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`
      + `<path d="M72.5 54 Q80 61.2 87.5 54" fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`
      + `<ellipse cx="64" cy="67.5" rx="3.2" ry="2.4" fill="#fb7185" stroke="${ink}" stroke-width="2"/>`
      + `<g class="agy-pet-sleep-bubble">`
      + `<circle cx="77" cy="66" r="8" fill="rgba(186,230,253,0.78)" stroke="${outline}" stroke-width="2.4"/>`
      + `<path d="M73.5 62.5 Q76 60 79.5 61.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>`
      + `</g>`
      + `</g>`;

    const pokeExpr = `<g class="agy-expr-poke">`
      + `<path d="M41 48 L54 55 L41 62" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<path d="M87 48 L74 55 L87 62" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<path d="M56 68 Q60 64.5 64 68 Q68 71.5 72 68" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`
      + `<path d="M33 67 L36 62.5 M37.5 67 L40.5 62.5 M42 67 L45 62.5" stroke="#fb7185" stroke-width="2" stroke-linecap="round"/>`
      + `<path d="M83 67 L86 62.5 M87.5 67 L90.5 62.5 M92 67 L95 62.5" stroke="#fb7185" stroke-width="2" stroke-linecap="round"/>`
      + `</g>`;

    const sparkles = `<g class="agy-pet-sparkles">`
      + `<path d="M18 14 L20.4 20.6 L27 23 L20.4 25.4 L18 32 L15.6 25.4 L9 23 L15.6 20.6 Z" fill="#fbbf24" stroke="${outline}" stroke-width="1.8" stroke-linejoin="round"/>`
      + `<path d="M110 12 L112.2 18.2 L118.4 20.4 L112.2 22.6 L110 28.8 L107.8 22.6 L101.6 20.4 L107.8 18.2 Z" fill="#fbbf24" stroke="${outline}" stroke-width="1.8" stroke-linejoin="round"/>`
      + `<circle cx="14" cy="40" r="2.8" fill="#fef08a" stroke="${outline}" stroke-width="1.4"/>`
      + `<circle cx="115" cy="39" r="2.4" fill="var(--agy-pet-secondary)" stroke="${outline}" stroke-width="1.4"/>`
      + `</g>`;

    return { exprs: defExpr + workExpr + doneExpr + sleepExpr + pokeExpr, sparkles };
  }

  function getSvgMarkup(name) {
    const sw = 'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"';
    const blush = ''
      + `<ellipse cx="38" cy="65" rx="8.5" ry="4.4" fill="#fb7185" opacity="0.34"/>`
      + `<ellipse cx="38" cy="65" rx="5.2" ry="2.4" fill="#fb7185" opacity="0.54"/>`
      + `<ellipse cx="90" cy="65" rx="8.5" ry="4.4" fill="#fb7185" opacity="0.34"/>`
      + `<ellipse cx="90" cy="65" rx="5.2" ry="2.4" fill="#fb7185" opacity="0.54"/>`;

    if (name === 'cyber_fox') {
      const ink = '#241934';
      const { exprs, sparkles } = buildPresetExpressions({ faceInk: ink, outline: ink, iris: 'var(--agy-pet-primary)', mouth: 'fang' });
      return `<svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true">`
        + `<ellipse class="agy-pet-shadow" cx="64" cy="118" rx="28" ry="5.2" fill="rgba(18,12,34,0.24)"/>`
        + `<g class="agy-pet-body">`
        + `<g class="agy-pet-tail">`
        + `<path d="M82 96 C106 94 120 75 113 55 C107 49 97 55 95 62 C91 71 86 78 78 83 Z" fill="#fdba74" stroke="${ink}" ${sw}/>`
        + `<path d="M104 54 C112 54 115 62 111 71 C106 67 101 66 96 68 C97 60 100 55 104 54 Z" fill="#fffaf2"/>`
        + `</g>`
        + `<g class="agy-pet-ears">`
        + `<path d="M31 44 C24 25 27 10 36 9 C45 11 52 22 53 32 Z" fill="#fdba74" stroke="${ink}" ${sw}/>`
        + `<path d="M34 38 C31 26 32 18 37 16 C42 18 46 25 47 32 Z" fill="#fda4af" opacity="0.86"/>`
        + `<path d="M97 44 C104 25 101 10 92 9 C83 11 76 22 75 32 Z" fill="#fdba74" stroke="${ink}" ${sw}/>`
        + `<path d="M94 38 C97 26 96 18 91 16 C86 18 82 25 81 32 Z" fill="#fda4af" opacity="0.86"/>`
        + `</g>`
        + `<ellipse cx="52" cy="111" rx="9.5" ry="5.4" fill="#fff3e0" stroke="${ink}" ${sw}/>`
        + `<ellipse cx="76" cy="111" rx="9.5" ry="5.4" fill="#fff3e0" stroke="${ink}" ${sw}/>`
        + `<path d="M44 80 C39 94 42 108 52 109 L76 109 C86 108 89 94 84 80 Z" fill="#e11d48" stroke="${ink}" ${sw}/>`
        + `<path d="M52 81 L64 98 L76 81 Z" fill="#fffaf2" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`
        + `<circle cx="64" cy="90" r="4" fill="#fbbf24" stroke="${ink}" stroke-width="2.3"/>`
        + `<path d="M64 24 C85 24 98 35 99 52 L106 59 L97 65 C93 76 82 82 64 82 C46 82 35 76 31 65 L22 59 L29 52 C30 35 43 24 64 24 Z" fill="#ffedd5" stroke="${ink}" ${sw}/>`
        + `<path d="M32 61 Q48 72 64 68 Q80 72 96 61 C91 75 79 80 64 80 C49 80 37 75 32 61 Z" fill="#fffdf9"/>`
        + `<path d="M64 30 L68.5 36.5 L64 41.5 L59.5 36.5 Z" fill="var(--agy-pet-secondary)" stroke="${ink}" stroke-width="2"/>`
        + `<path d="M43 34 Q51 29 59 32" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>`
        + `<path d="M69 32 Q77 29 85 34" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.72"/>`
        + blush + exprs
        + `<g class="agy-pet-paws">`
        + `<g class="agy-pet-paw-l"><ellipse cx="42" cy="91" rx="7.2" ry="6.2" fill="#fff3e0" stroke="${ink}" stroke-width="3"/><circle cx="42" cy="92.2" r="2.1" fill="#fda4af"/></g>`
        + `<g class="agy-pet-paw-r"><ellipse cx="86" cy="91" rx="7.2" ry="6.2" fill="#fff3e0" stroke="${ink}" stroke-width="3"/><circle cx="86" cy="92.2" r="2.1" fill="#fda4af"/></g>`
        + `</g>`
        + `<g class="agy-pet-acc">`
        + `<path d="M87 29 L74 20 C71 25 72 33 78 36 Z" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`
        + `<path d="M90 30 L104 22 C106 28 104 36 97 38 Z" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`
        + `<circle cx="88.5" cy="30" r="4.5" fill="#fffaf2" stroke="${ink}" stroke-width="2.5"/>`
        + `</g>`
        + sparkles + `</g></svg>`;
    }

    if (name === 'cosmic_wisp') {
      const ink = '#0c1022';
      const { exprs, sparkles } = buildPresetExpressions({ faceInk: '#241934', outline: ink, iris: 'var(--agy-pet-primary)', mouth: 'smile' });
      return `<svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true">`
        + `<ellipse class="agy-pet-shadow" cx="64" cy="118" rx="26" ry="5" fill="rgba(18,12,34,0.24)"/>`
        + `<g class="agy-pet-body">`
        + `<g class="agy-pet-tail">`
        + `<circle cx="105" cy="86" r="5.5" fill="var(--agy-pet-secondary)" stroke="${ink}" stroke-width="2.6"/>`
        + `<circle cx="103.5" cy="84.5" r="1.8" fill="#ffffff"/>`
        + `<circle cx="113" cy="72" r="3.4" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="2.2"/>`
        + `</g>`
        + `<g class="agy-pet-ears">`
        + `<path d="M62 24 Q58 13 69 14 Q65 19 68 24" fill="#312e81" stroke="${ink}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`
        + `</g>`
        + `<ellipse class="agy-pet-ring" cx="64" cy="64" rx="46" ry="15" fill="none" stroke="var(--agy-pet-secondary)" stroke-width="3.2" opacity="0.82"/>`
        + `<path d="M64 24 C86 24 98 37 99 58 L99 107 Q90 99 82 108 Q73 115 64 106 Q55 115 46 108 Q38 99 29 107 L29 58 C30 37 42 24 64 24 Z" fill="#312e81" stroke="${ink}" ${sw}/>`
        + `<path d="M36 42 C36 30 48 27 64 27 C80 27 92 30 92 42 C94 64 86 78 64 78 C42 78 34 64 36 42 Z" fill="#f5f0ff" stroke="${ink}" stroke-width="2.6"/>`
        + `<path d="M38 64 C44 73 53 77 64 77 C75 77 84 73 90 64 C83 70 74 73 64 73 C54 73 45 70 38 64 Z" fill="#dcd3f6" opacity="0.72"/>`
        + `<path d="M39 79 Q64 91 89 79 L85 87 Q64 97 43 87 Z" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`
        + `<path d="M64 82 L66.5 87.2 L72 88 L68 91.8 L69 97 L64 94.3 L59 97 L60 91.8 L56 88 L61.5 87.2 Z" fill="#fbbf24" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`
        + `<path d="M44 34 Q52 29 60 32" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85"/>`
        + blush + exprs
        + `<g class="agy-pet-paws">`
        + `<g class="agy-pet-paw-l"><ellipse cx="42" cy="91" rx="7" ry="5.8" fill="#f5f0ff" stroke="${ink}" stroke-width="2.8"/></g>`
        + `<g class="agy-pet-paw-r"><ellipse cx="86" cy="91" rx="7" ry="5.8" fill="#f5f0ff" stroke="${ink}" stroke-width="2.8"/></g>`
        + `</g>`
        + `<g class="agy-pet-acc">`
        + `<ellipse cx="64" cy="13" rx="20" ry="5.4" fill="none" stroke="${ink}" stroke-width="6"/>`
        + `<ellipse cx="64" cy="13" rx="20" ry="5.4" fill="none" stroke="var(--agy-pet-primary)" stroke-width="3"/>`
        + `</g>`
        + sparkles + `</g></svg>`;
    }

    /* Default: astro_cat — Adorable Cel-Shaded Space Explorer Chibi Cat */
    const ink = '#241934';
    const { exprs, sparkles } = buildPresetExpressions({ faceInk: ink, outline: ink, iris: 'var(--agy-pet-secondary)', mouth: 'cat' });
    return `<svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true">`
      + `<ellipse class="agy-pet-shadow" cx="64" cy="118" rx="28" ry="5.2" fill="rgba(18,12,34,0.24)"/>`
      + `<g class="agy-pet-body">`
      + `<g class="agy-pet-tail">`
      + `<path d="M84 95 C102 93 114 78 109 63 C106 56 97 59 99 66 C102 75 95 84 82 86 Z" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<path d="M107 62 C105 58 99 60 100 65 C101 68 105 70 108 69 C110 66 109 63 107 62 Z" fill="var(--agy-pet-primary)"/>`
      + `</g>`
      + `<g class="agy-pet-ears">`
      + `<path d="M31 44 C26 28 28 13 36 11 C44 12 51 22 52 31 Z" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<path d="M34 38 C32 27 33 19 37 17 C42 18 46 25 47 32 Z" fill="#fda4af" opacity="0.86"/>`
      + `<path d="M97 44 C102 28 100 13 92 11 C84 12 77 22 76 31 Z" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<path d="M94 38 C96 27 95 19 91 17 C86 18 82 25 81 32 Z" fill="#fda4af" opacity="0.86"/>`
      + `</g>`
      + `<ellipse cx="52" cy="111" rx="9.5" ry="5.4" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<ellipse cx="76" cy="111" rx="9.5" ry="5.4" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<path d="M44 80 C39 94 42 108 52 109 L76 109 C86 108 89 94 84 80 Z" fill="#312e81" stroke="${ink}" ${sw}/>`
      + `<ellipse cx="64" cy="97" rx="11" ry="8" fill="#e0e7ff" opacity="0.92"/>`
      + `<path d="M44 82 Q64 91 84 82" fill="none" stroke="var(--agy-pet-primary)" stroke-width="4.5" stroke-linecap="round"/>`
      + `<circle cx="64" cy="87" r="4.2" fill="#fbbf24" stroke="${ink}" stroke-width="2.3"/>`
      + `<circle cx="62.8" cy="85.8" r="1.2" fill="#ffffff"/>`
      + `<path d="M64 24 C85 24 98 35 100 54 C102 69 92 81 64 82 C36 81 26 69 28 54 C30 35 43 24 64 24 Z" fill="#fff8ef" stroke="${ink}" ${sw}/>`
      + `<path d="M31 64 C36 75 48 80 64 80 C80 80 92 75 97 64 C90 72 78 76 64 76 C50 76 38 72 31 64 Z" fill="#e6d7d9" opacity="0.72"/>`
      + `<path d="M46 27 Q54 37 59 29 Q64 38 70 29 Q75 37 82 27" fill="none" stroke="#d8c8cf" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<path d="M43 34 Q51 29 59 32" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>`
      + `<path d="M69 32 Q77 29 85 34" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.82"/>`
      + blush + exprs
      + `<g class="agy-pet-paws">`
      + `<g class="agy-pet-paw-l"><ellipse cx="42" cy="91" rx="7.2" ry="6.2" fill="#fff8ef" stroke="${ink}" stroke-width="3"/><circle cx="42" cy="92.2" r="2.1" fill="#fda4af"/></g>`
      + `<g class="agy-pet-paw-r"><ellipse cx="86" cy="91" rx="7.2" ry="6.2" fill="#fff8ef" stroke="${ink}" stroke-width="3"/><circle cx="86" cy="92.2" r="2.1" fill="#fda4af"/></g>`
      + `</g>`
      + `<g class="agy-pet-acc">`
      + `<path d="M24 54 C24 18 104 18 104 54" fill="none" stroke="${ink}" stroke-width="7.2" stroke-linecap="round"/>`
      + `<path d="M24 54 C24 18 104 18 104 54" fill="none" stroke="var(--agy-pet-primary)" stroke-width="3.4" stroke-linecap="round"/>`
      + `<rect x="17" y="45" width="12" height="22" rx="6" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="3"/>`
      + `<rect x="99" y="45" width="12" height="22" rx="6" fill="var(--agy-pet-primary)" stroke="${ink}" stroke-width="3"/>`
      + `<circle cx="23" cy="52" r="2" fill="#ffffff" opacity="0.85"/>`
      + `<circle cx="105" cy="52" r="2" fill="#ffffff" opacity="0.85"/>`
      + `</g>`
      + sparkles + `</g></svg>`;
  }

  function ensureStyle(theme) {
    const root = document.head || document.documentElement;
    if (!root) return;
    let el = document.getElementById(STYLE_ID);
    if (!el) { el = document.createElement('style'); el.id = STYLE_ID; root.appendChild(el); }
    const t = theme || {};
    const primary = (accentOverride && accentOverride.primary) || t.primary || '#fbbf24';
    const secondary = (accentOverride && accentOverride.secondary) || t.secondary || '#38bdf8';
    const modalBg = t.modalBg || 'rgba(11, 15, 25, 0.96)';
    const borderColor = t.borderColor || 'rgba(56, 189, 248, 0.36)';
    const textColor = t.uiTextColor || t.textColor || '#f1f5f9';

    el.textContent = `
      #${ROOT_ID} { --agy-pet-primary:${primary}; --agy-pet-secondary:${secondary}; --agy-pet-size:${getRenderedSize()}px; position:fixed; top:0; left:0; z-index:44; width:var(--agy-pet-size); height:var(--agy-pet-size); user-select:none; touch-action:none; pointer-events:auto; will-change:transform; }
      #${ROOT_ID}[data-pixel="1"] svg, #${ROOT_ID}[data-pixel="1"] .agy-pet-sprite { image-rendering:pixelated; shape-rendering:crispEdges; }
      #${ROOT_ID} .agy-pet-stage { position:relative; width:100%; height:100%; cursor:pointer; border:0; padding:0; background:transparent; display:block; }
      #${ROOT_ID} .agy-pet-stage:focus-visible { outline:2px solid var(--agy-pet-primary); outline-offset:2px; border-radius:12px; }
      #${ROOT_ID} .agy-pet-sprite { width:100%; height:100%; object-fit:contain; display:block; pointer-events:none; transform-origin:50% 92%; will-change:transform; }
      #${ROOT_ID} .agy-pet-close { position:absolute; top:-6px; right:-6px; width:18px; height:18px; border-radius:999px; border:1px solid ${borderColor}; background:${modalBg}; color:${textColor}; font-size:12px; line-height:1; display:flex; align-items:center; justify-content:center; cursor:pointer; opacity:0; transition:opacity 0.15s ease; z-index:3; }
      #${ROOT_ID}:hover .agy-pet-close, #${ROOT_ID}:focus-within .agy-pet-close { opacity:0.92; }
      #${ROOT_ID} .agy-pet-bubble { position:absolute; bottom:calc(100% + 6px); right:0; max-width:210px; padding:6px 10px; border-radius:10px; border:1px solid ${borderColor}; background:${modalBg}; color:${textColor}; font-size:11.5px; line-height:1.3; white-space:nowrap; pointer-events:none; opacity:0; transform:translate3d(0,4px,0); transition:opacity 0.18s ease, transform 0.18s ease; }
      #${ROOT_ID} .agy-pet-bubble[data-open="1"] { opacity:1; transform:translate3d(0,0,0); }
      #${ROOT_ID} .agy-pet-zzz { position:absolute; top:-12px; right:4px; font-size:11px; font-weight:700; color:var(--agy-pet-secondary); pointer-events:none; opacity:0; }
      #${ROOT_ID}[data-mode="sleeping"] .agy-pet-zzz { opacity:0.9; }

      #${ROOT_ID} .agy-pet-body { transform-box:fill-box; transform-origin:50% 96%; }
      #${ROOT_ID} .agy-pet-shadow { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-eyes { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-ears { transform-box:fill-box; transform-origin:50% 85%; }
      #${ROOT_ID} .agy-pet-tail { transform-box:fill-box; transform-origin:15% 75%; }
      #${ROOT_ID} .agy-pet-paws { transform-box:fill-box; transform-origin:50% 25%; }
      #${ROOT_ID} .agy-pet-paw-l, #${ROOT_ID} .agy-pet-paw-r { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-acc { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-ring { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-sparkles { transform-box:fill-box; transform-origin:center; }
      #${ROOT_ID} .agy-pet-sleep-bubble { transform-box:fill-box; transform-origin:20% 80%; }

      #${ROOT_ID} .agy-expr-working,
      #${ROOT_ID} .agy-expr-done,
      #${ROOT_ID} .agy-expr-sleeping,
      #${ROOT_ID} .agy-expr-poke,
      #${ROOT_ID} .agy-pet-sparkles { opacity:0; pointer-events:none; }
      #${ROOT_ID}[data-mode="working"] .agy-expr-default,
      #${ROOT_ID}[data-mode="done"] .agy-expr-default,
      #${ROOT_ID}[data-mode="sleeping"] .agy-expr-default,
      #${ROOT_ID}[data-mode="poke"] .agy-expr-default { opacity:0; }
      #${ROOT_ID}[data-mode="working"] .agy-expr-working,
      #${ROOT_ID}[data-mode="done"] .agy-expr-done,
      #${ROOT_ID}[data-mode="sleeping"] .agy-expr-sleeping,
      #${ROOT_ID}[data-mode="poke"] .agy-expr-poke,
      #${ROOT_ID}[data-mode="done"] .agy-pet-sparkles { opacity:1; }

      @media (prefers-reduced-motion: no-preference) {
        #${ROOT_ID}[data-mode="idle"] .agy-pet-body,
        #${ROOT_ID}[data-mode="idle"] img.agy-pet-sprite { animation:agyPetBreathe 3.4s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="idle"] .agy-pet-eyes { animation:agyPetBlink 4.6s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="idle"] .agy-pet-ears { animation:agyPetEarTwitch 5.2s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="idle"] .agy-pet-tail { animation:agyPetTailIdle 3.4s ease-in-out infinite alternate; }

        #${ROOT_ID}[data-mode="working"] .agy-pet-body,
        #${ROOT_ID}[data-mode="working"] img.agy-pet-sprite { animation:agyPetWorkSquash 0.92s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-paws { animation:agyPetPawsBob 0.46s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-paw-l { animation:agyPetPawTapL 0.34s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-paw-r { animation:agyPetPawTapR 0.34s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-tail { animation:agyPetTailWork 0.42s ease-in-out infinite alternate; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-ring { animation:agyPetRing 2.2s linear infinite; }
        #${ROOT_ID}[data-mode="working"] .agy-pet-acc { animation:agyPetAccBob 0.92s ease-in-out infinite; }

        #${ROOT_ID}[data-mode="done"] .agy-pet-body,
        #${ROOT_ID}[data-mode="done"] img.agy-pet-sprite,
        #${ROOT_ID}[data-mode="poke"] .agy-pet-body,
        #${ROOT_ID}[data-mode="poke"] img.agy-pet-sprite { animation:agyPetDisneyHop 0.68s cubic-bezier(0.28,0.84,0.42,1) 2; }
        #${ROOT_ID}[data-mode="done"] .agy-pet-shadow,
        #${ROOT_ID}[data-mode="poke"] .agy-pet-shadow { animation:agyPetShadowHop 0.68s cubic-bezier(0.28,0.84,0.42,1) 2; }
        #${ROOT_ID}[data-mode="done"] .agy-pet-paws,
        #${ROOT_ID}[data-mode="poke"] .agy-pet-paws { animation:agyPetPawsCheer 0.68s ease-out 2; }
        #${ROOT_ID}[data-mode="done"] .agy-pet-acc,
        #${ROOT_ID}[data-mode="poke"] .agy-pet-acc { animation:agyPetAccPop 0.68s ease-out 2; }
        #${ROOT_ID}[data-mode="done"] .agy-pet-sparkles { animation:agyPetSparkleTwinkle 0.85s ease-in-out infinite; }

        #${ROOT_ID}[data-mode="sleeping"] .agy-pet-body,
        #${ROOT_ID}[data-mode="sleeping"] img.agy-pet-sprite { animation:agyPetSleepBreathe 4.2s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="sleeping"] .agy-pet-sleep-bubble { animation:agyPetBubblePulse 3.2s ease-in-out infinite; }
        #${ROOT_ID}[data-mode="sleeping"] .agy-pet-zzz { animation:agyPetZzz 2.6s ease-in-out infinite; }

        #${ROOT_ID}[data-pixel="1"][data-mode="idle"] .agy-pet-body { animation:agyPetPixelIdle 1.2s steps(2, end) infinite; }
        #${ROOT_ID}[data-pixel="1"][data-mode="idle"] .agy-pet-eyes { animation:agyPetPixelBlink 4.6s steps(1, end) infinite; }
        #${ROOT_ID}[data-pixel="1"][data-mode="working"] .agy-pet-body { animation:agyPetPixelWork 0.56s steps(2, end) infinite; }
        #${ROOT_ID}[data-pixel="1"][data-mode="done"] .agy-pet-body,
        #${ROOT_ID}[data-pixel="1"][data-mode="poke"] .agy-pet-body { animation:agyPetPixelHop 0.64s steps(4, end) 2; }
        #${ROOT_ID}[data-pixel="1"][data-mode="done"] .agy-pet-shadow,
        #${ROOT_ID}[data-pixel="1"][data-mode="poke"] .agy-pet-shadow { animation:none; }
        #${ROOT_ID}[data-pixel="1"][data-mode="done"] .agy-pet-sparkles { animation:agyPetPixelSparkle 0.8s steps(2, end) infinite; }
        #${ROOT_ID}[data-pixel="1"][data-mode="sleeping"] .agy-pet-body { animation:agyPetPixelSleep 1.8s steps(2, end) infinite; }
        #${ROOT_ID}[data-pixel="1"][data-mode="sleeping"] .agy-pet-sleep-bubble { animation:agyPetPixelBubble 2.8s steps(2, end) infinite; }
      }

      @keyframes agyPetPixelIdle { 0%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-2px,0);} 100%{transform:translate3d(0,0,0);} }
      @keyframes agyPetPixelBlink { 0%,92%,100%{opacity:1;} 95%{opacity:0.15;} }
      @keyframes agyPetPixelWork { 0%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-4px,0);} 100%{transform:translate3d(0,0,0);} }
      @keyframes agyPetPixelHop { 0%{transform:translate3d(0,0,0);} 25%{transform:translate3d(0,-6px,0);} 50%{transform:translate3d(0,-10px,0);} 75%{transform:translate3d(0,-4px,0);} 100%{transform:translate3d(0,0,0);} }
      @keyframes agyPetPixelSleep { 0%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,2px,0);} 100%{transform:translate3d(0,0,0);} }
      @keyframes agyPetPixelBubble { 0%{transform:translate3d(0,0,0);opacity:0.75;} 50%{transform:translate3d(0,-1px,0);opacity:1;} 100%{transform:translate3d(0,0,0);opacity:0.75;} }
      @keyframes agyPetPixelSparkle { 0%{opacity:0.45;} 50%{opacity:1;} 100%{opacity:0.45;} }

      @keyframes agyPetBreathe { 0%,100%{transform:translate3d(0,0,0) scale(1,1);} 50%{transform:translate3d(0,-2px,0) scale(1.025,0.975);} }
      @keyframes agyPetBlink { 0%,91%,100%{transform:scaleY(1);} 95%{transform:scaleY(0.1);} }
      @keyframes agyPetEarTwitch { 0%,84%,100%{transform:rotate(0deg) scale(1,1);} 89%{transform:rotate(-3.5deg) scale(1.03,0.97);} 94%{transform:rotate(2deg) scale(0.99,1.02);} }
      @keyframes agyPetTailIdle { 0%{transform:rotate(-5deg);} 100%{transform:rotate(6deg);} }
      @keyframes agyPetWorkSquash { 0%,100%{transform:translate3d(0,0,0) scale(1,1);} 28%{transform:translate3d(0,1.5px,0) scale(1.05,0.95);} 62%{transform:translate3d(0,-3.5px,0) scale(0.97,1.04);} }
      @keyframes agyPetPawsBob { 0%,100%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-2px,0);} }
      @keyframes agyPetPawTapL { 0%,100%{transform:translate3d(0,0,0) rotate(0deg);} 50%{transform:translate3d(0,-3.5px,0) rotate(-10deg);} }
      @keyframes agyPetPawTapR { 0%,100%{transform:translate3d(0,-3.5px,0) rotate(10deg);} 50%{transform:translate3d(0,0,0) rotate(0deg);} }
      @keyframes agyPetTailWork { 0%{transform:rotate(-12deg);} 100%{transform:rotate(14deg);} }
      @keyframes agyPetRing { 0%{transform:rotate(0deg);} 100%{transform:rotate(360deg);} }
      @keyframes agyPetAccBob { 0%,100%{transform:translate3d(0,0,0) rotate(0deg);} 50%{transform:translate3d(0,-1.8px,0) rotate(3deg);} }
      @keyframes agyPetDisneyHop {
        0%{transform:translate3d(0,0,0) scale(1,1);}
        18%{transform:translate3d(0,2px,0) scale(1.10,0.90);}
        48%{transform:translate3d(0,-10px,0) scale(0.93,1.09);}
        76%{transform:translate3d(0,1px,0) scale(1.04,0.96);}
        100%{transform:translate3d(0,0,0) scale(1,1);}
      }
      @keyframes agyPetShadowHop { 0%,100%{transform:scale(1);opacity:1;} 18%{transform:scale(1.08);opacity:1;} 48%{transform:scale(0.76);opacity:0.52;} 76%{transform:scale(1.04);opacity:0.95;} }
      @keyframes agyPetPawsCheer { 0%,100%{transform:translate3d(0,0,0);} 45%{transform:translate3d(0,-5px,0) scale(1.05);} }
      @keyframes agyPetAccPop { 0%,100%{transform:translate3d(0,0,0) scale(1);} 48%{transform:translate3d(0,-2.5px,0) scale(1.08);} }
      @keyframes agyPetSparkleTwinkle { 0%,100%{transform:scale(0.86) rotate(0deg);opacity:0.75;} 50%{transform:scale(1.14) rotate(8deg);opacity:1;} }
      @keyframes agyPetSleepBreathe { 0%,100%{transform:translate3d(0,0,0) scale(1,1);} 50%{transform:translate3d(0,1px,0) scale(1.032,0.965);} }
      @keyframes agyPetBubblePulse { 0%,100%{transform:scale(0.68);opacity:0.72;} 50%{transform:scale(1.18);opacity:0.98;} }
      @keyframes agyPetZzz { 0%{transform:translate3d(0,2px,0);opacity:0.2;} 50%{transform:translate3d(3px,-5px,0);opacity:0.92;} 100%{transform:translate3d(6px,-11px,0);opacity:0;} }
    `;
  }

  function showBubble(text, ms) {
    if (!quipsOn || !text) return;
    const bubble = document.querySelector(`#${ROOT_ID} .agy-pet-bubble`);
    if (!bubble) return;
    bubble.textContent = text;
    bubble.dataset.open = '1';
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubbleTimer = 0; bubble.dataset.open = '0'; }, ms || POKE_MS);
  }

  function renderFallbackSvg(stage, svgKey) {
    const key = svgKey === 'cyber_fox' || svgKey === 'cosmic_wisp' ? svgKey : 'astro_cat';
    delete stage.dataset.packPreset;
    if (stage.dataset.svgKey !== key || !stage.querySelector('svg') || stage.querySelector('img.agy-pet-sprite')) {
      stage.dataset.svgKey = key;
      stage.innerHTML = getSvgMarkup(key);
    }
  }

  function renderVisual() {
    const stage = document.querySelector(`#${ROOT_ID} .agy-pet-stage`);
    if (!stage) return;

    if (isIllustratedPack(preset)) {
      preloadIllustratedPack(preset);
      const pose = getPoseForMode(mode);
      const url = resolveAssetUrl(`companions/${preset}/${pose}.webp`);
      const fallbackKey = getPackFallbackSvg(preset);
      if (!url) {
        renderFallbackSvg(stage, fallbackKey);
        return;
      }
      let img = stage.dataset.packPreset === preset ? stage.querySelector('img.agy-pet-sprite') : null;
      if (!img) {
        stage.innerHTML = '';
        delete stage.dataset.svgKey;
        stage.dataset.packPreset = preset;
        img = document.createElement('img');
        img.className = 'agy-pet-sprite';
        img.draggable = false;
        img.decoding = 'async';
        img.alt = tr('comp.ariaLabel', 'Agent companion');
        const capturedPreset = preset;
        img.addEventListener('error', () => {
          if (preset === capturedPreset && stage.contains(img)) {
            renderFallbackSvg(stage, getPackFallbackSvg(capturedPreset));
          }
        });
        stage.appendChild(img);
      }
      if (img.dataset.src !== url) {
        img.dataset.src = url;
        img.src = url;
      }
      return;
    }

    if (isPixelPack(preset) && AGY.mod.pixelCompanions && typeof AGY.mod.pixelCompanions.renderPixelSvg === 'function') {
      delete stage.dataset.packPreset;
      const key = `pixel:${preset}`;
      if (stage.dataset.svgKey !== key || !stage.querySelector('svg') || stage.querySelector('img.agy-pet-sprite')) {
        stage.dataset.svgKey = key;
        stage.innerHTML = AGY.mod.pixelCompanions.renderPixelSvg(preset);
      }
      return;
    }

    if (preset === 'builder' && AGY.mod.charBuilder && typeof AGY.mod.charBuilder.renderSvg === 'function') {
      delete stage.dataset.packPreset;
      const key = `builder:${JSON.stringify(companionChar || {})}`;
      if (stage.dataset.svgKey !== key || !stage.querySelector('svg') || stage.querySelector('img.agy-pet-sprite')) {
        stage.dataset.svgKey = key;
        stage.innerHTML = AGY.mod.charBuilder.renderSvg(companionChar);
      }
      return;
    }

    if (preset === 'custom') {
      delete stage.dataset.packPreset;
      const slotName = mode === 'working' ? 'working' : (mode === 'done' || mode === 'poke') ? 'done' : 'idle';
      const url = resolveMediaUrl(customSlots[slotName]) || resolveMediaUrl(customSlots.idle);
      if (url) {
        let img = stage.querySelector('img.agy-pet-sprite');
        if (!img) {
          stage.innerHTML = '';
          delete stage.dataset.svgKey;
          img = document.createElement('img');
          img.className = 'agy-pet-sprite';
          img.draggable = false;
          img.decoding = 'async';
          img.alt = tr('comp.ariaLabel', 'Agent companion');
          img.addEventListener('error', () => {
            if (preset === 'custom' && stage.contains(img)) {
              renderFallbackSvg(stage, 'astro_cat');
            }
          });
          stage.appendChild(img);
        }
        if (img.dataset.src !== url) { img.dataset.src = url; img.src = url; }
        return;
      }
    }

    renderFallbackSvg(stage, preset);
  }

  function setMode(nextMode) {
    mode = nextMode;
    const root = document.getElementById(ROOT_ID);
    if (root) root.dataset.mode = nextMode;
    if (preset === 'custom' || isIllustratedPack(preset)) renderVisual();
  }

  function resetSleepTimer() {
    if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = 0; }
    if (!enabled || mode === 'working') return;
    sleepTimer = setTimeout(() => {
      sleepTimer = 0;
      if (enabled && !wasWorking && !previewLock) setMode('sleeping');
    }, SLEEP_MS);
  }

  function updatePosition() {
    posRaf = 0;
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
    const effSize = getRenderedSize();
    const maxX = Math.max(8, vw - effSize - 8), maxY = Math.max(8, vh - effSize - 8);
    let x = maxX - 14, y = Math.max(8, vh - effSize - 54);

    if (dock === 'composer') {
      const shell = document.querySelector('.agy-shell');
      if (ro && shell && observedShell !== shell) {
        try { if (observedShell) ro.unobserve(observedShell); ro.observe(shell); observedShell = shell; } catch (e) {}
      }
      const composer = document.querySelector('.surface-composer');
      if (composer) {
        if (ro && observedComposer !== composer) {
          try { if (observedComposer) ro.unobserve(observedComposer); ro.observe(composer); observedComposer = composer; } catch (e) {}
        }
        const r = composer.getBoundingClientRect();
        if (r.width > 40 && r.height > 10) {
          x = clamp(r.right - effSize - 18, 8, maxX);
          y = clamp(r.top - effSize + 10, 8, maxY);
        }
      }
    } else {
      if (!cornerPos) cornerPos = loadCornerPos() || { x, y };
      x = clamp(cornerPos.x, 8, maxX);
      y = clamp(cornerPos.y, 8, maxY);
      cornerPos = { x, y };
    }

    const key = `${Math.round(x)},${Math.round(y)}`;
    if (key !== lastPosKey) {
      lastPosKey = key;
      root.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }
  }

  function schedulePosition() {
    if (!posRaf && enabled) posRaf = requestAnimationFrame(updatePosition);
  }

  function mountRoot() {
    let root = document.getElementById(ROOT_ID);
    if (root) return root;
    if (!document.body) return null;

    ac = new AbortController();
    const sig = ac.signal;

    root = document.createElement('div');
    root.id = ROOT_ID;
    root.dataset.mode = mode;

    const bubble = document.createElement('div');
    bubble.className = 'agy-pet-bubble';
    bubble.setAttribute('role', 'status');
    bubble.setAttribute('aria-live', 'polite');

    const zzz = document.createElement('span');
    zzz.className = 'agy-pet-zzz';
    zzz.setAttribute('aria-hidden', 'true');
    zzz.textContent = 'Zzz';

    const stage = document.createElement('button');
    stage.type = 'button';
    stage.className = 'agy-pet-stage';
    stage.setAttribute('aria-label', tr('comp.ariaLabel', 'Agent companion'));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'agy-pet-close';
    const hideLabel = tr('comp.hide', 'Hide companion');
    closeBtn.setAttribute('aria-label', hideLabel);
    closeBtn.title = hideLabel;
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof AGY.applyTheme === 'function') AGY.applyTheme({ companionEnabled: false });
      else destroy();
    }, { signal: sig });

    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragState = {
        id: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false,
        baseX: cornerPos ? cornerPos.x : (window.innerWidth - size - 22),
        baseY: cornerPos ? cornerPos.y : (window.innerHeight - size - 54)
      };
      if (dock === 'corner' && stage.setPointerCapture) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      }
    }, { signal: sig });

    stage.addEventListener('pointermove', (e) => {
      if (!dragState || dragState.id !== e.pointerId || dock !== 'corner') return;
      const dx = e.clientX - dragState.startX, dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) > 5) dragState.moved = true;
      if (dragState.moved) {
        cornerPos = { x: dragState.baseX + dx, y: dragState.baseY + dy };
        updatePosition();
      }
    }, { signal: sig });

    stage.addEventListener('pointerup', (e) => {
      if (!dragState || dragState.id !== e.pointerId) return;
      justDragged = dragState.moved;
      dragState = null;
      if (justDragged && dock === 'corner' && cornerPos) saveCornerPos(cornerPos);
    }, { signal: sig });

    stage.addEventListener('pointercancel', () => { dragState = null; justDragged = false; }, { signal: sig });
    stage.addEventListener('click', () => {
      if (justDragged) { justDragged = false; return; }
      triggerPreview('poke');
    }, { signal: sig });

    root.appendChild(bubble); root.appendChild(zzz); root.appendChild(stage); root.appendChild(closeBtn);
    document.body.appendChild(root);

    window.addEventListener('resize', schedulePosition, { passive: true, signal: sig });
    if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver(schedulePosition);
    return root;
  }

  function notifyDomActivity() {
    const isWorking = Boolean(
      document.querySelector('[data-testid="input-cancel-button"], [data-testid="status-loading-spinner"]')
    );
    const composer = document.querySelector('.surface-composer');
    if (composer) {
      if (isWorking) composer.dataset.agyWorking = '1';
      else delete composer.dataset.agyWorking;
    }
    if (!enabled) { wasWorking = isWorking; return; }
    if (dock === 'composer') schedulePosition();
    if (previewLock) { wasWorking = isWorking; return; }

    if (isWorking) {
      if (doneTimer) { clearTimeout(doneTimer); doneTimer = 0; }
      if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = 0; }
      if (mode !== 'working') setMode('working');
    } else if (wasWorking) {
      setMode('done');
      const doneList = getLocalizedDoneQuips();
      showBubble(doneList[quipIdx++ % doneList.length], DONE_MS);
      if (doneTimer) clearTimeout(doneTimer);
      doneTimer = setTimeout(() => {
        doneTimer = 0;
        if (enabled && !wasWorking && !previewLock) { setMode('idle'); resetSleepTimer(); }
      }, DONE_MS);
    } else if (mode === 'working') {
      setMode('idle'); resetSleepTimer();
    } else if (!sleepTimer && mode === 'idle') {
      resetSleepTimer();
    }
    wasWorking = isWorking;
  }

  function triggerPreview(stateName) {
    if (!enabled || !document.getElementById(ROOT_ID)) return;
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = 0; }
    if (stateName === 'working') {
      previewLock = true; setMode('working'); showBubble(tr('comp.thinking', 'Thinking...'), 2400);
      previewTimer = setTimeout(() => { previewTimer = 0; previewLock = false; notifyDomActivity(); }, 3000);
    } else if (stateName === 'done') {
      previewLock = true; setMode('done');
      const doneList = getLocalizedDoneQuips();
      showBubble(doneList[quipIdx++ % doneList.length], DONE_MS);
      previewTimer = setTimeout(() => { previewTimer = 0; previewLock = false; setMode('idle'); resetSleepTimer(); }, DONE_MS);
    } else if (stateName === 'sleeping') {
      previewLock = true; setMode('sleeping');
      previewTimer = setTimeout(() => { previewTimer = 0; previewLock = false; notifyDomActivity(); }, 4000);
    } else if (stateName === 'idle') {
      previewLock = false; setMode('idle'); resetSleepTimer();
    } else if (stateName === 'poke') {
      previewLock = true; setMode('poke');
      const quipList = getLocalizedQuips();
      showBubble(quipList[quipIdx++ % quipList.length], POKE_MS);
      previewTimer = setTimeout(() => { previewTimer = 0; previewLock = false; setMode(wasWorking ? 'working' : 'idle'); resetSleepTimer(); }, 1350);
    }
  }

  function sync(st, theme) {
    const s = st || {};
    if (!s.companionEnabled) { destroy(); return; }

    enabled = true;
    preset = isValidPreset(s.companionPreset) ? s.companionPreset : 'astro_cat';
    dock = s.companionDock === 'corner' ? 'corner' : 'composer';
    size = clamp(parseInt(s.companionSize, 10) || DEFAULT_SIZE, 44, 128);
    quipsOn = s.companionQuips !== false;
    const rawCustom = s.companionCustom && typeof s.companionCustom === 'object' ? s.companionCustom : {};
    customSlots = { idle: String(rawCustom.idle || ''), working: String(rawCustom.working || ''), done: String(rawCustom.done || '') };
    companionChar = (AGY.mod.charBuilder && typeof AGY.mod.charBuilder.sanitizeChar === 'function')
      ? AGY.mod.charBuilder.sanitizeChar(s.companionChar)
      : (s.companionChar && typeof s.companionChar === 'object' ? s.companionChar : null);

    ensureStyle(theme);
    const root = mountRoot();
    if (!root) return;
    const pixelMode = isPixelPack(preset);
    if (pixelMode) root.dataset.pixel = '1';
    else delete root.dataset.pixel;
    root.style.setProperty('--agy-pet-size', `${getRenderedSize()}px`);
    refreshLocalizedAttrs(root);
    lastPosKey = '';
    renderVisual();
    updatePosition();
    notifyDomActivity();
  }

  function setAccent(accent) {
    if (!accent || typeof accent !== 'object') return;
    if (!accent.primary && !accent.secondary) return;
    accentOverride = {
      primary: accent.primary || (accentOverride && accentOverride.primary) || '',
      secondary: accent.secondary || (accentOverride && accentOverride.secondary) || ''
    };
    const root = document.getElementById(ROOT_ID);
    if (root && root.style) {
      if (accentOverride.primary) root.style.setProperty('--agy-pet-primary', accentOverride.primary);
      if (accentOverride.secondary) root.style.setProperty('--agy-pet-secondary', accentOverride.secondary);
    }
  }

  function getState() {
    return { enabled, mode, preset, dock };
  }

  function destroy() {
    enabled = false; mode = 'idle'; previewLock = false; dragState = null; justDragged = false;
    companionChar = null; accentOverride = null;
    observedComposer = null; observedShell = null; lastPosKey = '';
    if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = 0; }
    if (doneTimer) { clearTimeout(doneTimer); doneTimer = 0; }
    if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = 0; }
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = 0; }
    if (posRaf) { cancelAnimationFrame(posRaf); posRaf = 0; }
    if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
    if (ac) { try { ac.abort(); } catch (e) {} ac = null; }
    const root = document.getElementById(ROOT_ID); if (root) root.remove();
    const style = document.getElementById(STYLE_ID); if (style) style.remove();
  }

  AGY.mod.companion = { sync, notifyDomActivity, triggerPreview, setAccent, getState, destroy };
})();
