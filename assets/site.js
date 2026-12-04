(function () {
  var doc = document, root = doc.documentElement;
  var ROOT = doc.body.getAttribute('data-root') || '';
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }

  /* theme */
  function toggleTheme() {
    var dark = root.classList.toggle('dark');
    try { localStorage.theme = dark ? 'dark' : 'light'; } catch (e) {}
  }
  ['theme-toggle', 'theme-toggle-m'].forEach(function (id) { var b = doc.getElementById(id); if (b) b.addEventListener('click', toggleTheme); });

  /* mobile menu */
  var mb = doc.getElementById('menu-btn'), mm = doc.getElementById('mobile-menu');
  if (mb && mm) mb.addEventListener('click', function () {
    var open = mm.hasAttribute('hidden');
    if (open) mm.removeAttribute('hidden'); else mm.setAttribute('hidden', '');
    mb.setAttribute('aria-expanded', String(open));
  });

  /* reveal on scroll */
  var rv = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); } }); }, { threshold: .08 });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('is-visible'); });

  /* progress (stored privately in the browser) */
  function getDone() { try { return JSON.parse(localStorage.done || '{}'); } catch (e) { return {}; } }
  function setDone(d) { try { localStorage.done = JSON.stringify(d); } catch (e) {} }
  function paint() {
    var d = getDone();
    $$('[data-url]').forEach(function (el) { el.classList.toggle('is-done', !!d[el.getAttribute('data-url')]); });
    $$('[data-topic][data-total]').forEach(function (el) {
      var t = el.getAttribute('data-topic'), total = +el.getAttribute('data-total');
      var n = Object.keys(d).filter(function (k) { return k.indexOf(t + '/') === 0; }).length;
      var p = $('[data-progress]', el); if (p) p.textContent = n + ' / ' + total + ' done';
      var b = $('.bar i', el); if (b) b.style.width = (total ? n / total * 100 : 0) + '%';
    });
    var mark = doc.getElementById('mark-done');
    if (mark) { var u = mark.getAttribute('data-url'); mark.classList.toggle('done', !!d[u]); mark.textContent = d[u] ? '✓ COMPLETED' : '✓ MARK AS COMPLETED'; }
  }
  var md = doc.getElementById('mark-done');
  if (md) md.addEventListener('click', function () { var d = getDone(), u = md.getAttribute('data-url'); if (d[u]) delete d[u]; else d[u] = 1; setDone(d); paint(); });
  paint();

  /* topic filter chips + text filter */
  var activeType = 'all', fbox = doc.getElementById('q-filter');
  function applyFilter() {
    var term = fbox ? fbox.value.trim().toLowerCase() : '', shown = 0;
    $$('.q-card').forEach(function (q) {
      var ok = (activeType === 'all' || q.getAttribute('data-type') === activeType) && (!term || q.textContent.toLowerCase().indexOf(term) >= 0);
      q.style.display = ok ? '' : 'none'; if (ok) shown++;
    });
    $$('.q-group').forEach(function (g) { g.style.display = $$('.q-card', g).some(function (c) { return c.style.display !== 'none'; }) ? '' : 'none'; });
    var nm = doc.getElementById('no-match'); if (nm) nm.hidden = shown > 0;
  }
  $$('.chip').forEach(function (c) {
    c.addEventListener('click', function () {
      $$('.chip').forEach(function (x) { x.classList.toggle('active', x === c); });
      activeType = c.getAttribute('data-filter'); applyFilter();
    });
  });
  if (fbox) fbox.addEventListener('input', applyFilter);

  /* copy buttons */
  $$('.copy-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var code = b.closest('.code').querySelector('code').innerText;
      var done = function () { b.textContent = 'Copied!'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done); else { var t = doc.createElement('textarea'); t.value = code; doc.body.appendChild(t); t.select(); doc.execCommand('copy'); t.remove(); done(); }
    });
  });

  /* search */
  var sf = doc.getElementById('search-form');
  if (sf) {
    var input = doc.getElementById('search-input'), out = doc.getElementById('search-results'), status = doc.getElementById('search-status'), index = null;
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function run() {
      var q = input.value.trim().toLowerCase();
      if (!index) return;
      if (!q) { out.innerHTML = ''; status.textContent = 'Type a keyword to search all ' + index.length + ' questions.'; return; }
      var words = q.split(/\s+/);
      var hits = index.map(function (e) {
        var score = 0, hay = (e.t + ' ' + e.s + ' ' + e.topic + ' ' + e.x).toLowerCase();
        for (var i = 0; i < words.length; i++) {
          if (hay.indexOf(words[i]) < 0) return null;
          if (e.t.toLowerCase().indexOf(words[i]) >= 0) score += 5;
          if (e.s.toLowerCase().indexOf(words[i]) >= 0) score += 2;
          if (e.topic.toLowerCase().indexOf(words[i]) >= 0) score += 1;
          score += 1;
        }
        return { e: e, s: score };
      }).filter(Boolean).sort(function (a, b) { return b.s - a.s; });
      status.textContent = hits.length + ' result' + (hits.length === 1 ? '' : 's') + ' for “' + input.value.trim() + '”';
      out.innerHTML = hits.map(function (h) {
        var e = h.e;
        return '<a class="card q-card is-visible reveal" href="' + ROOT + e.u + '"><div class="q-top"><span class="eyebrow">' + esc(e.topic) + '</span></div><h3>' + esc(e.t) + '</h3><p class="muted">' + esc(e.s) + '</p><div class="q-badges"><span class="badge ' + e.type + '">' + (e.type === 'coding' ? '&lt;/&gt; Coding' : 'Theory') + '</span><span class="badge lvl lvl-' + e.level.toLowerCase() + '">' + esc(e.level) + '</span></div></a>';
      }).join('');
    }
    sf.addEventListener('submit', function (e) { e.preventDefault(); history.replaceState(null, '', '?q=' + encodeURIComponent(input.value)); run(); });
    input.addEventListener('input', run);
    var qs = new URLSearchParams(location.search).get('q'); if (qs) input.value = qs;
    fetch(ROOT + 'assets/search-index.json').then(function (r) { return r.json(); }).then(function (d) { index = d; run(); })
      .catch(function () { status.textContent = 'Search needs the site to be served over http(s) (not opened as a local file).'; });
  }

  /* contact form: mailto fallback */
  var cf = doc.getElementById('contact-form');
  if (cf && cf.getAttribute('data-mailto')) {
    cf.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = new FormData(cf);
      var body = 'Name: ' + f.get('name') + '\nEmail: ' + f.get('email') + '\n\n' + f.get('message');
      location.href = 'mailto:' + cf.getAttribute('data-mailto') + '?subject=' + encodeURIComponent('[InterviewPrep] ' + f.get('subject')) + '&body=' + encodeURIComponent(body);
    });
  }
})();

/* sidebar list: keep its scroll position across question-to-question navigation.
   Each question is a separate page load, so without this the list would snap
   back to the top every time a question is clicked. */
(function () {
  var side = document.querySelector('.q-side');
  if (!side) return;
  var a = side.querySelector('a.active');
  var key = 'q-side-scroll:' + (a ? a.getAttribute('data-url').split('/')[0] : location.pathname);

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0); /* every question's own content still opens at the top */

  var saved = sessionStorage.getItem(key);
  side.scrollTop = saved !== null ? parseFloat(saved) : 0; /* first visit: start from the top */

  side.addEventListener('click', function (e) {
    var link = e.target.closest('a');
    if (link) sessionStorage.setItem(key, side.scrollTop); /* remember position before leaving the page */
  });
  side.addEventListener('scroll', function () {
    sessionStorage.setItem(key, side.scrollTop);
  });
})();
