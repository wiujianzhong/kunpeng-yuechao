// 工序管理只处理管理员选入的文件，工作区和本机草稿仍由原工具负责。
(() => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
    <style>
      :host{font:15px/1.5 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#24352c}
      *{box-sizing:border-box} [hidden]{display:none!important}
      dialog{border:1px solid #ccd9d0;border-radius:14px;width:min(700px,calc(100% - 20px));max-height:90vh;max-height:90dvh;padding:0;color:inherit;background:white}
      dialog::backdrop{background:#11251dc4} dialog:not([open]){display:none}
      #proc-body{padding:16px;overflow:auto;overscroll-behavior:contain} header,.tabs,.line,.actions{display:flex;gap:8px;align-items:center}
      header{justify-content:space-between} h2{font-size:21px;margin:0} h3{font-size:16px;margin:14px 0 6px}
      button,.picker{font:inherit;cursor:pointer;min-height:40px;border:1px solid #b7cbbf;border-radius:8px;background:#fff;color:#27553c;padding:6px 12px}
      button:disabled{opacity:.55;cursor:default} button:focus-visible,input:focus-visible,.picker:focus-within{outline:3px solid #47815d;outline-offset:2px}
      .tabs{margin:14px 0}.tabs button[aria-pressed=true],.main{background:#245a3d;color:white;border-color:#245a3d}
      .picker{position:relative;display:inline-flex;align-items:center}.picker input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}
      .help,.muted{margin:6px 0;color:#506257;font-size:14px}.file{overflow-wrap:anywhere}.line,.actions{flex-wrap:wrap}
      ol,ul{list-style:none;margin:0;padding:0}
      #proc-list.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .page-card,.name-card{border:1px solid #cad6cf;border-radius:9px;min-width:0;overflow:hidden;background:var(--group-background,white)}
      .page-card{background:var(--page-background,white)}
      .page-preview{display:block;width:100%;padding:0;border:0;border-radius:0;background:#eef2ef;color:#344c3d}
      .canvas{width:100%;overflow:hidden;display:grid;place-items:center;position:relative}
      .canvas:empty::before{content:"正在显示预览…";font-size:12px;color:#526258}
      .canvas svg{display:block;width:100%;height:auto}
      .page-meta,.page-choices{padding:5px 8px}.page-meta{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:13px}
      .page-meta span{color:#57665d}.page-choices{display:grid;grid-template-columns:repeat(var(--photo-columns,1),minmax(0,1fr));gap:4px;padding-top:0}
      .bands{display:flex;height:6px}.band{flex:1;background:var(--group-color,#d4dbd5)}
      .page-choices button,.detail button,.name-card .suggestion{padding:4px 7px;min-height:36px;font-size:13px}
      .chip{background:var(--group-color);border-color:var(--group-color);color:#fff;font-weight:650}
      .chip[aria-pressed=true]{box-shadow:inset 0 0 0 2px #fff}
      .page-cut[aria-pressed=true]{box-shadow:inset 0 0 0 1px currentColor;font-weight:650;background:#eef4ef}
      .page-cut{grid-column:1/-1;width:100%}.choice-title{color:#273d31;font-weight:600}
      .page-choices .chip{font-size:12px;overflow-wrap:anywhere}
      .detail{background:var(--group-background);border-left:4px solid var(--group-color);border-radius:8px;margin-top:6px;padding:9px 8px}.detail .actions{margin-top:5px}
      .detail img{width:52px;height:50px;object-fit:contain;background:#eef2ef;border-radius:4px}.detail .caption{flex:1;min-width:0;overflow-wrap:anywhere}
      .detail .photo-zoom{display:block;line-height:0;min-height:0;padding:0;cursor:zoom-in}.photo-zoom img{display:block}
      .detail .photo-zoom[aria-expanded=true]{width:100%;cursor:zoom-out}.photo-zoom[aria-expanded=true] img{width:100%;height:auto;max-height:65vh}
      #proc-body.docked{overflow:visible}#proc-body.docked #proc-actions{position:sticky;bottom:0;z-index:1;padding:4px 0 max(4px,env(safe-area-inset-bottom));margin-top:8px;border-top:1px solid #cad6cf;background:white}
      #proc-body.docked #proc-actions button{margin:0;flex:1}
      .name-card{padding:10px;margin:8px 0;border-left:5px solid var(--group-color)}
      .name-card label{display:block;font-weight:650}.name-card input{font:inherit;font-size:16px;padding:7px 9px;margin:4px 0;display:block;width:100%;border:1px solid #96aa9c;border-radius:5px}
      .name-card .suggestions{display:flex;gap:5px;flex-wrap:wrap;align-items:center;font-size:13px}
      #proc-zoom{width:min(900px,calc(100% - 12px));padding:12px}#proc-zoom .canvas{margin:8px 0;background:#eef2ef}
      #proc-zoom header{position:sticky;top:-12px;background:white;z-index:1;padding:3px 0}#proc-zoom h3{margin:0}
      #proc-message{color:#8e3d12;white-space:pre-line;margin:8px 0}#proc-message:empty{margin:0}
      #proc-outputs button{display:block;margin:6px 0;max-width:100%;overflow-wrap:anywhere}
      .resultline{display:flex;align-items:center;gap:8px;margin:5px 0;overflow-wrap:anywhere}
      #proc-files{margin:8px 0}#proc-plan{margin:8px 0;white-space:pre-line;overflow-wrap:anywhere} .main{margin:8px 0}
      @media(max-width:460px){#proc-body{padding:12px}#proc-list.grid{gap:7px}.page-meta,.page-choices{padding-left:5px;padding-right:5px}.page-choices button{padding:3px 4px}.tabs button{flex:1}.line{gap:6px}}
      @media(max-width:560px){.page-card.three-up{grid-column:1/-1}.three-up .page-choices button{min-height:44px}}
    </style>
    <dialog id="proc-dialog" aria-labelledby="proc-title"><section id="proc-body">
      <header><h2 id="proc-title">工序工具箱</h2><button id="proc-close" type="button">返回工具</button></header>
      <nav class="tabs" aria-label="操作"><button id="proc-split" type="button">拆分总报告</button><button id="proc-merge" type="button">汇总整改</button></nav>
      <label class="picker">选择原始总报告<input id="proc-original" type="file" accept=".pptx"></label>
      <span id="proc-filename" class="file"></span>
      <section id="proc-receive" hidden><p class="help">请选择当时拆分的原文件，然后添加各工序交回的整改 PPT。</p>
       <label class="picker">添加工序回报<input id="proc-returns" type="file" multiple accept=".pptx"></label><ul id="proc-files"></ul></section>
      <p id="proc-help" class="help">点页尾按钮按整页划分；同页要分开，点上一组的最后一张图。再点一次可撤销。</p>
      <p id="proc-message" role="status" aria-live="polite"></p>
      <div id="proc-plan"></div><div id="proc-actions" class="actions"><button id="proc-back" type="button" hidden>返回调整分界</button><button class="main" id="proc-generate" type="button" hidden></button></div>
      <div id="proc-outputs"></div><ol id="proc-list"></ol>
    </section></dialog>
    <dialog id="proc-zoom" aria-labelledby="proc-zoom-title"><header><h3 id="proc-zoom-title"></h3><button id="proc-zoom-close" type="button">收起大图</button></header>
      <div class="canvas" id="proc-zoom-canvas"></div><p id="proc-zoom-note" class="muted" hidden></p><div id="proc-zoom-details"></div></dialog>`;
    document.body.appendChild(host);
    const $ = selector => root.querySelector(selector);
    const view = $('#proc-dialog');
    const rows = $('#proc-list');
    const msg = $('#proc-message');
    let mode = 'split', original = null, sourceId = '', sourceName = '', busy = false;
    const cuts = new Set(), names = new Map(), pairs = new Map(), reports = new Map();
    const colors = [
        ['#a62d3b', '#f9d9dc'], ['#256d48', '#d1eddb'], ['#285da7', '#d6e6fa'],
        ['#894b14', '#fae4ca'], ['#784695', '#ecdaf6'], ['#11686e', '#ccecee']
    ];
    let phase = 'pages', observer = null, zoomed = null, originalFile = null;
    const zoom = $('#proc-zoom');
    const cards = new Map();
    const thumbs = new Map();
    let outputs = [];

    function el(tag, value, className) {
        const node = document.createElement(tag);
        if (value) node.textContent = value;
        if (className) node.className = className;
        return node;
    }
    function button(text, fn) {
        const b = el('button', text);
        b.type = 'button';
        b.addEventListener('click', event => { if (!busy) fn(event); });
        return b;
    }
    function clearOutputs() { outputs = []; $('#proc-outputs').replaceChildren(); }
    const safeName = text => String(text).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || '报告';
    function overview(units) {
        const groups = new Map();
        for (const u of units) groups.set(u.group, (groups.get(u.group) || 0) + 1);
        return groups;
    }
    // 分界记在原问题末尾，照片配对后也可按原顺序还原。
    function manualGroups() {
        const groups = [];
        let group = null;
        for (let i = 0; i < original.units.length; i++) {
            let unit = original.units[i];
            if (!group) {
                group = { first: unit.id, number: groups.length + 1, units: [] };
                groups.push(group);
            }
            const next = original.units[i+1];
            if (next && pairs.get(unit.id) === next.id) {
                unit = pptProcessCodec.pair(unit, next);
                i++;
            }
            group.units.push(unit);
            if (cuts.has(unit.pairId || unit.id)) group = null;
        }
        return groups;
    }
    const assignment = u => ({ id: u.id, group: u.group, ...(u.pairId ? { pairId: u.pairId } : {}) });
    function restoreAssignments(assignments) {
        const recorded = new Set(assignments.flatMap(a=>a.pairId ? [a.id,a.pairId] : [a.id]));
        // 旧版分发时，独立章节页有时被并入了下一页的小标题。
        const units = original.units.filter(u=>!u.legacyOmitted || recorded.has(u.id));
        let index = 0;
        const result = [];
        for (const a of assignments) {
            let u = units[index++];
            if (!u || u.id !== a.id || !a.group) throw Error('回报中的问题顺序与原报告不符，请核对文件。');
            if (a.pairId) {
                const next = units[index++];
                if (!next || next.id !== a.pairId || u.page !== next.page) throw Error('回报中的前后对照与原报告不符。');
                u = pptProcessCodec.pair(u, next);
            }
            result.push({ ...u, group: a.group });
        }
        if (index !== units.length) throw Error('回报缺少原报告的问题清单。');
        return result;
    }
    function mergedUnits() {
        if (!reports.size) return [];
        const template = reports.values().next().value.meta.assignments;
        const units = restoreAssignments(template);
        return units.map(unit => {
            const revision = reports.get(unit.group)?.byId.get(unit.id);
            return revision ? { ...revision, group: unit.group, id: unit.id } : unit;
        });
    }
    function summary() {
        const box = $('#proc-plan');
        const generate = $('#proc-generate');
        generate.hidden = !original || (mode === 'merge' ? !reports.size : !original.preview);
        const docked=mode==='split' && !generate.hidden;
        const actions=$('#proc-actions');
        if ($('#proc-body').classList.contains('docked')!==docked) {
            $('#proc-body').classList.toggle('docked',docked);
            if (docked) rows.after(actions); else box.after(actions);
        }
        generate.disabled = busy;
        generate.textContent = mode === 'merge' ? '生成汇总 PPT' : phase === 'pages' ? '下一步，填写工序名称' : '生成各工序 PPT';
        $('#proc-back').hidden = !(original && mode === 'split' && phase === 'names');
        $('#proc-help').textContent = phase === 'names' ? '请确认各组工序名称，可选用组内小标题，也可以自己填写。' : '点「到此页结束」按页划分；同一页要分开，点上一组的最后一张图。再点一次可撤销。';
        box.textContent = '';
        if (!original) return;
        if (mode === 'split') {
            if (original.preview) box.textContent = '共 '+original.pages.length+' 页 · 已划为 '+manualGroups().length+' 组';
            return;
        }
        if (!reports.size) return;
        const baseline = restoreAssignments(reports.values().next().value.meta.assignments);
        box.textContent = [...overview(baseline)].map(([g,total]) => {
            const r = reports.get(g);
            if (!r) return g+' · 未交回，保留原报告 '+total+' 项';
            const missing = total-r.byId.size;
            return g+' · 已交回 '+r.byId.size+' 项'+(missing ? '，其余 '+missing+' 项保留原内容' : '');
        }).join('\n');
    }
    function addThumb(parent,side,label) {
        const raw = side?.image || side?.poster;
        if (!raw) return;
        let src;
        if (raw instanceof Blob) {
            if (!thumbs.has(raw)) thumbs.set(raw, URL.createObjectURL(raw));
            src = thumbs.get(raw);
        } else if (typeof raw === 'string' && /^(data:image\/|blob:)/.test(raw)) src=raw;
        if (!src) return;
        const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=src;
        const toggle=button('',()=>{
            const expanded=toggle.getAttribute('aria-expanded')!=='true';
            toggle.setAttribute('aria-expanded',String(expanded));
            toggle.setAttribute('aria-label',(expanded?'收起照片，':'放大照片，')+label);
        });
        toggle.className='photo-zoom';toggle.setAttribute('aria-expanded','false');
        toggle.setAttribute('aria-label','放大照片，'+label);toggle.append(img);parent.append(toggle);
    }
    function color(node, group) {
        const [accent, background] = groupColors(group);
        node.style.setProperty('--group-color', accent);
        node.style.setProperty('--group-background', background);
    }
    function groupColors(group) {
        return colors[(group.number - 1) % colors.length];
    }
    function pageEntries() {
        const pages = new Map(original.pages.map(p => [p.page, []]));
        for (const group of manualGroups())
            for (const unit of group.units) pages.get(unit.page).push({ unit, group });
        return pages;
    }
    function draw(page, canvas) {
        if (!canvas.isConnected || !original?.preview) return;
        const renderer = original.preview;
        canvas.replaceChildren();
        Promise.resolve().then(() => {
            if (canvas.isConnected && original?.preview === renderer) return renderer.render(page, canvas);
        }).then(()=>{
            if (zoomed===page && canvas.id==='proc-zoom-canvas' && original?.preview===renderer) {
                const note=$('#proc-zoom-note');
                note.textContent=canvas.dataset.previewNote || '';note.hidden=!note.textContent;
            }
        }).catch(() => {
            if (canvas.isConnected && original?.preview === renderer && (canvas.id!=='proc-zoom-canvas' || zoomed===page))
                canvas.textContent = '此页预览未能显示，请重新打开放大图。';
        });
    }
    function sizeCanvas(canvas) {
        const size = original.slideSize;
        canvas.style.aspectRatio = size.width + ' / ' + size.height;
    }
    function setCut(unit) {
        const id = unit.pairId || unit.id;
        if (id === original.units[original.units.length-1].id) return;
        if (cuts.has(id)) cuts.delete(id); else cuts.add(id);
        changed();
    }
    function changed() {
        clearOutputs(); msg.textContent = '';
        refreshMarks(); summary();
    }
    function itemName(unit, i, entries) {
        if (unit.sourceSlidePath) return '整页';
        if (unit.paired) return '前后对照';
        return entries.length === 1 ? '照片' : '图'+(unit.photoNumber || i+1);
    }
    function cutButton(unit, label, group, isPage) {
        const end = unit.pairId || unit.id, active = cuts.has(end);
        const b = button(label, () => setCut(unit));
        b.className = isPage ? 'page-cut' : 'chip';
        if (isPage) b.dataset.endPage = unit.page; else b.dataset.cutAfter = end;
        b.setAttribute('aria-pressed', String(active));
        b.setAttribute('aria-label', '第'+unit.page+'页 '+label+'，'+(active ? '取消此处分界' : '本组到此结束'));
        b.disabled = end === original.units[original.units.length-1].id;
        color(b,group);
        return b;
    }
    function fillChoices(container, entries) {
        container.replaceChildren();
        container.style.setProperty('--photo-columns', String(Math.min(3, entries.length || 1)));
        if (!entries.length) {container.append(el('span','仅供预览','muted'));return;}
        entries.forEach(({unit,group}, i) => {
            const label = itemName(unit,i,entries)+'·'+group.number+'组';
            container.append(cutButton(unit,label,group,false));
        });
        const {unit,group} = entries[entries.length-1];
        const end = unit.pairId || unit.id;
        if (end !== original.units[original.units.length-1].id)
            container.append(cutButton(unit,cuts.has(end)?'撤销页尾分界':'到此页结束',group,true));
    }
    function zoomDetails(page, entries) {
        const box = $('#proc-zoom-details'); box.replaceChildren();
        if (!entries.length) {box.append(el('p','本页仅供预览。','muted'));return;}
        const allUnits = manualGroups().flatMap(g=>g.units);
        entries.forEach(({unit,group}, i) => {
            const item = el('section','','detail'), line = el('div','','line'), actions = el('div','','actions');
            color(item,group);
            const label='第'+page+'页'+itemName(unit,i,entries);
            addThumb(line,unit.left,label+(unit.paired?'，整改前':''));
            if(unit.paired) addThumb(line,unit.right,label+'，整改后');
            line.append(el('span','第'+group.number+'组 · '+itemName(unit,i,entries)+'　'+(unit.left?.title || unit.label || ''),'caption'));
            const end = unit.pairId || unit.id;
            const isLast=end===original.units[original.units.length-1].id;
            const finish=cutButton(unit, isLast?'报告末项':cuts.has(end)?'撤销此处分界':'本组到此结束', group,false);
            finish.setAttribute('aria-label','原第'+page+'页'+itemName(unit,i,entries)+'，'+finish.textContent);
            actions.append(finish);
            const index=allUnits.findIndex(u=>u.id===unit.id);
            if (index>0) {
                const previous=allUnits[index-1], startActive=cuts.has(previous.pairId || previous.id);
                const start=button(startActive?'撤销本组起点':'从这张开始新组',()=>setCut(previous));
                start.dataset.startBefore=unit.id;start.setAttribute('aria-pressed',String(startActive));
                start.setAttribute('aria-label','原第'+page+'页'+itemName(unit,i,entries)+'，'+start.textContent);
                actions.append(start);
            }
            if (pairs.has(unit.id)) actions.append(button('取消配对',()=>{pairs.delete(unit.id);changed();}));
            else {
                const next = entries[i+1];
                if (next && !unit.paired && !next.unit.paired && unit.left?.image && next.unit.left?.image && !unit.sourceSlidePath && !next.unit.sourceSlidePath) {
                    const pairButton=button('与下一张配为前后对照',()=>{pairs.set(unit.id,next.unit.id);changed();});
                    if (group !== next.group) {pairButton.disabled=true;pairButton.textContent='撤销两图分界后可配对';}
                    actions.append(pairButton);
                }
            }
            item.append(line,actions); box.append(item);
        });
    }
    function closeZoom() {
        if (zoom.open) {if (zoom.close) zoom.close();else zoom.removeAttribute('open');}
        zoomed=null;
        $('#proc-zoom-canvas').replaceChildren();$('#proc-zoom-note').hidden=true;$('#proc-zoom-details').replaceChildren();
        for (const url of thumbs.values()) URL.revokeObjectURL(url);
        thumbs.clear();
    }
    function openPage(page) {
        zoomed=page;
        $('#proc-zoom-title').textContent='原报告第 '+page+' 页';
        if (zoom.showModal) zoom.showModal();else zoom.setAttribute('open','');
        const canvas=$('#proc-zoom-canvas');sizeCanvas(canvas);draw(page,canvas);
        zoomDetails(page,pageEntries().get(page));
        zoom.scrollTop=0;
    }
    function refreshMarks() {
        if (!original || phase !== 'pages' || mode !== 'split') return;
        const pages = pageEntries();
        for (const [page, {card,bands,choices}] of cards) {
            const entries = pages.get(page);
            card.classList.toggle('three-up', entries.length >= 3);
            bands.replaceChildren();
            for (const {group} of entries) {const band=el('span','','band');color(band,group);bands.append(band);}
            const backgrounds = entries.map(({group}) => groupColors(group)[1]);
            const stops = backgrounds.map((shade, i) =>
                shade+' '+(i*100/backgrounds.length)+'%, '+shade+' '+((i+1)*100/backgrounds.length)+'%');
            const background = new Set(backgrounds).size > 1 ? 'linear-gradient(to right,'+stops.join(',')+')' : backgrounds[0];
            card.style.setProperty('--page-background',background || '');
            fillChoices(choices,entries);
        }
        if (zoomed !== null) zoomDetails(zoomed,pages.get(zoomed));
    }
    function stopPreview() {
        observer?.disconnect(); observer=null; cards.clear(); closeZoom();
        rows.replaceChildren();
    }
    function groupSubtitles(group) {
        const votes=new Map();
        for (const unit of group.units) {
            const title=String(unit.heading || '').trim();
            if (!title) continue;
            if (!votes.has(title)) votes.set(title,new Set());
            votes.get(title).add(unit.page);
        }
        return [...votes].sort((a,b)=>b[1].size-a[1].size).map(([title])=>title);
    }
    function nameFor(group, subtitles) {
        return names.has(group.first) ? names.get(group.first).trim() : ((subtitles || groupSubtitles(group))[0] || '').slice(0,100);
    }
    function renderNames() {
        for (const group of manualGroups()) {
            const card=el('li','','name-card'), label=el('label'), input=el('input');
            const subtitles=groupSubtitles(group);
            const last = group.units[group.units.length-1], start = group.units[0].page;
            label.textContent='第'+group.number+'组 · 原第'+start+(last.page!==start?'–'+last.page:'')+'页 · 工序名称';
            input.type='text';input.maxLength=100;input.placeholder='填写工序名称';input.dataset.groupName=group.number;
            input.value=nameFor(group,subtitles);
            input.oninput=()=>{names.set(group.first,input.value);clearOutputs();msg.textContent='';};
            label.append(input);card.append(label);color(card,group);
            if (subtitles.length) {
                const suggestions=el('div','','suggestions');suggestions.append(el('span','本组小标题'));
                for (const title of subtitles) {
                    const choose=button(title,()=>{input.value=title.slice(0,100);input.oninput();});
                    choose.className='suggestion';suggestions.append(choose);
                }
                card.append(suggestions);
            }
            rows.append(card);
        }
    }
    function renderSplit() {
        stopPreview(); rows.className='';
        if (mode !== 'split' || !original?.preview) return;
        if (phase === 'names') {renderNames();return;}
        rows.className='grid';
        if (typeof IntersectionObserver === 'function') observer=new IntersectionObserver(records=>{
            for (const r of records) {
                const c=r.target;
                if (r.isIntersecting && !c.hasChildNodes()) draw(Number(c.dataset.renderPage),c);
                else if (!r.isIntersecting) c.replaceChildren();
            }
        },{root:view,rootMargin:'300px'});
        for (const {page} of original.pages) {
            const li=el('li','','page-card'), bands=el('div','','bands'), choices=el('div','','page-choices');
            const preview=button('',()=>openPage(page)), canvas=el('div','','canvas');
            const meta=el('div','','page-meta');
            li.dataset.page=page;preview.className='page-preview';preview.dataset.previewPage=page;
            preview.setAttribute('aria-label','放大原第'+page+'页');
            canvas.dataset.renderPage=page;sizeCanvas(canvas);preview.append(canvas);
            meta.append(el('strong','第 '+page+' 页'),el('span','点图放大'));
            li.append(bands,preview,meta,choices);rows.append(li);cards.set(page,{card:li,bands,choices});
            if (observer) observer.observe(canvas);else draw(page,canvas);
        }
        refreshMarks();
    }
    function renderFiles() {
        const list=$('#proc-files');list.replaceChildren();
        for(const [g,r] of reports){
            const li=el('li','','resultline');li.append(el('span',g+' · '+r.name),button('移除',()=>{
                reports.delete(g);clearOutputs();msg.textContent='';renderFiles();summary();
            }));list.append(li);
        }
    }
    function setMode(next) {
        if(busy) return;
        mode=next;msg.textContent='';clearOutputs();
        $('#proc-split').setAttribute('aria-pressed',String(mode==='split'));
        $('#proc-merge').setAttribute('aria-pressed',String(mode==='merge'));
        $('#proc-receive').hidden=mode!=='merge';$('#proc-help').hidden=mode!=='split';
        renderSplit();renderFiles();summary();
        if (mode==='split' && original && !original.preview) task(async()=>{
            msg.textContent='正在读取各页预览…';
            original=await readReport(originalFile,true);
            renderSplit(); msg.textContent='';
        });
    }
    async function task(fn) {
        if(busy) return;
        busy=true;
        for(const id of ['proc-original','proc-returns','proc-split','proc-merge','proc-generate']) $('#'+id).disabled=true;
        for(const box of [rows,$('#proc-files'),$('#proc-outputs')]) box.inert=true;
        try {await fn();}
        catch(err) {msg.textContent=err.message || '处理失败，请重新选择文件。';}
        finally {
            busy=false;
            for(const id of ['proc-original','proc-returns','proc-split','proc-merge','proc-generate']) $('#'+id).disabled=false;
            for(const box of [rows,$('#proc-files'),$('#proc-outputs')]) box.inert=false;
            if (view.open) summary(); else releaseFiles();
        }
    }
    // 退出管理界面后释放总稿、回报和下载文件，只记住当前页内轻量的手工分界。
    function releaseFiles() {
        if (busy || view.open) return;
        stopPreview(); original?.preview?.dispose();
        original=null; originalFile=null; sourceName=''; phase='pages'; reports.clear();
        clearOutputs(); rows.replaceChildren(); renderFiles(); summary();
        $('#proc-filename').textContent='';
        msg.textContent = sourceId && (cuts.size || pairs.size || names.size) ? '再选同一份原始总报告，可恢复刚才的手工分界。' : '';
    }
    async function ready() {
        await Promise.all([pptComponents.load('processCodec'),pptComponents.load('processMeta')]);
    }
    async function readReport(file, preview = false) {
        if (!/\.pptx$/i.test(file.name)) throw Error('请选择 .pptx 格式的报告。');
        try { return await pptProcessCodec.read(file,{preview}); }
        catch (err) {
            if (/[㐀-鿿]/.test(err.message || '')) throw err;
            throw Error(file.name+' 无法完整读取，请确认它是有效的 PPTX 文件。');
        }
    }
    async function selectOriginal(file) {
        if (!file) return;
        msg.textContent='正在读取原始总报告…';await ready();
        const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
        const id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
        if (original && id===sourceId && (mode==='merge' || original.preview)) {msg.textContent='已选中这份总报告。'; return;}
        const report=await readReport(file, mode==='split');
        if(report.meta || !report.units.length) {
            report.preview?.dispose();
            throw Error(report.meta ? '这是分发或交回的工序报告。请选择检查时的原始总报告。' : '这份报告没有可拆分的问题或业务页。');
        }
        stopPreview(); original?.preview?.dispose();
        if (id!==sourceId) { cuts.clear(); pairs.clear(); names.clear(); }
        original=report;originalFile=file;sourceId=id;sourceName=file.name;phase='pages';reports.clear();clearOutputs();
        $('#proc-filename').textContent=file.name;msg.textContent='';
        renderSplit();renderFiles();
    }
    async function receive(files) {
        if (!original) throw Error('请先选择当时拆分的原始总报告。');
        await ready();
        const staged=new Map(reports);
        for(const file of files){
            msg.textContent='正在核对 '+file.name+'…';
            const report=await readReport(file), m=report.meta;
            if(!m || m.kind!=='return') throw Error(file.name+' 不是从工序报告生成的整改回报。请在原工具中导入分发文件，补好整改后保存。');
            if(m.sourceId!==sourceId) throw Error(file.name+' 来自另一份总报告。');
            if(staged.has(m.group)) throw Error(m.group+' 已经添加。要更换回报，请先移除旧文件。');
            const list=restoreAssignments(m.assignments);
            const other=staged.values().next().value;
            if(other && JSON.stringify(other.meta.assignments.map(assignment))!==JSON.stringify(m.assignments.map(assignment)))
                throw Error('两份回报采用不同的工序划分，请使用同一批分发的文件。');
            const valid=new Set(list.filter(u=>u.group===m.group).map(u=>u.id));
            if(!valid.size) throw Error('回报中的工序与原报告不符。');
            const byId=new Map();
            for(const u of report.units){
                if(!valid.has(u.id)||byId.has(u.id)) throw Error(file.name+' 的问题标记重复或无法对应，请核对后再添加。');
                byId.set(u.id,u);
            }
            staged.set(m.group,{name:file.name,meta:m,byId});
        }
        reports.clear();for(const [group,r] of staged) reports.set(group,r);
        clearOutputs();renderFiles();msg.textContent='';
    }
    async function generate(){
        if(!original) return;
        await ready();clearOutputs();
        const base=safeName(sourceName.replace(/\.pptx$/i,''));
        const result=[];
        if(mode==='split'){
            const groups=manualGroups();
            const assignments=groups.flatMap(g=>{
                const group=nameFor(g);
                return g.units.map(u=>assignment({...u,group}));
            });
            for(const g of groups){
                const group=nameFor(g);
                msg.textContent='正在生成 '+group+'…';
                const title=base+'_'+group, meta={version:1,kind:'split',sourceId,group,assignments};
                const blob=await pptProcessCodec.write({title,group,meta,units:g.units.map(u=>({...u,group,heading:group}))});
                result.push({label:group,file:safeName(title)+'.pptx',blob});
            }
        } else {
            if(!reports.size) throw Error('请先添加工序回报。');
            msg.textContent='正在按原检查顺序生成汇总报告…';
            const title=base+'_整改汇总_'+formatToday();
            const blob=await pptProcessCodec.write({title,units:mergedUnits().map(u=>({...u,heading:u.group})),group:''});
            result.push({label:'汇总',file:safeName(title)+'.pptx',blob});
        }
        outputs=result;msg.textContent=mode==='split'
            ? '工序报告已生成。请分别保存并分发，同事用「导入PPT → 整改」补照。汇总时再选同一份原始总报告。'
            : '汇总报告已生成，点下方按钮保存。';
        const out=$('#proc-outputs');
        for(const file of outputs) out.append(button('保存'+file.label+'PPT',()=>downloadBlob(file.blob,file.file)));
        out.scrollIntoView({block:'nearest'});
    }
    $('#proc-original').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)task(()=>selectOriginal(f));};
    $('#proc-returns').onchange=e=>{const fs=Array.from(e.target.files);e.target.value='';if(fs.length)task(()=>receive(fs));};
    $('#proc-split').onclick=()=>setMode('split');$('#proc-merge').onclick=()=>setMode('merge');
    $('#proc-generate').onclick=()=>{
        if (busy) return;
        if (mode==='split') {
            if (phase==='pages') {
                phase='names';msg.textContent='';renderSplit();summary();
                view.scrollTop=0;
                return;
            }
            const seen=new Map();
            for(const group of manualGroups()) {
                const name=nameFor(group);
                const key=safeName(name).toLowerCase();
                if(!name || seen.has(key)) {
                    msg.textContent=!name?'请填写第'+group.number+'组的工序名称。':'第'+group.number+'组与第'+seen.get(key)+'组的保存名称相同，请为其中一组加上区域或编号。';
                    rows.querySelector('[data-group-name="'+group.number+'"]').focus();
                    return;
                }
                seen.set(key,group.number);
            }
        }
        task(generate);
    };
    $('#proc-back').onclick=()=>{if(!busy){phase='pages';msg.textContent='';clearOutputs();renderSplit();summary();}};
    $('#proc-zoom-close').onclick=closeZoom;
    zoom.addEventListener('cancel',e=>{e.preventDefault();closeZoom();});
    view.addEventListener('close',releaseFiles);
    $('#proc-close').onclick=()=>{if(view.close)view.close();else {view.removeAttribute('open');releaseFiles();}};
    setMode('split');
    window.pptProcessUI={open(){
        if(view.open) return;
        if(view.showModal)view.showModal();else view.setAttribute('open','');
        $('#proc-close').focus({preventScroll:true});
    }};
})();
