#!/usr/bin/env node
'use strict';

/**
 * Non-destructive live CDP verifier for Antigravity Custom Theme v3.0.
 * Inspects injected DOM layers, Zero-Live-Blur compliance, composer pill contrast,
 * split-browser hole cutout state, resilient sidebar trigger, lazy Studio dialog readiness,
 * Loopback Media & Native /theme Plugin API injection, and Ambient FX / Companion telemetry.
 */

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { filterCandidateTargets, WORKBENCH_VERIFY_EXPR } = require('./cdp_targets');

if (typeof globalThis.WebSocket !== 'function') {
    console.error('[verify-cdp] Node.js >= 22 is required.');
    process.exit(1);
}

function resolvePortFile() {
    if (process.env.AGY_PORT_FILE) return process.env.AGY_PORT_FILE;
    const home = os.homedir();
    let candidates;
    if (process.platform === 'win32') {
        const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
        candidates = [
            path.join(appData, 'antigravity', 'DevToolsActivePort'),
            path.join(appData, 'Antigravity', 'DevToolsActivePort'),
        ];
    } else if (process.platform === 'darwin') {
        const appSupport = path.join(home, 'Library', 'Application Support');
        candidates = [
            path.join(appSupport, 'antigravity', 'DevToolsActivePort'),
            path.join(appSupport, 'Antigravity', 'DevToolsActivePort'),
        ];
    } else {
        const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
        candidates = [
            path.join(xdg, 'antigravity', 'DevToolsActivePort'),
            path.join(xdg, 'Antigravity', 'DevToolsActivePort'),
        ];
    }
    return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        const req = http.get(url, { timeout: 2500 }, (res) => {
            let body = '';
            res.on('data', (c) => {
                body += c;
            });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (err) {
                    reject(err);
                }
            });
        });
        req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
        req.on('error', reject);
    });
}

