(() => {
  if (typeof AGY !== 'object' || !AGY.mod) return;

  const STYLE_ID = 'agy-fx-style';
  const CANVAS_ID = 'agy-fx-canvas';
  const AURORA_ID = 'agy-fx-aurora';
  const VIDEO_ID = 'agy-bg-video';
  const PAUSE_BTN_ID = 'agy-fx-pause-btn';

  const CANVAS_MODES = new Set(['stardust', 'sakura', 'snow', 'cyber_rain']);
  const DENSITY_CAPS = { low: 24, medium: 45, high: 72 };
  const MAX_SPARKS = 24;
  const FRAME_MS = 33;

  let ac = null, ro = null, rafId = 0, lastTs = 0, activeShell = null;
  let activeMode = 'off', activeDensity = 'medium', activeVideoName = '', activeVideoUrl = '';
  let sparksEnabled = false, currentHoleClip = '', userPaused = false;
  let canvasW = 0, canvasH = 0, canvasDpr = 1, activeSparkCount = 0;
  let particles = [];
  let accentOverride = null;
  let themeColors = {
    primary: '#fbbf24', secondary: '#38bdf8', isLight: false,
    modalBg: 'rgba(10, 15, 26, 0.94)', borderColor: 'rgba(56, 189, 248, 0.34)', uiTextColor: '#f1f5f9'
  };

  // Pre-allocated spark ring pool avoids per-keystroke GC churn
  const sparkPool = Array.from({ length: MAX_SPARKS }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.45, size: 2, color: '#fbbf24'
  }));

  const isEffectivelyPaused = () => Boolean(userPaused || document.hidden);

  function tr(key, fallback) {
    if (typeof AGY.t === 'function') {
      const val = AGY.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }

  function hexToRgbCss(hex, fallback) {
    const m = String(hex || '').trim().match(/^#([0-9a-fA-F]{6})$/);
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }

  function ensureStyle() {
    const root = document.head || document.documentElement;
    if (!root) return;
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      root.appendChild(el);
    }
    const pRgb = hexToRgbCss(themeColors.primary, '251, 191, 36');
    const sRgb = hexToRgbCss(themeColors.secondary, '56, 189, 248');
    const op = themeColors.isLight ? '0.26' : '0.34';
    el.textContent = `
      #${VIDEO_ID} { position:absolute !important; inset:0 !important; width:100%; height:100%; object-fit:cover; z-index:0; pointer-events:none; background:transparent !important; clip-path:var(--agy-hole-clip, none); }
      #${AURORA_ID} { position:absolute !important; inset:0 !important; z-index:1; pointer-events:none; overflow:hidden; background:transparent !important; clip-path:var(--agy-hole-clip, none); }
      #${AURORA_ID} .agy-aurora-band { position:absolute; width:120%; height:68%; left:-10%; opacity:${op}; will-change:transform, opacity; }
      #${AURORA_ID} .agy-aurora-a { top:-18%; background:radial-gradient(ellipse 65% 55% at 32% 45%, rgba(${pRgb}, 0.52) 0%, rgba(${sRgb}, 0.18) 45%, transparent 74%); }
      #${AURORA_ID} .agy-aurora-b { bottom:-22%; background:radial-gradient(ellipse 68% 54% at 68% 55%, rgba(${sRgb}, 0.50) 0%, rgba(${pRgb}, 0.14) 48%, transparent 74%); }
      #${AURORA_ID}[data-agy-paused="1"] .agy-aurora-band { animation-play-state:paused !important; }
      @media (prefers-reduced-motion: no-preference) {
        #${AURORA_ID} .agy-aurora-a { animation:agyAuroraDriftA 22s ease-in-out infinite alternate; }
        #${AURORA_ID} .agy-aurora-b { animation:agyAuroraDriftB 28s ease-in-out infinite alternate; }
      }
      @keyframes agyAuroraDriftA { 0%{transform:translate3d(-4%,-2%,0) scale(1);opacity:${op};} 100%{transform:translate3d(5%,6%,0) scale(1.08);opacity:0.44;} }
      @keyframes agyAuroraDriftB { 0%{transform:translate3d(4%,2%,0) scale(1.04);opacity:0.24;} 100%{transform:translate3d(-6%,-5%,0) scale(0.96);opacity:0.42;} }
      #${CANVAS_ID} { position:absolute !important; inset:0 !important; width:100%; height:100%; z-index:15; pointer-events:none; background:transparent !important; clip-path:var(--agy-hole-clip, none); }
      #${PAUSE_BTN_ID} { position:fixed; right:14px; bottom:14px; z-index:42; display:inline-flex; align-items:center; gap:6px; height:28px; padding:0 10px; border-radius:999px; border:1px solid ${themeColors.borderColor}; background:${themeColors.modalBg}; color:${themeColors.uiTextColor}; font-size:11px; font-weight:500; line-height:1; cursor:pointer; opacity:0.76; transition:opacity 0.16s ease; }
      #${PAUSE_BTN_ID}:hover, #${PAUSE_BTN_ID}:focus-visible { opacity:1; outline:2px solid ${themeColors.primary}; outline-offset:2px; }
    `;
  }

  function applyHoleToElements() {
    const val = currentHoleClip || '';
    for (const id of [CANVAS_ID, AURORA_ID, VIDEO_ID]) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (val) el.style.clipPath = val;
      else el.style.removeProperty('clip-path');
    }
  }

  function resizeCanvas() {
    const canvas = document.getElementById(CANVAS_ID);
    if (!canvas || !activeShell) return;
    const rect = activeShell.getBoundingClientRect();
    canvasW = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    canvasH = Math.max(1, Math.round(rect.height || window.innerHeight || 800));
    canvasDpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvasW * canvasDpr);
    canvas.height = Math.round(canvasH * canvasDpr);
  }

  function seedParticle(p, mode, randomY) {
    const w = canvasW || 1280, h = canvasH || 800;
    p.x = Math.random() * w;
    p.y = randomY ? Math.random() * h : -12;
    p.phase = Math.random() * Math.PI * 2;
    p.tint = Math.random() < 0.55 ? 0 : 1;
    if (mode === 'stardust') {
      p.y = Math.random() * h; p.r = 1.1 + Math.random() * 2.1;
      p.vx = (Math.random() - 0.5) * 10; p.vy = -5 - Math.random() * 12; p.alpha = 0.25 + Math.random() * 0.5;
    } else if (mode === 'sakura') {
      p.r = 4 + Math.random() * 4.2; p.vx = 14 + Math.random() * 20; p.vy = 22 + Math.random() * 24;
      p.rot = Math.random() * Math.PI * 2; p.vrot = (Math.random() - 0.5) * 2.2; p.alpha = 0.42 + Math.random() * 0.36;
    } else if (mode === 'snow') {
      const d = 0.4 + Math.random() * 0.85;
      p.r = 1.4 + d * 2.6; p.vx = (Math.random() - 0.5) * 14; p.vy = 18 + d * 28; p.alpha = 0.30 + d * 0.42;
    } else {
      p.r = 14 + Math.random() * 22; p.vx = -22 - Math.random() * 18; p.vy = 320 + Math.random() * 220; p.alpha = 0.24 + Math.random() * 0.44;
    }
  }

  function rebuildParticles() {
    if (!CANVAS_MODES.has(activeMode)) { particles = []; return; }
    const target = DENSITY_CAPS[activeDensity] || DENSITY_CAPS.medium;
    particles = new Array(target);
    for (let i = 0; i < target; i++) {
      const p = {};
      seedParticle(p, activeMode, true);
      particles[i] = p;
    }
  }

  function spawnTypingSparks(ev) {
    if (!sparksEnabled || isEffectivelyPaused()) return;
    const t = ev.target;
    if (!t || !t.closest || !t.closest('.surface-composer')) return;
    if (ev.key && ev.key.length > 1 && ev.key !== 'Enter' && ev.key !== 'Backspace') return;
    const composer = t.closest('.surface-composer');
    if (!composer || !activeShell) return;
    const sRect = activeShell.getBoundingClientRect();
    const cRect = composer.getBoundingClientRect();
    let ox = cRect.left - sRect.left + 28 + Math.random() * Math.max(40, cRect.width - 56);
    let oy = cRect.top - sRect.top + 8;
    try {
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        if (r && (r.left > 0 || r.top > 0)) { ox = r.left - sRect.left; oy = r.top - sRect.top + 4; }
      }
    } catch (e) {}

    let spawned = 0;
    for (let i = 0; i < MAX_SPARKS && spawned < 3; i++) {
      const sp = sparkPool[i];
      if (sp.active) continue;
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 36 + Math.random() * 68;
      sp.active = true; sp.x = ox; sp.y = oy;
      sp.vx = Math.cos(angle) * speed; sp.vy = Math.sin(angle) * speed;
      sp.life = 0; sp.maxLife = 0.34 + Math.random() * 0.22; sp.size = 1.6 + Math.random() * 1.8;
      sp.color = Math.random() < 0.5 ? themeColors.primary : themeColors.secondary;
      activeSparkCount++; spawned++;
    }
    if (spawned > 0) ensureRafRunning();
  }

  function stepFrame(ts) {
    rafId = 0;
    const canvas = document.getElementById(CANVAS_ID);
    const hasParticles = CANVAS_MODES.has(activeMode) && particles.length > 0;
    if (!canvas || isEffectivelyPaused() || (!hasParticles && activeSparkCount <= 0)) return;
    if (lastTs && ts - lastTs < FRAME_MS) {
      rafId = requestAnimationFrame(stepFrame);
      return;
    }
    const dt = lastTs ? Math.min(0.08, (ts - lastTs) / 1000) : 0.033;
    lastTs = ts;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
    ctx.clearRect(0, 0, canvasW, canvasH);

    if (hasParticles) {
      const c1 = themeColors.primary, c2 = themeColors.secondary;
      const snowColor = themeColors.isLight ? '#94a3b8' : '#e2e8f0';
      const sakuraA = themeColors.isLight ? '#f472b6' : '#fbcfe8';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += dt * 1.6;
        if (activeMode === 'stardust') {
          p.x += (p.vx + Math.sin(p.phase) * 6) * dt; p.y += p.vy * dt;
          if (p.y < -8) p.y = canvasH + 8;
          if (p.x < -8) p.x = canvasW + 8; else if (p.x > canvasW + 8) p.x = -8;
          ctx.globalAlpha = p.alpha * (0.55 + 0.45 * Math.sin(p.phase * 1.4));
          ctx.fillStyle = p.tint ? c2 : c1;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        } else if (activeMode === 'sakura') {
          p.x += (p.vx + Math.sin(p.phase) * 16) * dt; p.y += p.vy * dt; p.rot += p.vrot * dt;
          if (p.y > canvasH + 14 || p.x > canvasW + 18) { seedParticle(p, 'sakura', false); p.x = Math.random() * canvasW - 40; }
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.phase)));
          ctx.globalAlpha = p.alpha; ctx.fillStyle = p.tint ? '#f9a8d4' : sakuraA;
          ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (activeMode === 'snow') {
          p.x += (p.vx + Math.sin(p.phase) * 18) * dt; p.y += p.vy * dt;
          if (p.y > canvasH + 10) seedParticle(p, 'snow', false);
          if (p.x < -10) p.x = canvasW + 10; else if (p.x > canvasW + 10) p.x = -10;
          ctx.globalAlpha = p.alpha; ctx.fillStyle = snowColor;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        } else if (activeMode === 'cyber_rain') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y > canvasH + 24 || p.x < -20) { seedParticle(p, 'cyber_rain', false); p.x = Math.random() * (canvasW + 80); }
          ctx.globalAlpha = p.alpha; ctx.strokeStyle = p.tint ? c1 : c2; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 0.04, p.y + p.r); ctx.stroke();
        }
      }
    }

    if (activeSparkCount > 0) {
      let alive = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const sp = sparkPool[i];
        if (!sp.active) continue;
        sp.life += dt;
        if (sp.life >= sp.maxLife) { sp.active = false; continue; }
        alive++;
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 120 * dt;
        const frac = 1 - sp.life / sp.maxLife;
        ctx.globalAlpha = frac * 0.9; ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.size * (0.4 + 0.6 * frac), 0, Math.PI * 2); ctx.fill();
      }
      activeSparkCount = alive;
    }

    ctx.globalAlpha = 1;
    if (hasParticles || activeSparkCount > 0) rafId = requestAnimationFrame(stepFrame);
  }

  function ensureRafRunning() {
    if (rafId || isEffectivelyPaused()) return;
    const needsLoop = (CANVAS_MODES.has(activeMode) && particles.length > 0) || activeSparkCount > 0;
    if (!needsLoop || !document.getElementById(CANVAS_ID)) return;
    lastTs = 0;
    rafId = requestAnimationFrame(stepFrame);
  }

  function stopRaf() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastTs = 0;
  }

  function updatePauseButton() {
    const needsCtrl = activeMode !== 'off' || Boolean(activeVideoName);
    let btn = document.getElementById(PAUSE_BTN_ID);
    if (!needsCtrl) { if (btn) btn.remove(); return; }
    if (!btn && document.body) {
      btn = document.createElement('button');
      btn.id = PAUSE_BTN_ID;
      btn.type = 'button';
      btn.addEventListener('click', () => setPaused(!userPaused), ac ? { signal: ac.signal } : undefined);
      document.body.appendChild(btn);
    }
    if (!btn) return;
    const label = userPaused
      ? tr('fx.resumeMotion', 'Resume motion')
      : tr('fx.pauseMotion', 'Pause motion');
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.removeAttribute('aria-pressed');
    btn.textContent = userPaused ? `▶ ${label}` : `❚❚ ${label}`;
  }

  function syncPlaybackState() {
    const paused = isEffectivelyPaused();
    if (paused) stopRaf(); else ensureRafRunning();
    const aurora = document.getElementById(AURORA_ID);
    if (aurora) {
      if (paused) aurora.dataset.agyPaused = '1'; else delete aurora.dataset.agyPaused;
    }
    const video = document.getElementById(VIDEO_ID);
    if (video) {
      try { if (paused) video.pause(); else video.play().catch(() => {}); } catch (e) {}
    }
    updatePauseButton();
  }

  function ensureListeners() {
    if (ac) return;
    ac = new AbortController();
    const sig = ac.signal;
    document.addEventListener('visibilitychange', syncPlaybackState, { signal: sig });
    document.addEventListener('keydown', spawnTypingSparks, { passive: true, signal: sig });
    try {
      const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq) {
        if (mq.matches) userPaused = true;
        if (mq.addEventListener) {
          mq.addEventListener('change', (e) => { userPaused = Boolean(e.matches); syncPlaybackState(); }, { signal: sig });
        }
      }
    } catch (e) {}
  }

  function mountVideo(st, shell) {
    const api = window.__AGY_MEDIA_API__;
    const wantVideo = Boolean(st.wpEnabled && st.customVideo && api && api.baseUrl && api.token);
    let video = document.getElementById(VIDEO_ID);
    if (!wantVideo) {
      if (video) video.remove();
      activeVideoName = ''; activeVideoUrl = '';
      return;
    }
    const url = `${api.baseUrl}/media/${encodeURIComponent(st.customVideo)}?t=${encodeURIComponent(api.token)}`;
    if (!video) {
      video = document.createElement('video');
      video.id = VIDEO_ID; video.className = 'absolute'; video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
      video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
      video.addEventListener('error', () => {
        activeVideoName = ''; activeVideoUrl = '';
        if (video && video.parentNode) video.remove();
        updatePauseButton();
      }, ac ? { signal: ac.signal } : undefined);
    }
    if (video.parentNode !== shell) shell.insertBefore(video, shell.firstChild);
    const dim = Number.isFinite(Number(st.dimming)) ? Number(st.dimming) : 65;
    video.style.filter = `brightness(${Math.max(0.24, Math.min(1, 1 - dim / 120)).toFixed(2)})`;
    if (activeVideoUrl !== url) { activeVideoUrl = url; video.src = url; video.load(); }
    activeVideoName = st.customVideo;
  }

  function sync(st, theme, shell) {
    const s = st || {};
    const mode = typeof s.ambientFx === 'string' && (CANVAS_MODES.has(s.ambientFx) || s.ambientFx === 'aurora') ? s.ambientFx : 'off';
    const wantVideo = Boolean(s.wpEnabled && s.customVideo);
    const wantSparks = Boolean(s.typingSparks);
    if (mode === 'off' && !wantVideo && !wantSparks) { destroy(); return; }

    const host = shell || document.querySelector('.agy-shell');
    if (!host) return;
    if (activeShell && activeShell !== host && ro) {
      try { ro.disconnect(); } catch (e) {}
      ro = null;
    }
    activeShell = host;

    if (s.accentMode !== 'follow_model') {
      accentOverride = null;
    }
    const t = theme || {};
    const useOverride = s.accentMode === 'follow_model' && accentOverride;
    themeColors = {
      primary: (useOverride && accentOverride.primary) || t.primary || '#fbbf24',
      secondary: (useOverride && accentOverride.secondary) || t.secondary || '#38bdf8',
      isLight: Boolean(t.isLight),
      modalBg: t.modalBg || 'rgba(10, 15, 26, 0.94)', borderColor: t.borderColor || 'rgba(56, 189, 248, 0.34)',
      uiTextColor: t.uiTextColor || t.textColor || '#f1f5f9'
    };

    ensureListeners();
    ensureStyle();

    const density = DENSITY_CAPS[s.ambientDensity] ? s.ambientDensity : 'medium';
    const modeChanged = mode !== activeMode || density !== activeDensity;
    activeMode = mode; activeDensity = density; sparksEnabled = wantSparks;

    mountVideo(s, host);

    let aurora = document.getElementById(AURORA_ID);
    if (mode === 'aurora') {
      if (!aurora) {
        aurora = document.createElement('div');
        aurora.id = AURORA_ID; aurora.className = 'absolute'; aurora.setAttribute('aria-hidden', 'true');
        const bA = document.createElement('span'); bA.className = 'agy-aurora-band agy-aurora-a';
        const bB = document.createElement('span'); bB.className = 'agy-aurora-band agy-aurora-b';
        aurora.appendChild(bA); aurora.appendChild(bB);
      } else if (aurora.className !== 'absolute') {
        aurora.className = 'absolute';
      }
      if (aurora.parentNode !== host) host.appendChild(aurora);
    } else if (aurora) { aurora.remove(); }

    const needCanvas = CANVAS_MODES.has(mode) || wantSparks;
    let canvas = document.getElementById(CANVAS_ID);
    if (needCanvas) {
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = CANVAS_ID; canvas.className = 'absolute'; canvas.setAttribute('aria-hidden', 'true');
      } else if (canvas.className !== 'absolute') {
        canvas.className = 'absolute';
      }
      if (canvas.parentNode !== host) host.appendChild(canvas);
      if (!ro && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resizeCanvas); ro.observe(host); }
      resizeCanvas();
      if (modeChanged || (CANVAS_MODES.has(mode) && particles.length === 0)) rebuildParticles();
    } else {
      stopRaf(); particles = [];
      if (canvas) canvas.remove();
      if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
    }

    applyHoleToElements();
    syncPlaybackState();
  }

  function syncHole(clipPathValue) {
    currentHoleClip = clipPathValue ? String(clipPathValue) : '';
    applyHoleToElements();
  }

  function setPaused(paused) {
    userPaused = Boolean(paused);
    syncPlaybackState();
  }

  function setAccent(accent) {
    if (!accent || typeof accent !== 'object') {
      accentOverride = null;
      return;
    }
    if (!accent.primary && !accent.secondary) return;
    accentOverride = {
      primary: accent.primary || (accentOverride && accentOverride.primary) || '',
      secondary: accent.secondary || (accentOverride && accentOverride.secondary) || ''
    };
    if (accentOverride.primary) themeColors.primary = accentOverride.primary;
    if (accentOverride.secondary) themeColors.secondary = accentOverride.secondary;
    if (document.getElementById(STYLE_ID)) {
      ensureStyle();
    }
  }

  function getStatus() {
    return {
      ambientFx: activeMode,
      paused: isEffectivelyPaused(),
      hasCanvas: Boolean(document.getElementById(CANVAS_ID)),
      hasAurora: Boolean(document.getElementById(AURORA_ID)),
      hasVideo: Boolean(document.getElementById(VIDEO_ID))
    };
  }

  function destroy() {
    stopRaf();
    if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
    if (ac) { try { ac.abort(); } catch (e) {} ac = null; }
    particles = []; activeSparkCount = 0;
    for (let i = 0; i < MAX_SPARKS; i++) sparkPool[i].active = false;
    activeMode = 'off'; activeVideoName = ''; activeVideoUrl = ''; sparksEnabled = false; activeShell = null; accentOverride = null;
    for (const id of [CANVAS_ID, AURORA_ID, VIDEO_ID, PAUSE_BTN_ID, STYLE_ID]) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
  }

  AGY.mod.fx = { sync, syncHole, setPaused, setAccent, getStatus, destroy };
})();
