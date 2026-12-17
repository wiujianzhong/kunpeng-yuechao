// 教程仅在主动打开后执行。每次翻页只请求当前页配图。
(() => {
    const slides = [
        {
            title: '从现场照片开始', image: '01-add', alt: '首页的添加照片和导入PPT入口',
            body: '做新报告，点「添加照片」，从相册选取现场照片。按巡检顺序选，照片会按顺序排进报告。',
            tip: '手上已经有报告？直接点旁边的「导入PPT」。'
        },
        {
            title: '写清问题发生在哪儿', image: '02-edit', alt: '填写问题描述和一次添加两页的操作示例',
            body: '在工序栏填上工序或分厂名称，在照片下写明位置和问题。拆分时，这里的名称可用作工序名。',
            tip: '需要多页时，在加页横条右侧输入数量。例如输入 10，再点「添加 10 页」。'
        },
        {
            title: '收到报告，选对导入方式', image: '03-import', alt: '导入PPT后的整改与继续编辑两个选项',
            body: '选「整改」可查看原问题、补整改后的照片和说明。需要修改原照片、小标题或文字时，选「继续编辑」。',
            tip: '当前已有内容时，会先检查新 PPT。点「确认清除并导入」才会替换当前工作；要留一份，请先导出。'
        },
        {
            title: '生成后，点「保存PPT」', image: '04-save', alt: '报告生成后显示的保存PPT按钮',
            body: '点「一键生成PPT」，确认文件名后点「开始生成」。广告显示满 5 秒、文件准备好后，再点「保存PPT」。',
            tip: '苹果可在「文件」App 的下载位置查找；安卓可在当前浏览器的下载记录里查找。保存的是 .pptx 文件。'
        },
        {
            title: '按工序分发，再收回汇总', image: '05-tools', alt: '原第5页从左右照片之间分开，第9张留在第1组，第10张和第11张接入第2组',
            body: '在「更多 → 高级功能」选择总报告。点缩略图可放大。标出每组最后一页或最后一张照片，再确认各组的工序名。',
            tip: '汇总时再选同一份原始总报告，然后添加各工序交回的整改 PPT。'
        },
        {
            title: '进车间前，先看离线状态', image: '06-offline', alt: '照片编辑区下方的草稿保存与可离线使用状态',
            body: '第一次使用先联网打开。看到「可离线使用」后，可用同一浏览器、同一入口断网重开并继续制作。',
            tip: '离开前留意草稿是否已保存。更换手机或浏览器前，先把重要报告导出到本地。'
        }
    ];
    if (document.getElementById('layout-bar')) {
        slides[0].body = '在「资料导入」选择每页 1、2 或 3 个问题，默认 2 个。点「添加照片」可按顺序批量排图。';
        slides[0].tip = '想只改一页，点页码旁的「本页」按钮。多出来的图文会顺延，调整后可以撤销。';
        slides[1].body = '在小标题里填工序或分厂。新报告默认用第一个填好的小标题和日期命名。每张照片下方可以直接写说明。';
        slides[1].tip = '点照片查看原图，再点任意位置返回。图下点「编辑」可标注，点「清除」只移除这张照片。';
        slides[5].tip = '联网后，点「更多 → 强制刷新」可保存草稿并重新打开最新版。更换设备或浏览器前，请先导出重要报告。';
        slides[2].body = '选「整改」后，每个问题单独一页。左边看原问题，右边补整改照片和说明。要修改原报告，请选「继续编辑」。';
    }
    const faqIndex = slides.length;
    const total = faqIndex + 1;
    const dialog = document.getElementById('ppt-guide-dialog');
    const panel = document.getElementById('ppt-guide-content');
    const styles = document.createElement('style');
    styles.textContent = `
        #ppt-guide-sheet { flex:1;min-height:0;overflow-y:auto;overflow-wrap:anywhere;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;padding:clamp(14px,3vw,24px); }
        #ppt-guide-sheet h3 {margin:0 0 8px;color:#1b3224;font-size:clamp(21px,4vw,29px);font-weight:700;line-height:1.25;}
        #ppt-guide-sheet p {margin:0;font-size:16px;line-height:1.55;}
        #ppt-guide-sheet figure {margin:14px 0;padding:8px;border:1px solid #cad8cf;border-radius:10px;background:#f7f9f8;text-align:center;}
        #ppt-guide-img {display:block;margin:auto;max-width:100%;width:auto;max-height:clamp(124px,33vh,224px);object-fit:contain;}
        #ppt-guide-sheet .ppt-guide-tip {border-inline-start:3px solid var(--guide-accent);padding:3px 0 3px 10px;color:#415348;font-size:14px;}
        #ppt-guide-sheet figcaption {color:#46574c;font-size:14px;}
        #ppt-guide-sheet .ppt-guide-question {margin:14px 0 3px;font-size:17px;font-weight:650;color:var(--guide-accent);}
        #ppt-guide-sheet .ppt-guide-path {display:flex;align-items:baseline;gap:5px 7px;flex-wrap:wrap;margin:7px 0;padding:7px 10px;background:var(--guide-tint);border-radius:6px;color:#2b4634;font-size:14px;}
        #ppt-guide-sheet .ppt-guide-path strong {font-weight:650;}
        #ppt-guide-nav {display:flex;align-items:center;gap:6px;flex:none;padding:9px 14px;border-top:1px solid #d9e2dc;}
        #ppt-guide-nav button {min-height:42px;padding:6px 10px;white-space:nowrap;font-size:14px;}
        #ppt-guide-nav button:disabled {opacity:.45;cursor:default;}
        #ppt-guide-nav #ppt-guide-next {color:#fff;background:var(--guide-accent);border-color:var(--guide-accent);}
        #ppt-guide-page {margin-inline-end:auto;white-space:nowrap;color:#526157;font-size:14px;font-variant-numeric:tabular-nums;}
        @media(max-width:360px){#ppt-guide-nav{padding:7px;gap:4px;}#ppt-guide-nav button{padding:5px 7px;}}
        @media(max-height:440px) and (orientation:landscape){#ppt-guide-dialog .ppt-guide-bar{padding:3px 12px;}#ppt-guide-nav{padding:4px 10px;}#ppt-guide-sheet{padding:12px 16px;}}
    `;
    document.head.append(styles);
    let page = 0;
    let returnPage = 0;

    function textElement(tag, value, className) {
        const element = document.createElement(tag);
        element.textContent = value;
        if (className) element.className = className;
        return element;
    }

    function route(label, steps) {
        const path = textElement('p', '', 'ppt-guide-path');
        path.append(textElement('strong', label), textElement('span', steps));
        return path;
    }

    function showPage(index) {
        page = Math.min(Math.max(index, 0), faqIndex);
        const sheet = panel.querySelector('#ppt-guide-sheet');
        const prev = panel.querySelector('#ppt-guide-prev');
        const next = panel.querySelector('#ppt-guide-next');
        const faq = panel.querySelector('#ppt-guide-faq');
        const number = panel.querySelector('#ppt-guide-page');
        sheet.replaceChildren();
        prev.disabled = page === 0;
        next.textContent = page === faqIndex ? '完成' : '下一页';
        faq.textContent = page === faqIndex ? '返回图解' : '常见问题';
        number.textContent = (page + 1) + ' / ' + total;
        number.setAttribute('aria-label', '第 ' + (page + 1) + ' 页，共 ' + total + ' 页');
        if (page < faqIndex) {
            const slide = slides[page];
            sheet.append(textElement('h3', slide.title), textElement('p', slide.body));
            const figure = document.createElement('figure');
            const image = new Image();
            image.id = 'ppt-guide-img';
            image.alt = slide.alt;
            image.decoding = 'async';
            image.addEventListener('error', () => {
                figure.replaceChildren(textElement('figcaption', '当前配图未能加载，可按本页文字操作。'));
            }, { once: true });
            image.src = './vendor/ppt-guide/' + slide.image + '.webp' + (slide.image === '05-tools' ? '?v=12' : '');
            figure.append(image);
            sheet.append(figure, textElement('p', slide.tip, 'ppt-guide-tip'));
        } else {
            const build = document.getElementById('app-build')?.textContent.trim();
            sheet.append(
                textElement('h3', '常见问题'),
                textElement('h4', '加照片时闪退，怎么办？', 'ppt-guide-question'),
                textElement('p', '用原浏览器重开原链接，查看草稿。能打开时先导出现有报告。大图、长视频容易占满手机内存，建议分批少量添加。旧浏览器也可能引起闪退，请检查更新。'),
                route('iPhone 更新 Safari', '设置 → 通用 → 软件更新'),
                route('仍然闪退', '更多 → 下载闪退排查记录'),
                textElement('h4', 'iPhone 还显示旧版网页，怎么更新？', 'ppt-guide-question'),
                textElement('p', '确认草稿已保存，重要报告先导出。联网打开原链接等几秒，关闭本工具的所有标签页（包括当前页）和从主屏幕打开的工具窗口，再从原入口打开。请保留网站数据，以免丢失草稿。'),
                route('核对网页版本', '更多 → 底部版本号' + (build ? '（当前网页版本 ' + build + '）' : ''))
            );
        }
        sheet.scrollTop = 0;
    }

    function handleKey(event) {
        if (!dialog.hasAttribute('open') || !panel.querySelector('#ppt-guide-sheet')) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            event.stopPropagation();
            showPage(page + (event.key === 'ArrowRight' ? 1 : -1));
        }
    }
    dialog.addEventListener('keydown', handleKey);

    function open() {
        panel.innerHTML = `
            <section id="ppt-guide-sheet" aria-label="当前教程页" tabindex="0"></section>
            <nav id="ppt-guide-nav" aria-label="图解翻页">
                <span id="ppt-guide-page" role="status" aria-live="polite"></span>
                <button id="ppt-guide-faq" type="button">常见问题</button>
                <button id="ppt-guide-prev" type="button">上一页</button>
                <button id="ppt-guide-next" type="button">下一页</button>
            </nav>`;
        returnPage = 0;
        panel.querySelector('#ppt-guide-prev').onclick = () => showPage(page - 1);
        panel.querySelector('#ppt-guide-next').onclick = () => {
            if (page === faqIndex) dialog.querySelector('#ppt-guide-close').click();
            else showPage(page + 1);
        };
        panel.querySelector('#ppt-guide-faq').onclick = () => {
            if (page === faqIndex) showPage(returnPage);
            else { returnPage = page; showPage(faqIndex); }
        };
        const sheet = panel.querySelector('#ppt-guide-sheet');
        let start;
        sheet.addEventListener('touchstart', event => {
            start = event.touches.length === 1 ? event.changedTouches[0] : null;
        }, {passive:true});
        sheet.addEventListener('touchcancel', () => {start = null;}, {passive:true});
        sheet.addEventListener('touchend', event => {
            if (!start || event.touches.length) {start = null;return;}
            const end = event.changedTouches[0];
            const dx = end.clientX - start.clientX;
            const dy = end.clientY - start.clientY;
            start = null;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) showPage(page + (dx < 0 ? 1 : -1));
        }, {passive:true});
        showPage(0);
    }

    window.pptGuide = {open};
})();
