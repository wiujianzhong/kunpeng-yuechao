// 工序工具只处理传入的文件与内存中的问题，不读取或写入手机编辑区。
(() => {
    'use strict';
    const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    const relNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const serialize = doc => new XMLSerializer().serializeToString(doc);
    const sidesInOrder = ['left', 'right', 'third'];
    const emptyPanel = text => /^(?:图片|整改前照片|整改后照片)$/.test(text.trim());
    const endText = text => /^(?:结束语|结|thank\s*you[.!！]?|谢谢(?:大家)?[。！!]?|汇报完毕[，, ]*(?:谢谢大家)?[。！!]?)$/i.test(text.trim());
    const genericTop = text => /^(?:问题描述|检查照片|现场照片|整改前(?:照片)?|整改后(?:照片)?|已整改|图片|第\s*\d+\s*页)$/.test(text.trim());

    function isSectionTitle(text) {
        const name = text.replace(/^[（(]?[一二三四五六七八九十0-9]+[）)、.．．]\s*/, '').trim();
        return /^(?:第?[一二三四五六七八九十百0-9]+(?:道)?工序|工序[一二三四五六七八九十百A-Z0-9]+)(?:$|[：:、.\s-].{1,25}$)/i.test(name)
            || /^[\u3400-\u9fffA-Za-z0-9]{1,12}(?:工序|工段|车间|分厂)$/.test(name)
            || /^(?:清花|清棉|开清棉|清梳联|梳棉|精梳|预并|并条|粗纱|并粗|细纱|涡流纺|气流纺|环锭纺|纺纱|络筒|倍捻|整经|浆纱|穿综|织造|织布|染整|后整理|成包|包装|检验|质检|仓储|维修|机修|动力|空调|压缩空气)$/.test(name);
    }

    function headingAbove(texts, maxY, height) {
        const candidates = texts.filter(t => t.text.length <= 100 && !genericTop(t.text) && !endText(t.text)
            && t.cy < maxY && t.y < height * 0.36);
        return candidates.sort((a, b) => b.y - a.y || a.x - b.x)[0]?.text.trim() || '';
    }

    // 顺序为从上到下，同一行内从左到右。
    function orderedPictures(pictures) {
        const rows = [];
        for (const pic of [...pictures].sort((a, b) => a.y - b.y || a.x - b.x)) {
            const row = rows.find(({ first }) => Math.min(pic.y + pic.h, first.y + first.h) - Math.max(pic.y, first.y)
                > Math.min(pic.h, first.h) * 0.5);
            if (row) row.items.push(pic);
            else rows.push({ first: pic, items: [pic] });
        }
        return rows.flatMap(row => row.items.sort((a, b) => a.x - b.x));
    }

    function pair(first, second) {
        if (!first?.left || !second?.left || first.right || second.right || first.page !== second.page) {
            throw new Error('只能把同一页的两张独立问题照片配为整改前后对照。');
        }
        return { ...first, paired: true, right: second.left, pairId: second.id };
    }

    async function read(file, { preview = false } = {}) {
        await pptComponents.load('zip');
        const zip = await JSZip.loadAsync(file);
        const [paths, declaredSize, toolReport, meta] = await Promise.all([
            getPPTXSlidePaths(zip, true), getPPTXSlideSize(zip), isGeneratedPPTXReport(zip), window.pptProcessMeta.read(zip)
        ]);
        if (meta && meta.slides.length !== paths.length) throw new Error('报告页数与分发记录不一致，请选用完整的工序报告。');
        if (toolReport) await pptComponents.load('pinyin');
        const size = declaredSize || { width: 10, height: 7.5 };
        const source = { file, zip, size };
        const units = [];
        let divider = null;
        function takeHeading(heading) {
            if (divider) {
                // 旧分发记录曾把相邻的章节标题吸收到照片页；手动拆分要保留这张原页。
                divider.legacyOmitted = !heading || divider.heading === heading;
                units.push(divider);
            }
            const name = heading || divider?.heading || '';
            divider = null;
            return name;
        }
        for (const [i, path] of paths.entries()) {
            const page = i + 1, tag = meta?.slides[i];
            if (tag && !tag.ids.length) continue;
            const base = { page, slideSize: size, left: null, right: null, paired: false, heading: '' };
            const doc = parsePPTXXml(await zip.file(path).async('text'));
            if (doc.documentElement.localName !== 'sld') throw new Error('报告第 ' + page + ' 页的页面格式错误。');
            const relPart = zip.file(getPPTXPartRelationshipsPath(path));
            const ids = new Set();
            const rels = relPart ? parsePPTXRels(await relPart.async('text'), getPPTXPartDirectory(path), ids) : {};
            checkPPTXRelationshipRefs(doc, ids, path);
            const layout = typeof readPPTXLayout === 'function' ? readPPTXLayout(doc) : null;
            const texts = collectPPTXTextBoxes(doc, toolReport);
            const fail = () => { throw new Error('第 ' + page + ' 页无法与分发的问题对应，请使用原工序报告补整改后再导出。'); };
            const whole = (label, heading = '') => {
                if (tag && tag.ids.length !== 1) fail();
                units.push({ ...base, id: tag?.ids[0] || 'p' + page + 'n', heading: takeHeading(heading),
                    label, sourceSlidePath: path, source, preserved: true, paired: Boolean(tag?.paired) });
            };
            const has = name => getPPTXNodes(doc, name).length > 0;
            const feature = has('tbl') ? '原版表格' : has('videoFile') || has('audioFile') || has('media') ? '原版音视频'
                : ['graphicFrame','grpSp','cxnSp','oleObj','ink','timing','contentPart'].some(has) ? '原版图文'
                : await hasPPTXSpeakerNotes(zip, rels) ? '含备注的原页' : '';
            const top = headingAbove(texts, size.height * 0.28, size.height);
            const bodyTexts = texts.filter(t => !emptyPanel(t.text));
            const coverTexts = bodyTexts.filter(t => !/^(?:汇报人|报告人|汇报单位|汇报日期|报告日期|日期)[：:]|^20\d{2}[-./年]\d{1,2}[-./月]\d{1,2}日?$/.test(t.text));
            // 先识别封面与致谢页，即使模板的页眉中含分组线条，也不计入工序。
            const businessObject = ['tbl','graphicFrame','videoFile','audioFile','oleObj','contentPart'].some(has);
            if (!tag && !businessObject && i === paths.length - 1 && coverTexts.length && coverTexts.every(t => endText(t.text))) continue;
            let media;
            if (!tag && !businessObject && i === 0) {
                media = await collectPPTXIssuePictures(zip, doc, rels, size, true, true);
                if (!media.pictures.length && (media.hasCoverArtwork || (coverTexts.length === 1 && (
                    /(?:报告|工作总结|检查汇总|问题汇总|整改汇总|周报|月报)$/.test(coverTexts[0].text)
                    || (media.hasFullPageImage || media.removedArtwork || coverTexts[0].titlePlaceholder) &&
                        /(?:检查|巡检|整改|汇[报总]|报告)/.test(coverTexts[0].text)
                    || toolReport && media.hasFullPageImage && media.removedArtwork
                )))) continue;
            }
            if (feature || tag?.preserved) { whole(feature || '原样保留页', top); continue; }
            if (!media) media = await collectPPTXIssuePictures(zip, doc, rels, size, true, true);
            if (!tag && !media.pictures.length && bodyTexts.length && bodyTexts.every(t => endText(t.text))) continue;
            if (media.hasOriginalMedia || media.hasFullPageImage) { whole('原版图文', top); continue; }
            const ordered = layout ? media.pictures.sort((a, b) => a.x - b.x) : orderedPictures(media.pictures);
            const editRow = getPPTXEditRow([...ordered], texts, size, toolReport, layout);
            // 混合纯文字与照片的检查页不能只分发其中有图的部分。
            if (layout && (!editRow || (!layout.paired && layout.count !== ordered.length))) {
                if (tag) fail();
                whole('原版图文', top);
                continue;
            }
            const firstImageY = ordered.length ? Math.min(...ordered.map(p => p.y)) : 0;
            let heading = ordered.length ? headingAbove(texts, firstImageY, size.height) : top;
            if (!ordered.length) {
                const single = bodyTexts.length === 1 && bodyTexts[0];
                if (!tag && single && single.text.length <= 40 && !/[。！？；\n]/.test(single.text)
                    && (single.titlePlaceholder || isSectionTitle(single.text))) {
                    if (divider) units.push(divider);
                    divider = { ...base, id: 'p' + page + 'n', heading: single.text, label: single.text,
                        preserved: true, sourceSlidePath: path, source };
                } else if (bodyTexts.length || tag) {
                    const label = bodyTexts.map(t => t.text).join(' ').slice(0, 60);
                    const explicitTitle = bodyTexts.find(t => t.titlePlaceholder || isSectionTitle(t.text));
                    whole('原版文字页' + (label ? ' · ' + label : ''), explicitTitle?.text);
                }
                continue;
            }
            if (!toolReport && getPPTXNodes(doc, 'sp').some(shape => {
                const geometry = getPPTXFirstNode(shape, 'prstGeom')?.getAttribute('prst');
                return !!getPPTXFirstNode(shape, 'custGeom') || (geometry && !['rect', 'line'].includes(geometry)
                    && !isPPTXTemplateOrTextShape(shape, size));
            })) { whole('含图形标注的原页', heading); continue; }
            // 左右各有小标题时，候选名按照片位置提取。只有一个小标题时整页共用。
            const subheads = texts.filter(t => t.cy < firstImageY && t.y < size.height * 0.36
                && t.w < size.width * 0.6 && t.text.length <= 100 && !genericTop(t.text) && !endText(t.text));
            const photoHeads = ordered.map(pic => subheads.filter(t => t.cx >= pic.x && t.cx <= pic.x + pic.w)
                .sort((a, b) => b.y - a.y)[0]);
            const hasColumnHeads = new Set(photoHeads.filter(Boolean)).size > 1;
            const captions = bodyTexts.filter(t => t.text !== heading && !(hasColumnHeads && photoHeads.includes(t)));
            heading = takeHeading(heading);
            const shared = ordered.length === 2 ? findPPTXSharedDescriptionText(ordered, captions) : null;
            if (layout && editRow?.processName) heading = editRow.processName;
            const sides = ordered.map((pic, idx) => {
                const side = editRow?.[sidesInOrder[idx]];
                if (layout && side?.image) return { image: pic.image, title: side.title || '' };
                const text = findPPTXDescriptionText(pic, captions) ||
                    (ordered.length === 1 ? findPPTXSinglePictureDescriptionText(pic, captions) : shared);
                const sideName = pic.x + pic.w / 2 > size.width * 0.52 ? 'right' : 'left';
                const fallback = editRow?.[sideName]?.title || '';
                return { image: pic.image, title: text?.text || (!emptyPanel(fallback) ? fallback : '') };
            });
            const rectifiedMarker = /^(?:已整改(?:$|[，。！：:、\s])|整改后|整改结果|整改完成)/;
            const rightMarked = sides.length === 2 && (rectifiedMarker.test(sides[1].title)
                || texts.some(t => t.cx > size.width * 0.52 && rectifiedMarker.test(t.text)));
            const namedPair = getPPTXNodes(doc, 'pic').some(pic =>
                getPPTXFirstNode(pic, 'cNvPr')?.getAttribute('name') === '工序整改前照片');
            const paired = tag?.paired ?? layout?.paired ?? (rightMarked || namedPair);
            if (paired) {
                if ((tag && tag.ids.length !== 1) || sides.length > 2) fail();
                const onlyRight = sides.length === 1 && ordered[0].x + ordered[0].w / 2 > size.width * 0.52;
                units.push({ ...base, id: tag?.ids[0] || 'p' + page + 's1', heading,
                    left: onlyRight ? (editRow?.left || null) : sides[0],
                    right: onlyRight ? sides[0] : (sides[1] || (editRow?.right?.title ? { title: editRow.right.title } : null)),
                    paired: true });
            } else {
                if (tag && tag.ids.length !== sides.length) fail();
                sides.forEach((left, idx) => units.push({ ...base, id: tag?.ids[idx] || 'p' + page + 's' + (idx + 1),
                    photoNumber: idx + 1, layout: layout?.layout || 2,
                    defaultLayout: layout?.defaultLayout, layoutCustom: !!layout?.layoutCustom,
                    descMerged: !!editRow?.descMerged,
                    heading: hasColumnHeads ? photoHeads[idx]?.text || heading : heading, left }));
            }
        }
        if (divider) units.push(divider);
        const report = { units, meta, slideSize: size };
        if (preview) {
            await pptComponents.load('processPreview');
            report.pages = paths.map((_, i) => ({ page: i + 1 }));
            report.preview = window.pptSlidePreview.create(source, paths);
        }
        return report;
    }

    function pagesFor(units, group) {
        const pages = [];
        let open = null;
        for (const unit of units) {
            const heading = unit.group || group || unit.heading || '';
            const capacity = unit.paired ? 2 : unit.layout || 2;
            const fixed = unit.layoutCustom || unit.descMerged;
            // 同组连续排图；单独设置或共用说明的页只容纳原页的问题。
            if (open && !unit.paired && !unit.sourceSlidePath && open.heading === heading
                && open.capacity === capacity && (!(open.fixed || fixed) || open.units[0].page === unit.page)) {
                open.units.push(unit);
                if (open.units.length >= capacity) open = null;
            } else {
                const page = { units: [unit], heading, capacity, fixed };
                pages.push(page);
                open = unit.paired || unit.sourceSlidePath || capacity === 1 ? null : page;
            }
        }
        return pages;
    }

    async function write({ title, units, group = '', meta = null, slideSize }) {
        if (!units?.length) throw new Error('至少需要一个问题或原样保留页。');
        await Promise.all([pptComponents.load('export'), pptComponents.load('zip')]);
        const deck = new PptxGenJS();
        const texhong = typeof loadTexhongTemplateAssets === 'function';
        deck.author = '小伍工作室';
        deck.subject = '问题整改';
        deck.company = texhong ? 'Texhong Textile Group Limited' : 'Caresun International Group Limited';
        deck.title = title;
        const size = slideSize || units.find(u => u.sourceSlidePath)?.slideSize || units[0].slideSize;
        const scale = configureGeneratedPPTXLayout(deck, size);
        const makeSlide = () => addScaledPPTSlide(deck, scale, false);
        const assets = texhong ? await loadTexhongTemplateAssets() : await loadCompanyCover();
        renderCompanyCoverSlide(deck, makeSlide(), title, assets, formatToday());
        const pages = pagesFor(units, group);
        const defaultLayout = units.find(unit => unit.defaultLayout)?.defaultLayout;
        const slides = [{ ids: [], paired: false }];
        const native = [];
        for (const [i, page] of pages.entries()) {
            const [first, second, third] = page.units;
            const slide = makeSlide();
            const tag = { ids: page.units.map(unit => unit.id), paired: !!first.paired };
            slides.push(tag);
            if (first.sourceSlidePath) {
                if (Math.abs(first.slideSize.width - size.width) > 0.02 || Math.abs(first.slideSize.height - size.height) > 0.02) {
                    throw new Error('原版保留页使用了不同的画布尺寸，无法原样合并。请使用同一总报告分发的文件。');
                }
                native.push({ unit: first, target: 'ppt/slides/slide' + (i + 2) + '.xml' });
                tag.preserved = true;
                continue;
            }
            const left = first.left, right = first.paired ? first.right : second?.left;
            const count = first.paired ? 2 : page.units.length;
            const panel = typeof getPPTXPanelLayout === 'function' ? getPPTXPanelLayout(count)[0] : null;
            const frame = panel ? panel.w / panel.h : 4.15 / (4.1 - 0.62 - (texhong ? 0.1 : 0.14));
            const cache = new Map();
            const photo = side => preparePPTImage(side?.image, frame, { imageFitMode: 'contain' }, cache);
            const leftImg = await photo(left), rightImg = await photo(right), thirdImg = await photo(third?.left);
            if (first.paired) {
                const addImage = slide.addImage.bind(slide);
                slide.addImage = options => {
                    if (options.data && (options.data === leftImg?.data || options.data === rightImg?.data)) {
                        const before = options.x < SLIDE_W / 2;
                        return addImage({ ...options, objectName: before ? '工序整改前照片' : '工序整改后照片',
                            altText: before ? '整改前照片' : '整改后照片' });
                    }
                    return addImage(options);
                };
            }
            await renderCompanySlide(deck, slide, {
                processName: page.heading,
                leftImg, rightImg, thirdImg,
                layout: page.capacity, count,
                layoutCustom: !!first.layoutCustom, defaultLayout: defaultLayout || page.capacity,
                paired: !!first.paired, descMerged: !!(first.descMerged && second?.descMerged),
                omitEmptyRight: meta?.kind === 'split' && !first.paired && !second,
                leftDesc: left?.title || '', rightDesc: right?.title || '', thirdDesc: third?.left?.title || '',
                pageNum: i + 1, total: pages.length
            }, assets);
        }
        if (texhong) renderCompanyClosingSlide(deck, makeSlide(), assets);
        else renderEndingSlide(deck, makeSlide());
        slides.push({ ids: [], paired: false });
        let blob = await deck.write({ outputType: 'blob' });
        if (native.length) blob = await replaceNativePages(blob, native);
        if (meta) blob = await window.pptProcessMeta.write(blob, { ...meta, slides });
        return blob.type === mime ? blob : blob.slice(0, blob.size, mime);
    }

    async function replaceNativePages(blob, native) {
        const out = await JSZip.loadAsync(blob);
        const types = parsePPTXXml(await out.file('[Content_Types].xml').async('text'));
        const pres = parsePPTXXml(await out.file('ppt/presentation.xml').async('text'));
        const relPath = 'ppt/_rels/presentation.xml.rels';
        const presRels = parsePPTXXml(await out.file(relPath).async('text'));
        let nextRel = getPPTXNextRelationshipNumber(presRels);
        let nextId = Math.max(2147483647, ...getPPTXNodes(pres, 'sldMasterId').map(n => Number(n.getAttribute('id')))) + 1;
        for (const path of Object.keys(out.files).filter(p => /^ppt\/slideMasters\/[^/]+\.xml$/.test(p))) {
            const doc = parsePPTXXml(await out.file(path).async('text'));
            for (const node of getPPTXNodes(doc, 'sldLayoutId')) nextId = Math.max(nextId, Number(node.getAttribute('id')) + 1);
        }
        const groups = new Map();
        for (const item of native) {
            const src = item.unit.source;
            if (!groups.has(src)) groups.set(src, []);
            groups.get(src).push(item);
        }
        let groupIndex = 0;
        for (const [source, items] of groups) {
            const prefix = 'ppt/imported/process' + (++groupIndex) + '/';
            const sourceTypes = parsePPTXXml(await source.zip.file('[Content_Types].xml').async('text'));
            const slides = new Map(items.map(({unit, target}) => [unit.sourceSlidePath, target]));
            const targets = new Map(), masters = new Map();
            const xml = new XMLSerializer();
            async function copy(path, kind) {
                const target = slides.get(path) || prefix + path;
                if (kind === 'slideMaster' || kind === 'notesMaster') masters.set(target, kind);
                if (targets.has(path)) return targets.get(path);
                targets.set(path, target);
                const file = source.zip.file(path);
                if (!file) throw new Error('原版页面缺少依赖文件 ' + path);
                ensurePPTXContentType(types, sourceTypes, path, target);
                let doc = null;
                if (kind === 'slideMaster') {
                    doc = parsePPTXXml(await file.async('text'));
                    for (const layout of getPPTXNodes(doc, 'sldLayoutId')) layout.setAttribute('id', String(nextId++));
                }
                const sidecar = source.zip.file(getPPTXPartRelationshipsPath(path));
                if (sidecar) {
                    const relDoc = parsePPTXXml(await sidecar.async('text'));
                    for (const rel of getPPTXNodes(relDoc, 'Relationship')) {
                        if (rel.getAttribute('TargetMode')?.toLowerCase() === 'external') continue;
                        const relKind = rel.getAttribute('Type').split('/').pop();
                        const destination = resolvePPTXPath(getPPTXPartDirectory(path), rel.getAttribute('Target'));
                        if (relKind === 'slide' && !slides.has(destination)) {
                            // 不把跳转链接指向的其他工序页一并打进子报告。
                            if (!doc) doc = parsePPTXXml(await file.async('text'));
                            for (const name of ['hlinkClick', 'hlinkMouseOver']) {
                                for (const link of getPPTXNodes(doc, name)) if (getPPTXRelationshipId(link) === rel.getAttribute('Id')) link.remove();
                            }
                            rel.remove();
                            continue;
                        }
                        const copyTo = await copy(destination, relKind);
                        rel.setAttribute('Target', getPPTXRelativePath(getPPTXPartDirectory(target), copyTo));
                    }
                    out.file(getPPTXPartRelationshipsPath(target), xml.serializeToString(relDoc));
                }
                out.file(target, doc ? xml.serializeToString(doc) : await file.async('uint8array'));
                return target;
            }
            for (const { unit } of items) await copy(unit.sourceSlidePath, 'slide');
            for (const [path, kind] of masters) {
                if (kind === 'notesMaster' && getPPTXFirstNode(pres, 'notesMasterIdLst')) continue;
                let list = getPPTXFirstNode(pres, kind === 'slideMaster' ? 'sldMasterIdLst' : 'notesMasterIdLst');
                if (!list) {
                    list = pres.createElementNS(pres.documentElement.namespaceURI, 'p:notesMasterIdLst');
                    pres.documentElement.insertBefore(list, getPPTXFirstNode(pres, 'sldIdLst'));
                }
                const id = 'rId' + nextRel++;
                addPPTXRelationship(presRels, id, relNS + kind, getPPTXRelativePath('ppt/', path));
                const node = pres.createElementNS(pres.documentElement.namespaceURI, kind === 'slideMaster' ? 'p:sldMasterId' : 'p:notesMasterId');
                if (kind === 'slideMaster') node.setAttribute('id', String(nextId++));
                node.setAttributeNS(relNS.slice(0, -1), 'r:id', id);
                list.appendChild(node);
            }
        }
        out.file('ppt/presentation.xml', serialize(pres));
        out.file(relPath, serialize(presRels));
        out.file('[Content_Types].xml', serialize(types));
        return out.generateAsync({ type: 'blob', mimeType: mime });
    }
    window.pptProcessCodec = { read, write, pair };
})();
