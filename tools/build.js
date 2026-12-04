#!/usr/bin/env node
// Static site generator – zero dependencies.  Usage:  node tools/build.js
const fs = require('fs');
const path = require('path');
const DIAGRAMS = require('./diagrams');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const CONFIG = {
  name: 'InterviewPrep Hub',
  tagline: 'Crack the Interview.',
  // Set SITE_URL when deploying (used for sitemap/canonical). e.g. https://you.github.io/interview-preparation
  url: (process.env.SITE_URL || 'https://example.com').replace(/\/$/, ''),
  contactEmail: 'hello@example.com', // <-- change me
  formEndpoint: '', // optional: Formspree/Netlify endpoint. Empty = opens the visitor's mail app.
  year: new Date().getFullYear(),
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ------------------------------------------------------------------ highlight */
const KW = new Set(('abstract as async await boolean break byte case catch char class const continue default do double else enum export extends ' +
  'false final finally float for from function if implements import in instanceof int interface let long new null of package private protected public ' +
  'return short static super switch synchronized this throw throws true try typeof var void volatile while yield record sealed permits val fun def ' +
  'select insert update delete where join group order by values into create table primary key and or not constructor readonly type declare ' +
  'self lambda None True False print from is with pass raise except').split(' '));
function highlight(code, lang) {
  const hashComments = ['yaml', 'yml', 'bash', 'sh', 'python', 'py', 'properties', 'dockerfile'].includes(lang);
  const cm = hashComments ? '#[^\\n]*' : lang === 'sql' ? '--[^\\n]*' : '//[^\\n]*';
  const re = new RegExp(
    `(${cm}|/\\*[\\s\\S]*?\\*/|<!--[\\s\\S]*?-->)|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(@[A-Za-z_][\\w.]*)|(\\b\\d[\\d_.]*[LlFfDd]?\\b)|([A-Za-z_$][\\w$]*)`,
    'g');
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const [t, c, s, a, n, w] = m;
    if (c) out += `<span class="tk-c">${esc(t)}</span>`;
    else if (s) out += `<span class="tk-s">${esc(t)}</span>`;
    else if (a) out += `<span class="tk-a">${esc(t)}</span>`;
    else if (n) out += `<span class="tk-n">${esc(t)}</span>`;
    else if (w && (KW.has(w) || KW.has(w.toLowerCase()) && lang === 'sql')) out += `<span class="tk-k">${esc(t)}</span>`;
    else if (w && /^[A-Z]/.test(w)) out += `<span class="tk-t">${esc(t)}</span>`;
    else out += esc(t);
    last = m.index + t.length;
  }
  return out + esc(code.slice(last));
}

/* ------------------------------------------------------------------- markdown */
function inline(src) {
  const stash = [];
  let s = src.replace(/`([^`]+)`/g, (_, c) => { stash.push(`<code>${esc(c)}</code>`); return `\u0000${stash.length - 1}\u0000`; });
  s = esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => {
      const ext = /^https?:/.test(u);
      return `<a href="${u.startsWith('/') ? '{{root}}' + u.slice(1) : u}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
    });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[i]);
}

