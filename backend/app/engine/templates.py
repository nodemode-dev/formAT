STYLE = """<style>:root{color-scheme:light dark;--bg:#111214;--fg:#e9e9ee;--mut:#9a9aa6;--line:#2a2b31;--acc:#e6c34a}@media (prefers-color-scheme:light){:root{--bg:#fafafa;--fg:#17171b;--mut:#666;--line:#ddd}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif}header{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line)}
h1{font-size:15px;margin:0 auto 0 0}button,select,input,textarea{font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:6px;padding:5px 9px}button{cursor:pointer}button.p{background:var(--acc);color:#111;border-color:var(--acc)}</style>"""

DASHBOARD = """<!doctype html><html><head><meta charset="utf-8"><title>Dashboard</title>""" + STYLE + """<style>
main{padding:14px;display:grid;gap:14px}textarea{width:100%;min-height:110px;font-family:ui-monospace,monospace}canvas{width:100%;height:280px;border:1px solid var(--line);border-radius:8px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid var(--line);padding:4px 8px;text-align:left}td.n{text-align:right}.cards{display:flex;gap:10px;flex-wrap:wrap}.card{border:1px solid var(--line);border-radius:8px;padding:8px 12px;min-width:120px}.card b{display:block;font-size:20px}small{color:var(--mut)}</style></head><body>
<header><h1>Dashboard</h1><label>Column <select id="col"></select></label><label>By <select id="by"></select></label></header>
<main><textarea id="csv" placeholder="Paste CSV with a header row, or ask Claude to fill this in"></textarea><div class="cards" id="cards"></div><canvas id="c" width="1000" height="280"></canvas><table id="t"></table><small>Saved on this computer with the page.</small></main>
<script>
const $=s=>document.querySelector(s);let rows=[],head=[];
function parse(t){const out=[];for(const line of t.trim().split(/\\r?\\n/)){const cells=[];let cur='',q=false;for(const ch of line){if(ch=='"'){q=!q}else if(ch==','&&!q){cells.push(cur);cur=''}else cur+=ch}cells.push(cur);out.push(cells.map(s=>s.trim()))}return out}
function num(v){const n=parseFloat(String(v).replace(/[^0-9.\\-]/g,''));return isNaN(n)?null:n}
function load(t){const all=parse(t||'');head=all[0]||[];rows=all.slice(1).filter(r=>r.length>1);const nums=head.filter((h,i)=>rows.some(r=>num(r[i])!==null));
 $('#col').innerHTML=nums.map(h=>`<option>${h}</option>`).join('');$('#by').innerHTML=head.map(h=>`<option>${h}</option>`).join('');draw()}
function draw(){const ci=head.indexOf($('#col').value),bi=head.indexOf($('#by').value);const vals=rows.map(r=>num(r[ci])).filter(v=>v!==null);
 const sum=vals.reduce((a,b)=>a+b,0);$('#cards').innerHTML=vals.length?[['Rows',rows.length],['Total',sum.toLocaleString()],['Average',(sum/vals.length).toLocaleString(undefined,{maximumFractionDigits:2})],['Max',Math.max(...vals).toLocaleString()]].map(([k,v])=>`<div class="card"><small>${k}</small><b>${v}</b></div>`).join(''):'';
 const g=$('#c').getContext('2d');const W=1000,H=280;g.clearRect(0,0,W,H);if(ci<0)return;const groups={};rows.forEach(r=>{const k=bi>=0?r[bi]:'';const v=num(r[ci]);if(v!==null)groups[k]=(groups[k]||0)+v});
 const ks=Object.keys(groups).slice(0,40),max=Math.max(1,...ks.map(k=>groups[k])),bw=(W-60)/Math.max(1,ks.length);g.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--acc');g.font='12px system-ui';
 ks.forEach((k,i)=>{const h=(H-40)*groups[k]/max;g.fillRect(40+i*bw+4,H-24-h,bw-8,h)});g.fillStyle=getComputedStyle(document.body).color;ks.forEach((k,i)=>g.fillText(String(k).slice(0,10),40+i*bw+4,H-8));
 $('#t').innerHTML='<tr>'+head.map(h=>`<th>${h}</th>`).join('')+'</tr>'+rows.slice(0,200).map(r=>'<tr>'+r.map(c=>`<td class="${num(c)!==null?'n':''}">${c}</td>`).join('')+'</tr>').join('')}
$('#csv').addEventListener('input',e=>{load(e.target.value);window.formatStorage&&formatStorage.set('csv',e.target.value)});['#col','#by'].forEach(s=>$(s).addEventListener('change',draw));
(window.formatStorage?formatStorage.get('csv'):Promise.resolve(null)).then(t=>{t=t||'month,team,sales\\nJan,North,120\\nJan,South,90\\nFeb,North,140\\nFeb,South,110\\nMar,North,160\\nMar,South,130';$('#csv').value=t;load(t)});
</script></body></html>"""

