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
    const listeners = new Map();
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
        _listeners: listeners,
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
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        removeEventListener(type, fn) {
            const list = listeners.get(type);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        dispatchEvent(ev) {
            const type = typeof ev === 'string' ? ev : (ev && ev.type);
            const list = listeners.get(type) || [];
            for (const fn of list.slice()) fn(typeof ev === 'string' ? { type } : ev);
            return true;
        },
        querySelector(sel) {
            if (sel.startsWith('#')) {
                const wantId = sel.slice(1);
                for (const ch of children) {
                    if (ch.id === wantId) return ch;
                    const found = ch.querySelector ? ch.querySelector(sel) : null;
                    if (found) return found;
                }
            }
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
            initialConfig: { themeName: 'WLOP Cosmic' },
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
        const { document, windowObj, loadModule } = createSandbox({
            initialConfig: { themeName: 'WLOP Cosmic' },
        });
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
        const { document, windowObj, loadModule } = createSandbox({
            initialConfig: { themeName: 'WLOP Cosmic' },
        });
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

describe('Audit Cấp 1 Red-Team Regression Suite (P0-01, P1-01..P1-07, P2-01..P2-05)', () => {
    it('[P0-01] safeCssToken & safeCssUrl neutralize XSS vectors and malicious .agytheme.json imports', () => {
        const { AGY, document, loadModule } = createSandbox();
        loadModule('engine/i18n.js');
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/pixel_companions.js');
        loadModule('engine/studio.js');
        loadModule('engine/core.js');

        // safeCssToken rejects quotes, backslashes, control chars, and CSS exfil functions
        assert.equal(AGY.safeCssToken('#fbbf24" autofocus onfocus="alert(1)" data-x="'), '');
        assert.equal(AGY.safeCssToken("red' onclick='alert(1)"), '');
        assert.equal(AGY.safeCssToken('u\\72l(https://evil.test/x)'), '');
        assert.equal(AGY.safeCssToken('image-set(url(x))'), '');
        assert.equal(AGY.safeCssToken('expression(alert(1))'), '');
        assert.equal(AGY.safeCssToken('@import "evil.css"'), '');
        assert.equal(AGY.safeCssToken('#fbbf24\x00'), '');
        assert.equal(AGY.safeCssToken('#fbbf24'), '#fbbf24');
        assert.equal(AGY.safeCssToken('rgba(8, 16, 34, 0.84)'), 'rgba(8, 16, 34, 0.84)');

        // safeCssUrl strips control chars, percent-encodes breakout chars, and enforces scheme allowlist
        assert.equal(AGY.safeCssUrl('javascript:alert(1)'), '');
        assert.equal(AGY.safeCssUrl('java\tscript:alert(1)'), '');
        assert.equal(AGY.safeCssUrl('data:text/html,<script>alert(1)</script>'), '');
        assert.equal(AGY.safeCssUrl('theme-asset://../secret.png'), '');
        assert.equal(AGY.safeCssUrl('theme-asset://wlop_cosmic_2k.webp'), 'theme-asset://wlop_cosmic_2k.webp');
        const b64 = 'data:image/webp;base64,UklGRh4AAABXRUJQ';
        assert.equal(AGY.safeCssUrl(b64), b64);
        const encodedEvilUrl = AGY.safeCssUrl('https://x/" ><img src=x onerror=alert(1)>;\\(\')');
        assert.ok(!/["'<>()\\;]/.test(encodedEvilUrl), `Encoded URL must not contain raw breakout chars: ${encodedEvilUrl}`);
        assert.ok(encodedEvilUrl.includes('%22') && encodedEvilUrl.includes('%3C') && encodedEvilUrl.includes('%3E'));

        // Mount fake Studio dialog nodes so render() emits real innerHTML strings
        const dialog = document.createElement('dialog');
        dialog.id = 'agy-custom-theme-modal-dialog';
        dialog.open = true;
        dialog.showModal = () => { dialog.open = true; };
        dialog.close = () => { dialog.open = false; };
        const sceneBar = document.createElement('div');
        sceneBar.id = 'agy-scene-bar';
        const modalBody = document.createElement('div');
        modalBody.id = 'agy-theme-modal-body';
        dialog.appendChild(sceneBar);
        dialog.appendChild(modalBody);
        document.body.appendChild(dialog);

        // Import malicious .agytheme.json containing Vector A & Vector B
        AGY.mod.studio.applyImportedConfigText(JSON.stringify({
            version: 2,
            config: {
                ambientFx: 'stardust',
                userAvatar: 'https://x/" ><img src=x onerror=alert(1)>',
                agentAvatar: 'javascript:alert(1)',
                customWp: 'data:text/html,<svg onload=alert(1)>',
                companionCustom: {
                    idle: 'javascript:alert(1)',
                    working: 'https://x/" ><svg onload=alert(1)>',
                    done: 'pet_done_123.webp',
                },
                customPalette: {
                    isLight: false,
                    primary: '#fbbf24" autofocus onfocus="alert(1)" data-x="',
                    cardBg: 'rgba(10, 10, 10, 0.8); background: url(https://evil.test)',
                },
            },
        }));
        AGY.mod.studio.open();

        const st = AGY.getState();
        assert.equal(st.customWp, '', 'Non-image data URI must be rejected from customWp');
        assert.equal(st.agentAvatar, '', 'javascript: URI must be rejected from agentAvatar');
        assert.equal(st.companionCustom.idle, '', 'javascript: URI must be rejected from companionCustom');
        assert.equal(st.companionCustom.done, 'pet_done_123.webp', 'Safe uploaded media filename must be allowed');
        assert.ok(!st.customPalette || !st.customPalette.primary, 'Malicious primary token must be stripped');

        const renderedHtml = sceneBar.innerHTML + '\n' + modalBody.innerHTML;
        assert.ok(!renderedHtml.includes('onfocus='), 'Rendered Studio HTML must never contain injected onfocus handler');
        assert.ok(!renderedHtml.includes('<img src=x'), 'Rendered Studio HTML must never contain injected <img> tag');
        assert.ok(!renderedHtml.includes('javascript:'), 'Rendered Studio HTML must never contain javascript: scheme');
    });

    it('[P1-06] blocks Object.prototype keys (constructor/toString/valueOf) across THEMES, INPUT_STYLES, PACK_BY_ID & SPRITES', () => {
        const { AGY, document, loadModule } = createSandbox();
        loadModule('engine/i18n.js');
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/pixel_companions.js');
        loadModule('engine/studio.js');
        loadModule('engine/core.js');

        AGY.mod.studio.applyImportedConfigText(JSON.stringify({
            version: 2,
            config: {
                themeName: 'constructor',
                bubbleName: 'toString',
                inputStyle: 'valueOf',
                dayTheme: '__proto__',
                nightTheme: 'hasOwnProperty',
            },
        }));

        const st = AGY.getState();
        assert.equal(st.themeName, AGY.DEFAULT_THEME_KEY);
        assert.equal(st.bubbleName, AGY.DEFAULT_THEME_KEY);
        assert.equal(st.inputStyle, 'sync');

        const styleEl = document.getElementById('antigravity-custom-theme-active');
        assert.ok(styleEl);
        assert.ok(!styleEl.textContent.includes('undefined !important'), 'Prototype key must never leak undefined CSS');

        const pix = AGY.mod.pixelCompanions;
        assert.equal(pix.getPack('constructor'), null);
        assert.equal(pix.isValidPreset('toString'), false);
        assert.equal(pix.isPixelPreset('valueOf'), false);
        const fallbackSvg = pix.renderPixelSvg('constructor');
        assert.ok(fallbackSvg.startsWith('<svg viewBox="0 0 32 32"'), 'renderPixelSvg("constructor") must safely fall back');
    });

    it('[P1-01] repairs #agy-scene-bar fresh-install snapshot poisoning, Follow Host + FX, typingSparks & Silent Eco -> Deep Focus', () => {
        const { AGY, localStorage, loadModule } = createSandbox();
        loadModule('engine/i18n.js');
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/studio.js');
        loadModule('engine/core.js');

        // 1) Fresh install (all FX OFF): clicking silent_eco / deep_focus must NOT poison snapshot
        assert.equal(AGY.getState().ambientFx, 'off');
        AGY.mod.studio.applyScenePreset('silent_eco');
        assert.equal(localStorage.getItem('agy_last_visual_profile_v5'), null, 'Must never save all-OFF snapshot');

        // 2) Silent Eco -> Deep Focus must restore preset colorMode & wallpaper
        AGY.mod.studio.applyScenePreset('deep_focus');
        assert.equal(AGY.getState().colorMode, 'preset', 'Silent Eco -> Deep Focus must restore preset colorMode');
        assert.equal(AGY.getState().wpEnabled, true);
        assert.equal(AGY.getState().horizonGlow, true);

        // 3) Full Visuals after clean state activates rich defaults
        AGY.mod.studio.applyScenePreset('full_visuals');
        assert.equal(AGY.getState().ambientFx, 'stardust');
        assert.equal(AGY.getState().composerAura, true);
        assert.equal(AGY.getState().companionEnabled, true);

        // 4) Self-heal if localStorage already contains a poisoned all-OFF snapshot
        localStorage.setItem('agy_last_visual_profile_v5', JSON.stringify({
            colorMode: 'preset', wpEnabled: true, ambientFx: 'off',
            composerAura: false, typingSparks: false, horizonGlow: false, companionEnabled: false,
        }));
        AGY.mod.studio.applyScenePreset('silent_eco');
        AGY.mod.studio.applyScenePreset('full_visuals');
        assert.equal(AGY.getState().ambientFx, 'stardust', 'Poisoned all-OFF snapshot must self-heal to rich defaults');

        // 5) Follow Host + FX snapshot must be preserved across Deep Focus -> Full Visuals
        AGY.applyTheme({
            colorMode: 'follow_host', wpEnabled: false, ambientFx: 'cyber_rain',
            typingSparks: true, composerAura: false, companionEnabled: true,
        }, { persist: false });
        AGY.mod.studio.applyScenePreset('deep_focus');
        AGY.mod.studio.applyScenePreset('full_visuals');
        assert.equal(AGY.getState().colorMode, 'follow_host', 'Follow Host + FX colorMode must be restored');
        assert.equal(AGY.getState().ambientFx, 'cyber_rain');
        assert.equal(AGY.getState().typingSparks, true);
        assert.equal(AGY.getState().companionEnabled, true);
    });

    it('[P1-02][P1-04][P1-07] hardens FX .absolute/transparent, Follow Host & preset stacking, @layer Horizon Glow, and dark preset contrast', () => {
        const { AGY, document, shell, windowObj, loadModule } = createSandbox({
            mediaApi: { baseUrl: 'http://127.0.0.1:50000', token: 'tok123' },
            rootVars: { '--background': '#ffffff', '--foreground': '#09090b', '--primary': '#2563eb', 'color-scheme': 'light' },
        });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        // P1-02: video, aurora, canvas carry .absolute & transparent background rules
        AGY.mod.fx.sync({ wpEnabled: true, customVideo: 'loop.mp4', ambientFx: 'aurora', typingSparks: true }, {}, shell);
        const videoEl = document.getElementById('agy-bg-video');
        const auroraEl = document.getElementById('agy-fx-aurora');
        const canvasEl = document.getElementById('agy-fx-canvas');
        const fxStyle = document.getElementById('agy-fx-style');
        assert.equal(videoEl.className, 'absolute');
        assert.equal(auroraEl.className, 'absolute');
        assert.equal(canvasEl.className, 'absolute');
        assert.ok(fxStyle.textContent.includes('position:absolute !important; inset:0 !important;'));
        assert.ok(fxStyle.textContent.includes('background:transparent !important;'));

        // P1-02 + P1-04 + P1-07 on Dark preset (WLOP Cosmic) with Horizon Glow ON
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ themeName: 'WLOP Cosmic', colorMode: 'preset', horizonGlow: true }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        const darkCss = styleEl.textContent;
        assert.ok(darkCss.includes('.agy-shell > .agy-inset-shell { position: relative !important; z-index: 3 !important; }'));
        assert.ok(darkCss.includes('.agy-shell > div:not(:first-of-type):not(#agy-fx-aurora)'), 'Unified glass must exclude #agy-fx-aurora');
        assert.ok(!darkCss.includes('.agy-home > *'), 'Bottom Horizon Glow must never emit unlayered > * rule');
        assert.ok(darkCss.includes('isolation: isolate;'), 'Bottom Horizon Glow must use isolation: isolate');
        assert.ok(darkCss.includes('z-index: -1;'), 'Bottom Horizon Glow ::before must sit at z-index: -1');
        assert.ok(darkCss.includes('.agy-shell [data-main-content-body="true"] { color: rgba(248, 250, 252, 0.96) !important; }'));
        assert.ok(darkCss.includes('.surface-composer-card { background:'));
        assert.ok(darkCss.includes('color: rgba(248, 250, 252, 0.96) !important;'));
        assert.ok(darkCss.includes('.agy-shell .bg-sidebar :is(a, span, button) { color: rgba(248, 250, 252, 0.96) !important;'));
        assert.ok(darkCss.includes('[data-testid="voice-live-pill"]'));
        assert.ok(darkCss.includes('[data-testid="input-cancel-button"]'));

        // P1-02 on Follow Host with Aurora ON
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ colorMode: 'follow_host', ambientFx: 'aurora' }, { persist: false });
        const hostFxCss = styleEl.textContent;
        assert.ok(hostFxCss.includes('.agy-shell > .agy-inset-shell { position: relative !important; z-index: 3 !important; background: transparent !important;'));
        assert.ok(hostFxCss.includes('.agy-sheet:not([data-has-browser-hole="true"])'));
        assert.ok(hostFxCss.includes('.bg-sidebar:not(.surface-opaque):not([data-has-browser-hole="true"])'));
        assert.ok(hostFxCss.includes('[data-main-content-header="true"]:not([data-has-browser-hole="true"])'));
    });

    it('[P1-03][P1-05][P2-01][P2-03][P2-05] fixes alpha compositing, clamp(NaN), FX accent persistence, pixel_neko nose & autoColorScheme', () => {
        const { AGY, document, shell, windowObj, loadModule } = createSandbox({
            rootVars: {
                '--background': '#09090b',
                '--foreground': '#f4f4f5',
                '--card': 'rgb(255 255 255 / 0.06)',
                '--border': 'rgba(0, 0, 0, 0)',
                '--primary': '#38bdf8',
                'color-scheme': 'dark',
            },
        });
        windowObj.matchMedia = (q) => ({
            matches: String(q).includes('light'),
            addEventListener() {},
        });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/pixel_companions.js');
        loadModule('engine/companion.js');
        loadModule('engine/core.js');

        // P1-03: clamp(NaN) & toRgbaTuple across all 5 alpha formats
        const { clamp, toRgbaTuple, rgbaStr, contrastRatio } = AGY.mod.palette;
        assert.equal(clamp(NaN, 0, 1), 0);
        assert.equal(rgbaStr([0, 0, 0], NaN), 'rgba(0, 0, 0, 0)');
        assert.deepEqual(Array.from(toRgbaTuple('#f0a8')).map((v, i) => (i === 3 ? Number(v.toFixed(2)) : v)), [255, 0, 170, 0.53]);
        assert.deepEqual(Array.from(toRgbaTuple('#11223380')).map((v, i) => (i === 3 ? Number(v.toFixed(2)) : v)), [17, 34, 51, 0.5]);
        assert.deepEqual(Array.from(toRgbaTuple('rgba(10, 20, 30, 0.25)')), [10, 20, 30, 0.25]);
        assert.deepEqual(Array.from(toRgbaTuple('rgb(255 255 255 / 10%)')), [255, 255, 255, 0.1]);
        assert.deepEqual(Array.from(toRgbaTuple('color(srgb 1 0.5 0 / 0.4)')), [255, 128, 0, 0.4]);

        // P1-03: translucent --card over dark --background composites dark, keeping contrast >= 4.5
        const hostTheme = AGY.mod.hostBridge.readHostTheme();
        assert.equal(hostTheme.isLight, false);
        assert.ok(!hostTheme.cardBg.startsWith('rgba(255, 255, 255,'), `Translucent card must composite over dark bg, got ${hostTheme.cardBg}`);
        assert.ok(contrastRatio(hostTheme.uiTextColor, hostTheme.cardBg) >= 4.5);

        // P1-05: fx.sync() preserves Follow Model accentOverride across re-syncs and resets when mode changes
        const stFollow = { accentMode: 'follow_model', ambientFx: 'aurora', wpEnabled: true };
        AGY.mod.fx.sync(stFollow, { primary: '#fbbf24', secondary: '#38bdf8' }, shell);
        AGY.mod.fx.setAccent({ primary: '#e07a5f', secondary: '#f59e0b' });
        AGY.mod.fx.sync(stFollow, { primary: '#fbbf24', secondary: '#38bdf8' }, shell);
        const fxStyle = document.getElementById('agy-fx-style');
        assert.ok(fxStyle.textContent.includes('224, 122, 95'), 'fx.sync() must preserve Follow Model accentOverride');
        AGY.mod.fx.sync({ accentMode: 'theme', ambientFx: 'aurora', wpEnabled: true }, { primary: '#fbbf24', secondary: '#38bdf8' }, shell);
        assert.ok(fxStyle.textContent.includes('251, 191, 36'), 'Switching accentMode back to theme must clear accentOverride');

        // P2-01: pixel_neko default expression has only 1 nose <rect fill="#fb7185"/>
        const nekoSvg = AGY.mod.pixelCompanions.renderPixelSvg('pixel_neko');
        const defGroup = nekoSvg.slice(nekoSvg.indexOf('agy-expr-default'), nekoSvg.indexOf('agy-expr-working'));
        const noseMatches = defGroup.match(/<rect x="15" y="\d+" width="2" height="1" fill="#fb7185"\/>/g) || [];
        assert.equal(noseMatches.length, 1, 'pixel_neko default mouth must not duplicate nose <rect>');

        // P2-05: companion.js emits pixel-stepped overrides for eyes, shadow, sparkles, sleep bubble
        AGY.mod.companion.sync({ companionEnabled: true, companionPreset: 'pixel_neko', companionSize: 64 }, { primary: '#fbbf24' });
        const compCss = document.getElementById('agy-companion-style').textContent;
        assert.ok(compCss.includes('[data-pixel="1"][data-mode="idle"] .agy-pet-eyes'));
        assert.ok(compCss.includes('[data-pixel="1"][data-mode="done"] .agy-pet-shadow'));
        assert.ok(compCss.includes('[data-pixel="1"][data-mode="done"] .agy-pet-sparkles'));
        assert.ok(compCss.includes('[data-pixel="1"][data-mode="sleeping"] .agy-pet-sleep-bubble'));

        // P2-03: leaving follow_host -> preset with autoColorScheme: true syncs dayTheme immediately
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({
            colorMode: 'follow_host', autoColorScheme: true,
            dayTheme: 'Porcelain Daylight', nightTheme: 'WLOP Cosmic', themeName: 'WLOP Cosmic',
        }, { persist: false });
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({ colorMode: 'preset' }, { persist: false });
        assert.equal(AGY.getState().themeName, 'Porcelain Daylight');
    });

    it('[P2-04] multi-pane focusin binds the focused composer model trigger', () => {
        const { AGY, document, loadModule } = createSandbox({ modelLabel: 'Gemini Neon High' });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');

        const secondBtn = document.createElement('button');
        secondBtn.setAttribute('data-testid', 'model-selector-trigger');
        secondBtn.setAttribute('data-model-label', 'Claude Opus 4.5');
        secondBtn.textContent = 'Claude Opus 4.5';

        const secondComposer = document.createElement('div');
        secondComposer.className = 'surface-composer';
        secondComposer.querySelector = (sel) => (sel === 'button[data-testid="model-selector-trigger"]' ? secondBtn : null);

        const secondInput = document.createElement('textarea');
        secondInput.closest = (sel) => (sel === '.surface-composer' ? secondComposer : null);

        const hb = AGY.mod.hostBridge;
        hb.sync({ colorMode: 'preset', accentMode: 'follow_model' }, { primary: '#fbbf24', secondary: '#38bdf8', isLight: false });
        assert.equal(hb.getActiveAccent().family, 'neon');

        hb.rebindModelTrigger(secondInput);
        assert.equal(hb.getDetectedModel(), 'Claude Opus 4.5');
        assert.equal(hb.getActiveAccent().family, 'claude');
        hb.destroy();
    });
});

describe('v2.1.2 Zero-Recalc Overlay Regression Suite', () => {
    it('mounts isolated leaf #agy-glass-layer & #agy-hole-layer appended to .agy-shell with zero inherited CSS vars on .agy-shell', () => {
        const { document, shell, windowObj, observers, loadModule } = createSandbox({
            initialConfig: { themeName: 'WLOP Cosmic' },
        });

        // Pre-populate realistic shell structure so :first-of-type, sidebar, titlebar, side panel & browser hole can be tested
        const firstChild = document.createElement('div');
        firstChild.id = 'native-first-child';
        shell.appendChild(firstChild);

        const sidebarPane = document.createElement('div');
        sidebarPane.getBoundingClientRect = () => ({ left: 0, top: 0, right: 260, bottom: 800, width: 260, height: 800 });
        const sidebarSplit = document.createElement('div');
        sidebarSplit.firstElementChild = sidebarPane;

        const titleBar = document.createElement('div');
        titleBar.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1280, bottom: 48, width: 1280, height: 48 });

        let sideWidth = 0;
        const sideClipWrap = document.createElement('div');
        sideClipWrap.getBoundingClientRect = () => ({ left: 1280 - sideWidth, top: 48, right: 1280, bottom: 800, width: sideWidth, height: 752 });

        const sideBody = document.createElement('div');
        const sideContent = document.createElement('div');
        sideBody.appendChild(sideContent);
        sideBody.getBoundingClientRect = () => ({ left: 1280 - sideWidth, top: 48, right: 1280, bottom: 800, width: sideWidth, height: 752 });
        sideBody.contains = (node) => node === holeNode && holeInsideSide;

        const auxSplit = document.createElement('div');
        auxSplit.appendChild(sideClipWrap);
        sideClipWrap.appendChild(sideBody);
        sideBody.closest = (sel) => (sel.includes('aux-pane-split') ? auxSplit : null);

        let holeActive = false;
        let holeInsideSide = false;
        const holeNode = document.createElement('div');
        holeNode.getBoundingClientRect = () => ({ left: 640, top: 48, right: 1260, bottom: 780, width: 620, height: 732 });
        sideBody.querySelector = (sel) => (holeActive && holeInsideSide && sel.includes('data-browser-hole') ? holeNode : null);

        const origShellQs = shell.querySelector.bind(shell);
        shell.querySelector = (sel) => {
            if (sel === '[data-testid="sidebar-split"]') return sidebarSplit;
            if (sel === '[class*="@container/titlebar"]') return titleBar;
            if (sel === '[data-side-panel-body="true"]') return sideBody;
            if (sel === '[data-browser-hole]:not([data-browser-hole="false"])') return holeActive ? holeNode : null;
            return origShellQs(sel);
        };

        // Track rAF callbacks to verify ResizeObserver coalescing
        const rafQueue = [];
        windowObj.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
        const origDocQsa = document.querySelectorAll.bind(document);
        document.querySelectorAll = (sel) => {
            if (sel === '[data-agy-panel-hole]') return sideBody.dataset.agyPanelHole ? [sideBody] : [];
            return origDocQsa(sel);
        };

        // Provide requestAnimationFrame on VM global as well
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        const glassEl = document.getElementById('agy-glass-layer');
        const holeEl = document.getElementById('agy-hole-layer');
        assert.ok(glassEl, '#agy-glass-layer must be created');
        assert.ok(holeEl, '#agy-hole-layer must be created');
        assert.equal(shell.children[0], firstChild, 'Overlay layers must be appended, never prepended before :first-of-type');
        assert.equal(glassEl.parentElement, shell);
        assert.equal(holeEl.parentElement, shell);

        // Initial closed side-panel L-shape clip written directly on #agy-glass-layer
        assert.equal(glassEl.style.clipPath, 'polygon(0 0, 100% 0, 100% 48px, 260px 48px, 260px 100%, 0 100%)');
        assert.equal(holeEl.style.display, 'none');

        // .agy-shell must NEVER have inherited layout/glass CSS custom properties or data-agy-side-glass
        const forbiddenShellProps = [
            '--agy-sidebar-w', '--agy-hdr-h', '--agy-side-l', '--agy-side-t',
            '--agy-side-r', '--agy-side-b', '--agy-hole-clip', '--agy-l-glass-bg',
        ];
        for (const prop of forbiddenShellProps) {
            assert.equal(shell.style.getPropertyValue(prop), '', `.agy-shell must not set inherited CSS var ${prop}`);
        }
        assert.equal(shell.dataset.agySideGlass, undefined, '.agy-shell must not toggle data-agy-side-glass');

        // CSS hygiene checks: no :has([data-browser-hole] on side-panel-body, no will-change: scroll-position, no ::before/::after overlays, contain: strict & stacking exclusions present
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        const css = styleEl.textContent;
        assert.ok(!css.includes('.agy-shell .overflow-y-auto { will-change: scroll-position; }'), 'Must remove global will-change: scroll-position');
        assert.ok(!css.includes('.agy-shell::before'), 'Must replace .agy-shell::before with #agy-glass-layer');
        assert.ok(!css.includes('.agy-shell[data-agy-hole-active="1"]::after'), 'Must replace .agy-shell::after with #agy-hole-layer');
        assert.ok(!/\[data-side-panel-body="true"\][^{]*:has\(\[data-browser-hole\]/.test(css), 'Must replace :has([data-browser-hole]) on side-panel-body');
        assert.ok(css.includes('[data-side-panel-body="true"]:not([data-has-browser-hole="true"]):not([data-agy-panel-hole="1"])'));
        assert.ok(css.includes('#agy-glass-layer { position: absolute; inset: 0; z-index: 1; pointer-events: none; contain: strict;'));
        assert.ok(css.includes('#agy-hole-layer { position: absolute; inset: 0; z-index: 0; pointer-events: none; contain: strict;'));
        assert.ok(css.includes('.agy-shell > div:not(:first-of-type):not(#agy-fx-aurora):not(#agy-glass-layer):not(#agy-hole-layer)'));
        assert.ok(css.includes(':not(.settings-modal-container):not(#agy-glass-layer):not(#agy-hole-layer)'));

        // Slide side panel open -> clipPath updates directly on #agy-glass-layer with evenodd cutout, still 0 vars on .agy-shell
        sideWidth = 420;
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({}, { persist: false });
        assert.equal(
            glassEl.style.clipPath,
            'polygon(evenodd, 0 0, 100% 0, 100% 48px, 260px 48px, 260px 100%, 0 100%, 0 0, 860px 48px, 1280px 48px, 1280px 800px, 860px 800px, 860px 48px)'
        );
        for (const prop of forbiddenShellProps) {
            assert.equal(shell.style.getPropertyValue(prop), '', `.agy-shell must stay clean of ${prop} when side panel opens`);
        }

        // Open Split Browser hole inside side panel -> #agy-hole-layer shows with clipPath, sideBody gets data-agy-panel-hole="1"
        document.body.setAttribute('data-has-browser-hole', 'true');
        holeActive = true;
        holeInsideSide = true;
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({}, { persist: false });
        assert.equal(holeEl.style.display, 'block');
        assert.equal(
            holeEl.style.clipPath,
            'polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 640px 48px, 1260px 48px, 1260px 780px, 640px 780px, 640px 48px)'
        );
        assert.equal(sideBody.dataset.agyPanelHole, '1');
        assert.equal(shell.style.getPropertyValue('--agy-hole-clip'), '');

        // Close Split Browser hole -> #agy-hole-layer hides and data-agy-panel-hole clears
        document.body.removeAttribute('data-has-browser-hole');
        holeActive = false;
        holeInsideSide = false;
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({}, { persist: false });
        assert.equal(holeEl.style.display, 'none');
        assert.equal(sideBody.dataset.agyPanelHole, undefined);

        // Verify ResizeObserver coalesces via rAF (does not run syncShellMetrics synchronously on observer callback)
        const ro = observers.find((o) => o.records.some((r) => r.target === shell));
        assert.ok(ro, 'ResizeObserver should observe .agy-shell');
        sideWidth = 500;
        const clipBeforeRo = glassEl.style.clipPath;
        ro.cb();
        assert.equal(glassEl.style.clipPath, clipBeforeRo, 'ResizeObserver callback must defer sync via rAF, not write synchronously');

        // Verify removeCustomTheme() removes both overlay layers and cleans data-agy-panel-hole
        sideBody.dataset.agyPanelHole = '1';
        windowObj.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__();
        assert.equal(document.getElementById('agy-glass-layer'), null, 'removeCustomTheme must remove #agy-glass-layer');
        assert.equal(document.getElementById('agy-hole-layer'), null, 'removeCustomTheme must remove #agy-hole-layer');
        assert.equal(sideBody.dataset.agyPanelHole, undefined, 'removeCustomTheme must clear data-agy-panel-hole');
    });

    it('onDomMutation skips side-panel & sidecar-iframe-slot mutations and short-circuits closest() calls', () => {
        const { document, windowObj, observers, loadModule } = createSandbox();

        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        // Mount sidebar trigger after boot() stale cleanup so sidebarBtnExists === true
        const sidebarBtn = document.createElement('button');
        sidebarBtn.id = 'agy-custom-theme-sidebar-btn';
        document.body.appendChild(sidebarBtn);

        const mo = observers.find((o) => o.records.some((r) => r.target === document.body && r.opts && r.opts.subtree === true));
        assert.ok(mo, 'MutationObserver should observe document.body');

        let pdfClosestCalls = 0;
        const pdfNode = {
            nodeType: 1,
            closest(sel) {
                pdfClosestCalls++;
                return sel.includes('[data-side-panel-body="true"]') ? {} : null;
            },
        };
        const swarmNode = {
            nodeType: 1,
            closest(sel) {
                return sel.includes('[data-testid="sidecar-iframe-slot"]') ? {} : null;
            },
        };

        windowObj.__AGY_TICK_TIMER__ = 0;
        windowObj.__AGY_TICK_RAF__ = 0;
        mo.cb([
            { type: 'childList', target: pdfNode },
            { type: 'childList', target: swarmNode },
        ]);
        assert.equal(pdfClosestCalls, 1);
        assert.equal(windowObj.__AGY_TICK_TIMER__, 0, 'PDF/Swarm side-panel mutations must not schedule tick()');

        let extraClosestCalls = 0;
        const relevantNode = {
            nodeType: 1,
            closest() {
                extraClosestCalls++;
                return null;
            },
        };
        mo.cb([
            { type: 'childList', target: relevantNode },
            { type: 'childList', target: relevantNode },
            { type: 'childList', target: relevantNode },
            { type: 'childList', target: relevantNode },
        ]);
        assert.equal(extraClosestCalls, 1, 'Once relevantChildChange is true, subsequent childList mutations must not call closest()');
        assert.ok(windowObj.__AGY_TICK_TIMER__, 'Relevant non-ignored DOM mutation should schedule tick()');
    });
});

describe('v3.0 Smart ColorMode Default, Lazy Studio Loading & Pure Zero-Clash Follow Host', () => {
    it('defaults fresh install to follow_host while preserving legacy v2.x preset mode', () => {
        // 1. Fresh install: empty __AGY_INITIAL_CONFIG__ & empty localStorage -> follow_host
        const fresh = createSandbox();
        fresh.loadModule('engine/palette.js');
        fresh.loadModule('engine/host_bridge.js');
        fresh.loadModule('engine/fx_ambient.js');
        fresh.loadModule('engine/core.js');
        assert.equal(fresh.AGY.getState().colorMode, 'follow_host');

        // 2. Legacy v2.x config with themeName in __AGY_INITIAL_CONFIG__ -> preset
        const legacyInit = createSandbox({ initialConfig: { themeName: 'Tokyo Neon' } });
        legacyInit.loadModule('engine/palette.js');
        legacyInit.loadModule('engine/host_bridge.js');
        legacyInit.loadModule('engine/fx_ambient.js');
        legacyInit.loadModule('engine/core.js');
        assert.equal(legacyInit.AGY.getState().colorMode, 'preset');

        // 3. Legacy v2.x localStorage agy_theme_v3 -> preset
        const legacyLs = createSandbox();
        legacyLs.localStorage.setItem('agy_theme_v3', 'WLOP Cosmic');
        legacyLs.loadModule('engine/palette.js');
        legacyLs.loadModule('engine/host_bridge.js');
        legacyLs.loadModule('engine/fx_ambient.js');
        legacyLs.loadModule('engine/core.js');
        assert.equal(legacyLs.AGY.getState().colorMode, 'preset');
    });

    it('lazy-loads Studio via agyLoadStudio with 1.5s inflight lock and cleans up runtime on removeCustomTheme()', () => {
        const { AGY, document, windowObj, loadModule } = createSandbox();
        const studioCalls = [];
        windowObj.agyLoadStudio = (payload) => studioCalls.push(JSON.parse(payload));
        windowObj.__AGY_RUNTIME__ = AGY;
        windowObj.__AGY_STUDIO_LOADED__ = false;

        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        // First toggle triggers agyLoadStudio; immediate second call is blocked by 1.5s inflight lock
        AGY.toggleStudio('native');
        AGY.toggleStudio('native');
        assert.equal(studioCalls.length, 1);
        assert.deepEqual(studioCalls[0], { action: 'toggle', tab: 'native' });

        // Once studio module is loaded, openStudio/toggleStudio call it directly without hitting agyLoadStudio
        const directCalls = [];
        AGY.mod.studio = {
            open: (tab) => directCalls.push(['open', tab]),
            toggle: (tab) => directCalls.push(['toggle', tab]),
            destroy: () => {},
        };
        windowObj.__AGY_STUDIO_LOADED__ = true;
        AGY.openStudio('fx');
        AGY.toggleStudio('companion');
        assert.equal(studioCalls.length, 1);
        assert.deepEqual(directCalls, [['open', 'fx'], ['toggle', 'companion']]);

        // removeCustomTheme cleans #agy-native-preview-vars, resets __AGY_STUDIO_LOADED__, deletes __AGY_RUNTIME__
        const previewStyle = document.createElement('style');
        previewStyle.id = 'agy-native-preview-vars';
        document.head.appendChild(previewStyle);
        windowObj.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__();
        assert.equal(document.getElementById('agy-native-preview-vars'), null);
        assert.equal(windowObj.__AGY_STUDIO_LOADED__, false);
        assert.equal('__AGY_RUNTIME__' in windowObj, false);
    });

    it('Pure Zero-Clash Follow Host emits zero :has([data-browser-hole]), supports opt-in Composer Ornament without overriding --card, and reads 18 host --syntax-* vars', () => {
        const syntaxRootVars = {
            '--background': '#0b1020',
            '--foreground': '#f1f5f9',
            '--primary': '#38bdf8',
            '--syntax-comment': '#64748b',
            '--syntax-punctuation': '#94a3b8',
            '--syntax-property': '#7dd3fc',
            '--syntax-deleted': '#f87171',
            '--syntax-inserted': '#4ade80',
            '--syntax-tag': '#fb7185',
            '--syntax-constant': '#fbbf24',
            '--syntax-number': '#f59e0b',
            '--syntax-string': '#34d399',
            '--syntax-attr-name': '#a78bfa',
            '--syntax-builtin': '#e879f9',
            '--syntax-operator': '#22d3ee',
            '--syntax-variable': '#e2e8f0',
            '--syntax-attr-value': '#2dd4bf',
            '--syntax-keyword': '#c084fc',
            '--syntax-function': '#60a5fa',
            '--syntax-class-name': '#facc15',
            '--syntax-regex': '#fb923c',
            'color-scheme': 'dark',
        };
        const { AGY, document, windowObj, loadModule } = createSandbox({ rootVars: syntaxRootVars });
        loadModule('engine/palette.js');
        loadModule('engine/host_bridge.js');
        loadModule('engine/fx_ambient.js');
        loadModule('engine/core.js');

        // 1. Read all 18 --syntax-* variables from live host
        const hostSyntax = AGY.mod.hostBridge.readHostSyntaxTokens();
        assert.equal(Object.keys(hostSyntax).length, 18);
        assert.equal(hostSyntax.comment, '#64748b');
        assert.equal(hostSyntax.keyword, '#c084fc');
        assert.equal(hostSyntax.className, '#facc15');
        assert.equal(hostSyntax.attrName, '#a78bfa');
        assert.equal(hostSyntax.attrValue, '#2dd4bf');

        // 2. Follow Host + Aurora + Composer Ornament ('double_gold') has ZERO :has([data-browser-hole]) and never overrides .surface-composer-card background
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({
            colorMode: 'follow_host',
            ambientFx: 'aurora',
            inputStyle: 'double_gold',
        }, { persist: false });
        const styleEl = document.getElementById('antigravity-custom-theme-active');
        const css = styleEl.textContent;
        assert.ok(!css.includes(':has([data-browser-hole]'), 'Follow Host must contain ZERO :has([data-browser-hole]) selectors');
        assert.ok(css.includes('data-agy-sheet-hole="1"'), 'Follow Host veil must use JS-synced data-agy-sheet-hole');
        assert.ok(css.includes('data-agy-main-hole="1"'), 'Follow Host veil must use JS-synced data-agy-main-hole');
        assert.ok(css.includes('.surface-composer { position: relative !important;'), 'Opt-in Composer Ornament border should render in Follow Host');
        assert.ok(!css.includes('.surface-composer-card { background:'), 'Follow Host must NEVER override native --card background on .surface-composer-card');

        // 3. Minimal inputStyle emits no Composer Ornament box-shadow
        windowObj.__ANTIGRAVITY_APPLY_CUSTOM_THEME__({
            colorMode: 'follow_host',
            ambientFx: 'off',
            inputStyle: 'minimal',
        }, { persist: false });
        assert.ok(!styleEl.textContent.includes('.surface-composer { position: relative !important;'));
    });
});

describe('v3.0 Phase 2 — Native /theme Visual Editor, 4th Studio Tab, XSS Guard & i18n Parity', () => {
    function setupStudioEnv(opts = {}) {
        const env = createSandbox(opts);
        env.windowObj.HTMLDialogElement = function HTMLDialogElement() {};
        env.windowObj.HTMLDialogElement.prototype = { closedBy: 'any' };
        env.ctx.HTMLDialogElement = env.windowObj.HTMLDialogElement;
        env.loadModule('engine/i18n.js');
        env.loadModule('engine/palette.js');
        env.loadModule('engine/host_bridge.js');
        env.loadModule('engine/fx_ambient.js');
        env.loadModule('engine/native_editor.js');
        env.loadModule('engine/studio.js');
        env.loadModule('engine/core.js');
        return env;
    }

    function mountFakeDialog(document) {
        const dialog = document.createElement('dialog');
        dialog.id = 'agy-custom-theme-modal-dialog';
        dialog.open = false;
        dialog.showModal = () => { dialog.open = true; };
        dialog.close = () => {
            dialog.open = false;
            dialog.dispatchEvent('close');
        };
        const tabsEl = document.createElement('div');
        tabsEl.id = 'agy-studio-tabs';
        const sceneBar = document.createElement('div');
        sceneBar.id = 'agy-scene-bar';
        const modalBody = document.createElement('div');
        modalBody.id = 'agy-theme-modal-body';
        dialog.appendChild(tabsEl);
        dialog.appendChild(sceneBar);
        dialog.appendChild(modalBody);
        document.body.appendChild(dialog);
        return { dialog, tabsEl, sceneBar, modalBody };
    }

    it('adds 4th Studio tab "native" and defaults to "native" in follow_host vs "appearance" in preset', () => {
        // Fresh install (follow_host) -> defaults to 'native'
        const fresh = setupStudioEnv();
        const { tabsEl } = mountFakeDialog(fresh.document);
        assert.equal(fresh.AGY.mod.studio.VALID_STUDIO_TABS.has('native'), true);
        assert.equal(fresh.AGY.mod.studio.VALID_STUDIO_TABS.size, 4);
        fresh.AGY.mod.studio.open();
        assert.equal(fresh.AGY.mod.studio.getActiveTab(), 'native');
        assert.ok(tabsEl.innerHTML.includes('data-tab="native"'));

        // Legacy preset config -> defaults to 'appearance'
        const legacy = setupStudioEnv({ initialConfig: { themeName: 'WLOP Cosmic', colorMode: 'preset' } });
        mountFakeDialog(legacy.document);
        legacy.AGY.mod.studio.open();
        assert.equal(legacy.AGY.mod.studio.getActiveTab(), 'appearance');

        // Explicit toggle('native') switches to native tab
        legacy.AGY.mod.studio.toggle('native');
        assert.equal(legacy.AGY.mod.studio.getActiveTab(), 'native');
    });

    it('injects #agy-native-preview-vars with zero :root inline styles and rolls back cleanly on close(), Esc/backdrop close event, and destroy()', () => {
        const env = setupStudioEnv({
            rootVars: {
                '--background': '#0b1020',
                '--foreground': '#f1f5f9',
                '--primary': '#38bdf8',
                'color-scheme': 'dark',
            },
        });
        const { AGY, document } = env;
        const rootInlineBefore = new Map(document.documentElement.style._map);

        // Open dialog via Studio's own ensureDialog() so the native 'close' listener is wired
        AGY.mod.studio.open('native');
        const dialog = document.getElementById('agy-custom-theme-modal-dialog');
        assert.ok(dialog);
        dialog.open = true;

        // 1) Activate Live App Preview -> mounts <style id="agy-native-preview-vars"> with all 18 --syntax-* and core seeds
        AGY.mod.nativeEditor.applyLivePreview(AGY.mod.nativeEditor.getDraft(), true);
        const previewStyle = document.getElementById('agy-native-preview-vars');
        assert.ok(previewStyle, '<style id="agy-native-preview-vars"> must be mounted');
        assert.ok(previewStyle.textContent.includes('--background:'));
        assert.ok(previewStyle.textContent.includes('--syntax-keyword:'));
        assert.ok(previewStyle.textContent.includes('--syntax-regex:'));
        assert.deepEqual(document.documentElement.style._map, rootInlineBefore, 'Live preview must NEVER mutate :root inline styles');

        // 2) Close via Esc / backdrop click (fires native dialog 'close' event without calling studio.close())
        dialog.open = false;
        dialog.dispatchEvent('close');
        assert.equal(document.getElementById('agy-native-preview-vars'), null, 'Native dialog close event (Esc/backdrop) must remove #agy-native-preview-vars');

        // 3) Re-enable preview and close via studio.close()
        dialog.open = true;
        AGY.mod.nativeEditor.applyLivePreview(AGY.mod.nativeEditor.getDraft(), true);
        assert.ok(document.getElementById('agy-native-preview-vars'));
        AGY.mod.studio.close();
        assert.equal(document.getElementById('agy-native-preview-vars'), null, 'studio.close() must remove #agy-native-preview-vars');

        // 4) Re-enable preview and tear down via studio.destroy()
        AGY.mod.nativeEditor.applyLivePreview(AGY.mod.nativeEditor.getDraft(), true);
        assert.ok(document.getElementById('agy-native-preview-vars'));
        AGY.mod.studio.destroy();
        assert.equal(document.getElementById('agy-native-preview-vars'), null, 'studio.destroy() must remove #agy-native-preview-vars');
        assert.deepEqual(document.documentElement.style._map, rootInlineBefore, 'Zero inline style residue on :root after destroy');
    });

    it('[P0-01] enforces XSS HTML escaping & strict hex CSS injection guard in native_editor.js and graceful standalone fallback', () => {
        // Standalone mode (!nativePluginApi) must render cleanly without crashing
        const env = setupStudioEnv({ mediaApi: null });
        const { AGY } = env;
        const ne = AGY.mod.nativeEditor;

        // Strict hex validation rejects CSS injection payloads
        assert.equal(ne.sanitizeHexStrict('#38bdf8'), '#38bdf8');
        assert.equal(ne.sanitizeHexStrict('#38bdf880'), '#38bdf880');
        assert.equal(ne.sanitizeHexStrict('#abc'), '#abc');
        assert.equal(ne.sanitizeHexStrict('#38bdf8; } body { background: url(https://evil.test)'), '');
        assert.equal(ne.sanitizeHexStrict('rgba(0,0,0,1)'), '');
        assert.equal(ne.sanitizeHexStrict('javascript:alert(1)'), '');
        assert.equal(ne.sanitizeHexStrict('" onload="alert(1)'), '');

        // buildPreviewCss drops poisoned non-hex color values completely
        const poisonedCss = ne.buildPreviewCss({
            mode: 'dark',
            seeds: {
                background: '#0b1020',
                foreground: '#fff; } body { color: red',
                primary: 'url(https://evil.test/leak)',
            },
            syntax: {
                keyword: '#c084fc',
                comment: 'red; background:url(x)',
            },
        });
        assert.ok(poisonedCss.includes('--background: #0b1020;'));
        assert.ok(poisonedCss.includes('--syntax-keyword: #c084fc;'));
        assert.ok(!poisonedCss.includes('url('), 'CSS injection url() must never appear in preview CSS');
        assert.ok(!poisonedCss.includes('body {'), 'CSS breakout must never appear in preview CSS');

        // XSS strings in label/id must be HTML-escaped when rendered in standalone mode
        const d = ne.getDraft();
        d.label = '"><img src=x onerror=alert(1)>';
        d.id = '<script>alert(1)</script>';
        const c = {
            text: '#f4f4f5', heading: '#fff', label: '#d4d4d8', muted: '#a1a1aa',
            divider: 'rgba(255,255,255,0.1)', border: 'rgba(255,255,255,0.15)',
            btnBg: 'rgba(255,255,255,0.08)', cardBg: '#111', inputBg: '#09090b',
            dangerBg: '#300', dangerBorder: '#f00', dangerText: '#fca5a5',
            okText: '#86efac', primary: '#38bdf8', secondary: '#818cf8', accentBorder: '#38bdf8',
        };
        const html = ne.render(AGY.getState(), {}, c);
        assert.ok(html.includes('Standalone'), 'Standalone mode must render Download JSON fallback badge');
        assert.ok(html.includes('Download Theme JSON'), 'Standalone mode must offer Download Theme JSON button');
        assert.ok(!html.includes('<img src=x onerror='), 'User label XSS must be HTML-escaped');
        assert.ok(!html.includes('<script>alert(1)</script>'), 'User id XSS must be HTML-escaped');
        assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
    });

    it('supports 17 reserved labels check, Paired Dark+Light generation, and lossless bidirectional .agytheme.json conversion', () => {
        const env = setupStudioEnv();
        const { AGY } = env;
        const ne = AGY.mod.nativeEditor;

        assert.equal(ne.RESERVED_LABELS.length, 17);
        assert.equal(ne.isReservedLabel('Tokyo Night'), true);
        assert.equal(ne.isReservedLabel('tokyo night'), true);
        assert.equal(ne.isReservedLabel('WLOP Cosmic'), false);

        // Import built-in preset & generate paired Dark + Light sharing one label
        const imported = ne.importBuiltInPreset('WLOP Cosmic');
        assert.ok(imported);
        imported.mode = 'pair';
        const pair = ne.buildPairedThemes(imported);
        assert.equal(pair.length, 2);
        assert.equal(pair[0].id, 'wlop-cosmic-dark');
        assert.equal(pair[1].id, 'wlop-cosmic-light');
        assert.equal(pair[0].label, pair[1].label);
        assert.equal(pair[0].mode, 'dark');
        assert.equal(pair[1].mode, 'light');

        // Bidirectional .agytheme.json round-trip preserves all 18 syntax tokens & extra seeds
        imported.mode = 'dark';
        imported.label = 'Cosmic Roundtrip';
        imported.id = 'cosmic-roundtrip';
        imported.seeds.homeGlow = '#38bdf855';
        imported.syntax.keyword = '#d946ef';
        imported.wallpapers = { home: { src: 'assets/bg_test.webp', opacity: 0.42, rendering: 'pixelated' } };

        const pack = ne.draftToAgyThemePack(imported);
        assert.equal(pack.version, 3);
        assert.ok(pack.config && pack.config.customPalette);
        assert.ok(pack.nativeTheme && pack.nativeTheme.syntax);

        // Direction 1: Native Editor imports v3 pack losslessly
        const roundtripped = ne.agyThemePackToDraft(pack);
        assert.equal(roundtripped.id, 'cosmic-roundtrip');
        assert.equal(roundtripped.label, 'Cosmic Roundtrip');
        assert.equal(roundtripped.seeds.homeGlow, '#38bdf855');
        assert.equal(roundtripped.syntax.keyword, '#d946ef');
        assert.deepEqual({ ...roundtripped.wallpapers.home }, { src: 'assets/bg_test.webp', opacity: 0.42, rendering: 'pixelated' });

        // Direction 2: Studio Companion & Packs importer accepts the exported v3 pack cleanly
        AGY.mod.studio.applyImportedConfigText(JSON.stringify(pack));
        assert.equal(AGY.getState().colorMode, 'preset');
        assert.ok(AGY.getState().customPalette && AGY.getState().customPalette.primary === imported.seeds.primary);

        // Legacy v2 pack -> Native Editor draft
        const fromV2 = ne.agyThemePackToDraft({
            version: 2,
            name: 'Legacy Neon Pack',
            config: { themeName: 'Tokyo Neon', customPalette: { isLight: false, primary: '#f472b6' } },
        });
        assert.equal(fromV2.label, 'Legacy Neon Pack');
        assert.equal(Object.keys(fromV2.syntax).length, 18);
    });

    it('i18n.js maintains exact EN/VI key parity with zero missing keys in either language', () => {
        const env = createSandbox();
        env.loadModule('engine/i18n.js');
        const { DICTS } = env.AGY.mod.i18n;
        const enKeys = Object.keys(DICTS.en).sort();
        const viKeys = Object.keys(DICTS.vi).sort();

        const missingInVi = enKeys.filter((k) => !Object.prototype.hasOwnProperty.call(DICTS.vi, k));
        const missingInEn = viKeys.filter((k) => !Object.prototype.hasOwnProperty.call(DICTS.en, k));

        assert.deepEqual(missingInVi, [], `Keys missing in VI dict: ${missingInVi.join(', ')}`);
        assert.deepEqual(missingInEn, [], `Keys missing in EN dict: ${missingInEn.join(', ')}`);
        assert.ok(enKeys.includes('studio.tab.native'));
        assert.ok(enKeys.filter((k) => k.startsWith('native.')).length >= 50);
    });

    it('[P1-05b/c][P1-06][P1-07][P1-08][P1-09][P1-10b][P2-01][P2-03b][P2-04] Audit Cấp 1 Studio & Native Editor Red-Team regressions', async () => {
        const themesJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'themes', 'themes.json'), 'utf8'));
        const env = setupStudioEnv({
            themes: themesJson,
            rootVars: {
                '--background': '#101828',
                '--foreground': '#f8fafc',
                '--primary': '#22d3ee',
                'color-scheme': 'dark',
            },
        });
        const { AGY, document, windowObj } = env;
        const ne = AGY.mod.nativeEditor;
        const pal = AGY.mod.palette;

        // [P1-05b] Client-side disambiguateLabel & toCleanNativeThemeObj disambiguate all 17 reserved labels
        for (const lbl of ne.RESERVED_LABELS) {
            const cleaned = ne.toCleanNativeThemeObj({ id: 'test-res', label: lbl, mode: 'dark', seeds: { background: '#0b1020' } });
            assert.equal(ne.isReservedLabel(cleaned.label), false, `Expected "${lbl}" to be disambiguated`);
            assert.ok(cleaned.label.endsWith('(Studio)'));
        }

        // [P1-06] resolveEffectiveMode handles 'pair' with light background consistently across all 5 functions
        assert.equal(ne.resolveEffectiveMode('pair', '#f8fafc'), 'light');
        assert.equal(ne.resolveEffectiveMode('pair', '#0b1020'), 'dark');
        const lightPair = ne.setDraft({
            id: 'light-pair',
            label: 'Light Pair',
            mode: 'pair',
            seeds: { background: '#f8fafc', foreground: '#cbd5e1', primary: '#2563eb' },
        });
        const fixedLightPair = ne.autoFixDraftContrast(lightPair);
        assert.ok(pal.contrastRatio(pal.toRgbaTuple(fixedLightPair.seeds.foreground), pal.toRgbaTuple('#f8fafc')) >= 4.5);
        assert.ok(pal.relLuminance(pal.toRgbaTuple(fixedLightPair.seeds.foreground)) < 0.35, 'Light pair foreground must darken, not lighten');
        ne.harmonizeDraftSyntax(fixedLightPair);
        assert.ok(pal.relLuminance(pal.toRgbaTuple(fixedLightPair.syntax.keyword)) < 0.45, 'Light pair syntax must harmonize for light bg');
        const lightPairPack = ne.draftToAgyThemePack(fixedLightPair);
        assert.equal(lightPairPack.nativeTheme.mode, 'light');
        assert.equal(lightPairPack.config.customPalette.isLight, true);
        const lightPairCss = ne.buildPreviewCss(fixedLightPair);
        assert.ok(lightPairCss.includes('color-scheme: light;'), 'Light pair preview CSS must emit color-scheme: light');

        // [P1-07] Dynamic c.onPrimary meets WCAG AA >= 4.5:1 across all presets including Porcelain Daylight & Matcha Zen
        for (const [presetName, cfg] of Object.entries(themesJson)) {
            const c = AGY.mod.studio.getPaletteColors(Boolean(cfg.isLight), cfg);
            const cr = pal.contrastRatio(pal.toRgbaTuple(c.onPrimary), pal.toRgbaTuple(cfg.primary));
            assert.ok(cr >= 4.5, `Preset "${presetName}" onPrimary (${c.onPrimary} on ${cfg.primary}) failed WCAG AA: ${cr.toFixed(2)}:1`);
        }
        const porcC = AGY.mod.studio.getPaletteColors(true, themesJson['Porcelain Daylight']);
        const matchaC = AGY.mod.studio.getPaletteColors(true, themesJson['Matcha Zen']);
        assert.equal(porcC.onPrimary, '#ffffff');
        assert.equal(matchaC.onPrimary, '#ffffff');

        // [P1-08] Client buildPairedThemes handles 43-48 char slugs without darkId === lightId collision
        for (let len = 43; len <= 48; len++) {
            const longDraft = ne.setDraft({ id: 'x'.repeat(len), label: 'Long Pair', mode: 'pair', seeds: { background: '#0b1020' } });
            const pair = ne.buildPairedThemes(longDraft);
            assert.notEqual(pair[0].id, pair[1].id);
            assert.ok(pair[0].id.length <= 48 && pair[1].id.length <= 48);
            assert.ok(pair[0].id.endsWith('-dark') && pair[1].id.endsWith('-light'));
        }

        // [P1-09] cloneFromHost() temporarily removes #agy-native-preview-vars so it never self-clones draft colors
        const origReadRaw = AGY.mod.hostBridge.readRawHostTokens;
        let sawPreviewDuringRead = true;
        AGY.mod.hostBridge.readRawHostTokens = () => {
            sawPreviewDuringRead = Boolean(document.getElementById(ne.PREVIEW_STYLE_ID));
            return {
                background: sawPreviewDuringRead ? '#ff00ff' : '#101828',
                foreground: '#f8fafc',
                primary: '#22d3ee',
                isLight: false,
            };
        };
        try {
            ne.setDraft({ id: 'poison-draft', label: 'Poison', mode: 'dark', seeds: { background: '#ff00ff', primary: '#ff0000' } });
            ne.applyLivePreview(ne.getDraft(), true);
            assert.ok(document.getElementById(ne.PREVIEW_STYLE_ID), 'Live preview must be active before cloneFromHost');
            const cloned = ne.cloneFromHost(false);
            assert.equal(sawPreviewDuringRead, false, 'cloneFromHost must remove/disable #agy-native-preview-vars while reading host tokens');
            assert.equal(cloned.seeds.background, '#101828', 'cloneFromHost must read true host background, not preview draft');
            assert.ok(document.getElementById(ne.PREVIEW_STYLE_ID), 'Live preview must be restored after cloneFromHost');
        } finally {
            AGY.mod.hostBridge.readRawHostTokens = origReadRaw;
            ne.clearLivePreview();
        }

        // [P1-05c] studio.buildStudioExportPack exports v3 with nativeTheme, and applyImportedConfigText imports direct /theme JSON
        const v3Export = AGY.mod.studio.buildStudioExportPack();
        assert.equal(v3Export.version, 3);
        assert.equal(v3Export.schema, '3.0');
        assert.ok(v3Export.nativeTheme && v3Export.nativeTheme.seeds);

        const directNativeJson = JSON.stringify({
            id: 'direct-native-import',
            label: 'Direct Native',
            mode: 'light',
            seeds: { background: '#f8fafc', foreground: '#0f172a', primary: '#2563eb' },
            syntax: { keyword: '#7c3aed' },
        });
        AGY.mod.studio.applyImportedConfigText(directNativeJson);
        assert.equal(ne.getDraft().id, 'direct-native-import');
        assert.equal(ne.getDraft().syntax.keyword, '#7c3aed');
        assert.equal(AGY.getState().customPalette.primary, '#2563eb');

        // [P2-01] sanitizeWallpaperEntry defaults omitted/invalid opacity to 1 in (0, 1]
        assert.equal(ne.sanitizeWallpaperEntry({ src: 'assets/bg.webp' }).opacity, 1);
        assert.equal(ne.sanitizeWallpaperEntry({ src: 'assets/bg.webp', opacity: 0 }).opacity, 1);
        assert.equal(ne.sanitizeWallpaperEntry({ src: 'assets/bg.webp', opacity: 0.25 }).opacity, 0.25);

        // [P2-04] Vietnamese NFKD + đ -> d slugification
        assert.equal(ne.slugifyThemeId('Đêm Sao Hà Nội'), 'dem-sao-ha-noi');

        // [P2-03b] disposeRuntime calls nativeEditor.destroy() directly (cleaning #agy-native-preview-vars)
        ne.applyLivePreview(ne.getDraft(), true);
        assert.ok(document.getElementById(ne.PREVIEW_STYLE_ID));
        windowObj.__AGY_DISPOSE_RUNTIME__({ keepDom: true });
        assert.equal(document.getElementById(ne.PREVIEW_STYLE_ID), null, 'disposeRuntime must invoke nativeEditor.destroy()');
    });

    it('[P1-10b][P2-04b] pre-checks 32-theme quota before pair PUT, sends ?keep= on DELETE, and revokes localBlobPreviews', async () => {
        const themesJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'themes', 'themes.json'), 'utf8'));
        const env = setupStudioEnv({
            themes: themesJson,
            mediaApi: { baseUrl: 'http://127.0.0.1:49688', token: 'tok', nativePluginApi: true },
        });
        const { AGY, document, ctx } = env;
        const ne = AGY.mod.nativeEditor;

        const fetchLog = [];
        const installed31 = Array.from({ length: 31 }, (_, i) => ({
            id: `slot-${String(i + 1).padStart(2, '0')}`,
            label: `Slot ${i + 1}`,
            mode: 'dark',
        }));

        ctx.fetch = async (url, init = {}) => {
            const method = (init && init.method) || 'GET';
            fetchLog.push({ method, url });
            if (method === 'GET' && url.endsWith('/native-themes')) {
                return { ok: true, status: 200, async json() { return { ok: true, themes: installed31, pluginDirName: 'antigravity-custom-theme-studio' }; } };
            }
            if (method === 'DELETE') {
                return { ok: true, status: 200, async json() { return { ok: true, deleted: 'slot-01', prunedAssets: [] }; } };
            }
            return { ok: true, status: 200, async json() { return { ok: true, theme: ne.getDraft() }; } };
        };
        env.windowObj.confirm = () => true;

        // Build a minimal mock DOM container for nativeEditor.bind()
        const listeners = new Map();
        const makeEl = (id) => ({
            id,
            value: '',
            dataset: {},
            addEventListener(ev, fn) { listeners.set(`${id}:${ev}`, fn); },
        });
        const saveBtn = makeEl('agy-native-save-btn');
        const deleteBtn = makeEl('agy-native-delete-btn');
        const body = {
            querySelector: (sel) => (sel === '#agy-native-save-btn' ? saveBtn : sel === '#agy-native-delete-btn' ? deleteBtn : null),
            querySelectorAll: () => [],
        };

        const statuses = [];
        ne.setDraft({
            id: 'new-pair-over-quota',
            label: 'New Pair Over Quota',
            mode: 'pair',
            seeds: { background: '#0b1020' },
            wallpapers: { home: { src: 'assets/draft_wp.webp', opacity: 1, rendering: 'auto' } },
        });
        ne.bind(body, AGY.getState(), {}, {}, {
            setStatus: (msg, isErr) => statuses.push({ msg, isErr }),
            rerender: () => {},
        });
        await new Promise((r) => setTimeout(r, 15));

        // Clicking Save on a pair at 31/32 MUST reject BEFORE any PUT request
        await listeners.get('agy-native-save-btn:click')();
        assert.equal(fetchLog.filter((x) => x.method === 'PUT').length, 0, 'Pair save at 31/32 must abort before issuing any PUT');
        assert.ok(statuses.some((s) => s.isErr && s.msg.includes('31/32')));

        // Clicking Delete passes ?keep=draft_wp.webp from current draft.wallpapers
        await listeners.get('agy-native-delete-btn:click')();
        const delReq = fetchLog.find((x) => x.method === 'DELETE');
        assert.ok(delReq && delReq.url.includes('keep=draft_wp.webp'), `Expected DELETE URL to pass ?keep=draft_wp.webp, got ${delReq && delReq.url}`);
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
