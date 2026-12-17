// 一条问题始终携带自己的说明、原图、标注和草稿键。排版只移动引用。
const PPT_SLOTS = ['left', 'right', 'third'];
let defaultLayout = 2;
let layoutUndo = null;
const layoutDialog = document.getElementById('layout-dialog');
const layoutResult = document.getElementById('layout-result');
const pageNode = id => document.getElementById('issue-' + id);
const pageList = () => Array.from(document.getElementById('issues-container').children);
const validLayout = n => [1, 2, 3].includes(Number(n)) ? Number(n) : 2;
function getDefaultLayout() { return defaultLayout; }
function setDefaultLayout(n) {
    defaultLayout = validLayout(n);
    document.querySelectorAll('[data-per-page]').forEach(button => {
        button.setAttribute('aria-pressed', Number(button.dataset.perPage) === defaultLayout);
    });
}
function getIssueTypes(id) {
    return PPT_SLOTS.slice(0, validLayout(pageNode(id)?.dataset.layout));
}
function isLayoutLocked(node) {
    return Boolean(window.pptProcessReport || node.processSlide || node.dataset.importSourceName || node.dataset.paired === 'true');
}
function hasIssueContent(id, type) {
    return Boolean(window[type+'Image-'+id] || window[type+'Video-'+id] ||
        draftPendingMedia.has(getDraftMediaKey(id, type)) || document.getElementById(type+'Desc-'+id)?.value.trim());
}
function refreshLayoutAddButton(id) {
    const node = pageNode(id);
    const button = node.querySelector('.add-to-page');
    const count = Number(node.dataset.layout);
    button.hidden = isLayoutLocked(node) || count >= 3;
    if (!button.hidden) button.textContent = '＋ 本页添加第 ' + (count + 1) + ' 个问题';
}
function applyIssueLayout(id, n, custom = false) {
    const node = pageNode(id);
    const paired = node.dataset.importSourceName || node.dataset.paired === 'true' || node.processSlide?.paired;
    const count = paired ? 2 : validLayout(n);
    node.dataset.layout = count;
    node.dataset.layoutCustom = String(!paired && Boolean(custom));
    node.style.setProperty('--issue-columns', count);
    const locked = isLayoutLocked(node);
    const menu = node.querySelector('.page-layout-trigger');
    menu.hidden = locked;
    menu.textContent = '本页 ' + count + ' 个';
    node.querySelector('.layout-custom-tag').hidden = locked || !custom;
    const remove = node.querySelector('[onclick^="removeIssue"]');
    if (remove) remove.hidden = Boolean(window.pptProcessReport);
    node.querySelectorAll('.media-slot').forEach((slot,i) => {
        slot.hidden = i >= count;
        const merge = slot.querySelector('.desc-merge-button');
        if (merge) merge.hidden = count !== 2 || i > 1 || !!paired;
    });
    refreshLayoutAddButton(id);
    window.pptMobileView?.refresh(id);
}
function refreshLayoutControls() {
    const report = Boolean(window.pptProcessReport);
    const pages = pageList();
    document.getElementById('layout-bar').hidden = report || (pages.length > 0 && pages.every(isLayoutLocked));
    document.getElementById('batch-dropzone').hidden = report;
    document.getElementById('add-pages-count').closest('form').hidden = report;
    document.getElementById('layout-preview').disabled = !pages.length && !importedPPTX?.preservedSlides.length;
}
function resetLayoutHistory() {
    layoutUndo = null;
    layoutResult.hidden = true;
}
function getLayoutPages() {
    const originals = importedPPTX?.preservedSlides || [];
    return pageList().map((node,index) => {
        const id = node.id.slice(6);
        const slots = getIssueTypes(id).map(type => {
            const key = getDraftMediaKey(id, type);
            return { key, image: window[type+'Image-'+id], video: window[type+'Video-'+id],
                name: window[type+'VideoName-'+id], desc: document.getElementById(type+'Desc-'+id).value,
                pending: draftPendingMedia.get(key), thumb: photoPreviews.get(key)?.blob };
        });
        return { id, slots, title: document.getElementById('process-'+id).value, capacity: slots.length,
            editSource: node.dataset.editSourceName || '', custom: node.dataset.layoutCustom === 'true',
            section: originals.filter(p => p.afterIssueCount <= index).length,
            locked: isLayoutLocked(node), keepBlank: node.dataset.keepBlank === 'true', merged: isIssueDescriptionMerged(id) };
    });
}
function pageItems(page) {
    return page.slots.filter(item => item.image || item.video || item.pending || (!page.merged && item.desc.trim()));
}
function sameSection(a,b) {
    return a.section === b.section && a.title.trim() === b.title.trim() && a.editSource === b.editSource;
}
function arrangedPage(base, slots, capacity, custom = false) {
    return { ...base, id: null, slots, capacity, custom, merged: false };
}
// 原版附页、工序边界、明确留空的页面与整改对照均不能被跨越。
function repaginate(pages, n, preserve) {
    const output = [];
    let base, items = [];
    function flush() {
        for (let i=0; i<items.length; i+=n) output.push(arrangedPage(base, items.slice(i,i+n), n));
        items = [];
        base = null;
    }
    for (const page of pages) {
        const entries = pageItems(page);
        if (page.locked || (preserve && (page.custom || page.merged)) || (page.merged && n === 2)) {
            flush();
            output.push(page);
        } else if (!entries.length) {
            flush();
            // 没有媒体的合并说明也要跟随分页保存。
            const text = page.slots.find(s => s.desc.trim());
            output.push(arrangedPage(page, text ? [text] : [], n));
        } else {
            if (base && !sameSection(page,base)) flush();
            base ||= page;
            items.push(...entries);
        }
    }
    flush();
    return output;
}
function mountLayoutPage(page) {
    if (page.id && pageNode(page.id)) return pageNode(page.id);
    const id = addEmptyIssue(null, '', page.editSource, false);
    const node = pageNode(id);
    applyIssueLayout(id, page.capacity, page.custom);
    if (page.keepBlank) node.dataset.keepBlank = 'true';
    document.getElementById('process-' + id).value = page.title;
    page.slots.forEach((item,index) => {
        const type = PPT_SLOTS[index];
        document.getElementById(type+'-zone-'+id).dataset.draftKey = item.key;
        document.getElementById(type+'Desc-'+id).value = item.desc;
        if (item.image) {
            window[type+'Image-'+id] = item.image;
            updateImagePreview(id, type, item.thumb);
        } else if (item.video) {
            window[type+'Video-'+id] = item.video;
            window[type+'VideoName-'+id] = item.name;
            updateImagePreview(id, type, item.video, 'video');
        }
    });
    if (page.merged) setIssueDescriptionMerged(id,true);
    return node;
}
function commitLayout(pages, n, message, anchor = null, undo = false) {
    const previous = { pages:getLayoutPages(), n:defaultLayout, anchor, screen:currentIssuePage };
    const saved = layoutUndo;
    window.pptMobileView?.close();
    closeLayoutDialog();
    clearTimeout(draftSaveTimer);
    const keep = new Set(pages.map(p => p.id).filter(Boolean));
    const container = document.getElementById('issues-container');
    setDefaultLayout(n);
    // 只拆掉被重排的节点；数据库里的媒体记录和标注继续使用原有键。
    for (const old of previous.pages) {
        if (keep.has(old.id)) continue;
        const node = pageNode(old.id);
        for (const item of old.slots) clearPhotoPreview(item.key);
        for (const type of PPT_SLOTS) {
            delete window[type+'Image-'+old.id];
            delete window[type+'Video-'+old.id];
            delete window[type+'VideoName-'+old.id];
        }
        mergedDescriptionStates.delete(old.id);
        node.remove();
    }
    pages.forEach((p,index) => {
        const node = mountLayoutPage(p);
        if (container.children[index] !== node) container.insertBefore(node,container.children[index] || null);
    });
    for (const [index,original] of (importedPPTX?.preservedSlides || []).entries()) {
        original.afterIssueCount = pages.filter(p => p.section <= index).length;
    }
    activePasteTarget = null;
    if (undo) currentIssuePage = saved.screen;
    else if (anchor !== null) currentIssuePage = Math.floor(anchor / ISSUES_PER_SCREEN);
    renumberIssues();
    refreshBatchImagesFromIssues();
    layoutUndo = undo ? null : previous;
    layoutResult.querySelector('span').textContent = message;
    layoutResult.querySelector('button').hidden = undo;
    layoutResult.hidden = undo;
    if (anchor !== null) container.children[anchor]?.scrollIntoView({block:'nearest'});
    scheduleDraftSave(0);
}
function closeLayoutDialog() {
    if (layoutDialog.open) {
        if (layoutDialog.close) layoutDialog.close();
        else layoutDialog.removeAttribute('open');
    }
    document.getElementById('layout-options').replaceChildren();
    layoutDialog.classList.remove('with-preview');
}
function showLayoutDialog(title,note,actions) {
    document.getElementById('layout-title').textContent = title;
    document.getElementById('layout-note').textContent = note;
    const options = document.getElementById('layout-options');
    options.replaceChildren();
    for (const [name, onClick, active] of actions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        if (active) button.className = 'layout-primary';
        button.onclick = onClick;
        options.append(button);
    }
    if (!layoutDialog.open) showPPTXDialog(layoutDialog);
}
function chooseGlobalLayout(n) {
    const pages = getLayoutPages();
    const custom = pages.some(p => !p.locked && (p.custom || p.merged));
    if (defaultLayout===n && !custom) return;
    const next = repaginate(pages,n,false);
    const apply = () => commitLayout(next,n,'每页 '+n+' 个问题 · 共 '+next.length+' 页正文');
    if (!pages.length || !pages.some(p => p.slots.some(item => item.image||item.video||item.desc||item.pending))) return apply();
    const actions = [['整份重排为 '+next.length+' 页',apply,true]];
    if (custom && defaultLayout!==n) {
        const keep = repaginate(pages,n,true);
        actions.push(['保留单独设置 · '+keep.length+' 页',()=>commitLayout(keep,n,'已保留单独设置的页面')]);
    }
    const merged = n!==2 && pages.some(p=>p.merged);
    const note = '正文 '+pages.length+' 页 → '+next.length+' 页。按原顺序移动照片、标注和说明，不跨工序。'
        + (custom ? '整份重排会取消单页设置。' : '') + (merged ? '合并说明会分别保留在各图下。' : '');
    showLayoutDialog('整份改为每页 '+n+' 个问题？', note, actions);
}
function openIssueLayout(id) {
    const node=pageNode(id);
    if (!node || isLayoutLocked(node)) return;
    const custom = node.dataset.layoutCustom==='true';
    const index = pageList().indexOf(node);
    const choices = [['跟随整份（每页 '+defaultLayout+' 个）',()=>custom?changeOnePage(index,defaultLayout,true):closeLayoutDialog(),!custom]];
    for (const n of [1,2,3]) {
        choices.push([n+' 张图 · '+n+' 个问题',()=>changeOnePage(index,n,false),custom&&n===Number(node.dataset.layout)]);
    }
    showLayoutDialog('只改第 '+(index+1)+' 页','其他页仍按各自的设置排版。',choices);
}
function addProblemHere(id) {
    const node = pageNode(id);
    if (!node || isLayoutLocked(node)) return;
    const n = Number(node.dataset.layout);
    if (n<3) changeOnePage(pageList().indexOf(node),n+1,false,true);
}
function changeOnePage(index,n,follow,quick=false) {
    const pages = getLayoutPages(), p = pages[index];
    if (!p || p.locked) return;
    const before = pages.slice(0,index), rest = pages.slice(index+1);
    // 单页调整只续排本工序后续的普通问题，保留其他工序、留白页和手工分组的原位置。
    const boundary = rest.findIndex(q => q.locked || q.merged || q.custom || !sameSection(p,q) || !pageItems(q).length);
    const tail = boundary < 0 ? rest : rest.slice(0,boundary);
    const untouched = boundary < 0 ? [] : rest.slice(boundary);
    const continueWith = list => repaginate(list,defaultLayout,true).concat(untouched);
    const entries = pageItems(p);
    if (p.merged && !entries.length && p.slots[0].desc.trim()) entries.push(p.slots[0]);
    const build = (slots,custom=true) => arrangedPage(p,slots,n,custom);
    const apply = (plan,msg) => commitLayout(before.concat(plan),defaultLayout,msg,index);
    if (follow || n<entries.length) {
        const overflow = entries.slice(n);
        const plan = follow ? continueWith([build(entries,false),...tail])
            : [build(entries.slice(0,n)),...continueWith([build(overflow,false),...tail])];
        const note = follow ? '从本页起恢复默认排版，保留其他单独设置。' :
            '多出的 '+overflow.length+' 个问题将连同照片和说明顺延到后面，不会删除。';
        return showLayoutDialog(follow?'恢复跟随整份？':'本页只保留前 '+n+' 个问题？',note,
            [['确认调整',()=>apply(plan,'已调整第 '+(index+1)+' 页'),true]]);
    }
    const extra = n - entries.length;
    const more = () => apply([build(entries),...rest],'本页已设为 '+n+' 个问题');
    if (!extra || n<=p.capacity || entries.length < p.capacity) return more();
    const following = tail[0];
    const move = following && pageItems(following).length >= extra;
    const actions = [['拍照或从相册选', () => {
        more();
        const id=pageList()[index].id.slice(6);
        document.getElementById(PPT_SLOTS[entries.length]+'-file-'+id).click();
    },true]];
    if (move) {
        const items = pageItems(following);
        const remaining = tail.slice(1);
        if (items.length > extra) remaining.unshift(arrangedPage(following,items.slice(extra),following.capacity));
        actions.push([extra===1 ? '从下一页移入第 1 个问题' : '从下一页移入 '+extra+' 个问题', () =>
            apply([build(entries.concat(items.slice(0,extra))), ...continueWith(remaining)],'已移入 '+extra+' 个问题')]);
    }
    actions.push(['先留空位，稍后填写',more]);
    showLayoutDialog(quick?'添加本页第 '+n+' 个问题':'本页改为 '+n+' 个问题',
        '新加照片不影响其他页。'+(move?'移入已有问题时，说明和标注一起移动。':''), actions);
}
layoutResult.querySelector('button').onclick = () => {
    if (layoutUndo) commitLayout(layoutUndo.pages,layoutUndo.n,'已撤销上次排版',layoutUndo.anchor,true);
};
document.getElementById('layout-close').onclick = closeLayoutDialog;
layoutDialog.addEventListener('click',event=>{if(event.target===layoutDialog)closeLayoutDialog()});
layoutDialog.addEventListener('cancel',event=>{event.preventDefault();closeLayoutDialog()});
document.querySelectorAll('[data-per-page]').forEach(button => button.onclick=()=>chooseGlobalLayout(Number(button.dataset.perPage)));
document.getElementById('issues-container').addEventListener('input',resetLayoutHistory);
