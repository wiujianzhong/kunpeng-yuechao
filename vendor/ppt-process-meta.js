// 使用标准 Office 自定义文档属性，把工序问题与原检查报告对应起来。
(() => {
    const part = 'docProps/custom.xml';
    const propertyName = 'XiaowuProcessReport';
    const propertiesNS = 'http://schemas.openxmlformats.org/officeDocument/2006/custom-properties';
    const valuesNS = 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes';
    const relType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties';
    const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    const invalid = () => new Error('工序报告的归属记录不完整或已被改动，请使用原分发文件，避免把问题归错工序。');
    const isText = value => typeof value === 'string' && value.trim().length > 0;
    const emptySlide = () => ({ ids: [], paired: false });
    const sideNames = ['left', 'right', 'third'];

    function check(meta) {
        if (!meta || meta.version !== 1 || !['split', 'return'].includes(meta.kind)
            || !/^[0-9a-f]{64}$/i.test(meta.sourceId) || !isText(meta.group)
            || !Array.isArray(meta.assignments) || !Array.isArray(meta.slides)) throw invalid();
        const assigned = new Set(), all = new Set();
        for (const item of meta.assignments) {
            if (!item || !isText(item.id) || !isText(item.group) || all.has(item.id)) throw invalid();
            all.add(item.id);
            if (item.pairId !== undefined) {
                if (!isText(item.pairId) || all.has(item.pairId)) throw invalid();
                all.add(item.pairId);
            }
            if (item.group === meta.group) assigned.add(item.id);
        }
        if (!assigned.size) throw invalid();
        for (const slide of meta.slides) {
            if (!slide || !Array.isArray(slide.ids) || typeof slide.paired !== 'boolean'
                || slide.ids.length > sideNames.length || (slide.paired || slide.preserved) && slide.ids.length !== 1) throw invalid();
            for (const id of slide.ids) if (!assigned.delete(id)) throw invalid();
        }
        if (assigned.size) throw new Error('工序报告中缺少原问题，请保留所有已分发的问题后再导出。');
    }

    async function slideKeys(zip) {
        const doc = parsePPTXXml(await zip.file('ppt/presentation.xml').async('text'));
        const list = Array.from(doc.documentElement.children).find(node => node.localName === 'sldIdLst');
        const keys = Array.from(list?.children || []).filter(node => node.localName === 'sldId').map(node => node.getAttribute('id'));
        if (keys.some(key => !key) || new Set(keys).size !== keys.length) throw invalid();
        return keys;
    }

    async function read(zip, properties) {
        const custom = zip.file(part);
        if (!custom) return null;
        const xml = properties ?? await custom.async('text');
        if (!xml.includes(propertyName)) return null;
        const doc = parsePPTXXml(xml);
        const field = getPPTXNodes(doc, 'property').find(node => node.getAttribute('name') === propertyName);
        if (!field) return null;
        let meta;
        try { meta = JSON.parse(field.textContent); } catch { throw invalid(); }
        check(meta);
        const keys = await slideKeys(zip);
        if (meta.slides.length !== keys.length) throw invalid();
        const bySlide = new Map(meta.slides.map(s => [s.slideId, s]));
        // PowerPoint 调整页序时通常保留页面 ID。对不上时停止，避免按页码猜归属。
        if (bySlide.size !== keys.length || keys.some(key => !bySlide.has(key))) throw invalid();
        meta.slides = keys.map(key => bySlide.get(key));
        return meta;
    }

    async function write(blob, meta) {
        check(meta);
        await pptComponents.load('zip');
        const zip = await JSZip.loadAsync(blob);
        const keys = await slideKeys(zip);
        if (meta.slides.length !== keys.length) throw invalid();
        const saved = { ...meta, slides: meta.slides.map((s, i) => ({ ...s, slideId: keys[i] })) };
        const partFile = zip.file(part);
        const doc = partFile ? parsePPTXXml(await partFile.async('text'))
            : document.implementation.createDocument(propertiesNS, 'Properties', null);
        const fields = getPPTXNodes(doc, 'property');
        let field = fields.find(node => node.getAttribute('name') === propertyName);
        if (!field) {
            field = doc.createElementNS(propertiesNS, 'property');
            field.setAttribute('fmtid', '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}');
            field.setAttribute('pid', String(1 + Math.max(1, ...fields.map(node => Number(node.getAttribute('pid')) || 0))));
            field.setAttribute('name', propertyName);
            doc.documentElement.appendChild(field);
        }
        const value = doc.createElementNS(valuesNS, 'vt:lpwstr');
        value.textContent = JSON.stringify(saved);
        field.replaceChildren(value);
        const serializer = new XMLSerializer();
        zip.file(part, serializer.serializeToString(doc));
        const types = parsePPTXXml(await zip.file('[Content_Types].xml').async('text'));
        if (!getPPTXNodes(types, 'Override').some(node => node.getAttribute('PartName') === '/' + part)) {
            const tag = types.createElementNS(types.documentElement.namespaceURI, 'Override');
            tag.setAttribute('PartName', '/' + part);
            tag.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.custom-properties+xml');
            types.documentElement.appendChild(tag);
            zip.file('[Content_Types].xml', serializer.serializeToString(types));
        }
        const rels = parsePPTXXml(await zip.file('_rels/.rels').async('text'));
        if (!getPPTXNodes(rels, 'Relationship').some(node => node.getAttribute('Type') === relType)) {
            addPPTXRelationship(rels, 'rId' + getPPTXNextRelationshipNumber(rels), relType, part);
            zip.file('_rels/.rels', serializer.serializeToString(rels));
        }
        return zip.generateAsync({ type: 'blob', mimeType: mime });
    }

    async function employeeRows(zip, paths, slideSize, toolReport, mode, meta) {
        const rows = [], preservedSlides = [], checked = new Set();
        for (let i = 0; i < paths.length; i++) {
            const { ids, paired, preserved } = meta.slides[i];
            if (!ids.length) continue;
            if (preserved) {
                await checkPPTXPreservedParts(zip, paths[i], checked);
                preservedSlides.push({ sourceSlidePath: paths[i], afterIssueCount: rows.length,
                    processSlide: { ids, paired: false, preserved: true } });
                continue;
            }
            // 嘉新按检查页原位置对应分发编号，不能用过滤后的数组下标替代缺失的照片。
            if (mode === 'rectify' && typeof readPPTXRectification === 'function') {
                const result = await extractItemsFromPPTXSlide(zip, paths[i], slideSize, i === 0, toolReport, 'process-rectify', meta.slides[i]);
                const parts = result.rows || [];
                const byPosition = new Map(parts.map(row => [row.sourceIndex, row]));
                if (byPosition.size !== parts.length || parts.length > ids.length) {
                    throw new Error('第 ' + (i + 1) + ' 页的照片与分发编号不一致，请核对原工序报告。');
                }
                for (const [index, id] of ids.entries()) {
                    const row = byPosition.get(index);
                    if (!row?.left?.image && !row?.left?.video) {
                        throw new Error('第 ' + (i + 1) + ' 页缺少第 ' + (index + 1) + ' 张问题照片，请恢复原图后再导入整改。');
                    }
                    rows.push({ processName: row.processName, left: row.left, right: paired ? row.right : null,
                        layout: 2, descMerged: false, processSlide: { ids: [id], paired: true } });
                }
                continue;
            }
            const result = await extractItemsFromPPTXSlide(zip, paths[i], slideSize, false, toolReport, 'edit');
            const row = result.rows?.[0];
            if (!row || result.shouldPreserve || result.rows.length !== 1) {
                throw new Error('第 ' + (i + 1) + ' 页的工序问题版式已变化，请用原分发文件补充整改。');
            }
            if (!paired && row.count && row.count !== ids.length) throw invalid();
            if (!paired && sideNames.slice(0, ids.length).some(key => !row[key]?.image && !row[key]?.video)) throw invalid();
            if (paired || mode === 'edit') {
                const pairOnReturn = paired || (ids.length === 1 && !row.count);
                // 工序回报只展示已分发的格子，尾页不足三张时不提示添加额外问题。
                rows.push({ ...row, layout: pairOnReturn ? 2 : ids.length, processSlide: { ids, paired: pairOnReturn } });
            } else {
                // 每张独立问题照都带着自己的原编号进入整改前后对照页。
                for (const [index, id] of ids.entries()) {
                    const side = row[sideNames[index]];
                    rows.push({ processName: row.processName, left: side, right: null, layout: 2, descMerged: false,
                        processSlide: { ids: [id], paired: true } });
                }
            }
        }
        const { sourceId, group, assignments } = meta;
        return { rows, preservedSlides, slideSize, processReport: { sourceId, group, assignments } };
    }

    async function writeReturn(blob, report, issues, preserved) {
        const rows = issues.map((node, i) => {
            if (!node.processSlide) throw new Error('第 ' + (i + 1) + ' 个填写页是新增页，无法对应原问题。请把整改结果放在对应问题的右侧，并移除额外页。');
            const rowId = node.id.slice(6);
            for (const side of sideNames.slice(0, node.processSlide.ids.length)) {
                if (!window[side + 'Image-' + rowId] && !window[side + 'Video-' + rowId]) {
                    throw new Error('第 ' + (i + 1) + ' 个填写页缺少原问题的照片或视频，请恢复后再导出，以便按原问题汇总。');
                }
            }
            if (!node.processSlide.paired && sideNames.slice(node.processSlide.ids.length).some(side =>
                window[side + 'Image-' + rowId] || window[side + 'Video-' + rowId] || document.getElementById(side + 'Desc-' + rowId)?.value.trim())) {
                throw new Error('第 ' + (i + 1) + ' 个填写页有额外问题，无法对应原分发记录，请移除后再导出。');
            }
            return node.processSlide;
        });
        const slides = [emptySlide()];
        // 按原样页在导出器中的实际插入位置写入编号。
        for (let i = 0; i <= rows.length; i++) {
            for (const original of preserved) {
                if (Math.min(original.afterIssueCount, rows.length) === i) {
                    if (!original.processSlide) throw invalid();
                    slides.push(original.processSlide);
                }
            }
            if (i < rows.length) slides.push(rows[i]);
        }
        slides.push(emptySlide());
        return write(blob, { ...report, version: 1, kind: 'return', slides });
    }

    window.pptProcessMeta = { read, write, employeeRows, writeReturn };
})();
