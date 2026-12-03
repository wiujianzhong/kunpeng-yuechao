const pptComponents = (() => {
    const sources = {
        zip:     ['./vendor/jszip.min.js', 'JSZip', 'PPT 解析'],
        export:  ['./vendor/pptxgen.bundle.js?v=3.12.0-r9.1', 'PptxGenJS', 'PPT 生成'],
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
