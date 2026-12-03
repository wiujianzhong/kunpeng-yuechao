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
      .group{font-size:13px;font-weight:650;color:#356044;background:#eaf3ed;border-radius:5px;padding:2px 6px}
      ol,ul{list-style:none;margin:0;padding:0}li.unit{display:flex;gap:9px;align-items:flex-start;border-top:1px solid #dae4dd;padding:9px 0}
      .unit img{width:60px;height:58px;object-fit:contain;background:#f0f3f1;border-radius:5px}
      .unit .info{flex:1;min-width:0;overflow-wrap:anywhere}.caption{font-weight:550}.unit button{font-size:13px;min-height:34px;padding:4px 8px}
      .unit .actions{margin-top:4px}.edit{margin:6px 0;display:flex;gap:6px;flex-wrap:wrap}
      input[type=text]{font:inherit;font-size:16px;padding:6px 8px;min-width:0;width:min(180px,100%);border:1px solid #97ad9f;border-radius:6px}
      #proc-message{color:#8e3d12;white-space:pre-line;margin:8px 0}#proc-message:empty{margin:0}
      #proc-outputs button{display:block;margin:6px 0;max-width:100%;overflow-wrap:anywhere}
      .resultline{display:flex;align-items:center;gap:8px;margin:5px 0;overflow-wrap:anywhere}
      #proc-files{margin:8px 0}#proc-plan{margin:8px 0;white-space:pre-line;overflow-wrap:anywhere} .main{margin:8px 0}
      @media(max-width:460px){#proc-body{padding:12px}.unit img{width:48px;height:48px}.tabs button{flex:1}.line{gap:6px}}
    </style>
    <dialog id="proc-dialog" aria-labelledby="proc-title"><section id="proc-body">
      <header><h2 id="proc-title">工序工具箱</h2><button id="proc-close" type="button">返回工具</button></header>
      <nav class="tabs" aria-label="操作"><button id="proc-split" type="button">拆分总报告</button><button id="proc-merge" type="button">汇总整改</button></nav>
      <label class="picker">选择原始总报告<input id="proc-original" type="file" accept=".pptx"></label>
      <span id="proc-filename" class="file"></span>
      <section id="proc-receive" hidden><p class="help">请选择当时拆分的原文件，然后添加各工序交回的整改 PPT。</p>
       <label class="picker">添加工序回报<input id="proc-returns" type="file" multiple accept=".pptx"></label><ul id="proc-files"></ul></section>
      <p id="proc-help" class="help">按小标题自动归组。点一张照片的「从这里开始」可调整分界。</p>
      <p id="proc-message" role="status" aria-live="polite"></p>
      <div id="proc-plan"></div><button class="main" id="proc-generate" type="button" hidden></button>
      <div id="proc-outputs"></div><ol id="proc-list"></ol>
    </section></dialog>`;
    document.body.appendChild(host);
    const $ = selector => root.querySelector(selector);
    const view = $('#proc-dialog');
    const rows = $('#proc-list');
    const msg = $('#proc-message');
    let mode = 'split', original = null, sourceId = '', sourceName = '', busy = false;
    const markers = new Map(), pairs = new Map(), reports = new Map();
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
    function autoGroups() {
        let precedingHeading = '', group = '';
        return original.units.map(unit => {
            const heading = String(unit.heading || '').trim();
            const auto = heading && heading !== precedingHeading;
            if (heading) precedingHeading = heading;
            if (markers.has(unit.id)) group = markers.get(unit.id) || group;
            else if (auto) group = heading;
            return { ...unit, group };
        });
    }
    function splitUnits() {
        const units = autoGroups(), out = [];
        for (let i = 0; i < units.length; i++) {
            const first = units[i], second = units[i + 1];
            if (second && pairs.get(first.id) === second.id)
                out.push({ ...pptProcessCodec.pair(first, units[++i]), group: first.group });
            else out.push(first);
        }
        return out;
    }
    const assignment = u => ({ id: u.id, group: u.group, ...(u.pairId ? { pairId: u.pairId } : {}) });
    function restoreAssignments(assignments) {
        const units = original.units;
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
        generate.hidden = !original || (mode === 'merge' && !reports.size);
        generate.disabled = busy;
        generate.textContent = mode === 'split' ? '生成各工序 PPT' : '生成汇总 PPT';
        box.textContent = '';
        if (!original) return;
        if (mode === 'split') {
            const counts = overview(splitUnits());
            box.textContent = [...counts].map(([g,n]) => (g || '待指定工序')+'（'+n+'项）').join('　');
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
    function setMarker(unit,li) {
        rows.querySelector('.edit')?.remove();
        const edit = el('form', '', 'edit');
        const input = el('input');
        input.type='text'; input.id='proc-name'; input.maxLength=100;
        input.placeholder='输入工序名'; input.setAttribute('aria-label','工序名'); input.value=unit.group || '';
        const apply = el('button','确认'); apply.type='submit'; apply.id='proc-apply';
        function finish() { clearOutputs(); msg.textContent=''; renderSplit(unit.id); summary(); }
        edit.append(input, apply);
        if (original.units[0].id !== unit.id) edit.append(button('跟随上一项',()=>{markers.set(unit.id,'');finish();}));
        if (markers.has(unit.id)) edit.append(button('恢复自动归组',()=>{markers.delete(unit.id);finish();}));
        edit.append(button('取消',()=>edit.remove()));
        edit.onsubmit = event => {
            event.preventDefault();
            if (!input.value.trim()) {input.focus(); return;}
            markers.set(unit.id,input.value.trim());finish();
        };
        li.querySelector('.info').append(edit); input.focus();input.select();
    }
    function addThumb(parent,side) {
        const raw = side?.image || side?.poster;
        if (!raw) return;
        let src;
        if (raw instanceof Blob) {
            if (!thumbs.has(raw)) thumbs.set(raw, URL.createObjectURL(raw));
            src = thumbs.get(raw);
        } else if (typeof raw === 'string' && /^(data:image\/|blob:)/.test(raw)) src=raw;
        if (!src) return;
        const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=src;parent.append(img);
    }
    function renderSplit(focusId) {
        rows.replaceChildren();
        if (mode !== 'split' || !original) return;
        const units=splitUnits(), list=document.createDocumentFragment();
        let photoCount = 0;
        for (const [i,u] of units.entries()) {
            const li=el('li','','unit');li.dataset.unitId=u.id;
            addThumb(li,u.left); if (u.paired) addThumb(li,u.right);
            const info=el('div','','info'), top=el('div','','line');
            let position = '原第 '+u.page+' 页';
            if (u.left?.image) {
                const first = ++photoCount;
                if (u.paired && u.right?.image) photoCount++;
                position += ' · 第 '+first+(photoCount>first?'–'+photoCount:'')+' 张';
            }
            if (u.paired) position += ' · 前后对照';
            top.append(el('span',u.group || '待指定工序','group'),el('span',position,'muted'));
            info.append(top,el('div',u.left?.title || u.label || (u.sourceSlidePath?'原样保留页':'照片 '+(i+1)),'caption'));
            const actions=el('div','','actions');
            actions.append(button('从这里开始',()=>setMarker(u,li)));
            const next=units[i+1];
            if (pairs.has(u.id)) actions.append(button('取消配对',()=>{pairs.delete(u.id);clearOutputs();renderSplit(u.id);summary();}));
            else if (next && next.page===u.page && !u.paired && !next.paired && u.left?.image && next.left?.image && !u.sourceSlidePath && !next.sourceSlidePath)
                actions.append(button('与下一张配对',()=>{
                    if (u.group!==next.group) {msg.textContent='请先把两张照片归到同一工序，再合为前后对照。';return;}
                    pairs.set(u.id,next.id);clearOutputs();msg.textContent='';renderSplit(u.id);summary();
                }));
            info.append(actions);li.append(info);list.append(li);
        }
        rows.append(list);
        if (focusId) [...rows.children].find(li=>li.dataset.unitId===focusId)?.querySelector('button')?.focus({preventScroll:true});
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
        for (const url of thumbs.values()) URL.revokeObjectURL(url);
        thumbs.clear(); original=null; sourceName=''; reports.clear();
        clearOutputs(); rows.replaceChildren(); renderFiles(); summary();
        $('#proc-filename').textContent='';
        msg.textContent = sourceId && (markers.size || pairs.size) ? '再选同一份原始总报告，可恢复刚才的手工分界。' : '';
    }
    async function ready() {
        await Promise.all([pptComponents.load('processCodec'),pptComponents.load('processMeta')]);
    }
    async function readReport(file) {
        if (!/\.pptx$/i.test(file.name)) throw Error('请选择 .pptx 格式的报告。');
        try { return await pptProcessCodec.read(file); }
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
        if (original && id===sourceId) {msg.textContent='已选中这份总报告。'; return;}
        const report=await readReport(file);
        if(report.meta) throw Error('这是分发或交回的工序报告。请选择检查时的原始总报告。');
        if(!report.units.length) throw Error('这份报告没有可拆分的问题或业务页。');
        for(const url of thumbs.values()) URL.revokeObjectURL(url);
        if (id!==sourceId) { markers.clear(); pairs.clear(); }
        thumbs.clear();original=report;sourceId=id;sourceName=file.name;reports.clear();clearOutputs();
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
            const units=splitUnits(), groups=overview(units);
            if(groups.has('')) throw Error('还有内容未指定工序。请点该段第一张照片的「从这里开始」。');
            const assignments=units.map(assignment);
            for(const group of groups.keys()){
                msg.textContent='正在生成 '+group+'…';
                const title=base+'_'+group, meta={version:1,kind:'split',sourceId,group,assignments};
                const blob=await pptProcessCodec.write({title,group,meta,units:units.filter(u=>u.group===group).map(u=>({...u,heading:group}))});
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
    }
    $('#proc-original').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)task(()=>selectOriginal(f));};
    $('#proc-returns').onchange=e=>{const fs=Array.from(e.target.files);e.target.value='';if(fs.length)task(()=>receive(fs));};
    $('#proc-split').onclick=()=>setMode('split');$('#proc-merge').onclick=()=>setMode('merge');
    $('#proc-generate').onclick=()=>task(generate);
    view.addEventListener('close',releaseFiles);
    $('#proc-close').onclick=()=>{if(view.close)view.close();else {view.removeAttribute('open');releaseFiles();}};
    setMode('split');
    window.pptProcessUI={open(){
        if(view.open) return;
        if(view.showModal)view.showModal();else view.setAttribute('open','');
        $('#proc-close').focus({preventScroll:true});
    }};
})();
