/* Roblox Luau Lab: topic registry and Luau highlighter.
   Topic files call Lab.subject(...) and add topics; app.js drives the UI.

   A topic looks like:
   {
     id, title, short, sig,
     ex: {code, steps} or [{name, code, steps}, ...],   // the step-through example(s)
     steps: [[line, note, vars?, out?], ...]
        line  = line number, or a piece of text: the first line containing it
        vars  = {name: 'shown value'}; later steps keep earlier values, null removes one
        out   = a printed line, or an array of them
     body, uses[], gotchas[], code? (a fuller version for the Luau code tab)
   }
*/
(function(){
"use strict";
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

/* ---------- Luau highlighter ---------- */
const KW = new Set('local function end if then else elseif for in do return while repeat until and or not nil true false break continue export'.split(' '));
const GL = new Set(('setmetatable getmetatable rawget rawset rawequal rawlen pairs ipairs next select typeof tostring tonumber print warn error pcall xpcall assert require unpack newproxy gcinfo ' +
  'table string math coroutine task buffer bit32 utf8 os debug game workspace Instance self script vector').split(' '));
function hl(src){
  const re = /(--\[(=*)\[[\s\S]*?\]\2\]|--[^\n]*)|(\[(=*)\[[\s\S]*?\]\4\]|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b0[xb][0-9A-Fa-f_]+\b|\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(src))){
    out += esc(src.slice(last, m.index));
    if (m[1]) out += `<span class="t-com">${esc(m[1])}</span>`;
    else if (m[3]) out += `<span class="t-str">${esc(m[3])}</span>`;
    else if (m[5]) out += `<span class="t-num">${m[5]}</span>`;
    else {
      const w = m[6], rest = src.slice(re.lastIndex);
      // "type" and "typeof" are only keywords in some places: type Name = ..., export type ...
      const isType = w === 'type' && /^\s+[A-Za-z_]/.test(rest) && /(^|\n)\s*(export\s+)?$/.test(src.slice(0, m.index));
      const isTypeFn = w === 'function' && /type\s+$/.test(src.slice(0, m.index));
      if (KW.has(w) || isType || isTypeFn) out += `<span class="t-kw">${w}</span>`;
      else if (GL.has(w)) out += `<span class="t-glob">${w}</span>`;
      else if (/^[A-Z]/.test(w) && /^\s*[<=,)>|&?\]]/.test(rest) && /(:\s*|::\s*|->\s*|type\s+|<|,\s*|\|\s*)$/.test(src.slice(Math.max(0, m.index - 12), m.index))) out += `<span class="t-type">${w}</span>`;
      else out += w;
    }
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}

/* ---------- registry ---------- */
const subjects = [], demos = [];
function subject(s){
  const S = {...s, demos:[]}; subjects.push(S);
  return d=>{ d.subject = S.id; S.demos.push(d); demos.push(d); };
}

/* Turn a topic's example(s) into ready-to-draw frames. */
const tidy = code=>code.replace(/^\n+|\s+$/g, '').replace(/^(?: {4})+/gm, m=>'\t'.repeat(m.length / 4)); // house style: tabs
function frames(ex){
  const lines = tidy(ex.code).split('\n');
  const findLine = (want, from)=>{
    if (typeof want === 'number') return want;
    for (let i = 0; i < lines.length; i++){ const j = (from + i) % lines.length; if (lines[j].includes(want)) return j + 1; }
    console.warn('[Luau Lab] step line not found:', want); return 1;
  };
  let vars = {}, out = [], prevLine = 0;
  const list = ex.steps.map(([line, note, set, print])=>{
    const changed = new Set();
    if (set){ vars = {...vars}; for (const [k, v] of Object.entries(set)){ if (v === null) delete vars[k]; else { vars[k] = v; changed.add(k); } } }
    const printed = print == null ? [] : [].concat(print);
    out = out.concat(printed);
    const ln = findLine(line, typeof line === 'number' ? 0 : Math.max(0, prevLine - 1));
    prevLine = ln;
    return {line: ln, note, vars, changed, out, printed: printed.length};
  });
  return {lines, list};
}
function examplesOf(d){
  if (!d._ex){
    const raw = Array.isArray(d.ex) ? d.ex : [d.ex];
    d._ex = raw.map((e, i)=>({name: e.name || (raw.length > 1 ? `Example ${i + 1}` : 'Example'), code: tidy(e.code), ...frames(e)}));
  }
  return d._ex;
}

window.Lab = {subjects, demos, subject, esc, hl, examplesOf, tidy, FINDER:[], REF:{}};
})();
