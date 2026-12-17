// 手机整页与大图共用同一组文件输入、说明和操作按钮，切换视图不搬动问题数据。
(() => {
    const phone = matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1024px)');
    const byId = id => document.getElementById(id);
    let active = null;

    function close() {
        if (!active) return;
        const { issue, slot, url } = active;
        active = null;
        slot.querySelector('video')?.pause();
        slot.querySelector('img')?.removeAttribute('srcset');
        if (url) URL.revokeObjectURL(url);
        slot.classList.remove('jx-current');
        issue.classList.remove('jx-enlarged');
        document.body.classList.remove('jx-photo-open');
    }

    // 仅放大中的一张读取工作照片。原缩略图 src 仍由懒加载及鸿蒙分页维护。
    async function loadDetail(view) {
        const source = window[`${view.type}Image-${view.id}`];
        if (source === view.source) return;
        const image = view.slot.querySelector('img');
        image.removeAttribute('srcset');
        if (view.url) URL.revokeObjectURL(view.url);
        view.url = null;
        view.source = source;
        if (!source) return;
        try {
            const blob = await readMediaBlob(source);
            if (active !== view || view.source !== source || !image.isConnected) return;
            view.url = URL.createObjectURL(blob);
            image.srcset = view.url;
        } catch (_) {
            // 加载失败时仍显示缩略图，用户可用“看原图”重新读取。
            if (active === view && view.source === source) view.source = null;
        }
    }

    function expand(issue, type, fromInput = false) {
        const id = issue.id.slice(6);
        const types = getIssueTypes(id);
        if (!types.includes(type)) return;
        if (active?.issue === issue && active.type === type) return;
        close();
        const slot = byId(`${type}-zone-${id}`).closest('.media-slot');
        active = { issue, slot, id, type };
        document.body.classList.add('jx-photo-open');
        issue.classList.add('jx-enlarged');
        slot.classList.add('jx-current');
        const index = types.indexOf(type);
        issue.querySelector('.jx-previous').disabled = index === 0;
        issue.querySelector('.jx-next').disabled = index === types.length - 1;
        setPasteTarget(id, type);
        loadDetail(active);
        if (!fromInput) {
            const grid = issue.querySelector('.issue-media-grid');
            const rect = grid.getBoundingClientRect();
            if (rect.top < 0 || rect.bottom + 60 > window.innerHeight) {
                grid.scrollIntoView({ block: 'start' });
            }
        }
    }

    function open(event, issueId, type) {
        const issue = byId('issue-' + issueId);
        if (!phone.matches || !issue?.classList.contains('jx-mobile')) return false;
        if (active?.issue === issue && active.type === type) return false;
        event.preventDefault();
        event.stopPropagation();
        expand(issue, type);
        return true;
    }

    function init(issue, grid, id) {
        const nav = document.createElement('div');
        nav.className = 'jx-photo-controls';
        nav.innerHTML = `
            <div class="jx-view-pick">
                <span><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.5" y="3.5" width="17" height="13" rx="2"/><path d="M10 4v12"/></svg>整页</span>
                <button type="button" class="jx-large"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg>大图</button>
            </div>
            <div class="jx-photo-pager">
                <button type="button" class="jx-previous">上一张</button>
                <button type="button" class="jx-next">下一张</button>
                <button type="button" class="jx-done">完成</button>
            </div>`;
        grid.after(nav);
        nav.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button || button.disabled) return;
            const types = getIssueTypes(id);
            if (button.classList.contains('jx-large')) {
                const first = types.find(t => byId(`${t}-zone-${id}`).classList.contains('uploaded'));
                expand(issue, first || types[0]);
            } else if (button.classList.contains('jx-done')) {
                close();
                grid.scrollIntoView({ block: 'nearest' });
            } else if (active?.issue === issue) {
                const offset = button.classList.contains('jx-previous') ? -1 : 1;
                expand(issue, types[types.indexOf(active.type) + offset]);
            }
        });

        grid.querySelectorAll('.media-slot').forEach((slot, index) => {
            const zone = slot.querySelector('.media-drop-area');
            const type = zone.dataset.imageType;
            const input = slot.querySelector('textarea');
            const label = document.createElement('label');
            label.className = 'jx-photo-label';
            label.htmlFor = input.id;
            label.textContent = '问题 ' + (index + 1);
            input.closest('.issue-desc-row').before(label);
            input.addEventListener('focus', () => {
                if (!phone.matches) return;
                expand(issue, type, true);
                requestAnimationFrame(() => {
                    if (document.activeElement === input) input.scrollIntoView({ block: 'nearest' });
                });
            });
            const view = document.createElement('button');
            view.type = 'button';
            view.className = 'jx-original';
            view.textContent = '看原图';
            view.onclick = event => openPhotoViewer(event, id, type, true);
            slot.querySelector('.preview-actions').prepend(view);
            const play = document.createElement('button');
            play.type = 'button';
            play.className = 'jx-play';
            play.setAttribute('aria-label', '放大并播放视频');
            play.textContent = '▶';
            play.onclick = event => {
                event.stopPropagation();
                expand(issue, type);
                slot.querySelector('video').play().catch(() => {});
            };
            slot.querySelector('.single-preview').append(play);
        });
        issue.classList.add('jx-mobile');
    }

    function refresh(issueId) {
        if (!phone.matches) return;
        const issue = byId('issue-' + issueId);
        const grid = issue?.querySelector('.issue-media-grid');
        if (!grid) return;
        if (!issue.classList.contains('jx-mobile')) init(issue, grid, issueId);
        const paired = issue.dataset.importSourceName || issue.dataset.paired === 'true' || issue.processSlide?.paired;
        if (paired && !issue.classList.contains('jx-paired')) {
            const labels = grid.querySelectorAll('.jx-photo-label');
            labels[0].textContent = issue.dataset.importSourceName ? '整改前（只读）' : '整改前';
            labels[1].textContent = '整改后';
            issue.classList.add('jx-paired');
        }
        for (const video of grid.querySelectorAll('video')) {
            video.closest('.media-slot').classList.toggle('jx-video', !video.classList.contains('hidden'));
        }
        if (active?.issue === issue) {
            if (getIssueTypes(issueId).includes(active.type)) loadDetail(active);
            else close();
        }
    }

    const container = byId('issues-container');
    if (container) new MutationObserver(() => {
        if (active && !active.issue.isConnected) close();
    }).observe(container, { childList: true });
    const topButton = byId('back-to-top');
    const footer = byId('ppt-output-actions');
    function adjustScreen() {
        if (phone.matches) {
            if (topButton && footer) footer.append(topButton);
            for (const issue of container.children) refresh(issue.id.slice(6));
        } else {
            close();
            if (topButton && footer?.contains(topButton)) footer.closest('.container').after(topButton);
        }
    }
    if (phone.addEventListener) phone.addEventListener('change', adjustScreen);
    else phone.addListener(adjustScreen);
    adjustScreen();
    window.pptMobileView = { open, close, refresh };
})();
