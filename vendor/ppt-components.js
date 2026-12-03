const pptComponents = (() => {
    const sources = {
        zip:     ['./vendor/jszip.min.js', 'JSZip', 'PPT 解析'],
        export:  ['./vendor/pptxgen.bundle.js?v=3.12.0-r9.1', 'PptxGenJS', 'PPT 生成'],
        processMeta: ['./vendor/ppt-process-meta.js?v=11', 'pptProcessMeta', '工序标记'],
        processCodec: ['./vendor/ppt-process-codec.js?v=11', 'pptProcessCodec', '工序文件'],
        processUI: ['./vendor/ppt-process-ui.js?v=11', 'pptProcessUI', '工序工具箱'],
        pinyin:  ['./vendor/pinyin-pro.js?v=3.18.6', 'pinyinPro', '拼音']
    };
    const pending = new Map();

    function load(name) {
        const [url, globalName, label] = sources[name];
        if (window[globalName]) return Promise.resolve();
        if (pending.has(name)) return pending.get(name);
        const request = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            const failed = () => reject(new Error(label + '组件未能加载，请联网后重试。'));
            script.onerror = failed;
            script.onload = () => {
                if (!window[globalName]) return failed();
                if (name === 'pinyin') window.pinyinPro.customPinyin?.({ '得培训': 'děi péi xùn' });
                resolve();
            };
            document.head.appendChild(script);
        }).finally(() => pending.delete(name));
        pending.set(name, request);
        return request;
    }

    return { load };
})();

// 管理员长按「更多」的页脚。日常编辑不会载入工序管理界面。
(() => {
    const entry = document.querySelector('#tool-more footer');
    if (!entry) return;
    let timer;
    let start;
    let opening = false;
    function cancel() { clearTimeout(timer); start = null; }
    async function open() {
        cancel();
        if (opening) return;
        opening = true;
        try {
            await pptComponents.load('processUI');
            window.pptProcessUI.open();
        } catch (error) { alert(error.message); }
        finally { opening = false; }
    }
    entry.tabIndex = 0;
    entry.style.userSelect = 'none';
    entry.style.webkitUserSelect = 'none';
    entry.style.webkitTouchCallout = 'none';
    entry.addEventListener('pointerdown', event => {
        cancel();
        if (!event.isPrimary || event.button !== 0) return;
        start = { x: event.clientX, y: event.clientY };
        timer = setTimeout(() => {
            // 弹窗出现时手指可能尚未松开。只拦截这次长按派生的点击。
            function disarm() {
                window.removeEventListener('click', consume, true);
                window.removeEventListener('pointerdown', disarm, true);
                window.removeEventListener('keydown', disarm, true);
            }
            function consume(click) {
                disarm();
                click.preventDefault();
                click.stopImmediatePropagation();
            }
            window.addEventListener('click', consume, true);
            window.addEventListener('pointerdown', disarm, true);
            window.addEventListener('keydown', disarm, true);
            open();
        }, 700);
    });
    entry.addEventListener('pointermove', event => {
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancel();
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) entry.addEventListener(type, cancel);
    entry.addEventListener('contextmenu', event => event.preventDefault());
    entry.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
    if (new URLSearchParams(location.search).get('process-tools') === '1') {
        document.addEventListener('DOMContentLoaded', () => {
            const intro = document.getElementById('ppt-welcome');
            if (intro?.hasAttribute('open')) {
                if (typeof intro.close === 'function') intro.addEventListener('close', open, { once: true });
                else document.getElementById('ppt-welcome-start')?.addEventListener('click', open, { once: true });
            } else open();
        }, { once: true });
    }
})();
