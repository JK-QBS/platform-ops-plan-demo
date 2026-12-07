// V2: compact layout, left nav, quarterly view per theme and overall.
// Usage: node build-breakdown2.cjs <repoRoot> <outFile>
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(process.argv[2]) + path.sep;
const OUT = process.argv[3];
const rd = f => JSON.parse(fs.readFileSync(ROOT + f, 'utf8'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const plan = rd('plan/plan.json');
const META = plan.meta;
const themes = rd('plan/themes.json');
const domains = rd('plan/domains.json').domains;
const epics = {};
for (const f of fs.readdirSync(ROOT + 'plan/epics').filter(f => f.endsWith('.json'))) { const e = rd('plan/epics/' + f); epics[e.code] = e; }
const hzOf = {}; for (const [h, l] of Object.entries(plan.horizonOrder)) l.forEach(c => hzOf[c] = h);
let commit = 'local'; try { commit = require('child_process').execFileSync('git', ['-C', ROOT.slice(0, -1), 'log', '-1', '--format=%h'], { encoding: 'utf8' }).trim(); } catch (e) {}

const SC = { Built: 'b1', Partly: 'b2', 'Not started': 'b3', Later: 'b4' };
const cnt = { Built: 0, Partly: 0, 'Not started': 0, Later: 0 };
let nStories = 0, nFeatures = 0;
const isStory = s => s.Story && !/^\(no story drafted/i.test(s.Story);
for (const e of Object.values(epics)) for (const f of e.features || []) { cnt[f.status]++; nFeatures++; nStories += (f.stories || []).filter(isStory).length; }
const nEpics = Object.keys(epics).length;
const hc = h => plan.horizonOrder[h].length;

const ADO = { adopt: 'Takes on an existing ADO epic', new: 'No ADO epic yet (proposed)', extend: 'Extends an existing ADO epic', coord: 'Another team owns it; we track it' };
const TAG = { REC: 'ADO reconciliation, 4 Dec', OPE: 'Efficiency reshape, 5 Dec', SIZE: 'Epic resize, 5 Dec', SWP: 'Sweep to 6 Dec', R1: 'Exec review 1', R3: 'Exec review 3', RV: 'Review', DAN: 'Owner ruling' };
const THEME_COLOUR = ['#d9631e', '#7b4fc9', '#2e9c4a', '#009DE2', '#0fa3a3', '#9BA2AA'];

// ---------- quarterly view ----------
const COLS = [
  { k: 'q426', t: "Q4 '26", s: 'PI 26.4 · 16 Dec to 19 Jan' },
  { k: 'q127', t: "Q1 '27", s: 'PI 27.1 · Now' },
  { k: 'q23', t: "Q2 to Q3 '27", s: 'PI 27.2 to 27.3 · Next' },
  { k: 'q4', t: "Q4 '27 on", s: 'PI 27.4 onward · Later' },
  { k: 'coord', t: 'Coordinate', s: 'Data team sets the order' },
];
const HZ_COL = { Now: 'q127', Next: 'q23', Later: 'q4', Coordinate: 'coord' };
const short = (t, n = 120) => {
  let x = String(t || '').replace(/\s+/g, ' ').trim();
  const m = x.match(/^(.*?[.!?])(\s|$)/); if (m && m[1].length > 30) x = m[1];
  if (x.length > n) x = x.slice(0, n).replace(/\s+\S*$/, '') + '...';
  return x;
};
const colOfTag = t => {
  t = String(t || '');
  if (/26\.4/.test(t)) return 'q426';
  if (/^(2027 Q1 \/ )?PI 27\.1/.test(t) || /2027 Q1/.test(t)) return 'q127';
  if (/27\.2/.test(t)) return 'q23';
  if (/27\.4/.test(t)) return 'q4';
  return null;
};
// items[col] = [{code, text, kind}]
const quarterItems = codes => {
  const items = Object.fromEntries(COLS.map(c => [c.k, []]));
  for (const code of codes) {
    const e = epics[code]; if (!e) continue;
    const ec = HZ_COL[hzOf[code] || e.horizon];
    const done = plan.done[code] || (e.workbook && e.workbook['Done for Now (V5)']);
    items[ec].push({ code, text: short(done || e.outcome), kind: 'epic', name: e.name });
    const seen = new Set();
    for (const f of e.features || []) for (const s of f.stories || []) {
      if (!isStory(s)) continue;
      const c = colOfTag(s['Quarter / PI']);
      if (!c || (c === ec && c !== 'q426')) continue;
      const key = c + s.Story; if (seen.has(key)) continue; seen.add(key);
      items[c].push({ code: code + ' ' + f.id, text: short(s.Story, 100), kind: 'story' });
    }
  }
  return items;
};
const cell = (list, colour, showCode = true) => {
  const li = it => `<li class="${it.kind}"><i style="background:${colour}"></i><span><b>${esc(it.code)}</b> ${esc(it.text)}</span></li>`;
  const head = list.slice(0, 6), rest = list.slice(6);
  return `<ul>${head.map(li).join('')}</ul>${rest.length ? `<details class="more"><summary>+${rest.length} more</summary><ul>${rest.map(li).join('')}</ul></details>` : ''}`;
};
const quarterHtml = (codes, colour) => {
  const it = quarterItems(codes);
  const cols = COLS.filter(c => it[c.k].length);
  return `<div class="qrow" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map(c =>
    `<div class="qcol"><div class="qhead">${esc(c.t)}<small>${esc(c.s)}</small></div><div class="qbody">${cell(it[c.k], colour)}</div></div>`).join('')}</div>`;
};
// overall: one line per theme per quarter, listing epic codes
const overallQuarter = () => {
  const cols = COLS;
  return `<div class="qrow" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map(c => {
    const lines = themes.map((t, i) => {
      const all = quarterItems(t.epics)[c.k];
      const it = all.filter(x => x.kind === 'epic');
      const st = {}; all.filter(x => x.kind === 'story').forEach(x => { const k = x.code.split(' ')[0]; st[k] = (st[k] || 0) + 1; });
      const sk = Object.keys(st);
      if (!it.length && !sk.length) return '';
      const link = k => `<a href="#${k}" data-open="${k}">${esc(k)}</a>`;
      const stories = sk.length ? `<span class="soft">${it.length ? ' · ' : ''}stories: ${sk.map(k => link(k) + ' x' + st[k]).join(', ')}</span>` : '';
      return `<li><i style="background:${THEME_COLOUR[i]}"></i><span><b>${esc(t.name.replace(/ \(.*/, ''))}</b> ${it.map(x => link(x.code)).join(', ')}${stories}</span></li>`;
    }).join('');
    return `<div class="qcol"><div class="qhead">${esc(c.t)}<small>${esc(c.s)}</small></div><div class="qbody"><ul>${lines || '<li class="soft">Nothing placed here</li>'}</ul></div></div>`;
  }).join('')}</div>`;
};

// ---------- epics ----------
const storyRows = f => {
  const ss = (f.stories || []).filter(isStory);
  if (!ss.length) return `<p class="none">No stories drafted yet.</p>`;
  return `<div class="tw"><table class="st"><thead><tr><th>Story</th><th>State</th><th>ADO</th><th>PI</th><th>Owner</th></tr></thead><tbody>${ss.map(s =>
    `<tr><td>${esc(s.Story)}${s['Drafter flags'] ? `<small>${esc(s['Drafter flags'])}</small>` : ''}</td><td>${esc(s['Story state'])}</td><td>${s['ADO id'] ? esc(s['ADO id']) : '-'}</td><td>${esc(s['Quarter / PI'] || '-')}</td><td>${esc(s.Owner || '-')}</td></tr>`).join('')}</tbody></table></div>`;
};
const featureHtml = f => {
  const ns = (f.stories || []).filter(isStory).length;
  return `<details class="feat"><summary><span class="fid">${esc(f.id)}</span><span class="pill ${SC[f.status]}">${esc(f.status)}</span><span class="ft">${esc(f.title)}${f.tag && TAG[f.tag] ? `<span class="rtag">${esc(TAG[f.tag])}</span>` : ''}</span><span class="cnt">${ns}</span></summary><div class="fbody"><p class="ev"><b>Why this status:</b> ${esc(f.evidence || 'None recorded.')}</p>${storyRows(f)}</div></details>`;
};
const epicHtml = e => {
  const hz = hzOf[e.code] || e.horizon;
  const done = plan.done[e.code] || (e.workbook && e.workbook['Done for Now (V5)']);
  const fc = { Built: 0, Partly: 0, 'Not started': 0, Later: 0 }; (e.features || []).forEach(f => fc[f.status]++);
  const nf = (e.features || []).length;
  const bar = nf ? `<span class="mini" title="${fc.Built} built, ${fc.Partly} partly, ${fc['Not started']} not started, ${fc.Later} later">${['Built', 'Partly', 'Not started', 'Later'].filter(k => fc[k]).map(k => `<i class="${SC[k]}" style="flex:${fc[k]}"></i>`).join('')}</span>` : '';
  const pi = e.workbook && e.workbook['PI (V5, proposed)'];
  const m = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  return `<details class="epic" id="${esc(e.code)}" data-h="${esc(hz)}"><summary><span class="code">${esc(e.code)}</span><span class="en">${esc(e.name)}<small>${esc(e.sub || '')}</small></span><span class="hz h-${esc(hz)}">${esc(hz)}</span>${bar}<span class="cnt">${nf} feat.</span></summary>
  <div class="ebody">
   <p class="lead"><b>Delivers:</b> ${esc(e.outcome)}${done ? ` <b>Done for now:</b> ${esc(done)}` : ''}</p>
   <dl class="meta">${m('When', hz + (pi ? ' · ' + pi : ''))}${m('Owner', e.owner || 'Not named')}${m('Status', e.status)}${m('Home repo', e.home)}${m('ADO', (ADO[e.v] || '') + (e.ado ? '. ' + e.ado : ''))}${m('Pillar', e.pillar)}${m('Pilot', e.pilot)}${m('Was', e.was)}</dl>
   ${(e.notes || []).length ? `<details class="notes"><summary>Background, rulings and sources (${e.notes.length})</summary><ul>${e.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
   <div class="fl">${(e.features || []).map(featureHtml).join('') || '<p class="none">No features listed.</p>'}</div>
  </div></details>`;
};
const themeHtml = (t, i) => {
  const list = t.epics.filter(c => epics[c]);
  return `<section class="band ${i % 2 ? 'tint' : ''}" id="theme-${i}"><div class="wrap">
  <p class="kicker" style="color:${THEME_COLOUR[i]}">Theme ${i + 1} of ${themes.length} · ${list.length} epics</p>
  <h2>${esc(t.name)}</h2>
  <p class="lede">${esc(t.outcome)}</p>
  <p class="know"><b>We will know when:</b> ${esc(t.know)} <b>Owner:</b> ${esc(t.owner)} <b>ADO:</b> ${esc(t.id)}</p>
  <details class="notes"><summary>Scope notes for this theme</summary><p>${esc(t.gloss)}</p></details>
  ${t.strip ? `<div class="stages">${t.strip.map(s => `<div><b>${esc(s[0])}</b>${esc(s[1])}</div>`).join('')}</div>` : ''}
  <h3 class="sh">Outcomes by quarter</h3>
  ${quarterHtml(list, THEME_COLOUR[i])}
  <h3 class="sh">Epics</h3>
  <div class="epics">${list.map(c => epicHtml(epics[c])).join('')}</div>
  </div></section>`;
};

const tbl = (head, rows) => `<div class="tw"><table class="st"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// ---------- nav ----------
const nav = `<nav id="nav"><div class="nt">Plan breakdown</div>
 <input id="q" type="search" placeholder="Search" aria-label="Search">
 <div class="hzb"><button data-f="all" aria-pressed="true">All</button><button data-f="Now" aria-pressed="false">Now</button><button data-f="Next" aria-pressed="false">Next</button><button data-f="Later" aria-pressed="false">Later</button><button data-f="Coordinate" aria-pressed="false">Coord.</button></div>
 <div class="hzb"><button id="openall">Open shown</button><button id="closeall">Close all</button></div>
 <a href="#top" class="n1">Overview</a><a href="#read" class="n1">How to read</a><a href="#timing" class="n1">Timing by quarter</a><a href="#outcomes" class="n1">Outcomes</a>
 ${themes.map((t, i) => `<a href="#theme-${i}" class="n1"><i style="background:${THEME_COLOUR[i]}"></i>${esc(t.name.replace(/ \(.*/, ''))}</a><div class="chips">${t.epics.filter(c => epics[c]).map(c => `<a href="#${c}" data-open="${c}" data-h="${hzOf[c]}" title="${esc(epics[c].name)}">${c}</a>`).join('')}</div>`).join('')}
 <a href="#rollout" class="n1">Launch plan</a><a href="#risks" class="n1">Dependencies, risks, decisions</a></nav>`;

const css = `
:root{color-scheme:light dark;--bg:light-dark(#fff,#002554);--ink:light-dark(#002554,#fff);--soft:light-dark(#3d4f6b,#c9d3e0);--rule:light-dark(#d9dee5,#1d4370);--ocean:#005B99;--elec:#009DE2;--innov:#047BC1;--green:#8CC63F;--mid:#002554;--steel:#9BA2AA;--panel:light-dark(#f3f6f9,#0a3263)}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:12px}
body{margin:0;background:var(--bg);color:var(--ink);font:14.5px/1.45 Montserrat,Arial,Helvetica,sans-serif;overflow-x:clip}
#nav{position:fixed;inset:0 auto 0 0;width:212px;overflow-y:auto;background:var(--mid);color:#fff;padding:12px 10px 24px;z-index:10;font-size:13px}
#nav .nt{font-weight:800;font-size:14px;margin-bottom:8px}
#nav input,#nav button{font:inherit;font-size:12.5px;border-radius:5px;border:1px solid #1d4370;background:#0a3263;color:#fff;padding:4px 8px}
#nav input{width:100%;margin-bottom:6px}.hzb{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}#nav button{cursor:pointer;padding:3px 7px}#nav button[aria-pressed=true]{background:var(--elec);border-color:var(--elec);color:var(--mid);font-weight:700}
#nav a{color:#fff;text-decoration:none;display:block}#nav a.n1{padding:5px 6px;margin-top:2px;border-radius:5px;font-weight:600;display:flex;align-items:center;gap:6px}#nav a.n1 i{width:9px;height:9px;border-radius:2px;flex:none}
#nav a.n1:hover,#nav a.n1.on{background:#0a3263}#nav a.n1.on{box-shadow:inset 3px 0 var(--elec)}
.chips{display:flex;flex-wrap:wrap;gap:3px;padding:2px 4px 4px 20px}.chips a{font-size:11px;padding:1px 5px;border:1px solid #1d4370;border-radius:4px;color:#c9d3e0}.chips a:hover{background:var(--elec);color:var(--mid)}
main{margin-left:212px}
.band{padding:24px max(3vw,14px)}.wrap{max-width:1180px;margin:0 auto}
.night{background:var(--mid);color:#fff}.night .soft{color:#c9d3e0}.tint{background:var(--panel)}
h1{font-size:clamp(26px,3.4vw,38px);line-height:1.1;letter-spacing:-.02em;margin:0 0 8px;font-weight:800;max-width:22em}
h2{font-size:clamp(21px,2.4vw,28px);line-height:1.15;margin:0 0 6px;font-weight:700}
h3{font-size:15px;margin:0 0 4px}.sh{margin:16px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--soft)}
p{margin:0 0 8px;max-width:86ch}.lede{font-size:15.5px}.soft{color:var(--soft)}.kicker{font-weight:700;color:var(--elec);margin:0 0 4px;font-size:13px}
a{color:inherit}.know{font-size:13.5px;color:var(--soft)}
.facts{display:flex;flex-wrap:wrap;gap:6px 28px;margin-top:10px}.fact b{font-size:26px;font-weight:800;color:var(--elec);margin-right:6px}.fact span{font-size:13px}
.read{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:8px}.read>div{border-top:4px solid var(--ocean);padding-top:6px;font-size:13px}.read>div:nth-child(2){border-color:var(--innov)}.read>div:nth-child(3){border-color:var(--elec)}.read>div:nth-child(4){border-color:var(--green)}.read b{display:block;font-size:14px}
.bar{display:flex;height:26px;border-radius:5px;overflow:hidden;margin-top:12px;gap:2px}.bar div{display:flex;align-items:center;padding-left:8px;font-size:12px;font-weight:700;white-space:nowrap}
.b1{background:var(--green);color:var(--mid)}.b2{background:var(--ocean);color:#fff}.b3{background:transparent;outline:2px solid var(--ink);outline-offset:-2px;color:var(--ink)}.b4{background:repeating-linear-gradient(45deg,var(--steel) 0 2px,transparent 2px 8px);color:var(--ink)}
.key{display:flex;flex-wrap:wrap;gap:12px;margin-top:6px;font-size:12.5px}.key span{display:inline-flex;align-items:center;gap:5px}.key i{display:inline-block;width:14px;height:12px;border-radius:3px}
.qrow{display:grid;gap:8px;margin-top:6px}
.qcol{min-width:0}.qhead{background:var(--mid);color:#fff;border-radius:99px;padding:6px 12px;font-weight:700;font-size:13px;text-align:center;line-height:1.2}.qhead small{display:block;font-weight:400;font-size:11px;color:#c9d3e0}
.qbody{margin-top:6px;background:var(--bg);border:1px solid var(--rule);border-radius:10px;padding:8px 10px;height:calc(100% - 46px)}
.qbody ul{list-style:none;margin:0;padding:0}.qbody li{display:flex;gap:6px;margin-bottom:5px;font-size:12.5px;line-height:1.35}.qbody li i{width:8px;height:8px;margin-top:5px;flex:none}.qbody li.story{color:var(--soft)}.qbody li b{font-weight:700}.qbody li a{text-decoration:none;color:light-dark(var(--ocean),var(--elec));font-weight:700}
.more summary{font-size:12px;padding:2px 0;color:var(--soft);cursor:pointer}.more{border:0}
.epics{display:grid;gap:6px}
details{border:1px solid var(--rule);border-radius:7px;background:var(--bg)}
summary{cursor:pointer;list-style:none;padding:7px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:8px}summary::-webkit-details-marker{display:none}
summary::before{content:"+";font-weight:800;color:var(--elec);width:10px}details[open]>summary::before{content:"\\2212"}
.epic>summary{font-weight:600}.code{font-weight:800;color:light-dark(var(--ocean),var(--elec));min-width:4.4em}.en{flex:1 1 16em}.en small{display:block;font-weight:400;color:var(--soft);font-size:12.5px}
.hz{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;padding:1px 7px;border-radius:99px;border:1px solid}
.h-Now{background:var(--elec);color:var(--mid);border-color:var(--elec)}.h-Next{background:var(--innov);color:#fff;border-color:var(--innov)}.h-Later{border-color:var(--steel);color:var(--soft)}.h-Coordinate{border-color:var(--green)}
.cnt{font-size:12px;color:var(--soft);font-weight:400}.mini{display:flex;width:70px;height:8px;gap:1px;border-radius:3px;overflow:hidden}.mini i{display:block}
.ebody{padding:2px 12px 12px;border-top:1px solid var(--rule)}.lead{margin-top:8px;font-size:14px}
.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(12em,1fr));gap:6px 18px;margin:8px 0}.meta dt{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--soft)}.meta dd{margin:0;font-size:13px}
.notes{margin:6px 0;background:var(--panel)}.notes summary{font-size:13px;font-weight:600}.notes ul{margin:0;padding:0 14px 8px 28px;font-size:13px}.notes li{margin-bottom:4px}.notes>p{padding:0 10px;font-size:13px}
.feat{margin-top:5px}.feat summary{font-size:13.5px;padding:5px 9px}.fid{font-weight:700;color:var(--soft);min-width:2.8em;font-size:12px}.ft{flex:1 1 18em}
.pill{font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:4px;white-space:nowrap}
.rtag{font-size:10px;font-weight:700;text-transform:uppercase;border:1px solid var(--steel);padding:0 4px;margin-left:6px;color:var(--soft);white-space:nowrap}
.fbody{padding:0 12px 10px 28px}.ev{font-size:13px;max-width:100ch}.none{font-size:13px;color:var(--soft)}
.tw{overflow-x:auto}table.st{width:100%;border-collapse:collapse;font-size:12.5px;min-width:520px}.st th{text-align:left;color:var(--soft);font-weight:600;border-bottom:2px solid var(--rule);padding:4px 8px 4px 0}.st td{border-bottom:1px solid var(--rule);padding:5px 8px 5px 0;vertical-align:top}.st td small{display:block;color:var(--soft)}
.stages{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-top:8px;border:1px solid var(--elec)}.stages div{padding:8px;font-size:12.5px;border-right:1px solid var(--elec)}.stages b{display:block}
.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:8px}.lv{border-top:3px solid var(--elec);padding-top:6px;font-size:13px}.lv b{display:block;font-size:14px}
.doms{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:8px}.dom{border:1px solid var(--rule);border-top:3px solid var(--ocean);border-radius:7px;padding:8px 10px;background:var(--bg)}.dom h3{font-size:14px}.dom .q{font-size:12px;font-weight:600;color:var(--soft)}.dom ul{margin:0;padding-left:14px;font-size:12px}
.steps{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:6px}.steps li{display:grid;grid-template-columns:7em 1fr 1fr;gap:12px;border-bottom:1px solid #1d4370;padding-bottom:6px;font-size:13px}.steps .d{font-weight:700;color:var(--elec)}
footer{font-size:12.5px}
@media(max-width:1100px){.doms{grid-template-columns:repeat(2,minmax(0,1fr))}.qrow{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
@media(max-width:820px){#nav{position:static;width:auto;inset:auto}main{margin-left:0}.read,.g3,.doms,.qrow{grid-template-columns:minmax(0,1fr)!important}.steps li{grid-template-columns:1fr}}
`;

const js = `
const $=(s,r=document)=>[...r.querySelectorAll(s)];
let hz='all';
function apply(){const q=document.getElementById('q').value.trim().toLowerCase();
 $('.epic').forEach(e=>{const ok=(hz==='all'||e.dataset.h===hz)&&(!q||e.textContent.toLowerCase().includes(q));e.hidden=!ok;if(q&&ok)e.open=true;
  $('.chips a[data-open="'+e.id+'"]').forEach(c=>c.style.display=ok?'':'none');});
 $('section[id^=theme-]').forEach(s=>{const es=$('.epic',s);s.hidden=es.length>0&&es.every(e=>e.hidden);});}
$('[data-f]').forEach(b=>b.onclick=()=>{hz=b.dataset.f;$('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));apply();});
document.getElementById('q').oninput=apply;
document.getElementById('openall').onclick=()=>$('.epic:not([hidden])').forEach(e=>e.open=true);
document.getElementById('closeall').onclick=()=>$('details').forEach(e=>e.open=false);
$('[data-open]').forEach(a=>a.addEventListener('click',()=>{const e=document.getElementById(a.dataset.open);if(e){e.hidden=false;e.open=true;const s=e.closest('section');if(s)s.hidden=false}}));
if(location.hash){const e=document.querySelector(location.hash);if(e&&e.tagName==='DETAILS')e.open=true}
const links=$('#nav a.n1');const secs=links.map(a=>document.querySelector(a.getAttribute('href')));
const io=new IntersectionObserver(es=>{es.forEach(x=>{if(x.isIntersecting){links.forEach(l=>l.classList.toggle('on',l.getAttribute('href')==='#'+x.target.id))}})},{rootMargin:'-10% 0px -80% 0px'});
secs.forEach(s=>s&&io.observe(s));
`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(META.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap">
<style>${css}</style></head><body>
${nav}
<main>
<section class="band night" id="top"><div class="wrap">
 <p class="kicker">${esc(META.kicker)} · repo main at ${commit} · ${esc(META.asOf)}</p>
 <h1>${esc(META.h1)}</h1>
 <p class="soft">${themes.length} themes, ${nEpics} epics, ${nFeatures} features and ${nStories} drafted stories. Each theme opens with its outcomes by quarter. Open any epic for what it delivers, what "done for now" means, who owns it, and why each feature has its status.</p>
 <div class="facts"><div class="fact"><b>${themes.length}</b><span>themes</span></div><div class="fact"><b>${nEpics}</b><span>epics</span></div><div class="fact"><b>${nFeatures}</b><span>features</span></div><div class="fact"><b>${nStories}</b><span>stories</span></div><div class="fact"><b>${cnt.Built}</b><span>built</span></div></div>
</div></section>

<section class="band" id="read"><div class="wrap">
 <p class="kicker">How to read this page</p>
 <div class="read">
  <div><b>Theme</b>A big outcome, such as Security.</div>
  <div><b>Epic</b>A body of work with an owner, a horizon and a home repo. Example: PLT-1 Onboarding lifecycle.</div>
  <div><b>Feature</b>One thing the epic delivers, with a status and its evidence. Example: PLT-1 F-01.</div>
  <div><b>Story</b>A work item a team can pick up. Most are drafts, not yet in ADO.</div>
 </div>
 <p style="margin-top:10px"><b>Status:</b> Built is done and checked. Partly means ADO work is under way or part-closed. Not started means nothing found. Later is deferred. <b>Horizon:</b> Now is PI 27.1, Next is PI 27.2 to 27.3, Later is PI 27.4 on, Coordinate means another team sets the dates. <b>${esc(META.caveat)}</b></p>
 <div class="bar" role="img" aria-label="${nFeatures} features by status"><div class="b1" style="flex:${cnt.Built}"></div><div class="b2" style="flex:${cnt.Partly}">${cnt.Partly} partly</div><div class="b3" style="flex:${cnt['Not started']}">${cnt['Not started']} not started</div><div class="b4" style="flex:${cnt.Later}"></div></div>
 <div class="key"><span><i class="b1"></i>Built ${cnt.Built}</span><span><i class="b2"></i>Partly ${cnt.Partly}</span><span><i class="b3"></i>Not started ${cnt['Not started']}</span><span><i class="b4"></i>Later ${cnt.Later}</span></div>
</div></section>

<section class="band tint" id="timing"><div class="wrap">
 <p class="kicker">Timing</p>
 <h2>What lands each quarter, all themes.</h2>
 <p class="soft">Squares are colour-keyed to the themes in the left nav. Click an epic code to jump to it. The plan dates Next as PI 27.2 to 27.3 (Apr to Sep 2027), so Q2 and Q3 are one column. Quarters are not yet split inside it.</p>
 ${overallQuarter()}
</div></section>

<section class="band" id="outcomes"><div class="wrap">
 <p class="kicker">Outcomes</p>
 <h2>What the plan is meant to change.</h2>
 <div class="g3">${plan.outcomes.map(o => `<div class="lv"><b>${esc(o.t)}</b>${esc(o.effect)}<p class="soft" style="margin-top:6px"><b>Epics:</b> ${esc(o.epics)}<br><b>Measure:</b> ${esc(o.measure)}<br><b>Date:</b> ${esc(short(o.date, 160))}<br><b>Owner:</b> ${esc(o.owner)}</p></div>`).join('')}</div>
 <h3 class="sh">Three maturity levels every product is tested against</h3>
 <div class="g3">${plan.proof.map(p => `<div class="lv"><b>${esc(p[0])}: ${esc(p[1])}</b>${esc(p[2])}</div>`).join('')}</div>
 <h3 class="sh">Domains checked for every product</h3>
 <div class="doms">${domains.map(d => `<div class="dom"><h3>${esc(d.name)}</h3><p class="q">${esc(d.q)}</p><ul>${d.b.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
</div></section>

${themes.map(themeHtml).join('\n')}

<section class="band night" id="rollout"><div class="wrap">
 <p class="kicker">${esc(plan.rollout.kicker)}</p>
 <h2>${esc(plan.rollout.title)}</h2>
 <p class="soft">${esc(plan.rollout.source)}</p>
 <ol class="steps">${plan.rollout.steps.map(s => `<li><span class="d">${esc(s[0])}</span><span>${esc(s[1])}</span><span class="soft">${esc(s[2])}</span></li>`).join('')}</ol>
</div></section>

<section class="band" id="risks"><div class="wrap">
 <p class="kicker">What could go wrong, and what is open</p>
 <h2>Dependencies, risks and decisions.</h2>
 <details class="notes" open><summary>Dependencies (${plan.deps.length})</summary>${tbl(['This needs', 'This first', 'Why it matters'], plan.deps)}</details>
 <details class="notes"><summary>Risks (${plan.risks.length})</summary>${tbl(['Risk', 'Cause', 'What we do about it'], plan.risks)}</details>
 <details class="notes"><summary>Decision log (${plan.decisions.length})</summary>${tbl(['Question', 'Detail', 'Who decides'], plan.decisions)}</details>
 <details class="notes"><summary>Cost direction by theme</summary>${tbl(['Theme', 'Direction', 'Why'], plan.cost)}</details>
 <footer class="soft" style="margin-top:14px">${esc(META.footer)}</footer>
</div></section>
</main>
<script>${js}</script></body></html>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('wrote', OUT, Math.round(html.length / 1024) + ' KB');
