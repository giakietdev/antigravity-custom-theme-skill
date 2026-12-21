(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const COLOR_RE = /^(#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\([^)]+\)|color\(\s*srgb\s+[^)]+\))$/i;

  let hostObserver = null;
  let hostTimer = 0;
  let lastHostFingerprint = '';
  let onHostChangeCb = null;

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

  function parseCssColor(val) {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || !COLOR_RE.test(trimmed)) return null;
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
    const fgRgb = parseCssColor(raw.foreground) || (isLight ? [15, 23, 42] : [241, 245, 249]);
    const cardRgb = parseCssColor(raw.card) || (isLight ? mix(bgRgb, [255, 255, 255], 0.45) : mix(bgRgb, [30, 41, 59], 0.35));
    const sidebarRgb = parseCssColor(raw.sidebar) || (isLight ? mix(bgRgb, [226, 232, 240], 0.25) : mix(bgRgb, [8, 12, 22], 0.28));
    const modalRgb = isLight ? mix(cardRgb, [255, 255, 255], 0.28) : mix(bgRgb, [10, 15, 26], 0.22);

    const rawPrimaryRgb = parseCssColor(raw.primary) || parseCssColor(raw.link) || (isLight ? [37, 99, 235] : [56, 189, 248]);
    const linkRgb = parseCssColor(raw.link);
    const homeGlowRgb = parseCssColor(raw.homeGlow);
    const rawSecondaryRgb = (linkRgb && toHex(linkRgb) !== toHex(rawPrimaryRgb))
      ? linkRgb
      : (homeGlowRgb || mix(rawPrimaryRgb, isLight ? [99, 102, 241] : [129, 140, 248], 0.42));
    const rawMutedRgb = parseCssColor(raw.mutedFg) || parseCssColor(raw.secondaryFg) || (isLight ? [71, 85, 105] : [168, 182, 204]);
    const rawBorderRgb = parseCssColor(raw.border) || parseCssColor(raw.cardBorder) || rawPrimaryRgb;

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

  function sync(st, theme, onHostChange) {
    const s = st || {};
    onHostChangeCb = typeof onHostChange === 'function' ? onHostChange : null;
    if (s.colorMode === 'follow_host') {
      startHostObserver();
    } else {
      stopHostObserver();
    }
  }

  function destroy() {
    stopHostObserver();
    lastHostFingerprint = '';
    onHostChangeCb = null;
  }

  AGY.mod.hostBridge = { readHostTheme, sync, destroy };
})();
