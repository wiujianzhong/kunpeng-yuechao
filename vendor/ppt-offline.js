(() => {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    const app = document.currentScript.dataset.app;
    const file = app === 'jiaxin' ? 'caresun-ppt-tool.html' : 'texhong-ppt-tool.html';
    const scope = new URL(location.pathname.endsWith('/' + file) ? file : './', location.href).href;
    const status = document.getElementById('ppt-offline-status');
    function show(message) {
        status.textContent = message;
        status.hidden = false;
    }
    navigator.serviceWorker.ready.then(registration => {
        if (registration.scope !== scope) return;
        show('可离线使用');
        registration.active.postMessage('prepare-ppt-ad-images');
    });
    async function prepare() {
        try {
            const registration = await navigator.serviceWorker.register('./ppt-offline-sw.js?app=' + app, {
                scope, updateViaCache: 'none'
            });
            const worker = registration.installing;
            if (worker) worker.addEventListener('statechange', () => {
                if (worker.state === 'redundant' && !registration.active) show('离线资源未就绪，联网后重试');
            });
        } catch {
            const registration = await navigator.serviceWorker.getRegistration(scope).catch(() => null);
            if (!registration?.active) show('离线资源未就绪，联网后重试');
        }
    }
    if ('requestIdleCallback' in window) window.requestIdleCallback(prepare, { timeout: 2500 });
    else setTimeout(prepare, 0);
    window.addEventListener('online', prepare);
})();