WHITEBOARD = """<!doctype html><html><head><meta charset="utf-8"><title>Whiteboard</title>""" + STYLE + """<style>
#board{position:relative;height:calc(100vh - 50px);overflow:auto;background-image:radial-gradient(var(--line) 1px,transparent 1px);background-size:22px 22px}
.n{position:absolute;width:180px;min-height:90px;padding:8px;border-radius:8px;color:#111;box-shadow:0 2px 8px #0005;cursor:grab}.n textarea{width:100%;min-height:64px;border:0;background:transparent;color:#111;resize:vertical;padding:0}
.n .x{position:absolute;top:2px;right:4px;border:0;padding:0 4px;color:#333;background:transparent}svg{position:absolute;inset:0;width:4000px;height:4000px;pointer-events:none}</style></head><body>
<header><h1>Whiteboard</h1><button class="p" id="add">Add note</button><select id="color"><option value="#ffe58a">Yellow</option><option value="#a8e6cf">Green</option><option value="#ffb3ba">Pink</option><option value="#b5d4f4">Blue</option></select><button id="link">Link two notes</button></header>
<div id="board"><svg id="lines"></svg></div>
<script>
const board=document.getElementById('board'),svg=document.getElementById('lines');let st={notes:[],links:[]},linking=null;
const save=()=>window.formatStorage&&formatStorage.set('board',st);
function draw(){board.querySelectorAll('.n').forEach(n=>n.remove());st.notes.forEach(n=>{const d=document.createElement('div');d.className='n';d.style.cssText=`left:${n.x}px;top:${n.y}px;background:${n.c}`;d.dataset.id=n.id;
 d.innerHTML='<button class="x" title="Delete">x</button><textarea></textarea>';d.querySelector('textarea').value=n.t;board.appendChild(d)});lines()}
function lines(){svg.innerHTML=st.links.map(([a,b])=>{const A=st.notes.find(n=>n.id==a),B=st.notes.find(n=>n.id==b);return A&&B?`<line x1="${A.x+90}" y1="${A.y+45}" x2="${B.x+90}" y2="${B.y+45}" stroke="#e6c34a" stroke-width="2"/>`:''}).join('')}
document.getElementById('add').onclick=()=>{st.notes.push({id:Date.now(),x:40+board.scrollLeft+st.notes.length*20,y:40+board.scrollTop+st.notes.length*20,c:document.getElementById('color').value,t:''});draw();save()};
document.getElementById('link').onclick=()=>{linking=[];document.getElementById('link').textContent='Click two notes'};
board.addEventListener('input',e=>{const id=e.target.closest('.n').dataset.id;st.notes.find(n=>n.id==id).t=e.target.value;save()});
board.addEventListener('click',e=>{const n=e.target.closest('.n');if(!n)return;const id=+n.dataset.id;if(e.target.classList.contains('x')){st.notes=st.notes.filter(x=>x.id!=id);st.links=st.links.filter(l=>!l.includes(id));draw();save();return}
 if(linking){linking.push(id);if(linking.length==2){st.links.push(linking);linking=null;document.getElementById('link').textContent='Link two notes';lines();save()}}});
let drag=null;board.addEventListener('pointerdown',e=>{const n=e.target.closest('.n');if(!n||e.target.tagName=='TEXTAREA'||e.target.tagName=='BUTTON')return;drag={n,id:+n.dataset.id,dx:e.clientX-n.offsetLeft,dy:e.clientY-n.offsetTop};n.setPointerCapture(e.pointerId)});
board.addEventListener('pointermove',e=>{if(!drag)return;const x=e.clientX-drag.dx,y=e.clientY-drag.dy;drag.n.style.left=x+'px';drag.n.style.top=y+'px';const m=st.notes.find(n=>n.id==drag.id);m.x=x;m.y=y;lines()});
board.addEventListener('pointerup',()=>{if(drag){drag=null;save()}});
(window.formatStorage?formatStorage.get('board'):Promise.resolve(null)).then(v=>{if(v)st=v;else st.notes=[{id:1,x:60,y:60,c:'#ffe58a',t:'Ideas go here'},{id:2,x:320,y:140,c:'#a8e6cf',t:'Link notes to show how they connect'}],st.links=[[1,2]];draw()});
</script></body></html>"""

