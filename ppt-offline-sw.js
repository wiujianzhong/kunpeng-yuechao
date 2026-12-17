const app = new URL(self.location.href).searchParams.get('app');
const isJiaxin = app === 'jiaxin';
const entry = new URL(self.registration.scope);
const directory = new URL('./', entry);
const brandFiles = isJiaxin
    ? ['favicon.svg', 'jiaxin-ppt-web/brand.jpg', 'jiaxin-ppt-web/company-cover.js']
    : ['texhong-logo-transparent.png', 'texhong-cover.jpg', 'texhong-header.jpg'];
const brandDir = isJiaxin ? 'jiaxin-ppt-web' : 'texhong-ppt-web';
const rootEntry = entry.pathname.endsWith('/');
const cachePrefix = 'xiaowu-ppt:' + app + ':' + entry.pathname + ':';
const build = isJiaxin ? '2026.12.18 R13.3.1' : '2026.12.05 R12.1';
const cacheName = cachePrefix + build.replace(' ', '-');

if (isJiaxin) {
    for (const resource of ['layout.js','layout.css','mobile-view.js','mobile-view.css','preview.js']) {
        brandFiles.push(brandDir + '/' + resource + '?v=13.3');
    }
}
const files = [
    'vendor/tailwindcss-cdn.js', 'vendor/ppt-components.js?v=12.1',
    'vendor/ppt-process-meta.js?v=11', 'vendor/ppt-process-codec.js?v=12.1', 'vendor/ppt-process-ui.js?v=12.1',
    'vendor/ppt-slide-preview.js?v=12',
    'vendor/pptxgen.bundle.js?v=3.12.0-r9.1', 'vendor/jszip.min.js', 'vendor/pinyin-pro.js?v=3.18.6',
    'vendor/ppt-welcome.js?v=11.1.1', 'vendor/ppt-video-poster.js', 'vendor/ppt-import-workspace.js?v=11',
    isJiaxin ? 'vendor/ppt-offline.js?v=13.3' : 'vendor/ppt-offline.js?v=10.3', 'vendor/ppt-artwork-signatures.png', 'vendor/ppt-studio-ad.js?v=10.2',
    brandDir + (rootEntry ? '/site.webmanifest' : '/pages.webmanifest'),
    brandDir + '/icon-192.png', brandDir + '/icon-512.png', ...brandFiles
].map(path => isJiaxin && /^vendor\/ppt-(components|process-meta|process-codec|process-ui|import-workspace)\.js/.test(path)
    ? path.split('?')[0] + '?v=13.3' : path);
const ads = ['01-shift-reports.webp', '02-spare-part.webp', '03-team-training.webp']
    .map(name => 'vendor/studio-ads/' + name);
const fileUrl = path => new URL(path, directory).href;
const resources = new Set([...files, ...ads].map(fileUrl));
// 图解只缓存用户实际打开的页面和配图，不占用首页或离线安装的网络。
const guideFiles = new Set([
    isJiaxin ? 'vendor/ppt-guide.js?v=13.3' : 'vendor/ppt-guide.js?v=12', 'vendor/ppt-guide/05-tools.webp?v=12',
    ...['01-add','02-edit','03-import','04-save','06-offline'].map(name => 'vendor/ppt-guide/' + name + '.webp')
].map(fileUrl));
const preload = url => new Request(url, { cache: 'no-cache', priority: 'low' });

async function cacheJiaxinFiles(cache) {
    // 同步期间若首页与脚本不是同一版，继续使用上次完整的离线包。
    const response = await fetch(preload(entry.href));
    if (!response.ok || !(await response.clone().text()).includes('id="app-build">' + build + '<')) {
        throw new Error('首页与离线包版本不一致');
    }
    await cache.addAll(files.map(fileUrl).map(preload));
    await cache.put(entry.href, response);
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(cacheName);
        // 全部核心资源取回后缓存才生效，中断时保留上一版。
        if (!isJiaxin) {
            await cache.addAll([entry.href, ...files.map(fileUrl)].map(preload));
            return;
        }
        await cacheJiaxinFiles(cache);
        // 桌面图标和浏览器可能长期共存，不要求先关掉全部旧页面。
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
            .map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

// 轮播支持本地文字；后台补齐图片，不让广告服务器拖慢离线就绪。
self.addEventListener('message', event => {
    if (isJiaxin && event.data === 'refresh-ppt-files' && event.ports[0]) {
        const port = event.ports[0];
        event.waitUntil(caches.open(cacheName).then(cacheJiaxinFiles)
            .then(() => port.postMessage(true), () => port.postMessage(false)));
        return;
    }
    if (event.data !== 'prepare-ppt-ad-images') return;
    event.waitUntil((async () => {
        const cache = await caches.open(cacheName);
        await Promise.all(ads.map(async path => {
            const url = fileUrl(path);
            if (!await cache.match(url)) await cache.add(preload(url)).catch(() => {});
        }));
    })());
});

// 仅在用户打开或刷新时取新首页。弱网、断网或错误页均回退到上次完整安装的版本。
async function openReport(request) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(request, { cache: 'no-store', signal: controller.signal });
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) return response;
    } catch (_) {
        // 离线启动同样要能恢复本机草稿。
    } finally {
        clearTimeout(timeout);
    }
    return await caches.match(entry.href, { cacheName }) || Response.error();
}

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== entry.origin) return;
    let key = url.href;
    if (request.mode === 'navigate') {
        if (url.pathname !== entry.pathname && !(rootEntry && url.pathname === entry.pathname + 'index.html')) return;
        if (isJiaxin) {
            event.respondWith(openReport(request));
            return;
        }
        key = entry.href;
    } else if (guideFiles.has(key)) {
        event.respondWith((async () => {
            const cached = await caches.match(request, { cacheName });
            if (cached) return cached;
            const response = await fetch(request);
            if (response.ok) {
                const copy = response.clone();
                event.waitUntil(caches.open(cacheName).then(cache => cache.put(request, copy)).catch(() => {}));
            }
            return response;
        })());
        return;
    } else if (!resources.has(key)) {
        return;
    }
    event.respondWith(caches.match(key, { cacheName }).then(cached => cached || fetch(request)));
});
