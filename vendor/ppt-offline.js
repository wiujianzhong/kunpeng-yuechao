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

    // 同版本也重新取回离线文件。缓存由服务线程整批替换，断网时继续使用原文件。
    function refreshFiles(worker) {
        return new Promise((resolve, reject) => {
            const channel = new MessageChannel();
            function finish(ok) {
                clearTimeout(timer);
                channel.port1.close();
                if (ok) resolve();
                else reject(new Error('资源刷新失败'));
            }
            const timer = setTimeout(() => finish(false), 90000);
            channel.port1.onmessage = event => finish(event.data === true);
            worker.postMessage('refresh-ppt-files', [channel.port2]);
        });
    }

    async function canRefresh(commit) {
        if (repair || await window.preparePPTRefresh?.(commit)) return true;
        alert('有内容尚未保存，已暂停刷新。请等草稿保存成功或先生成 PPT 备份。');
        return false;
    }

    // 普通 fetch 不属于导航，旧离线程序不会把它改成旧首页。独立更新页也走同一个入口。
    async function check() {
        if (button.disabled) return;
        button.disabled = true;
        button.textContent = '正在检查…';
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        try {
            if (!await canRefresh(false)) return;
            const url = new URL(scope);
            url.searchParams.set('check', Date.now());
            const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
            if (!response.ok) throw new Error('版本查询失败');
            const html = await response.text();
            clearTimeout(timeout);
            const latest = html.match(/id="app-build">([0-9.]+ R[0-9.]+)</)?.[1];
            if (!latest) throw new Error('没有版本号');
            if (repair) show('正在准备 ' + latest + '，完成后自动打开。');
            button.textContent = '正在刷新…';
            if (supported) {
                const worker = await register(latest);
                if (!repair && latest === current) await refreshFiles(worker);
            }
            // 网络请求期间仍可以编辑，因此在离开页面前再确认一次草稿。
            if (!await canRefresh(true)) return;
            const target = new URL(repair ? scope : location.href);
            target.searchParams.set('v', latest.replace(' ', '-'));
            if (target.href === location.href) location.reload();
            else location.replace(target.href);
        } catch {
            const message = '暂时无法更新，请检查网络后重试。已保存的草稿不受影响。';
            if (repair) show(message);
            else alert(message);
        } finally {
            clearTimeout(timeout);
            button.disabled = false;
            button.textContent = repair ? '重试' : '强制刷新';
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
