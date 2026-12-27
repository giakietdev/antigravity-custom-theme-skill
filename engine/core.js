(() => {
  const _AGY = (typeof AGY === 'object' && AGY) ? AGY : { THEMES: {}, mod: {} };
  const THEMES = _AGY.THEMES || {};
  const THEME_KEYS = Object.keys(THEMES);
  const DEFAULT_THEME_KEY = THEME_KEYS[0] || 'Default';

  const STORAGE_THEME = 'agy_theme_v3';
  const STORAGE_BUBBLE = 'agy_bubble_v3';
  const STORAGE_INPUT = 'agy_input_v3';
  const STORAGE_DIMMING = 'agy_dimming_v3';
  const STORAGE_WP_ENABLED = 'agy_wp_enabled_v3';
  const STORAGE_CUSTOM_WP = 'agy_custom_wp_v3';
  const STORAGE_USER_AVATAR = 'agy_user_avatar_v3';
  const STORAGE_AGENT_AVATAR = 'agy_agent_avatar_v3';
  const STORAGE_GLASS_BLUR = 'agy_glass_blur_v3';
  const STORAGE_AVATAR_SIZE = 'agy_avatar_size_v3';
  const STORAGE_AVATAR_RADIUS = 'agy_avatar_radius_v3';

  const STORAGE_CUSTOM_PALETTE = 'agy_custom_palette_v4';
  const STORAGE_CUSTOM_VIDEO = 'agy_custom_video_v4';
  const STORAGE_AMBIENT_FX = 'agy_ambient_fx_v4';
  const STORAGE_AMBIENT_DENSITY = 'agy_ambient_density_v4';
  const STORAGE_COMPOSER_AURA = 'agy_composer_aura_v4';
  const STORAGE_TYPING_SPARKS = 'agy_typing_sparks_v4';
  const STORAGE_COMPANION_ENABLED = 'agy_companion_enabled_v4';
  const STORAGE_COMPANION_PRESET = 'agy_companion_preset_v4';
  const STORAGE_COMPANION_DOCK = 'agy_companion_dock_v4';
  const STORAGE_COMPANION_SIZE = 'agy_companion_size_v4';
  const STORAGE_COMPANION_QUIPS = 'agy_companion_quips_v4';
  const STORAGE_COMPANION_CUSTOM = 'agy_companion_custom_v4';
  const STORAGE_CHAT_FONT = 'agy_chat_font_v4';
  const STORAGE_CHAT_FONT_SIZE = 'agy_chat_font_size_v4';
  const STORAGE_BUBBLE_RADIUS = 'agy_bubble_radius_v4';
  const STORAGE_AUTO_SCHEME = 'agy_auto_color_scheme_v4';
  const STORAGE_DAY_THEME = 'agy_day_theme_v4';
  const STORAGE_NIGHT_THEME = 'agy_night_theme_v4';
  const STORAGE_LANGUAGE = 'agy_language_v4';
  const STORAGE_COMPANION_CHAR = 'agy_companion_char_v4';
  const STORAGE_COLOR_MODE = 'agy_color_mode_v5';
  const STORAGE_ACCENT_MODE = 'agy_accent_mode_v5';
  const STORAGE_HORIZON_GLOW = 'agy_horizon_glow_v5';

  const ALL_STORAGE_KEYS = [
    STORAGE_THEME, STORAGE_BUBBLE, STORAGE_INPUT, STORAGE_DIMMING, STORAGE_WP_ENABLED,
    STORAGE_CUSTOM_WP, STORAGE_USER_AVATAR, STORAGE_AGENT_AVATAR, STORAGE_GLASS_BLUR,
    STORAGE_AVATAR_SIZE, STORAGE_AVATAR_RADIUS,
    STORAGE_CUSTOM_PALETTE, STORAGE_CUSTOM_VIDEO, STORAGE_AMBIENT_FX, STORAGE_AMBIENT_DENSITY,
    STORAGE_COMPOSER_AURA, STORAGE_TYPING_SPARKS, STORAGE_COMPANION_ENABLED,
    STORAGE_COMPANION_PRESET, STORAGE_COMPANION_DOCK, STORAGE_COMPANION_SIZE,
    STORAGE_COMPANION_QUIPS, STORAGE_COMPANION_CUSTOM, STORAGE_CHAT_FONT,
    STORAGE_CHAT_FONT_SIZE, STORAGE_BUBBLE_RADIUS, STORAGE_AUTO_SCHEME,
    STORAGE_DAY_THEME, STORAGE_NIGHT_THEME, STORAGE_LANGUAGE, STORAGE_COMPANION_CHAR,
    STORAGE_COLOR_MODE, STORAGE_ACCENT_MODE, STORAGE_HORIZON_GLOW
  ];

  const VALID_AMBIENT_FX = new Set(['off', 'stardust', 'sakura', 'snow', 'cyber_rain', 'aurora']);
  const VALID_DENSITY = new Set(['low', 'medium', 'high']);
  const FALLBACK_COMPANION_PRESET = new Set([
    'lumina_chibi', 'kitsune_miko', 'astral_neko',
    'pixel_neko', 'pixel_bot', 'pixel_spirit',
    'astro_cat', 'cyber_fox', 'cosmic_wisp', 'builder', 'custom'
  ]);
  function isValidCompanionPreset(id) {
    if (Array.isArray(_AGY.COMPANION_PACKS)) {
      return _AGY.COMPANION_PACKS.some((p) => p && p.id === id);
    }
    return FALLBACK_COMPANION_PRESET.has(id);
  }
  const VALID_COMPANION_DOCK = new Set(['composer', 'corner']);
  const VALID_MEDIA_EXTS = new Set(['.mp4', '.webm', '.webp', '.gif', '.png', '.jpg', '.jpeg']);
  const SAFE_THEME_ASSET_RE = /^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpg|jpeg|gif|avif|svg)$/;
  const SAFE_MEDIA_FILENAME_RE = /^(?!\.)(?!.*\.\.)[a-zA-Z0-9._-]{1,120}\.(webp|png|jpg|jpeg|gif|avif|svg|mp4|webm)$/i;
  const DATA_IMAGE_PREFIX_RE = /^(data:image\/[a-z0-9.+-]+(?:;charset=[a-z0-9._-]+|;utf8)?(?:;base64)?,)(.*)$/i;
  const BLUR_CACHE_MAX = 12;

  function hasOwn(obj, k) {
    return Boolean(obj && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k));
  }

  const PALETTE_STRING_KEYS = [
    'primary', 'secondary', 'glow', 'secondaryGlow', 'overlayRgb', 'bg', 'frameBg',
    'textColor', 'borderColor', 'innerBorder', 'sidebarBg', 'sidebarHoverBg',
    'aiCardBg', 'aiCardBorder', 'headerBg', 'headerBorder', 'btnBg',
    'inputGlassBg', 'inputCardBg', 'modalBg', 'modalHeaderBg', 'cardBg',
    'cardSelectedBg', 'uiTextColor', 'uiMutedColor', 'pillBg', 'pillHoverBg',
    'pillTextColor', 'pillBorder'
  ];

  const CONFIG_KEYS = [
    'themeName', 'bubbleName', 'inputStyle', 'dimming', 'wpEnabled', 'customWp',
    'userAvatar', 'agentAvatar', 'glassBlur', 'avatarSize', 'avatarRadius',
    'customPalette', 'customVideo', 'ambientFx', 'ambientDensity', 'composerAura',
    'typingSparks', 'companionEnabled', 'companionPreset', 'companionDock',
    'companionSize', 'companionQuips', 'companionCustom', 'companionChar', 'chatFont',
    'chatFontSize', 'bubbleRadius', 'autoColorScheme', 'dayTheme', 'nightTheme', 'language',
    'colorMode', 'accentMode', 'horizonGlow'
  ];

  const CHECK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

  const INPUT_STYLES = {
    'sync': {
      label: 'Synced Ornament Frame',
      desc: 'Follows the active theme borders & decorative SVG ornament'
    },
    'double_gold': {
      label: 'Amber Gold Double Border',
      desc: 'Warm metallic double border with corner filigree'
    },
    'glass': {
      label: 'Translucent Crystal Glass',
      desc: 'Lets more of your background artwork shine through'
    },
    'minimal': {
      label: 'Minimal Clean',
      desc: 'Sleek subtle border without top decorative stickers'
    }
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeCssUrl(url) {
    const cleaned = String(url || '').replace(/[\x00-\x1f\x7f]/g, '').trim();
    if (!cleaned) return '';
    const encodeChars = (s) => s
      .replace(/\\/g, '%5C')
      .replace(/"/g, '%22')
      .replace(/'/g, '%27')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29')
      .replace(/</g, '%3C')
      .replace(/>/g, '%3E')
      .replace(/;/g, '%3B');
    const dm = cleaned.match(DATA_IMAGE_PREFIX_RE);
    if (dm) {
      return dm[1] + encodeChars(dm[2]);
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
      if (!/^(https?:\/\/|theme-asset:\/\/)/i.test(cleaned)) {
        return '';
      }
      if (/^theme-asset:\/\//i.test(cleaned)) {
        const name = cleaned.slice('theme-asset://'.length);
        return SAFE_THEME_ASSET_RE.test(name) ? cleaned : '';
      }
      return encodeChars(cleaned);
    }
    return encodeChars(cleaned);
  }

  function sanitizeMediaUrl(val, opts) {
    if (typeof val !== 'string') return '';
    const trimmed = val.replace(/[\x00-\x1f\x7f]/g, '').trim();
    if (!trimmed) return '';
    if (opts && opts.allowNone && trimmed === 'none') return 'none';
    if (DATA_IMAGE_PREFIX_RE.test(trimmed)) {
      return safeCssUrl(trimmed);
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return safeCssUrl(trimmed);
    }
    if (/^theme-asset:\/\//i.test(trimmed)) {
      const name = trimmed.slice('theme-asset://'.length);
      return SAFE_THEME_ASSET_RE.test(name) ? trimmed : '';
    }
    if (SAFE_MEDIA_FILENAME_RE.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function safeCssToken(val) {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > 260) return '';
    if (/["'\\;{}<>\r\n\x00-\x1f\x7f]|url\s*\(|image-set\s*\(|expression\s*\(|@import/i.test(trimmed)) return '';
    return trimmed;
  }

  function safeFontFamily(val) {
    if (typeof val !== 'string') return '';
    const cleaned = val.trim().replace(/[;{}<>()[\]\r\n\\]/g, '').slice(0, 120);
    if (!cleaned || /url\s*\(|expression/i.test(cleaned)) return '';
    return cleaned;
  }

  function sanitizePalette(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    let count = 0;
    for (let i = 0; i < PALETTE_STRING_KEYS.length; i++) {
      const k = PALETTE_STRING_KEYS[i];
      const safe = safeCssToken(raw[k]);
      if (safe) {
        out[k] = safe;
        count++;
      }
    }
    if (typeof raw.isLight === 'boolean') {
      out.isLight = raw.isLight;
      count++;
    }
    return count > 0 ? out : null;
  }

  function sanitizeCompanionCustom(raw) {
    const base = { idle: '', working: '', done: '' };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    ['idle', 'working', 'done'].forEach((k) => {
      if (hasOwn(raw, k) && typeof raw[k] === 'string') {
        base[k] = sanitizeMediaUrl(raw[k], { allowNone: false });
      }
    });
    return base;
  }

  function sanitizeLanguage(v) {
    return v === 'vi' ? 'vi' : 'en';
  }

  function sanitizeHexColor(v, fallback, allowEmpty) {
    if (typeof v !== 'string') return fallback;
    const s = v.trim();
    if (!s) return allowEmpty ? '' : fallback;
    return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s) ? s : fallback;
  }

  function sanitizeCompanionChar(raw) {
    if (_AGY.mod && _AGY.mod.charBuilder && typeof _AGY.mod.charBuilder.sanitizeChar === 'function') {
      try { return _AGY.mod.charBuilder.sanitizeChar(raw); } catch (e) {}
    }
    const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const bodies = ['cat', 'fox', 'bunny', 'bot', 'ghost', 'slime'];
    const ears = ['none', 'pointy', 'round', 'floppy', 'antenna', 'horns'];
    const eyes = ['sparkle', 'happy', 'chill', 'visor', 'star', 'sleepy'];
    const mouths = ['smile', 'cat', 'open', 'smirk', 'none'];
    const accs = ['none', 'headphones', 'halo', 'crown', 'glasses', 'bow', 'cap'];
    return {
      name: typeof r.name === 'string' ? r.name.trim().slice(0, 24) : 'Mochi',
      body: bodies.includes(r.body) ? r.body : 'cat',
      ears: ears.includes(r.ears) ? r.ears : 'pointy',
      eyes: eyes.includes(r.eyes) ? r.eyes : 'sparkle',
      mouth: mouths.includes(r.mouth) ? r.mouth : 'cat',
      accessory: accs.includes(r.accessory) ? r.accessory : 'none',
      bodyColor: sanitizeHexColor(r.bodyColor, '#1e293b', false),
      accentColor: sanitizeHexColor(r.accentColor, '', true),
      cheekColor: sanitizeHexColor(r.cheekColor, '#f472b6', true),
      customQuips: typeof r.customQuips === 'string' ? r.customQuips.trim().slice(0, 320) : ''
    };
  }

  function parseFiniteInt(val, fallback) {
    if (val === undefined || val === null || val === '') return fallback;
    const n = parseInt(val, 10);
    return Number.isFinite(n) ? n : fallback;
  }

  function clampInt(val, min, max, fallback) {
    const n = parseFiniteInt(val, fallback);
    return Math.min(max, Math.max(min, n));
  }

  function readBool(storageKey, initVal, fallback) {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) return raw === 'true';
    if (typeof initVal === 'boolean') return initVal;
    return fallback;
  }

  function readJson(storageKey, initVal) {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) {
      if (raw === '' || raw === 'null') return null;
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    return initVal !== undefined ? initVal : null;
  }

  function resolveThemeKey(name, fallback) {
    if (hasOwn(THEMES, name)) return name;
    if (hasOwn(THEMES, fallback)) return fallback;
    return DEFAULT_THEME_KEY;
  }

  function getState() {
    const init = window.__AGY_INITIAL_CONFIG__ || {};
    const themeName = resolveThemeKey(localStorage.getItem(STORAGE_THEME) || init.themeName, DEFAULT_THEME_KEY);
    const bubbleName = resolveThemeKey(localStorage.getItem(STORAGE_BUBBLE) || init.bubbleName, themeName);
    const rawInput = localStorage.getItem(STORAGE_INPUT) || init.inputStyle || 'sync';
    const inputStyle = hasOwn(INPUT_STYLES, rawInput) ? rawInput : 'sync';
    const dimming = clampInt(localStorage.getItem(STORAGE_DIMMING) ?? init.dimming, 15, 92, 69);
    const wpEnabled = readBool(STORAGE_WP_ENABLED, init.wpEnabled, true);
    const customWp = sanitizeMediaUrl(localStorage.getItem(STORAGE_CUSTOM_WP) ?? init.customWp ?? '', { allowNone: false });
    const userAvatar = sanitizeMediaUrl(localStorage.getItem(STORAGE_USER_AVATAR) ?? init.userAvatar ?? '', { allowNone: true });
    const agentAvatar = sanitizeMediaUrl(localStorage.getItem(STORAGE_AGENT_AVATAR) ?? init.agentAvatar ?? '', { allowNone: true });
    const glassBlur = clampInt(localStorage.getItem(STORAGE_GLASS_BLUR) ?? init.glassBlur, 0, 16, 3);
    const avatarSize = clampInt(localStorage.getItem(STORAGE_AVATAR_SIZE) ?? init.avatarSize, 22, 52, 32);
    const avatarRadius = clampInt(localStorage.getItem(STORAGE_AVATAR_RADIUS) ?? init.avatarRadius, 0, 50, 50);

    const customPalette = sanitizePalette(readJson(STORAGE_CUSTOM_PALETTE, init.customPalette));
    const customVideo = String(localStorage.getItem(STORAGE_CUSTOM_VIDEO) ?? init.customVideo ?? '').trim();
    const rawFx = String(localStorage.getItem(STORAGE_AMBIENT_FX) ?? init.ambientFx ?? 'off');
    const ambientFx = VALID_AMBIENT_FX.has(rawFx) ? rawFx : 'off';
    const rawDensity = String(localStorage.getItem(STORAGE_AMBIENT_DENSITY) ?? init.ambientDensity ?? 'medium');
    const ambientDensity = VALID_DENSITY.has(rawDensity) ? rawDensity : 'medium';
    const composerAura = readBool(STORAGE_COMPOSER_AURA, init.composerAura, false);
    const typingSparks = readBool(STORAGE_TYPING_SPARKS, init.typingSparks, false);

    const companionEnabled = readBool(STORAGE_COMPANION_ENABLED, init.companionEnabled, false);
    const rawPreset = String(localStorage.getItem(STORAGE_COMPANION_PRESET) ?? init.companionPreset ?? 'astro_cat');
    const companionPreset = isValidCompanionPreset(rawPreset) ? rawPreset : 'astro_cat';
    const rawDock = String(localStorage.getItem(STORAGE_COMPANION_DOCK) ?? init.companionDock ?? 'composer');
    const companionDock = VALID_COMPANION_DOCK.has(rawDock) ? rawDock : 'composer';
    const companionSize = clampInt(localStorage.getItem(STORAGE_COMPANION_SIZE) ?? init.companionSize, 44, 128, 68);
    const companionQuips = readBool(STORAGE_COMPANION_QUIPS, init.companionQuips, true);
    const companionCustom = sanitizeCompanionCustom(readJson(STORAGE_COMPANION_CUSTOM, init.companionCustom));
    const companionChar = sanitizeCompanionChar(readJson(STORAGE_COMPANION_CHAR, init.companionChar));

    const chatFont = safeFontFamily(localStorage.getItem(STORAGE_CHAT_FONT) ?? init.chatFont ?? '');
    const rawFontSize = parseFiniteInt(localStorage.getItem(STORAGE_CHAT_FONT_SIZE) ?? init.chatFontSize, 0);
    const chatFontSize = rawFontSize > 0 ? clampInt(rawFontSize, 13, 17, 0) : 0;
    const rawBubbleRad = parseFiniteInt(localStorage.getItem(STORAGE_BUBBLE_RADIUS) ?? init.bubbleRadius, 0);
    const bubbleRadius = rawBubbleRad > 0 ? clampInt(rawBubbleRad, 6, 20, 0) : 0;

    const autoColorScheme = readBool(STORAGE_AUTO_SCHEME, init.autoColorScheme, false);
    const defaultDay = hasOwn(THEMES, 'Porcelain Daylight') ? 'Porcelain Daylight' : DEFAULT_THEME_KEY;
    const defaultNight = hasOwn(THEMES, 'WLOP Cosmic') ? 'WLOP Cosmic' : DEFAULT_THEME_KEY;
    const dayTheme = resolveThemeKey(localStorage.getItem(STORAGE_DAY_THEME) || init.dayTheme, defaultDay);
    const nightTheme = resolveThemeKey(localStorage.getItem(STORAGE_NIGHT_THEME) || init.nightTheme, defaultNight);
    const language = sanitizeLanguage(localStorage.getItem(STORAGE_LANGUAGE) ?? init.language ?? 'en');
    const savedColorMode = localStorage.getItem(STORAGE_COLOR_MODE);
    const hasLegacyPresetState = Boolean(
      localStorage.getItem(STORAGE_THEME) ||
      (typeof init.themeName === 'string' && init.themeName.trim())
    );
    const defaultColorMode = hasLegacyPresetState ? 'preset' : 'follow_host';
    const rawColorMode = String(savedColorMode ?? init.colorMode ?? defaultColorMode);
    const colorMode = rawColorMode === 'follow_host' ? 'follow_host' : 'preset';
    const rawAccentMode = String(localStorage.getItem(STORAGE_ACCENT_MODE) ?? init.accentMode ?? 'theme');
    const accentMode = rawAccentMode === 'follow_model' ? 'follow_model' : 'theme';
    const horizonGlow = readBool(STORAGE_HORIZON_GLOW, init.horizonGlow, false);

    return {
      themeName, bubbleName, inputStyle, dimming, wpEnabled, customWp,
      userAvatar, agentAvatar, glassBlur, avatarSize, avatarRadius,
      customPalette, customVideo, ambientFx, ambientDensity, composerAura,
      typingSparks, companionEnabled, companionPreset, companionDock,
      companionSize, companionQuips, companionCustom, companionChar, chatFont,
      chatFontSize, bubbleRadius, autoColorScheme, dayTheme, nightTheme, language,
      colorMode, accentMode, horizonGlow
    };
  }

  function normalizeState(raw) {
    const themeName = resolveThemeKey(raw.themeName, DEFAULT_THEME_KEY);
    const bubbleName = resolveThemeKey(raw.bubbleName, themeName);
    const inputStyle = hasOwn(INPUT_STYLES, raw.inputStyle) ? raw.inputStyle : 'sync';
    const dimming = clampInt(raw.dimming, 15, 92, 69);
    const wpEnabled = Boolean(raw.wpEnabled);
    const customWp = sanitizeMediaUrl(raw.customWp, { allowNone: false });
    const userAvatar = sanitizeMediaUrl(raw.userAvatar, { allowNone: true });
    const agentAvatar = sanitizeMediaUrl(raw.agentAvatar, { allowNone: true });
    const glassBlur = clampInt(raw.glassBlur, 0, 16, 3);
    const avatarSize = clampInt(raw.avatarSize, 22, 52, 32);
    const avatarRadius = clampInt(raw.avatarRadius, 0, 50, 50);

    const customPalette = sanitizePalette(raw.customPalette);
    const customVideo = typeof raw.customVideo === 'string' ? raw.customVideo.trim() : '';
    const ambientFx = VALID_AMBIENT_FX.has(raw.ambientFx) ? raw.ambientFx : 'off';
    const ambientDensity = VALID_DENSITY.has(raw.ambientDensity) ? raw.ambientDensity : 'medium';
    const composerAura = Boolean(raw.composerAura);
    const typingSparks = Boolean(raw.typingSparks);

    const companionEnabled = Boolean(raw.companionEnabled);
    const companionPreset = isValidCompanionPreset(raw.companionPreset) ? raw.companionPreset : 'astro_cat';
    const companionDock = VALID_COMPANION_DOCK.has(raw.companionDock) ? raw.companionDock : 'composer';
    const companionSize = clampInt(raw.companionSize, 44, 128, 68);
    const companionQuips = raw.companionQuips !== undefined ? Boolean(raw.companionQuips) : true;
    const companionCustom = sanitizeCompanionCustom(raw.companionCustom);
    const companionChar = sanitizeCompanionChar(raw.companionChar);

    const chatFont = safeFontFamily(raw.chatFont || '');
    const rawFs = parseFiniteInt(raw.chatFontSize, 0);
    const chatFontSize = rawFs > 0 ? clampInt(rawFs, 13, 17, 0) : 0;
    const rawBr = parseFiniteInt(raw.bubbleRadius, 0);
    const bubbleRadius = rawBr > 0 ? clampInt(rawBr, 6, 20, 0) : 0;

    const autoColorScheme = Boolean(raw.autoColorScheme);
    const defaultDay = hasOwn(THEMES, 'Porcelain Daylight') ? 'Porcelain Daylight' : DEFAULT_THEME_KEY;
    const defaultNight = hasOwn(THEMES, 'WLOP Cosmic') ? 'WLOP Cosmic' : DEFAULT_THEME_KEY;
    const dayTheme = resolveThemeKey(raw.dayTheme, defaultDay);
    const nightTheme = resolveThemeKey(raw.nightTheme, defaultNight);
    const language = sanitizeLanguage(raw.language);
    const colorMode = raw.colorMode === 'follow_host' ? 'follow_host' : 'preset';
    const accentMode = raw.accentMode === 'follow_model' ? 'follow_model' : 'theme';
    const horizonGlow = Boolean(raw.horizonGlow);

    return {
      themeName, bubbleName, inputStyle, dimming, wpEnabled, customWp,
      userAvatar, agentAvatar, glassBlur, avatarSize, avatarRadius,
      customPalette, customVideo, ambientFx, ambientDensity, composerAura,
      typingSparks, companionEnabled, companionPreset, companionDock,
      companionSize, companionQuips, companionCustom, companionChar, chatFont,
      chatFontSize, bubbleRadius, autoColorScheme, dayTheme, nightTheme, language,
      colorMode, accentMode, horizonGlow
    };
  }

  function shouldApplyCustomPalette(st, baseTheme) {
    return Boolean(st && st.customPalette && Boolean(st.customPalette.isLight) === Boolean(baseTheme && baseTheme.isLight));
  }

  function getEffectiveTheme(stOverride) {
    const st = stOverride || getState();
    if (st.colorMode === 'follow_host' && _AGY.mod.hostBridge && typeof _AGY.mod.hostBridge.readHostTheme === 'function') {
      try { return _AGY.mod.hostBridge.readHostTheme(); } catch (e) {}
    }
    const base = (hasOwn(THEMES, st.themeName) ? THEMES[st.themeName] : THEMES[DEFAULT_THEME_KEY]) || {};
    if (shouldApplyCustomPalette(st, base)) {
      return { ...base, ...st.customPalette };
    }
    return base;
  }

  function resolveThemeAssetUrl(val) {
    if (!val || typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed) return '';
    if (!trimmed.startsWith('theme-asset://')) return trimmed;
    const name = trimmed.slice('theme-asset://'.length);
    if (!SAFE_THEME_ASSET_RE.test(name)) return '';
    const api = window.__AGY_MEDIA_API__;
    if (api && api.baseUrl && api.token) {
      return `${api.baseUrl}/theme-assets/${encodeURIComponent(name)}?t=${encodeURIComponent(api.token)}`;
    }
    return '';
  }

  function resolveMediaUrl(filename) {
    if (!filename || typeof filename !== 'string') return '';
    const trimmed = filename.replace(/[\x00-\x1f\x7f]/g, '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return safeCssUrl(trimmed);
    }
    if (!SAFE_MEDIA_FILENAME_RE.test(trimmed)) return '';
    const api = window.__AGY_MEDIA_API__;
    if (api && api.baseUrl && api.token) {
      return `${api.baseUrl}/media/${encodeURIComponent(trimmed)}?t=${encodeURIComponent(api.token)}`;
    }
    return '';
  }

  function resolveAssetUrl(relPath) {
    if (!relPath || typeof relPath !== 'string') return '';
    const trimmed = relPath.trim().replace(/^\/+/, '');
    if (!trimmed) return '';
    if (
      trimmed.includes('..') ||
      trimmed.includes('\\') ||
      trimmed.includes('\0') ||
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ||
      !/^[a-z0-9_/-]+\.(webp|png|gif)$/.test(trimmed)
    ) {
      return '';
    }
    const api = window.__AGY_MEDIA_API__;
    if (api && api.baseUrl && api.token) {
      return `${api.baseUrl}/assets/${trimmed}?t=${encodeURIComponent(api.token)}`;
    }
    return '';
  }

  async function uploadMediaFile(file, prefix) {
    const api = window.__AGY_MEDIA_API__;
    if (!api || !api.baseUrl || !api.token) {
      throw new Error('Loopback media server unavailable (ensure theme_daemon.js is running).');
    }
    if (!file || typeof file.name !== 'string') {
      throw new Error('Invalid file.');
    }
    const dotIdx = file.name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
    if (!VALID_MEDIA_EXTS.has(ext)) {
      throw new Error('Unsupported file type: ' + (ext || 'unknown'));
    }
    const rawBase = (dotIdx >= 0 ? file.name.slice(0, dotIdx) : file.name)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 40) || 'asset';
    const safePrefix = String(prefix || 'media').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'media';
    const safeName = `${safePrefix}_${Date.now()}_${rawBase}${ext}`;
    const url = `${api.baseUrl}/upload?t=${encodeURIComponent(api.token)}&name=${encodeURIComponent(safeName)}`;
    const res = await fetch(url, { method: 'POST', body: file });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      throw new Error((data && data.error) || ('Upload failed (HTTP ' + res.status + ')'));
    }
    return {
      ok: true,
      filename: (data && data.filename) || safeName,
      size: (data && data.size) || file.size || 0
    };
  }

  async function deleteMediaFile(filename) {
    const api = window.__AGY_MEDIA_API__;
    if (!filename || !api || !api.baseUrl || !api.token) return false;
    try {
      const url = `${api.baseUrl}/media/${encodeURIComponent(filename)}?t=${encodeURIComponent(api.token)}`;
      const res = await fetch(url, { method: 'DELETE' });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  // Downscale custom wallpaper uploads to max 2560px WebP so localStorage (5MB limit) & theme_config.json stay fast
  function compressWallpaperFile(file, callback) {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 2560;
          const natW = img.naturalWidth || 1920;
          const natH = img.naturalHeight || 1080;
          const longest = Math.max(natW, natH);
          const scale = longest > maxDim ? maxDim / longest : 1;
          const w = Math.max(1, Math.round(natW * scale));
          const h = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            callback(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL('image/webp', 0.86);
          if (out && out.startsWith('data:image/webp') && (scale < 1 || out.length < rawUrl.length)) {
            callback(out);
          } else {
            callback(rawUrl);
          }
        } catch (e) {
          callback(rawUrl);
        }
      };
      img.onerror = () => callback(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  // Downscale user/agent avatar uploads to 192x192 WebP once so theme_config.json stays tiny
  function compressAvatarFile(file, callback) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 192;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const natW = img.naturalWidth || size;
          const natH = img.naturalHeight || size;
          const side = Math.min(natW, natH);
          const sx = Math.max(0, Math.floor((natW - side) / 2));
          const sy = Math.max(0, Math.floor((natH - side) / 2));
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          const out = canvas.toDataURL('image/webp', 0.88);
          callback(out && out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/png'));
        } catch (e) {
          callback(String(reader.result || ''));
        }
      };
      img.onerror = () => callback(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  function syncShellWallpaperVar(shellEl, safeUrl) {
    if (!shellEl) return;
    if (safeUrl) {
      const wpKey = `${safeUrl.length}:${safeUrl.slice(0, 64)}:${safeUrl.slice(-32)}`;
      if (shellEl.dataset.agyWpKey !== wpKey || !shellEl.style.getPropertyValue('--agy-wp-image')) {
        shellEl.style.setProperty('--agy-wp-image', 'url("' + safeUrl + '")');
        shellEl.dataset.agyWpKey = wpKey;
      }
    } else {
      if (shellEl.dataset.agyWpKey) delete shellEl.dataset.agyWpKey;
      shellEl.style.removeProperty('--agy-wp-image');
    }
  }

  const GLASS_LAYER_ID = 'agy-glass-layer';
  const HOLE_LAYER_ID = 'agy-hole-layer';

  function getOverlayCache() {
    if (!window.__AGY_OVERLAY_CACHE__) {
      window.__AGY_OVERLAY_CACHE__ = {
        glassEl: null,
        glassClip: null,
        glassDisplay: null,
        glassBgImage: null,
        glassBgColor: null,
        holeEl: null,
        holeClip: null,
        holeDisplay: null,
        fxHoleClip: null,
      };
    }
    return window.__AGY_OVERLAY_CACHE__;
  }

  function resetOverlayCache() {
    window.__AGY_OVERLAY_CACHE__ = null;
  }

  function ensureOverlayLayer(shell, id) {
    if (!shell) return null;
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.setAttribute('aria-hidden', 'true');
      shell.appendChild(el);
    } else if (el.parentElement !== shell) {
      shell.appendChild(el);
    }
    return el;
  }

  function writeGlassLayer(shell, patch) {
    const el = ensureOverlayLayer(shell, GLASS_LAYER_ID);
    if (!el) return null;
    const cache = getOverlayCache();
    if (cache.glassEl !== el) {
      cache.glassEl = el;
      cache.glassClip = null;
      cache.glassDisplay = null;
      cache.glassBgImage = null;
      cache.glassBgColor = null;
    }
    if (patch.display !== undefined && cache.glassDisplay !== patch.display) {
      el.style.display = patch.display;
      cache.glassDisplay = patch.display;
    }
    if (patch.clipPath !== undefined && cache.glassClip !== patch.clipPath) {
      el.style.clipPath = patch.clipPath;
      cache.glassClip = patch.clipPath;
    }
    if (patch.backgroundImage !== undefined && cache.glassBgImage !== patch.backgroundImage) {
      el.style.backgroundImage = patch.backgroundImage;
      cache.glassBgImage = patch.backgroundImage;
    }
    if (patch.backgroundColor !== undefined && cache.glassBgColor !== patch.backgroundColor) {
      el.style.backgroundColor = patch.backgroundColor;
      cache.glassBgColor = patch.backgroundColor;
    }
    return el;
  }

  function writeHoleLayer(shell, patch) {
    const el = ensureOverlayLayer(shell, HOLE_LAYER_ID);
    if (!el) return null;
    const cache = getOverlayCache();
    if (cache.holeEl !== el) {
      cache.holeEl = el;
      cache.holeClip = null;
      cache.holeDisplay = null;
    }
    if (patch.display !== undefined && cache.holeDisplay !== patch.display) {
      el.style.display = patch.display;
      cache.holeDisplay = patch.display;
    }
    if (patch.clipPath !== undefined && cache.holeClip !== patch.clipPath) {
      el.style.clipPath = patch.clipPath;
      cache.holeClip = patch.clipPath;
    }
    return el;
  }

  // Pre-bake L-shaped header/sidebar glass blur once per theme/dimming change to avoid per-frame GPU backdrop readback
  function syncPrebakedGlass(wpUrl, overlayRgb, overlayAlpha, tintBg, blurStr) {
    const shell = document.querySelector('.agy-shell');
    if (!wpUrl) {
      window.__AGY_LAST_GLASS__ = null;
      const glassEl = document.getElementById(GLASS_LAYER_ID);
      if (glassEl) {
        const cache = getOverlayCache();
        if (cache.glassEl !== glassEl) {
          cache.glassEl = glassEl;
          cache.glassDisplay = null;
          cache.glassBgImage = null;
          cache.glassBgColor = null;
        }
        if (cache.glassDisplay !== 'none') {
          glassEl.style.display = 'none';
          cache.glassDisplay = 'none';
        }
        if (cache.glassBgImage !== 'none') {
          glassEl.style.backgroundImage = 'none';
          cache.glassBgImage = 'none';
        }
        if (cache.glassBgColor !== '') {
          glassEl.style.backgroundColor = '';
          cache.glassBgColor = '';
        }
      }
      return;
    }
    const safeTint = tintBg || '';
    const key = `${wpUrl.slice(0, 128)}|${wpUrl.slice(-32)}|${wpUrl.length}|${overlayRgb}|${overlayAlpha.toFixed(3)}|${safeTint}|${blurStr}`;
    window.__AGY_BLUR_CACHE__ = window.__AGY_BLUR_CACHE__ || {};
    const cached = window.__AGY_BLUR_CACHE__[key];
    if (cached) {
      window.__AGY_LAST_GLASS__ = { key, url: cached, tintBg: safeTint };
      if (shell) {
        writeGlassLayer(shell, {
          display: '',
          backgroundImage: 'url("' + cached + '")',
          backgroundColor: safeTint,
        });
      }
      return;
    }
    window.__AGY_LAST_GLASS__ = { key, url: null, tintBg: safeTint };
    if (shell) {
      writeGlassLayer(shell, {
        display: '',
        backgroundImage: 'none',
        backgroundColor: safeTint,
      });
    }
    const img = new Image();
    if (/^https?:\/\//i.test(wpUrl)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = 640;
        const h = Math.max(180, Math.round((img.naturalHeight || 1440) * (w / (img.naturalWidth || 2560))));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const pxMatch = String(blurStr !== undefined ? blurStr : '3px').match(/(\d+(?:\.\d+)?)/);
        const scaledBlur = Math.max(0, Math.min(16, Math.round((pxMatch ? parseFloat(pxMatch[1]) : 3) * 0.75)));
        ctx.filter = scaledBlur > 0 ? `blur(${scaledBlur}px)` : 'none';
        ctx.drawImage(img, -12, -12, w + 24, h + 24);
        ctx.filter = 'none';
        ctx.fillStyle = `rgba(${overlayRgb}, ${overlayAlpha})`;
        ctx.fillRect(0, 0, w, h);
        if (safeTint) {
          ctx.fillStyle = safeTint;
          ctx.fillRect(0, 0, w, h);
        }
        const baked = canvas.toDataURL('image/webp', 0.85);
        const cache = window.__AGY_BLUR_CACHE__ || (window.__AGY_BLUR_CACHE__ = {});
        const keys = Object.keys(cache);
        while (keys.length >= BLUR_CACHE_MAX) {
          delete cache[keys.shift()];
        }
        cache[key] = baked;
        if (window.__AGY_LAST_GLASS__ && window.__AGY_LAST_GLASS__.key === key) {
          window.__AGY_LAST_GLASS__.url = baked;
          const curShell = document.querySelector('.agy-shell');
          if (curShell) {
            writeGlassLayer(curShell, {
              display: '',
              backgroundImage: 'url("' + baked + '")',
              backgroundColor: safeTint,
            });
          }
        }
      } catch (e) {}
    };
    img.src = wpUrl;
  }

  function flushPendingSave() {
    if (window.__AGY_SAVE_TIMER__) {
      clearTimeout(window.__AGY_SAVE_TIMER__);
      window.__AGY_SAVE_TIMER__ = 0;
    }
    const pending = window.__AGY_PENDING_SAVE_JSON__;
    window.__AGY_PENDING_SAVE_JSON__ = null;
    if (pending && window.agySaveThemeConfig) {
      try {
        window.agySaveThemeConfig(pending);
      } catch (e) {}
    }
  }

  function persistState(st, overrides, opts = {}) {
    window.__AGY_INITIAL_CONFIG__ = { ...st };
    try {
      localStorage.setItem(STORAGE_THEME, st.themeName);
      localStorage.setItem(STORAGE_BUBBLE, st.bubbleName);
      localStorage.setItem(STORAGE_INPUT, st.inputStyle);
      localStorage.setItem(STORAGE_DIMMING, String(st.dimming));
      localStorage.setItem(STORAGE_WP_ENABLED, String(st.wpEnabled));
      if (overrides.customWp !== undefined) localStorage.setItem(STORAGE_CUSTOM_WP, st.customWp);
      if (overrides.userAvatar !== undefined) localStorage.setItem(STORAGE_USER_AVATAR, st.userAvatar);
      if (overrides.agentAvatar !== undefined) localStorage.setItem(STORAGE_AGENT_AVATAR, st.agentAvatar);
      if (overrides.glassBlur !== undefined) localStorage.setItem(STORAGE_GLASS_BLUR, String(st.glassBlur));
      if (overrides.avatarSize !== undefined) localStorage.setItem(STORAGE_AVATAR_SIZE, String(st.avatarSize));
      if (overrides.avatarRadius !== undefined) localStorage.setItem(STORAGE_AVATAR_RADIUS, String(st.avatarRadius));

      if (overrides.customPalette !== undefined) {
        localStorage.setItem(STORAGE_CUSTOM_PALETTE, st.customPalette ? JSON.stringify(st.customPalette) : 'null');
      }
      if (overrides.customVideo !== undefined) localStorage.setItem(STORAGE_CUSTOM_VIDEO, st.customVideo);
      if (overrides.ambientFx !== undefined) localStorage.setItem(STORAGE_AMBIENT_FX, st.ambientFx);
      if (overrides.ambientDensity !== undefined) localStorage.setItem(STORAGE_AMBIENT_DENSITY, st.ambientDensity);
      if (overrides.composerAura !== undefined) localStorage.setItem(STORAGE_COMPOSER_AURA, String(st.composerAura));
      if (overrides.typingSparks !== undefined) localStorage.setItem(STORAGE_TYPING_SPARKS, String(st.typingSparks));
      if (overrides.companionEnabled !== undefined) localStorage.setItem(STORAGE_COMPANION_ENABLED, String(st.companionEnabled));
      if (overrides.companionPreset !== undefined) localStorage.setItem(STORAGE_COMPANION_PRESET, st.companionPreset);
      if (overrides.companionDock !== undefined) localStorage.setItem(STORAGE_COMPANION_DOCK, st.companionDock);
      if (overrides.companionSize !== undefined) localStorage.setItem(STORAGE_COMPANION_SIZE, String(st.companionSize));
      if (overrides.companionQuips !== undefined) localStorage.setItem(STORAGE_COMPANION_QUIPS, String(st.companionQuips));
      if (overrides.companionCustom !== undefined) {
        localStorage.setItem(STORAGE_COMPANION_CUSTOM, JSON.stringify(st.companionCustom));
      }
      if (overrides.companionChar !== undefined) {
        localStorage.setItem(STORAGE_COMPANION_CHAR, JSON.stringify(st.companionChar));
      }
      if (overrides.chatFont !== undefined) localStorage.setItem(STORAGE_CHAT_FONT, st.chatFont);
      if (overrides.chatFontSize !== undefined) localStorage.setItem(STORAGE_CHAT_FONT_SIZE, String(st.chatFontSize));
      if (overrides.bubbleRadius !== undefined) localStorage.setItem(STORAGE_BUBBLE_RADIUS, String(st.bubbleRadius));
      if (overrides.autoColorScheme !== undefined) localStorage.setItem(STORAGE_AUTO_SCHEME, String(st.autoColorScheme));
      if (overrides.dayTheme !== undefined) localStorage.setItem(STORAGE_DAY_THEME, st.dayTheme);
      if (overrides.nightTheme !== undefined) localStorage.setItem(STORAGE_NIGHT_THEME, st.nightTheme);
      if (overrides.language !== undefined) localStorage.setItem(STORAGE_LANGUAGE, st.language);
      if (overrides.colorMode !== undefined) localStorage.setItem(STORAGE_COLOR_MODE, st.colorMode);
      if (overrides.accentMode !== undefined) localStorage.setItem(STORAGE_ACCENT_MODE, st.accentMode);
      if (overrides.horizonGlow !== undefined) localStorage.setItem(STORAGE_HORIZON_GLOW, String(st.horizonGlow));
    } catch (e) {}

    if (opts && opts.persist === false) return;

    if (window.agySaveThemeConfig) {
      const serialized = JSON.stringify(st);
      if (opts && opts.debouncePersist) {
        window.__AGY_PENDING_SAVE_JSON__ = serialized;
        if (window.__AGY_SAVE_TIMER__) clearTimeout(window.__AGY_SAVE_TIMER__);
        window.__AGY_SAVE_TIMER__ = setTimeout(flushPendingSave, 220);
      } else {
        if (window.__AGY_SAVE_TIMER__) {
          clearTimeout(window.__AGY_SAVE_TIMER__);
          window.__AGY_SAVE_TIMER__ = 0;
        }
        window.__AGY_PENDING_SAVE_JSON__ = null;
        try {
          window.agySaveThemeConfig(serialized);
        } catch (e) {}
      }
    }
  }

  function resetConfig() {
    const prev = getState();
    if (prev.customVideo) {
      deleteMediaFile(prev.customVideo).catch(() => {});
    }
    try {
      ALL_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem('agy_last_visual_profile_v5');
    } catch (e) {}
    const defaultDay = hasOwn(THEMES, 'Porcelain Daylight') ? 'Porcelain Daylight' : DEFAULT_THEME_KEY;
    const defaultNight = hasOwn(THEMES, 'WLOP Cosmic') ? 'WLOP Cosmic' : DEFAULT_THEME_KEY;
    return applyTheme({
      themeName: DEFAULT_THEME_KEY,
      bubbleName: DEFAULT_THEME_KEY,
      inputStyle: 'sync',
      dimming: 69,
      wpEnabled: true,
      customWp: '',
      userAvatar: '',
      agentAvatar: '',
      glassBlur: 3,
      avatarSize: 32,
      avatarRadius: 50,
      customPalette: null,
      customVideo: '',
      ambientFx: 'off',
      ambientDensity: 'medium',
      composerAura: false,
      typingSparks: false,
      companionEnabled: false,
      companionPreset: 'astro_cat',
      companionDock: 'composer',
      companionSize: 68,
      companionQuips: true,
      companionCustom: { idle: '', working: '', done: '' },
      companionChar: sanitizeCompanionChar(null),
      chatFont: '',
      chatFontSize: 0,
      bubbleRadius: 0,
      autoColorScheme: false,
      dayTheme: defaultDay,
      nightTheme: defaultNight,
      language: 'en',
      colorMode: 'follow_host',
      accentMode: 'theme',
      horizonGlow: false
    });
  }

  function applyTheme(overrides = {}, opts = {}) {
    const prevSt = getState();
    const mergedOverrides = { ...overrides };
    if (
      prevSt.colorMode === 'follow_host' &&
      mergedOverrides.colorMode === 'preset' &&
      mergedOverrides.themeName === undefined &&
      (mergedOverrides.autoColorScheme !== undefined ? Boolean(mergedOverrides.autoColorScheme) : prevSt.autoColorScheme) &&
      typeof window.matchMedia === 'function'
    ) {
      const isLightSys = Boolean(window.matchMedia('(prefers-color-scheme: light)').matches);
      const dayCandidate = resolveThemeKey(
        mergedOverrides.dayTheme || prevSt.dayTheme,
        hasOwn(THEMES, 'Porcelain Daylight') ? 'Porcelain Daylight' : DEFAULT_THEME_KEY
      );
      const nightCandidate = resolveThemeKey(
        mergedOverrides.nightTheme || prevSt.nightTheme,
        hasOwn(THEMES, 'WLOP Cosmic') ? 'WLOP Cosmic' : DEFAULT_THEME_KEY
      );
      const autoTarget = isLightSys ? dayCandidate : nightCandidate;
      if (hasOwn(THEMES, autoTarget)) {
        mergedOverrides.themeName = autoTarget;
        if (mergedOverrides.bubbleName === undefined) mergedOverrides.bubbleName = autoTarget;
      }
    }
    const st = normalizeState({ ...prevSt, ...mergedOverrides });
    persistState(st, mergedOverrides, opts);
    if (typeof _AGY.setLang === 'function') {
      _AGY.setLang(st.language);
    }

    const isFollowHost = st.colorMode === 'follow_host';
    const baseMainTheme = (hasOwn(THEMES, st.themeName) ? THEMES[st.themeName] : THEMES[DEFAULT_THEME_KEY]) || {};
    const applyPal = !isFollowHost && shouldApplyCustomPalette(st, baseMainTheme);
    const mainTheme = isFollowHost
      ? ((_AGY.mod.hostBridge && typeof _AGY.mod.hostBridge.readHostTheme === 'function')
        ? _AGY.mod.hostBridge.readHostTheme()
        : baseMainTheme)
      : (applyPal ? { ...baseMainTheme, ...st.customPalette } : baseMainTheme);
    const rawBubbleTheme = hasOwn(THEMES, st.bubbleName) ? THEMES[st.bubbleName] : baseMainTheme;
    const bubbleTheme = (applyPal && st.bubbleName === st.themeName)
      ? { ...rawBubbleTheme, ...st.customPalette }
      : rawBubbleTheme;
    const wpUrl = isFollowHost ? '' : (st.customWp || resolveThemeAssetUrl(mainTheme.wallpaper) || '');

    const oldLegacy = document.getElementById('antigravity-ho-ly-chibi-theme');
    if (oldLegacy) oldLegacy.remove();

    const styleRoot = document.head || document.documentElement;
    if (!styleRoot) return st;
    let styleEl = document.getElementById('antigravity-custom-theme-active');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'antigravity-custom-theme-active';
      styleRoot.appendChild(styleEl);
    }

    const overlayAlpha = mainTheme.clearBackdrop
      ? Math.min(0.92, Math.max(0.0, ((st.dimming - 10) / 82) * 0.85))
      : Math.min(0.92, Math.max(0.12, (st.dimming / 100) * 0.78));
    const overlayRgb = mainTheme.overlayRgb || '10, 7, 6';
    const bgPosition = mainTheme.bgPosition || 'center center';
    const secondaryGlowStop = mainTheme.secondaryGlow
      ? `, radial-gradient(circle at 22% 72%, ${mainTheme.secondaryGlow} 0%, transparent 55%)`
      : '';
    const safeWpUrl = wpUrl ? safeCssUrl(wpUrl) : '';
    window.__AGY_LAST_WP_URL__ = st.wpEnabled ? safeWpUrl : '';
    const shellForWp = document.querySelector('.agy-shell');
    syncShellWallpaperVar(shellForWp, window.__AGY_LAST_WP_URL__);

    let bgLayers = '';
    if (safeWpUrl) {
      bgLayers = mainTheme.clearBackdrop
        ? `linear-gradient(180deg, rgba(${overlayRgb}, ${overlayAlpha}) 0%, rgba(${overlayRgb}, ${overlayAlpha}) 100%), var(--agy-wp-image, none)`
        : `radial-gradient(circle at 75% 40%, ${mainTheme.glow} 0%, transparent 65%)${secondaryGlowStop}, linear-gradient(180deg, rgba(${overlayRgb}, ${overlayAlpha * 0.85}) 0%, rgba(${overlayRgb}, ${overlayAlpha}) 100%), var(--agy-wp-image, none)`;
    } else {
      bgLayers = mainTheme.pureBg || `radial-gradient(circle at 75% 30%, ${mainTheme.glow || 'rgba(56,189,248,0.2)'} 0%, transparent 60%), linear-gradient(160deg, rgba(${overlayRgb}, 0.96) 0%, #070910 100%)`;
    }

    const wpCss = st.wpEnabled ? `
      .agy-shell {
        background-image: ${bgLayers} !important;
        background-size: cover !important;
        background-position: ${bgPosition} !important;
        background-repeat: no-repeat !important;
        image-rendering: auto !important;
      }
      .agy-sheet,
      .agy-inset-shell,
      .browser-hole-opaque,
      [data-main-content-body="true"],
      [data-side-panel-body="true"],
      [class*="agy-inset-shell"],
      [class*="--shell-canvas"],
      .agy-shell div.absolute.bottom-0.pointer-events-none,
      .agy-shell [class*="z-50"] .pointer-events-none.right-full,
      .agy-shell .bg-background:not(.settings-modal-container):not(.settings-modal-container *):not(#agy-custom-theme-modal-dialog):not(#agy-custom-theme-modal-dialog *) {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
      #${HOLE_LAYER_ID} {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        contain: strict;
        display: none;
        background-image: ${bgLayers};
        background-size: cover;
        background-position: ${bgPosition};
        background-repeat: no-repeat;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] > :not([data-has-browser-hole="true"]):not([data-browser-hole]:not([data-browser-hole="false"])):not(.settings-modal-container):not(#${GLASS_LAYER_ID}):not(#${HOLE_LAYER_ID}),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] .browser-hole-opaque:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-pane-id]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-tiling-pane]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-main-content-header]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-side-panel-strip]:not([data-has-browser-hole="true"]) {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] :is([data-main-content-body], [data-side-panel-body]):not([data-has-browser-hole="true"]) {
        box-shadow: none !important;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-split-sash] {
        background: ${mainTheme.borderColor || 'rgba(56, 189, 248, 0.14)'} !important;
        background-image: none !important;
      }
    ` : `
      body:not([data-has-browser-hole="true"]) .agy-shell {
        background: rgb(${overlayRgb}) !important;
        background-image: none !important;
      }
      .agy-sheet,
      .agy-inset-shell,
      .browser-hole-opaque,
      [data-main-content-body="true"],
      [data-side-panel-body="true"],
      [class*="agy-inset-shell"],
      [class*="--shell-canvas"] {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] {
        background: transparent !important;
        background-image: none !important;
      }
      #${HOLE_LAYER_ID} {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        contain: strict;
        display: none;
        background: rgb(${overlayRgb});
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] > :not([data-has-browser-hole="true"]):not([data-browser-hole]:not([data-browser-hole="false"])):not(.settings-modal-container):not(#${GLASS_LAYER_ID}):not(#${HOLE_LAYER_ID}),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] .browser-hole-opaque:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-pane-id]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-tiling-pane]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-main-content-header]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-side-panel-strip]:not([data-has-browser-hole="true"]) {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
    `;

    const defaultCornerSvg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath d='M2 20 L2 6 Q2 2 6 2 L20 2' stroke='%23fbbf24' stroke-width='1.5' fill='none' opacity='0.65'/%3E%3Ccircle cx='6' cy='6' r='2' fill='%23fbbf24' opacity='0.75'/%3E%3C/svg%3E";
    const cornerFiligreeUrl = safeCssUrl(bubbleTheme.cornerSvg || defaultCornerSvg);
    const safeBubbleSticker = bubbleTheme.sticker ? safeCssUrl(bubbleTheme.sticker) : '';

    const bubbleStickerCss = safeBubbleSticker ? (bubbleTheme.isOrnament ? `
      .group\\/user-input-step {
        padding-top: 18px !important;
      }
      .agy-user-bubble-frame::before {
        content: "";
        position: absolute;
        top: ${bubbleTheme.stickerTop}px;
        right: ${bubbleTheme.stickerRight}px;
        width: ${bubbleTheme.stickerW}px;
        height: ${bubbleTheme.stickerH}px;
        background-image: url("${safeBubbleSticker}");
        background-size: contain;
        background-position: center;
        background-repeat: no-repeat;
        z-index: 25;
        pointer-events: none;
        transition: transform 0.2s ease;
      }
    ` : `
      .group\\/user-input-step {
        padding-top: ${Math.max(36, Math.abs(bubbleTheme.stickerTop || 0) + 8)}px !important;
      }
      .agy-user-bubble-frame::before {
        content: "";
        position: absolute;
        top: ${bubbleTheme.stickerTop}px;
        right: ${bubbleTheme.stickerRight}px;
        width: ${bubbleTheme.stickerW}px;
        height: ${bubbleTheme.stickerH}px;
        background-image: url("${safeBubbleSticker}");
        background-size: contain;
        background-position: bottom center;
        background-repeat: no-repeat;
        z-index: 25;
        pointer-events: none;
        transition: transform 0.2s ease;
      }
    `) : `
      .agy-user-bubble-frame::before { display: none !important; }
    `;

    const showInputSticker = st.inputStyle !== 'minimal' && safeBubbleSticker;
    const inputStickerCss = showInputSticker ? (bubbleTheme.isOrnament ? `
      .surface-composer {
        margin-top: 16px !important;
        overflow: visible !important;
      }
      .surface-composer::before {
        content: "";
        position: absolute;
        top: ${bubbleTheme.stickerTop}px;
        right: 16px;
        width: ${(bubbleTheme.stickerW || 0) + 8}px;
        height: ${(bubbleTheme.stickerH || 0) + 2}px;
        background-image: url("${safeBubbleSticker}");
        background-size: contain;
        background-position: center;
        background-repeat: no-repeat;
        z-index: 30;
        pointer-events: none;
      }
      .surface-composer::after {
        content: "";
        position: absolute;
        bottom: 3px;
        left: 4px;
        width: 16px;
        height: 16px;
        background-image: url("${cornerFiligreeUrl}");
        background-size: contain;
        background-repeat: no-repeat;
        transform: rotate(180deg);
        z-index: 25;
        pointer-events: none;
        opacity: 0.78;
      }
    ` : `
      .surface-composer {
        margin-top: 28px !important;
        overflow: visible !important;
      }
      .surface-composer::before {
        content: "";
        position: absolute;
        top: ${(bubbleTheme.stickerTop || 0) - 4}px;
        right: 16px;
        width: ${(bubbleTheme.stickerW || 0) + 6}px;
        height: ${(bubbleTheme.stickerH || 0) + 6}px;
        background-image: url("${safeBubbleSticker}");
        background-size: contain;
        background-position: bottom center;
        background-repeat: no-repeat;
        z-index: 30;
        pointer-events: none;
      }
      .surface-composer::after { display: none !important; }
    `) : `
      .surface-composer::before,
      .surface-composer::after { display: none !important; }
    `;

    const inputCardBg =
      st.inputStyle === 'glass'
        ? (bubbleTheme.inputGlassBg || 'rgba(20, 15, 13, 0.52)')
        : st.inputStyle === 'double_gold'
        ? 'linear-gradient(145deg, rgba(44, 28, 20, 0.90) 0%, rgba(24, 15, 12, 0.92) 100%)'
        : (bubbleTheme.inputCardBg || 'rgba(28, 19, 16, 0.88)');

    const inputOuterBorder =
      st.inputStyle === 'double_gold'
        ? 'linear-gradient(135deg, #f59e0b 0%, rgba(217, 119, 6, 0.35) 50%, #fbbf24 100%)'
        : bubbleTheme.frameBg;

    const sidebarBg = mainTheme.sidebarBg || 'rgba(14, 10, 8, 0.68)';
    const sidebarHoverBg = mainTheme.sidebarHoverBg || 'rgba(255, 255, 255, 0.08)';
    const btnBg = mainTheme.btnBg || 'rgba(48, 30, 22, 0.62)';
    const modalBg = mainTheme.modalBg || 'rgba(14, 12, 12, 0.96)';
    const innerBubbleBorder = bubbleTheme.isScroll
      ? '2px solid #78350f'
      : (bubbleTheme.innerBorder || '1px solid rgba(255, 255, 255, 0.06)');

    const isLight = Boolean(mainTheme.isLight);
    const uiInk = mainTheme.uiTextColor || (isLight ? '#0f172a' : 'rgba(248, 250, 252, 0.96)');
    const uiMutedInk = mainTheme.uiMutedColor || (isLight ? '#334155' : 'rgba(241, 245, 249, 0.92)');
    const uiShadow = isLight ? 'none' : '0 1px 4px rgba(0, 0, 0, 0.92), 0 0 8px rgba(0, 0, 0, 0.68)';
    const pillBg = mainTheme.pillBg || (isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(6, 11, 24, 0.78)');
    const pillHoverBg = mainTheme.pillHoverBg || (isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(10, 18, 38, 0.92)');
    const pillText = mainTheme.pillTextColor || (isLight ? '#0f172a' : '#f8fafc');
    const pillBorder = mainTheme.pillBorder || (isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)');
    const preCodeBg = isLight ? `rgba(${overlayRgb}, 0.72)` : `rgba(${overlayRgb}, 0.56)`;

    const effectiveUserAvatar = st.userAvatar === 'none' ? '' : safeCssUrl(st.userAvatar || mainTheme.userAvatar || '');
    const effectiveAgentAvatar = st.agentAvatar === 'none' ? '' : safeCssUrl(st.agentAvatar || mainTheme.agentAvatar || '');
    const avSize = Math.min(52, Math.max(22, Number(st.avatarSize) || 32));
    const avAgentSize = Math.max(22, avSize - 2);
    const avRadius = Math.min(50, Math.max(0, Number.isFinite(Number(st.avatarRadius)) ? Number(st.avatarRadius) : 50));

    const avatarCss = `
      ${effectiveUserAvatar ? `
      .agy-shell [data-testid="user-message"] {
        position: relative !important;
        padding-right: ${avSize + 10}px !important;
      }
      .agy-shell [data-testid="user-message"]::after {
        content: "";
        position: absolute;
        right: 0;
        bottom: 6px;
        width: ${avSize}px;
        height: ${avSize}px;
        border-radius: ${avRadius}%;
        background-image: url("${effectiveUserAvatar}");
        background-size: cover;
        background-position: center;
        border: 1.5px solid ${mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4), 0 0 8px ${mainTheme.glow};
        pointer-events: none;
      }
      ` : ''}
      ${effectiveAgentAvatar ? `
      .agy-shell [data-testid="agent-response"] {
        position: relative !important;
        padding-left: ${avAgentSize + 22}px !important;
        min-height: ${avAgentSize + 20}px !important;
      }
      .agy-shell [data-testid="agent-response"]::before {
        content: "";
        position: absolute;
        top: 12px;
        left: 12px;
        width: ${avAgentSize}px;
        height: ${avAgentSize}px;
        border-radius: ${avRadius}%;
        background-image: url("${effectiveAgentAvatar}");
        background-size: cover;
        background-position: center;
        border: 1.5px solid ${mainTheme.secondary || mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4), 0 0 8px ${mainTheme.secondaryGlow || mainTheme.glow};
        pointer-events: none;
      }
      ` : ''}
    `;

    const sidebarEnhanceCss = `
      .agy-shell .bg-sidebar :is(a, span, button) {
        color: ${uiInk} !important;
        text-shadow: ${!isLight && mainTheme.sidebarEnhanceText ? '0 1px 3px rgba(0, 0, 0, 0.88)' : 'none'};
      }
      .agy-shell .bg-sidebar .text-muted-foreground,
      .agy-shell .bg-sidebar .text-secondary-foreground {
        color: ${uiMutedInk} !important;
      }
    `;

    const aiCardCss = mainTheme.aiCardBg ? `
      .agy-shell [data-main-content-body="true"] {
        color: ${uiInk} !important;
      }
      .agy-shell [data-testid="agent-response"] {
        background: ${mainTheme.aiCardBg} !important;
        color: ${uiInk} !important;
        backdrop-filter: none !important;
        border: 1px solid ${mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)')} !important;
        border-radius: 14px !important;
        padding: 12px 16px !important;
        box-shadow: ${isLight ? '0 4px 14px rgba(15, 23, 42, 0.08)' : '0 4px 14px rgba(0, 0, 0, 0.28)'} !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .agy-shell [data-testid="agent-response"] .md-table-bleed,
      .agy-shell [data-testid="agent-response"] .md-table-host {
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        margin-inline: 0 !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] .md-table-scroll,
      .agy-shell [data-testid="agent-response"] :has(> table):not(.md-table-frame) {
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
        padding-bottom: 2px !important;
        box-sizing: border-box !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] .md-table-frame {
        width: fit-content !important;
        min-width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        transform: none !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-math-display, .katex-display) {
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        padding-bottom: 4px !important;
        box-sizing: border-box !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] :not(.md-math-display):not(.katex-display) > .katex {
        display: inline-block !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        vertical-align: middle !important;
        box-sizing: border-box !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, :has(> table):not(.md-table-frame), .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar {
        height: 8px !important;
        display: block !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, :has(> table):not(.md-table-frame), .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-track {
        background: ${isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)'} !important;
        border-radius: 9999px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, :has(> table):not(.md-table-frame), .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-thumb {
        background: ${isLight ? 'rgba(15, 23, 42, 0.34)' : 'rgba(148, 163, 184, 0.48)'} !important;
        border-radius: 9999px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, :has(> table):not(.md-table-frame), .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-thumb:hover {
        background: ${isLight ? 'rgba(15, 23, 42, 0.54)' : 'rgba(148, 163, 184, 0.72)'} !important;
      }
      .agy-shell [data-testid="agent-response"] table {
        width: 100% !important;
        min-width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        table-layout: auto !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] :is(th, td) {
        max-width: none !important;
        white-space: normal !important;
        word-break: normal !important;
        overflow-wrap: break-word !important;
        padding: 8px 12px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(td, th) .inline-pill-wrap {
        min-width: 0 !important;
      }
      .agy-shell [data-testid="agent-response"] :is(p, li, span, code, h1, h2, h3, h4, strong, td, th) {
        color: ${uiInk};
      }
      .agy-shell [data-main-content-body="true"] h1,
      .agy-shell [data-main-content-body="true"] h2 {
        text-shadow: ${isLight ? 'none' : '0 2px 10px rgba(0, 0, 0, 0.85)'};
      }
    ` : `
      .agy-shell [data-main-content-body="true"],
      .agy-shell [data-testid="agent-response"] {
        color: ${uiInk} !important;
      }
    `;

    window.__AGY_HOLE_LAYER_ENABLED__ = !isFollowHost;
    const useUnifiedGlass = Boolean(!isFollowHost && st.wpEnabled && wpUrl && mainTheme.unifiedGlass);
    if (useUnifiedGlass) {
      const effectiveBlur = Number.isFinite(st.glassBlur) ? `${st.glassBlur}px` : (mainTheme.headerBlur || '3px');
      syncPrebakedGlass(wpUrl, overlayRgb, overlayAlpha, mainTheme.headerBg || '', effectiveBlur);
    } else {
      syncPrebakedGlass(null);
    }
    if (isFollowHost) {
      const staleHole = document.getElementById(HOLE_LAYER_ID);
      if (staleHole) {
        const cache = getOverlayCache();
        if (cache.holeDisplay !== 'none') {
          staleHole.style.display = 'none';
          cache.holeDisplay = 'none';
        }
      }
    }
    if (typeof syncShellMetrics === 'function') {
      syncShellMetrics();
    }

    const sidePanelCss = st.wpEnabled ? `
      body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-panel-hole="1"]) {
        background: ${mainTheme.aiCardBg || `rgba(${overlayRgb}, 0.72)`} !important;
        color: ${uiInk} !important;
        backdrop-filter: none !important;
        border-left: 1px solid ${mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)')} !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04) !important;
      }
      body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-panel-hole="1"]) pre {
        background: ${preCodeBg} !important;
        border: 1px solid ${mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)')} !important;
        border-radius: 10px !important;
      }
      .agy-shell [data-side-panel-body="true"] :is(h1, h2, h3, h4) {
        color: ${uiInk} !important;
        text-shadow: ${isLight ? 'none' : '0 1px 6px rgba(0, 0, 0, 0.85)'};
      }
    ` : '';

    const presetShellStackCss = `
      .agy-shell {
        position: relative !important;
      }
      .agy-shell > .agy-inset-shell {
        position: relative !important;
        z-index: 3 !important;
      }
    `;

    const headerCss = mainTheme.headerBg ? `
      ${useUnifiedGlass ? `
      .agy-shell > div:first-of-type {
        position: relative !important;
        z-index: 3 !important;
      }
      .agy-shell > div:not(:first-of-type):not(#agy-fx-aurora):not(#${GLASS_LAYER_ID}):not(#${HOLE_LAYER_ID}) {
        position: relative !important;
        z-index: 2 !important;
      }
      #${GLASS_LAYER_ID} {
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        contain: strict;
        background-color: ${mainTheme.headerBg};
        background-size: cover;
        background-position: ${bgPosition};
        background-repeat: no-repeat;
        backdrop-filter: none !important;
      }
      .agy-shell [class*="@container/titlebar"] {
        background: transparent !important;
        backdrop-filter: none !important;
        border-bottom: 1px solid ${mainTheme.headerBorder || 'rgba(56, 189, 248, 0.10)'} !important;
      }
      ` : `
      .agy-shell [class*="@container/titlebar"] {
        background: ${mainTheme.headerBg} !important;
        backdrop-filter: none !important;
        border-bottom: 1px solid ${mainTheme.headerBorder || 'rgba(56, 189, 248, 0.15)'} !important;
      }
      `}
      .agy-shell [class*="@container/titlebar"] [data-testid="breadcrumb-segment"],
      .agy-shell [class*="@container/titlebar"] [data-testid="pane-titlebar-toolbar"] button,
      .agy-shell [class*="@container/titlebar"] [data-testid="pane-titlebar-toolbar"] span {
        color: ${uiInk} !important;
        text-shadow: ${uiShadow};
      }
      .agy-shell [class*="@container/titlebar"] [data-testid="pane-titlebar-toolbar"] button.border {
        background: ${isLight ? 'rgba(255, 255, 255, 0.56)' : 'rgba(6, 11, 24, 0.36)'} !important;
        border-color: ${pillBorder} !important;
      }
    ` : '';

    const sidebarOuterCss = useUnifiedGlass ? `
      .agy-shell aside,
      .agy-shell [data-sidebar="true"],
      .agy-shell .bg-sidebar:not(.surface-opaque) {
        background: transparent !important;
        backdrop-filter: none !important;
      }
    ` : `
      .agy-shell aside,
      .agy-shell [data-sidebar="true"],
      .agy-shell .bg-sidebar:not(.surface-opaque) {
        background: ${sidebarBg} !important;
        backdrop-filter: none !important;
      }
    `;

    const frameRadiusPx = st.bubbleRadius >= 6 ? st.bubbleRadius : (bubbleTheme.isScroll ? 6 : 14);
    const innerRadiusPx = st.bubbleRadius >= 6 ? Math.max(4, st.bubbleRadius - 1) : (bubbleTheme.isScroll ? 5 : 13);

    const typographyVars = [
      st.chatFont ? `--agy-chat-font: ${st.chatFont}, system-ui, -apple-system, sans-serif;` : '',
      st.chatFontSize >= 13 ? `--agy-chat-font-size: ${st.chatFontSize}px;` : '',
      st.bubbleRadius >= 6 ? `--agy-bubble-radius: ${st.bubbleRadius}px;` : ''
    ].filter(Boolean).join(' ');

    const typographyCss = `
      ${typographyVars ? `.agy-shell { ${typographyVars} }` : ''}
      ${st.chatFont ? `
      .agy-shell [data-testid="agent-response"],
      .agy-shell .agy-user-bubble {
        font-family: var(--agy-chat-font) !important;
      }
      .agy-shell [data-testid="agent-response"] :is(p, li, td, th, blockquote, h1, h2, h3, h4),
      .agy-shell .agy-user-bubble :not(code):not(pre) {
        font-family: var(--agy-chat-font) !important;
      }
      ` : ''}
      ${st.chatFontSize >= 13 ? `
      .agy-shell [data-testid="agent-response"],
      .agy-shell [data-testid="agent-response"] :is(p, li, td, th),
      .agy-shell .agy-user-bubble {
        font-size: var(--agy-chat-font-size) !important;
      }
      ` : ''}
    `;

    // Composer Living Aura: WCAG 2.3.1 compliant (>= 2.8s gentle cycle), compositor opacity/transform only, zero live blur
    const composerAuraCss = st.composerAura ? `
      .surface-composer[data-agy-working="1"] > .surface-composer-card {
        position: relative !important;
      }
      .surface-composer[data-agy-working="1"] > .surface-composer-card::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
        pointer-events: none;
        z-index: 2;
        box-shadow: inset 0 0 0 1.5px var(--agy-accent, ${mainTheme.primary || '#fbbf24'}), inset 0 0 18px var(--agy-accent-glow, ${mainTheme.glow || 'rgba(251,191,36,0.28)'}), 0 0 14px var(--agy-accent-secondary-glow, ${mainTheme.secondaryGlow || mainTheme.glow || 'rgba(56,189,248,0.22)'});
        opacity: 0.5;
        backdrop-filter: none !important;
      }
      @media (prefers-reduced-motion: no-preference) {
        @keyframes agyComposerAuraPulse {
          0%, 100% { opacity: 0.28; transform: scale(1); }
          50% { opacity: 0.92; transform: scale(1.003); }
        }
        .surface-composer[data-agy-working="1"] > .surface-composer-card::after {
          will-change: opacity, transform;
          animation: agyComposerAuraPulse 2.8s ease-in-out infinite;
        }
      }
    ` : '';

    // Bottom Horizon Glow: opt-in pure CSS radial-gradient (0 blur), adapts alpha for Dark/Light
    const horizonAlphaA = isLight ? '0.13' : '0.22';
    const horizonAlphaB = isLight ? '0.07' : '0.11';
    const palMod = _AGY.mod.palette || {};
    const fallbackAccentRgb = typeof palMod.rgbStr === 'function' ? palMod.rgbStr(mainTheme.primary || '#38bdf8') : '56, 189, 248';
    const fallbackSecRgb = typeof palMod.rgbStr === 'function' ? palMod.rgbStr(mainTheme.secondary || mainTheme.primary || '#818cf8') : '129, 140, 248';
    const horizonGlowCss = st.horizonGlow ? `
      [data-testid="conversation-view"] > :has(.surface-composer):not(.absolute):not(.fixed),
      .agy-home:not(.absolute):not(.fixed) {
        position: relative;
        isolation: isolate;
      }
      [data-testid="conversation-view"] > :has(.surface-composer)::before,
      .agy-home::before {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 180px;
        z-index: -1;
        pointer-events: none;
        background: radial-gradient(ellipse 68% 72% at 50% 100%, rgba(var(--agy-accent-rgb, ${fallbackAccentRgb}), ${horizonAlphaA}) 0%, rgba(var(--agy-accent-secondary-rgb, ${fallbackSecRgb}), ${horizonAlphaB}) 45%, transparent 76%);
      }
    ` : '';

    if (isFollowHost) {
      const hasHostFxBackdrop = Boolean((st.wpEnabled && st.customVideo) || st.ambientFx === 'aurora');
      const veilPct = Math.round(Math.min(92, Math.max(48, 52 + (st.dimming / 100) * 36)));
      const hostFxVeilCss = hasHostFxBackdrop ? `
        .agy-shell {
          position: relative !important;
        }
        .agy-shell > .agy-inset-shell {
          position: relative !important;
          z-index: 3 !important;
          background: transparent !important;
          background-color: transparent !important;
        }
        body:not([data-has-browser-hole="true"]) .agy-shell .agy-sheet:not([data-has-browser-hole="true"]):not([data-agy-sheet-hole="1"]),
        body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] .agy-sheet:not([data-has-browser-hole="true"]):not([data-agy-sheet-hole="1"]) {
          background: transparent !important;
          background-color: transparent !important;
          background-image: none !important;
        }
        body:not([data-has-browser-hole="true"]) .agy-shell [data-main-content-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-main-hole="1"]),
        body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-panel-hole="1"]),
        body:not([data-has-browser-hole="true"]) .agy-shell .bg-sidebar:not(.surface-opaque):not([data-has-browser-hole="true"]),
        body:not([data-has-browser-hole="true"]) .agy-shell [data-main-content-header="true"]:not([data-has-browser-hole="true"]) {
          background: color-mix(in srgb, var(--background) ${veilPct}%, transparent) !important;
          background-image: none !important;
        }
        body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-main-content-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-main-hole="1"]),
        body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-side-panel-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-panel-hole="1"]),
        body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] .bg-sidebar:not(.surface-opaque):not([data-has-browser-hole="true"]),
        body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-main-content-header="true"]:not([data-has-browser-hole="true"]) {
          background: color-mix(in srgb, var(--background) ${veilPct}%, transparent) !important;
          background-image: none !important;
        }
      ` : '';

      // Opt-in Composer Ornament border/sticker in Follow Host: never overrides native --card background or wallpapers
      const hostOrnamentBorder = st.inputStyle === 'double_gold'
        ? 'rgba(245, 158, 11, 0.58)'
        : `var(--agy-accent, ${mainTheme.primary || '#38bdf8'})`;
      const hostComposerOrnamentCss = st.inputStyle !== 'minimal' ? `
        .surface-composer {
          position: relative !important;
          border-radius: 16px !important;
          box-shadow: 0 0 0 1px ${hostOrnamentBorder}, 0 0 14px var(--agy-accent-glow, ${mainTheme.glow || 'rgba(56, 189, 248, 0.20)'}) !important;
        }
        ${showInputSticker ? inputStickerCss : ''}
      ` : '';

      styleEl.textContent = `
        .agy-shell,
        .agy-shell .overflow-y-auto,
        .agy-shell [data-main-content-body],
        .agy-shell [data-side-panel-body],
        .surface-composer > .surface-composer-card {
          backdrop-filter: none !important;
        }
        ${hostFxVeilCss}
        ${hostComposerOrnamentCss}
        ${avatarCss}
        ${typographyCss}
        ${composerAuraCss}
        ${horizonGlowCss}
        #agy-custom-theme-modal-dialog {
          background: ${modalBg} !important;
          border-color: ${mainTheme.borderColor} !important;
          box-shadow: 0 24px 64px rgba(0, 0, 0, ${isLight ? '0.28' : '0.88'}), 0 0 32px var(--agy-accent-glow, ${mainTheme.glow}) !important;
        }
        #agy-custom-theme-modal-header {
          background: ${mainTheme.modalHeaderBg || (isLight ? 'rgba(241, 245, 249, 0.94)' : 'rgba(22, 16, 14, 0.88)')} !important;
        }
        #agy-custom-theme-badge {
          color: var(--agy-accent, ${mainTheme.primary}) !important;
          border-color: ${mainTheme.borderColor} !important;
          background: var(--agy-accent-glow, ${mainTheme.glow}) !important;
        }
        #agy-custom-theme-sidebar-btn svg {
          color: var(--agy-accent, ${mainTheme.primary}) !important;
        }
      `.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    } else {
      styleEl.textContent = `
      ${wpCss}
      ${presetShellStackCss}
      ${sidebarOuterCss}
      .agy-shell .bg-sidebar:not(.surface-opaque) .bg-sidebar:not(.surface-opaque),
      .agy-shell [data-sidebar="true"] .bg-sidebar:not(.surface-opaque),
      .agy-shell .bg-sidebar:not(.surface-opaque) [class*="group/headerbtn"],
      .agy-shell .bg-sidebar:not(.surface-opaque) [class*="group/section-header"] {
        background: transparent !important;
        backdrop-filter: none !important;
      }
      .agy-shell .surface-opaque.bg-sidebar,
      .agy-shell .surface-opaque.border-menu-border {
        background: ${modalBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 12px 32px rgba(0, 0, 0, ${isLight ? '0.18' : '0.65'}) !important;
        backdrop-filter: none !important;
      }
      .agy-shell .bg-sidebar .agy-scrolled > .w-full.relative > .bg-sidebar[style*="position: sticky"] {
        opacity: 0 !important;
        pointer-events: none !important;
        transition: opacity 0.14s ease !important;
      }
      .agy-shell .bg-sidebar [class*="group/headerbtn"]:hover,
      .agy-shell .bg-sidebar a:hover {
        background: ${sidebarHoverBg} !important;
      }
      ${sidebarEnhanceCss}
      ${aiCardCss}
      ${sidePanelCss}
      ${avatarCss}
      ${headerCss}
      ${typographyCss}
      ${composerAuraCss}
      ${horizonGlowCss}

      .agy-button-custom.border.border-border {
        background: ${btnBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3) !important;
      }

      .agy-user-bubble-frame {
        background: ${bubbleTheme.frameBg} !important;
        border-radius: ${frameRadiusPx}px !important;
        box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45), 0 0 12px var(--agy-accent-glow, ${bubbleTheme.glow}) !important;
        position: relative !important;
        overflow: visible !important;
        padding: 1.2px !important;
      }

      .agy-user-bubble-frame::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: ${bubbleTheme.isOrnament ? '16px' : '14px'};
        height: ${bubbleTheme.isOrnament ? '16px' : '14px'};
        background-image: url("${cornerFiligreeUrl}");
        background-size: contain;
        background-repeat: no-repeat;
        pointer-events: none;
        opacity: ${bubbleTheme.isOrnament ? '0.85' : '0.65'};
      }

      .agy-user-bubble {
        background: ${bubbleTheme.bg} !important;
        border-radius: ${innerRadiusPx}px !important;
        padding: 8px 16px !important;
        color: ${bubbleTheme.textColor} !important;
        border: ${innerBubbleBorder} !important;
        overflow: visible !important;
        font-weight: 450 !important;
      }

      .agy-user-bubble * {
        color: ${bubbleTheme.textColor} !important;
      }

      .surface-composer {
        background: ${inputOuterBorder} !important;
        border-radius: 16px !important;
        padding: 1.5px !important;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5), 0 0 14px var(--agy-accent-glow, ${bubbleTheme.glow}) !important;
        position: relative !important;
      }

      .surface-composer-card {
        background: ${inputCardBg} !important;
        color: ${uiInk} !important;
        backdrop-filter: none !important;
        border-radius: 14.5px !important;
        border: ${bubbleTheme.innerBorder || '1px solid rgba(255, 255, 255, 0.07)'} !important;
      }
      .surface-composer-card :is(textarea, input, [contenteditable="true"]) {
        color: ${uiInk} !important;
        caret-color: ${mainTheme.primary || uiInk} !important;
      }

      .surface-composer [data-testid="project-selector-trigger"],
      .surface-composer [data-testid="branch-pill-trigger"],
      .surface-composer [aria-label="Select Environment"],
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"] {
        background: ${pillBg} !important;
        color: ${pillText} !important;
        border: 1px solid ${pillBorder} !important;
        border-radius: 9999px !important;
        font-weight: 500 !important;
        box-shadow: 0 1px 6px rgba(0, 0, 0, 0.25) !important;
        margin: 1px 2px !important;
        transition: background-color 0.15s ease, border-color 0.15s ease !important;
      }
      .surface-composer [data-testid="branch-pill-trigger"],
      .surface-composer [aria-label="Select Environment"],
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button:not([data-testid="project-selector-trigger"]),
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"]:not([data-testid="project-selector-trigger"]) {
        padding-left: 8px !important;
        padding-right: 7px !important;
        gap: 4px !important;
      }
      .surface-composer [data-testid="project-selector-trigger"]:hover,
      .surface-composer [data-testid="branch-pill-trigger"]:hover,
      .surface-composer [aria-label="Select Environment"]:hover,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button:hover,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"]:hover {
        background: ${pillHoverBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        color: ${pillText} !important;
      }
      .surface-composer [data-testid="project-selector-trigger"] *,
      .surface-composer [data-testid="branch-pill-trigger"] *,
      .surface-composer [aria-label="Select Environment"] *,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button *,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"] * {
        color: ${pillText} !important;
      }
      .surface-composer .agy-composer-footer :is(button, [role="button"]):not([data-testid="input-send-button"]):not([data-testid="input-cancel-button"]):not([data-testid="voice-start-button"]):not([data-testid="voice-live-pill"] *) {
        background: transparent !important;
        color: ${uiInk} !important;
        transition: background-color 0.15s ease, color 0.15s ease !important;
      }
      .surface-composer .agy-composer-footer :is(button, [role="button"]):not([data-testid="input-send-button"]):not([data-testid="input-cancel-button"]):not([data-testid="voice-start-button"]):not([data-testid="voice-live-pill"] *):hover {
        background: ${isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.10)'} !important;
        color: ${uiInk} !important;
      }
      .surface-composer .agy-composer-footer :is(button, [role="button"]):not([data-testid="input-send-button"]):not([data-testid="input-cancel-button"]):not([data-testid="voice-start-button"]):not([data-testid="voice-live-pill"] *) * {
        color: ${uiInk} !important;
      }
      .surface-composer .agy-composer-footer [data-testid="voice-live-pill"] {
        background: ${isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.10)'} !important;
        color: ${uiInk} !important;
        border: 1px solid ${pillBorder} !important;
      }
      .surface-composer .agy-composer-footer [data-testid="voice-live-pill"] :is(span, svg, button) {
        color: ${uiInk} !important;
      }
      .surface-composer .agy-composer-footer [data-testid="input-cancel-button"] {
        background: ${isLight ? 'rgba(220, 38, 38, 0.12)' : 'rgba(239, 68, 68, 0.20)'} !important;
        color: ${isLight ? '#991b1b' : '#fecaca'} !important;
        border: 1px solid ${isLight ? 'rgba(220, 38, 38, 0.34)' : 'rgba(248, 113, 113, 0.42)'} !important;
      }
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] .ml-auto > * {
        background: ${pillBg} !important;
        color: ${pillText} !important;
        border-radius: 9999px !important;
        padding: 2px 8px !important;
      }

      [data-testid="custom-window-controls"] button:not([data-testid="window-control-close"]:hover) {
        color: ${uiInk} !important;
      }

      ${bubbleStickerCss}
      ${inputStickerCss}

      @media (max-width: 640px) {
        .agy-user-bubble-frame::before,
        .surface-composer::before {
          transform: scale(0.78);
          transform-origin: bottom right;
        }
      }

      .settings-modal-container {
        background: ${modalBg} !important;
        border: 1px solid ${mainTheme.borderColor} !important;
        box-shadow: 0 12px 48px rgba(0, 0, 0, 0.75), 0 0 24px ${mainTheme.glow} !important;
        backdrop-filter: none !important;
      }

      #agy-custom-theme-modal-dialog {
        background: ${modalBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 24px 64px rgba(0, 0, 0, ${isLight ? '0.28' : '0.88'}), 0 0 32px var(--agy-accent-glow, ${mainTheme.glow}) !important;
      }
      #agy-custom-theme-modal-header {
        background: ${mainTheme.modalHeaderBg || (isLight ? 'rgba(241, 245, 249, 0.94)' : 'rgba(22, 16, 14, 0.88)')} !important;
      }
      #agy-custom-theme-badge {
        color: var(--agy-accent, ${mainTheme.primary}) !important;
        border-color: ${mainTheme.borderColor} !important;
        background: var(--agy-accent-glow, ${mainTheme.glow}) !important;
      }
      #agy-custom-theme-sidebar-btn svg {
        color: var(--agy-accent, ${mainTheme.primary}) !important;
      }
    `.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    }

    const shell = document.querySelector('.agy-shell');
    if (_AGY.mod.fx && typeof _AGY.mod.fx.sync === 'function') {
      try { _AGY.mod.fx.sync(st, mainTheme, shell); } catch (e) {}
    }
    if (_AGY.mod.companion && typeof _AGY.mod.companion.sync === 'function') {
      try { _AGY.mod.companion.sync(st, mainTheme); } catch (e) {}
    }
    if (_AGY.mod.hostBridge && typeof _AGY.mod.hostBridge.sync === 'function') {
      try {
        _AGY.mod.hostBridge.sync(st, mainTheme, () => {
          if (getState().colorMode === 'follow_host') {
            applyTheme({}, { persist: false });
          }
        });
      } catch (e) {}
    }
    syncTriggerButtonLabels();
    if (_AGY.mod.studio && typeof _AGY.mod.studio.sync === 'function') {
      try { _AGY.mod.studio.sync(st); } catch (e) {}
    }
    syncWorkingAttribute(st);
    syncTitleBarOverlay(st);
    scheduleTitleBarSync(st);
    return st;
  }

  function syncWorkingAttribute(stOverride) {
    const st = stOverride || getState();
    const composer = document.querySelector('.surface-composer');
    if (!composer) return;
    if (!st.composerAura && !st.companionEnabled) {
      if (composer.dataset.agyWorking) delete composer.dataset.agyWorking;
      return;
    }
    const working = Boolean(document.querySelector('[data-testid="input-cancel-button"], [data-testid="status-loading-spinner"]'));
    if (working) {
      if (composer.dataset.agyWorking !== '1') composer.dataset.agyWorking = '1';
    } else if (composer.dataset.agyWorking) {
      delete composer.dataset.agyWorking;
    }
  }

  function syncTitleBarOverlay(stOverride) {
    const st = stOverride || getState();
    if (st.colorMode === 'follow_host' && !(st.wpEnabled && st.customVideo)) return;
    const activeTh = getEffectiveTheme(st);
    if (window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function') {
      try {
        window.electronNative.setTitleBarOverlay({
          color: st.wpEnabled ? '#00000000' : (activeTh.isLight ? '#f4f8fd' : '#111114'),
          symbolColor: activeTh.isLight ? '#0f172a' : '#f8fafc'
        });
      } catch (e) {}
    }
  }

  function clearTitleBarTimers() {
    if (Array.isArray(window.__AGY_TBO_TIMERS__)) {
      window.__AGY_TBO_TIMERS__.forEach((id) => clearTimeout(id));
    }
    window.__AGY_TBO_TIMERS__ = [];
  }

  function scheduleTitleBarSync(stOverride) {
    clearTitleBarTimers();
    const st = stOverride || getState();
    syncTitleBarOverlay(st);
    [300, 900, 2000, 4000, 7000].forEach((ms) => {
      window.__AGY_TBO_TIMERS__.push(setTimeout(() => syncTitleBarOverlay(), ms));
    });
  }

  const STUDIO_LOAD_LOCK_MS = 1500;
  let studioLoadInflightUntil = 0;

  function requestLazyStudio(action, tab) {
    const now = Date.now();
    if (now < studioLoadInflightUntil) return false;
    if (typeof window.agyLoadStudio === 'function') {
      studioLoadInflightUntil = now + STUDIO_LOAD_LOCK_MS;
      try {
        const req = { action: action === 'toggle' ? 'toggle' : 'open' };
        if (typeof tab === 'string' && tab) req.tab = tab;
        window.agyLoadStudio(JSON.stringify(req));
        return true;
      } catch (e) {
        studioLoadInflightUntil = 0;
      }
    }
    return false;
  }

  function openStudio(tab) {
    if (_AGY.mod.studio && typeof _AGY.mod.studio.open === 'function') {
      studioLoadInflightUntil = 0;
      _AGY.mod.studio.open(tab);
      return;
    }
    requestLazyStudio('open', tab);
  }

  function toggleStudio(tab) {
    if (_AGY.mod.studio && typeof _AGY.mod.studio.toggle === 'function') {
      studioLoadInflightUntil = 0;
      _AGY.mod.studio.toggle(tab);
      return;
    }
    requestLazyStudio('toggle', tab);
  }

  function disposeRuntime({ keepDom = false } = {}) {
    flushPendingSave();
    clearTitleBarTimers();
    if (window.__AGY_TICK_TIMER__) {
      clearTimeout(window.__AGY_TICK_TIMER__);
      window.__AGY_TICK_TIMER__ = 0;
    }
    if (window.__AGY_TICK_RAF__) {
      cancelAnimationFrame(window.__AGY_TICK_RAF__);
      window.__AGY_TICK_RAF__ = 0;
    }
    if (window.__AGY_SHELL_RAF__) {
      cancelAnimationFrame(window.__AGY_SHELL_RAF__);
      window.__AGY_SHELL_RAF__ = 0;
    }
    if (window.__AGY_SIDE_SETTLE_TIMER__) {
      clearTimeout(window.__AGY_SIDE_SETTLE_TIMER__);
      window.__AGY_SIDE_SETTLE_TIMER__ = 0;
    }
    if (window.__AGY_SAVE_TIMER__) {
      clearTimeout(window.__AGY_SAVE_TIMER__);
      window.__AGY_SAVE_TIMER__ = 0;
    }
    if (window.__AGY_MODAL_OBSERVER__) {
      try { window.__AGY_MODAL_OBSERVER__.disconnect(); } catch (e) {}
      window.__AGY_MODAL_OBSERVER__ = null;
    }
    if (window.__AGY_SHELL_RO__) {
      try { window.__AGY_SHELL_RO__.disconnect(); } catch (e) {}
      window.__AGY_SHELL_RO__ = null;
    }
    if (window.__AGY_SCROLL_AC__) {
      try { window.__AGY_SCROLL_AC__.abort(); } catch (e) {}
      window.__AGY_SCROLL_AC__ = null;
    }
    if (_AGY.mod.hostBridge && typeof _AGY.mod.hostBridge.destroy === 'function') {
      try { _AGY.mod.hostBridge.destroy(); } catch (e) {}
    }
    if (_AGY.mod.fx && typeof _AGY.mod.fx.destroy === 'function') {
      try { _AGY.mod.fx.destroy(); } catch (e) {}
    }
    if (_AGY.mod.companion && typeof _AGY.mod.companion.destroy === 'function') {
      try { _AGY.mod.companion.destroy(); } catch (e) {}
    }
    if (_AGY.mod.nativeEditor && typeof _AGY.mod.nativeEditor.destroy === 'function') {
      try { _AGY.mod.nativeEditor.destroy(); } catch (e) {}
    }
    resetOverlayCache();
    if (!keepDom) {
      [GLASS_LAYER_ID, HOLE_LAYER_ID].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.remove();
      });
      if (_AGY.mod.studio && typeof _AGY.mod.studio.destroy === 'function') {
        try { _AGY.mod.studio.destroy(); } catch (e) {}
      }
    }
  }

  function removeCustomTheme() {
    disposeRuntime();
    window.__AGY_LAST_GLASS__ = null;
    window.__AGY_LAST_WP_URL__ = '';
    window.__AGY_HOLE_LAYER_ENABLED__ = true;
    window.__AGY_HOLE_EL__ = null;
    window.__AGY_SIDE_EL__ = null;
    window.__AGY_SIDE_WRAP_EL__ = null;
    window.__AGY_SIDEBAR_PANE_EL__ = null;
    [
      'antigravity-custom-theme-active',
      'agy-accent-vars',
      'agy-native-preview-vars',
      GLASS_LAYER_ID,
      HOLE_LAYER_ID,
      'agy-custom-theme-sidebar-btn',
      'agy-custom-theme-settings-btn',
      'agy-custom-theme-modal-backdrop',
      'agy-custom-theme-modal-dialog',
      'agy-studio-style'
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    studioLoadInflightUntil = 0;
    window.__AGY_STUDIO_LOADED__ = false;
    try { delete window.__AGY_RUNTIME__; } catch (e) { window.__AGY_RUNTIME__ = undefined; }
    document.querySelectorAll('[data-agy-scroll-bound]').forEach((el) => {
      delete el.dataset.agyScrollBound;
      el.classList.remove('agy-scrolled');
    });
    document.querySelectorAll('[data-agy-working]').forEach((el) => {
      delete el.dataset.agyWorking;
    });
    document.querySelectorAll('[data-agy-panel-hole]').forEach((el) => {
      delete el.dataset.agyPanelHole;
    });
    document.querySelectorAll('[data-agy-sheet-hole]').forEach((el) => {
      delete el.dataset.agySheetHole;
    });
    document.querySelectorAll('[data-agy-main-hole]').forEach((el) => {
      delete el.dataset.agyMainHole;
    });
    const shell = document.querySelector('.agy-shell');
    if (shell) {
      delete shell.dataset.agyHoleActive;
      delete shell.dataset.agySideGlass;
      delete shell.dataset.agyTboMounted;
      delete shell.dataset.agyWpKey;
      [
        '--agy-wp-image', '--agy-hole-clip', '--agy-l-glass-bg', '--agy-sidebar-w', '--agy-hdr-h',
        '--agy-side-l', '--agy-side-t', '--agy-side-r', '--agy-side-b',
        '--agy-chat-font', '--agy-chat-font-size', '--agy-bubble-radius'
      ].forEach((prop) => {
        shell.style.removeProperty(prop);
      });
    }
    if (window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function') {
      try {
        window.electronNative.setTitleBarOverlay({ color: '#111114', symbolColor: '#f8fafc' });
      } catch (e) {}
    }
  }

  function tr(key, fallback) {
    if (typeof _AGY.t === 'function') {
      const val = _AGY.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }

  function syncTriggerButtonLabels() {
    const sidebarBtn = document.getElementById('agy-custom-theme-sidebar-btn');
    if (sidebarBtn) {
      const label = tr('sidebar.button', 'Custom Theme');
      sidebarBtn.title = tr('sidebar.title', `${label} (Ctrl+Alt+T)`);
      const span = sidebarBtn.querySelector('span');
      if (span) span.textContent = label;
    }
    const settingsBtn = document.getElementById('agy-custom-theme-settings-btn');
    if (settingsBtn) {
      const span = settingsBtn.querySelector('span');
      if (span) span.textContent = tr('settings.openStudio', 'Open Custom Theme Studio');
    }
  }

  function createSidebarTriggerButton() {
    const label = tr('sidebar.button', 'Custom Theme');
    const btn = document.createElement('button');
    btn.id = 'agy-custom-theme-sidebar-btn';
    btn.type = 'button';
    btn.title = tr('sidebar.title', `${label} (Ctrl+Alt+T)`);
    btn.className = 'w-full flex items-center gap-2.5 px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer select-none';
    btn.style.cssText = 'text-align: left;';
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg><span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(label)}</span>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openStudio();
    });
    return btn;
  }

  function injectMainSidebarButton() {
    if (document.getElementById('agy-custom-theme-sidebar-btn')) return;

    const sidebar = document.querySelector('.bg-sidebar');
    const searchRoot = sidebar || document;

    // 1. Primary anchor: [data-testid="settings-button"] (insert cleanly right BEFORE it)
    const settingsBtn = searchRoot.querySelector('[data-testid="settings-button"]') || document.querySelector('[data-testid="settings-button"]');
    if (settingsBtn && settingsBtn.parentNode) {
      const btn = createSidebarTriggerButton();
      settingsBtn.parentNode.insertBefore(btn, settingsBtn);
      return;
    }

    // 2. Secondary anchor: [data-testid="sidebar-navigation-items"] (after plugins/automations button)
    const navItems = document.querySelector('[data-testid="sidebar-navigation-items"]');
    if (navItems) {
      const btn = createSidebarTriggerButton();
      const afterEl = navItems.querySelector('[data-testid="plugins-button"]') || navItems.querySelector('[data-testid="automations-button"]');
      if (afterEl && afterEl.parentNode) {
        afterEl.parentNode.insertBefore(btn, afterEl.nextSibling);
      } else {
        navItems.appendChild(btn);
      }
      return;
    }

    // 3. Legacy fallback: span text 'Customizations' or 'Settings' inside .bg-sidebar
    if (!sidebar) return;
    const spans = Array.from(sidebar.querySelectorAll('span'));
    const targetSpan = spans.find((s) => {
      const txt = s.textContent?.trim();
      return txt === 'Customizations' || txt === 'Settings';
    });
    if (!targetSpan) return;
    const row = targetSpan.closest('a, button, div[role="button"], .group\\/headerbtn') || targetSpan.parentElement;
    if (!row || !row.parentNode) return;
    const btn = createSidebarTriggerButton();
    if (targetSpan.textContent?.trim() === 'Settings') {
      row.parentNode.insertBefore(btn, row);
    } else {
      row.parentNode.insertBefore(btn, row.nextSibling);
    }
  }

  function injectSettingsModalButton() {
    const modal = document.querySelector('.settings-modal-container');
    if (!modal || document.getElementById('agy-custom-theme-settings-btn')) return;

    const headers = Array.from(modal.querySelectorAll('h2, h3'));
    const appearanceHeader = headers.find((h) => h.textContent?.trim() === 'Appearance');
    if (!appearanceHeader) return;

    let targetContainer = appearanceHeader.parentElement;
    while (targetContainer && !targetContainer.className.includes('justify-between') && targetContainer !== modal) {
      targetContainer = targetContainer.parentElement;
    }

    if (!targetContainer || !targetContainer.parentNode) return;

    Array.from(targetContainer.parentNode.children).forEach((child) => {
      if (child.id === 'agy-custom-theme-settings-btn') child.remove();
    });

    const activeTh = getEffectiveTheme();
    const btn = document.createElement('button');
    btn.id = 'agy-custom-theme-settings-btn';
    btn.type = 'button';
    btn.className = 'select-none rounded px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer';
    btn.style.cssText = `background: ${activeTh.btnBg || 'rgba(15, 30, 58, 0.72)'}; color: ${activeTh.isLight ? '#0f172a' : '#f8fafc'}; border: 1px solid ${activeTh.borderColor || 'rgba(255, 255, 255, 0.25)'}; box-shadow: 0 2px 10px ${activeTh.glow || 'rgba(0, 0, 0, 0.25)'}; margin-top: 8px; margin-bottom: 8px; display: inline-flex; align-items: center; gap: 6px;`;
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg><span>${escapeHtml(tr('settings.openStudio', 'Open Custom Theme Studio'))}</span>`;

    targetContainer.parentNode.insertBefore(btn, targetContainer.nextSibling);

    btn.addEventListener('click', () => {
      openStudio();
    });
  }

  function hookSidebarScroll() {
    if (!window.__AGY_SCROLL_AC__) return;
    const scrollers = document.querySelectorAll('.agy-shell .bg-sidebar .overflow-y-auto');
    scrollers.forEach((sc) => {
      if (sc.dataset.agyScrollBound) return;
      sc.dataset.agyScrollBound = '1';
      const sync = () => sc.classList.toggle('agy-scrolled', sc.scrollTop > 2);
      sync();
      sc.addEventListener('scroll', sync, { passive: true, signal: window.__AGY_SCROLL_AC__.signal });
    });
  }

  // Resolve the overflow:hidden slide wrapper inside aux-pane-split whose width animates 0px <-> openWidth.
  // Observing [data-side-panel-body] alone misses panel close because its inner width stays constant while clipped off-screen.
  function getSideClipWrap(sideBody) {
    if (!sideBody) return null;
    const splitRoot = sideBody.closest('[data-testid="aux-pane-split"], [data-split-root="true"]');
    if (!splitRoot) return null;
    let cur = sideBody;
    while (cur && cur.parentElement && cur.parentElement !== splitRoot) {
      cur = cur.parentElement;
    }
    return cur && cur.parentElement === splitRoot ? cur : null;
  }

  function buildLGlassClip(sw, hdrBottom) {
    return `polygon(0 0, 100% 0, 100% ${hdrBottom}px, ${sw}px ${hdrBottom}px, ${sw}px 100%, 0 100%)`;
  }

  function buildSideGlassClip(sw, hdrBottom, sl, stTop, sr, sb) {
    return `polygon(evenodd, 0 0, 100% 0, 100% ${hdrBottom}px, ${sw}px ${hdrBottom}px, ${sw}px 100%, 0 100%, 0 0, ${sl}px ${stTop}px, ${sr}px ${stTop}px, ${sr}px ${sb}px, ${sl}px ${sb}px, ${sl}px ${stTop}px)`;
  }

  function syncFxHole(clipVal) {
    const cache = getOverlayCache();
    if (cache.fxHoleClip === clipVal) return;
    cache.fxHoleClip = clipVal;
    if (_AGY.mod.fx && typeof _AGY.mod.fx.syncHole === 'function') {
      try { _AGY.mod.fx.syncHole(clipVal); } catch (e) {}
    }
  }

  function syncShellMetrics() {
    const shell = document.querySelector('.agy-shell');
    if (!shell) return;
    const split = shell.querySelector('[data-testid="sidebar-split"]');
    const sidebarPane = split ? split.firstElementChild : null;
    const titleBar = shell.querySelector('[class*="@container/titlebar"]');
    const sw = sidebarPane ? Math.round(sidebarPane.getBoundingClientRect().width) : 0;
    const shellRect = shell.getBoundingClientRect();
    const hdrBottom = titleBar ? Math.round(titleBar.getBoundingClientRect().bottom - shellRect.top) : 35;
    const glassActive = Boolean(window.__AGY_LAST_GLASS__);
    const holeLayerEnabled = window.__AGY_HOLE_LAYER_ENABLED__ !== false;
    const baseGlassClip = buildLGlassClip(sw, hdrBottom);

    const hasHoleAttr = document.body.getAttribute('data-has-browser-hole') === 'true';
    const holeEl = hasHoleAttr ? shell.querySelector('[data-browser-hole]:not([data-browser-hole="false"])') : null;
    const sideBody = shell.querySelector('[data-side-panel-body="true"]');
    const sheetEl = shell.querySelector('.agy-sheet');
    const mainBody = shell.querySelector('[data-main-content-body="true"]');

    const syncHoleContainerAttr = (el, dataKey) => {
      if (!el) return;
      const containsHole = Boolean(
        (holeEl && typeof el.contains === 'function' && el.contains(holeEl)) ||
        (hasHoleAttr && typeof el.querySelector === 'function' && el.querySelector('[data-browser-hole]:not([data-browser-hole="false"])'))
      );
      if (containsHole) {
        if (el.dataset[dataKey] !== '1') el.dataset[dataKey] = '1';
      } else if (el.dataset[dataKey]) {
        delete el.dataset[dataKey];
      }
    };
    syncHoleContainerAttr(sideBody, 'agyPanelHole');
    syncHoleContainerAttr(sheetEl, 'agySheetHole');
    syncHoleContainerAttr(mainBody, 'agyMainHole');

    if (holeEl) {
      if (window.__AGY_SHELL_RO__ && window.__AGY_HOLE_EL__ !== holeEl) {
        try { window.__AGY_SHELL_RO__.observe(holeEl); } catch (e) {}
        window.__AGY_HOLE_EL__ = holeEl;
      }
      const hRect = holeEl.getBoundingClientRect();
      if (hRect.width > 1 && hRect.height > 1) {
        const l = Math.max(0, Math.round(hRect.left - shellRect.left));
        const t = Math.max(0, Math.round(hRect.top - shellRect.top));
        const r = Math.max(l, Math.round(hRect.right - shellRect.left));
        const b = Math.max(t, Math.round(hRect.bottom - shellRect.top));
        const clipVal = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${t}px, ${r}px ${t}px, ${r}px ${b}px, ${l}px ${b}px, ${l}px ${t}px)`;
        if (shell.dataset.agyHoleActive !== '1') shell.dataset.agyHoleActive = '1';
        if (holeLayerEnabled) {
          writeHoleLayer(shell, { display: 'block', clipPath: clipVal });
        }
        if (glassActive) {
          writeGlassLayer(shell, { display: '', clipPath: baseGlassClip });
        }
        syncFxHole(clipVal);
        return;
      }
    }

    window.__AGY_HOLE_EL__ = null;
    if (shell.dataset.agyHoleActive) delete shell.dataset.agyHoleActive;
    if (holeLayerEnabled) {
      writeHoleLayer(shell, { display: 'none', clipPath: 'none' });
    }
    syncFxHole('none');

    let finalGlassClip = baseGlassClip;
    if (sideBody) {
      const sideClipWrap = getSideClipWrap(sideBody);
      if (window.__AGY_SHELL_RO__ && window.__AGY_SIDE_EL__ !== sideBody) {
        try { window.__AGY_SHELL_RO__.observe(sideBody); } catch (e) {}
        window.__AGY_SIDE_EL__ = sideBody;
      }
      if (sideClipWrap && window.__AGY_SIDE_WRAP_EL__ !== sideClipWrap) {
        if (window.__AGY_SHELL_RO__) {
          try { window.__AGY_SHELL_RO__.observe(sideClipWrap); } catch (e) {}
        }
        if (window.__AGY_SCROLL_AC__) {
          sideClipWrap.addEventListener('transitionend', (ev) => {
            if (ev.target === sideClipWrap && (ev.propertyName === 'width' || ev.propertyName === 'visibility')) {
              scheduleShellSync();
            }
          }, { signal: window.__AGY_SCROLL_AC__.signal });
        }
        window.__AGY_SIDE_WRAP_EL__ = sideClipWrap;
      }
      if (glassActive && sideBody.children.length > 0) {
        const sideOpenHost = sideBody.closest('[data-side-panel-open], [data-aux-pane-open]');
        const sideHiddenByAttr = Boolean(
          sideOpenHost &&
          sideOpenHost.getAttribute('data-side-panel-open') === 'false' &&
          sideOpenHost.getAttribute('data-aux-pane-open') === 'false'
        );
        const wrapRect = sideClipWrap ? sideClipWrap.getBoundingClientRect() : null;
        const wrapOpen = wrapRect ? wrapRect.width > 24 : !sideHiddenByAttr;
        if (wrapOpen && getComputedStyle(sideBody).visibility !== 'hidden') {
          const sRect = sideBody.getBoundingClientRect();
          if (sRect.width > 24 && sRect.height > 24) {
            const visLeft = wrapRect ? Math.max(sRect.left, wrapRect.left) : sRect.left;
            const visRight = wrapRect ? Math.min(sRect.right, wrapRect.right) : sRect.right;
            const visTop = wrapRect ? Math.max(sRect.top, wrapRect.top) : sRect.top;
            const visBottom = wrapRect ? Math.min(sRect.bottom, wrapRect.bottom) : sRect.bottom;
            if (visLeft < shellRect.right - 8 && visRight > shellRect.left + 8) {
              const sl = Math.max(sw, Math.round(visLeft - shellRect.left));
              const stTop = Math.max(hdrBottom, Math.round(visTop - shellRect.top));
              const sr = Math.min(Math.round(shellRect.width), Math.max(sl, Math.round(visRight - shellRect.left)));
              const sb = Math.min(Math.round(shellRect.height), Math.max(stTop, Math.round(visBottom - shellRect.top)));
              if (sr - sl > 20 && sb - stTop > 20) {
                finalGlassClip = buildSideGlassClip(sw, hdrBottom, sl, stTop, sr, sb);
              }
            }
          }
        }
      }
    }

    if (glassActive) {
      writeGlassLayer(shell, { display: '', clipPath: finalGlassClip });
    }
  }

  function hookShellMetrics(forceSync = false) {
    const shell = document.querySelector('.agy-shell');
    if (!shell) return;
    let needsSync = forceSync;
    if (!shell.dataset.agyTboMounted) {
      shell.dataset.agyTboMounted = '1';
      scheduleTitleBarSync();
      const curSt = getState();
      const curTh = getEffectiveTheme(curSt);
      if (_AGY.mod.fx && typeof _AGY.mod.fx.sync === 'function') {
        try { _AGY.mod.fx.sync(curSt, curTh, shell); } catch (e) {}
      }
      if (_AGY.mod.companion && typeof _AGY.mod.companion.sync === 'function') {
        try { _AGY.mod.companion.sync(curSt, curTh); } catch (e) {}
      }
      needsSync = true;
    }
    if (window.__AGY_LAST_WP_URL__) {
      syncShellWallpaperVar(shell, window.__AGY_LAST_WP_URL__);
    }
    if (window.__AGY_LAST_GLASS__) {
      const g = window.__AGY_LAST_GLASS__;
      writeGlassLayer(shell, {
        display: '',
        backgroundColor: g.tintBg || '',
        backgroundImage: g.url ? 'url("' + g.url + '")' : 'none',
      });
    }
    if (!window.__AGY_SHELL_RO__ && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleShellSync);
      ro.observe(shell);
      window.__AGY_SHELL_RO__ = ro;
      needsSync = true;
    }
    if (window.__AGY_SHELL_RO__) {
      const sidebarPane = shell.querySelector('[data-testid="sidebar-split"]')?.firstElementChild;
      if (sidebarPane && window.__AGY_SIDEBAR_PANE_EL__ !== sidebarPane) {
        try { window.__AGY_SHELL_RO__.observe(sidebarPane); } catch (e) {}
        window.__AGY_SIDEBAR_PANE_EL__ = sidebarPane;
        needsSync = true;
      }
    }
    const holeEl = document.body.getAttribute('data-has-browser-hole') === 'true'
      ? shell.querySelector('[data-browser-hole]:not([data-browser-hole="false"])')
      : null;
    const sideBody = shell.querySelector('[data-side-panel-body="true"]');
    const sideClipWrap = getSideClipWrap(sideBody);
    if (holeEl !== window.__AGY_HOLE_EL__ || sideBody !== window.__AGY_SIDE_EL__ || sideClipWrap !== window.__AGY_SIDE_WRAP_EL__) {
      needsSync = true;
    }
    if (needsSync) syncShellMetrics();
  }

  function tick(forceShell = false) {
    injectMainSidebarButton();
    injectSettingsModalButton();
    hookSidebarScroll();
    hookShellMetrics(forceShell);
    syncWorkingAttribute();
    if (_AGY.mod.hostBridge && typeof _AGY.mod.hostBridge.rebindModelTrigger === 'function') {
      try { _AGY.mod.hostBridge.rebindModelTrigger(); } catch (e) {}
    }
    if (_AGY.mod.companion && typeof _AGY.mod.companion.notifyDomActivity === 'function') {
      try { _AGY.mod.companion.notifyDomActivity(); } catch (e) {}
    }
  }

  function scheduleShellSync() {
    if (window.__AGY_SHELL_RAF__) return;
    window.__AGY_SHELL_RAF__ = requestAnimationFrame(() => {
      window.__AGY_SHELL_RAF__ = 0;
      hookShellMetrics(true);
    });
  }

  // Coalesce rapid React DOM updates (e.g., AI token streaming) to ~5Hz so layout/reflow stays near 0% CPU
  function scheduleTick() {
    if (window.__AGY_TICK_TIMER__ || window.__AGY_TICK_RAF__) return;
    window.__AGY_TICK_TIMER__ = setTimeout(() => {
      window.__AGY_TICK_TIMER__ = 0;
      window.__AGY_TICK_RAF__ = requestAnimationFrame(() => {
        window.__AGY_TICK_RAF__ = 0;
        tick(false);
      });
    }, 200);
  }

  function onDomMutation(mutations) {
    let attrChanged = false;
    let sideToggleChanged = false;
    let relevantChildChange = false;
    const sidebarBtnExists = Boolean(document.getElementById('agy-custom-theme-sidebar-btn'));
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'attributes') {
        attrChanged = true;
        if (m.attributeName === 'data-side-panel-open' || m.attributeName === 'data-aux-pane-open') {
          sideToggleChanged = true;
          break;
        }
        continue;
      }
      if (m.type === 'childList') {
        if (attrChanged || relevantChildChange || !sidebarBtnExists) {
          relevantChildChange = true;
          continue;
        }
        const t = m.target;
        if (
          t &&
          t.nodeType === 1 &&
          t.closest &&
          t.closest('[data-testid="agent-response"], [data-side-panel-body="true"], [data-testid="sidecar-iframe-slot"]')
        ) {
          continue;
        }
        relevantChildChange = true;
      }
    }
    if (attrChanged) {
      scheduleShellSync();
      if (sideToggleChanged) {
        if (window.__AGY_SIDE_SETTLE_TIMER__) clearTimeout(window.__AGY_SIDE_SETTLE_TIMER__);
        window.__AGY_SIDE_SETTLE_TIMER__ = setTimeout(() => {
          window.__AGY_SIDE_SETTLE_TIMER__ = 0;
          scheduleShellSync();
        }, 560);
      }
    } else if (relevantChildChange || !sidebarBtnExists) {
      scheduleTick();
    }
  }

  function applyAutoColorScheme(isLightSystem) {
    const st = getState();
    if (!st.autoColorScheme || st.colorMode === 'follow_host') return;
    const target = isLightSystem ? st.dayTheme : st.nightTheme;
    if (hasOwn(THEMES, target) && st.themeName !== target) {
      applyTheme({ themeName: target, bubbleName: target });
    }
  }

  // Expose shared helpers on AGY before boot() so studio/fx/companion can use them
  _AGY.THEME_KEYS = THEME_KEYS;
  _AGY.DEFAULT_THEME_KEY = DEFAULT_THEME_KEY;
  _AGY.INPUT_STYLES = INPUT_STYLES;
  _AGY.CHECK_SVG = CHECK_SVG;
  _AGY.CONFIG_KEYS = CONFIG_KEYS;
  _AGY.hasOwn = hasOwn;
  _AGY.escapeHtml = escapeHtml;
  _AGY.safeCssUrl = safeCssUrl;
  _AGY.safeCssToken = safeCssToken;
  _AGY.sanitizeMediaUrl = sanitizeMediaUrl;
  _AGY.getState = getState;
  _AGY.getEffectiveTheme = getEffectiveTheme;
  _AGY.applyTheme = applyTheme;
  _AGY.resetConfig = resetConfig;
  _AGY.compressWallpaperFile = compressWallpaperFile;
  _AGY.compressAvatarFile = compressAvatarFile;
  _AGY.openStudio = openStudio;
  _AGY.toggleStudio = toggleStudio;
  _AGY.uploadMediaFile = uploadMediaFile;
  _AGY.deleteMediaFile = deleteMediaFile;
  _AGY.resolveMediaUrl = resolveMediaUrl;
  _AGY.resolveAssetUrl = resolveAssetUrl;
  _AGY.resolveThemeAssetUrl = resolveThemeAssetUrl;

  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;
  window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__ = removeCustomTheme;
  window.__ANTIGRAVITY_OPEN_THEME_MODAL__ = openStudio;
  window.__ANTIGRAVITY_GET_THEME_STATE__ = getState;

  function boot() {
    if (typeof window.__AGY_DISPOSE_RUNTIME__ === 'function') {
      try { window.__AGY_DISPOSE_RUNTIME__(); } catch (e) {}
    }
    window.__AGY_DISPOSE_RUNTIME__ = disposeRuntime;
    window.__AGY_SCROLL_AC__ = new AbortController();
    const sig = window.__AGY_SCROLL_AC__.signal;

    window.addEventListener('load', () => scheduleTitleBarSync(), { signal: sig });
    window.addEventListener('focus', () => syncTitleBarOverlay(), { signal: sig });
    window.addEventListener('pagehide', flushPendingSave, { signal: sig });
    window.addEventListener('beforeunload', flushPendingSave, { signal: sig });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncTitleBarOverlay();
    }, { signal: sig });

    // Global shortcut: Ctrl+Alt+T (Win/Linux) or Cmd+Option+T (macOS)
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && !e.shiftKey && (e.code === 'KeyT' || String(e.key || '').toLowerCase() === 't')) {
        e.preventDefault();
        e.stopPropagation();
        toggleStudio();
      }
    }, { signal: sig });

    // Auto Color Scheme (prefers-color-scheme: light)
    let autoAppliedOnBoot = false;
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-color-scheme: light)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', (ev) => applyAutoColorScheme(Boolean(ev.matches)), { signal: sig });
      }
      const initSt = getState();
      if (initSt.autoColorScheme && initSt.colorMode !== 'follow_host') {
        const target = mql.matches ? initSt.dayTheme : initSt.nightTheme;
        if (hasOwn(THEMES, target) && initSt.themeName !== target) {
          applyTheme({ themeName: target, bubbleName: target });
          autoAppliedOnBoot = true;
        }
      }
    }

    document.querySelectorAll('[data-agy-scroll-bound]').forEach((el) => delete el.dataset.agyScrollBound);
    document.querySelectorAll('[data-agy-tbo-mounted]').forEach((el) => delete el.dataset.agyTboMounted);
    document.querySelectorAll('[data-agy-panel-hole]').forEach((el) => delete el.dataset.agyPanelHole);
    document.querySelectorAll('[data-agy-sheet-hole]').forEach((el) => delete el.dataset.agySheetHole);
    document.querySelectorAll('[data-agy-main-hole]').forEach((el) => delete el.dataset.agyMainHole);
    resetOverlayCache();
    [GLASS_LAYER_ID, HOLE_LAYER_ID, 'agy-native-preview-vars', 'agy-studio-style', 'agy-custom-theme-modal-backdrop', 'agy-custom-theme-modal-dialog', 'agy-custom-theme-sidebar-btn', 'agy-custom-theme-settings-btn'].forEach((id) => {
      const stale = document.getElementById(id);
      if (stale) stale.remove();
    });
    const staleShell = document.querySelector('.agy-shell');
    if (staleShell) {
      delete staleShell.dataset.agySideGlass;
      ['--agy-hole-clip', '--agy-l-glass-bg', '--agy-sidebar-w', '--agy-hdr-h', '--agy-side-l', '--agy-side-t', '--agy-side-r', '--agy-side-b'].forEach((prop) => {
        staleShell.style.removeProperty(prop);
      });
    }

    window.__AGY_HOLE_EL__ = null;
    window.__AGY_SIDE_EL__ = null;
    window.__AGY_SIDE_WRAP_EL__ = null;
    window.__AGY_SIDEBAR_PANE_EL__ = null;
    if (!autoAppliedOnBoot) {
      applyTheme({}, { persist: false });
    }
    if (window.__AGY_MODAL_OBSERVER__) {
      window.__AGY_MODAL_OBSERVER__.disconnect();
    }
    if (document.body) {
      window.__AGY_MODAL_OBSERVER__ = new MutationObserver(onDomMutation);
      window.__AGY_MODAL_OBSERVER__.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-has-browser-hole', 'data-browser-hole', 'data-side-panel-open', 'data-aux-pane-open']
      });
    }
    tick(true);
  }

  if (document.body && (document.head || document.documentElement)) {
    boot();
  } else {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  }
})();
