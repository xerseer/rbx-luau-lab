/* Roblox Luau Lab: views, routing, the step-through runner and lesson UI */
(function(){
"use strict";
const {subjects, demos, esc, hl} = Lab;
const $ = id=>document.getElementById(id);
const SITE = 'Roblox Luau Lab';

/* ---------- subject glyphs ---------- */
const GLYPH = {
  meta:`<rect x="4" y="8" width="14" height="24" rx="2" fill="none" stroke="var(--ink)" stroke-width="2.2"/><rect x="24" y="4" width="13" height="16" rx="2" fill="var(--accent)" fill-opacity=".25" stroke="var(--accent)" stroke-width="2.2"/><path d="M18 18 C 22 18, 22 12, 24 12" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/><path d="M7 15 H15 M7 20 H15 M7 25 H12" stroke="var(--muted)" stroke-width="1.6" stroke-linecap="round"/><path d="M28 9 H33 M28 14 H32" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/>`,
  closure:`<path d="M12 5 C 5 5, 8 20, 3 20 C 8 20, 5 35, 12 35" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/><path d="M28 5 C 35 5, 32 20, 37 20 C 32 20, 35 35, 28 35" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="20" r="5" fill="var(--accent)"/><circle cx="20" cy="20" r="9" fill="none" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="2 2"/>`,
  coro:`<path d="M6 13 H28" stroke="var(--va)" stroke-width="2.6" stroke-linecap="round"/><path d="M23 7 L30 13 L23 19" fill="none" stroke="var(--va)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 27 H12" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/><path d="M17 21 L10 27 L17 33" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  error:`<path d="M20 4 L37 34 H3 Z" fill="var(--bad)" fill-opacity=".18" stroke="var(--bad)" stroke-width="2.4" stroke-linejoin="round"/><line x1="20" y1="14" x2="20" y2="24" stroke="var(--ink)" stroke-width="2.8" stroke-linecap="round"/><circle cx="20" cy="29.5" r="1.9" fill="var(--ink)"/>`,
  class:`<rect x="6" y="5" width="28" height="30" rx="3" fill="none" stroke="var(--ink)" stroke-width="2.2"/><rect x="6" y="5" width="28" height="9" rx="3" fill="var(--accent)"/><path d="M11 20 H27 M11 25 H23 M11 30 H25" stroke="var(--muted)" stroke-width="1.8" stroke-linecap="round"/>`,
  inherit:`<rect x="13" y="3" width="14" height="10" rx="2" fill="var(--accent)"/><rect x="3" y="27" width="14" height="10" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><rect x="23" y="27" width="14" height="10" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M10 27 V20 H30 V27 M20 20 V13" fill="none" stroke="var(--muted)" stroke-width="1.8"/><path d="M16 16 L20 12 L24 16" fill="none" stroke="var(--muted)" stroke-width="1.8" stroke-linejoin="round"/>`,
  compose:`<rect x="3" y="3" width="34" height="34" rx="4" fill="none" stroke="var(--ink)" stroke-width="2.2"/><rect x="8" y="8" width="11" height="11" rx="2" fill="var(--accent)"/><rect x="21" y="8" width="11" height="11" rx="2" fill="var(--va)"/><rect x="8" y="21" width="11" height="11" rx="2" fill="var(--vb)"/><rect x="21" y="21" width="11" height="11" rx="2" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="2 2"/>`,
  pattern:`<circle cx="9" cy="9" r="4.5" fill="var(--accent)"/><circle cx="31" cy="9" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="9" cy="31" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="31" cy="31" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M13 11 L27 29 M13 9 H26 M9 13 V26" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round"/>`,
  arch:`<rect x="4" y="5" width="32" height="8" rx="2" fill="var(--accent)"/><rect x="4" y="16" width="15" height="8" rx="2" fill="var(--va)"/><rect x="21" y="16" width="15" height="8" rx="2" fill="var(--va)"/><rect x="4" y="27" width="32" height="8" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/>`,
  style:`<path d="M5 8 H24 M10 14 H33 M10 20 H28 M15 26 H31 M5 32 H18" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/><path d="M5 14 V26" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/>`,
  types:`<path d="M12 9 L4 20 L12 31 M28 9 L36 20 L28 31" fill="none" stroke="var(--muted)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 12 H26 M20 12 V30" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>`,
  data:`<rect x="3" y="6" width="9" height="9" rx="1.5" fill="var(--accent)"/><rect x="14" y="6" width="9" height="9" rx="1.5" fill="var(--accent)" fill-opacity=".55"/><rect x="25" y="6" width="9" height="9" rx="1.5" fill="none" stroke="var(--muted)" stroke-width="1.6"/><circle cx="8" cy="29" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="21" cy="29" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/><circle cx="34" cy="29" r="4.5" fill="var(--va)"/><path d="M12.5 29 H16.5 M25.5 29 H29.5" stroke="var(--ink)" stroke-width="1.8"/>`,
  perf:`<path d="M5 30 A 16 16 0 1 1 35 30" fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/><path d="M5 30 A 16 16 0 0 1 29 9" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round"/><line x1="20" y1="26" x2="29" y2="14" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="26" r="3" fill="var(--ink)"/>`,
  buffer:`<rect x="3" y="12" width="34" height="16" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M11.5 12 V28 M20 12 V28 M28.5 12 V28" stroke="var(--muted)" stroke-width="1.4"/><rect x="3" y="12" width="8.5" height="16" rx="2" fill="var(--accent)"/><rect x="11.5" y="12" width="8.5" height="16" fill="var(--accent)" fill-opacity=".5"/><text x="20" y="9" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="7" fill="var(--muted)">0x2A</text>`,
  async:`<path d="M4 10 H36" stroke="var(--line)" stroke-width="1.5"/><path d="M4 20 H36" stroke="var(--line)" stroke-width="1.5"/><path d="M4 30 H36" stroke="var(--line)" stroke-width="1.5"/><rect x="5" y="7" width="12" height="6" rx="2" fill="var(--accent)"/><rect x="14" y="17" width="16" height="6" rx="2" fill="var(--va)"/><rect x="22" y="27" width="12" height="6" rx="2" fill="var(--vb)"/><path d="M17 10 L17 20 M30 20 L30 30" stroke="var(--muted)" stroke-width="1.3" stroke-dasharray="2 2"/>`,
  ecs:`<g fill="var(--muted)" fill-opacity=".35"><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="22" y="13" width="7" height="7" rx="1"/><rect x="31" y="22" width="7" height="7" rx="1"/><rect x="13" y="31" width="7" height="7" rx="1"/></g><g fill="var(--accent)"><rect x="22" y="4" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/><rect x="31" y="13" width="7" height="7" rx="1"/><rect x="22" y="22" width="7" height="7" rx="1"/><rect x="31" y="31" width="7" height="7" rx="1"/><rect x="13" y="22" width="7" height="7" rx="1"/></g><g fill="var(--ink)"><circle cx="6" cy="7.5" r="2.5"/><circle cx="6" cy="16.5" r="2.5"/><circle cx="6" cy="25.5" r="2.5"/><circle cx="6" cy="34.5" r="2.5"/></g>`,
  reactive:`<circle cx="8" cy="10" r="4.5" fill="var(--accent)"/><circle cx="8" cy="30" r="4.5" fill="var(--accent)"/><circle cx="22" cy="20" r="5" fill="none" stroke="var(--va)" stroke-width="2.4"/><circle cx="34" cy="20" r="3.6" fill="var(--ink)"/><path d="M12 12 L17.5 17.5 M12 28 L17.5 22.5 M27 20 H30" stroke="var(--muted)" stroke-width="1.8" stroke-linecap="round"/>`,
  interp:`<rect x="14" y="3" width="12" height="8" rx="2" fill="var(--accent)"/><rect x="3" y="18" width="12" height="8" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><rect x="25" y="18" width="12" height="8" rx="2" fill="none" stroke="var(--ink)" stroke-width="2"/><rect x="20" y="31" width="10" height="7" rx="2" fill="var(--va)"/><rect x="31" y="31" width="7" height="7" rx="2" fill="var(--vb)"/><path d="M17 11 L10 18 M23 11 L30 18 M28 26 L25 31 M32 26 L34 31" stroke="var(--muted)" stroke-width="1.6" stroke-linecap="round"/>`,
};
const glyph = (g, s=40)=>`<svg width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true">${GLYPH[g]||''}</svg>`;
const chev = `<svg class="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2 L8 6 L4 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const demoById = id=>demos.find(d=>d.id===id);
const subjById = id=>subjects.find(s=>s.id===id);

/* ---------- categories > subjects > topics ---------- */
const CATEGORIES = [
  {id:'lang', title:'How Luau works', blurb:'What the language does underneath: metatables, closures, coroutines and errors.', subjects:['meta', 'closure', 'coro', 'errors']},
  {id:'oop', title:'Object structures', blurb:'Ways to model the things in your game: classes, inheritance, composition and proven patterns.', subjects:['class', 'inherit', 'compose', 'patterns']},
  {id:'craft', title:'Codebase craft', blurb:'Keeping a whole project readable as it grows: architecture, style, the type checker and functional techniques.', subjects:['arch', 'style', 'types', 'typesadv', 'func']},
  {id:'data', title:'Data & speed', blurb:'How data is laid out, searched, packed into bytes, saved safely and made fast.', subjects:['ds', 'algo', 'perf', 'buffer', 'save']},
  {id:'adv', title:'Advanced systems', blurb:'Bigger designs for big games: async jobs, ECS, reactive state, your own small language, and deterministic simulation.', subjects:['async', 'ecs', 'reactive', 'interp', 'determ']},
];
{ // anything not placed above still shows up
  const placed = new Set(CATEGORIES.flatMap(c=>c.subjects));
  const extra = subjects.filter(s=>!placed.has(s.id)).map(s=>s.id);
  if (extra.length) CATEGORIES[CATEGORIES.length - 1].subjects.push(...extra);
  CATEGORIES.forEach(c=>{ c.list = c.subjects.map(id=>subjById(id)).filter(Boolean); });
}
const catOf = subjectId=>CATEGORIES.find(c=>c.subjects.includes(subjectId));

/* ---------- home ---------- */
const store = {get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch(e){} }};
const card = s=>`<a class="subj-card" href="#${s.id}">${glyph(s.glyph)}<h3>${esc(s.title)}</h3><p>${esc(s.blurb)}</p><span class="count">${s.demos.length} topics${s.level ? ` <span class="tag-adv">${esc(s.level)}</span>` : ''}</span></a>`;
let homeOpen = ['lang'];
try { homeOpen = JSON.parse(store.get('rll-home-open') || '["lang"]'); } catch(e){}
$('subjects').innerHTML = CATEGORIES.map(c=>`<details class="hcat" data-c="${c.id}"${homeOpen.includes(c.id) ? ' open' : ''}><summary>
  <span class="hcat-icons">${c.list.slice(0, 4).map(s=>glyph(s.glyph, 26)).join('')}</span>
  <span class="hcat-text"><h2>${esc(c.title)}</h2><p>${esc(c.blurb)}</p></span>
  <span class="hcat-n">${c.list.length} subjects · ${c.list.reduce((n, s)=>n + s.demos.length, 0)} topics</span>${chev}</summary>
  <div class="subjects">${c.list.map(card).join('')}</div></details>`).join('');
$('subjects').addEventListener('toggle', ()=>{
  const open = [...document.querySelectorAll('#subjects .hcat[open]')].map(d=>d.dataset.c);
  store.set('rll-home-open', JSON.stringify(open));
}, true);

let finderFilter = 'all', finderQuery = '';
const FINDER = Lab.FINDER.filter(([, , id])=>{ const ok = !!demoById(id); if (!ok) console.warn('[Luau Lab] finder points at a missing topic:', id); return ok; });
function renderFinder(){
  const chips = [['all','All']].concat(CATEGORIES.map(c=>[c.id, c.title]));
  $('finderFilter').innerHTML = chips.map(([id,t])=>`<button type="button" class="chip" data-f="${id}" aria-pressed="${finderFilter===id}">${esc(t)}</button>`).join('');
  const words = finderQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = FINDER.filter(([t,c,id])=>{
    const d = demoById(id), s = subjById(d.subject);
    if (finderFilter !== 'all' && catOf(d.subject).id !== finderFilter) return false;
    const hay = `${t} ${c} ${d.title} ${d.short} ${s.title}`.toLowerCase();
    return words.every(w=>hay.includes(w));
  });
  $('finder').innerHTML = rows.map(([t,c,id])=>`<a href="#${id}"><b>${esc(t)}</b><code>${esc(c)}</code><small>${esc(subjById(demoById(id).subject).title)} › ${esc(demoById(id).title)}</small></a>`).join('');
  $('finderEmpty').hidden = rows.length > 0;
}
$('finderFilter').addEventListener('click', e=>{ const b = e.target.closest('button'); if (!b) return; finderFilter = b.dataset.f; renderFinder(); });
$('finderSearch').addEventListener('input', e=>{ finderQuery = e.target.value; renderFinder(); });
renderFinder();

/* ---------- sidebar ---------- */
const subjectGroup = s=>`<details class="sgroup" data-s="${s.id}"><summary>${glyph(s.glyph,22)}<span>${esc(s.title)}</span><span class="n">${s.demos.length}</span>${chev}</summary><div class="tlist">${s.demos.map(d=>`<a href="#${d.id}" data-d="${d.id}">${esc(d.title)}${d.adv ? '<span class="tag-adv">Adv</span>' : ''}<small>${esc(d.short)}</small></a>`).join('')}</div></details>`;
$('srailFull').innerHTML = CATEGORIES.map(c=>`<details class="scat" data-c="${c.id}"><summary><span>${esc(c.title)}</span>${chev}</summary><div class="scat-list">${c.list.map(subjectGroup).join('')}</div></details>`).join('');
$('srailMini').innerHTML = CATEGORIES.map(c=>c.list.map(s=>`<a href="#${s.id}" data-s="${s.id}" title="${esc(s.title)}" aria-label="${esc(s.title)}">${glyph(s.glyph,24)}</a>`).join('')).join('<hr>');
const narrow = window.matchMedia('(max-width: 900px)');
function setCollapsed(c){
  document.body.classList.toggle('rail-collapsed', c); store.set('rll-rail-collapsed', c ? '1' : '0');
  const b = $('railToggle'); b.setAttribute('aria-label', c ? 'Expand sidebar' : 'Collapse sidebar'); b.title = b.getAttribute('aria-label');
  b.querySelector('.collapse-ico').style.rotate = c ? '180deg' : '';
}
setCollapsed(store.get('rll-rail-collapsed') === '1');
const closeDrawer = ()=>document.body.classList.remove('rail-open');
/* sidebar width: drag the handle on its right edge (200 to 440 px), double-click to reset */
const RAIL_MIN = 200, RAIL_MAX = 440, RAIL_DEFAULT = 260;
const setRailWidth = w=>{ w = Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, w))); document.body.style.setProperty('--rail-w', w + 'px'); return w; };
setRailWidth(parseFloat(store.get('rll-rail-w')) || RAIL_DEFAULT);
$('railResize').addEventListener('pointerdown', e=>{
  e.preventDefault();
  const handle = e.currentTarget, left = $('srail').getBoundingClientRect().left;
  handle.setPointerCapture(e.pointerId); document.body.classList.add('rail-resizing');
  const move = ev=>setRailWidth(ev.clientX - left);
  const up = ev=>{ store.set('rll-rail-w', String(setRailWidth(ev.clientX - left))); document.body.classList.remove('rail-resizing');
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
});
$('railResize').addEventListener('dblclick', ()=>store.set('rll-rail-w', String(setRailWidth(RAIL_DEFAULT))));
$('railToggle').addEventListener('click', ()=>{ if (narrow.matches) closeDrawer(); else setCollapsed(!document.body.classList.contains('rail-collapsed')); });
$('drawerBtn').addEventListener('click', ()=>document.body.classList.add('rail-open'));
$('railBackdrop').addEventListener('click', closeDrawer);
document.addEventListener('keydown', e=>{ if (e.key === 'Escape') closeDrawer(); });
function updateRail(d, changedSubject){
  const cat = catOf(d.subject);
  document.querySelectorAll('#srailFull .scat').forEach(g=>{ const mine = !!cat && g.dataset.c === cat.id; g.classList.toggle('current', mine); if (mine) g.open = true; else if (changedSubject) g.open = false; });
  document.querySelectorAll('#srailFull .sgroup').forEach(g=>{ const mine = g.dataset.s === d.subject; g.classList.toggle('current', mine); if (changedSubject) g.open = mine; else if (mine) g.open = true; });
  document.querySelectorAll('#srailFull .tlist a').forEach(a=>a.setAttribute('aria-current', a.dataset.d === d.id ? 'true' : 'false'));
  document.querySelectorAll('#srailMini a').forEach(a=>a.setAttribute('aria-current', a.dataset.s === d.subject ? 'true' : 'false'));
  const rail = $('srail'), a = rail.querySelector('.tlist a[aria-current="true"]');
  if (a){ const top = a.offsetTop, bottom = top + a.offsetHeight; if (top < rail.scrollTop + 40 || bottom > rail.scrollTop + rail.clientHeight - 20) rail.scrollTop = top - rail.clientHeight/3; }
}

/* ---------- cheat sheet ---------- */
const refKeys = Object.keys(Lab.REF);
let refTab = refKeys[0];
function renderRef(){
  $('refTabs').innerHTML = refKeys.map(k=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${k===refTab}">${esc(Lab.REF[k].title)}</button>`).join('');
  $('refTable').innerHTML = `<thead><tr><th>Name</th><th>What it does</th><th>Example</th><th>Typical use</th></tr></thead><tbody>${Lab.REF[refTab].rows.map(([a,b,c,d])=>`<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>${esc(c)}</td><td>${esc(d)}</td></tr>`).join('')}</tbody>`;
}
$('refTabs').addEventListener('click', e=>{ const b = e.target.closest('button'); if (!b) return; refTab = b.dataset.tab; renderRef(); });
if (refKeys.length) renderRef();

