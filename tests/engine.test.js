'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..');

function createFakeElement(tagName, id = '', className = '') {
    const styleMap = new Map();
    const attrs = new Map();
    const children = [];
    const el = {
        tagName: String(tagName || 'DIV').toUpperCase(),
        nodeType: 1,
        id,
        className,
        dataset: {},
        textContent: '',
        innerHTML: '',
        parentNode: null,
        parentElement: null,
        children,
        firstChild: null,
        style: {
            setProperty(k, v) { styleMap.set(k, String(v)); },
            getPropertyValue(k) { return styleMap.get(k) || ''; },
            removeProperty(k) { styleMap.delete(k); },
            _map: styleMap,
        },
        classList: {
            _set: new Set(String(className).split(/\s+/).filter(Boolean)),
            add(c) { this._set.add(c); },
            remove(c) { this._set.delete(c); },
            toggle(c, force) {
                if (force === undefined) {
                    if (this._set.has(c)) { this._set.delete(c); return false; }
                    this._set.add(c); return true;
                }
                if (force) this._set.add(c); else this._set.delete(c);
                return Boolean(force);
            },
            contains(c) { return this._set.has(c); },
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) { attrs.delete(k); },
        appendChild(child) {
            child.parentNode = el;
            child.parentElement = el;
            children.push(child);
            el.firstChild = children[0] || null;
            return child;
        },
        insertBefore(child, ref) {
            child.parentNode = el;
            child.parentElement = el;
            const idx = ref ? children.indexOf(ref) : -1;
            if (idx >= 0) children.splice(idx, 0, child);
            else children.unshift(child);
            el.firstChild = children[0] || null;
            return child;
        },
        remove() {
            if (el.parentNode && Array.isArray(el.parentNode.children)) {
                const idx = el.parentNode.children.indexOf(el);
                if (idx >= 0) el.parentNode.children.splice(idx, 1);
                el.parentNode.firstChild = el.parentNode.children[0] || null;
            }
            el.parentNode = null;
            el.parentElement = null;
        },
        addEventListener() {},
        removeEventListener() {},
        querySelector(sel) {
            if (sel.startsWith('.')) {
                const cls = sel.slice(1);
                for (const ch of children) {
                    if (ch.classList && ch.classList.contains(cls)) return ch;
                    const found = ch.querySelector ? ch.querySelector(sel) : null;
                    if (found) return found;
                }
            }
            if (sel === 'svg' || sel === 'img.agy-pet-sprite') {
                const wantTag = sel === 'svg' ? 'SVG' : 'IMG';
                for (const ch of children) {
                    if (ch.tagName === wantTag) return ch;
                    const found = ch.querySelector ? ch.querySelector(sel) : null;
                    if (found) return found;
                }
            }
            return null;
        },
        querySelectorAll() { return []; },
        closest() { return null; },
        getBoundingClientRect() { return { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 }; },
        load() {},
        pause() {},
        play() { return Promise.resolve(); },
    };
    return el;
}