function markdown(src) {
  const L = src.replace(/\r/g, '').split('\n');
  const html = [];
  let i = 0;
  const isBlockStart = (l) => /^(#{2,3} |```|> |[-*] |\d+\. |\||!\[.*\]\(diagram:|---$)/.test(l);
  while (i < L.length) {
    const line = L[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^```(\w*)/))) {
      const buf = []; i++;
      while (i < L.length && !L[i].startsWith('```')) buf.push(L[i++]);
      i++;
      const lang = m[1] || 'text';
      html.push(`<div class="code"><div class="code-bar"><span>${esc(lang)}</span><button type="button" class="copy-btn">Copy</button></div><pre><code class="lang-${lang}">${highlight(buf.join('\n'), lang)}</code></pre></div>`);
    } else if ((m = line.match(/^(#{2,3}) (.*)/))) {
      const lvl = m[1].length;
      html.push(`<h${lvl} id="${slugify(m[2])}">${inline(m[2])}</h${lvl}>`); i++;
    } else if ((m = line.match(/^!\[(.*)\]\(diagram:([\w-]+)\)/))) {
      if (!DIAGRAMS[m[2]]) throw new Error('Unknown diagram: ' + m[2]);
      html.push(`<figure class="diagram">${DIAGRAMS[m[2]]}<figcaption>${inline(m[1])}</figcaption></figure>`); i++;
    } else if (line.startsWith('|')) {
      const rows = [];
      while (i < L.length && L[i].startsWith('|')) rows.push(L[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      html.push(`<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (/^[-*] /.test(line)) {
      const items = [];
      while (i < L.length && /^[-*] /.test(L[i])) { let t = L[i++].slice(2); while (i < L.length && /^ {2,}\S/.test(L[i])) t += ' ' + L[i++].trim(); items.push(t); }
      html.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>`);
    } else if (/^\d+\. /.test(line)) {
      const items = [];
      while (i < L.length && /^\d+\. /.test(L[i])) { let t = L[i++].replace(/^\d+\. /, ''); while (i < L.length && /^ {2,}\S/.test(L[i])) t += ' ' + L[i++].trim(); items.push(t); }
      html.push(`<ol>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ol>`);
    } else if (line.startsWith('> ')) {
      const buf = [];
      while (i < L.length && L[i].startsWith('> ')) buf.push(L[i++].slice(2));
      html.push(`<blockquote class="callout">${inline(buf.join(' '))}</blockquote>`);
    } else if (line === '---') { html.push('<hr>'); i++; }
    else {
      const buf = [];
      while (i < L.length && L[i].trim() && !isBlockStart(L[i])) buf.push(L[i++]);
      if (!buf.length) { buf.push(L[i++]); }
      html.push(`<p>${inline(buf.join(' '))}</p>`);
    }
  }
  return html.join('\n');
}

/* ---------------------------------------------------------------- content load */
const topics = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'topics.json'), 'utf8'));
function parseEntries(raw, defaultGroup) {
  const entries = []; let cur = null, fence = false;
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    if (line.startsWith('```')) fence = !fence;
    if (!fence && line.startsWith('# ')) { cur = { title: line.slice(2).trim(), body: [], defaultGroup }; entries.push(cur); }
    else if (cur) cur.body.push(line);
  }
  return entries;
}
for (const t of topics) {
  const entries = [];
  const main = path.join(ROOT, 'content', `${t.id}.md`);
  const imp = path.join(ROOT, 'content', 'import', `${t.id}.md`);
  if (fs.existsSync(main)) entries.push(...parseEntries(fs.readFileSync(main, 'utf8'), 'In-depth guides'));
  if (fs.existsSync(imp)) entries.push(...parseEntries(fs.readFileSync(imp, 'utf8'), 'Q&A bank'));
  // Hand-written replacements for thin imported answers: content/override/<topic>.md (matched by title)
  const ovPath = path.join(ROOT, 'content', 'override', `${t.id}.md`);
  const overrides = new Map();
  if (fs.existsSync(ovPath)) for (const o of parseEntries(fs.readFileSync(ovPath, 'utf8'), '')) overrides.set(o.title.toLowerCase(), o);
  const matched = new Set();
  for (let i = 0; i < entries.length; i++) {
    const o = overrides.get(entries[i].title.toLowerCase());
    if (!o) continue;
    matched.add(o.title.toLowerCase());
    const oldMeta = entries[i].body.find((l) => l.startsWith('@ ')) || '';
    const oldGroup = oldMeta.slice(2).split('|')[3];
    const mi = o.body.findIndex((l) => l.startsWith('@ '));
    const parts = o.body[mi].slice(2).split('|').map((x) => x.trim());
    if (parts.length < 4 && oldGroup) parts.push(oldGroup.trim());
    entries[i].body = ['@ ' + parts.join(' | '), ...o.body.slice(mi + 1)];
  }
  for (const k of overrides.keys()) if (!matched.has(k)) throw new Error(`Override has no matching question in ${t.id}: ${k}`);
  const used = new Set();
  t.questions = entries.map((e, idx) => {
    const metaIdx = e.body.findIndex((l) => l.startsWith('@ '));
    if (metaIdx < 0) throw new Error(`Missing "@ type | level | summary" line in ${t.id}: ${e.title}`);
    const [type, level, summary, group] = e.body[metaIdx].slice(2).split('|').map((x) => x.trim());
    if (!['theory', 'coding'].includes(type)) throw new Error(`Bad type "${type}" in ${t.id}: ${e.title}`);
    const body = e.body.slice(metaIdx + 1).join('\n').trim();
    const title = e.title.charAt(0).toUpperCase() + e.title.slice(1);
    let slug = slugify(title).slice(0, 60), k = 2;
    while (used.has(slug)) slug = slugify(title).slice(0, 56) + '-' + k++;
    used.add(slug);
    return { n: idx + 1, title, slug, type, level, summary, group: group || e.defaultGroup, body, html: markdown(body), topic: t };
  });
  t.groups = [...new Set(t.questions.map((q) => q.group))];
}

/* -------------------------------------------------------------------- layout */
const NAV = [['index.html', 'Home'], ['topics.html', 'Topics'], ['about.html', 'About Us'], ['search.html', 'Search']];
const ICONS = { java: '☕', 'spring-boot': '🍃', angular: '🅰️', react: '⚛️', microservices: '🧩', kafka: '📨', aws: '☁️', 'system-design': '🏗️', leadership: '🧭', database: '🗄️', javascript: '🟨', android: '🤖' };

function layout({ title, desc, root, page, body, canonical }) {
  const fullTitle = page === 'index.html' ? `${CONFIG.name} – Java, Spring Boot, Angular, React, Kafka, AWS Interview Questions` : `${title} | ${CONFIG.name}`;
  const nav = NAV.map(([h, l]) => `<a href="${root}${h}" class="nav-link${page === h ? ' active' : ''}">${l}</a>`).join('');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${CONFIG.url}/${canonical || page}">
<meta property="og:title" content="${esc(fullTitle)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<link rel="icon" href="${root}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${root}assets/style.css">
<script>try{if(localStorage.theme==='dark'||(!localStorage.theme&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>
</head>
<body data-root="${root}">
<header class="site-header">
  <div class="glass-panel header-bar">
    <a href="${root}index.html" class="brand" aria-label="${CONFIG.name} home"><span class="brand-mark">IP</span><span class="brand-name">Interview<b>Prep</b></span></a>
    <nav class="nav-desktop" aria-label="Main">${nav}
      <button class="icon-btn" id="theme-toggle" type="button" aria-label="Toggle dark mode">◐</button>
      <a href="${root}contact.html" class="btn btn-primary btn-sm">CONTACT</a>
    </nav>
    <button class="icon-btn menu-btn" id="menu-btn" type="button" aria-label="Menu" aria-expanded="false">☰</button>
  </div>
  <div class="glass-panel mobile-menu" id="mobile-menu" hidden>
    ${nav}<a href="${root}contact.html" class="nav-link">Contact</a>
    <button class="nav-link" id="theme-toggle-m" type="button">Toggle theme</button>
  </div>
</header>
<main id="main">${body}</main>
<footer class="site-footer">
  <div class="container footer-grid">
    <div><a href="${root}index.html" class="brand"><span class="brand-mark">IP</span><span class="brand-name">Interview<b>Prep</b></span></a>
      <p class="muted small">Detailed theory answers, hands-on coding solutions and diagrams for developers preparing for Java, Spring Boot, Angular, React, Microservices, Kafka and AWS interviews.</p></div>
    <div><h4>Topics</h4>${topics.map((t) => `<a href="${root}topics/${t.id}.html">${t.name}</a>`).join('')}</div>
    <div><h4>Company</h4><a href="${root}about.html">About Us</a><a href="${root}contact.html">Contact Us</a><a href="${root}search.html">Search</a><a href="${root}privacy.html">Privacy Policy</a><a href="${root}terms.html">Terms of Use</a></div>
  </div>
  <div class="container footer-bottom"><span>© ${CONFIG.year} ${CONFIG.name}. All rights reserved.</span><span class="muted">Built as a fast, static site — no tracking.</span></div>
</footer>
<script src="${root}assets/site.js" defer></script>
</body>
</html>`;
  return html.replace(/\{\{root\}\}/g, root);
}

const written = [];
function write(rel, content) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  written.push(rel);
}

/* --------------------------------------------------------------- components */
const badge = (q) => `<span class="badge ${q.type}">${q.type === 'coding' ? '</> Coding' : 'Theory'}</span><span class="badge lvl lvl-${q.level.toLowerCase()}">${q.level}</span>`;
const qCard = (q, root) => `<a class="card q-card reveal" href="${root}topics/${q.topic.id}/${q.slug}.html" data-type="${q.type}" data-url="${q.topic.id}/${q.slug}">
  <div class="q-top"><span class="eyebrow">${q.topic.name}</span><span class="done-mark" aria-hidden="true">✓</span></div>
  <h3>${esc(q.title)}</h3><p class="muted">${esc(q.summary)}</p><div class="q-badges">${badge(q)}</div></a>`;
const topicCard = (t, root) => `<a class="card topic-card reveal" href="${root}topics/${t.id}.html" data-topic="${t.id}" data-total="${t.questions.length}" style="--tc:${t.color}">
  <div class="topic-icon">${ICONS[t.id] || '★'}</div><h3>${t.name}</h3><p class="muted">${esc(t.blurb)}</p>
  <div class="topic-meta"><span>${t.questions.length} questions</span><span class="topic-progress" data-progress></span></div>
  <div class="bar"><i></i></div></a>`;

/* ------------------------------------------------------------------- pages */
function home() {
  const root = '';
  const total = topics.reduce((n, t) => n + t.questions.length, 0);
  const coding = topics.reduce((n, t) => n + t.questions.filter((q) => q.type === 'coding').length, 0);
  const featured = topics.flatMap((t) => t.questions.slice(0, 1)).concat(topics.flatMap((t) => t.questions.filter((q) => q.type === 'coding').slice(0, 1))).slice(0, 9);
  const body = `
<section class="hero">
  <div class="blob b1"></div><div class="blob b2"></div>
  <div class="container hero-inner">
    <span class="eyebrow pill">Free · Static · Developer-first</span>
    <h1>Crack the <span class="grad">Interview.</span></h1>
    <p class="lead">Detailed theory answers, runnable coding solutions and clear diagrams for Java, Spring Boot, Angular, React, Microservices, Kafka and AWS — everything you need to walk into a technical round with confidence.</p>
    <form class="hero-search" action="search.html" role="search"><input type="search" name="q" placeholder="Search questions — e.g. HashMap, saga, useEffect…" aria-label="Search questions"><button class="btn btn-primary" type="submit">SEARCH</button></form>
    <div class="hero-cta"><a class="btn btn-primary" href="topics.html">BROWSE TOPICS</a><a class="btn btn-ghost" href="topics/java.html">START WITH JAVA →</a></div>
    <div class="stats">
      <div><b>${topics.length}</b><span>Technologies</span></div><div><b>${total}</b><span>Detailed Q&amp;As</span></div>
      <div><b>${coding}</b><span>Coding Problems</span></div><div><b>${Object.keys(DIAGRAMS).length}</b><span>Diagrams</span></div>
    </div>
  </div>
</section>
<section class="section"><div class="container">
  <div class="section-head reveal"><span class="eyebrow">Technology Tracks</span><h2>Pick a topic. Go deep.</h2><p class="muted">Every track mixes concept questions with hands-on coding, ordered from fundamentals to advanced.</p></div>
  <div class="grid grid-3">${topics.map((t) => topicCard(t, root)).join('')}</div>
</div></section>
<section class="section alt"><div class="container">
  <div class="section-head reveal"><span class="eyebrow">Why It Works</span><h2>Built like an engineering publication.</h2></div>
  <div class="grid grid-4">
    ${[['📖', 'Explained in depth', 'Not just one-liners — each answer covers the why, internals, trade-offs and common follow-ups.'],
      ['💻', 'Real coding answers', 'Compile-ready Java, TypeScript, React and config snippets with syntax highlighting and copy buttons.'],
      ['🖼️', 'Visual diagrams', 'Architecture and flow diagrams — JVM, HashMap, Kafka, VPC, Saga and more — that adapt to dark mode.'],
      ['✅', 'Track your progress', 'Mark questions done. Progress is stored privately in your browser — no sign-up needed.']]
      .map(([i, h, p]) => `<div class="card feature reveal"><div class="topic-icon">${i}</div><h3>${h}</h3><p class="muted">${p}</p></div>`).join('')}
  </div>
</div></section>
<section class="section"><div class="container">
  <div class="section-head reveal"><span class="eyebrow">Start Here</span><h2>Popular questions</h2></div>
  <div class="grid grid-3">${featured.map((q) => qCard(q, root)).join('')}</div>
</div></section>
<section class="section"><div class="container"><div class="cta-band reveal">
  <h2>Have a question we should cover?</h2><p>Tell us which topic or interview question you want next — we prioritise what readers ask for.</p>
  <a class="btn btn-light" href="contact.html">CONTACT US</a></div></div></section>`;
  write('index.html', layout({ title: CONFIG.name, desc: `Free interview preparation guide: ${total} detailed theory and coding questions with answers and diagrams for Java, Spring Boot, Angular, React, Microservices, Kafka and AWS.`, root, page: 'index.html', body }));
}

function topicsIndex() {
  const body = `<section class="page-hero"><div class="container"><span class="eyebrow">All Topics</span><h1>Interview preparation tracks</h1><p class="lead">Choose a technology and work through concept and coding questions at your own pace.</p></div></section>
<section class="section tight"><div class="container grid grid-3">${topics.map((t) => topicCard(t, '')).join('')}</div></section>`;
  write('topics.html', layout({ title: 'Topics', desc: 'Browse all interview preparation topics: Java, Spring Boot, Angular, React, Microservices, Kafka and AWS.', root: '', page: 'topics.html', body }));
}

function topicPages() {
  for (const t of topics) {
    const root = '../';
    const th = t.questions.filter((q) => q.type === 'theory').length;
    const body = `<section class="page-hero" style="--tc:${t.color}"><div class="container">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${root}index.html">Home</a> / <a href="${root}topics.html">Topics</a> / <span>${t.name}</span></nav>
      <div class="topic-hero"><div class="topic-icon big">${ICONS[t.id] || '★'}</div><div><h1>${t.name} Interview Questions</h1><p class="lead">${esc(t.intro)}</p></div></div>
      <div class="chips" data-topic="${t.id}" data-total="${t.questions.length}">
        <button class="chip active" data-filter="all">All (${t.questions.length})</button><button class="chip" data-filter="theory">Theory (${th})</button><button class="chip" data-filter="coding">Coding (${t.questions.length - th})</button>
        <input type="search" class="chip-search" id="q-filter" placeholder="Filter ${t.questions.length} questions…" aria-label="Filter questions"><span class="topic-progress" data-progress></span></div>
    </div></section>
    <section class="section tight"><div class="container">${t.groups.map((g) => `<div class="q-group"><h2 class="group-title">${esc(g)} <small>${t.questions.filter((q) => q.group === g).length}</small></h2><div class="grid grid-2">${t.questions.filter((q) => q.group === g).map((q) => qCard(q, root)).join('')}</div></div>`).join('')}<p class="muted center" id="no-match" hidden>No questions match your filter.</p></div></section>`;
    write(`topics/${t.id}.html`, layout({ title: `${t.name} Interview Questions & Answers`, desc: `${t.questions.length} ${t.name} interview questions with detailed answers, code examples and diagrams. ${t.blurb}`, root, page: `topics/${t.id}.html`, body }));

    t.questions.forEach((q, i) => {
      const r = '../../';
      const prev = t.questions[i - 1], next = t.questions[i + 1];
      let lastG = '';
      const side = t.questions.map((x) => { const gh = t.groups.length > 1 && x.group !== lastG ? `<h5>${esc(x.group)}</h5>` : ''; lastG = x.group; return gh + `<a href="${r}topics/${t.id}/${x.slug}.html" class="${x === q ? 'active' : ''}" data-url="${t.id}/${x.slug}"><span class="num">${x.n}</span><span>${esc(x.title)}</span></a>`; }).join('');
      const b = `<section class="section q-page"><div class="container q-layout">
        <aside class="q-side"><h4>${t.name}</h4><nav>${side}</nav></aside>
        <div class="q-main"><header class="q-head" style="--tc:${t.color}"><nav class="crumbs"><a href="${r}index.html">Home</a> / <a href="${r}topics/${t.id}.html">${t.name}</a> / <span>Q${q.n}</span></nav>
        <div class="q-badges">${badge(q)}</div><h1 class="q-title">${esc(q.title)}</h1><p class="lead">${esc(q.summary)}</p></header>
        <article class="prose">${q.html}
          <div class="q-actions"><button class="btn btn-primary" id="mark-done" type="button" data-url="${t.id}/${q.slug}">✓ MARK AS COMPLETED</button><a class="btn btn-ghost" href="${r}topics/${t.id}.html">ALL ${t.name.toUpperCase()} QUESTIONS</a></div>
          <div class="pager">${prev ? `<a href="${r}topics/${t.id}/${prev.slug}.html"><small>← Previous</small><span>${esc(prev.title)}</span></a>` : '<span></span>'}${next ? `<a class="next" href="${r}topics/${t.id}/${next.slug}.html"><small>Next →</small><span>${esc(next.title)}</span></a>` : '<span></span>'}</div>
        </article></div></div></section>`;
      write(`topics/${t.id}/${q.slug}.html`, layout({ title: `${q.title} – ${t.name} Interview Question`, desc: q.summary, root: r, page: `topics/${t.id}/${q.slug}.html`, body: b }));
    });
  }
}

function search() {
  const idx = topics.flatMap((t) => t.questions.map((q) => ({
    t: q.title, s: q.summary, topic: t.name, type: q.type, level: q.level, u: `topics/${t.id}/${q.slug}.html`,
    x: q.body.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*`|\-\[\]()!]/g, ' ').replace(/\s+/g, ' ').slice(0, 700),
  })));
  write('assets/search-index.json', JSON.stringify(idx));
  const body = `<section class="page-hero"><div class="container"><span class="eyebrow">Search</span><h1>Find a question</h1>
    <form class="hero-search" id="search-form" role="search"><input type="search" id="search-input" placeholder="Search ${idx.length} questions…" autofocus aria-label="Search"><button class="btn btn-primary" type="submit">SEARCH</button></form></div></section>
    <section class="section tight"><div class="container"><p class="muted" id="search-status"></p><div class="grid grid-2" id="search-results"></div></div></section>`;
  write('search.html', layout({ title: 'Search', desc: 'Search all interview questions and answers.', root: '', page: 'search.html', body }));
}