function evaluatePage(wsUrl, expression) {
    return new Promise((resolve, reject) => {
        const ws = new globalThis.WebSocket(wsUrl);
        const timer = setTimeout(() => {
            try {
                ws.close();
            } catch (_) {}
            reject(new Error('CDP evaluation timeout'));
        }, 4000);

        ws.addEventListener('open', () => {
            ws.send(
                JSON.stringify({
                    id: 1,
                    method: 'Runtime.evaluate',
                    params: { expression, returnByValue: true, awaitPromise: true },
                })
            );
        });
        ws.addEventListener('message', (event) => {
            try {
                const msg = JSON.parse(String(event.data));
                if (msg.id === 1) {
                    clearTimeout(timer);
                    ws.close();
                    if (msg.error) reject(new Error(msg.error.message));
                    else if (msg.result && msg.result.exceptionDetails) {
                        reject(new Error(msg.result.exceptionDetails.text || 'Runtime exception'));
                    } else {
                        resolve(msg.result && msg.result.result ? msg.result.result.value : null);
                    }
                }
            } catch (_) {}
        });
        ws.addEventListener('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
    });
}

const INSPECT_EXPR = `(() => {
    const styleEl = document.getElementById('antigravity-custom-theme-active');
    const shellEl = document.querySelector('.agy-shell');
    const projPill = document.querySelector('[data-testid="project-selector-trigger"]');
    const envPill = document.querySelector('[aria-label="Select Environment"]');
    const footerBtn = document.querySelector('.surface-composer .agy-composer-footer :is(button, [role="button"]):not([data-testid="input-send-button"]):not([data-testid="input-cancel-button"]):not([data-testid="voice-start-button"]):not([data-testid="voice-live-pill"] *)');
    const voiceBtn = document.querySelector('.surface-composer .agy-composer-footer [data-testid="voice-start-button"]');
    const styleTagBytes = styleEl ? new TextEncoder().encode(styleEl.textContent || '').length : 0;
    const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto, [data-main-content-body], [data-side-panel-body]'));
    const liveBlurScrollers = scrollers.filter((el) => /blur\\(/i.test(getComputedStyle(el).backdropFilter || ''));
    const shellBackdrop = shellEl ? (getComputedStyle(shellEl).backdropFilter || 'none') : 'none';
    const hasLiveBlurRule = /blur\\(/i.test(shellBackdrop) || liveBlurScrollers.length > 0;
    const glassLayerEl = document.getElementById('agy-glass-layer');
    const holeLayerEl = document.getElementById('agy-hole-layer');
    const prebakedGlassPresent = Boolean(
        (glassLayerEl && glassLayerEl.style.display !== 'none' && /url\\(/i.test(glassLayerEl.style.backgroundImage || '')) ||
        (shellEl && shellEl.style.getPropertyValue('--agy-l-glass-bg'))
    );
    const shellLegacyVarsPresent = shellEl ? [
        '--agy-sidebar-w', '--agy-hdr-h', '--agy-side-l', '--agy-side-t',
        '--agy-side-r', '--agy-side-b', '--agy-hole-clip', '--agy-l-glass-bg',
    ].some((p) => Boolean(shellEl.style.getPropertyValue(p))) : false;
    const fxCanvas = document.getElementById('agy-fx-canvas');
    const fxAurora = document.getElementById('agy-fx-aurora');
    const compRoot = document.getElementById('agy-companion-root');
    const initCfg = window.__AGY_INITIAL_CONFIG__ || {};
    const ambientFxMode =
        (fxCanvas && (fxCanvas.dataset.agyFxMode || fxCanvas.dataset.mode)) ||
        (fxAurora ? 'aurora' : null) ||
        localStorage.getItem('agy_ambient_fx_v4') ||
        localStorage.getItem('agy_ambient_fx_v3') ||
        localStorage.getItem('agy_ambientFx_v3') ||
        initCfg.ambientFx ||
        'off';
    const companionEnabled = Boolean(
        compRoot ||
        localStorage.getItem('agy_companion_enabled_v4') === 'true' ||
        localStorage.getItem('agy_companion_enabled_v3') === 'true' ||
        localStorage.getItem('agy_companionEnabled_v3') === 'true'
    );
    const companionState = compRoot
        ? (compRoot.dataset.agyState || compRoot.dataset.state || compRoot.dataset.mode || 'idle')
        : (companionEnabled ? 'idle' : 'off');
    const state = typeof window.__ANTIGRAVITY_GET_THEME_STATE__ === 'function'
        ? (() => { try { return window.__ANTIGRAVITY_GET_THEME_STATE__(); } catch (_) { return null; } })()
        : null;
    const language = (state && state.language) || localStorage.getItem('agy_language_v4') || initCfg.language || 'en';
    const companionPreset = (state && state.companionPreset) || localStorage.getItem('agy_companion_preset_v4') || initCfg.companionPreset || 'astro_cat';
    const colorMode = (state && state.colorMode) || localStorage.getItem('agy_color_mode_v5') || initCfg.colorMode || 'preset';
    const accentMode = (state && state.accentMode) || localStorage.getItem('agy_accent_mode_v5') || initCfg.accentMode || 'theme';
    const horizonGlow = typeof (state && state.horizonGlow) === 'boolean'
        ? state.horizonGlow
        : (localStorage.getItem('agy_horizon_glow_v5') === 'true' || Boolean(initCfg.horizonGlow));
    const modelBtn = document.querySelector('button[data-testid="model-selector-trigger"]');
    const detectedModel = modelBtn
        ? ((modelBtn.getAttribute('data-model-label') || modelBtn.getAttribute('aria-label') || modelBtn.textContent || '').trim() || null)
        : null;
    const accentVarsPresent = Boolean(document.getElementById('agy-accent-vars'));
    const charBuilderReady = Boolean(
        (state && state.companionChar && typeof state.companionChar === 'object') ||
        document.getElementById('agy-custom-theme-modal-dialog') ||
        typeof window.__ANTIGRAVITY_GET_THEME_STATE__ === 'function'
    );
    const studioLoaded = Boolean(
        window.__AGY_STUDIO_LOADED__ ||
        (window.__AGY_RUNTIME__ && window.__AGY_RUNTIME__.mod && window.__AGY_RUNTIME__.mod.studio)
    );
    const studioLazySplit = typeof window.agyLoadStudio === 'function';
    const nativePluginApiReady = Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.nativePluginApi === true);
    const studioDialogReady = typeof window.__ANTIGRAVITY_OPEN_THEME_MODAL__ === 'function' && (
        studioLoaded || studioLazySplit || !window.__AGY_RUNTIME__
    );
    return {
        url: location.href,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        themeActive: Boolean(styleEl),
        activeTheme: localStorage.getItem('agy_theme_v3') || null,
        shellFound: Boolean(shellEl),
        shellBgImagePresent: shellEl ? getComputedStyle(shellEl).backgroundImage !== 'none' : false,
        prebakedGlassPresent,
        glassLayerPresent: Boolean(glassLayerEl),
        holeLayerPresent: Boolean(holeLayerEl),
        shellLegacyVarsPresent,
        hasBrowserHole: document.body.dataset.hasBrowserHole || null,
        shellHoleActive: shellEl ? shellEl.getAttribute('data-agy-hole-active') : null,
        projectPillBg: projPill ? getComputedStyle(projPill).backgroundColor : null,
        envPillBg: envPill ? getComputedStyle(envPill).backgroundColor : null,
        composerFooterBtnColor: footerBtn ? getComputedStyle(footerBtn).color : null,
        voiceBtnBg: voiceBtn ? getComputedStyle(voiceBtn).backgroundColor : null,
        styleTagBytes,
        scrollerCount: scrollers.length,
        liveBlurScrollerCount: liveBlurScrollers.length,
        hasLiveBlurRule,
        zeroLiveBlur: !hasLiveBlurRule,
        settingsAnchorPresent: Boolean(document.querySelector('[data-testid="settings-button"]')),
        settingsTriggerPresent: Boolean(document.getElementById('agy-custom-theme-sidebar-btn')),
        composerPresent: Boolean(document.querySelector('.surface-composer')),
        studioDialogReady,
        studioLoaded,
        studioLazySplit,
        mediaApiReady: Boolean(window.__AGY_MEDIA_API__ && window.__AGY_MEDIA_API__.baseUrl),
        nativePluginApiReady,
        ambientFxMode,
        companionEnabled,
        companionState,
        language,
        companionPreset,
        charBuilderReady,
        colorMode,
        accentMode,
        horizonGlow,
        detectedModel,
        accentVarsPresent,
    };
})()`;

async function main() {
    const portFile = resolvePortFile();
    if (!fs.existsSync(portFile)) {
        console.error(`[verify-cdp] DevToolsActivePort not found at: ${portFile}`);
        process.exit(1);
    }

    const port = parseInt(fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0], 10);
    const targets = await fetchJson(`http://127.0.0.1:${port}/json`);
    const pages = filterCandidateTargets(targets);

    if (pages.length === 0) {
        console.error(`[verify-cdp] No Antigravity CDP page targets found on port ${port}.`);
        process.exit(1);
    }

    const results = [];
    for (const page of pages) {
        try {
            const check = await evaluatePage(page.webSocketDebuggerUrl, WORKBENCH_VERIFY_EXPR);
            if (!check || !check.ok) continue;
            const report = await evaluatePage(page.webSocketDebuggerUrl, INSPECT_EXPR);
            results.push({ id: page.id, title: page.title, ...report });
        } catch (_) {}
    }

    if (results.length === 0) {
        console.error(`[verify-cdp] No verified Antigravity workbench targets found on port ${port}.`);
        process.exit(1);
    }

    console.log(JSON.stringify(results, null, 2));

    const themedPages = results.filter((r) => r.themeActive);
    if (themedPages.length === 0) {
        console.error('[verify-cdp] FAIL: #antigravity-custom-theme-active not active on any page.');
        process.exit(1);
    }
    if (themedPages.some((r) => r.hasLiveBlurRule)) {
        console.error('[verify-cdp] FAIL: Detected backdrop-filter blur rule in injected style.');
        process.exit(1);
    }
    const missingTrigger = themedPages.filter((r) => r.settingsAnchorPresent && !r.settingsTriggerPresent);
    if (missingTrigger.length > 0) {
        console.error('[verify-cdp] FAIL: Sidebar [data-testid="settings-button"] rendered, but #agy-custom-theme-sidebar-btn is missing.');
        process.exit(1);
    }
    console.log(`[verify-cdp] PASS: ${themedPages.length}/${results.length} page(s) themed with zero live blur.`);
}

main().catch((err) => {
    console.error(`[verify-cdp] Error: ${err.message}`);
    process.exit(1);
});
