(() => {
    const script = document.currentScript;
    const app = script.dataset.app;
    const jiaxin = app === 'jiaxin';
    const repair = script.hasAttribute('data-repair');
    const file = jiaxin ? 'caresun-ppt-tool.html' : 'texhong-ppt-tool.html';
    const base = new URL(repair ? '../' : './', location.href);
    const pages = repair ? base.pathname !== '/' : location.pathname.endsWith('/' + file);
    const scope = new URL(pages ? file : './', base).href;
    const supported = window.isSecureContext && 'serviceWorker' in navigator;
    const status = document.getElementById('ppt-offline-status');
    const button = document.getElementById('check-ppt-update');
    const current = document.getElementById('app-build')?.textContent.trim();
    function show(message) {
        status.textContent = message;
        status.hidden = false;
    }

    // 版本化脚本地址避免旧 CDN 副本。更新期间不刷新其他正在填写的窗口。
    async function register(version) {
        const url = new URL('ppt-offline-sw.js?app=' + app, base);
        if (jiaxin) url.searchParams.set('v', version.replace(' ', '-'));
        const registration = await navigator.serviceWorker.register(url.href, { scope, updateViaCache: 'none' });
        const worker = registration.installing || registration.waiting || registration.active;
        if (!worker || worker.scriptURL !== url.href) throw new Error('离线版本未就绪');
        if (worker.state === 'activated') return worker;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                worker.removeEventListener('statechange', done);
                reject(new Error('等待离线资源超时'));
            }, 90000);
            function done() {
                if (worker.state !== 'activated' && worker.state !== 'redundant') return;
                worker.removeEventListener('statechange', done);
                clearTimeout(timer);
                if (worker.state === 'activated') resolve(worker);
                else reject(new Error('离线更新未完成'));
            }
            worker.addEventListener('statechange', done);
            done();
        });
    }

    async function prepare() {
        try {
            await register(current);
            show('可离线使用');
        } catch {
            const registration = await navigator.serviceWorker.getRegistration(scope).catch(() => null);
            if (!registration?.active) show('离线资源未就绪，联网后重试');
        }
    }

    // 普通 fetch 不属于导航，旧离线程序不会把它改成旧首页。独立更新页也走同一个入口。
    async function check() {
        button.disabled = true;
        button.textContent = '正在检查…';
        try {
            const url = new URL(scope);
            url.searchParams.set('check', Date.now());
            const response = await fetch(url, { cache: 'no-store' });
            if (!response.ok) throw new Error('版本查询失败');
            const html = await response.text();
            const latest = html.match(/id="app-build">([0-9.]+ R[0-9.]+)</)?.[1];
            if (!latest) throw new Error('没有版本号');
            if (latest === current) {
                alert('当前已是最新版 ' + current);
                return;
            }
            if (repair) show('正在准备 ' + latest + '，完成后自动打开。');
            button.textContent = '正在更新…';
            if (supported) await register(latest);
            if (repair) {
                const target = new URL(scope);
                target.searchParams.set('v', latest.replace(' ', '-'));
                location.replace(target.href);
            } else {
                show('新版已就绪，刷新后使用 ' + latest);
                alert('新版 ' + latest + ' 已就绪。请在草稿保存后刷新页面。');
            }
        } catch {
            const message = '暂时无法更新，请检查网络后重试。已保存的草稿不受影响。';
            if (repair) show(message);
            else alert(message);
        } finally {
            button.disabled = false;
            button.textContent = repair ? '重试' : '检查更新';
        }
    }
    if (repair) {
        check();
        return;
    }
    if (jiaxin && button && /^https?:$/.test(location.protocol)) {
        button.hidden = false;
        button.addEventListener('click', check);
    }
    if (!supported) return;
    navigator.serviceWorker.ready.then(registration => {
        if (registration.scope !== scope) return;
        show('可离线使用');
        registration.active.postMessage('prepare-ppt-ad-images');
    });
    if ('requestIdleCallback' in window) window.requestIdleCallback(prepare, { timeout: 2500 });
    else setTimeout(prepare, 0);
    window.addEventListener('online', prepare);
})();