function staticPages() {
  const total = topics.reduce((n, t) => n + t.questions.length, 0);
  write('about.html', layout({ title: 'About Us', desc: `About ${CONFIG.name}: our mission and how we write interview preparation content.`, root: '', page: 'about.html', body: `
<section class="page-hero"><div class="container"><span class="eyebrow">About Us</span><h1>Interview prep, engineered properly.</h1><p class="lead">${CONFIG.name} exists to make technical interview preparation clear, honest and free — so you can spend your energy understanding concepts, not hunting through scattered blog posts.</p></div></section>
<section class="section tight"><div class="container prose narrow">
<h2>Our mission</h2><p>Most interview resources are either shallow lists of one-line answers or long tutorials that never mention what interviewers actually ask. We aim for the middle: every answer explains the concept, the internals behind it, the trade-offs and the typical follow-up questions, in the order an interviewer would probe them.</p>
<h2>What you'll find here</h2>
<ul><li><strong>${total} detailed Q&amp;As</strong> across ${topics.length} technologies — ${topics.map((t) => t.name).join(', ')}.</li><li><strong>Theory and coding</strong> questions side by side, tagged by difficulty (Beginner, Intermediate, Advanced).</li><li><strong>Diagrams</strong> for anything that is easier to see than to read — memory models, request flows, cluster layouts, network topologies.</li><li><strong>Progress tracking</strong> that stays in your own browser. No account, no tracking, no ads.</li></ul>
<h2>How we write</h2><p>Answers are written to be read in a few minutes and remembered in an interview: a short direct answer first, then the depth. Code samples are kept small enough to type on a whiteboard but complete enough to run.</p>
<h2>Who it's for</h2><p>Fresh graduates preparing for first roles, working developers moving to a new stack, and senior engineers refreshing fundamentals before a system-design or architecture round.</p>
<div class="callout-box"><h3>Want something added?</h3><p>Missing a topic or found a mistake? <a href="contact.html">Contact us</a> — corrections are welcome and appreciated.</p></div>
</div></section>` }));

  const form = CONFIG.formEndpoint ? `action="${CONFIG.formEndpoint}" method="POST"` : `action="mailto:${CONFIG.contactEmail}" method="POST" enctype="text/plain" data-mailto="${CONFIG.contactEmail}"`;
  write('contact.html', layout({ title: 'Contact Us', desc: `Contact ${CONFIG.name} — suggest a topic, report a mistake or say hello.`, root: '', page: 'contact.html', body: `
<section class="page-hero"><div class="container"><span class="eyebrow">Contact Us</span><h1>Let's talk.</h1><p class="lead">Suggest a topic, report an error in an answer, or just tell us what helped you land the job.</p></div></section>
<section class="section tight"><div class="container contact-grid">
  <form class="card contact-form" id="contact-form" ${form}>
    <label>Name<input name="name" required autocomplete="name" placeholder="Your name"></label>
    <label>Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
    <label>Subject<select name="subject"><option>Suggest a topic / question</option><option>Report a mistake</option><option>Feedback</option><option>Other</option></select></label>
    <label>Message<textarea name="message" rows="6" required placeholder="How can we help?"></textarea></label>
    <button class="btn btn-primary" type="submit">SEND MESSAGE</button>
    <p class="muted small" id="form-note">${CONFIG.formEndpoint ? '' : 'This opens your email app with the message pre-filled.'}</p>
  </form>
  <div class="contact-info">
    <div class="card"><h3>Email</h3><p class="muted"><a href="mailto:${CONFIG.contactEmail}">${CONFIG.contactEmail}</a></p></div>
    <div class="card"><h3>Response time</h3><p class="muted">We read every message and usually reply within 2–3 working days.</p></div>
    <div class="card"><h3>Corrections</h3><p class="muted">Quote the question title and what you believe is wrong. We fix verified errors quickly.</p></div>
  </div></div></section>` }));

  const legal = (file, title, inner) => write(file, layout({ title, desc: `${title} for ${CONFIG.name}.`, root: '', page: file, body: `<section class="page-hero"><div class="container"><span class="eyebrow">Legal</span><h1>${title}</h1><p class="muted">Last updated: ${new Date().toISOString().slice(0, 10)}</p></div></section><section class="section tight"><div class="container prose narrow">${inner}</div></section>` }));
  legal('privacy.html', 'Privacy Policy', `<p>${CONFIG.name} is a static website. We do not run user accounts, and we do not collect personal data on our servers.</p>
<h2>What stays in your browser</h2><p>Your theme preference and the questions you mark as completed are stored in your browser's <code>localStorage</code>. This data never leaves your device and you can clear it at any time from your browser settings.</p>
<h2>Contact form</h2><p>If you use the contact form, the details you enter (name, email, message) are sent to us by email or through the form provider configured for this site, and are used only to reply to you.</p>
<h2>Third-party services</h2><p>Pages load the Outfit and JetBrains Mono fonts from Google Fonts. Google may receive your IP address when fonts are requested. If analytics or advertising are added in future, this policy will be updated first.</p>
<h2>Contact</h2><p>Questions about this policy? Email <a href="mailto:${CONFIG.contactEmail}">${CONFIG.contactEmail}</a>.</p>`);
  legal('terms.html', 'Terms of Use', `<p>By using ${CONFIG.name} you agree to these terms.</p>
<h2>Educational purpose</h2><p>The content is provided for learning and interview preparation. We work hard to keep it accurate, but it is provided "as is" without warranty, and technologies change — always verify against official documentation.</p>
<h2>No guarantee of outcomes</h2><p>Using this site does not guarantee success in any interview or job application.</p>
<h2>Intellectual property</h2><p>The text, diagrams and design of this site are owned by ${CONFIG.name}. You may link to pages and quote short excerpts with attribution. Do not republish substantial portions without permission. Code snippets may be used freely in your own learning projects.</p>
<h2>Changes</h2><p>We may update these terms and the content at any time.</p>`);

  const nf = layout({ title: 'Page not found', desc: 'Page not found.', root: '', page: '404.html', body: `<section class="page-hero"><div class="container center"><span class="eyebrow">404</span><h1>Page not found</h1><p class="lead">The page you're looking for doesn't exist or has moved.</p><a class="btn btn-primary" href="index.html">BACK TO HOME</a></div></section>` });
  write('404.html', nf);
}

function extras() {
  const urls = written.filter((f) => f.endsWith('.html') && f !== '404.html');
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${CONFIG.url}/${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${CONFIG.url}/sitemap.xml\n`);
  write('.nojekyll', '');
  fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'assets'))) fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(OUT, 'assets', f));
}

fs.rmSync(OUT, { recursive: true, force: true });
home(); topicsIndex(); topicPages(); search(); staticPages(); extras();
const nq = topics.reduce((n, t) => n + t.questions.length, 0);
console.log(`Built ${written.length} files → docs/  (${topics.length} topics, ${nq} questions)`);
