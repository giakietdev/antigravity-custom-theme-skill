(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const clamp = (v, min, max) => (!Number.isFinite(v) ? min : v < min ? min : v > max ? max : v);

  function parseRgbChannel(token) {
    const t = String(token || '').trim();
    if (!t) return NaN;
    if (t.endsWith('%')) {
      const pct = parseFloat(t.slice(0, -1));
      return Number.isFinite(pct) ? (pct / 100) * 255 : NaN;
    }
    return parseFloat(t);
  }

  function parseAlphaChannel(token) {
    const t = String(token || '').trim();
    if (!t) return NaN;
    if (t.endsWith('%')) {
      const pct = parseFloat(t.slice(0, -1));
      return Number.isFinite(pct) ? clamp(pct / 100, 0, 1) : NaN;
    }
    const v = parseFloat(t);
    return Number.isFinite(v) ? clamp(v, 0, 1) : NaN;
  }

  function toRgbaTuple(color) {
    if (Array.isArray(color) && color.length >= 3) {
      const a = color.length >= 4 && Number.isFinite(Number(color[3])) ? clamp(Number(color[3]), 0, 1) : 1;
      return [
        clamp(Math.round(Number(color[0]) || 0), 0, 255),
        clamp(Math.round(Number(color[1]) || 0), 0, 255),
        clamp(Math.round(Number(color[2]) || 0), 0, 255),
        a
      ];
    }
    if (typeof color === 'string') {
      const trimmed = color.trim();
      const hex = trimmed.replace(/^#/, '');
      if (/^[0-9a-fA-F]{8}$/.test(hex)) {
        return [
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16),
          parseInt(hex.slice(6, 8), 16) / 255
        ];
      }
      if (/^[0-9a-fA-F]{6}$/.test(hex)) {
        return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 1];
      }
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        return [
          parseInt(hex[0] + hex[0], 16),
          parseInt(hex[1] + hex[1], 16),
          parseInt(hex[2] + hex[2], 16),
          parseInt(hex[3] + hex[3], 16) / 255
        ];
      }
      if (/^[0-9a-fA-F]{3}$/.test(hex)) {
        return [parseInt(hex[0] + hex[0], 16), parseInt(hex[1] + hex[1], 16), parseInt(hex[2] + hex[2], 16), 1];
      }
      const srgbMatch = /^color\(\s*srgb\s+([^)]+)\s*\)$/i.exec(trimmed);
      if (srgbMatch) {
        const slashParts = srgbMatch[1].split('/');
        const body = slashParts[0].trim();
        const parts = body.split(/\s+/).filter(Boolean);
        if (parts.length >= 3) {
          const parseUnit = (tok) => {
            if (tok.endsWith('%')) {
              const p = parseFloat(tok.slice(0, -1));
              return Number.isFinite(p) ? (p / 100) * 255 : NaN;
            }
            const v = parseFloat(tok);
            return Number.isFinite(v) ? v * 255 : NaN;
          };
          const r = parseUnit(parts[0]);
          const g = parseUnit(parts[1]);
          const b = parseUnit(parts[2]);
          const a = slashParts.length > 1 ? parseAlphaChannel(slashParts[1]) : 1;
          if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) && Number.isFinite(a)) {
            return [
              clamp(Math.round(r), 0, 255),
              clamp(Math.round(g), 0, 255),
              clamp(Math.round(b), 0, 255),
              a
            ];
          }
        }
      }
      const rgbMatch = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(trimmed);
      if (rgbMatch) {
        const slashParts = rgbMatch[1].split('/');
        const body = slashParts[0].trim();
        const hasComma = body.includes(',');
        const parts = hasComma
          ? body.split(',').map((p) => p.trim())
          : body.split(/\s+/).filter(Boolean);
        if (parts.length >= 3) {
          const r = parseRgbChannel(parts[0]);
          const g = parseRgbChannel(parts[1]);
          const b = parseRgbChannel(parts[2]);
          let a = 1;
          if (slashParts.length > 1) {
            a = parseAlphaChannel(slashParts[1]);
          } else if (hasComma && parts.length >= 4) {
            a = parseAlphaChannel(parts[3]);
          }
          if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) && Number.isFinite(a)) {
            return [
              clamp(Math.round(r), 0, 255),
              clamp(Math.round(g), 0, 255),
              clamp(Math.round(b), 0, 255),
              a
            ];
          }
        }
      }
    }
    return null;
  }

  function toRgbTuple(color) {
    const rgba = toRgbaTuple(color);
    return rgba ? [rgba[0], rgba[1], rgba[2]] : [0, 0, 0];
  }

  function rgbToHex(rgb) {
    const [r, g, b] = toRgbTuple(rgb);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function rgbaStr(rgb, alpha) {
    const [r, g, b] = toRgbTuple(rgb);
    return `rgba(${r}, ${g}, ${b}, ${Number(clamp(alpha, 0, 1).toFixed(3))})`;
  }

  function rgbStr(rgb) {
    const [r, g, b] = toRgbTuple(rgb);
    return `${r}, ${g}, ${b}`;
  }

  function mixRgb(a, b, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k)
    ];
  }

  // Alpha-composite fg over opaque bg so WCAG checks measure true rendered contrast
  const compositeRgb = (fg, alpha, bg) => mixRgb(bg, fg, alpha);

  function linearize(c255) {
    const s = clamp(c255, 0, 255) / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relLuminance(rgb) {
    const [r, g, b] = toRgbTuple(rgb);
    return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  }

  function contrastRatio(rgb1, rgb2) {
    const l1 = relLuminance(rgb1);
    const l2 = relLuminance(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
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

  function hueDistance(h1, h2) {
    const diff = Math.abs(h1 - h2) % 360;
    return diff > 180 ? 360 - diff : diff;
  }

  function colorDistance(a, b) {
    const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
  }

  function worstContrast(cand, bgs) {
    let worst = Infinity;
    for (let i = 0; i < bgs.length; i++) {
      const cr = contrastRatio(cand, bgs[i]);
      if (cr < worst) worst = cr;
    }
    return worst;
  }

  // Step HSL lightness toward dark or light until WCAG contrast against every target background passes
  function ensureContrast(rgb, backgrounds, minRatio, preferDark) {
    const bgs = Array.isArray(backgrounds[0]) ? backgrounds : [backgrounds];
    if (worstContrast(rgb, bgs) >= minRatio) return rgb;
    const [h, s, l0] = rgbToHsl(rgb);
    const dir = preferDark ? -1 : 1;
    let best = rgb;
    let bestMin = worstContrast(rgb, bgs);
    for (let step = 1; step <= 24; step++) {
      const l = clamp(l0 + dir * (step / 24), 0.03, 0.98);
      const sat = step > 16 ? s * (1 - (step - 16) / 14) : s;
      const cand = hslToRgb(h, sat, l);
      const w = worstContrast(cand, bgs);
      if (w >= minRatio) return cand;
      if (w > bestMin) { bestMin = w; best = cand; }
    }
    const fallback = preferDark ? [15, 23, 42] : [248, 250, 252];
    return worstContrast(fallback, bgs) >= bestMin ? fallback : best;
  }

  function buildPaletteFromSamples(samples) {
    const list = Array.isArray(samples) ? samples : [];
    const buckets = new Map();
    let totalCount = 0, lumSum = 0, rAll = 0, gAll = 0, bAll = 0;

    for (let i = 0; i < list.length; i++) {
      const px = list[i];
      if (!px || px.length < 3) continue;
      const r = clamp(Math.round(Number(px[0]) || 0), 0, 255);
      const g = clamp(Math.round(Number(px[1]) || 0), 0, 255);
      const b = clamp(Math.round(Number(px[2]) || 0), 0, 255);
      totalCount++;
      rAll += r; gAll += g; bAll += b;
      lumSum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

      // 5-bit per channel quantization (32^3 bins) keeps bucket map small & cache-friendly
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let entry = buckets.get(key);
      if (!entry) {
        entry = { count: 0, r: 0, g: 0, b: 0 };
        buckets.set(key, entry);
      }
      entry.count++; entry.r += r; entry.g += g; entry.b += b;
    }

    const avgLum = totalCount > 0 ? lumSum / totalCount : 0.18;
    const isLight = avgLum > 0.58;
    const avgRgb = totalCount > 0
      ? [Math.round(rAll / totalCount), Math.round(gAll / totalCount), Math.round(bAll / totalCount)]
      : (isLight ? [238, 242, 248] : [14, 20, 34]);

    const entries = [];
    buckets.forEach((v) => {
      const rgb = [Math.round(v.r / v.count), Math.round(v.g / v.count), Math.round(v.b / v.count)];
      const [h, s, l] = rgbToHsl(rgb);
      entries.push({ count: v.count, rgb, h, s, l });
    });
    entries.sort((a, b) => b.count - a.count);

    const dominantRgb = entries.length ? entries[0].rgb : avgRgb;
    const [domH, domS] = rgbToHsl(dominantRgb);
    const midLightWeight = (l) => (l < 0.08 || l > 0.94 ? 0.15 : 1 - Math.abs(l - 0.52) * 0.9);

    let primaryEntry = null, bestPri = -1;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.s < 0.14) continue;
      const score = Math.pow(e.s, 1.35) * Math.log2(e.count + 2) * midLightWeight(e.l);
      if (score > bestPri) { bestPri = score; primaryEntry = e; }
    }

    const fallbackHue = domS >= 0.08 ? domH : (isLight ? 218 : 204);
    const rawPrimaryRgb = primaryEntry ? primaryEntry.rgb : hslToRgb(fallbackHue, 0.72, isLight ? 0.42 : 0.64);
    const [pH, pS, pL] = rgbToHsl(rawPrimaryRgb);

    let secondaryEntry = null, bestSec = -1;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.s < 0.12) continue;
      const hDist = hueDistance(e.h, pH) / 180;
      const cDist = colorDistance(e.rgb, rawPrimaryRgb);
      if (hDist < 0.14 && cDist < 0.18) continue;
      const score = Math.pow(e.s, 1.2) * Math.log2(e.count + 2) * midLightWeight(e.l) * (0.4 + hDist * 0.9 + cDist * 0.6);
      if (score > bestSec) { bestSec = score; secondaryEntry = e; }
    }

    const rawSecondaryRgb = secondaryEntry
      ? secondaryEntry.rgb
      : hslToRgb((pH + 145) % 360, clamp(Math.max(pS, 0.55), 0.45, 0.85), isLight ? 0.40 : 0.66);
    const [sH, sS] = rgbToHsl(rawSecondaryRgb);

    const overlayBase = isLight ? mixRgb([244, 247, 252], dominantRgb, 0.14) : mixRgb([7, 11, 20], dominantRgb, 0.18);
    const modalBase = isLight ? mixRgb([250, 251, 254], dominantRgb, 0.08) : mixRgb([10, 15, 26], dominantRgb, 0.16);
    const cardBase = isLight ? mixRgb([244, 247, 252], dominantRgb, 0.11) : mixRgb([14, 21, 36], dominantRgb, 0.18);
    const aiCardBase = isLight ? mixRgb([252, 253, 255], dominantRgb, 0.07) : mixRgb([9, 15, 28], dominantRgb, 0.16);
    const bubbleTop = isLight ? mixRgb([238, 244, 253], rawPrimaryRgb, 0.12) : mixRgb([13, 21, 38], rawPrimaryRgb, 0.14);
    const bubbleBot = isLight ? mixRgb([245, 248, 254], rawSecondaryRgb, 0.10) : mixRgb([8, 13, 26], rawSecondaryRgb, 0.10);

    const effAiBg = compositeRgb(aiCardBase, isLight ? 0.86 : 0.78, overlayBase);
    const effCardBg = compositeRgb(cardBase, isLight ? 0.90 : 0.84, modalBase);
    const effBubbleBg = compositeRgb(bubbleTop, isLight ? 0.90 : 0.88, overlayBase);

    const primaryRgb = ensureContrast(
      hslToRgb(pH, clamp(Math.max(pS, 0.55), 0.45, 0.92), isLight ? clamp(pL, 0.28, 0.44) : clamp(pL, 0.56, 0.74)),
      [effAiBg, modalBase, effCardBg], 4.5, isLight
    );
    const secondaryRgb = ensureContrast(
      hslToRgb(sH, clamp(Math.max(sS, 0.50), 0.42, 0.90), isLight ? 0.36 : 0.66),
      [effAiBg, modalBase, effCardBg], 4.5, isLight
    );
    const textRgb = ensureContrast(isLight ? [15, 23, 42] : [248, 250, 252], [effAiBg, effBubbleBg, overlayBase], 7.0, isLight);
    const uiTextRgb = ensureContrast(isLight ? [15, 23, 42] : [241, 245, 249], [modalBase, effCardBg], 7.0, isLight);
    const uiMutedRgb = ensureContrast(isLight ? [71, 85, 105] : [168, 182, 204], [modalBase, effCardBg], 4.5, isLight);

    const pillBase = isLight ? mixRgb([232, 238, 248], primaryRgb, 0.14) : mixRgb([22, 32, 52], primaryRgb, 0.18);
    const pillHoverBase = isLight ? mixRgb([220, 230, 246], primaryRgb, 0.22) : mixRgb([30, 44, 72], primaryRgb, 0.28);
    const effPillBg = compositeRgb(pillBase, isLight ? 0.92 : 0.82, overlayBase);
    const effPillHover = compositeRgb(pillHoverBase, isLight ? 0.95 : 0.88, overlayBase);
    const pillTextRgb = ensureContrast(
      isLight ? mixRgb([15, 23, 42], primaryRgb, 0.25) : mixRgb([244, 248, 255], primaryRgb, 0.18),
      [effPillBg, effPillHover], 4.5, isLight
    );

    const sidebarBase = isLight ? mixRgb([246, 248, 252], dominantRgb, 0.08) : mixRgb([8, 13, 24], dominantRgb, 0.15);
    const btnBase = isLight ? mixRgb([234, 240, 249], primaryRgb, 0.10) : mixRgb([18, 30, 54], primaryRgb, 0.14);
    const selectedBase = isLight ? mixRgb([224, 236, 252], primaryRgb, 0.20) : mixRgb([24, 42, 74], primaryRgb, 0.26);

    return {
      primary: rgbToHex(primaryRgb),
      secondary: rgbToHex(secondaryRgb),
      glow: rgbaStr(primaryRgb, isLight ? 0.20 : 0.28),
      secondaryGlow: rgbaStr(secondaryRgb, isLight ? 0.16 : 0.22),
      overlayRgb: rgbStr(overlayBase),
      isLight,
      bg: `linear-gradient(145deg, ${rgbaStr(bubbleTop, isLight ? 0.90 : 0.86)} 0%, ${rgbaStr(bubbleBot, isLight ? 0.94 : 0.92)} 100%)`,
      frameBg: `linear-gradient(135deg, ${rgbaStr(primaryRgb, isLight ? 0.65 : 0.76)} 0%, ${rgbaStr(secondaryRgb, isLight ? 0.52 : 0.58)} 100%)`,
      textColor: rgbToHex(textRgb),
      borderColor: rgbaStr(secondaryRgb, isLight ? 0.34 : 0.36),
      innerBorder: `1px solid ${rgbaStr(secondaryRgb, isLight ? 0.22 : 0.18)}`,
      sidebarBg: rgbaStr(sidebarBase, isLight ? 0.62 : 0.28),
      sidebarHoverBg: rgbaStr(primaryRgb, isLight ? 0.12 : 0.14),
      aiCardBg: rgbaStr(aiCardBase, isLight ? 0.86 : 0.76),
      aiCardBorder: rgbaStr(secondaryRgb, isLight ? 0.22 : 0.18),
      headerBg: rgbaStr(sidebarBase, isLight ? 0.66 : 0.28),
      headerBorder: rgbaStr(secondaryRgb, isLight ? 0.18 : 0.12),
      btnBg: rgbaStr(btnBase, isLight ? 0.82 : 0.58),
      inputGlassBg: rgbaStr(aiCardBase, isLight ? 0.78 : 0.58),
      inputCardBg: `linear-gradient(145deg, ${rgbaStr(bubbleTop, isLight ? 0.92 : 0.88)} 0%, ${rgbaStr(bubbleBot, isLight ? 0.96 : 0.94)} 100%)`,
      modalBg: rgbaStr(modalBase, 0.97),
      modalHeaderBg: rgbaStr(cardBase, 0.92),
      cardBg: rgbaStr(cardBase, isLight ? 0.90 : 0.84),
      cardSelectedBg: rgbaStr(selectedBase, isLight ? 0.88 : 0.76),
      uiTextColor: rgbToHex(uiTextRgb),
      uiMutedColor: rgbToHex(uiMutedRgb),
      pillBg: rgbaStr(pillBase, isLight ? 0.92 : 0.82),
      pillHoverBg: rgbaStr(pillHoverBase, isLight ? 0.96 : 0.88),
      pillTextColor: rgbToHex(pillTextRgb),
      pillBorder: rgbaStr(primaryRgb, isLight ? 0.32 : 0.36)
    };
  }

  function extractFromImage(imageUrl, callback) {
    if (typeof callback !== 'function') return;
    if (!imageUrl || typeof imageUrl !== 'string') {
      callback(null, new Error('Missing imageUrl'));
      return;
    }
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      callback(null, new Error('DOM canvas unavailable'));
      return;
    }
    const img = new Image();
    if (/^https?:\/\//i.test(imageUrl)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) { callback(null, new Error('2D context unavailable')); return; }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const samples = [];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] >= 128) samples.push([data[i], data[i + 1], data[i + 2]]);
        }
        callback(buildPaletteFromSamples(samples));
      } catch (err) {
        callback(null, err);
      }
    };
    img.onerror = () => callback(null, new Error('Failed to load image'));
    img.src = imageUrl;
  }

  AGY.mod.palette = {
    clamp, toRgbaTuple, toRgbTuple, rgbToHex, rgbaStr, rgbStr, mixRgb, relLuminance,
    contrastRatio, ensureContrast, buildPaletteFromSamples, extractFromImage
  };
})();