/* ---------- resizable lesson panel ---------- */
const PANELS = {lesson: {key:'rll-lesson-w', prop:'--lesson-w', min:300, max:()=>document.querySelector('.workspace').clientWidth * 0.6}};
function setPanel(name, v){
  const p = PANELS[name], st = document.body.style;
  if (v == null){ st.removeProperty(p.prop); return null; }
  v = Math.round(Math.min(p.max(), Math.max(p.min, v))); st.setProperty(p.prop, v + 'px'); return v;
}
function dragResize(handle, name, valueFrom){
  handle.addEventListener('pointerdown', e=>{
    e.preventDefault(); e.stopPropagation();
    handle.setPointerCapture(e.pointerId); document.body.classList.add('panel-resizing', 'resizing-' + name);
    const move = ev=>setPanel(name, valueFrom(ev));
    const up = ev=>{ store.set(PANELS[name].key, String(setPanel(name, valueFrom(ev))));
      document.body.classList.remove('panel-resizing', 'resizing-' + name);
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
  });
  handle.addEventListener('dblclick', ()=>{ setPanel(name, null); store.set(PANELS[name].key, ''); });
}
{ const saved = parseFloat(store.get(PANELS.lesson.key)); if (saved > 0) document.body.style.setProperty('--lesson-w', Math.max(300, saved) + 'px'); }
dragResize($('lessonResize'), 'lesson', ev=>document.querySelector('.workspace').getBoundingClientRect().right - ev.clientX);

/* ---------- the step-through runner ---------- */
const R = {d:null, exI:0, ex:null, i:0, timer:null};
const codeEl = $('tcode'), varsEl = $('vars'), consoleEl = $('console'), noteEl = $('stepNote'), rangeEl = $('stRange'), countEl = $('stCount'), playEl = $('stPlay');

function loadExample(i){
  const exs = Lab.examplesOf(R.d);
  R.exI = Math.max(0, Math.min(exs.length - 1, i)); R.ex = exs[R.exI];
  $('exSel').innerHTML = exs.length > 1 ? exs.map((e, k)=>`<button type="button" role="tab" data-ex="${k}" aria-selected="${k === R.exI}">${esc(e.name)}</button>`).join('') : '';
  $('exLabel').textContent = exs.length > 1 ? 'Examples' : R.ex.name;
  codeEl.innerHTML = R.ex.lines.map((ln, k)=>`<span class="ln" data-n="${k + 1}"><i>${k + 1}</i><span>${hl(ln) || ' '}</span></span>`).join('');
  rangeEl.max = String(R.ex.list.length - 1);
  stop(); go(0);
}
function go(i){
  const L = R.ex.list; R.i = Math.max(0, Math.min(L.length - 1, i));
  const fr = L[R.i];
  codeEl.querySelectorAll('.ln').forEach(el=>{
    const n = +el.dataset.n; el.classList.toggle('cur', n === fr.line);
  });
  const cur = codeEl.querySelector('.ln.cur');
  if (cur){ const top = cur.offsetTop, h = codeEl.clientHeight; if (top < codeEl.scrollTop + 20 || top > codeEl.scrollTop + h - 40) codeEl.scrollTop = top - h / 3; }
  const keys = Object.keys(fr.vars);
  varsEl.innerHTML = keys.length ? keys.map(k=>`<div class="var${fr.changed.has(k) ? ' changed' : ''}"><span class="vk">${esc(k)}</span><span class="vv">${hl(fr.vars[k])}</span></div>`).join('') : '<p class="empty">Nothing yet.</p>';
  const old = fr.out.length - fr.printed;
  consoleEl.innerHTML = fr.out.length ? fr.out.map((o, k)=>`<span class="${k >= old ? 'new' : ''}${/^(error|warn)/i.test(o) ? ' err' : ''}">${esc(o)}</span>`).join('\n') : '<span class="empty">Nothing printed yet.</span>';
  consoleEl.scrollTop = consoleEl.scrollHeight;
  noteEl.innerHTML = `<b>Step ${R.i + 1}.</b> ${fr.note}`;
  rangeEl.value = String(R.i); countEl.textContent = `${R.i + 1} / ${L.length}`;
  $('stPrev').disabled = R.i === 0; $('stFirst').disabled = R.i === 0; $('stNext').disabled = R.i === L.length - 1;
  if (R.i === L.length - 1) stop();
}
function stop(){ clearInterval(R.timer); R.timer = null; playEl.textContent = R.ex && R.i === R.ex.list.length - 1 ? 'Replay' : 'Play'; }
function play(){
  if (R.timer){ stop(); return; }
  if (R.i === R.ex.list.length - 1) go(0);
  playEl.textContent = 'Pause';
  R.timer = setInterval(()=>{ if (R.i >= R.ex.list.length - 1) stop(); else go(R.i + 1); }, 1400);
}
$('exSel').addEventListener('click', e=>{ const b = e.target.closest('button'); if (b) loadExample(+b.dataset.ex); });
$('stPrev').addEventListener('click', ()=>{ stop(); go(R.i - 1); });
$('stNext').addEventListener('click', ()=>{ stop(); go(R.i + 1); });
$('stFirst').addEventListener('click', ()=>{ stop(); go(0); });
playEl.addEventListener('click', play);
rangeEl.addEventListener('input', ()=>{ stop(); go(+rangeEl.value); });
codeEl.addEventListener('click', e=>{ // click a line to jump to the next step that runs it
  const ln = e.target.closest('.ln'); if (!ln) return;
  const n = +ln.dataset.n, L = R.ex.list;
  for (let k = 1; k <= L.length; k++){ const j = (R.i + k) % L.length; if (L[j].line === n){ stop(); go(j); return; } }
});
document.addEventListener('keydown', e=>{
  if (!R.d || $('view-subject').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest('input, select, textarea, [contenteditable]')) return;
  if (e.key === 'ArrowRight'){ e.preventDefault(); stop(); go(R.i + 1); }
  else if (e.key === 'ArrowLeft'){ e.preventDefault(); stop(); go(R.i - 1); }
  else if (e.key === 'Home'){ e.preventDefault(); stop(); go(0); }
  else if (e.key === ' ' && !e.target.closest('button, a')){ e.preventDefault(); play(); }
});

/* ---------- lesson ---------- */
const lessonEl = $('lesson');
let lessonTab = 'idea';
const TABS = [['idea','Idea'],['code','Luau code'],['uses','In games'],['gotchas','Watch out']];
function copyButton(btn, srcEl){
  btn.addEventListener('click', ()=>{
    const txt = srcEl.textContent, done = ok=>{ btn.textContent = ok ? 'Copied' : 'Select and copy'; setTimeout(()=>btn.textContent='Copy', 1600); };
    const sel = ()=>{ const r = document.createRange(); r.selectNodeContents(srcEl); const g = getSelection(); g.removeAllRanges(); g.addRange(r); };
    try { navigator.clipboard.writeText(txt).then(()=>done(true), ()=>{ sel(); done(false); }); } catch(e){ sel(); done(false); }
  });
}
function renderLesson(d){
  const s = subjById(d.subject), idx = s.demos.indexOf(d), prev = s.demos[idx-1], next = s.demos[idx+1];
  const exs = Lab.examplesOf(d);
  const full = d.code ? Lab.tidy(d.code) : exs.map(e=>exs.length > 1 ? `-- ${e.name}\n${e.code}` : e.code).join('\n\n');
  lessonEl.innerHTML = `
    <p class="eyebrow">${esc(s.title)} · ${idx+1} of ${s.demos.length}${d.adv || s.level ? ' · Advanced' : ''}</p>
    <h2>${esc(d.title)}</h2>
    <code class="sig">${esc(d.sig)}</code>
    <div class="ltabs" role="tablist">${TABS.map(([k,t])=>`<button type="button" role="tab" data-t="${k}" aria-selected="${k===lessonTab}">${t}</button>`).join('')}</div>
    <div class="lpanel" data-p="idea"${lessonTab==='idea'?'':' hidden'}>${d.body}</div>
    <div class="lpanel" data-p="code"${lessonTab==='code'?'':' hidden'}>
      <p class="code-note">${d.code ? 'A fuller version you can drop into a project.' : 'The example on the left, ready to run.'} Paste it into a <b>Script</b> in <b>ServerScriptService</b> and press Play. The Output window shows what the console here shows.</p>
      <div class="codebox"><div class="codebar"><span>${d.code ? 'Pattern' : 'Example'}</span><button type="button" id="copyBtn">Copy</button></div><pre class="code"><code id="codeOut">${hl(full)}</code></pre></div></div>
    <div class="lpanel" data-p="uses"${lessonTab==='uses'?'':' hidden'}><ul class="items">${d.uses.map(u=>`<li>${u}</li>`).join('')}</ul></div>
    <div class="lpanel" data-p="gotchas"${lessonTab==='gotchas'?'':' hidden'}><ul class="items warn">${d.gotchas.map(u=>`<li>${u}</li>`).join('')}</ul></div>
    <nav class="pager" aria-label="Topic pages">
      ${prev?`<a href="#${prev.id}"><small>Previous</small>${esc(prev.title)}</a>`:''}
      ${next?`<a class="next" href="#${next.id}"><small>Next</small>${esc(next.title)}</a>`:`<a class="next" href="#home"><small>Done with ${esc(s.title)}</small>All subjects</a>`}
    </nav>`;
  lessonEl.querySelector('.ltabs').addEventListener('click', e=>{ const b = e.target.closest('button'); if (!b) return; lessonTab = b.dataset.t;
    lessonEl.querySelectorAll('.ltabs button').forEach(x=>x.setAttribute('aria-selected', x===b ? 'true' : 'false'));
    lessonEl.querySelectorAll('.lpanel').forEach(pn=>pn.hidden = pn.dataset.p !== lessonTab); });
  copyButton($('copyBtn'), $('codeOut'));
  lessonEl.scrollTop = 0;
}

function showTopic(d){
  const s = subjById(d.subject), changedSubject = !R.d || R.d.subject !== d.subject;
  R.d = d;
  $('subjGlyph').innerHTML = glyph(s.glyph, 34); $('subjTitle').textContent = s.title; $('subjBlurb').textContent = s.blurb; $('crumbSubj').textContent = s.title;
  updateRail(d, changedSubject); closeDrawer();
  renderLesson(d); loadExample(0);
  document.title = `${d.title} · ${SITE}`;
  return changedSubject;
}

/* ---------- router ---------- */
const views = {home:$('view-home'), subject:$('view-subject'), ref:$('view-ref')};
function setView(name){
  Object.entries(views).forEach(([k,el])=>el.hidden = k !== name);
  document.querySelectorAll('.topnav a').forEach(a=>a.setAttribute('aria-current', a.dataset.view === name ? 'page' : 'false'));
  if (name !== 'subject'){ stop(); R.d = null; }
}
function route(){
  const id = decodeURIComponent(location.hash.slice(1));
  if (id === 'reference'){ setView('ref'); document.title = `Cheat sheet · ${SITE}`; window.scrollTo(0,0); return; }
  if (id === 'finder'){ setView('home'); document.title = SITE; $('finder-sec').scrollIntoView(); return; }
  const s = subjById(id), d = s ? s.demos[0] : demoById(id);
  if (d){ setView('subject'); const fresh = showTopic(d); if (fresh) window.scrollTo(0,0); return; }
  setView('home'); document.title = SITE; window.scrollTo(0,0);
}
window.addEventListener('hashchange', route);
route();
})();