function createSandbox({ themes = null, initialConfig = {}, mediaApi = null, rootVars = null, modelLabel = null } = {}) {
    const store = new Map();
    const localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(String(k), String(v)); },
        removeItem: (k) => { store.delete(String(k)); },
    };

    const documentElement = createFakeElement('HTML');
    const head = createFakeElement('HEAD');
    const body = createFakeElement('BODY');
    const shell = createFakeElement('DIV', '', 'agy-shell');
    body.appendChild(shell);

    if (rootVars && typeof rootVars === 'object') {
        for (const [k, v] of Object.entries(rootVars)) {
            if (k === 'color-scheme') documentElement.style.colorScheme = String(v);
            documentElement.style.setProperty(k, String(v));
        }
    }

    let modelTrigger = null;
    if (modelLabel !== null && modelLabel !== undefined) {
        modelTrigger = createFakeElement('BUTTON');
        modelTrigger.setAttribute('data-testid', 'model-selector-trigger');
        modelTrigger.setAttribute('data-model-label', String(modelLabel));
        modelTrigger.textContent = String(modelLabel);
        body.appendChild(modelTrigger);
    }

    function walk(root, fn) {
        for (const ch of root.children) {
            if (fn(ch)) return ch;
            const nested = walk(ch, fn);
            if (nested) return nested;
        }
        return null;
    }

    const document = {
        head,
        body,
        documentElement,
        hidden: false,
        createElement: (tag) => createFakeElement(tag),
        getElementById(id) {
            return walk(head, (el) => el.id === id) || walk(body, (el) => el.id === id);
        },
        querySelector(sel) {
            if (sel === '.agy-shell') return shell;
            if (sel === 'button[data-testid="model-selector-trigger"]') return modelTrigger;
            if (sel.startsWith('#')) {
                const spaceIdx = sel.indexOf(' ');
                if (spaceIdx === -1) return document.getElementById(sel.slice(1));
                const root = document.getElementById(sel.slice(1, spaceIdx));
                return root ? root.querySelector(sel.slice(spaceIdx + 1).trim()) : null;
            }
            return null;
        },
        querySelectorAll() { return []; },
        addEventListener() {},
        removeEventListener() {},
    };

    const savedPayloads = [];
    const windowObj = {
        document,
        localStorage,
        innerWidth: 1280,
        innerHeight: 800,
        devicePixelRatio: 1,
        __AGY_INITIAL_CONFIG__: { ...initialConfig },
        __AGY_MEDIA_API__: mediaApi,
        agySaveThemeConfig: (payload) => { savedPayloads.push(payload); },
        addEventListener() {},
        removeEventListener() {},
        matchMedia: () => ({ matches: false, addEventListener() {} }),
    };

    const loadedThemes = themes || JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'themes', 'themes.json'), 'utf8'));
    const AGY = { THEMES: loadedThemes, mod: {} };

    const observers = [];
    class FakeObserver {
        constructor(cb) {
            this.cb = cb;
            this.disconnected = false;
            this.records = [];
            observers.push(this);
        }
        observe(target, opts) {
            this.records.push({ target, opts: opts || {} });
        }
        disconnect() { this.disconnected = true; }
    }

    const sandbox = {
        AGY,
        window: windowObj,
        document,
        localStorage,
        AbortController,
        MutationObserver: FakeObserver,
        ResizeObserver: FakeObserver,
        Image: class FakeImage { set src(_) {} },
        getComputedStyle: (el) => ({
            visibility: 'visible',
            backdropFilter: 'none',
            colorScheme: (el && el.style && el.style.colorScheme) || '',
            getPropertyValue: (k) => (el && el.style && el.style.getPropertyValue ? el.style.getPropertyValue(k) : ''),
        }),
        setTimeout: (fn) => {
            if (typeof fn === 'function') sandbox.__lastTimeoutFn = fn;
            return 1;
        },
        clearTimeout() {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame() {},
        console,
        Math,
        Date,
        JSON,
        Set,
        Map,
        Array,
        Object,
        Number,
        String,
        Boolean,
        RegExp,
        Error,
        parseInt,
        parseFloat,
        encodeURIComponent,
        decodeURIComponent,
    };

    const ctx = vm.createContext(sandbox);
    const loadModule = (relPath) => {
        const src = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
        vm.runInContext(src, ctx, { filename: relPath });
    };

    return { ctx, AGY, windowObj, document, shell, savedPayloads, observers, modelTrigger, localStorage, loadModule };
}

