const pptComponents = (() => {
    const jiaxin13 = Boolean(document.getElementById('layout-bar'));
    const sources = {
        zip:     ['./vendor/jszip.min.js', 'JSZip', 'PPT 解析'],
        export:  ['./vendor/pptxgen.bundle.js?v=3.12.0-r9.1', 'PptxGenJS', 'PPT 生成'],
        processMeta: ['./vendor/ppt-process-meta.js?v=' + (jiaxin13 ? '13.1' : '11'), 'pptProcessMeta', '工序标记'],
        processCodec: ['./vendor/ppt-process-codec.js?v=' + (jiaxin13 ? '13.1' : '12.1'), 'pptProcessCodec', '工序文件'],
        processPreview: ['./vendor/ppt-slide-preview.js?v=12', 'pptSlidePreview', 'PPT 原页预览'],
        guide: ['./vendor/ppt-guide.js?v=' + (jiaxin13 ? '13.1' : '12'), 'pptGuide', '使用图解'],
        processUI: ['./vendor/ppt-process-ui.js?v=' + (jiaxin13 ? '13.1' : '12.1'), 'pptProcessUI', '工序工具箱'],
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

// 普通编辑不加载工序工具箱；菜单和已有直达链接共用同一入口。
(() => {
    const menu = document.getElementById('tool-more');
    const entry = document.getElementById('open-process-tools');
    let opening = false;
    async function open() {
        if (opening) return;
        opening = true;
        if (entry) entry.disabled = true;
        try {
            await pptComponents.load('processUI');
            if (menu.open) {
                menu.open = false;
                menu.querySelector('summary').focus({preventScroll: true});
            }
            window.pptProcessUI.open();
        } catch (error) { alert(error.message); }
        finally {
            opening = false;
            if (entry) entry.disabled = false;
        }
    }
    entry?.addEventListener('click', open);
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
