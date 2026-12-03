(() => {
    const brand = document.currentScript.dataset.brand;
    const company = document.querySelector('.workspace-owner').textContent.trim();
    const more = document.querySelector('#tool-more');
    const key = 'ppt-welcome-seen-v1-' + brand;
    const accent = brand === 'texhong' ? '#965017' : '#246347';
    const tint = brand === 'texhong' ? '#fbf2e8' : '#eaf3ed';

    const style = document.createElement('style');
    style.textContent = `
        #ppt-welcome {
            position: fixed; inset: 0; margin: auto; box-sizing: border-box;
            width: calc(100% - 32px); max-width: 420px; height: fit-content;
            max-height: calc(100% - 32px); overflow: auto;
            padding: clamp(20px, 5vw, 32px); color: #1f2926; background: #fff;
            border: 0; border-top: 5px solid ${accent}; border-radius: 16px;
            box-shadow: 0 18px 64px rgba(14, 31, 24, .22); text-align: left;
            font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        #ppt-welcome:not([open]) { display: none; }
        #ppt-welcome::backdrop { background: rgba(22, 32, 28, .55); }
        #ppt-welcome.ppt-welcome-fallback { z-index: 2147483647; box-shadow: 0 0 0 100vmax rgba(22,32,28,.55); }
        #ppt-welcome .ppt-welcome-brand { display: flex; align-items: center; gap: 10px; color: ${accent}; font-size: 14px; font-weight: 650; }
        #ppt-welcome .ppt-welcome-brand img { height: 31px; width: auto; max-width: 100px; object-fit: contain; }
        #ppt-welcome h2 { margin: 17px 0 5px; color: #17261f; font-size: clamp(22px, 5vw, 27px); line-height: 1.35; font-weight: 750; }
        #ppt-welcome p { margin: 0; color: #515d57; font-size: 15px; line-height: 1.65; }
        #ppt-welcome ul { display: grid; gap: 8px; margin: 17px 0 20px; padding: 13px 15px; list-style: none; color: #293d32; background: ${tint}; border-radius: 9px; font-size: 14px; line-height: 1.55; }
        #ppt-welcome li { display: flex; gap: 9px; }
        #ppt-welcome li::before { content: "✓"; color: ${accent}; font-weight: bold; }
        #ppt-welcome-start { width: 100%; min-height: 47px; border: 0; border-radius: 9px; background: ${accent}; color: #fff; font: inherit; font-weight: 650; cursor: pointer; }
        #ppt-welcome-guide { width: 100%; min-height: 42px; margin-top: 6px; border: 0; background: transparent; color: ${accent}; font: inherit; cursor: pointer; }
        #ppt-welcome button:focus-visible { outline: 3px solid #183e73; outline-offset: 3px; }
        #ppt-welcome .ppt-welcome-credit { margin: 11px 0 0; text-align: center; font-size: 12px; }
    `;
    document.head.append(style);

    const dialog = document.createElement('dialog');
    dialog.id = 'ppt-welcome';
    dialog.setAttribute('aria-labelledby', 'ppt-welcome-title');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML = `
        <div class="ppt-welcome-brand"><img alt=""><span></span></div>
        <h2 id="ppt-welcome-title">用现场照片生成整改 PPT</h2>
        <p>整理巡检问题、对比整改前后照片，按公司模板生成可编辑的报告。</p>
        <ul><li>上传现场照片，填写问题和整改说明</li>
            <li>导入已有 PPT，提取现场照片和文字</li>
            <li>导出中文或中文加拼音的 PPT</li></ul>
        <button id="ppt-welcome-start" type="button">确认，开始使用</button>
        <button id="ppt-welcome-guide" type="button" aria-haspopup="dialog">查看使用图解</button>
        <p class="ppt-welcome-credit">小伍工作室出品 · 免费使用</p>`;
    dialog.querySelector('.ppt-welcome-brand span').textContent = company + ' · 问题整改';
    dialog.querySelector('img').src = document.querySelector('.workspace-brand img').src;
    document.body.append(dialog);

    const start = dialog.querySelector('button');
    const about = document.createElement('button');
    about.id = 'ppt-welcome-about';
    about.type = 'button';
    about.textContent = '工具介绍与使用';
    about.setAttribute('aria-haspopup', 'dialog');
    more.querySelector('.workspace-panel').insertBefore(about, more.querySelector('a'));

    function openWelcome() {
        if (dialog.hasAttribute('open')) return;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else {
            dialog.classList.add('ppt-welcome-fallback');
            dialog.setAttribute('open', '');
        }
        start.focus();
    }

    function enterTool() {
        try { localStorage.setItem(key, '1'); } catch {}
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
        const target = more.open ? more.querySelector('summary') : document.querySelector('#workspace-header h1');
        more.open = false;
        if (target.tagName === 'H1') target.tabIndex = -1;
        target.focus({preventScroll: true});
    }

    start.addEventListener('click', enterTool);
    let guideDialog;
    let guideOpener;
    let guideRequest = 0;

    function closeGuide() {
        guideRequest++;
        if (typeof guideDialog.close === 'function') guideDialog.close();
        else guideDialog.removeAttribute('open');
        guideDialog.querySelector('#ppt-guide-content').replaceChildren();
        guideOpener?.focus({preventScroll: true});
    }

    function makeGuideDialog() {
        const shell = document.createElement('dialog');
        shell.id = 'ppt-guide-dialog';
        shell.setAttribute('role', 'dialog');
        shell.setAttribute('aria-modal', 'true');
        shell.setAttribute('aria-labelledby', 'ppt-guide-label');
        shell.style.setProperty('--guide-accent', accent);
        shell.style.setProperty('--guide-tint', tint);
        shell.innerHTML = `
            <header class="ppt-guide-bar">
                <h2 id="ppt-guide-label">工具介绍与使用</h2>
                <button id="ppt-guide-close" type="button" aria-label="关闭使用图解">关闭</button>
            </header>
            <div id="ppt-guide-content"></div>`;
        const rules = document.createElement('style');
        rules.textContent = `
            #ppt-guide-dialog { position:fixed; inset:0; margin:auto; box-sizing:border-box; width:min(40rem,calc(100% - 20px)); height:min(37rem,calc(100% - 24px)); height:min(37rem,calc(100dvh - 24px)); max-height:95vh; padding:0; border:1px solid #cbd8d0; border-radius:14px; background:white; color:#1f3027; font:16px/1.5 system-ui,"PingFang SC","Microsoft YaHei",sans-serif; text-align:left; overflow:hidden; }
            #ppt-guide-dialog[open] { display:flex; flex-direction:column; }
            #ppt-guide-dialog:not([open]) { display:none; }
            #ppt-guide-dialog::backdrop { background:rgba(20,32,25,.64); }
            #ppt-guide-dialog.ppt-guide-fallback { z-index:2147483647; box-shadow:0 0 0 100vmax rgba(20,32,25,.70); }
            #ppt-guide-dialog * { box-sizing:border-box; }
            #ppt-guide-dialog button { padding:6px 12px; min-height:42px; border:1px solid #becbc2; border-radius:8px; background:white; color:#253b2d; font:inherit; cursor:pointer; }
            #ppt-guide-dialog button:focus-visible,#ppt-guide-dialog a:focus-visible { outline:3px solid #376fa1; outline-offset:2px; }
            #ppt-guide-dialog .ppt-guide-bar { display:flex; flex:none; align-items:center; justify-content:space-between; gap:12px; padding:10px 18px; border-bottom:1px solid #d9e2dc; }
            #ppt-guide-dialog .ppt-guide-bar h2 { margin:0; font-size:16px; font-weight:650; color:var(--guide-accent); }
            #ppt-guide-content { min-height:0; flex:1; display:flex; flex-direction:column; }
            #ppt-guide-content .ppt-guide-plain { overflow:auto; padding:14px 18px; }
            #ppt-guide-content .ppt-guide-plain p { margin:0 0 12px; }
        `;
        document.head.append(rules);
        document.body.append(shell);
        shell.querySelector('#ppt-guide-close').addEventListener('click', closeGuide);
        shell.addEventListener('cancel', event => { event.preventDefault(); closeGuide(); });
        shell.addEventListener('keydown', event => {
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeGuide(); }
            if (event.key === 'Tab' && shell.classList.contains('ppt-guide-fallback')) {
                const buttons = [...shell.querySelectorAll('button:not(:disabled),a[href]')];
                const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
                if (document.activeElement === edge) {
                    event.preventDefault();
                    (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
                }
            }
        });
        return shell;
    }

    async function loadGuide() {
        const request = ++guideRequest;
        const panel = guideDialog.querySelector('#ppt-guide-content');
        panel.innerHTML = '<div class="ppt-guide-plain" role="status">正在打开使用图解…</div>';
        try {
            await pptComponents.load('guide');
            if (request === guideRequest) window.pptGuide.open();
        } catch {
            if (request !== guideRequest) return;
            panel.innerHTML = `<section class="ppt-guide-plain">
                <p><strong>图解暂未加载，可按以下步骤操作。</strong></p>
                <p>做新报告：点「添加照片」，写好描述，再点「一键生成PPT」。</p>
                <p>补整改：点「导入PPT」选「整改」，补上整改照片和说明，生成后点「保存PPT」。</p>
                <p>遇到闪退：重开原浏览器查看本机草稿。能打开时先导出，再分批加照片、检查浏览器更新。若反复闪退，可在「更多」下载闪退排查记录。</p>
                <p>网页仍是旧版：先确认草稿已保存。联网打开原链接，稍等片刻，关闭本工具所有标签页（包括当前页）和从主屏幕打开的工具窗口，再从原入口打开，在「更多」底部查看版本。请保留网站数据。</p>
                <button type="button">重新加载图解</button></section>`;
            panel.querySelector('button').addEventListener('click', loadGuide);
        }
    }

    function openGuide(event) {
        if (!guideDialog) guideDialog = makeGuideDialog();
        if (guideDialog.hasAttribute('open')) return;
        guideOpener = event.currentTarget;
        if (guideOpener === about) {
            more.open = false;
            guideOpener = more.querySelector('summary');
        }
        if (typeof guideDialog.showModal === 'function') guideDialog.showModal();
        else {
            guideDialog.classList.add('ppt-guide-fallback');
            guideDialog.setAttribute('open', '');
        }
        guideDialog.querySelector('#ppt-guide-close').focus({preventScroll: true});
        loadGuide();
    }
    const guideButton = dialog.querySelector('#ppt-welcome-guide');
    guideButton.addEventListener('click', openGuide);
    about.addEventListener('click', openGuide);
    dialog.addEventListener('cancel', event => { event.preventDefault(); enterTool(); });
    dialog.addEventListener('keydown', event => {
        if (event.key === 'Tab' && dialog.classList.contains('ppt-welcome-fallback')) {
            const edge = event.shiftKey ? start : guideButton;
            if (document.activeElement === edge) {
                event.preventDefault();
                (event.shiftKey ? guideButton : start).focus();
            }
        }
        if (event.key === 'Escape' && dialog.classList.contains('ppt-welcome-fallback')) enterTool();
    });
    let seen = false;
    try { seen = localStorage.getItem(key) === '1'; } catch {}
    if (!seen) openWelcome();
})();