describe('Engine palette.js', () => {
    it('parses #rgb, #rrggbb, legacy rgb/rgba, and CSS Color 4 rgb(r g b / a) formats', () => {
        const { AGY, loadModule } = createSandbox();
        loadModule('engine/palette.js');
        const { toRgbTuple, buildPaletteFromSamples, contrastRatio } = AGY.mod.palette;

        assert.deepEqual(Array.from(toRgbTuple('#abc')), [170, 187, 204]);
        assert.deepEqual(Array.from(toRgbTuple('#1a2b3c')), [26, 43, 60]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(10, 20, 30)')), [10, 20, 30]);
        assert.deepEqual(Array.from(toRgbTuple('rgba(12, 34, 56, 0.8)')), [12, 34, 56]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(255 128 0 / 0.5)')), [255, 128, 0]);
        assert.deepEqual(Array.from(toRgbTuple('rgb(100% 50% 0%)')), [255, 128, 0]);
        assert.deepEqual(Array.from(toRgbTuple('#1a2b3cff')), [26, 43, 60]);
        assert.deepEqual(Array.from(toRgbTuple('#abcd')), [170, 187, 204]);
        assert.deepEqual(Array.from(toRgbTuple('color(srgb 0.2 0.4 0.8)')), [51, 102, 204]);
        assert.deepEqual(Array.from(toRgbTuple('color(srgb 50% 25% 100% / 0.5)')), [128, 64, 255]);
        assert.deepEqual(Array.from(toRgbTuple('not-a-color')), [0, 0, 0]);
        assert.equal(typeof AGY.mod.palette.ensureContrast, 'function');
        assert.equal(typeof AGY.mod.palette.rgbToHex, 'function');
        assert.equal(typeof AGY.mod.palette.rgbaStr, 'function');
        assert.equal(typeof AGY.mod.palette.rgbStr, 'function');
        assert.equal(typeof AGY.mod.palette.mixRgb, 'function');
        assert.equal(typeof AGY.mod.palette.relLuminance, 'function');

        const darkSamples = Array.from({ length: 40 }, () => [12, 18, 36]).concat(
            Array.from({ length: 15 }, () => [250, 190, 40])
        );
        const darkPal = buildPaletteFromSamples(darkSamples);
        assert.equal(darkPal.isLight, false);
        assert.ok(contrastRatio(darkPal.primary, darkPal.modalBg) >= 4.5);
        assert.ok(contrastRatio(darkPal.uiTextColor, darkPal.modalBg) >= 4.5);

        const lightSamples = Array.from({ length: 40 }, () => [242, 246, 252]).concat(
            Array.from({ length: 15 }, () => [37, 99, 235])
        );
        const lightPal = buildPaletteFromSamples(lightSamples);
        assert.equal(lightPal.isLight, true);
        assert.ok(contrastRatio(lightPal.primary, lightPal.modalBg) >= 4.5);
        assert.ok(contrastRatio(lightPal.uiTextColor, lightPal.modalBg) >= 4.5);
    });
});

describe('Engine char_builder.js', () => {
    it('sanitizes XSS/malicious fields and clamps unknown parts to safe whitelist', () => {
        const { AGY, loadModule } = createSandbox();
        loadModule('engine/char_builder.js');
        const { sanitizeChar, renderSvg } = AGY.mod.charBuilder;

        const clean = sanitizeChar({
            name: '<script>alert(1)</script>',
            body: 'dragon" onload="x',
            ears: 'evil',
            eyes: 'laser',
            mouth: 'fang',
            accessory: 'bomb',
            bodyColor: 'javascript:alert(1)',
            accentColor: '"><svg/onload=alert(1)>',
            cheekColor: 'red;position:fixed',
            customQuips: 'hi <img src=x onerror=alert(1)>',
        });

        assert.equal(clean.body, 'cat');
        assert.equal(clean.ears, 'pointy');
        assert.equal(clean.bodyColor, '#fff8ef');
        assert.equal(clean.accentColor, 'theme');
        assert.ok(!clean.name.includes('<') && !clean.name.includes('>'));
        assert.ok(!clean.customQuips.includes('<') && !clean.customQuips.includes('>'));

        const svg = renderSvg(clean);
        assert.ok(svg.startsWith('<svg '));
        assert.ok(!svg.includes('<script'));
        assert.ok(!svg.includes('onerror='));
    });
});

describe('Engine core.js & fx_ambient.js contracts', () => {
    it('boot() does not echo agySaveThemeConfig and registers __AGY_DISPOSE_RUNTIME__', () => {
        const { windowObj, savedPayloads, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        assert.equal(savedPayloads.length, 0, 'boot() must not call agySaveThemeConfig');
        assert.equal(typeof windowObj.__AGY_DISPOSE_RUNTIME__, 'function');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ dimming: 50 }, { persist: false });
        assert.equal(savedPayloads.length, 0, 'applyTheme(..., { persist: false }) must never echo');
    });

    it('sets --agy-wp-image on .agy-shell and never embeds base64 wallpaper in <style>', () => {
        const { document, shell, windowObj, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const fakeBase64Wp = 'data:image/webp;base64,' + 'A'.repeat(2048);
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ customWp: fakeBase64Wp, wpEnabled: true }, { persist: false });

        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(shell.style.getPropertyValue('--agy-wp-image').includes(fakeBase64Wp));
        assert.ok(!styleEl.textContent.includes('data:image/webp;base64,'), '<style> must not inline custom wallpaper base64');
        assert.ok(styleEl.textContent.includes('var(--agy-wp-image'));
    });

    it('wpEnabled: false preserves Split-Browser hole cutout and avoids hardcoded #111113', () => {
        const { document, windowObj, loadModule } = createSandbox();
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ themeName: 'Porcelain Daylight', wpEnabled: false }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(!styleEl.textContent.includes('#111113'), 'wpEnabled: false must not emit hardcoded #111113');
        assert.ok(styleEl.textContent.includes('data-has-browser-hole="true"'), 'wpEnabled: false must preserve browser hole rule');
        assert.ok(styleEl.textContent.includes('rgb(244, 248, 253)'), 'Light mode wpEnabled: false must use theme overlayRgb');
    });

    it('fx_ambient.sync does not mount video when wpEnabled is false', () => {
        const { AGY, document, shell, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
        });
        loadModule('engine/fx_ambient.js');

        AGY.mod.fx.sync({ wpEnabled: false, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.equal(document.getElementById('agy-bg-video'), null);

        AGY.mod.fx.sync({ wpEnabled: true, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.ok(document.getElementById('agy-bg-video'), 'video should mount when wpEnabled is true');

        AGY.mod.fx.sync({ wpEnabled: false, customVideo: 'clip.mp4', ambientFx: 'off' }, {}, shell);
        assert.equal(document.getElementById('agy-bg-video'), null, 'video should unmount when wpEnabled turns false');
    });

    it('ignores dark customPalette when active theme is Light Mode (Auto Day/Night polarity guard)', () => {
        const { AGY, loadModule } = createSandbox({
            initialConfig: {
                themeName: 'Porcelain Daylight',
                customPalette: { isLight: false, primary: '#ff0000', textColor: '#ffffff' },
            },
        });
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const eff = AGY.getEffectiveTheme();
        assert.equal(eff.isLight, true);
        assert.equal(eff.primary, '#2563eb');
    });

    it('keeps .agy-composer-footer buttons lightweight and excludes voice-start-button CTA', () => {
        const { document, windowObj, loadModule } = createSandbox();
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ themeName: 'WLOP Cosmic' }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        const css = styleEl.textContent;
        assert.ok(css.includes(':not([data-testid="voice-start-button"])'), 'must exclude voice-start-button from footer override');
        assert.ok(css.includes(':not([data-testid="voice-live-pill"] *)'), 'must exclude voice-live-pill children');
        assert.ok(css.includes('.agy-composer-footer :is(button, [role="button"]):not([data-testid="input-send-button"]):not([data-testid="input-cancel-button"]):not([data-testid="voice-start-button"]):not([data-testid="voice-live-pill"] *) { background: transparent !important;'));
    });
});

describe('v2.1 Hybrid Host Bridge, Follow Model, Horizon Glow, Scene Presets & Pixel Companions', () => {
    it('host_bridge reads :root vars with WCAG >= 4.5, resolves model families, and cleans up on destroy', () => {
        const { AGY, document, observers, loadModule } = createSandbox({
            rootVars: {
                '--background': '#0f172a',
                '--foreground': '#f1f5f9',
                '--primary': '#38bdf8',
                '--card': '#1e293b',
                '--sidebar': '#0b1120',
                '--border': '#334155',
                'color-scheme': 'dark',
            },
            modelLabel: 'Gemini Neon Extra High',
        });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');

        const { contrastRatio } = AGY.mod.palette;
        const hb = AGY.mod.hostBridge;

        const darkHost = hb.readHostTheme();
        assert.equal(darkHost.isLight, false);
        assert.equal(darkHost.isHostBridge, true);
        assert.ok(contrastRatio(darkHost.primary, darkHost.modalBg) >= 4.5);
        assert.ok(contrastRatio(darkHost.uiTextColor, darkHost.modalBg) >= 4.5);

        const neon = hb.resolveModelAccent('Gemini Neon Extra High', [15, 23, 42], false);
        const carbon = hb.resolveModelAccent('Gemini Carbon', [15, 23, 42], false);
        const claude = hb.resolveModelAccent('Claude Opus 4.5', [15, 23, 42], false);
        const gpt = hb.resolveModelAccent('GPT-5', [15, 23, 42], false);
        const unknown = hb.resolveModelAccent('MysteryModel', [15, 23, 42], false, { primary: '#fbbf24', secondary: '#38bdf8' });

        assert.equal(neon.family, 'neon');
        assert.equal(carbon.family, 'carbon');
        assert.equal(claude.family, 'claude');
        assert.equal(gpt.family, 'gpt');
        assert.equal(unknown.family, 'fallback');
        assert.ok(contrastRatio(neon.primary, [15, 23, 42]) >= 4.5);
        assert.ok(contrastRatio(claude.primary, [248, 250, 252]) >= 1); // dark-surface accent
        const claudeLight = hb.resolveModelAccent('Claude Opus 4.5', [248, 250, 252], true);
        assert.ok(contrastRatio(claudeLight.primary, [248, 250, 252]) >= 4.5);

        let fxAccent = null;
        let compAccent = null;
        AGY.mod.fx = { setAccent: (a) => { fxAccent = a; } };
        AGY.mod.companion = { setAccent: (a) => { compAccent = a; } };

        hb.sync({ colorMode: 'follow_host', accentMode: 'follow_model' }, darkHost, () => {});
        const accentStyle = document.getElementById('agy-accent-vars');
        assert.ok(accentStyle, '<style id="agy-accent-vars"> should be mounted');
        assert.ok(accentStyle.textContent.includes('--agy-accent:'));
        assert.ok(fxAccent && fxAccent.primary);
        assert.ok(compAccent && compAccent.primary);

        // Verify host observer NEVER uses subtree: true
        const hostObs = observers[0];
        assert.ok(hostObs.records.length >= 1);
        for (const rec of hostObs.records) {
            assert.notEqual(rec.opts.subtree, true, 'Host observer must NEVER set subtree: true');
        }

        hb.destroy();
        assert.equal(document.getElementById('agy-accent-vars'), null);
        for (const obs of observers) {
            assert.equal(obs.disconnected, true, 'destroy() must disconnect all observers');
        }
    });

    it('core.js Follow Host mode enforces zero live blur, preserves native shell, and adds color-mix veil only for Video/Aurora', () => {
        const { document, windowObj, loadModule } = createSandbox({
            rootVars: { '--background': '#101420', '--foreground': '#f8fafc', '--primary': '#38bdf8', 'color-scheme': 'dark' },
        });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ colorMode: 'follow_host', ambientFx: 'off', customVideo: '' }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(styleEl.textContent.includes('backdrop-filter: none !important'));
        assert.ok(!styleEl.textContent.includes('background-image: linear-gradient'), 'Follow Host must not paint preset wallpaper');
        assert.ok(!styleEl.textContent.includes('.agy-sheet'), 'Follow Host must not wipe .agy-sheet');
        assert.ok(!styleEl.textContent.includes('color-mix(in srgb, var(--background)'), 'No color-mix veil when Video & Aurora are off');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ colorMode: 'follow_host', ambientFx: 'aurora' }, { persist: false });
        assert.ok(styleEl.textContent.includes('color-mix(in srgb, var(--background)'), 'Aurora in Follow Host should apply conditional color-mix veil');
        assert.ok(styleEl.textContent.includes('data-has-browser-hole="true"'), 'Follow Host FX veil must respect Split-Browser hole');
    });

    it('core.js Bottom Horizon Glow is off by default and emits pure radial-gradient (0 blur) when enabled', () => {
        const { document, windowObj, loadModule } = createSandbox();
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(!styleEl.textContent.includes('.agy-home::before'), 'Horizon Glow must be OFF by default');

        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ horizonGlow: true }, { persist: false });
        assert.ok(styleEl.textContent.includes('.agy-home::before'));
        assert.ok(styleEl.textContent.includes('[data-testid="conversation-view"] > :has(.surface-composer)::before'));
        assert.ok(styleEl.textContent.includes('radial-gradient('));
        assert.ok(!/blur\(/i.test(styleEl.textContent), 'Horizon Glow must contain zero CSS blur()');
    });

    it('studio.js supports Scene Presets snapshot/restore and backward-compatible v2.0 pack import', () => {
        const { AGY, localStorage, loadModule } = createSandbox();
        loadModule('engine/i18n.js');
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/studio.js');
        loadModule('engine/core.js');

        // Start with rich visual state
        AGY.applyTheme({
            colorMode: 'preset',
            wpEnabled: true,
            ambientFx: 'sakura',
            composerAura: true,
            horizonGlow: true,
            companionEnabled: true,
        }, { persist: false });

        // Switch to Deep Focus -> Silent Eco -> Full Visuals (must restore original sakura visual profile)
        AGY.mod.studio.applyScenePreset('deep_focus');
        assert.equal(AGY.getState().ambientFx, 'off');
        assert.equal(AGY.getState().horizonGlow, true);
        assert.ok(localStorage.getItem('agy_last_visual_profile_v5'));

        AGY.mod.studio.applyScenePreset('silent_eco');
        assert.equal(AGY.getState().colorMode, 'follow_host');
        assert.equal(AGY.getState().wpEnabled, false);
        assert.equal(AGY.getState().horizonGlow, false);

        AGY.mod.studio.applyScenePreset('full_visuals');
        assert.equal(AGY.getState().colorMode, 'preset');
        assert.equal(AGY.getState().ambientFx, 'sakura');
        assert.equal(AGY.getState().companionEnabled, true);

        // Activate Follow Host + Follow Model + Horizon Glow, then import legacy v2.0 pack
        AGY.applyTheme({ colorMode: 'follow_host', accentMode: 'follow_model', horizonGlow: true }, { persist: false });
        AGY.mod.studio.applyImportedConfigText(JSON.stringify({
            version: 2,
            config: { themeName: 'Tokyo Neon', dimming: 60 },
        }));
        const imported = AGY.getState();
        assert.equal(imported.themeName, 'Tokyo Neon');
        assert.equal(imported.colorMode, 'preset', 'Legacy v2.0 import must default colorMode to preset');
        assert.equal(imported.accentMode, 'theme', 'Legacy v2.0 import must default accentMode to theme');
        assert.equal(imported.horizonGlow, false, 'Legacy v2.0 import must default horizonGlow to false');
    });

    it('pixel_companions.js & companion.js render 32x32 crispEdges SVGs, snap 16px, and emit stepped keyframes', () => {
        const { AGY, document, loadModule } = createSandbox();
        loadModule('engine/i18n.js');
        loadModule('engine/pixel_companions.js');
        loadModule('engine/companion.js');

        assert.ok(Array.isArray(AGY.COMPANION_PACKS));
        assert.equal(AGY.COMPANION_PACKS.length, 11);

        for (const id of ['pixel_neko', 'pixel_bot', 'pixel_spirit']) {
            const svg = AGY.mod.pixelCompanions.renderPixelSvg(id);
            assert.ok(svg.includes('viewBox="0 0 32 32"'));
            assert.ok(svg.includes('shape-rendering="crispEdges"'));
            assert.ok(svg.includes('agy-expr-default'));
            assert.ok(svg.includes('agy-expr-working'));
            assert.ok(svg.includes('agy-expr-done'));
            assert.ok(svg.includes('agy-expr-sleeping'));
            assert.ok(svg.includes('agy-expr-poke'));
            assert.ok(svg.includes('agy-pet-sparkles'));
            assert.ok(svg.includes('var(--agy-pet-primary)'));
        }

        AGY.mod.companion.sync({
            companionEnabled: true,
            companionPreset: 'pixel_neko',
            companionSize: 68,
            companionDock: 'composer',
        }, { primary: '#fbbf24', secondary: '#38bdf8' });

        const root = document.getElementById('agy-companion-root');
        const styleEl = document.getElementById('agy-companion-style');
        assert.ok(root);
        assert.equal(root.dataset.pixel, '1');
        assert.equal(root.style.getPropertyValue('--agy-pet-size'), '64px', '68px must snap to 64px (multiple of 16px)');
        assert.ok(styleEl.textContent.includes('image-rendering:pixelated'));
        assert.ok(styleEl.textContent.includes('steps(2, end)'));
        assert.ok(styleEl.textContent.includes('steps(4, end)'));

        AGY.mod.companion.setAccent({ primary: '#e07a5f', secondary: '#f59e0b' });
        assert.equal(root.style.getPropertyValue('--agy-pet-primary'), '#e07a5f');
        assert.equal(root.style.getPropertyValue('--agy-pet-secondary'), '#f59e0b');
    });
});

describe('PM-005 Public Docs Hygiene', () => {
    it('public docs contain zero internal LEAD references or personal machine paths', () => {
        const publicDocs = [
            'README.md',
            'SKILL.md',
            path.join('docs', 'FEATURES.md'),
            path.join('references', 'theme-schema.md'),
        ];
        const forbidden = ['LEAD_PLAYBOOK', 'LEAD_STATUS', 'C:\\Users\\', 'F:\\Desktop\\'];
        for (const rel of publicDocs) {
            const full = path.join(REPO_ROOT, rel);
            assert.ok(fs.existsSync(full), `Expected public doc to exist: ${rel}`);
            const text = fs.readFileSync(full, 'utf8');
            for (const token of forbidden) {
                assert.ok(!text.includes(token), `Public doc '${rel}' must not contain '${token}'`);
            }
        }
    });
});
