'use strict';

/**
 * Shared Single Source of Truth (SSOT) for Antigravity CDP target URL filtering
 * and read-only Electron workbench verification.
 */

const FILE_WORKBENCH_PATH_RE = /(?:^|\/)(?:workbench|launchpad)(?:[./-]|$)/i;

function isCandidateTargetUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed) return false;

    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch (_) {
        return false;
    }

    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:') {
        const host = parsed.hostname.toLowerCase();
        const isLoopbackIp = host === '127.0.0.1' || host === '[::1]' || host === '::1';
        if (!isLoopbackIp) return false;

        if (options && options.mediaServerPort !== undefined && options.mediaServerPort !== null) {
            const mediaPort = Number(options.mediaServerPort);
            if (Number.isFinite(mediaPort) && mediaPort > 0) {
                const urlPort = parsed.port
                    ? Number(parsed.port)
                    : (protocol === 'https:' ? 443 : 80);
                if (urlPort === mediaPort) return false;
            }
        }
        return true;
    }

    if (protocol === 'vscode-file:' || protocol === 'file:') {
        return FILE_WORKBENCH_PATH_RE.test(parsed.pathname || '');
    }

    return false;
}

function filterCandidateTargets(targets, options = {}) {
    if (!Array.isArray(targets)) return [];
    return targets.filter((t) =>
        Boolean(
            t &&
            t.type === 'page' &&
            t.webSocketDebuggerUrl &&
            isCandidateTargetUrl(t.url, options)
        )
    );
}

const WORKBENCH_VERIFY_EXPR = `(() => {
    const en = window.electronNative;
    const hasNative = Boolean(en && typeof en === 'object' && Object.isFrozen(en));
    if (!hasNative) return { ok: false, reason: 'no_electron_native', origin: location.origin };
    const hasOverlayApi = typeof en.setTitleBarOverlay === 'function';
    const hasShell = Boolean(document.querySelector('.agy-shell'));
    return { ok: hasOverlayApi || hasShell, origin: location.origin };
})()`;

module.exports = {
    isCandidateTargetUrl,
    filterCandidateTargets,
    WORKBENCH_VERIFY_EXPR,
};
