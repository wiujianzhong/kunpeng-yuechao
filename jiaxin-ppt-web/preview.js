// 一次只生成并绘制当前页。未翻到的照片、视频和保留原页不参与预览解码。
(() => {
    'use strict';
    const trigger = document.getElementById('layout-preview');
    const dialog = document.getElementById('layout-dialog');
    const options = document.getElementById('layout-options');
    const note = document.getElementById('layout-note');
    const title = document.getElementById('layout-title');

    function pageOrder(issues, originals) {
        const order = [{ cover: true }];
        const positions = new Map();
        for (const slide of originals) {
            const i = Math.min(slide.afterIssueCount, issues.length);
            if (!positions.has(i)) positions.set(i, []);
            positions.get(i).push(slide);
        }
        for (let i = 0; i <= issues.length; i++) {
            order.push(...(positions.get(i) || []));
            if (i < issues.length) order.push({ issue: issues[i], number: i + 1 });
        }
        order.push({ ending: true });
        return order;
    }

    async function makeSlide(item, size, issues) {
        const deck = new PptxGenJS();
        const scale = configureGeneratedPPTXLayout(deck, size);
        const slide = addScaledPPTSlide(deck, scale, false);
        let label, descriptions;
        if (item.cover) {
            const date = formatToday();
            const name = cleanFileName(buildDefaultFileName(issues, date));
            const heading = name.endsWith('_' + date) ? name.slice(0, -date.length - 1) : name;
            renderCompanyCoverSlide(deck, slide, heading, await loadCompanyCover(), date);
            label = '封面 · 名称和日期可在生成时修改';
        } else if (item.ending) {
            renderEndingSlide(deck, slide);
            label = '结束语';
        } else {
            const data = await prepareIssueSlide(item.issue, scale, { imageFitMode: 'contain' }, new Map(), true);
            await renderCompanySlide(deck, slide, data);
            label = '正文第 ' + item.number + ' 页 · ' + (data.paired ? '整改前后对照' : data.count + ' 个问题');
            if (matchMedia('(max-width: 767px)').matches) {
                const names = data.paired ? ['整改前', '整改后'] : ['图 1', '图 2', '图 3'];
                descriptions = data.descMerged ? data.leftDesc : PPT_SLOTS.slice(0, data.count)
                    .map((slot, i) => data[slot + 'Desc'] && names[i] + '　' + data[slot + 'Desc'])
                    .filter(Boolean).join('\n');
            }
        }
        const zip = await JSZip.loadAsync(await deck.write({ outputType: 'arraybuffer' }));
        return { zip, path: 'ppt/slides/slide1.xml', label, descriptions };
    }

    async function open() {
        await batchUploadQueue;
        if (dialog.open) return;
        const issues = pageList();
        const source = importedPPTX;
        const order = pageOrder(issues, source?.preservedSlides || []);
        const size = source?.slideSize || { width: 40 / 3, height: 7.5 };
        const firstVisible = issues.find(issue => {
            const box = issue.getBoundingClientRect();
            return box.height && box.bottom > 0 && box.top < innerHeight;
        });
        let index = firstVisible ? order.findIndex(item => item.issue === firstVisible) : 1;
        let renderer, originalZip;
        showLayoutDialog('PPT 预览', '', [
            ['上一页', () => go(index - 1)],
            ['下一页', () => go(index + 1), true]
        ]);
        dialog.classList.add('with-preview');
        const [prev, next] = options.querySelectorAll('button');
        const stage = document.createElement('div');
        stage.className = 'layout-full-text';
        stage.style.cssText = 'min-width:0;aspect-ratio:' + size.width + '/' + size.height + ';border:1px solid #d3e0d6';
        options.prepend(stage);
        const captions = document.createElement('div');
        captions.className = 'layout-full-text';
        options.append(captions);
        const active = () => dialog.open && stage.isConnected;
        const observer = new MutationObserver(() => {
            if (active()) return;
            observer.disconnect();
            dialog.removeEventListener('keydown', navigate);
            renderer?.dispose();
            originalZip = null;
        });
        observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
        observer.observe(options, { childList: true });
        function navigate(event) {
            if (event.key === 'ArrowLeft') prev.click();
            if (event.key === 'ArrowRight') next.click();
        }
        dialog.addEventListener('keydown', navigate);

        async function go(position) {
            if (!order[position] || !active()) return;
            index = position;
            prev.disabled = next.disabled = true;
            title.textContent = 'PPT 预览 · ' + (index + 1) + ' / ' + order.length;
            note.textContent = '正在准备本页…';
            captions.hidden = true;
            renderer?.dispose();
            stage.replaceChildren();
            try {
                await Promise.all(['zip', 'export', 'processPreview'].map(name => pptComponents.load(name)));
                if (!active()) return;
                const item = order[index];
                let page;
                if (item.sourceSlidePath) {
                    originalZip ||= await JSZip.loadAsync(source.file);
                    page = { zip: originalZip, path: item.sourceSlidePath, label: '保留的原始页面' };
                } else {
                    page = await makeSlide(item, size, issues);
                }
                if (!active()) return;
                renderer = window.pptSlidePreview.create({ zip: page.zip, size }, [page.path]);
                await renderer.render(1, stage);
                if (!active()) return;
                stage.querySelector('svg')?.setAttribute('aria-label', page.label);
                note.textContent = page.label + (stage.dataset.previewNote ? ' · ' + stage.dataset.previewNote : '');
                captions.textContent = page.descriptions || '';
                captions.hidden = !page.descriptions;
            } catch (error) {
                if (!active()) return;
                renderer?.dispose();
                stage.replaceChildren();
                note.textContent = '本页暂时无法预览。' + getErrorMessage(error);
            } finally {
                if (active()) {
                    prev.disabled = index === 0;
                    next.disabled = index === order.length - 1;
                }
            }
        }
        await go(index);
    }
    trigger.addEventListener('click', open);
})();
