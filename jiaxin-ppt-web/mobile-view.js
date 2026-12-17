// 图片直接使用主页面的全屏查看器。视频沿用原 video 元素，播放时不改变问题格的位置。
(() => {
    const phone = matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1024px)');
    const byId = id => document.getElementById(id);
    let playing = null;

    function close() {
        if (!playing) return;
        playing.querySelector('video').pause();
        const button = playing.querySelector('.jx-play');
        button.setAttribute('aria-label', '播放视频');
        button.textContent = '▶';
        playing.classList.remove('jx-playing');
        document.documentElement.classList.remove('jx-video-open');
        playing = null;
    }

    function init(issue, grid) {
        grid.querySelectorAll('.single-preview').forEach(preview => {
            const play = document.createElement('button');
            play.type = 'button';
            play.className = 'jx-play';
            play.setAttribute('aria-label', '播放视频');
            play.textContent = '▶';
            play.onclick = event => {
                event.stopPropagation();
                if (playing === preview) return close();
                close();
                playing = preview;
                play.setAttribute('aria-label', '关闭视频');
                play.textContent = '×';
                preview.classList.add('jx-playing');
                document.documentElement.classList.add('jx-video-open');
                // 自动播放受限时仍可用系统播放器上的播放键。
                preview.querySelector('video').play().catch(() => {});
            };
            preview.append(play);
        });
        // 点击合并时保留当前说明框焦点，避免按钮先于 click 隐藏。
        grid.addEventListener('pointerdown', event => {
            if (phone.matches && event.target.closest('.desc-merge-button')) event.preventDefault();
        });
        issue.classList.add('jx-mobile');
    }

    function refresh(issueId) {
        if (!phone.matches) return;
        const issue = byId('issue-' + issueId);
        const grid = issue?.querySelector('.issue-media-grid');
        if (!grid) return;
        if (!issue.classList.contains('jx-mobile')) init(issue, grid);
        const paired = issue.dataset.importSourceName || issue.dataset.paired === 'true' || issue.processSlide?.paired;
        if (paired && !issue.classList.contains('jx-paired')) {
            ['left','right'].forEach((type,index) => {
                const input = byId(type+'Desc-'+issueId);
                const label = document.createElement('label');
                label.className = 'jx-pair-label';
                label.htmlFor = input.id;
                label.textContent = index ? '整改后' : (issue.dataset.importSourceName ? '整改前（只读）' : '整改前');
                grid.children[index].prepend(label);
            });
            issue.classList.add('jx-paired');
        }
        for (const video of grid.querySelectorAll('video')) {
            video.closest('.media-slot').classList.toggle('jx-video', !video.classList.contains('hidden'));
            if (playing?.contains(video) && video.classList.contains('hidden')) close();
        }
    }

    const container = byId('issues-container');
    if (container) new MutationObserver(() => {
        if (playing && !playing.isConnected) close();
    }).observe(container, { childList: true });
    document.addEventListener('keydown', event => {
        if (playing && event.key === 'Escape') close();
    });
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
    window.pptMobileView = { close, refresh };
})();
