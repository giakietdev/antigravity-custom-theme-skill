(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const DIALOG_ID = 'agy-custom-theme-modal-dialog';
  const STYLE_ID = 'agy-studio-style';
  const HINT_STORAGE_KEY = 'agy_studio_hint_dismissed_v4';
  const SCENE_SNAPSHOT_KEY = 'agy_last_visual_profile_v5';

  const AMBIENT_MODES = ['off', 'stardust', 'sakura', 'snow', 'cyber_rain', 'aurora'];
  const DENSITY_MODES = ['low', 'medium', 'high'];
  const FALLBACK_ANIME_PRESETS = ['lumina_chibi', 'kitsune_miko', 'astral_neko'];
  const FALLBACK_PIXEL_PRESETS = ['pixel_neko', 'pixel_bot', 'pixel_spirit'];
  const FALLBACK_SVG_PRESETS = ['astro_cat', 'cyber_fox', 'cosmic_wisp', 'builder', 'custom'];

  function getCompanionGroupIds(group, fallback) {
    if (Array.isArray(AGY.COMPANION_PACKS)) {
      const ids = AGY.COMPANION_PACKS.filter((p) => p && p.group === group).map((p) => p.id);
      if (ids.length > 0) return ids;
    }
    return fallback;
  }

  const FONT_PRESETS = [
    { value: '', labelKey: 'app.fontSystem' },
    { value: 'Inter', label: 'Inter' },
    { value: 'Segoe UI', label: 'Segoe UI' },
    { value: 'JetBrains Mono', label: 'JetBrains Mono' },
    { value: 'Fira Code', label: 'Fira Code' },
    { value: 'Georgia', label: 'Georgia (Serif)' }
  ];

  const PREVIEW_STATES = ['idle', 'working', 'done', 'sleeping', 'poke'];

  let activeTab = 'appearance';
  let hasOpenedOnce = false;
  let statusBanner = '';
  let statusIsError = false;
  let builderExpanded = false;
  let previewMode = 'idle';
  let lastRenderedLang = '';

  function clearNativeLivePreview() {
    if (AGY.mod && AGY.mod.nativeEditor && typeof AGY.mod.nativeEditor.clearLivePreview === 'function') {
      try { AGY.mod.nativeEditor.clearLivePreview(); } catch (e) {}
    }
  }

  function hasOwn(obj, k) {
    return Boolean(obj && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k));
  }

  function t(key, params) {
    if (typeof AGY.t === 'function') return AGY.t(key, params);
    return key;
  }

  function isHintDismissed() {
    try { return localStorage.getItem(HINT_STORAGE_KEY) === '1'; } catch (e) { return false; }
  }

  function dismissHint() {
    try { localStorage.setItem(HINT_STORAGE_KEY, '1'); } catch (e) {}
  }

  function getCharBuilder() {
    return (AGY.mod && AGY.mod.charBuilder && typeof AGY.mod.charBuilder.renderSvg === 'function')
      ? AGY.mod.charBuilder
      : null;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const styleRoot = document.head || document.documentElement;
    if (!styleRoot) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      dialog#${DIALOG_ID} {
        padding: 0;
        margin: auto;
        border: 1.2px solid rgba(255, 255, 255, 0.14);
        border-radius: 18px;
        width: min(920px, calc(100vw - 44px));
        height: min(860px, calc(100vh - 44px));
        max-width: calc(100vw - 44px);
        max-height: calc(100vh - 44px);
        overflow: hidden;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-sizing: border-box;
        color: inherit;
      }
      dialog#${DIALOG_ID}[open] {
        display: flex;
        flex-direction: column;
      }
      dialog#${DIALOG_ID}:modal {
        overscroll-behavior: contain;
      }
      dialog#${DIALOG_ID}::backdrop {
        overflow: hidden;
        overscroll-behavior: contain;
        background: rgba(0, 0, 0, 0.62);
      }
      #${DIALOG_ID} * {
        box-sizing: border-box;
      }
      #${DIALOG_ID} .agy-tab-btn {
        appearance: none;
        border: 1px solid transparent;
        background: transparent;
        padding: 6px 13px;
        border-radius: 9px;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
      }
      #${DIALOG_ID} .agy-tab-dot {
        width: 6px;
        height: 6px;
        border-radius: 9999px;
        display: inline-block;
      }
      #${DIALOG_ID} .agy-lang-btn {
        appearance: none;
        border: 1px solid transparent;
        background: transparent;
        padding: 4px 8px;
        border-radius: 7px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.3px;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
      }
      #${DIALOG_ID} .agy-btn {
        appearance: none;
        border-radius: 8px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        transition: opacity 0.15s ease, border-color 0.15s ease;
      }
      #${DIALOG_ID} .agy-btn:hover {
        opacity: 0.92;
      }
      #${DIALOG_ID} .agy-pill-btn {
        appearance: none;
        border-radius: 9999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        transition: opacity 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
      }
      #${DIALOG_ID} .agy-swatch-btn {
        appearance: none;
        width: 22px;
        height: 22px;
        border-radius: 9999px;
        cursor: pointer;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.12s ease;
      }
      #${DIALOG_ID} .agy-swatch-btn:hover {
        transform: scale(1.1);
      }
      #${DIALOG_ID} .agy-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      #${DIALOG_ID} .agy-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      #${DIALOG_ID} .agy-builder-layout {
        display: grid;
        grid-template-columns: 210px minmax(0, 1fr);
        gap: 16px;
        align-items: start;
      }
      #${DIALOG_ID} .agy-pixel-thumb svg {
        width: 48px;
        height: 48px;
        display: block;
        image-rendering: pixelated;
        shape-rendering: crispEdges;
      }
      #${DIALOG_ID} .agy-pixel-thumb .agy-expr-working,
      #${DIALOG_ID} .agy-pixel-thumb .agy-expr-done,
      #${DIALOG_ID} .agy-pixel-thumb .agy-expr-sleeping,
      #${DIALOG_ID} .agy-pixel-thumb .agy-expr-poke,
      #${DIALOG_ID} .agy-pixel-thumb .agy-pet-sparkles {
        display: none;
      }
      #${DIALOG_ID} #agy-builder-preview-stage {
        position: relative;
        width: 120px;
        height: 120px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${DIALOG_ID} #agy-builder-preview-stage .agy-builder-zzz {
        position: absolute;
        top: -6px;
        right: 2px;
        font-size: 12px;
        font-weight: 700;
        color: var(--agy-pet-secondary);
        pointer-events: none;
        opacity: 0;
      }
      #${DIALOG_ID} #agy-builder-preview-stage .agy-expr-working,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-expr-done,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-expr-sleeping,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-expr-poke,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-sparkles,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-sleep-bubble {
        display: none;
      }
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-expr-default,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-expr-default,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-expr-default,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="poke"] .agy-expr-default {
        display: none;
      }
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-expr-working,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-expr-done,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-pet-sparkles,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-expr-sleeping,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-pet-sleep-bubble,
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="poke"] .agy-expr-poke {
        display: inline;
      }
      #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-builder-zzz {
        opacity: 0.9;
      }
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-body {
        transform-origin: center bottom;
        transform-box: fill-box;
      }
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-eyes,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-ears,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-paws,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-tail,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-acc,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-ring,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-sparkles,
      #${DIALOG_ID} #agy-builder-preview-stage .agy-pet-sleep-bubble {
        transform-origin: center;
        transform-box: fill-box;
      }
      @media (prefers-reduced-motion: no-preference) {
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="idle"] .agy-pet-body {
          animation: agyStudioPetBreath 3.2s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="idle"] .agy-pet-eyes {
          animation: agyStudioPetBlink 4.6s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="idle"] .agy-pet-ears {
          animation: agyStudioPetEarTwitch 5.2s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-body {
          animation: agyStudioPetWork 0.95s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-paws {
          animation: agyStudioPetPaws 0.28s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-tail {
          animation: agyStudioPetTail 0.45s ease-in-out infinite alternate;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-ears {
          animation: agyStudioPetEarWork 0.95s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-acc {
          animation: agyStudioPetAccBob 0.95s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="working"] .agy-pet-ring {
          animation: agyStudioPetRing 1.8s linear infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-pet-body {
          animation: agyStudioPetHop 0.85s ease-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-pet-sparkles {
          animation: agyStudioPetSparkle 0.85s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-pet-acc {
          animation: agyStudioPetAccPop 0.85s ease-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="done"] .agy-pet-paws {
          animation: agyStudioPetPaws 0.42s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="poke"] .agy-pet-body {
          animation: agyStudioPetPoke 0.78s ease-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="poke"] .agy-pet-ears {
          animation: agyStudioPetEarPoke 0.38s ease-in-out infinite alternate;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="poke"] .agy-pet-acc {
          animation: agyStudioPetAccPop 0.78s ease-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-pet-body {
          animation: agyStudioPetSleepBreath 3.6s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-pet-sleep-bubble {
          animation: agyStudioPetBubble 2.8s ease-in-out infinite;
        }
        #${DIALOG_ID} #agy-builder-preview-stage[data-mode="sleeping"] .agy-builder-zzz {
          animation: agyStudioPetZzz 2.6s ease-in-out infinite;
        }
      }
      @keyframes agyStudioPetBreath { 0%,100%{transform:translate3d(0,0,0) scale(1,1);} 50%{transform:translate3d(0,-2px,0) scale(1.025,0.975);} }
      @keyframes agyStudioPetBlink { 0%,92%,100%{transform:scaleY(1);} 96%{transform:scaleY(0.1);} }
      @keyframes agyStudioPetEarTwitch { 0%,88%,100%{transform:rotate(0deg);} 92%{transform:rotate(-5deg);} 96%{transform:rotate(4deg);} }
      @keyframes agyStudioPetWork { 0%,100%{transform:translate3d(0,0,0) scale(1,1);} 45%{transform:translate3d(0,-4px,0) scale(0.97,1.04);} 80%{transform:translate3d(0,0,0) scale(1.04,0.96);} }
      @keyframes agyStudioPetPaws { 0%,100%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-2.5px,0);} }
      @keyframes agyStudioPetTail { 0%{transform:rotate(-11deg);} 100%{transform:rotate(13deg);} }
      @keyframes agyStudioPetEarWork { 0%,100%{transform:rotate(0deg);} 50%{transform:rotate(3deg);} }
      @keyframes agyStudioPetEarPoke { 0%{transform:rotate(-7deg);} 100%{transform:rotate(7deg);} }
      @keyframes agyStudioPetAccBob { 0%,100%{transform:translate3d(0,0,0) rotate(0deg);} 50%{transform:translate3d(0,-1.5px,0) rotate(3deg);} }
      @keyframes agyStudioPetAccPop { 0%,100%{transform:translate3d(0,0,0) scale(1);} 45%{transform:translate3d(0,-3px,0) scale(1.08);} }
      @keyframes agyStudioPetRing { 0%{transform:rotate(0deg);} 100%{transform:rotate(360deg);} }
      @keyframes agyStudioPetHop { 0%{transform:translate3d(0,0,0) scale(1,1);} 18%{transform:translate3d(0,1px,0) scale(1.10,0.90);} 46%{transform:translate3d(0,-10px,0) scale(0.93,1.09);} 76%{transform:translate3d(0,0,0) scale(1.04,0.96);} 100%{transform:translate3d(0,0,0) scale(1,1);} }
      @keyframes agyStudioPetPoke { 0%{transform:translate3d(0,0,0) scale(1,1);} 20%{transform:translate3d(0,2px,0) scale(1.12,0.88);} 48%{transform:translate3d(0,-9px,0) scale(0.92,1.10) rotate(-3deg);} 74%{transform:translate3d(0,0,0) scale(1.05,0.95) rotate(2deg);} 100%{transform:translate3d(0,0,0) scale(1,1) rotate(0deg);} }
      @keyframes agyStudioPetSparkle { 0%,100%{transform:scale(0.85) rotate(0deg);opacity:0.65;} 50%{transform:scale(1.15) rotate(12deg);opacity:1;} }
      @keyframes agyStudioPetSleepBreath { 0%,100%{transform:translate3d(0,1px,0) scale(1.02,0.98);} 50%{transform:translate3d(0,0,0) scale(0.99,1.02);} }
      @keyframes agyStudioPetBubble { 0%,100%{transform:scale(0.82);opacity:0.72;} 50%{transform:scale(1.18);opacity:1;} }
      @keyframes agyStudioPetZzz { 0%{transform:translate3d(0,2px,0);opacity:0.2;} 50%{transform:translate3d(3px,-5px,0);opacity:0.9;} 100%{transform:translate3d(6px,-11px,0);opacity:0;} }
      @media (max-width: 720px) {
        #${DIALOG_ID} .agy-grid-2,
        #${DIALOG_ID} .agy-grid-3,
        #${DIALOG_ID} .agy-builder-layout {
          grid-template-columns: 1fr;
        }
      }
    `.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    styleRoot.appendChild(style);
  }

  function ensureDialog() {
    ensureStyles();
    let dialog = document.getElementById(DIALOG_ID);
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = DIALOG_ID;
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'agy-theme-modal-title');
    dialog.innerHTML = `
      <div id="agy-custom-theme-modal-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:15px 22px;border-bottom:1px solid rgba(255,255,255,0.08);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span id="agy-theme-modal-title" style="font-size:16.5px;font-weight:600;letter-spacing:-0.2px;">${AGY.escapeHtml(t('studio.title'))}</span>
          <span id="agy-custom-theme-badge" style="font-size:11.5px;padding:2px 9px;border-radius:9999px;font-weight:500;border:1px solid transparent;"></span>
          <span id="agy-shortcut-pill" style="font-size:11px;padding:2px 7px;border-radius:6px;opacity:0.72;">Ctrl+Alt+T</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div id="agy-studio-tabs" role="tablist" aria-label="${AGY.escapeHtml(t('studio.sectionsAria'))}" style="display:flex;align-items:center;gap:4px;padding:3px;border-radius:11px;"></div>
          <div id="agy-lang-switch" role="group" aria-label="${AGY.escapeHtml(t('studio.langAria'))}" style="display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:9px;"></div>
          <button id="agy-theme-modal-close-btn" type="button" aria-label="${AGY.escapeHtml(t('studio.closeAria'))}" style="cursor:pointer;width:30px;height:30px;border-radius:8px;font-size:15px;display:flex;align-items:center;justify-content:center;">✕</button>
        </div>
      </div>
      <div id="agy-scene-bar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 22px;border-bottom:1px solid rgba(255,255,255,0.08);flex-wrap:wrap;"></div>
      <div id="agy-theme-modal-body" style="flex:1;overflow-y:auto;min-height:0;"></div>
    `;
    document.body.appendChild(dialog);

    const closeBtn = dialog.querySelector('#agy-theme-modal-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => close());
    }

    // Always roll back Native /theme live preview vars when closed via Esc, backdrop click, or close()
    dialog.addEventListener('close', () => {
      clearNativeLivePreview();
    });

    // Progressive enhancement fallback ONLY when native closedBy is unsupported
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let downOutside = false;
      const isOutside = (ev) => {
        const rect = dialog.getBoundingClientRect();
        return ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom;
      };
      dialog.addEventListener('pointerdown', (ev) => {
        downOutside = ev.target === dialog && isOutside(ev);
      });
      dialog.addEventListener('pointerup', (ev) => {
        if (downOutside && ev.target === dialog && isOutside(ev)) {
          dialog.close();
        }
        downOutside = false;
      });
    }

    return dialog;
  }

  function pickOnPrimaryColor(primaryColor) {
    const pal = (AGY.mod && AGY.mod.palette) || null;
    const darkInk = '#090d16';
    const lightInk = '#ffffff';
    let rgb = null;
    if (pal && typeof pal.toRgbaTuple === 'function') {
      const tup = pal.toRgbaTuple(primaryColor);
      if (tup) rgb = [tup[0], tup[1], tup[2]];
    } else if (typeof primaryColor === 'string') {
      const s = primaryColor.trim();
      const hex6 = /^#([0-9a-f]{6})$/i.exec(s);
      const hex3 = /^#([0-9a-f]{3})$/i.exec(s);
      if (hex6) {
        rgb = [parseInt(hex6[1].slice(0, 2), 16), parseInt(hex6[1].slice(2, 4), 16), parseInt(hex6[1].slice(4, 6), 16)];
      } else if (hex3) {
        rgb = [parseInt(hex3[1][0] + hex3[1][0], 16), parseInt(hex3[1][1] + hex3[1][1], 16), parseInt(hex3[1][2] + hex3[1][2], 16)];
      }
    }
    if (!rgb) return darkInk;
    const calcRatio = (c1, c2) => {
      if (pal && typeof pal.contrastRatio === 'function') return pal.contrastRatio(c1, c2);
      const lin = (v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      const lum = (r) => 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]);
      const l1 = lum(c1);
      const l2 = lum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const crDark = calcRatio([9, 13, 22], rgb);
    const crLight = calcRatio([255, 255, 255], rgb);
    return crDark >= crLight ? darkInk : lightInk;
  }

  function getPaletteColors(isLight, theme) {
    const esc = typeof AGY.escapeHtml === 'function' ? AGY.escapeHtml : (s) => String(s ?? '');
    const safeToken = (val, fallback) => {
      const cleaned = (typeof AGY.safeCssToken === 'function' && typeof val === 'string') ? AGY.safeCssToken(val) : (typeof val === 'string' ? val : '');
      return esc(cleaned || fallback);
    };
    const rawPrimary = (theme && typeof theme.primary === 'string' && theme.primary.trim()) ? theme.primary.trim() : '#fbbf24';
    const primary = safeToken(theme.primary, '#fbbf24');
    const onPrimary = pickOnPrimaryColor(rawPrimary);
    const secondary = safeToken(theme.secondary || theme.primary, '#38bdf8');
    const selBorderColor = safeToken(theme.primary, isLight ? '#2563eb' : '#f4f4f5');
    return {
      text: isLight ? '#0f172a' : '#f4f4f5',
      heading: isLight ? '#0f172a' : '#ffffff',
      label: isLight ? '#334155' : '#d4d4d8',
      muted: isLight ? '#475569' : '#a1a1aa',
      divider: isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.08)',
      border: isLight ? 'rgba(15, 23, 42, 0.15)' : 'rgba(255, 255, 255, 0.12)',
      btnBg: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.08)',
      cardBg: safeToken(theme.cardBg, isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(14, 12, 12, 0.78)'),
      cardSelBg: safeToken(theme.cardSelectedBg, isLight ? 'rgba(226, 232, 240, 0.92)' : 'rgba(42, 34, 30, 0.68)'),
      cardSelBorder: `1.5px solid ${selBorderColor}`,
      inputBg: isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(0, 0, 0, 0.35)',
      tabTrack: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)',
      tabActiveBg: isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.14)',
      dangerBg: 'rgba(239, 68, 68, 0.14)',
      dangerBorder: 'rgba(239, 68, 68, 0.35)',
      dangerText: isLight ? '#b91c1c' : '#fca5a5',
      okText: isLight ? '#15803d' : '#86efac',
      primary,
      onPrimary,
      secondary,
      accentBorder: safeToken(theme.borderColor, isLight ? 'rgba(37, 99, 235, 0.28)' : 'rgba(255, 255, 255, 0.18)')
    };
  }

  function renderHeader(dialog, st, theme, c) {
    const keys = AGY.THEME_KEYS || [];
    const titleEl = dialog.querySelector('#agy-theme-modal-title');
    if (titleEl) {
      titleEl.textContent = t('studio.title');
      titleEl.style.color = c.text;
    }
    const headerEl = dialog.querySelector('#agy-custom-theme-modal-header');
    if (headerEl) headerEl.style.borderBottomColor = c.divider;
    const badgeEl = dialog.querySelector('#agy-custom-theme-badge');
    if (badgeEl) {
      const countText = keys.length === 1
        ? t('studio.presetSingular', { count: keys.length })
        : t('studio.presetsCount', { count: keys.length });
      badgeEl.textContent = countText + (st.customPalette ? t('studio.autoMatchedSuffix') : '');
    }
    const scPill = dialog.querySelector('#agy-shortcut-pill');
    if (scPill) {
      scPill.style.background = c.btnBg;
      scPill.style.color = c.muted;
      scPill.style.border = `1px solid ${c.border}`;
    }
    const closeBtn = dialog.querySelector('#agy-theme-modal-close-btn');
    if (closeBtn) {
      closeBtn.setAttribute('aria-label', t('studio.closeAria'));
      closeBtn.style.background = c.btnBg;
      closeBtn.style.border = `1px solid ${c.border}`;
      closeBtn.style.color = c.label;
    }

    const langEl = dialog.querySelector('#agy-lang-switch');
    if (langEl) {
      langEl.setAttribute('aria-label', t('studio.langAria'));
      langEl.style.background = c.tabTrack;
      langEl.style.border = `1px solid ${c.border}`;
      const curLang = st.language === 'vi' ? 'vi' : 'en';
      langEl.innerHTML = ['en', 'vi'].map((code) => {
        const isSel = curLang === code;
        return `<button class="agy-lang-btn" type="button" data-lang="${code}" aria-pressed="${isSel ? 'true' : 'false'}" style="background:${isSel ? c.tabActiveBg : 'transparent'};color:${isSel ? c.heading : c.muted};border-color:${isSel ? c.border : 'transparent'};">${code.toUpperCase()}</button>`;
      }).join('');
      langEl.querySelectorAll('.agy-lang-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextLang = btn.dataset.lang === 'vi' ? 'vi' : 'en';
          if (nextLang !== (AGY.getState().language === 'vi' ? 'vi' : 'en')) {
            statusBanner = '';
            AGY.applyTheme({ language: nextLang });
            if (lastRenderedLang !== nextLang) render(false);
          }
        });
      });
    }

    const tabsEl = dialog.querySelector('#agy-studio-tabs');
    if (!tabsEl) return;
    tabsEl.setAttribute('aria-label', t('studio.sectionsAria'));
    tabsEl.style.background = c.tabTrack;
    tabsEl.style.border = `1px solid ${c.border}`;
    const fxActive = st.ambientFx !== 'off' || st.composerAura || st.typingSparks || st.horizonGlow;
    const compActive = Boolean(st.companionEnabled);
    const tabs = [
      { id: 'native', label: t('studio.tab.native'), dot: false },
      { id: 'appearance', label: t('studio.tab.appearance'), dot: false },
      { id: 'fx', label: t('studio.tab.fx'), dot: fxActive },
      { id: 'companion', label: t('studio.tab.companion'), dot: compActive }
    ];
    tabsEl.innerHTML = tabs.map((tab) => {
      const sel = activeTab === tab.id;
      return `
        <button class="agy-tab-btn" type="button" role="tab" data-tab="${tab.id}" aria-selected="${sel ? 'true' : 'false'}" style="background:${sel ? c.tabActiveBg : 'transparent'};color:${sel ? c.heading : c.muted};border-color:${sel ? c.border : 'transparent'};">
          <span>${AGY.escapeHtml(tab.label)}</span>
          ${tab.dot ? `<span class="agy-tab-dot" style="background:${c.primary};"></span>` : ''}
        </button>
      `;
    }).join('');

    tabsEl.querySelectorAll('.agy-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab;
        if (nextTab && nextTab !== activeTab) {
          activeTab = nextTab;
          statusBanner = '';
          render(true);
        }
      });
    });

    renderSceneBar(dialog, st, c);
  }

  function hasRichFx(st) {
    return Boolean(
      st && (
        (typeof st.ambientFx === 'string' && st.ambientFx !== 'off') ||
        st.composerAura ||
        st.typingSparks ||
        st.companionEnabled
      )
    );
  }

  function deriveActiveScene(st) {
    if (
      st.colorMode === 'follow_host' &&
      !st.wpEnabled &&
      st.ambientFx === 'off' &&
      !st.composerAura &&
      !st.typingSparks &&
      !st.horizonGlow &&
      !st.companionEnabled
    ) {
      return 'silent_eco';
    }
    if (
      st.wpEnabled &&
      st.ambientFx === 'off' &&
      !st.composerAura &&
      !st.typingSparks &&
      st.horizonGlow &&
      !st.companionEnabled
    ) {
      return 'deep_focus';
    }
    if (
      (st.colorMode === 'follow_host' || st.wpEnabled) &&
      hasRichFx(st)
    ) {
      return 'full_visuals';
    }
    return '';
  }

  function readVisualSnapshot() {
    try {
      const raw = localStorage.getItem(SCENE_SNAPSHOT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (e) {}
    return null;
  }

  function saveVisualSnapshotIfRich(st) {
    if (!hasRichFx(st)) return;
    try {
      localStorage.setItem(SCENE_SNAPSHOT_KEY, JSON.stringify({
        colorMode: st.colorMode === 'follow_host' ? 'follow_host' : 'preset',
        wpEnabled: Boolean(st.wpEnabled),
        ambientFx: st.ambientFx,
        composerAura: Boolean(st.composerAura),
        typingSparks: Boolean(st.typingSparks),
        horizonGlow: Boolean(st.horizonGlow),
        companionEnabled: Boolean(st.companionEnabled)
      }));
    } catch (e) {}
  }

  function applyScenePreset(sceneId) {
    const cur = AGY.getState();
    let patch = null;
    if (sceneId === 'full_visuals') {
      const snap = readVisualSnapshot();
      patch = hasRichFx(snap)
        ? {
            colorMode: snap.colorMode === 'follow_host' ? 'follow_host' : 'preset',
            wpEnabled: snap.wpEnabled !== undefined ? Boolean(snap.wpEnabled) : true,
            ambientFx: (typeof snap.ambientFx === 'string' && snap.ambientFx) ? snap.ambientFx : 'off',
            composerAura: Boolean(snap.composerAura),
            typingSparks: Boolean(snap.typingSparks),
            horizonGlow: Boolean(snap.horizonGlow),
            companionEnabled: Boolean(snap.companionEnabled)
          }
        : {
            colorMode: 'preset',
            wpEnabled: true,
            ambientFx: 'stardust',
            composerAura: true,
            horizonGlow: true,
            companionEnabled: true
          };
    } else if (sceneId === 'deep_focus') {
      saveVisualSnapshotIfRich(cur);
      const snap = readVisualSnapshot();
      const comingFromSilentEco = cur.colorMode === 'follow_host' && !cur.wpEnabled;
      const nextColorMode = comingFromSilentEco
        ? ((snap && snap.colorMode === 'follow_host') ? 'follow_host' : 'preset')
        : cur.colorMode;
      patch = {
        colorMode: nextColorMode,
        wpEnabled: true,
        ambientFx: 'off',
        composerAura: false,
        typingSparks: false,
        horizonGlow: true,
        companionEnabled: false
      };
    } else if (sceneId === 'silent_eco') {
      saveVisualSnapshotIfRich(cur);
      patch = {
        colorMode: 'follow_host',
        wpEnabled: false,
        ambientFx: 'off',
        composerAura: false,
        typingSparks: false,
        horizonGlow: false,
        companionEnabled: false
      };
    }
    if (!patch) return cur;
    return AGY.applyTheme(patch);
  }

  function renderSceneBar(dialog, st, c) {
    const bar = dialog.querySelector('#agy-scene-bar');
    if (!bar) return;
    bar.style.borderBottomColor = c.divider;
    bar.style.background = c.tabTrack;
    const activeScene = deriveActiveScene(st);
    const items = [
      { id: 'full_visuals', key: 'full' },
      { id: 'deep_focus', key: 'focus' },
      { id: 'silent_eco', key: 'eco' }
    ];
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span style="font-size:11.5px;font-weight:600;color:${c.muted};">${AGY.escapeHtml(t('scene.label'))}</span>
        ${items.map((item) => {
          const sel = activeScene === item.id;
          return `<button class="agy-scene-btn agy-pill-btn" type="button" data-scene="${item.id}" title="${AGY.escapeHtml(t(`scene.${item.key}.desc`))}" aria-pressed="${sel ? 'true' : 'false'}" style="background:${sel ? c.primary : c.btnBg};color:${sel ? c.onPrimary : c.text};border:1px solid ${sel ? c.primary : c.border};font-weight:${sel ? '600' : '500'};">${AGY.escapeHtml(t(`scene.${item.key}.label`))}</button>`;
        }).join('')}
      </div>
    `;
    bar.querySelectorAll('.agy-scene-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.scene;
        const keyMap = { full_visuals: 'full', deep_focus: 'focus', silent_eco: 'eco' };
        if (hasOwn(keyMap, sid)) {
          applyScenePreset(sid);
          setStatus(t('status.sceneApplied', { name: t(`scene.${keyMap[sid]}.label`) }), false);
        }
      });
    });
  }

  function renderAppearanceTab(st, theme, c) {
    const esc = AGY.escapeHtml;
    const safeUrl = AGY.safeCssUrl;
    const THEMES = AGY.THEMES || {};
    const keys = AGY.THEME_KEYS || [];
    const inputStyles = AGY.INPUT_STYLES || {};
    const checkSvg = AGY.CHECK_SVG || '✓';
    const effUserAv = st.userAvatar === 'none' ? '' : (st.userAvatar || theme.userAvatar || '');
    const effAgentAv = st.agentAvatar === 'none' ? '' : (st.agentAvatar || theme.agentAvatar || '');
    const showHint = !isHintDismissed() && st.ambientFx === 'off' && !st.companionEnabled;
    const resolveThemeWp = (val) => (
      val && typeof AGY.resolveThemeAssetUrl === 'function' ? AGY.resolveThemeAssetUrl(val) : (val || '')
    );
    const wpUrl = st.customWp || resolveThemeWp(theme.wallpaper) || '';
    const hasMediaApi = Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.baseUrl);
    const isPresetFont = FONT_PRESETS.some((f) => f.value === st.chatFont);
    const hb = AGY.mod.hostBridge || null;
    const detectedModel = hb && typeof hb.getDetectedModel === 'function' ? hb.getDetectedModel() : '';
    const liveAccent = hb && typeof hb.getActiveAccent === 'function' ? hb.getActiveAccent() : null;
    const radiusQuickPills = [
      { val: 0, label: t('app.radius.auto') },
      { val: 6, label: t('app.radius.sharp') },
      { val: 14, label: t('app.radius.balanced') },
      { val: 20, label: t('app.radius.soft') }
    ];

    return `
      ${showHint ? `
        <div id="agy-v2-hint-pill" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:11px;border:1px solid ${c.accentBorder};background:${c.cardBg};margin-bottom:14px;font-size:12.5px;color:${c.label};flex-wrap:wrap;">
          <span><strong>${esc(t('app.hintPrefix'))}</strong> ${esc(t('app.hintText'))}</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <button id="agy-hint-goto-fx" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('studio.tab.fx'))}</button>
            <button id="agy-hint-goto-comp" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('app.hintCompBtn'))}</button>
            <button id="agy-hint-dismiss" class="agy-btn" type="button" aria-label="${esc(t('app.hintDismiss'))}" style="background:transparent;border:1px solid ${c.border};color:${c.muted};padding:4px 8px;">✕</button>
          </div>
        </div>
      ` : ''}

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 18px;margin-bottom:16px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('app.colorSourceTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('app.colorSourceDesc'))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button class="agy-color-mode-btn agy-btn" type="button" data-mode="preset" style="background:${st.colorMode !== 'follow_host' ? c.primary : c.btnBg};color:${st.colorMode !== 'follow_host' ? c.onPrimary : c.text};border:1px solid ${st.colorMode !== 'follow_host' ? c.primary : c.border};font-weight:${st.colorMode !== 'follow_host' ? '600' : '500'};">${esc(t('app.colorMode.preset'))}</button>
            <button class="agy-color-mode-btn agy-btn" type="button" data-mode="follow_host" style="background:${st.colorMode === 'follow_host' ? c.primary : c.btnBg};color:${st.colorMode === 'follow_host' ? c.onPrimary : c.text};border:1px solid ${st.colorMode === 'follow_host' ? c.primary : c.border};font-weight:${st.colorMode === 'follow_host' ? '600' : '500'};">${esc(t('app.colorMode.follow_host'))}</button>
          </div>
        </div>
        ${st.colorMode === 'follow_host' ? `
          <div style="font-size:11.5px;color:${c.label};padding:6px 10px;border-radius:8px;background:${c.inputBg};border:1px solid ${c.border};">
            ${esc(t('app.followHostNote'))}
          </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding-top:8px;border-top:1px solid ${c.divider};">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12.5px;font-weight:600;color:${c.label};">${esc(t('app.accentModeTitle'))}</span>
            <button class="agy-accent-mode-btn agy-pill-btn" type="button" data-mode="theme" style="background:${st.accentMode !== 'follow_model' ? c.primary : c.btnBg};color:${st.accentMode !== 'follow_model' ? c.onPrimary : c.text};border:1px solid ${st.accentMode !== 'follow_model' ? c.primary : c.border};font-weight:${st.accentMode !== 'follow_model' ? '600' : '500'};">${esc(t('app.accentMode.theme'))}</button>
            <button class="agy-accent-mode-btn agy-pill-btn" type="button" data-mode="follow_model" style="background:${st.accentMode === 'follow_model' ? c.primary : c.btnBg};color:${st.accentMode === 'follow_model' ? c.onPrimary : c.text};border:1px solid ${st.accentMode === 'follow_model' ? c.primary : c.border};font-weight:${st.accentMode === 'follow_model' ? '600' : '500'};">${esc(t('app.accentMode.follow_model'))}</button>
          </div>
          ${st.accentMode === 'follow_model' ? `
            <div style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:${c.label};">
              <span style="width:11px;height:11px;border-radius:9999px;background:${esc((liveAccent && liveAccent.primary) || c.primary)};border:1px solid ${c.border};"></span>
              <span style="width:11px;height:11px;border-radius:9999px;background:${esc((liveAccent && liveAccent.secondary) || c.secondary)};border:1px solid ${c.border};"></span>
              <span>${esc(detectedModel ? t('app.modelDetected', { model: detectedModel }) : t('app.modelWaiting'))}</span>
            </div>
          ` : ''}
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:16px 18px;margin-bottom:16px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('app.backdropTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('app.backdropDesc'))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:${c.label};cursor:pointer;">
              <input id="agy-wp-toggle" type="checkbox" ${st.wpEnabled ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;" />
              ${esc(t('app.backdropToggle'))}
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
              ${esc(t('app.dim'))}
              <input id="agy-dim-slider" type="range" min="15" max="92" value="${st.dimming}" style="width:92px;cursor:pointer;accent-color:${c.primary};height:5px;" />
              <span id="agy-dim-val" style="min-width:32px;text-align:right;color:${c.text};">${st.dimming}%</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
              ${esc(t('app.blur'))}
              <input id="agy-blur-slider" type="range" min="0" max="16" value="${st.glassBlur}" style="width:78px;cursor:pointer;accent-color:${c.primary};height:5px;" />
              <span id="agy-blur-val" style="min-width:28px;text-align:right;color:${c.text};">${st.glassBlur}px</span>
            </label>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid ${c.divider};">
          <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">
            ${esc(t('app.customImage'))}
            <input id="agy-wp-upload" type="file" accept="image/*" style="display:none;" />
          </label>
          ${st.customWp ? `<button id="agy-wp-clear" class="agy-btn" type="button" style="background:transparent;border:1px solid ${c.border};color:${c.muted};">${esc(t('app.clearImage'))}</button>` : ''}
          <label class="agy-btn" title="${esc(hasMediaApi ? t('app.customVideoTitleApi') : t('app.customVideoTitleNoApi'))}" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">
            ${esc(t('app.customVideo'))}
            <input id="agy-video-upload" type="file" accept="video/mp4,video/webm,image/webp" style="display:none;" />
          </label>
          ${st.customVideo ? `
            <span style="font-size:11.5px;color:${c.okText};max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(st.customVideo)}">${esc(t('app.videoActive', { name: st.customVideo }))}</span>
            <button id="agy-video-clear" class="agy-btn" type="button" style="background:${c.dangerBg};border:1px solid ${c.dangerBorder};color:${c.dangerText};">${esc(t('app.clearVideo'))}</button>
          ` : ''}
          <button id="agy-automatch-btn" class="agy-btn" type="button" ${wpUrl ? '' : 'disabled'} style="background:${c.primary};border:1px solid transparent;color:${c.onPrimary};font-weight:600;opacity:${wpUrl ? '1' : '0.45'};">
            ${esc(t('app.autoMatch'))}
          </button>
          ${st.customPalette ? `
            <span style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:${c.muted};">
              <span style="width:12px;height:12px;border-radius:9999px;background:${esc(st.customPalette.primary || c.primary)};border:1px solid ${c.border};"></span>
              <span style="width:12px;height:12px;border-radius:9999px;background:${esc(st.customPalette.secondary || c.secondary)};border:1px solid ${c.border};"></span>
              ${esc(st.customPalette.isLight ? t('app.light') : t('app.dark'))}
            </span>
            <button id="agy-palette-clear" class="agy-btn" type="button" style="background:transparent;border:1px solid ${c.border};color:${c.muted};">${esc(t('app.resetPalette'))}</button>
          ` : ''}
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:3px;">${esc(t('app.presetsTitle', { count: keys.length }))}</div>
        <div style="font-size:12px;color:${c.muted};margin-bottom:10px;">${esc(t('app.presetsDesc'))}</div>
        <div class="agy-grid-2">
          ${keys.map((name) => {
            const th = hasOwn(THEMES, name) ? THEMES[name] : {};
            const safeName = esc(name);
            const isSel = name === st.themeName;
            const isThLight = Boolean(th.isLight);
            const resolvedThWp = resolveThemeWp(th.wallpaper);
            const thumbBg = resolvedThWp
              ? `linear-gradient(180deg, rgba(0,0,0,0.12), rgba(14,12,12,0.82)), url('${esc(safeUrl(resolvedThWp))}')`
              : esc(th.pureBg || th.bg || '#111827');
            const ornStyle = th.isOrnament
              ? 'right:10px;bottom:8px;width:72px;height:22px;background-position:center;'
              : 'right:12px;bottom:4px;width:40px;height:34px;background-position:bottom center;';
            const nameInk = isThLight && !resolvedThWp ? '#0f172a' : '#ffffff';
            const nameShadow = isThLight && !resolvedThWp ? 'none' : '0 1px 4px rgba(0,0,0,0.78)';
            return `
              <div class="agy-preset-card" data-name="${safeName}" style="border-radius:12px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${c.cardBg};overflow:hidden;cursor:pointer;display:flex;flex-direction:column;transition:border-color 0.15s ease;">
                <div style="height:66px;width:100%;background-image:${thumbBg};background-size:cover;background-position:${esc(th.bgPosition || 'center')};position:relative;display:flex;align-items:flex-end;justify-content:space-between;padding:8px 12px;">
                  ${th.sticker ? `<div style="position:absolute;${ornStyle}background-image:url('${esc(safeUrl(th.sticker))}');background-size:contain;background-repeat:no-repeat;pointer-events:none;"></div>` : ''}
                  <span style="font-size:13.5px;font-weight:600;color:${nameInk};text-shadow:${nameShadow};position:relative;z-index:1;">${safeName}</span>
                  <span style="font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:9999px;background:${isThLight ? 'rgba(255,255,255,0.88)' : 'rgba(10,14,26,0.78)'};color:${isThLight ? '#0f172a' : '#e2e8f0'};border:1px solid ${isThLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.18)'};position:relative;z-index:1;">${esc(isThLight ? t('app.light') : t('app.dark'))}</span>
                </div>
                <div style="padding:9px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span style="font-size:11.5px;color:${c.muted};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(th.concept || '')}</span>
                  <div class="agy-card-check-slot" style="color:${c.primary};flex-shrink:0;">${isSel ? checkSvg : ''}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:3px;">${esc(t('app.bubbleTitle'))}</div>
        <div style="font-size:12px;color:${c.muted};margin-bottom:10px;">${esc(t('app.bubbleDesc'))}</div>
        <div class="agy-grid-2">
          ${keys.map((name) => {
            const th = hasOwn(THEMES, name) ? THEMES[name] : {};
            const safeName = esc(name);
            const isSel = name === st.bubbleName;
            const sTop = th.isOrnament ? Math.round((th.stickerTop || 0) * 0.85) : Math.round((th.stickerTop || 0) * 0.74);
            const sW = Math.round((th.stickerW || 0) * 0.78);
            const sH = th.isOrnament ? Math.round((th.stickerH || 0) * 0.8) : Math.round((th.stickerH || 0) * 0.78);
            return `
              <div class="agy-bubble-card" data-name="${safeName}" style="position:relative;border-radius:12px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.cardBg};padding:20px 16px 12px 16px;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;min-height:102px;">
                <div style="display:flex;justify-content:center;align-items:center;width:100%;margin:4px 0 10px 0;">
                  <div style="position:relative;width:186px;height:42px;padding:1.2px;border-radius:${th.isScroll ? '6px' : '12px'};background:${esc(th.frameBg)};box-shadow:0 4px 12px rgba(0,0,0,0.35),0 0 8px ${esc(th.glow)};">
                    <div style="position:relative;width:100%;height:100%;background:${esc(th.bg)};border:${esc(th.innerBorder || '1px solid ' + th.borderColor)};border-radius:${th.isScroll ? '4px' : '11px'};display:flex;align-items:center;padding:0 14px;">
                      ${th.sticker ? `<div style="position:absolute;top:${sTop}px;right:8px;width:${sW}px;height:${sH}px;background-image:url('${esc(safeUrl(th.sticker))}');background-size:contain;background-position:${th.isOrnament ? 'center' : 'bottom center'};background-repeat:no-repeat;pointer-events:none;"></div>` : ''}
                      <span style="font-size:13px;font-weight:500;color:${esc(th.textColor)};">${esc(t('app.bubblePreview'))}</span>
                    </div>
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:13px;font-weight:500;color:${c.text};">${safeName}</span>
                  <div class="agy-card-check-slot" style="color:${c.primary};">${isSel ? checkSvg : ''}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:3px;">${esc(t('app.composerTitle'))}</div>
        <div style="font-size:12px;color:${c.muted};margin-bottom:10px;">${esc(t('app.composerDesc'))}</div>
        <div class="agy-grid-2">
          ${Object.entries(inputStyles).map(([key, item]) => {
            const isSel = key === st.inputStyle;
            const bTh = hasOwn(THEMES, st.bubbleName) ? THEMES[st.bubbleName] : theme;
            const prevSticker = bTh.isOrnament
              ? 'top:-12px;right:10px;width:70px;height:20px;background-position:center;'
              : 'top:-20px;right:10px;width:30px;height:26px;background-position:bottom center;';
            const prevInner = key === 'glass'
              ? (bTh.inputGlassBg || 'rgba(20,15,13,0.45)')
              : (bTh.inputCardBg || 'rgba(26,18,15,0.92)');
            const lblKey = `input.${key}.label`;
            const dscKey = `input.${key}.desc`;
            const lblText = t(lblKey) !== lblKey ? t(lblKey) : item.label;
            const dscText = t(dscKey) !== dscKey ? t(dscKey) : item.desc;
            return `
              <div class="agy-input-card" data-style="${esc(key)}" style="border-radius:12px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.cardBg};padding:14px 16px;cursor:pointer;display:flex;flex-direction:column;gap:10px;">
                <div class="agy-input-preview-outer" style="position:relative;margin-top:6px;padding:1.5px;border-radius:10px;background:${key === 'double_gold' ? 'linear-gradient(135deg,#f59e0b,#fbbf24)' : esc(bTh.frameBg)};">
                  <div class="agy-input-preview-sticker" style="position:absolute;${prevSticker}background-image:url('${esc(safeUrl(bTh.sticker || ''))}');background-size:contain;background-repeat:no-repeat;display:${key !== 'minimal' && bTh.sticker ? 'block' : 'none'};pointer-events:none;"></div>
                  <div class="agy-input-preview-inner" style="background:${esc(prevInner)};border-radius:9px;padding:7px 11px;font-size:11.5px;color:${bTh.isLight ? '#475569' : '#a1a1aa'};display:flex;justify-content:space-between;align-items:center;">
                    <span>${esc(t('app.composerPreviewPlaceholder'))}</span>
                    <span class="agy-input-preview-turbo" style="color:${esc(bTh.primary)};font-size:11px;">${esc(t('app.composerPreviewSend'))}</span>
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <div style="font-size:13px;font-weight:500;color:${c.text};">${esc(lblText)}</div>
                    <div style="font-size:11.5px;color:${c.muted};">${esc(dscText)}</div>
                  </div>
                  <div class="agy-card-check-slot" style="color:${c.primary};">${isSel ? checkSvg : ''}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 18px;margin-bottom:16px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('app.avatarsTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('app.avatarsDesc'))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <div id="agy-user-av-preview" style="width:30px;height:30px;border-radius:${st.avatarRadius}%;border:1.5px solid ${c.primary};background:${c.btnBg} ${effUserAv ? `url('${esc(safeUrl(effUserAv))}') center/cover no-repeat` : ''};display:flex;align-items:center;justify-content:center;font-size:11px;color:${c.muted};">${effUserAv ? '' : 'U'}</div>
              <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">
                ${esc(t('app.user'))}
                <input id="agy-user-av-upload" type="file" accept="image/*" style="display:none;" />
              </label>
              <button id="agy-user-av-clear" class="agy-btn" type="button" style="background:transparent;border:1px solid ${c.border};color:${c.muted};">${esc(t('app.off'))}</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div id="agy-agent-av-preview" style="width:30px;height:30px;border-radius:${st.avatarRadius}%;border:1.5px solid ${c.secondary};background:${c.btnBg} ${effAgentAv ? `url('${esc(safeUrl(effAgentAv))}') center/cover no-repeat` : ''};display:flex;align-items:center;justify-content:center;font-size:11px;color:${c.muted};">${effAgentAv ? '' : 'AI'}</div>
              <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">
                ${esc(t('app.agent'))}
                <input id="agy-agent-av-upload" type="file" accept="image/*" style="display:none;" />
              </label>
              <button id="agy-agent-av-clear" class="agy-btn" type="button" style="background:transparent;border:1px solid ${c.border};color:${c.muted};">${esc(t('app.off'))}</button>
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;padding-top:8px;border-top:1px solid ${c.divider};">
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:${c.muted};">
            ${esc(t('app.size'))}
            <input id="agy-av-size" type="range" min="22" max="52" value="${st.avatarSize}" style="width:96px;cursor:pointer;accent-color:${c.primary};height:5px;" />
            <span id="agy-av-size-val" style="min-width:34px;color:${c.text};">${st.avatarSize}px</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:${c.muted};">
            ${esc(t('app.cornerRadius'))}
            <input id="agy-av-rad" type="range" min="0" max="50" value="${st.avatarRadius}" style="width:96px;cursor:pointer;accent-color:${c.primary};height:5px;" />
            <span id="agy-av-rad-val" style="min-width:34px;color:${c.text};">${st.avatarRadius}%</span>
          </label>
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 18px;display:flex;flex-direction:column;gap:12px;">
        <div>
          <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('app.typoTitle'))}</div>
          <div style="font-size:12px;color:${c.muted};">${esc(t('app.typoDesc'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
            ${esc(t('app.font'))}
            <select id="agy-font-select" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:4px 8px;font-size:12px;">
              ${FONT_PRESETS.map((f) => `<option value="${esc(f.value)}" ${st.chatFont === f.value ? 'selected' : ''}>${esc(f.labelKey ? t(f.labelKey) : f.label)}</option>`).join('')}
              ${!isPresetFont && st.chatFont ? `<option value="${esc(st.chatFont)}" selected>${esc(st.chatFont)}</option>` : ''}
            </select>
          </label>
          <input id="agy-font-custom" type="text" value="${esc(st.chatFont)}" placeholder="${esc(t('app.fontCustomPlaceholder'))}" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:4px 8px;font-size:12px;width:155px;" />
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
            ${esc(t('app.fontSize'))}
            <input id="agy-font-size" type="range" min="12" max="17" value="${st.chatFontSize >= 13 ? st.chatFontSize : 12}" style="width:82px;cursor:pointer;accent-color:${c.primary};height:5px;" />
            <span id="agy-font-size-val" style="min-width:44px;color:${c.text};">${esc(st.chatFontSize >= 13 ? st.chatFontSize + 'px' : t('app.auto'))}</span>
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
            ${esc(t('app.bubbleRadius'))}
            <input id="agy-bubble-rad" type="range" min="5" max="20" value="${st.bubbleRadius >= 6 ? st.bubbleRadius : 5}" style="width:82px;cursor:pointer;accent-color:${c.primary};height:5px;" />
            <span id="agy-bubble-rad-val" style="min-width:36px;color:${c.text};">${esc(st.bubbleRadius >= 6 ? st.bubbleRadius + 'px' : t('app.auto'))}</span>
          </label>
          <div style="display:inline-flex;align-items:center;gap:4px;">
            ${radiusQuickPills.map((p) => {
              const sel = st.bubbleRadius === p.val;
              return `<button class="agy-radius-pill agy-pill-btn" type="button" data-radius="${p.val}" style="padding:2px 8px;font-size:11px;background:${sel ? c.primary : c.btnBg};color:${sel ? c.onPrimary : c.text};border:1px solid ${sel ? c.primary : c.border};font-weight:${sel ? '600' : '500'};">${esc(p.label)}</button>`;
            }).join('')}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding-top:10px;border-top:1px solid ${c.divider};">
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:${c.text};cursor:pointer;font-weight:500;">
            <input id="agy-auto-scheme-toggle" type="checkbox" ${st.autoColorScheme ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;" />
            ${esc(t('app.autoScheme'))}
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
            ${esc(t('app.day'))}
            <select id="agy-day-theme" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:4px 8px;font-size:12px;">
              ${keys.map((k) => `<option value="${esc(k)}" ${st.dayTheme === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
            ${esc(t('app.night'))}
            <select id="agy-night-theme" style="background:${c.inputBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:4px 8px;font-size:12px;">
              ${keys.map((k) => `<option value="${esc(k)}" ${st.nightTheme === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>
    `;
  }

  function renderFxTab(st, theme, c) {
    const esc = AGY.escapeHtml;
    const checkSvg = AGY.CHECK_SVG || '✓';
    return `
      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:12px 16px;margin-bottom:16px;font-size:12.5px;color:${c.label};display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <span><strong>${esc(t('fx.guardTitle'))}</strong> ${esc(t('fx.guardDesc'))}</span>
      </div>

      <div style="margin-bottom:18px;">
        <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:3px;">${esc(t('fx.layerTitle'))}</div>
        <div style="font-size:12px;color:${c.muted};margin-bottom:10px;">${esc(t('fx.layerDesc'))}</div>
        <div class="agy-grid-3">
          ${AMBIENT_MODES.map((key) => {
            const isSel = st.ambientFx === key;
            return `
              <div class="agy-fx-card" data-fx="${esc(key)}" style="border-radius:12px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.cardBg};padding:13px 14px;cursor:pointer;display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-size:13.5px;font-weight:600;color:${c.text};">${esc(t(`fx.mode.${key}.label`))}</span>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span style="font-size:10.5px;padding:1.5px 7px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.border};color:${c.muted};">${esc(t(`fx.mode.${key}.badge`))}</span>
                    <span style="color:${c.primary};">${isSel ? checkSvg : ''}</span>
                  </div>
                </div>
                <div style="font-size:11.5px;color:${c.muted};line-height:1.4;">${esc(t(`fx.mode.${key}.desc`))}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 18px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('fx.densityTitle'))}</div>
          <div style="font-size:12px;color:${c.muted};">${esc(t('fx.densityDesc'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${DENSITY_MODES.map((key) => {
            const isSel = st.ambientDensity === key;
            return `
              <button class="agy-density-btn agy-btn" type="button" data-density="${esc(key)}" style="background:${isSel ? c.primary : c.btnBg};color:${isSel ? c.onPrimary : c.text};border:1px solid ${isSel ? c.primary : c.border};font-weight:${isSel ? '600' : '500'};">
                ${esc(t(`fx.density.${key}`))} <span style="opacity:0.75;font-size:11px;">(${esc(t(`fx.density.${key}Hint`))})</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:14px 18px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('fx.auraTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('fx.auraDesc'))}</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${c.text};cursor:pointer;">
            <input id="agy-aura-toggle" type="checkbox" ${st.composerAura ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;width:16px;height:16px;" />
            <span>${esc(st.composerAura ? t('app.on') : t('app.off'))}</span>
          </label>
        </div>
        <div style="height:1px;background:${c.divider};"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('fx.sparksTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('fx.sparksDesc'))}</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${c.text};cursor:pointer;">
            <input id="agy-sparks-toggle" type="checkbox" ${st.typingSparks ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;width:16px;height:16px;" />
            <span>${esc(st.typingSparks ? t('app.on') : t('app.off'))}</span>
          </label>
        </div>
        <div style="height:1px;background:${c.divider};"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('fx.horizonTitle'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('fx.horizonDesc'))}</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:${c.text};cursor:pointer;">
            <input id="agy-horizon-toggle" type="checkbox" ${st.horizonGlow ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;width:16px;height:16px;" />
            <span>${esc(st.horizonGlow ? t('app.on') : t('app.off'))}</span>
          </label>
        </div>
      </div>
    `;
  }

  function renderCharBuilderPanel(st, c) {
    const esc = AGY.escapeHtml;
    const cb = getCharBuilder();
    const isBuilderSelected = st.companionPreset === 'builder';
    const isOpen = isBuilderSelected || builderExpanded;

    if (!isOpen) {
      return `
        <div style="padding-top:10px;border-top:1px solid ${c.divider};display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:13px;font-weight:600;color:${c.heading};">${esc(t('builder.title'))}</div>
            <div style="font-size:11.5px;color:${c.muted};">${esc(t('builder.subtitle'))}</div>
          </div>
          <button id="agy-builder-toggle" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('builder.openToggle'))}</button>
        </div>
      `;
    }

    if (!cb) {
      return `
        <div style="padding-top:10px;border-top:1px solid ${c.divider};font-size:12px;color:${c.muted};">
          ${esc(t('builder.unavailable'))}
        </div>
      `;
    }

    const ch = cb.sanitizeChar ? cb.sanitizeChar(st.companionChar) : (st.companionChar || {});
    const parts = cb.PARTS || {};
    const templates = Array.isArray(cb.STARTER_TEMPLATES) ? cb.STARTER_TEMPLATES : [];
    const bodySwatches = Array.isArray(cb.BODY_SWATCHES) ? cb.BODY_SWATCHES : [];
    const accentSwatches = Array.isArray(cb.ACCENT_SWATCHES) ? cb.ACCENT_SWATCHES : [];
    const cheekSwatches = Array.isArray(cb.CHEEK_SWATCHES) ? cb.CHEEK_SWATCHES : [];
    const svgHtml = cb.renderSvg(ch);

    const partRows = [
      { key: 'body', label: t('builder.part.body'), prefix: 'builder.body.', list: parts.body || [] },
      { key: 'ears', label: t('builder.part.ears'), prefix: 'builder.ears.', list: parts.ears || [] },
      { key: 'eyes', label: t('builder.part.eyes'), prefix: 'builder.eyes.', list: parts.eyes || [] },
      { key: 'mouth', label: t('builder.part.mouth'), prefix: 'builder.mouth.', list: parts.mouth || [] },
      { key: 'accessory', label: t('builder.part.accessory'), prefix: 'builder.acc.', list: parts.accessory || [] }
    ];

    const bodyColorVal = /^#[0-9a-fA-F]{6}$/.test(ch.bodyColor || '') ? ch.bodyColor : '#1e293b';
    const accentColorVal = /^#[0-9a-fA-F]{6}$/.test(ch.accentColor || '') ? ch.accentColor : ( /^#[0-9a-fA-F]{6}$/.test(c.primary) ? c.primary : '#fbbf24' );

    return `
      <div id="agy-char-builder-panel" style="padding:14px 16px;border-radius:12px;border:1px solid ${c.accentBorder};background:${c.inputBg};display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-size:13.5px;font-weight:600;color:${c.heading};">${esc(t('builder.title'))}</div>
            <div style="font-size:11.5px;color:${c.muted};">${esc(t('builder.subtitle'))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button id="agy-builder-randomize" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('builder.randomize'))}</button>
            ${!isBuilderSelected ? `<button id="agy-builder-toggle" class="agy-btn" type="button" style="background:transparent;border:1px solid ${c.border};color:${c.muted};">${esc(t('builder.collapseToggle'))}</button>` : ''}
          </div>
        </div>

        <div class="agy-builder-layout">
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px 10px;border-radius:12px;border:1px solid ${c.border};background:${c.cardBg};">
            <div id="agy-builder-preview-stage" data-mode="${esc(previewMode)}" style="--agy-pet-primary:${esc(c.primary)};--agy-pet-secondary:${esc(c.secondary)};">
              <div id="agy-builder-preview-svg" style="width:120px;height:120px;">${svgHtml}</div>
              <span class="agy-builder-zzz" aria-hidden="true">Zzz</span>
            </div>
            <div id="agy-builder-preview-name" style="font-size:12.5px;font-weight:600;color:${c.heading};min-height:16px;text-align:center;">${esc(ch.name || '')}</div>
            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;">
              ${PREVIEW_STATES.map((m) => {
                const sel = previewMode === m;
                return `<button class="agy-preview-mode-btn agy-pill-btn" type="button" data-mode="${m}" style="background:${sel ? c.primary : c.btnBg};color:${sel ? c.onPrimary : c.text};border:1px solid ${sel ? c.primary : c.border};font-weight:${sel ? '600' : '500'};padding:3px 8px;font-size:11px;">${esc(t(`builder.previewState.${m}`))}</button>`;
              }).join('')}
            </div>
            ${!st.companionEnabled ? `
              <button id="agy-builder-enable-btn" class="agy-btn" type="button" style="width:100%;justify-content:center;background:${c.primary};color:${c.onPrimary};border:1px solid transparent;font-weight:600;margin-top:2px;">
                ${esc(t('builder.enableShow'))}
              </button>
            ` : ''}
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;min-width:0;">
            ${templates.length ? `
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:600;color:${c.muted};min-width:74px;">${esc(t('builder.templates'))}</span>
                ${templates.map((tpl) => {
                  const lbl = tpl.labelKey ? t(tpl.labelKey) : tpl.id;
                  return `<button class="agy-builder-tpl-btn agy-pill-btn" type="button" data-tpl="${esc(tpl.id)}" style="background:${c.btnBg};color:${c.text};border:1px solid ${c.accentBorder};">${esc(lbl)}</button>`;
                }).join('')}
              </div>
            ` : ''}

            ${partRows.map((row) => `
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:600;color:${c.muted};min-width:74px;">${esc(row.label)}</span>
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;flex:1;">
                  ${row.list.map((val) => {
                    const sel = ch[row.key] === val;
                    return `<button class="agy-builder-part-btn agy-pill-btn" type="button" data-part="${esc(row.key)}" data-val="${esc(val)}" style="background:${sel ? c.primary : c.btnBg};color:${sel ? c.onPrimary : c.text};border:1px solid ${sel ? c.primary : c.border};font-weight:${sel ? '600' : '500'};">${esc(t(row.prefix + val))}</button>`;
                  }).join('')}
                </div>
              </div>
            `).join('')}

            <div style="display:flex;flex-direction:column;gap:8px;padding-top:6px;border-top:1px solid ${c.divider};">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:600;color:${c.muted};min-width:74px;">${esc(t('builder.color.body'))}</span>
                ${bodySwatches.map((hex) => {
                  const sel = (ch.bodyColor || '').toLowerCase() === String(hex).toLowerCase();
                  return `<button class="agy-builder-swatch agy-swatch-btn" type="button" data-field="bodyColor" data-color="${esc(hex)}" title="${esc(hex)}" style="background:${esc(hex)};border:${sel ? '2px solid ' + c.primary : '1px solid ' + c.border};box-shadow:${sel ? '0 0 0 2px ' + c.cardBg : 'none'};"></button>`;
                }).join('')}
                <input id="agy-builder-body-color" type="color" value="${esc(bodyColorVal)}" title="${esc(t('builder.color.body'))}" style="width:26px;height:24px;padding:0;border:1px solid ${c.border};border-radius:6px;background:transparent;cursor:pointer;" />
              </div>

              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:600;color:${c.muted};min-width:74px;">${esc(t('builder.color.accent'))}</span>
                <button class="agy-builder-swatch agy-pill-btn" type="button" data-field="accentColor" data-color="" style="background:${!ch.accentColor ? c.primary : c.btnBg};color:${!ch.accentColor ? c.onPrimary : c.text};border:1px solid ${!ch.accentColor ? c.primary : c.border};font-weight:${!ch.accentColor ? '600' : '500'};padding:3px 9px;font-size:11px;">${esc(t('builder.color.autoTheme'))}</button>
                ${accentSwatches.map((hex) => {
                  const sel = (ch.accentColor || '').toLowerCase() === String(hex).toLowerCase();
                  return `<button class="agy-builder-swatch agy-swatch-btn" type="button" data-field="accentColor" data-color="${esc(hex)}" title="${esc(hex)}" style="background:${esc(hex)};border:${sel ? '2px solid ' + c.heading : '1px solid ' + c.border};box-shadow:${sel ? '0 0 0 2px ' + c.cardBg : 'none'};"></button>`;
                }).join('')}
                <input id="agy-builder-accent-color" type="color" value="${esc(accentColorVal)}" title="${esc(t('builder.color.accent'))}" style="width:26px;height:24px;padding:0;border:1px solid ${c.border};border-radius:6px;background:transparent;cursor:pointer;" />
              </div>

              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:600;color:${c.muted};min-width:74px;">${esc(t('builder.color.cheek'))}</span>
                ${cheekSwatches.map((hex) => {
                  const sel = (ch.cheekColor || '').toLowerCase() === String(hex || '').toLowerCase();
                  if (!hex) {
                    return `<button class="agy-builder-swatch agy-swatch-btn" type="button" data-field="cheekColor" data-color="" title="${esc(t('builder.acc.none'))}" style="background:${c.btnBg};color:${c.muted};font-size:11px;border:${sel ? '2px solid ' + c.primary : '1px solid ' + c.border};">✕</button>`;
                  }
                  return `<button class="agy-builder-swatch agy-swatch-btn" type="button" data-field="cheekColor" data-color="${esc(hex)}" title="${esc(hex)}" style="background:${esc(hex)};border:${sel ? '2px solid ' + c.heading : '1px solid ' + c.border};box-shadow:${sel ? '0 0 0 2px ' + c.cardBg : 'none'};"></button>`;
                }).join('')}
              </div>
            </div>

            <div style="display:grid;grid-template-columns:minmax(130px, 0.9fr) minmax(180px, 1.6fr);gap:10px;padding-top:6px;border-top:1px solid ${c.divider};">
              <label style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:${c.muted};">
                <span>${esc(t('builder.nameLabel'))}</span>
                <input id="agy-builder-name" type="text" maxlength="24" value="${esc(ch.name || '')}" placeholder="${esc(t('builder.namePlaceholder'))}" style="background:${c.cardBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:5px 9px;font-size:12px;" />
              </label>
              <label style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:${c.muted};">
                <span>${esc(t('builder.quipsLabel'))}</span>
                <input id="agy-builder-quips" type="text" maxlength="320" value="${esc(ch.customQuips || '')}" placeholder="${esc(t('builder.quipsPlaceholder'))}" style="background:${c.cardBg};color:${c.text};border:1px solid ${c.border};border-radius:7px;padding:5px 9px;font-size:12px;" />
              </label>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCompanionTab(st, theme, c) {
    const esc = AGY.escapeHtml;
    const safeUrl = AGY.safeCssUrl;
    const checkSvg = AGY.CHECK_SVG || '✓';
    const customSlots = st.companionCustom || { idle: '', working: '', done: '' };
    const animePresets = getCompanionGroupIds('anime2d', FALLBACK_ANIME_PRESETS);
    const pixelPresets = getCompanionGroupIds('pixel32', FALLBACK_PIXEL_PRESETS);
    const svgPresets = getCompanionGroupIds('svg', FALLBACK_SVG_PRESETS);
    const pixMod = AGY.mod.pixelCompanions || null;
    const hb = AGY.mod.hostBridge || null;
    const liveAccent = (st.accentMode === 'follow_model' && hb && typeof hb.getActiveAccent === 'function')
      ? hb.getActiveAccent()
      : null;
    const petPrimary = esc((liveAccent && liveAccent.primary) || c.primary);
    const petSecondary = esc((liveAccent && liveAccent.secondary) || c.secondary);

    return `
      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:15px 18px;margin-bottom:16px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('comp.title'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('comp.desc'))}</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:${c.text};cursor:pointer;">
            <input id="agy-comp-toggle" type="checkbox" ${st.companionEnabled ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;width:16px;height:16px;" />
            <span>${esc(st.companionEnabled ? t('comp.enabled') : t('comp.disabled'))}</span>
          </label>
        </div>

        <div>
          <div style="font-size:12.5px;font-weight:600;color:${c.label};margin-bottom:8px;display:flex;align-items:center;gap:6px;">
            <span>${esc(t('comp.group.anime'))}</span>
            <span style="font-size:10px;font-weight:600;padding:1.5px 7px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.primary};">${esc(t('comp.badge.anime2d'))}</span>
          </div>
          <div class="agy-grid-3">
            ${animePresets.map((key) => {
              const isSel = st.companionPreset === key;
              const thumbUrl = typeof AGY.resolveAssetUrl === 'function'
                ? AGY.resolveAssetUrl(`companions/${key}/idle.webp`)
                : '';
              const labelText = t(`comp.preset.${key}.label`);
              const fallbackSvg = `<svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true"><circle cx="18" cy="18" r="13" fill="none" stroke="${esc(c.primary)}" stroke-width="1.8" opacity="0.7"/><path d="M18 9 L20.2 15.8 L27 18 L20.2 20.2 L18 27 L15.8 20.2 L9 18 L15.8 15.8 Z" fill="${esc(c.primary)}" opacity="0.85"/></svg>`;
              return `
                <div class="agy-comp-card" data-preset="${esc(key)}" style="border-radius:11px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.inputBg};padding:11px 12px;cursor:pointer;display:flex;flex-direction:column;gap:8px;transition:border-color 0.15s ease;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="width:52px;height:52px;border-radius:10px;border:1px solid ${c.border};background:${c.btnBg};display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;position:relative;">
                      ${thumbUrl ? `<img class="agy-comp-thumb-img" src="${esc(thumbUrl)}" alt="${esc(labelText)}" style="width:52px;height:52px;object-fit:contain;display:block;" />` : ''}
                      <span class="agy-comp-thumb-fallback" style="display:${thumbUrl ? 'none' : 'flex'};align-items:center;justify-content:center;width:100%;height:100%;">${fallbackSvg}</span>
                    </div>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                      <span style="font-size:10px;font-weight:600;padding:1.5px 7px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.primary};white-space:nowrap;">${esc(t('comp.badge.anime2d'))}</span>
                      <span style="color:${c.primary};min-height:16px;">${isSel ? checkSvg : ''}</span>
                    </div>
                  </div>
                  <div>
                    <div style="font-size:12.5px;font-weight:600;color:${c.text};line-height:1.25;">${esc(labelText)}</div>
                    <div style="font-size:11px;color:${c.muted};margin-top:3px;line-height:1.35;">${esc(t(`comp.preset.${key}.desc`))}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <div style="font-size:12.5px;font-weight:600;color:${c.label};margin-bottom:8px;display:flex;align-items:center;gap:6px;">
            <span>${esc(t('comp.group.pixel'))}</span>
            <span style="font-size:10px;font-weight:600;padding:1.5px 7px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.secondary};">${esc(t('comp.badge.pixel32'))}</span>
          </div>
          <div class="agy-grid-3">
            ${pixelPresets.map((key) => {
              const isSel = st.companionPreset === key;
              const labelText = t(`comp.preset.${key}.label`);
              const svgThumb = pixMod && typeof pixMod.renderPixelSvg === 'function' ? pixMod.renderPixelSvg(key) : '';
              return `
                <div class="agy-comp-card" data-preset="${esc(key)}" style="border-radius:11px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.inputBg};padding:11px 12px;cursor:pointer;display:flex;flex-direction:column;gap:8px;transition:border-color 0.15s ease;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div class="agy-pixel-thumb" style="width:52px;height:52px;border-radius:10px;border:1px solid ${c.border};background:${c.btnBg};display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;--agy-pet-primary:${petPrimary};--agy-pet-secondary:${petSecondary};">
                      ${svgThumb}
                    </div>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                      <span style="font-size:10px;font-weight:600;padding:1.5px 7px;border-radius:9999px;background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.secondary};white-space:nowrap;">${esc(t('comp.badge.pixel32'))}</span>
                      <span style="color:${c.primary};min-height:16px;">${isSel ? checkSvg : ''}</span>
                    </div>
                  </div>
                  <div>
                    <div style="font-size:12.5px;font-weight:600;color:${c.text};line-height:1.25;">${esc(labelText)}</div>
                    <div style="font-size:11px;color:${c.muted};margin-top:3px;line-height:1.35;">${esc(t(`comp.preset.${key}.desc`))}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <div style="font-size:12.5px;font-weight:600;color:${c.label};margin-bottom:8px;">${esc(t('comp.group.svg'))}</div>
          <div class="agy-grid-2">
            ${svgPresets.map((key) => {
              const isSel = st.companionPreset === key;
              return `
                <div class="agy-comp-card" data-preset="${esc(key)}" style="border-radius:11px;border:${isSel ? c.cardSelBorder : '1px solid ' + c.border};background:${isSel ? c.cardSelBg : c.inputBg};padding:11px 13px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <div style="font-size:13px;font-weight:600;color:${c.text};">${esc(t(`comp.preset.${key}.label`))}</div>
                    <div style="font-size:11.5px;color:${c.muted};margin-top:2px;">${esc(t(`comp.preset.${key}.desc`))}</div>
                  </div>
                  <span style="color:${c.primary};flex-shrink:0;">${isSel ? checkSvg : ''}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        ${renderCharBuilderPanel(st, c)}

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:10px;border-top:1px solid ${c.divider};">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:5px;">
              <span style="font-size:12px;color:${c.muted};">${esc(t('comp.dock'))}</span>
              <button class="agy-dock-btn agy-btn" type="button" data-dock="composer" style="background:${st.companionDock === 'composer' ? c.primary : c.btnBg};color:${st.companionDock === 'composer' ? c.onPrimary : c.text};border:1px solid ${st.companionDock === 'composer' ? c.primary : c.border};">${esc(t('comp.dockComposer'))}</button>
              <button class="agy-dock-btn agy-btn" type="button" data-dock="corner" style="background:${st.companionDock === 'corner' ? c.primary : c.btnBg};color:${st.companionDock === 'corner' ? c.onPrimary : c.text};border:1px solid ${st.companionDock === 'corner' ? c.primary : c.border};">${esc(t('comp.dockCorner'))}</button>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.muted};">
              ${esc(t('comp.size'))}
              <input id="agy-comp-size" type="range" min="44" max="128" value="${st.companionSize}" style="width:86px;cursor:pointer;accent-color:${c.primary};height:5px;" />
              <span id="agy-comp-size-val" style="min-width:34px;color:${c.text};">${st.companionSize}px</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:${c.label};cursor:pointer;">
              <input id="agy-comp-quips" type="checkbox" ${st.companionQuips ? 'checked' : ''} style="accent-color:${c.primary};cursor:pointer;" />
              ${esc(t('comp.quips'))}
            </label>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button id="agy-comp-test-working" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('comp.testWorking'))}</button>
            <button id="agy-comp-test-done" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};">${esc(t('comp.testDone'))}</button>
          </div>
        </div>

        <div style="padding-top:10px;border-top:1px solid ${c.divider};">
          <div style="font-size:12.5px;font-weight:600;color:${c.label};margin-bottom:8px;">${esc(t('comp.customSpritesTitle'))}</div>
          <div class="agy-grid-3">
            ${['idle', 'working', 'done'].map((slot) => {
              const rawVal = customSlots[slot] || '';
              const previewUrl = AGY.resolveMediaUrl ? AGY.resolveMediaUrl(rawVal) : rawVal;
              const slotTitle = t(`comp.slot.${slot}`);
              return `
                <div style="border:1px solid ${c.border};background:${c.inputBg};border-radius:10px;padding:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <div style="width:36px;height:36px;border-radius:8px;border:1px solid ${c.border};background:${c.btnBg} ${previewUrl ? `url('${esc(safeUrl(previewUrl))}') center/contain no-repeat` : ''};display:flex;align-items:center;justify-content:center;font-size:10.5px;color:${c.muted};flex-shrink:0;">${previewUrl ? '' : esc(slotTitle)}</div>
                    <div style="min-width:0;">
                      <div style="font-size:12px;font-weight:600;color:${c.text};">${esc(slotTitle)}</div>
                      <div style="font-size:10.5px;color:${c.muted};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(rawVal ? t('comp.uploaded') : t('comp.empty'))}</div>
                    </div>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:4px;">
                    <label class="agy-btn" style="background:${c.btnBg};border:1px solid ${c.accentBorder};color:${c.text};padding:3px 8px;font-size:11px;justify-content:center;">
                      ${esc(t('comp.upload'))}
                      <input class="agy-sprite-upload" data-slot="${slot}" type="file" accept="image/png,image/gif,image/webp,image/jpeg" style="display:none;" />
                    </label>
                    ${rawVal ? `<button class="agy-sprite-clear agy-btn" type="button" data-slot="${slot}" style="background:transparent;border:1px solid ${c.border};color:${c.muted};padding:2px 8px;font-size:10.5px;justify-content:center;">${esc(t('comp.clear'))}</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div style="border:1px solid ${c.accentBorder};background:${c.cardBg};border-radius:12px;padding:15px 18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-size:14.5px;font-weight:600;color:${c.heading};margin-bottom:2px;">${esc(t('pack.title'))}</div>
            <div style="font-size:12px;color:${c.muted};">${esc(t('pack.desc'))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button id="agy-pack-download" class="agy-btn" type="button" style="background:${c.primary};color:${c.onPrimary};border:1px solid transparent;font-weight:600;">${esc(t('pack.download'))}</button>
            <button id="agy-export-btn" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('pack.copyJson'))}</button>
            <button id="agy-import-toggle" class="agy-btn" type="button" style="background:${c.btnBg};border:1px solid ${c.border};color:${c.text};">${esc(t('pack.pasteJson'))}</button>
            <button id="agy-reset-btn" class="agy-btn" type="button" style="background:${c.dangerBg};border:1px solid ${c.dangerBorder};color:${c.dangerText};">${esc(t('pack.resetAll'))}</button>
          </div>
        </div>

        <label id="agy-pack-dropzone" style="border:1.5px dashed ${c.accentBorder};background:${c.inputBg};border-radius:10px;padding:14px 16px;text-align:center;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;">
          <span style="font-size:12.5px;font-weight:500;color:${c.text};">${esc(t('pack.dropTitle'))}</span>
          <span style="font-size:11.5px;color:${c.muted};">${esc(t('pack.dropDesc'))}</span>
          <input id="agy-pack-file" type="file" accept=".json,.agytheme.json,application/json" style="display:none;" />
        </label>

        <div id="agy-import-box" style="display:none;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid ${c.divider};">
          <textarea id="agy-import-text" rows="4" placeholder="${esc(t('pack.pastePlaceholder'))}" style="width:100%;background:${c.inputBg};color:${c.text};border:1px solid ${c.accentBorder};border-radius:8px;padding:8px 10px;font-family:monospace;font-size:12px;resize:vertical;"></textarea>
          <div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;">
            <span id="agy-import-msg" style="font-size:12px;color:${c.dangerText};"></span>
            <button id="agy-import-apply" class="agy-btn" type="button" style="background:${c.primary};color:${c.onPrimary};font-weight:600;border:none;">${esc(t('pack.applyJson'))}</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildStudioExportPack() {
    const stNow = typeof AGY.getState === 'function' ? AGY.getState() : {};
    const ne = AGY.mod && AGY.mod.nativeEditor;
    let nativeTheme = null;
    if (ne && typeof ne.getDraft === 'function' && typeof ne.toCleanNativeThemeObj === 'function') {
      try {
        const d = ne.getDraft();
        const effMode = typeof ne.resolveEffectiveMode === 'function'
          ? ne.resolveEffectiveMode(d.mode, d.seeds && d.seeds.background)
          : (d.mode === 'light' ? 'light' : 'dark');
        nativeTheme = ne.toCleanNativeThemeObj(d, d.id, effMode);
      } catch (e) {}
    }
    const pack = {
      version: 3,
      schema: '3.0',
      exportedAt: new Date().toISOString(),
      name: (nativeTheme && nativeTheme.label) || stNow.themeName || 'Custom Theme',
      config: stNow
    };
    if (nativeTheme) pack.nativeTheme = nativeTheme;
    return pack;
  }

  function applyImportedConfigText(rawText) {
    const parsed = JSON.parse(String(rawText || '').replace(/^\uFEFF/, '').trim());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(t('status.configMustBeObj'));
    }
    const ne = AGY.mod && AGY.mod.nativeEditor;
    const hasNativeTheme = Boolean(parsed.nativeTheme && typeof parsed.nativeTheme === 'object' && !Array.isArray(parsed.nativeTheme));
    const isDirectNativeTheme = !hasNativeTheme && Boolean(parsed.seeds && typeof parsed.seeds === 'object' && !Array.isArray(parsed.seeds));

    let syncedDraft = null;
    if ((hasNativeTheme || isDirectNativeTheme) && ne) {
      try {
        const rawNative = hasNativeTheme ? parsed.nativeTheme : parsed;
        if (typeof ne.setDraft === 'function') {
          syncedDraft = ne.setDraft(rawNative);
        }
      } catch (e) {}
    }

    const source = (parsed.config && typeof parsed.config === 'object' && !Array.isArray(parsed.config))
      ? parsed.config
      : parsed;
    const allowed = {};
    const keys = AGY.CONFIG_KEYS || [];
    keys.forEach((k) => {
      if (hasOwn(source, k) && source[k] !== undefined) allowed[k] = source[k];
    });

    // If importing a direct /theme JSON (seeds) or native-only pack without config, derive customPalette
    if (Object.keys(allowed).length === 0 && (hasNativeTheme || isDirectNativeTheme)) {
      if (ne && typeof ne.draftToAgyThemePack === 'function') {
        const derived = ne.draftToAgyThemePack(syncedDraft || (hasNativeTheme ? parsed.nativeTheme : parsed));
        if (derived && derived.config && typeof derived.config === 'object') {
          keys.forEach((k) => {
            if (hasOwn(derived.config, k) && derived.config[k] !== undefined) {
              allowed[k] = derived.config[k];
            }
          });
        }
      } else {
        const ns = (hasNativeTheme ? parsed.nativeTheme.seeds : parsed.seeds) || {};
        const isLight = String((hasNativeTheme ? parsed.nativeTheme.mode : parsed.mode) || '').toLowerCase() === 'light';
        allowed.colorMode = 'preset';
        allowed.customPalette = {
          isLight,
          primary: ns.primary || (isLight ? '#2563eb' : '#38bdf8'),
          secondary: ns.link || ns.primary || (isLight ? '#0891b2' : '#818cf8'),
          textColor: ns.foreground || (isLight ? '#0f172a' : '#f8fafc'),
          uiTextColor: ns.foreground || (isLight ? '#0f172a' : '#f8fafc')
        };
      }
    }

    if (Object.keys(allowed).length === 0) {
      throw new Error(t('status.noRecognizedFields'));
    }
    // Default omitted v2.1 keys so legacy v1/v2.0 packs are never hijacked by Follow Host/Model
    if (allowed.colorMode === undefined) allowed.colorMode = 'preset';
    if (allowed.accentMode === undefined) allowed.accentMode = 'theme';
    if (allowed.horizonGlow === undefined) allowed.horizonGlow = false;
    AGY.applyTheme(allowed);
  }

  function setStatus(msg, isErr) {
    statusBanner = msg || '';
    statusIsError = Boolean(isErr);
    render(false);
  }

  function bindAppearanceEvents(body, st, theme, c) {
    const THEMES = AGY.THEMES || {};
    const DEFAULT_KEY = AGY.DEFAULT_THEME_KEY || 'Default';
    const checkSvg = AGY.CHECK_SVG || '✓';

    const gotoFx = body.querySelector('#agy-hint-goto-fx');
    if (gotoFx) gotoFx.addEventListener('click', () => { activeTab = 'fx'; statusBanner = ''; render(true); });
    const gotoComp = body.querySelector('#agy-hint-goto-comp');
    if (gotoComp) gotoComp.addEventListener('click', () => { activeTab = 'companion'; statusBanner = ''; render(true); });
    const dismissBtn = body.querySelector('#agy-hint-dismiss');
    if (dismissBtn) dismissBtn.addEventListener('click', () => { dismissHint(); render(false); });

    body.querySelectorAll('.agy-color-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode === 'follow_host' ? 'follow_host' : 'preset';
        AGY.applyTheme({ colorMode: mode });
        render(false);
      });
    });

    body.querySelectorAll('.agy-accent-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode === 'follow_model' ? 'follow_model' : 'theme';
        AGY.applyTheme({ accentMode: mode });
        render(false);
      });
    });

    const wpToggle = body.querySelector('#agy-wp-toggle');
    if (wpToggle) wpToggle.addEventListener('change', (e) => AGY.applyTheme({ wpEnabled: e.target.checked }));

    const dimSlider = body.querySelector('#agy-dim-slider');
    const dimVal = body.querySelector('#agy-dim-val');
    if (dimSlider) {
      dimSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (dimVal) dimVal.textContent = v + '%';
        AGY.applyTheme({ dimming: v }, { debouncePersist: true });
      });
    }

    const blurSlider = body.querySelector('#agy-blur-slider');
    const blurVal = body.querySelector('#agy-blur-val');
    if (blurSlider) {
      blurSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (blurVal) blurVal.textContent = v + 'px';
        AGY.applyTheme({ glassBlur: v }, { debouncePersist: true });
      });
    }

    const wpUpload = body.querySelector('#agy-wp-upload');
    if (wpUpload) {
      wpUpload.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        AGY.compressWallpaperFile(file, (dataUrl) => {
          AGY.applyTheme({ customWp: dataUrl, wpEnabled: true });
          setStatus(t('status.wpApplied'), false);
        });
      });
    }

    const wpClear = body.querySelector('#agy-wp-clear');
    if (wpClear) {
      wpClear.addEventListener('click', () => {
        AGY.applyTheme({ customWp: '' });
        setStatus(t('status.wpCleared'), false);
      });
    }

    const vidUpload = body.querySelector('#agy-video-upload');
    if (vidUpload) {
      vidUpload.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          setStatus(t('status.vidUploading'), false);
          const prevVid = AGY.getState().customVideo;
          const res = await AGY.uploadMediaFile(file, 'bg');
          if (prevVid && prevVid !== res.filename) {
            AGY.deleteMediaFile(prevVid).catch(() => {});
          }
          AGY.applyTheme({ customVideo: res.filename, wpEnabled: true });
          setStatus(t('status.vidActive', { name: res.filename }), false);
        } catch (err) {
          setStatus(err.message || t('status.vidFailed'), true);
        }
      });
    }

    const vidClear = body.querySelector('#agy-video-clear');
    if (vidClear) {
      vidClear.addEventListener('click', async () => {
        const prevVid = AGY.getState().customVideo;
        if (prevVid) await AGY.deleteMediaFile(prevVid);
        AGY.applyTheme({ customVideo: '' });
        setStatus(t('status.vidRemoved'), false);
      });
    }

    const autoMatchBtn = body.querySelector('#agy-automatch-btn');
    if (autoMatchBtn) {
      autoMatchBtn.addEventListener('click', () => {
        const curSt = AGY.getState();
        const baseTh = (hasOwn(THEMES, curSt.themeName) ? THEMES[curSt.themeName] : THEMES[DEFAULT_KEY]) || {};
        const resolvedBaseWp = baseTh.wallpaper && typeof AGY.resolveThemeAssetUrl === 'function'
          ? AGY.resolveThemeAssetUrl(baseTh.wallpaper)
          : (baseTh.wallpaper || '');
        const srcUrl = curSt.customWp || resolvedBaseWp || '';
        if (!srcUrl) {
          setStatus(t('status.autoMatchNeedWp'), true);
          return;
        }
        if (!AGY.mod.palette || typeof AGY.mod.palette.extractFromImage !== 'function') {
          setStatus(t('status.paletteMissing'), true);
          return;
        }
        AGY.mod.palette.extractFromImage(srcUrl, (pal, err) => {
          if (!pal || err) {
            setStatus(t('status.autoMatchFailed', { error: err ? (err.message || err) : t('status.autoMatchUnknown') }), true);
            return;
          }
          AGY.applyTheme({ customPalette: pal });
          setStatus(t('status.autoMatchDone', { mode: pal.isLight ? t('app.light') : t('app.dark') }), false);
        });
      });
    }

    const palClear = body.querySelector('#agy-palette-clear');
    if (palClear) {
      palClear.addEventListener('click', () => {
        AGY.applyTheme({ customPalette: null });
        setStatus(t('status.paletteReset'), false);
      });
    }

    body.querySelectorAll('.agy-preset-card').forEach((card) => {
      card.addEventListener('click', () => {
        const name = card.dataset.name;
        AGY.applyTheme({ colorMode: 'preset', themeName: name, bubbleName: name, customWp: '', customPalette: null });
        statusBanner = '';
        render(false);
      });
    });

    function updateInputPreviews(bName) {
      const activeTh = (hasOwn(THEMES, bName) ? THEMES[bName] : THEMES[DEFAULT_KEY]) || {};
      body.querySelectorAll('.agy-input-card').forEach((card) => {
        const key = card.dataset.style;
        const outer = card.querySelector('.agy-input-preview-outer');
        if (outer) outer.style.background = key === 'double_gold' ? 'linear-gradient(135deg,#f59e0b,#fbbf24)' : activeTh.frameBg;
        const inner = card.querySelector('.agy-input-preview-inner');
        if (inner) {
          inner.style.background = key === 'glass'
            ? (activeTh.inputGlassBg || 'rgba(20,15,13,0.45)')
            : (activeTh.inputCardBg || 'rgba(26,18,15,0.92)');
        }
        const sticker = card.querySelector('.agy-input-preview-sticker');
        if (sticker) {
          if (key !== 'minimal' && activeTh.sticker) {
            sticker.style.display = 'block';
            sticker.style.backgroundImage = `url('${AGY.safeCssUrl(activeTh.sticker)}')`;
          } else {
            sticker.style.display = 'none';
          }
        }
        const turbo = card.querySelector('.agy-input-preview-turbo');
        if (turbo) turbo.style.color = activeTh.primary;
      });
    }

    body.querySelectorAll('.agy-bubble-card').forEach((card) => {
      card.addEventListener('click', () => {
        const name = card.dataset.name;
        AGY.applyTheme({ bubbleName: name });
        body.querySelectorAll('.agy-bubble-card').forEach((b) => {
          const isSel = b.dataset.name === name;
          b.style.border = isSel ? c.cardSelBorder : ('1px solid ' + c.border);
          b.style.background = isSel ? c.cardSelBg : c.cardBg;
          const slot = b.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? checkSvg : '';
        });
        updateInputPreviews(name);
      });
    });

    body.querySelectorAll('.agy-input-card').forEach((card) => {
      card.addEventListener('click', () => {
        const styleKey = card.dataset.style;
        AGY.applyTheme({ inputStyle: styleKey });
        body.querySelectorAll('.agy-input-card').forEach((item) => {
          const isSel = item.dataset.style === styleKey;
          item.style.border = isSel ? c.cardSelBorder : ('1px solid ' + c.border);
          item.style.background = isSel ? c.cardSelBg : c.cardBg;
          const slot = item.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? checkSvg : '';
        });
      });
    });

    const userAvUpload = body.querySelector('#agy-user-av-upload');
    const userAvClear = body.querySelector('#agy-user-av-clear');
    const agentAvUpload = body.querySelector('#agy-agent-av-upload');
    const agentAvClear = body.querySelector('#agy-agent-av-clear');
    const userAvPreview = body.querySelector('#agy-user-av-preview');
    const agentAvPreview = body.querySelector('#agy-agent-av-preview');

    if (userAvUpload) {
      userAvUpload.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        AGY.compressAvatarFile(file, (dataUrl) => {
          AGY.applyTheme({ userAvatar: dataUrl });
          render(false);
        });
      });
    }
    if (userAvClear) {
      userAvClear.addEventListener('click', () => {
        AGY.applyTheme({ userAvatar: 'none' });
        render(false);
      });
    }
    if (agentAvUpload) {
      agentAvUpload.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        AGY.compressAvatarFile(file, (dataUrl) => {
          AGY.applyTheme({ agentAvatar: dataUrl });
          render(false);
        });
      });
    }
    if (agentAvClear) {
      agentAvClear.addEventListener('click', () => {
        AGY.applyTheme({ agentAvatar: 'none' });
        render(false);
      });
    }

    const avSize = body.querySelector('#agy-av-size');
    const avSizeVal = body.querySelector('#agy-av-size-val');
    if (avSize) {
      avSize.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (avSizeVal) avSizeVal.textContent = v + 'px';
        AGY.applyTheme({ avatarSize: v }, { debouncePersist: true });
      });
    }

    const avRad = body.querySelector('#agy-av-rad');
    const avRadVal = body.querySelector('#agy-av-rad-val');
    if (avRad) {
      avRad.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (avRadVal) avRadVal.textContent = v + '%';
        if (userAvPreview) userAvPreview.style.borderRadius = v + '%';
        if (agentAvPreview) agentAvPreview.style.borderRadius = v + '%';
        AGY.applyTheme({ avatarRadius: v }, { debouncePersist: true });
      });
    }

    const fontSelect = body.querySelector('#agy-font-select');
    const fontCustom = body.querySelector('#agy-font-custom');
    if (fontSelect) {
      fontSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (fontCustom) fontCustom.value = val;
        AGY.applyTheme({ chatFont: val });
      });
    }
    if (fontCustom) {
      fontCustom.addEventListener('change', (e) => {
        AGY.applyTheme({ chatFont: e.target.value.trim() });
      });
    }

    const fontSize = body.querySelector('#agy-font-size');
    const fontSizeVal = body.querySelector('#agy-font-size-val');
    if (fontSize) {
      fontSize.addEventListener('input', (e) => {
        const raw = parseInt(e.target.value, 10);
        const eff = raw <= 12 ? 0 : raw;
        if (fontSizeVal) fontSizeVal.textContent = eff >= 13 ? eff + 'px' : t('app.auto');
        AGY.applyTheme({ chatFontSize: eff }, { debouncePersist: true });
      });
    }

    const bubRad = body.querySelector('#agy-bubble-rad');
    const bubRadVal = body.querySelector('#agy-bubble-rad-val');
    if (bubRad) {
      bubRad.addEventListener('input', (e) => {
        const raw = parseInt(e.target.value, 10);
        const eff = raw <= 5 ? 0 : raw;
        if (bubRadVal) bubRadVal.textContent = eff >= 6 ? eff + 'px' : t('app.auto');
        AGY.applyTheme({ bubbleRadius: eff }, { debouncePersist: true });
      });
    }

    body.querySelectorAll('.agy-radius-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = parseInt(btn.dataset.radius, 10);
        const eff = Number.isFinite(val) && val >= 6 ? val : 0;
        AGY.applyTheme({ bubbleRadius: eff });
        render(false);
      });
    });

    const autoSchemeToggle = body.querySelector('#agy-auto-scheme-toggle');
    if (autoSchemeToggle) {
      autoSchemeToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        const cur = AGY.getState();
        const patch = { autoColorScheme: enabled };
        if (enabled && typeof window.matchMedia === 'function') {
          const isLightSys = window.matchMedia('(prefers-color-scheme: light)').matches;
          const target = isLightSys ? cur.dayTheme : cur.nightTheme;
          if (hasOwn(THEMES, target)) {
            patch.themeName = target;
            patch.bubbleName = target;
          }
        }
        AGY.applyTheme(patch);
        render(false);
      });
    }

    const daySel = body.querySelector('#agy-day-theme');
    if (daySel) {
      daySel.addEventListener('change', (e) => {
        const val = e.target.value;
        const patch = { dayTheme: val };
        if (AGY.getState().autoColorScheme && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches) {
          patch.themeName = val;
          patch.bubbleName = val;
        }
        AGY.applyTheme(patch);
        render(false);
      });
    }

    const nightSel = body.querySelector('#agy-night-theme');
    if (nightSel) {
      nightSel.addEventListener('change', (e) => {
        const val = e.target.value;
        const patch = { nightTheme: val };
        if (AGY.getState().autoColorScheme && typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-color-scheme: light)').matches) {
          patch.themeName = val;
          patch.bubbleName = val;
        }
        AGY.applyTheme(patch);
        render(false);
      });
    }
  }

  function bindFxEvents(body) {
    body.querySelectorAll('.agy-fx-card').forEach((card) => {
      card.addEventListener('click', () => {
        const mode = card.dataset.fx || 'off';
        AGY.applyTheme({ ambientFx: mode });
        render(false);
      });
    });

    body.querySelectorAll('.agy-density-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const density = btn.dataset.density || 'medium';
        AGY.applyTheme({ ambientDensity: density });
        render(false);
      });
    });

    const auraToggle = body.querySelector('#agy-aura-toggle');
    if (auraToggle) {
      auraToggle.addEventListener('change', (e) => {
        AGY.applyTheme({ composerAura: e.target.checked });
        render(false);
      });
    }

    const sparksToggle = body.querySelector('#agy-sparks-toggle');
    if (sparksToggle) {
      sparksToggle.addEventListener('change', (e) => {
        AGY.applyTheme({ typingSparks: e.target.checked });
        render(false);
      });
    }

    const horizonToggle = body.querySelector('#agy-horizon-toggle');
    if (horizonToggle) {
      horizonToggle.addEventListener('change', (e) => {
        AGY.applyTheme({ horizonGlow: e.target.checked });
        render(false);
      });
    }
  }

  function bindCharBuilderEvents(body) {
    const toggleBtn = body.querySelector('#agy-builder-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        builderExpanded = !builderExpanded;
        render(false);
      });
    }

    const cb = getCharBuilder();
    if (!cb) return;

    function getCurrentChar() {
      const cur = AGY.getState().companionChar;
      return cb.sanitizeChar ? cb.sanitizeChar(cur) : { ...(cur || {}) };
    }

    function commitChar(patch, rerender) {
      const next = cb.sanitizeChar ? cb.sanitizeChar({ ...getCurrentChar(), ...patch }) : { ...getCurrentChar(), ...patch };
      AGY.applyTheme({ companionPreset: 'builder', companionChar: next });
      if (rerender) {
        render(false);
      } else {
        const svgSlot = body.querySelector('#agy-builder-preview-svg');
        if (svgSlot) svgSlot.innerHTML = cb.renderSvg(next);
        const nameSlot = body.querySelector('#agy-builder-preview-name');
        if (nameSlot) nameSlot.textContent = next.name || '';
      }
    }

    body.querySelectorAll('.agy-preview-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        if (PREVIEW_STATES.includes(m)) {
          previewMode = m;
          render(false);
        }
      });
    });

    const enableBtn = body.querySelector('#agy-builder-enable-btn');
    if (enableBtn) {
      enableBtn.addEventListener('click', () => {
        const cur = getCurrentChar();
        AGY.applyTheme({ companionEnabled: true, companionPreset: 'builder', companionChar: cur });
        setStatus(t('status.builderEnabled'), false);
      });
    }

    const randBtn = body.querySelector('#agy-builder-randomize');
    if (randBtn && typeof cb.randomizeChar === 'function') {
      randBtn.addEventListener('click', () => {
        const cur = getCurrentChar();
        const rnd = cb.randomizeChar();
        commitChar({ ...rnd, name: cur.name || rnd.name, customQuips: cur.customQuips }, true);
      });
    }

    body.querySelectorAll('.agy-builder-tpl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tpl;
        const tpl = (cb.STARTER_TEMPLATES || []).find((item) => item.id === id);
        if (tpl && tpl.char) {
          commitChar({ ...tpl.char }, true);
        }
      });
    });

    body.querySelectorAll('.agy-builder-part-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const part = btn.dataset.part;
        const val = btn.dataset.val;
        if (part && val !== undefined) {
          commitChar({ [part]: val }, true);
        }
      });
    });

    body.querySelectorAll('.agy-builder-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.field;
        const color = btn.dataset.color ?? '';
        if (field) {
          commitChar({ [field]: color }, true);
        }
      });
    });

    const bodyColorInput = body.querySelector('#agy-builder-body-color');
    if (bodyColorInput) {
      bodyColorInput.addEventListener('input', (e) => {
        commitChar({ bodyColor: e.target.value }, false);
      });
    }

    const accentColorInput = body.querySelector('#agy-builder-accent-color');
    if (accentColorInput) {
      accentColorInput.addEventListener('input', (e) => {
        commitChar({ accentColor: e.target.value }, false);
      });
    }

    const nameInput = body.querySelector('#agy-builder-name');
    if (nameInput) {
      nameInput.addEventListener('input', (e) => {
        commitChar({ name: e.target.value }, false);
      });
    }

    const quipsInput = body.querySelector('#agy-builder-quips');
    if (quipsInput) {
      quipsInput.addEventListener('input', (e) => {
        commitChar({ customQuips: e.target.value }, false);
      });
    }
  }

  function bindCompanionEvents(body) {
    const compToggle = body.querySelector('#agy-comp-toggle');
    if (compToggle) {
      compToggle.addEventListener('change', (e) => {
        AGY.applyTheme({ companionEnabled: e.target.checked });
        render(false);
      });
    }

    body.querySelectorAll('.agy-comp-thumb-img').forEach((img) => {
      const showFallback = () => {
        img.style.display = 'none';
        const fb = img.parentElement && img.parentElement.querySelector('.agy-comp-thumb-fallback');
        if (fb) fb.style.display = 'flex';
      };
      img.addEventListener('error', showFallback);
      if (img.complete && img.naturalWidth === 0) showFallback();
    });

    body.querySelectorAll('.agy-comp-card').forEach((card) => {
      card.addEventListener('click', () => {
        const preset = card.dataset.preset || 'astro_cat';
        if (preset === 'builder') builderExpanded = true;
        AGY.applyTheme({ companionPreset: preset });
        render(false);
      });
    });

    bindCharBuilderEvents(body);

    body.querySelectorAll('.agy-dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dock = btn.dataset.dock === 'corner' ? 'corner' : 'composer';
        AGY.applyTheme({ companionDock: dock });
        render(false);
      });
    });

    const sizeSlider = body.querySelector('#agy-comp-size');
    const sizeVal = body.querySelector('#agy-comp-size-val');
    if (sizeSlider) {
      sizeSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (sizeVal) sizeVal.textContent = v + 'px';
        AGY.applyTheme({ companionSize: v }, { debouncePersist: true });
      });
    }

    const quipsToggle = body.querySelector('#agy-comp-quips');
    if (quipsToggle) {
      quipsToggle.addEventListener('change', (e) => {
        AGY.applyTheme({ companionQuips: e.target.checked });
      });
    }

    const testWorking = body.querySelector('#agy-comp-test-working');
    if (testWorking) {
      testWorking.addEventListener('click', () => {
        if (!AGY.getState().companionEnabled) {
          setStatus(t('status.compEnableFirst'), true);
          return;
        }
        if (AGY.mod.companion && typeof AGY.mod.companion.triggerPreview === 'function') {
          AGY.mod.companion.triggerPreview('working');
          setStatus(t('status.compPreviewWorking'), false);
        }
      });
    }

    const testDone = body.querySelector('#agy-comp-test-done');
    if (testDone) {
      testDone.addEventListener('click', () => {
        if (!AGY.getState().companionEnabled) {
          setStatus(t('status.compEnableFirst'), true);
          return;
        }
        if (AGY.mod.companion && typeof AGY.mod.companion.triggerPreview === 'function') {
          AGY.mod.companion.triggerPreview('done');
          setStatus(t('status.compPreviewDone'), false);
        }
      });
    }

    const isManagedMedia = (v) => Boolean(
      v && typeof v === 'string' && !v.startsWith('data:') && !v.startsWith('http://') && !v.startsWith('https://')
    );

    body.querySelectorAll('.agy-sprite-upload').forEach((input) => {
      input.addEventListener('change', async (e) => {
        const slot = input.dataset.slot;
        const file = e.target.files && e.target.files[0];
        if (!file || !slot) return;
        const slotLabel = t(`comp.slot.${slot}`);
        const curCustom = { ...(AGY.getState().companionCustom || { idle: '', working: '', done: '' }) };
        const prevSlot = curCustom[slot];
        const hasApi = Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.baseUrl);
        if (hasApi) {
          try {
            const res = await AGY.uploadMediaFile(file, 'pet_' + slot);
            if (isManagedMedia(prevSlot) && prevSlot !== res.filename) {
              AGY.deleteMediaFile(prevSlot).catch(() => {});
            }
            curCustom[slot] = res.filename;
            AGY.applyTheme({ companionCustom: curCustom, companionPreset: 'custom' });
            setStatus(t('status.spriteUploaded', { slot: slotLabel, name: res.filename }), false);
            return;
          } catch (err) {
            // Fall back to inline compressed data URL if media server rejects or fails
          }
        }
        const isAnimated = /\.(gif|webp)$/i.test(file.name) && file.size <= 450 * 1024;
        if (isAnimated) {
          const reader = new FileReader();
          reader.onload = () => {
            if (isManagedMedia(prevSlot)) {
              AGY.deleteMediaFile(prevSlot).catch(() => {});
            }
            curCustom[slot] = String(reader.result || '');
            AGY.applyTheme({ companionCustom: curCustom, companionPreset: 'custom' });
            setStatus(t('status.spriteAnimatedLoaded', { slot: slotLabel }), false);
          };
          reader.readAsDataURL(file);
        } else {
          AGY.compressAvatarFile(file, (dataUrl) => {
            if (isManagedMedia(prevSlot)) {
              AGY.deleteMediaFile(prevSlot).catch(() => {});
            }
            curCustom[slot] = dataUrl;
            AGY.applyTheme({ companionCustom: curCustom, companionPreset: 'custom' });
            setStatus(t('status.spriteLoaded', { slot: slotLabel }), false);
          });
        }
      });
    });

    body.querySelectorAll('.agy-sprite-clear').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.slot;
        if (!slot) return;
        const curCustom = { ...(AGY.getState().companionCustom || { idle: '', working: '', done: '' }) };
        const prev = curCustom[slot];
        if (prev && !prev.startsWith('data:')) {
          AGY.deleteMediaFile(prev).catch(() => {});
        }
        curCustom[slot] = '';
        AGY.applyTheme({ companionCustom: curCustom });
        render(false);
      });
    });

    const downloadBtn = body.querySelector('#agy-pack-download');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', () => {
        const pack = buildStudioExportPack();
        const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const slug = String(pack.name || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
        const filename = `${slug}.agytheme.json`;
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(t('status.packExported', { name: filename }), false);
      });
    }

    const exportBtn = body.querySelector('#agy-export-btn');
    const importToggle = body.querySelector('#agy-import-toggle');
    const importBox = body.querySelector('#agy-import-box');
    const importText = body.querySelector('#agy-import-text');
    const importApply = body.querySelector('#agy-import-apply');
    const importMsg = body.querySelector('#agy-import-msg');

    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const json = JSON.stringify(buildStudioExportPack(), null, 2);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(json).then(() => {
            exportBtn.textContent = t('pack.copied');
            setTimeout(() => { exportBtn.textContent = t('pack.copyJson'); }, 1500);
          }).catch(() => {
            if (importBox && importText) {
              importBox.style.display = 'flex';
              importText.value = json;
              importText.select();
            }
          });
        } else if (importBox && importText) {
          importBox.style.display = 'flex';
          importText.value = json;
          importText.select();
        }
      });
    }

    if (importToggle && importBox) {
      importToggle.addEventListener('click', () => {
        importBox.style.display = importBox.style.display === 'none' ? 'flex' : 'none';
        if (importMsg) importMsg.textContent = '';
      });
    }

    if (importApply && importText) {
      importApply.addEventListener('click', () => {
        try {
          applyImportedConfigText(importText.value);
          setStatus(t('status.packImported'), false);
        } catch (err) {
          if (importMsg) importMsg.textContent = t('status.invalidJson', { error: err.message });
        }
      });
    }

    const handlePackFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          applyImportedConfigText(String(reader.result || ''));
          setStatus(t('status.packImportedFile', { name: file.name }), false);
        } catch (err) {
          setStatus(t('status.packImportFailed', { error: err.message }), true);
        }
      };
      reader.readAsText(file);
    };

    const packFile = body.querySelector('#agy-pack-file');
    if (packFile) {
      packFile.addEventListener('change', (e) => {
        handlePackFile(e.target.files && e.target.files[0]);
      });
    }

    const dropzone = body.querySelector('#agy-pack-dropzone');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.style.opacity = '0.85';
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.style.opacity = '1';
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.style.opacity = '1';
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        handlePackFile(file);
      });
    }

    const resetBtn = body.querySelector('#agy-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (typeof window.confirm === 'function' && !window.confirm(t('pack.resetConfirm'))) {
          return;
        }
        AGY.resetConfig();
        setStatus(t('status.resetDone'), false);
      });
    }
  }

  function render(resetScroll) {
    const dialog = document.getElementById(DIALOG_ID);
    if (!dialog) return;
    const body = dialog.querySelector('#agy-theme-modal-body');
    if (!body) return;

    const prevScroll = resetScroll ? 0 : body.scrollTop;
    const st = AGY.getState();
    lastRenderedLang = st.language === 'vi' ? 'vi' : 'en';
    const theme = AGY.getEffectiveTheme ? AGY.getEffectiveTheme(st) : (hasOwn(AGY.THEMES, st.themeName) ? AGY.THEMES[st.themeName] : {});
    const isLight = Boolean(theme.isLight);
    const c = getPaletteColors(isLight, theme);

    renderHeader(dialog, st, theme, c);

    const bannerHtml = statusBanner ? `
      <div style="margin-bottom:14px;padding:8px 12px;border-radius:9px;font-size:12px;border:1px solid ${statusIsError ? c.dangerBorder : c.accentBorder};background:${statusIsError ? c.dangerBg : c.cardBg};color:${statusIsError ? c.dangerText : c.okText};display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <span>${AGY.escapeHtml(statusBanner)}</span>
        <button id="agy-status-close" type="button" style="background:transparent;border:none;color:inherit;cursor:pointer;font-size:13px;">✕</button>
      </div>
    ` : '';

    let tabHtml = '';
    if (activeTab === 'native') {
      tabHtml = (AGY.mod.nativeEditor && typeof AGY.mod.nativeEditor.render === 'function')
        ? AGY.mod.nativeEditor.render(st, theme, c)
        : '';
    } else if (activeTab === 'fx') tabHtml = renderFxTab(st, theme, c);
    else if (activeTab === 'companion') tabHtml = renderCompanionTab(st, theme, c);
    else tabHtml = renderAppearanceTab(st, theme, c);

    body.innerHTML = `
      <div id="agy-theme-scroll-container" style="padding:18px 24px 36px 24px;max-width:880px;margin:0 auto;color:${c.text};">
        ${bannerHtml}
        ${tabHtml}
      </div>
    `;

    const statusClose = body.querySelector('#agy-status-close');
    if (statusClose) {
      statusClose.addEventListener('click', () => {
        statusBanner = '';
        render(false);
      });
    }

    if (activeTab === 'native') {
      if (AGY.mod.nativeEditor && typeof AGY.mod.nativeEditor.bind === 'function') {
        AGY.mod.nativeEditor.bind(body, st, theme, c, { rerender: render, setStatus });
      }
    } else if (activeTab === 'fx') bindFxEvents(body);
    else if (activeTab === 'companion') bindCompanionEvents(body);
    else bindAppearanceEvents(body, st, theme, c);

    body.scrollTop = prevScroll;
  }

  const VALID_STUDIO_TABS = new Set(['native', 'appearance', 'fx', 'companion']);

  function open(tab) {
    if (typeof tab === 'string' && VALID_STUDIO_TABS.has(tab)) {
      activeTab = tab;
      hasOpenedOnce = true;
    } else if (!hasOpenedOnce) {
      const stInit = typeof AGY.getState === 'function' ? AGY.getState() : {};
      activeTab = stInit.colorMode === 'follow_host' ? 'native' : 'appearance';
      hasOpenedOnce = true;
    }
    const dialog = ensureDialog();
    render(false);
    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch (e) {
        dialog.setAttribute('open', '');
      }
    }
  }

  function close() {
    clearNativeLivePreview();
    const dialog = document.getElementById(DIALOG_ID);
    if (dialog && dialog.open) {
      try { dialog.close(); } catch (e) { dialog.removeAttribute('open'); }
    }
  }

  function toggle(tab) {
    const dialog = document.getElementById(DIALOG_ID);
    if (dialog && dialog.open) {
      if (typeof tab === 'string' && VALID_STUDIO_TABS.has(tab) && tab !== activeTab) {
        activeTab = tab;
        render(false);
        return;
      }
      close();
    } else {
      open(tab);
    }
  }

  function sync(st) {
    const dialog = document.getElementById(DIALOG_ID);
    if (!dialog || !dialog.open) return;
    const curLang = (st && st.language === 'vi') ? 'vi' : 'en';
    if (curLang !== lastRenderedLang) {
      render(false);
    }
  }

  function destroy() {
    clearNativeLivePreview();
    if (AGY.mod && AGY.mod.nativeEditor && typeof AGY.mod.nativeEditor.destroy === 'function') {
      try { AGY.mod.nativeEditor.destroy(); } catch (e) {}
    }
    close();
    hasOpenedOnce = false;
    const dialog = document.getElementById(DIALOG_ID);
    if (dialog) dialog.remove();
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }

  AGY.mod.studio = {
    VALID_STUDIO_TABS,
    getActiveTab: () => activeTab,
    getPaletteColors,
    buildStudioExportPack,
    open,
    close,
    toggle,
    sync,
    destroy,
    applyScenePreset,
    applyImportedConfigText
  };
})();