TRACKER = """<!doctype html><html><head><meta charset="utf-8"><title>Tracker</title>""" + STYLE + """<style>
main{padding:14px;max-width:760px}#f{display:flex;gap:8px;margin-bottom:12px}#f input[name=t]{flex:1}ul{list-style:none;padding:0;margin:0}li{display:flex;gap:10px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--line)}li.done span{text-decoration:line-through;color:var(--mut)}li span{flex:1}small{color:var(--mut)}</style></head><body>
<header><h1>Tracker</h1><small id="count"></small></header><main><div id="f"><input name="t" placeholder="Something to track"><input name="d" type="date"><button class="p" type="button">Add</button></div><ul id="l"></ul></main>
<script>
let items=[];const save=()=>window.formatStorage&&formatStorage.set('items',items);
function draw(){document.getElementById('l').innerHTML=items.map((it,i)=>`<li class="${it.done?'done':''}"><input type="checkbox" data-i="${i}" ${it.done?'checked':''}><span>${it.t.replace(/</g,'&lt;')}</span><small>${it.d||''}</small><button data-del="${i}">x</button></li>`).join('');
 document.getElementById('count').textContent=`${items.filter(i=>i.done).length} of ${items.length} done`}
const box=document.getElementById('f'),ti=box.querySelector('[name=t]'),di=box.querySelector('[name=d]');
function add(){if(!ti.value.trim())return;items.push({t:ti.value.trim(),d:di.value,done:false});ti.value='';di.value='';draw();save();ti.focus()}
box.querySelector('button').onclick=add;ti.addEventListener('keydown',e=>{if(e.key==='Enter')add()});
document.getElementById('l').onclick=e=>{const i=e.target.dataset.i,d=e.target.dataset.del;if(i!==undefined){items[i].done=e.target.checked;draw();save()}if(d!==undefined){items.splice(d,1);draw();save()}};
(window.formatStorage?formatStorage.get('items'):Promise.resolve(null)).then(v=>{items=v||[];draw()});
</script></body></html>"""

TEMPLATES = {
    "dashboard": ("Dashboard", "A dashboard of a CSV: totals, a bar chart by any column and the table. Paste data or ask Claude to fill it in.", DASHBOARD),
    "whiteboard": ("Whiteboard", "Sticky notes you drag around and link, kept with the page.", WHITEBOARD),
    "tracker": ("Tracker", "A checklist with dates that remembers what is done.", TRACKER),
}


def listing() -> list[dict]:
    return [{"id": k, "title": t, "description": d} for k, (t, d, _) in TEMPLATES.items()]


def create(template: str) -> dict:
    from app.engine import artifacts, events
    from app.engine.cmd_conversation import create as new_chat
    from app.engine.cmd_message import insert
    if template not in TEMPLATES:
        raise artifacts.ArtifactError(f"no template {template}; there are {', '.join(TEMPLATES)}")
    title, desc, html = TEMPLATES[template]
    conv = new_chat(title=title)
    user = insert(conv["id"], "user", [{"type": "text", "text": f"Start a {title.lower()} from FormAT's template."}])
    events.publish("message.added", message=user)
    reply = insert(conv["id"], "assistant", [], {"status": "done"})
    a = artifacts.publish(conv["id"], reply["id"], title, html)
    info = {"id": a["id"], "version": a["version"], "title": a["title"], "kind": "html"}
    from app.engine.cmd_message import update
    msg = update(reply["id"], [{"type": "text", "text": f"Here is your {title.lower()}: {desc} Ask me to change it, fill it with data or connect it to your tools."}],
                 {"status": "done", "artifacts": {f"outside-{a['id']}": info}})
    events.publish("message.added", message=msg)
    return {"conversationId": conv["id"], "artifact": info}
