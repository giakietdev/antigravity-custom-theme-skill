(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const COLOR_RE = /^(#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\([^)]+\)|color\(\s*srgb\s+[^)]+\))$/i;
  const ACCENT_STYLE_ID = 'agy-accent-vars';
  const MODEL_TRIGGER_SELECTOR = 'button[data-testid="model-selector-trigger"]';

  const HOST_SYNTAX_VARS = [
    ['comment', '--syntax-comment'],
    ['punctuation', '--syntax-punctuation'],
    ['property', '--syntax-property'],
    ['deleted', '--syntax-deleted'],
    ['inserted', '--syntax-inserted'],
    ['tag', '--syntax-tag'],
    ['constant', '--syntax-constant'],
    ['number', '--syntax-number'],
    ['string', '--syntax-string'],
    ['attrName', '--syntax-attr-name'],
    ['builtin', '--syntax-builtin'],
    ['operator', '--syntax-operator'],
    ['variable', '--syntax-variable'],
    ['attrValue', '--syntax-attr-value'],
    ['keyword', '--syntax-keyword'],
    ['function', '--syntax-function'],
    ['className', '--syntax-class-name'],
    ['regex', '--syntax-regex']
  ];

  const MODEL_FAMILIES = [
    { family: 'claude', re: /\b(claude|opus|sonnet|haiku|anthropic)\b/i, primary: '#e07a5f', secondary: '#f59e0b' },
    { family: 'carbon', re: /\bcarbon\b/i, primary: '#8b5cf6', secondary: '#c084fc' },
    { family: 'neon', re: /\bneon\b/i, primary: '#38bdf8', secondary: '#22d3ee' },
    { family: 'helium', re: /\bhelium\b/i, primary: '#34d399', secondary: '#10b981' },
    { family: 'hydrogen', re: /\bhydrogen\b/i, primary: '#60a5fa', secondary: '#38bdf8' },
    { family: 'orchestrator', re: /\borchestrator\b/i, primary: '#fbbf24', secondary: '#38bdf8' },
    { family: 'gemini', re: /\bgemini\b/i, primary: '#4f8ef7', secondary: '#818cf8' },
    { family: 'gpt', re: /\b(gpt|o1|o3|o4|openai)\b/i, primary: '#10b981', secondary: '#2dd4bf' }
  ];

  let hostObserver = null;
  let hostTimer = 0;
  let lastHostFingerprint = '';
  let onHostChangeCb = null;

  let modelObserver = null;
  let modelTriggerEl = null;
  let modelAc = null;
  let currentAccentMode = 'theme';
  let currentThemeRef = null;
  let detectedModelLabel = '';
  let activeAccentState = null;
  let lastAccentCss = '';

  function pal() {
    return AGY.mod.palette || {};
  }

  function toRgb(c) {
    const p = pal();
    return typeof p.toRgbTuple === 'function' ? p.toRgbTuple(c) : [0, 0, 0];
  }

  function toHex(rgb) {
    const p = pal();
    if (typeof p.rgbToHex === 'function') return p.rgbToHex(rgb);
    const [r, g, b] = toRgb(rgb);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function toRgba(rgb, alpha) {
    const p = pal();
    if (typeof p.rgbaStr === 'function') return p.rgbaStr(rgb, alpha);
    const [r, g, b] = toRgb(rgb);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function toRgbStr(rgb) {
    const p = pal();
    if (typeof p.rgbStr === 'function') return p.rgbStr(rgb);
    const [r, g, b] = toRgb(rgb);
    return `${r}, ${g}, ${b}`;
  }

  function mix(a, b, t) {
    const p = pal();
    if (typeof p.mixRgb === 'function') return p.mixRgb(a, b, t);
    const k = Math.max(0, Math.min(1, t));
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k)
    ];
  }

  function lum(rgb) {
    const p = pal();
    if (typeof p.relLuminance === 'function') return p.relLuminance(rgb);
    const [r, g, b] = toRgb(rgb);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  function clampContrast(rgb, backgrounds, minRatio, preferDark) {
    const p = pal();
    if (typeof p.ensureContrast === 'function') {
      return p.ensureContrast(rgb, backgrounds, minRatio, preferDark);
    }
    return rgb;
  }

  function parseCssColor(val, bgRgb) {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || !COLOR_RE.test(trimmed)) return null;
    const p = pal();
    if (typeof p.toRgbaTuple === 'function') {
      const rgba = p.toRgbaTuple(trimmed);
      if (!rgba) return null;
      const alpha = rgba[3];
      if (!Number.isFinite(alpha) || alpha <= 0.01) return null;
      const rgb = [rgba[0], rgba[1], rgba[2]];
      if (alpha < 0.999 && Array.isArray(bgRgb) && bgRgb.length >= 3) {
        return mix(bgRgb, rgb, alpha);
      }
      return rgb;
    }
    return toRgb(trimmed);
  }

  function readCssVar(rootStyle, computed, name) {
    const inlineVal = rootStyle && typeof rootStyle.getPropertyValue === 'function'
      ? String(rootStyle.getPropertyValue(name) || '').trim()
      : '';
    if (inlineVal) return inlineVal;
    if (computed && typeof computed.getPropertyValue === 'function') {
      return String(computed.getPropertyValue(name) || '').trim();
    }
    return '';
  }

  function readRawHostTokens() {
    const root = document.documentElement;
    const body = document.body;
    const rootStyle = root && root.style ? root.style : null;
    let computed = null;
    if (root && typeof getComputedStyle === 'function') {
      try { computed = getComputedStyle(root); } catch (e) {}
    }

    const background = readCssVar(rootStyle, computed, '--background');
    const foreground = readCssVar(rootStyle, computed, '--foreground');
    const primary = readCssVar(rootStyle, computed, '--primary');
    const primaryFg = readCssVar(rootStyle, computed, '--primary-foreground');
    const secondaryFg = readCssVar(rootStyle, computed, '--secondary-foreground');
    const mutedFg = readCssVar(rootStyle, computed, '--muted-foreground');
    const sidebar = readCssVar(rootStyle, computed, '--sidebar');
    const card = readCssVar(rootStyle, computed, '--card');
    const cardBorder = readCssVar(rootStyle, computed, '--card-border');
    const border = readCssVar(rootStyle, computed, '--border');
    const link = readCssVar(rootStyle, computed, '--link');
    const homeGlow = readCssVar(rootStyle, computed, '--home-glow');

    const inlineScheme = rootStyle
      ? String(rootStyle.colorScheme || (typeof rootStyle.getPropertyValue === 'function' ? rootStyle.getPropertyValue('color-scheme') : '') || '').trim().toLowerCase()
      : '';
    const compScheme = computed
      ? String(computed.colorScheme || (typeof computed.getPropertyValue === 'function' ? computed.getPropertyValue('color-scheme') : '') || '').trim().toLowerCase()
      : '';
    const colorScheme = inlineScheme || compScheme;

    const bodyLight = Boolean(body && body.classList && (body.classList.contains('light') || body.classList.contains('theme-light')));
    const bodyDark = Boolean(body && body.classList && (body.classList.contains('dark') || body.classList.contains('theme-dark')));
    const bgParsed = parseCssColor(background);

    let isLight = false;
    if (colorScheme.includes('light') && !colorScheme.includes('dark')) {
      isLight = true;
    } else if (colorScheme.includes('dark') && !colorScheme.includes('light')) {
      isLight = false;
    } else if (bodyLight && !bodyDark) {
      isLight = true;
    } else if (bodyDark && !bodyLight) {
      isLight = false;
    } else if (bgParsed) {
      isLight = lum(bgParsed) > 0.5;
    }

    return {
      background, foreground, primary, primaryFg, secondaryFg, mutedFg,
      sidebar, card, cardBorder, border, link, homeGlow, colorScheme, isLight
    };
  }

  function readHostSyntaxTokens() {
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const body = typeof document !== 'undefined' ? document.body : null;
    const rootStyle = root && root.style ? root.style : null;
    const bodyStyle = body && body.style ? body.style : null;
    let rootComputed = null;
    let bodyComputed = null;
    if (typeof getComputedStyle === 'function') {
      try { if (root) rootComputed = getComputedStyle(root); } catch (e) {}
      try { if (body) bodyComputed = getComputedStyle(body); } catch (e) {}
    }

    const bgVal = readCssVar(rootStyle, rootComputed, '--background') || readCssVar(bodyStyle, bodyComputed, '--background');
    const bgRgb = parseCssColor(bgVal) || [15, 23, 42];
    const out = {};
    for (let i = 0; i < HOST_SYNTAX_VARS.length; i++) {
      const key = HOST_SYNTAX_VARS[i][0];
      const cssVar = HOST_SYNTAX_VARS[i][1];
      const rawVal = readCssVar(rootStyle, rootComputed, cssVar) || readCssVar(bodyStyle, bodyComputed, cssVar);
      const rgb = parseCssColor(rawVal, bgRgb);
      if (rgb) {
        out[key] = toHex(rgb);
      }
    }
    return out;
  }

  function computeHostFingerprint(raw) {
    return [
      raw.background, raw.foreground, raw.primary, raw.card,
      raw.sidebar, raw.border, raw.link, raw.homeGlow, raw.isLight ? 'L' : 'D'
    ].join('|');
  }

  function readHostTheme() {
    const raw = readRawHostTokens();
    const isLight = raw.isLight;

    const bgRgb = parseCssColor(raw.background) || (isLight ? [248, 250, 252] : [15, 23, 42]);
    const fgRgb = parseCssColor(raw.foreground, bgRgb) || (isLight ? [15, 23, 42] : [241, 245, 249]);
    const cardRgb = parseCssColor(raw.card, bgRgb) || (isLight ? mix(bgRgb, [255, 255, 255], 0.45) : mix(bgRgb, [30, 41, 59], 0.35));
    const sidebarRgb = parseCssColor(raw.sidebar, bgRgb) || (isLight ? mix(bgRgb, [226, 232, 240], 0.25) : mix(bgRgb, [8, 12, 22], 0.28));
    const modalRgb = isLight ? mix(cardRgb, [255, 255, 255], 0.28) : mix(bgRgb, [10, 15, 26], 0.22);

    const rawPrimaryRgb = parseCssColor(raw.primary, bgRgb) || parseCssColor(raw.link, bgRgb) || (isLight ? [37, 99, 235] : [56, 189, 248]);
    const linkRgb = parseCssColor(raw.link, bgRgb);
    const homeGlowRgb = parseCssColor(raw.homeGlow, bgRgb);
    const rawSecondaryRgb = (linkRgb && toHex(linkRgb) !== toHex(rawPrimaryRgb))
      ? linkRgb
      : (homeGlowRgb || mix(rawPrimaryRgb, isLight ? [99, 102, 241] : [129, 140, 248], 0.42));
    const rawMutedRgb = parseCssColor(raw.mutedFg, bgRgb) || parseCssColor(raw.secondaryFg, bgRgb) || (isLight ? [71, 85, 105] : [168, 182, 204]);
    const rawBorderRgb = parseCssColor(raw.border, bgRgb) || parseCssColor(raw.cardBorder, bgRgb) || rawPrimaryRgb;

    const primaryRgb = clampContrast(rawPrimaryRgb, [modalRgb, cardRgb, bgRgb], 4.5, isLight);
    const secondaryRgb = clampContrast(rawSecondaryRgb, [modalRgb, cardRgb, bgRgb], 4.5, isLight);
    const textRgb = clampContrast(fgRgb, [bgRgb, cardRgb], 4.5, isLight);
    const uiTextRgb = clampContrast(fgRgb, [modalRgb, cardRgb], 4.5, isLight);
    const uiMutedRgb = clampContrast(rawMutedRgb, [modalRgb, cardRgb], 4.5, isLight);

    const pillRgb = isLight ? mix(cardRgb, primaryRgb, 0.12) : mix(cardRgb, primaryRgb, 0.18);
    const pillHoverRgb = isLight ? mix(cardRgb, primaryRgb, 0.20) : mix(cardRgb, primaryRgb, 0.28);
    const pillTextRgb = clampContrast(fgRgb, [pillRgb, pillHoverRgb], 4.5, isLight);
    const btnRgb = isLight ? mix(cardRgb, primaryRgb, 0.08) : mix(cardRgb, primaryRgb, 0.14);
    const selectedRgb = isLight ? mix(cardRgb, primaryRgb, 0.18) : mix(cardRgb, primaryRgb, 0.24);
    const bubbleTop = isLight ? mix(cardRgb, primaryRgb, 0.08) : mix(cardRgb, primaryRgb, 0.12);
    const bubbleBot = isLight ? mix(bgRgb, secondaryRgb, 0.06) : mix(bgRgb, secondaryRgb, 0.08);

    return {
      isHostBridge: true,
      primary: toHex(primaryRgb),
      secondary: toHex(secondaryRgb),
      glow: toRgba(primaryRgb, isLight ? 0.20 : 0.28),
      secondaryGlow: toRgba(secondaryRgb, isLight ? 0.16 : 0.22),
      overlayRgb: toRgbStr(bgRgb),
      isLight,
      bg: `linear-gradient(145deg, ${toRgba(bubbleTop, isLight ? 0.92 : 0.88)} 0%, ${toRgba(bubbleBot, isLight ? 0.96 : 0.92)} 100%)`,
      frameBg: `linear-gradient(135deg, ${toRgba(primaryRgb, isLight ? 0.65 : 0.76)} 0%, ${toRgba(secondaryRgb, isLight ? 0.52 : 0.58)} 100%)`,
      textColor: toHex(textRgb),
      borderColor: toRgba(rawBorderRgb, isLight ? 0.34 : 0.36),
      innerBorder: `1px solid ${toRgba(rawBorderRgb, isLight ? 0.22 : 0.18)}`,
      sidebarBg: toRgba(sidebarRgb, isLight ? 0.88 : 0.76),
      sidebarHoverBg: toRgba(primaryRgb, isLight ? 0.12 : 0.14),
      aiCardBg: toRgba(cardRgb, isLight ? 0.90 : 0.82),
      aiCardBorder: toRgba(rawBorderRgb, isLight ? 0.22 : 0.18),
      headerBg: toRgba(sidebarRgb, isLight ? 0.90 : 0.78),
      headerBorder: toRgba(rawBorderRgb, isLight ? 0.18 : 0.14),
      btnBg: toRgba(btnRgb, isLight ? 0.86 : 0.68),
      inputGlassBg: toRgba(cardRgb, isLight ? 0.82 : 0.64),
      inputCardBg: `linear-gradient(145deg, ${toRgba(bubbleTop, isLight ? 0.94 : 0.90)} 0%, ${toRgba(bubbleBot, isLight ? 0.98 : 0.94)} 100%)`,
      modalBg: toRgba(modalRgb, 0.97),
      modalHeaderBg: toRgba(cardRgb, 0.94),
      cardBg: toRgba(cardRgb, isLight ? 0.92 : 0.86),
      cardSelectedBg: toRgba(selectedRgb, isLight ? 0.88 : 0.78),
      uiTextColor: toHex(uiTextRgb),
      uiMutedColor: toHex(uiMutedRgb),
      pillBg: toRgba(pillRgb, isLight ? 0.92 : 0.84),
      pillHoverBg: toRgba(pillHoverRgb, isLight ? 0.96 : 0.90),
      pillTextColor: toHex(pillTextRgb),
      pillBorder: toRgba(primaryRgb, isLight ? 0.32 : 0.36)
    };
  }

  function stopHostObserver() {
    if (hostTimer) { clearTimeout(hostTimer); hostTimer = 0; }
    if (hostObserver) {
      try { hostObserver.disconnect(); } catch (e) {}
      hostObserver = null;
    }
  }

  function startHostObserver() {
    if (hostObserver || typeof MutationObserver === 'undefined') return;
    lastHostFingerprint = computeHostFingerprint(readRawHostTokens());
    hostObserver = new MutationObserver(() => {
      if (hostTimer) clearTimeout(hostTimer);
      hostTimer = setTimeout(() => {
        hostTimer = 0;
        const nextFp = computeHostFingerprint(readRawHostTokens());
        if (nextFp !== lastHostFingerprint) {
          lastHostFingerprint = nextFp;
          if (typeof onHostChangeCb === 'function') {
            try { onHostChangeCb(); } catch (e) {}
          }
        }
      }, 60);
    });
    // Micro-observer strictly on <html> and <body> attributes — NEVER subtree: true
    if (document.documentElement) {
      hostObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['style', 'class', 'data-theme']
      });
    }
    if (document.body) {
      hostObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class']
      });
    }
  }

  function resolveModelAccent(label, surfaceRgb, isLight, fallbackAccent) {
    const cleanLabel = String(label || '').trim();
    const light = Boolean(isLight);
    const bgSurface = Array.isArray(surfaceRgb) && surfaceRgb.length >= 3
      ? surfaceRgb
      : (light ? [248, 250, 252] : [15, 23, 42]);
    const fb = fallbackAccent && typeof fallbackAccent === 'object' ? fallbackAccent : {};
    const fbPrimary = fb.primary || (light ? '#2563eb' : '#38bdf8');
    const fbSecondary = fb.secondary || (light ? '#4f46e5' : '#818cf8');

    let matched = null;
    for (let i = 0; i < MODEL_FAMILIES.length; i++) {
      if (MODEL_FAMILIES[i].re.test(cleanLabel)) {
        matched = MODEL_FAMILIES[i];
        break;
      }
    }

    const rawPri = toRgb(matched ? matched.primary : fbPrimary);
    const rawSec = toRgb(matched ? matched.secondary : fbSecondary);
    const priRgb = clampContrast(rawPri, [bgSurface], 4.5, light);
    const secRgb = clampContrast(rawSec, [bgSurface], 4.5, light);

    return {
      family: matched ? matched.family : 'fallback',
      label: cleanLabel,
      matched: Boolean(matched),
      primary: toHex(priRgb),
      secondary: toHex(secRgb),
      primaryRgb: toRgbStr(priRgb),
      secondaryRgb: toRgbStr(secRgb),
      glow: toRgba(priRgb, light ? 0.20 : 0.28),
      secondaryGlow: toRgba(secRgb, light ? 0.16 : 0.22)
    };
  }

  function findModelTrigger(preferredTarget) {
    if (preferredTarget && typeof preferredTarget.closest === 'function') {
      const composer = preferredTarget.closest('.surface-composer');
      if (composer && typeof composer.querySelector === 'function') {
        const localBtn = composer.querySelector(MODEL_TRIGGER_SELECTOR);
        if (localBtn) return localBtn;
      }
    }
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
    const activeEl = document.activeElement;
    if (activeEl && typeof activeEl.closest === 'function') {
      const activeComposer = activeEl.closest('.surface-composer');
      if (activeComposer && typeof activeComposer.querySelector === 'function') {
        const localBtn = activeComposer.querySelector(MODEL_TRIGGER_SELECTOR);
        if (localBtn) return localBtn;
      }
    }
    return document.querySelector(MODEL_TRIGGER_SELECTOR);
  }

  function readModelLabel(btnOverride) {
    const btn = btnOverride || (modelTriggerEl && modelTriggerEl.isConnected !== false ? modelTriggerEl : null) || findModelTrigger();
    if (!btn) return '';
    const dataLabel = typeof btn.getAttribute === 'function' ? (btn.getAttribute('data-model-label') || '') : '';
    const ariaLabel = typeof btn.getAttribute === 'function' ? (btn.getAttribute('aria-label') || '') : '';
    const text = btn.textContent || '';
    return String(dataLabel || ariaLabel || text || '').trim();
  }

  function getDetectedModel() {
    return detectedModelLabel || readModelLabel();
  }

  function getActiveAccent() {
    return activeAccentState ? { ...activeAccentState } : null;
  }

  function syncAccentVars(theme, accentOverride) {
    const t = theme || currentThemeRef || {};
    const light = Boolean(t.isLight);
    const src = accentOverride && accentOverride.primary ? accentOverride : t;
    const priRgb = toRgb(src.primary || (light ? '#2563eb' : '#fbbf24'));
    const secRgb = toRgb(src.secondary || src.primary || (light ? '#4f46e5' : '#38bdf8'));
    const primary = toHex(priRgb);
    const secondary = toHex(secRgb);
    const pRgbStr = toRgbStr(priRgb);
    const sRgbStr = toRgbStr(secRgb);
    const glow = (accentOverride && accentOverride.glow) || toRgba(priRgb, light ? 0.20 : 0.28);
    const sGlow = (accentOverride && accentOverride.secondaryGlow) || toRgba(secRgb, light ? 0.16 : 0.22);

    activeAccentState = {
      family: (accentOverride && accentOverride.family) || 'theme',
      label: (accentOverride && accentOverride.label) || detectedModelLabel || '',
      matched: Boolean(accentOverride && accentOverride.matched),
      primary,
      secondary,
      primaryRgb: pRgbStr,
      secondaryRgb: sRgbStr,
      glow,
      secondaryGlow: sGlow
    };

    const css = `:root, .agy-shell { --agy-accent: ${primary}; --agy-accent-secondary: ${secondary}; --agy-accent-rgb: ${pRgbStr}; --agy-accent-secondary-rgb: ${sRgbStr}; --agy-accent-glow: ${glow}; --agy-accent-secondary-glow: ${sGlow}; }`;
    if (css !== lastAccentCss) {
      lastAccentCss = css;
      const styleRoot = document.head || document.documentElement;
      if (styleRoot) {
        let el = document.getElementById(ACCENT_STYLE_ID);
        if (!el) {
          el = document.createElement('style');
          el.id = ACCENT_STYLE_ID;
          styleRoot.appendChild(el);
        }
        el.textContent = css;
      }
    }

    if (AGY.mod.fx && typeof AGY.mod.fx.setAccent === 'function') {
      try { AGY.mod.fx.setAccent({ primary, secondary }); } catch (e) {}
    }
    if (AGY.mod.companion && typeof AGY.mod.companion.setAccent === 'function') {
      try { AGY.mod.companion.setAccent({ primary, secondary }); } catch (e) {}
    }
    return activeAccentState;
  }

  function applyLiveModelAccent(btnOverride) {
    const label = readModelLabel(btnOverride);
    detectedModelLabel = label;
    const t = currentThemeRef || {};
    const light = Boolean(t.isLight);
    const surface = t.overlayRgb
      ? toRgb(`rgb(${t.overlayRgb})`)
      : (light ? [248, 250, 252] : [15, 23, 42]);
    const resolved = resolveModelAccent(label, surface, light, {
      primary: t.primary,
      secondary: t.secondary
    });
    syncAccentVars(t, resolved);
  }

  function stopModelObserver() {
    if (modelObserver) {
      try { modelObserver.disconnect(); } catch (e) {}
      modelObserver = null;
    }
    modelTriggerEl = null;
    if (modelAc) {
      try { modelAc.abort(); } catch (e) {}
      modelAc = null;
    }
  }

  function rebindModelTrigger(focusTarget) {
    if (currentAccentMode !== 'follow_model') return;
    if (!modelAc && typeof AbortController !== 'undefined' && document && typeof document.addEventListener === 'function') {
      modelAc = new AbortController();
      document.addEventListener('focusin', (ev) => rebindModelTrigger(ev && ev.target), { passive: true, signal: modelAc.signal });
    }
    const btn = findModelTrigger(focusTarget);
    if (!btn) {
      if (modelTriggerEl && modelObserver) {
        try { modelObserver.disconnect(); } catch (e) {}
        modelObserver = null;
        modelTriggerEl = null;
      }
      return;
    }
    if (btn !== modelTriggerEl) {
      if (modelObserver) {
        try { modelObserver.disconnect(); } catch (e) {}
        modelObserver = null;
      }
      modelTriggerEl = btn;
      if (typeof MutationObserver !== 'undefined') {
        modelObserver = new MutationObserver(() => {
          if (currentAccentMode === 'follow_model') {
            applyLiveModelAccent(btn);
          }
        });
        modelObserver.observe(btn, {
          attributes: true,
          attributeFilter: ['data-model-label', 'aria-label'],
          childList: true,
          characterData: true,
          subtree: true
        });
      }
    }
    const label = readModelLabel(btn);
    if (label !== detectedModelLabel || !activeAccentState) {
      applyLiveModelAccent(btn);
    }
  }

  function sync(st, theme, onHostChange) {
    const s = st || {};
    currentThemeRef = theme || null;
    currentAccentMode = s.accentMode === 'follow_model' ? 'follow_model' : 'theme';
    onHostChangeCb = typeof onHostChange === 'function' ? onHostChange : null;

    if (s.colorMode === 'follow_host') {
      startHostObserver();
    } else {
      stopHostObserver();
    }

    if (currentAccentMode === 'follow_model') {
      applyLiveModelAccent();
      rebindModelTrigger();
    } else {
      stopModelObserver();
      detectedModelLabel = readModelLabel();
      syncAccentVars(currentThemeRef, null);
    }
  }

  function destroy() {
    stopHostObserver();
    stopModelObserver();
    lastHostFingerprint = '';
    onHostChangeCb = null;
    currentAccentMode = 'theme';
    currentThemeRef = null;
    detectedModelLabel = '';
    activeAccentState = null;
    lastAccentCss = '';
    const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(ACCENT_STYLE_ID) : null;
    if (el) el.remove();
  }

  AGY.mod.hostBridge = {
    readRawHostTokens,
    readHostTheme,
    readHostSyntaxTokens,
    resolveModelAccent,
    readModelLabel,
    getDetectedModel,
    getActiveAccent,
    syncAccentVars,
    rebindModelTrigger,
    sync,
    destroy
  };
})();
