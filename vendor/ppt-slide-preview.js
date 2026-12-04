// 读取原演示文稿的页面、母版和版式，在浏览器本地绘制可缩放的预览。
(() => {
    'use strict';
    const SVG = 'http://www.w3.org/2000/svg';
    const children = (node, name) => Array.from(node?.children || []).filter(n => !name || n.localName === name);
    const child = (node, name) => children(node, name)[0];
    const first = (node, name) => node?.getElementsByTagNameNS('*', name)[0];
    const attr = (node, name, fallback = '') => node?.getAttribute(name) ?? fallback;
    const num = (node, name, fallback = 0) => Number(attr(node, name, fallback));
    const pt = (node, name) => num(node, name) / 12700;
    const isOff = v => v === '0' || v === 'false';
    const isOn = v => v === '1' || v === 'true';
    const relId = n => n?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || attr(n, 'r:embed');
    const basicColors = { lt1: 'FFFFFF', dk1: '000000', lt2: 'E7E6E6', dk2: '44546A', accent1: '4472C4',
        accent2: 'ED7D31', accent3: 'A5A5A5', accent4: 'FFC000', accent5: '5B9BD5', accent6: '70AD47', hlink: '0563C1' };
    const defaultMap = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
    const mediaTypes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
        svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' };
    function add(parent, tag, attrs = {}) {
        const out = document.createElementNS(SVG, tag);
        for (const [key, val] of Object.entries(attrs)) if (val !== undefined) out.setAttribute(key, val);
        parent?.appendChild(out);
        return out;
    }
    function relationshipPath(path) {
        const i = path.lastIndexOf('/') + 1;
        return path.slice(0, i) + '_rels/' + path.slice(i) + '.rels';
    }
    function absolutePart(base, target) {
        const parts = (target.startsWith('/') ? target : base.slice(0, base.lastIndexOf('/') + 1) + target).split('/');
        const normalized = [];
        for (const part of parts) {
            if (part === '..') normalized.pop();
            else if (part && part !== '.') normalized.push(part);
        }
        return normalized.join('/');
    }
    function color(node, ctx, fallback = '') {
        const value = children(node).find(c => ['srgbClr','schemeClr','sysClr','prstClr','scrgbClr'].includes(c.localName));
        if (!value) return fallback;
        const name = attr(value, 'val');
        let raw = name;
        if (value.localName === 'sysClr') raw = attr(value, 'lastClr', '000000');
        if (value.localName === 'schemeClr') raw = ctx.colors[ctx.mapping[name] || name] || (name === 'phClr' ? ctx.phColor : '');
        if (value.localName === 'prstClr') return /^[a-z]+$/i.test(raw) ? raw : fallback;
        if (value.localName === 'scrgbClr') raw = ['r','g','b'].map(k => Math.max(0, Math.min(255, Math.round(num(value,k)*255/100000))).toString(16).padStart(2,'0')).join('');
        if (!/^[0-9a-f]{6}$/i.test(raw || '')) return fallback;
        let rgb = [0, 2, 4].map(i => parseInt(raw.slice(i,i+2),16));
        let alpha = 1;
        for (const n of children(value)) {
            const f = num(n,'val')/100000;
            if (n.localName === 'alpha') alpha = f;
            if (n.localName === 'shade' || n.localName === 'lumMod') rgb = rgb.map(v => v*f);
            if (n.localName === 'tint') rgb = rgb.map(v => v*f + 255*(1-f));
            if (n.localName === 'lumOff') rgb = rgb.map(v => v + 255*f);
        }
        return 'rgba(' + rgb.map(v => Math.min(255, Math.max(0, Math.round(v)))).join(',') + ',' + alpha + ')';
    }
    function themeContext(theme, master, layout, slide) {
        const colors = { ...basicColors }, mapping = { ...defaultMap };
        for (const node of children(first(theme,'clrScheme'))) {
            const clr = node.firstElementChild;
            const hex = attr(clr, 'lastClr') || attr(clr, 'val');
            if (/^[0-9a-f]{6}$/i.test(hex)) colors[node.localName] = hex;
        }
        for (const map of [first(master,'clrMap'),first(layout,'overrideClrMapping'),first(slide,'overrideClrMapping')]) {
            for (const a of Array.from(map?.attributes || [])) mapping[a.localName] = a.value;
        }
        return { colors, mapping, theme, master };
    }
    const placeholder = node => first(child(node, 'nvSpPr'), 'ph') || first(child(node, 'nvPicPr'), 'ph') || first(child(node,'nvGraphicFramePr'),'ph');
    function matchPlace(node, tree) {
        const ph = placeholder(node);
        if (!ph || !tree) return;
        const candidates = children(tree).filter(n => placeholder(n));
        const id = attr(ph,'idx'), type = attr(ph,'type','body');
        return (id && candidates.find(n => attr(placeholder(n),'idx') === id)) ||
            candidates.find(n => attr(placeholder(n),'type','body') === type) ||
            (type === 'ctrTitle' && candidates.find(n => attr(placeholder(n),'type') === 'title'));
    }
    function transformOf(node) {
        return child(child(node,'spPr') || child(node,'grpSpPr'), 'xfrm') || child(node,'xfrm');
    }
    function position(xf, group) {
        const off = child(xf,'off'), ext = child(xf,'ext');
        const x=pt(off,'x'), y=pt(off,'y'), w=pt(ext,'cx'), h=pt(ext,'cy');
        let t = 'translate(' + x + ' ' + y + ')';
        const angle = num(xf,'rot')/60000, flipX=isOn(attr(xf,'flipH')), flipY=isOn(attr(xf,'flipV'));
        if (angle || flipX || flipY) t += ' translate(' + w/2 + ' ' + h/2 + ') rotate(' + angle + ') scale(' +
            (flipX?-1:1) + ' ' + (flipY?-1:1) + ') translate(' + (-w/2) + ' ' + (-h/2) + ')';
        group.setAttribute('transform', t);
        return { w, h };
    }
    function fill(node, ctx, fallback = 'none') {
        if (child(node,'noFill')) return 'none';
        if (child(node,'solidFill')) return color(child(node,'solidFill'),ctx,fallback);
        const grad = child(node,'gradFill');
        if (grad) {
            const radians = num(child(grad,'lin'),'ang') / 60000 * Math.PI / 180;
            const id = 'ppt-prev-grad-' + (++serial);
            const dx=Math.cos(radians)/2, dy=Math.sin(radians)/2;
            const g = add(ctx.defs,'linearGradient',{id,x1:.5-dx,y1:.5-dy,x2:.5+dx,y2:.5+dy});
            const stops = children(child(grad,'gsLst'),'gs');
            for (const s of stops) add(g,'stop',{offset:num(s,'pos')/100000,'stop-color':color(s,ctx,'white')});
            return stops.length ? 'url(#'+id+')' : fallback;
        }
        if (child(node,'pattFill')) return color(child(child(node,'pattFill'),'fgClr'),ctx,fallback);
        return fallback;
    }
    function pen(node, ctx, fallback='none') {
        const dash = attr(child(node,'prstDash'),'val');
        return { stroke: fill(node,ctx,fallback), 'stroke-width': node ? Math.max(.12, num(node,'w',12700)/12700) : 1,
            'stroke-dasharray': /dot/i.test(dash) ? '1 2' : /dash/i.test(dash) ? '5 3' : undefined };
    }
    function geometry(parent, prop, w, h, ctx, attrs) {
        const custom = child(prop,'custGeom');
        if (custom) {
            for (const p of children(child(custom,'pathLst'),'path')) {
                const commands=[];
                for (const step of children(p)) {
                    const points = children(step,'pt').map(n => [num(n,'x')/num(p,'w',w||1)*w, num(n,'y')/num(p,'h',h||1)*h].join(' ')).join(' ');
                    const op = {moveTo:'M',lnTo:'L',cubicBezTo:'C',quadBezTo:'Q',close:'Z'}[step.localName];
                    if (op && !points.includes('NaN')) commands.push(op+points);
                    else ctx.notes.add('部分自定义图形为近似预览');
                }
                add(parent,'path',{...attrs,d:commands.join(' '),fill:attr(p,'fill')==='none'?'none':attrs.fill,stroke:isOff(attr(p,'stroke'))?'none':attrs.stroke});
            }
            return;
        }
        const shape = attr(child(prop,'prstGeom'),'prst','rect');
        if (shape==='line' || shape==='straightConnector1') return add(parent,'line',{...attrs,x2:w,y2:h});
        if (shape==='ellipse') return add(parent,'ellipse',{...attrs,cx:w/2,cy:h/2,rx:w/2,ry:h/2});
        const polygons={ triangle:[[.5,0],[1,1],[0,1]],rtTriangle:[[0,0],[1,1],[0,1]],diamond:[[.5,0],[1,.5],[.5,1],[0,.5]],
            chevron:[[0,0],[.7,0],[1,.5],[.7,1],[0,1],[.3,.5]],rightArrow:[[0,.25],[.65,.25],[.65,0],[1,.5],[.65,1],[.65,.75],[0,.75]],
            leftArrow:[[1,.25],[.35,.25],[.35,0],[0,.5],[.35,1],[.35,.75],[1,.75]],parallelogram:[[.25,0],[1,0],[.75,1],[0,1]],trapezoid:[[.25,0],[.75,0],[1,1],[0,1]] };
        if(polygons[shape]) return add(parent,'polygon',{...attrs,points:polygons[shape].map(([x,y])=>x*w+','+y*h).join(' ')});
        if (!['rect','roundRect'].includes(shape)) ctx.notes.add('部分图形轮廓为近似预览');
        return add(parent,'rect',{...attrs,width:w,height:h,rx:shape==='roundRect'?Math.min(w,h)/7:undefined});
    }
    let serial = 0;
    const canvas = document.createElement('canvas');
    const metrics = canvas.getContext('2d');
    const fontStack = '"PingFang SC","Microsoft YaHei",Arial,sans-serif';
    function fontFamily(run,ctx) {
        const fonts=[attr(child(run,'ea'),'typeface'),attr(child(run,'latin'),'typeface')];
        for(let font of fonts) {
            if (!font) continue;
            if (/^\+[mj][nj]-/.test(font)) {
                const bank=first(ctx.theme,font.startsWith('+mj')?'majorFont':'minorFont');
                font=attr(child(bank,'ea'),'typeface') || attr(child(bank,'latin'),'typeface');
            }
            if (font) return '"'+font.replace(/["\\\n\r]/g,'')+'",'+fontStack;
        }
        return fontStack;
    }
    function styleOf(nodes,ctx,base) {
        const style={...base};
        for (const n of nodes.filter(Boolean)) {
            if (n.hasAttribute('sz')) style.sz=Math.max(1,num(n,'sz')/100);
            if (n.hasAttribute('b')) style.bold=isOn(attr(n,'b'));
            if (n.hasAttribute('i')) style.italic=isOn(attr(n,'i'));
            if (child(n,'ea') || child(n,'latin')) style.font=fontFamily(n,ctx);
            if (child(n,'solidFill')) style.color=color(child(n,'solidFill'),ctx,style.color);
            if (n.hasAttribute('u')) style.underline=attr(n,'u')!=='none';
        }
        return style;
    }
    function metric(style,text) {
        metrics.font=(style.italic?'italic ':'')+(style.bold?'bold ':'')+style.sz+'px '+style.font;
        return metrics.measureText(text).width;
    }
    function textBox(parent,body,w,h,ctx,options={}) {
        if(!body || w<=0 || h<=0) return;
        const props=child(body,'bodyPr'), inherited=options.inherited || [];
        const bodyAttr=(name,def) => [props,...inherited.map(b=>child(b,'bodyPr'))].find(n=>n?.hasAttribute(name))?.getAttribute(name) ?? def;
        const left=options.left ?? Number(bodyAttr('lIns',91440))/12700, right=options.right ?? Number(bodyAttr('rIns',91440))/12700;
        const top=options.top ?? Number(bodyAttr('tIns',45720))/12700, bottom=options.bottom ?? Number(bodyAttr('bIns',45720))/12700;
        const norm=child(props,'normAutofit'), scale=num(norm,'fontScale',100000)/100000;
        const useWrap=bodyAttr('wrap','square')!=='none', lines=[];
        for(const p of children(body,'p')) {
            const pp=child(p,'pPr'), level=num(pp,'lvl')+1;
            const levels=[child(ctx.textDefaults,'lvl'+level+'pPr'),child(options.masterStyle,'lvl'+level+'pPr'),
                ...inherited.slice().reverse().map(b=>child(child(b,'lstStyle'),'lvl'+level+'pPr')),
                child(child(body,'lstStyle'),'lvl'+level+'pPr'),pp].filter(Boolean);
            const pick=(name,def)=>levels.slice().reverse().find(n=>n.hasAttribute(name))?.getAttribute(name) ?? def;
            const defaultStyle=styleOf(levels.map(n=>child(n,'defRPr')),ctx,{sz:options.fontSize||18,bold:false,italic:false,font:fontStack,color:options.textColor||'#111'});
            const before=ptSpace(pp,'spcBef',defaultStyle.sz), after=ptSpace(pp,'spcAft',defaultStyle.sz);
            const indent=Number(pick('marL',0))/12700, width=Math.max(1,w-left-right-indent), align=pick('algn','l');
            let line, firstLine=true;
            function newLine() { line={ runs:[], width:0, size:defaultStyle.sz*scale, before:firstLine?before:0, after:0, indent, align, widthLimit:width }; lines.push(line); firstLine=false; }
            function put(str, style) {
                const width=metric(style,str), last=line.runs[line.runs.length-1];
                if(last?.style===style) last.text+=str;
                else line.runs.push({text:str,style});
                line.width+=width;
                line.size=Math.max(line.size,style.sz);
            }
            function runText(text,style) {
                // 中文逐字换行，数字和拉丁单词优先保持完整。
                for (const token of text.match(/[A-Za-z0-9_]+|[^A-Za-z0-9_]/gu)||[]) {
                    const tw=metric(style,token);
                    if(useWrap && line.width>0 && line.width+tw>width+.1) newLine();
                    if(useWrap && tw>width && token.length>1) {
                        for(const c of token) { if(line.width && line.width+metric(style,c)>width) newLine(); put(c,style); }
                    } else put(token,style);
                }
            }
            const start=lines.length;
            newLine();
            const bullet=levels.slice().reverse().map(n=>children(n).find(c=>['buChar','buAutoNum','buNone'].includes(c.localName))).find(Boolean);
            if(bullet && bullet.localName!=='buNone') runText((attr(bullet,'char') || (num(bullet,'startAt',1)+'.'))+' ',{...defaultStyle,sz:defaultStyle.sz*scale});
            for(const run of children(p)) {
                if(run.localName==='br') {newLine();continue;}
                if(run.localName!=='r' && run.localName!=='fld') continue;
                const style=styleOf([child(run,'rPr')],ctx,defaultStyle);
                style.sz*=scale;
                runText(child(run,'t')?.textContent||'',style);
            }
            line.after=after;
            for(let i=start;i<lines.length;i++) lines[i].height=ptSpace(pp,'lnSpc',lines[i].size,lines[i].size*1.19);
        }
        const total=lines.reduce((sum,l)=>sum+l.before+l.height+l.after,0);
        const anchor=options.anchor || bodyAttr('anchor','t');
        let y=top + (anchor==='ctr' ? (h-top-bottom-total)/2 : anchor==='b' ? h-top-bottom-total : 0);
        const output=add(parent,'g',{'xml:space':'preserve'});
        for(const line of lines) {
            y+=line.before;
            let x=left+line.indent+ (line.align==='ctr'?(line.widthLimit-line.width)/2:line.align==='r'?line.widthLimit-line.width:0);
            const text=add(output,'text',{x,y:y+line.size*.95,'xml:space':'preserve',style:'white-space:pre'});
            for(const {text:value,style:s} of line.runs) {
                add(text,'tspan',{'font-size':s.sz,'font-family':s.font,'font-weight':s.bold?'bold':undefined,'font-style':s.italic?'italic':undefined,
                    'text-decoration':s.underline?'underline':undefined,fill:s.color}).textContent=value;
            }
            y+=line.height+line.after;
        }
    }
    function ptSpace(par,name,size,def=0) {
        const sp=child(par,name), percent=child(sp,'spcPct'), fixed=child(sp,'spcPts');
        return fixed?num(fixed,'val')/100:percent?num(percent,'val')/100000*size:def;
    }
    function placeholderArt(group,w,h,label,ctx) {
        ctx.notes.add(label);
        add(group,'rect',{width:w,height:h,fill:'#f4f5f6',stroke:'#9ca3af','stroke-width':.8});
        add(group,'text',{x:w/2,y:h/2,'text-anchor':'middle','dominant-baseline':'central',
            'font-size':Math.min(12, Math.max(3,w/(label.length+1)),Math.max(3,h/2)),fill:'#4b5563'}).textContent=label;
    }
    function table(parent,tbl,w,h,ctx) {
        const cols=children(child(tbl,'tblGrid'),'gridCol').map(c=>pt(c,'w'));
        const rows=children(tbl,'tr'), sum=cols.reduce((a,b)=>a+b,0);
        if (!sum || !rows.length) return placeholderArt(parent,w,h,'表格请查看原文件',ctx);
        const allH=rows.reduce((n,r)=>n+pt(r,'h'),0) || 1;
        const widths=cols.map(n=>n*w/sum), heights=rows.map(r=>pt(r,'h')*h/allH);
        const styleID=child(child(tbl,'tblPr'),'tableStyleId')?.textContent;
        if (styleID) ctx.notes.add('表格主题样式为近似预览');
        let y=0;
        for(const [ri,row] of rows.entries()) {
            let x=0,ci=0;
            for(const cell of children(row,'tc')) {
                const spanningX=Math.max(1,num(cell,'gridSpan',1)), spanningY=Math.max(1,num(cell,'rowSpan',1));
                const cw=widths.slice(ci,ci+spanningX).reduce((a,b)=>a+b,0), ch=heights.slice(ri,ri+spanningY).reduce((a,b)=>a+b,0);
                if(!isOn(attr(cell,'hMerge')) && !isOn(attr(cell,'vMerge')) && cw>0 && ch>0) {
                    const props=child(cell,'tcPr'), cg=add(parent,'g',{transform:'translate('+x+' '+y+')'});
                    add(cg,'rect',{width:cw,height:ch,fill:fill(props,ctx,'none')});
                    for(const [side,x1,y1,x2,y2] of [['lnL',0,0,0,ch],['lnR',cw,0,cw,ch],['lnT',0,0,cw,0],['lnB',0,ch,cw,ch]]) {
                        const line=child(props,side);
                        if(line || styleID) add(cg,'line',{x1,y1,x2,y2,...pen(line,ctx,'#b5b5b5')});
                    }
                    textBox(cg,child(cell,'txBody'),cw,ch,ctx,{
                        left:num(props,'marL',91440)/12700,right:num(props,'marR',91440)/12700,
                        top:num(props,'marT',45720)/12700,bottom:num(props,'marB',45720)/12700,anchor:attr(props,'anchor','t')});
                }
                x+=widths[ci++] || 0;
            }
            y+=heights[ri];
        }
    }
    function create(source,paths) {
        const {zip,size}=source, width=(size?.width||10)*72, height=(size?.height||7.5)*72;
        const xmlCache=new Map(), partCache=new Map(), mediaCache=new Map();
        let disposed=false;
        function xml(path) {
            if(!path || !zip.file(path)) return Promise.resolve(null);
            if(!xmlCache.has(path)) xmlCache.set(path,zip.file(path).async('text').then(text=>new DOMParser().parseFromString(text,'application/xml')));
            return xmlCache.get(path);
        }
        function part(path) {
            if(!path) return Promise.resolve(null);
            if(!partCache.has(path)) partCache.set(path,Promise.all([xml(path),xml(relationshipPath(path))]).then(([doc,rels])=>{
                const targets=new Map(), types={};
                for(const r of children(rels?.documentElement,'Relationship')) {
                    if (attr(r,'TargetMode').toLowerCase()==='external') continue;
                    const target=attr(r,'Target'), name=attr(r,'Type').split('/').pop();
                    if (!target) continue;
                    const resolved=absolutePart(path,target);
                    targets.set(attr(r,'Id'),resolved);
                    types[name]=resolved;
                }
                return {doc,targets,types,tree:child(child(doc?.documentElement,'cSld'),'spTree')};
            }));
            return partCache.get(path);
        }
        function media(path) {
            if (!path || disposed) return Promise.resolve('');
            const type=mediaTypes[path.split('.').pop().toLowerCase()];
            const item=zip.file(path);
            if (!item || !type) return Promise.resolve('');
            if(!mediaCache.has(path)) mediaCache.set(path,item.async('uint8array').then(bytes=>
                disposed?'':URL.createObjectURL(new Blob([bytes],{type}))));
            return mediaCache.get(path);
        }
        async function picture(parent,blipFill,w,h,ctx,origin,prop) {
            const blip=child(blipFill,'blip');
            const paths=[relId(first(blip,'svgBlip')),relId(blip)].filter(Boolean).map(id=>origin.targets.get(id));
            let url='';
            for (const path of paths) { url=await media(path); if(url) break; }
            if(disposed) return;
            if(!url) return placeholderArt(parent,w,h,'图片请查看原文件',ctx);
            const crop=child(blipFill,'srcRect'), a=num(crop,'l')/100000,b=num(crop,'t')/100000;
            const dx=1-a-num(crop,'r')/100000,dy=1-b-num(crop,'b')/100000;
            const clipId='ppt-prev-clip-'+(++serial);
            const clip=add(ctx.defs,'clipPath',{id:clipId});
            geometry(clip,prop,w,h,ctx,{fill:'black'});
            const frame=add(parent,'g',{'clip-path':'url(#'+clipId+')'});
            const op=first(blip,'alphaModFix');
            const picture=add(frame,'image',{x:-a*w/(dx||1),y:-b*h/(dy||1),width:w/(dx||1),height:h/(dy||1),
                preserveAspectRatio:'none',opacity:op?num(op,'amt')/100000:undefined});
            picture.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',url);
            picture.addEventListener('error',()=>{
                if(disposed) return;
                picture.remove(); placeholderArt(frame,w,h,'图片请查看原文件',ctx);
            },{once:true});
        }
        async function paintTree(parent,tree,ctx,origin,layoutTree,masterTree,backgroundLayer=false) {
            const jobs=[];
            function draw(parent,node) {
                const kind=node.localName;
                if(kind==='AlternateContent') {
                    const fallback=child(node,'Fallback') || child(node,'Choice');
                    for(const n of children(fallback)) draw(parent,n);
                    return;
                }
                if(!['sp','pic','grpSp','cxnSp','graphicFrame','contentPart'].includes(kind)) return;
                const nv=first(node,'cNvPr');
                if(isOn(attr(nv,'hidden')) || (backgroundLayer && placeholder(node))) return;
                const layoutNode=matchPlace(node,layoutTree), masterNode=matchPlace(layoutNode||node,masterTree);
                const inherited=[layoutNode,masterNode].filter(Boolean);
                const xf=transformOf(node) || inherited.map(transformOf).find(Boolean);
                if(!xf) {if(kind==='contentPart') ctx.notes.add('嵌入内容请查看原文件');return;}
                const group=add(parent,'g',{'data-shape-id':attr(nv,'id'),'data-shape-name':attr(nv,'name')});
                const {w,h}=position(xf,group);
                if(kind==='grpSp') {
                    const ext=child(xf,'chExt'),off=child(xf,'chOff');
                    const inner=add(group,'g',{transform:'scale('+(pt(ext,'cx') ? w/pt(ext,'cx'):1)+' '+(pt(ext,'cy')?h/pt(ext,'cy'):1)+') translate('+(-pt(off,'x'))+' '+(-pt(off,'y'))+')'});
                    for(const n of children(node)) draw(inner,n);
                    return;
                }
                if(kind==='graphicFrame' || kind==='contentPart') {
                    const tbl=first(node,'tbl');
                    if(tbl) table(group,tbl,w,h,ctx);
                    else if(first(node,'pic')) draw(group,first(node,'pic'));
                    else placeholderArt(group,w,h,first(node,'chart')?'图表请查看原文件':'嵌入内容请查看原文件',ctx);
                    return;
                }
                const prop=child(node,'spPr'), style=child(node,'style');
                if(kind==='pic') {
                    jobs.push(picture(group,child(node,'blipFill'),w,h,ctx,origin,prop));
                    return;
                }
                const fillRef=child(style,'fillRef'),lineRef=child(style,'lnRef');
                const interior=fill(prop,ctx,num(fillRef,'idx')?color(fillRef,ctx):'none');
                const stroke=pen(child(prop,'ln'),ctx,num(lineRef,'idx')?color(lineRef,ctx):'none');
                if(kind==='cxnSp' && !child(prop,'prstGeom') && !child(prop,'custGeom')) add(group,'line',{...stroke,x2:w,y2:h});
                else geometry(group,prop,w,h,ctx,{fill:interior,...stroke});
                const imageFill=child(prop,'blipFill');
                if(imageFill) jobs.push(picture(add(group,'g'),imageFill,w,h,ctx,origin,prop));
                const phType=attr(placeholder(node),'type',attr(placeholder(layoutNode),'type'));
                const styleName=['ctrTitle','title'].includes(phType)?'titleStyle':phType==='body' || phType==='obj'?'bodyStyle':'otherStyle';
                textBox(group,child(node,'txBody'),w,h,ctx,{ inherited:inherited.map(n=>child(n,'txBody')),
                    masterStyle:child(first(ctx.master,'txStyles'),styleName),textColor:color(child(style,'fontRef'),ctx,'#111')});
            }
            for(const shape of children(tree)) draw(parent,shape);
            await Promise.all(jobs);
        }
        async function render(pageNumber,container) {
            const path=paths[pageNumber-1];
            if(!path || disposed) throw Error('此页预览已关闭或不存在');
            const svg=add(null,'svg',{xmlns:SVG,viewBox:'0 0 '+width+' '+height,width,height,role:'img','aria-label':'原第 '+pageNumber+' 页预览',
                style:'display:block;width:100%;height:auto;overflow:hidden;pointer-events:none'});
            container.replaceChildren(svg);
            delete container.dataset.previewNote;
            const slide=await part(path), layout=await part(slide?.types.slideLayout), master=await part(layout?.types.slideMaster);
            const theme=await xml(master?.types.theme);
            if(disposed || svg.parentNode!==container) return;
            if(!slide?.tree) throw Error('没有可读取的原页图形');
            const ctx={...themeContext(theme,master?.doc,layout?.doc,slide.doc),notes:new Set(),defs:add(svg,'defs'),
                textDefaults:first(await xml('ppt/presentation.xml'),'defaultTextStyle')};
            const bgOrigin=[slide,layout,master].find(p=>child(child(p?.doc?.documentElement,'cSld'),'bg'));
            const bg=child(child(bgOrigin?.doc?.documentElement,'cSld'),'bg'), bgRef=child(bg,'bgRef'), bgPr=child(bg,'bgPr');
            let bgFill=fill(bgPr,ctx,'#fff');
            if(bgRef) {
                bgFill=color(bgRef,ctx,bgFill);
                const refIndex=num(bgRef,'idx')-1001;
                const themeFill=children(first(theme,'bgFillStyleLst'))[refIndex];
                if(themeFill?.localName==='solidFill') bgFill=color(themeFill,ctx,bgFill);
            }
            add(svg,'rect',{width,height,fill:bgFill});
            const jobs=[];
            if(child(bgPr,'blipFill')) jobs.push(picture(add(svg,'g'),child(bgPr,'blipFill'),width,height,ctx,bgOrigin));
            if(!isOff(attr(slide.doc.documentElement,'showMasterSp'))) {
                if(master && !isOff(attr(layout?.doc?.documentElement,'showMasterSp'))) jobs.push(paintTree(add(svg,'g'),master.tree,ctx,master,null,null,true));
                if(layout) jobs.push(paintTree(add(svg,'g'),layout.tree,ctx,layout,null,master?.tree,true));
            }
            jobs.push(paintTree(add(svg,'g'),slide.tree,ctx,slide,layout?.tree,master?.tree));
            await Promise.all(jobs);
            if(!disposed && svg.parentNode===container && ctx.notes.size) {
                container.dataset.previewNote=Array.from(ctx.notes).join('，');
                add(svg,'desc').textContent=container.dataset.previewNote;
            }
        }
        function dispose() {
            if(disposed) return;
            disposed=true;
            for(const asset of mediaCache.values()) asset.then(url=>{if(url) URL.revokeObjectURL(url);},()=>{});
            mediaCache.clear(); partCache.clear(); xmlCache.clear();
        }
        return {render,dispose};
    }
    window.pptSlidePreview={create};
})();
