// Amatu Browser · tabs, address bar, views, history, downloads, menus. The page engine is engine.js.
(() => {
  'use strict';
  const $ = s => document.querySelector(s), doc = document, root = doc.documentElement, A = window.AMATU;
  const el = (t, p, ...c) => { const e = Object.assign(doc.createElement(t), p || {}); e.append(...c.filter(x => x != null && x !== false)); return e; };
  const ic = n => { const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = doc.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + n); s.setAttribute('aria-hidden', 'true'); s.append(u); return s; };
  const btn = (text, fn, cls, icon) => el('button', { type: 'button', className: 'btn' + (cls ? ' ' + cls : ''), onclick: fn }, icon && ic(icon), text);
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const clean = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'halaman';

  // ---------- storage. History, downloads and open tabs stay on this device (pt.*), one set per portal account. ----------
  const raw = k => { try { return JSON.parse(A && A.lget ? A.lget(k) : localStorage.getItem(k)); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const me = (() => { try { return (A && A.sess && (A.sess() || {}).u) || 'tamu'; } catch { return 'tamu'; } })();
  const K = { set: 'browser.set', marks: 'browser.marks', hist: 'pt.br.hist.' + me, dl: 'pt.br.dl.' + me, tabs: 'pt.br.tabs.' + me, view: 'pt.br.view', key: 'pt.br.key' };
  const small = () => innerWidth <= 700;
  const set = { theme: 'auto', dark: false, adblock: true, quality: 'normal', engine: 'yahoo', priv: false, vol: 100, ytq: 0, ...raw(K.set) };
  const view = { mode: small() ? 'mobile' : 'desktop', orient: 'auto', zoom: 1, ...raw(K.view) };
  let hist = raw(K.hist) || [], dls = raw(K.dl) || [];
  let marks = raw(K.marks) || [
    ['YouTube', 'https://www.youtube.com/'], ['Wikipedia', 'https://id.wikipedia.org/'], ['Detik', 'https://www.detik.com/'], ['Kompas', 'https://www.kompas.com/'],
    ['CNN Indonesia', 'https://www.cnnindonesia.com/'], ['Vimeo', 'https://vimeo.com/'], ['BBC', 'https://www.bbc.com/indonesia'], ['Cookpad', 'https://cookpad.com/id'],
  ].map(([t, u]) => ({ t, u }));
  const put = (k, v) => { set[k] = v; save(K.set, set); sync(); };
  const putView = (k, v) => { view[k] = v; save(K.view, view); };
  function sync() {
    Object.assign(Engine, { adblock: set.adblock, quality: set.quality, engine: set.engine, key: raw(K.key) || '' });
    const d = set.theme === 'dark' || (set.theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
    root.toggleAttribute('data-dark', d); $('meta[name="theme-color"]').content = d ? '#142027' : '#f3f6f7';
  }
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', sync);

  let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3600); };

  // ---------- tabs ----------
  const tabs = []; let cur = null, seq = 0;
  const stage = $('#stage');
  const entry = t => t.hist[t.i] || null;
  function newTab(url, { back = false, at } = {}) {
    const t = { id: ++seq, hist: [], i: -1, pane: el('div', { className: 'pane', hidden: true }), title: 'Tab baru', busy: 0, used: Date.now() };
    tabs.splice(at ?? (cur ? tabs.indexOf(cur) + 1 : tabs.length), 0, t); stage.append(t.pane);
    if (url) go(t, url); else home(t);
    if (back) { drawTabs(); toast('Dibuka di tab baru'); } else pick(t);
    return t;
  }
  function pick(t) {
    if (cur && cur !== t) { cur.pane.hidden = true; cur.live?.pause?.(); }
    cur = t; t.used = Date.now(); t.pane.hidden = false;
    if (t.asleep) { t.asleep = false; show(t); }
    layout(t); chrome();
    // keep the app light: pages not looked at for a while give their memory back
    tabs.filter(x => x !== t && x.page && !x.asleep).sort((a, b) => b.used - a.used).slice(4).forEach(x => { remember(x); wipe(x); x.page = null; x.asleep = true; });
  }
  function close(t) {
    const i = tabs.indexOf(t); if (i < 0) return;
    t.ctl?.abort(); wipe(t); t.pane.remove(); tabs.splice(i, 1);
    if (!tabs.length) { cur = null; newTab(); } else if (cur === t) { cur = null; pick(tabs[Math.min(i, tabs.length - 1)]); } else chrome();
  }
  const wipe = t => { t.live?.stop?.(); t.live = null; t.frame = null; t.box = null; t.pane.replaceChildren(); };
  const remember = t => { const e = entry(t); if (e && t.kind === 'search') { e.y = t.pane.firstChild?.scrollTop || 0; return; } if (e && t.frame && !e.direct) try { e.y = t.frame.contentWindow.scrollY; } catch { } };

  function go(t, url, { replace = false, direct, fresh = false } = {}) {
    if (!url) return;
    remember(t);
    const e = { url, title: host(url), y: 0, direct: direct ?? false, fresh };
    if (replace && t.i >= 0) t.hist[t.i] = e; else { t.hist.splice(t.i + 1); t.hist.push(e); t.i = t.hist.length - 1; }
    return show(t);
  }
  function step(t, d) {
    const i = t.i + d; if (i < -1 || i >= t.hist.length || (i === -1 && !t.hist.length)) return;
    remember(t); t.i = i; if (i < 0) home(t); else show(t);
  }

  const memo = new Map();                  // last pages, so Back is instant
  const memoKey = u => [view.mode, set.adblock, set.quality, u.replace(/#.*$/, '')].join('|');
  function progress(t, v) { t.busy = v; if (t === cur) { const b = $('#load'); b.classList.toggle('on', v > 0 && v < 1); b.style.width = v * 100 + '%'; $('#rl').replaceChildren(ic(v > 0 && v < 1 ? 'x' : 'reload')); $('#rl').title = v > 0 && v < 1 ? 'Berhenti' : 'Muat ulang'; } }

  async function show(t) {
    const e = entry(t); if (!e) return home(t);
    t.ctl?.abort(); const ctl = t.ctl = new AbortController(), ok = () => t.ctl === ctl && !ctl.signal.aborted;
    t.title = e.title; t.blocked = 0; t.kind = 'load'; progress(t, .08); if (t === cur) chrome();
    try {
      if (YT.is(e.url) && !e.direct) {
        wipe(t); t.page = null; const s = el('div', { className: 'scroll' }); t.pane.append(s);
        const r = await YT.show(s, e.url, { open: u => go(t, u), signal: ctl.signal });
        if (!ok()) return r.stop();
        t.live = r; e.title = t.title = r.title; t.kind = 'yt'; if (t !== cur) r.pause?.();
      } else if (isSerp(e.url) && !e.direct) {
        const k = memoKey(e.url); let r = !e.fresh && memo.get(k);
        if (!r) { r = await Engine.results(e.url, { fresh: e.fresh, mobile: false, signal: ctl.signal }); memo.delete(k); memo.set(k, r); }
        if (!ok()) return;
        const q = Engine.queryOf(e.url); wipe(t); t.page = null; t.kind = 'search'; e.fresh = false; e.title = t.title = q + ' di pencarian'; serp(t, q, r, e);
      } else if (e.direct) {
        wipe(t); t.page = null; t.kind = 'direct'; e.title = t.title = host(e.url);
        frame(t, f => { f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals'); f.allow = 'fullscreen; autoplay; encrypted-media'; f.src = e.url; });
      } else {
        let p = !e.fresh && memo.get(memoKey(e.url));
        if (!p) {
          p = await Engine.load(e.url, { fresh: e.fresh, mobile: view.mode === 'mobile', signal: ctl.signal, step: v => ok() && progress(t, Math.max(.08, v * .95)) });
          memo.delete(memoKey(e.url)); memo.set(memoKey(e.url), p); if (memo.size > 14) memo.delete(memo.keys().next().value);
        }
        if (!ok()) return;
        e.fresh = false; e.title = t.title = p.title; t.blocked = p.blocked; t.page = p; t.kind = 'page';
        page(t, p, e);
      }
      progress(t, 0); log(e); keepTabs(); if (t === cur) chrome();
    } catch (x) {
      if (!ok()) return;
      progress(t, 0); t.kind = 'err'; fail(t, e, x); keepTabs(); if (t === cur) chrome();
    }
  }
  // ---------- search results ----------
  const isSerp = u => /^https:\/\/(www\.bing\.com|searx\.ro|id\.search\.yahoo\.com)\/search\?/.test(u) && !!Engine.queryOf(u);
  function serp(t, q, list, e) {
    const PG = e.url.includes('bing.com') ? ['first', 10] : e.url.includes('yahoo.com') ? ['b', 7] : ['pageno', 1], x0 = new URL(e.url).searchParams, at = Math.floor(((+x0.get(PG[0]) || 1) - 1) / PG[1]) + 1, to = n => { const u = new URL(e.url); u.searchParams.set(PG[0], (n - 1) * PG[1] + 1); return u.href; };
    const inp = el('input', { className: 'inp', type: 'search', value: q, ariaLabel: 'Kata pencarian', enterKeyHint: 'search' });
    const s = el('div', { className: 'scroll' }, el('div', { className: 'serp' },
      el('form', { className: 'find', onsubmit: x => { x.preventDefault(); if (inp.value.trim()) go(t, Engine.parse(inp.value)); } }, inp, el('button', { type: 'submit', className: 'btn hot', textContent: 'Cari' })),
      !!list.weak && el('p', { className: 'note', style: 'margin-bottom:10px', textContent: 'Mesin pencari memberi hasil yang kurang cocok. Coba kata lain, atau Cari di Google di bawah.' }),
      ...list.map(r => { const a = el('a', { href: r.u, onclick: x => { x.preventDefault(); x.ctrlKey || x.metaKey ? newTab(r.u, { back: true }) : go(t, r.u); } }, el('small', {}, fav(r.u), el('span', { textContent: r.u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') })), el('b', { textContent: r.t }), el('p', { textContent: r.p })); a.dataset.url = r.u; return a; }),
      !list.length && el('p', { className: 'note', textContent: 'Tidak ada hasil. Coba kata lain yang lebih umum.' }),
      el('div', { className: 'acts' }, at > 1 && btn('Sebelumnya', () => go(t, to(at - 1)), '', 'back'), list.length > 4 && btn('Hasil berikutnya', () => go(t, to(at + 1)), '', 'fwd'), btn('Cari di YouTube', () => go(t, 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q)), '', 'play'), btn('Cari di Google', () => window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank', 'noopener'), '', 'out'))));
    t.pane.append(s); s.scrollTop = e.y || 0;
  }
  function stop(t) { t.ctl?.abort(); progress(t, 0); if (t.kind === 'load') { const e = entry(t); if (t.page && t.frame) t.kind = 'page'; else fail(t, e, new Engine.LoadError('batal')); } chrome(); }

  const ERR = {
    penuh: ['Relay sedang istirahat sebentar', x => `Batas relay gratis adalah 20 permintaan per menit. Coba lagi dalam ${Math.ceil(x.wait / 1000)} detik. Halaman yang sudah pernah dibuka tetap bisa dibuka.`],
    lambat: ['Situs terlalu lama menjawab', () => 'Relay menunggu 45 detik tanpa hasil. Muat ulang, atau buka langsung.'],
    offline: ['Tidak ada koneksi internet', () => 'Periksa Wi-Fi atau data seluler, lalu muat ulang.'],
    jaringan: ['Relay tidak terjangkau', () => 'Sambungan ke relay terputus. Muat ulang halaman ini.'],
    tolak: ['Relay menolak situs ini', () => 'Operator relay tidak melayani alamat ini tanpa kunci. Buka langsung, atau pasang kunci Jina di Pengaturan.'],
    alamat: ['Alamat tidak ditemukan', () => 'Periksa ejaan alamatnya, atau cari namanya.'],
    lokal: ['Alamat jaringan lokal', () => 'Relay tidak bisa melihat perangkat di jaringan Anda. Buka langsung.'],
    kosong: ['Situs ini tidak memberi isi', () => 'Halamannya kosong lewat relay. Biasanya karena perlu masuk akun atau memblokir pembaca otomatis. Buka langsung untuk memakainya.'],
    bot: ['Situs ini menolak relay', () => 'Situsnya meminta bukti bahwa pengunjung bukan robot, jadi tidak bisa dibuka lewat VPN halaman. Buka langsung, atau nyalakan WARP dan buka di browser asli.'],
    kunci: ['Kunci Jina ditolak', () => 'Periksa kunci di Pengaturan, atau kosongkan untuk memakai jalur gratis.'],
    batal: ['Pemuatan dihentikan', () => 'Muat ulang kapan saja.'],
  };
  function fail(t, e, x) {
    wipe(t); t.page = null;
    const [h, p] = ERR[x.code] || ['Halaman gagal dimuat', () => 'Relay tidak berhasil membuka situs ini. Muat ulang, atau buka langsung.'];
    const acts = el('div', { className: 'acts' }, btn('Muat ulang', () => reload(t), 'hot', 'reload'), btn('Buka langsung, tanpa VPN', () => openDirect(t, e.url), '', 'open'), btn('Buka di browser asli', () => window.open(e.url, '_blank', 'noopener'), '', 'out'));
    if (x.code === 'alamat') acts.append(btn('Cari', () => go(t, Engine.search(host(e.url))), '', 'find'));
    const say = el('p', { textContent: p(x) });
    t.pane.append(el('div', { className: 'scroll' }, el('div', { className: 'err' }, el('h1', { textContent: h }), say, acts)));
    if (x.code === 'penuh') {                // carry on by itself once the relay accepts requests again
      const end = Date.now() + x.wait, tick = setInterval(() => {
        if (t.kind !== 'err' || entry(t) !== e || !say.isConnected) return clearInterval(tick);
        const n = Math.ceil((end - Date.now()) / 1000); say.textContent = `Batas relay gratis adalah 20 permintaan per menit. Halaman ini dibuka sendiri dalam ${Math.max(0, n)} detik.`;
        if (n <= 0) { clearInterval(tick); show(t); }
      }, 500);
    }
  }
  const reload = t => { const e = entry(t); if (!e) return; remember(t); e.fresh = true; memo.delete(memoKey(e.url)); show(t); };
  function openDirect(t, url) {
    if (new URL(url).origin === location.origin) return void window.open(url, '_blank', 'noopener');
    go(t, url, { direct: true, replace: true });
    toast('Mode langsung: situs melihat IP Anda dan iklannya tidak disaring.');
  }

  // ---------- a page in its frame ----------
  function frame(t, fill) {
    const f = el('iframe', { title: t.title || 'Halaman' }); t.box = el('div', { className: 'box' }, f); t.frame = f;
    fill(f); t.pane.append(t.box); layout(t); return f;
  }
  const DARK = 'html{filter:invert(.91) hue-rotate(180deg)!important;background:#fff!important}img,video,picture img,canvas,svg image,.amz-media,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}picture,.amz-media *{filter:none!important}';
  function darken(t) {
    if (t.kind !== 'page' || !t.frame) return;
    const d = t.frame.contentDocument; if (!d || !d.body) return;
    t.box.classList.toggle('dark', set.dark);
    d.getElementById('amz-dark')?.remove(); if (!set.dark) return;
    const lum = e => { const m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?/.exec(t.frame.contentWindow.getComputedStyle(e).backgroundColor); return !m || m[4] === '0' ? null : (+m[1] * 3 + +m[2] * 6 + +m[3]) / 2550; };
    if ((lum(d.body) ?? lum(d.documentElement) ?? 1) < .3) return;         // the site is dark already
    const s = d.createElement('style'); s.id = 'amz-dark'; s.textContent = DARK; d.head.append(s);
  }
  function page(t, p, e) {
    wipe(t);
    const f = frame(t, f => { f.setAttribute('sandbox', Engine.SANDBOX); f.srcdoc = p.html; });
    const t0 = Date.now();
    const ready = () => {
      if (t.frame !== f) return;
      const d = f.contentDocument;
      if (!d || !d.body || !d.getElementById('amz-base')) { if (Date.now() - t0 < 15e3) setTimeout(ready, 25); return; }
      const tidy = () => { if (t.frame !== f) return; Engine.mend(d); if (view.mode === 'mobile') Engine.fit(d); darken(t); };
      bind(t, d); tidy();
      const back = () => { if (t.frame !== f) return; const h = /#(.+)$/.exec(e.url); if (e.y) f.contentWindow.scrollTo(0, e.y); else if (h) jump(d, h[1]); };
      back(); f.addEventListener('load', () => { tidy(); back(); }, { once: true });
      p.onStyle((i, css) => {
        if (t.frame !== f) return;
        const s = i < 0 ? d.getElementById('amz-base') : d.querySelector(`style[data-amz-css="${i}"]`); if (s) s.textContent = css; tidy();
      });
    };
    ready();
  }
  const jump = (d, id) => { let n = id; try { n = decodeURIComponent(id); } catch { } (d.getElementById(n) || d.getElementsByName(n)[0])?.scrollIntoView(); };

  const FILE = /\.(zip|rar|7z|gz|tar|apk|exe|dmg|pkg|msi|iso|pdf|docx?|xlsx?|pptx?|csv|epub|mp3|m4a|wav|flac|ogg|mp4|mkv|webm|mov|avi|ttf|otf|psd|dwg|skp)$/i;
  function follow(t, a, e) {
    const kind = a.dataset?.amz, h = a.getAttribute('href') || a.getAttribute('xlink:href') || '';
    if (h[0] === '#') { jump(a.ownerDocument, h.slice(1)); return; }
    const u = Engine.abs(h); if (!u) return;
    if (kind === 'media') return media(u, a.textContent);
    if (kind === 'frame') return newTab2(u, true);
    const x = new URL(u), here = entry(t);
    if (x.hash && here && u.replace(/#.*/, '') === here.url.replace(/#.*/, '')) return jump(a.ownerDocument, x.hash.slice(1));
    if (a.hasAttribute('download') || FILE.test(x.pathname)) return fileSheet(u, a.getAttribute('download'));
    if (e && (e.ctrlKey || e.metaKey || e.button === 1)) return newTab(u, { back: true });
    go(t, u);
  }
  const newTab2 = (u, direct) => { const t = newTab(); go(t, u, { direct }); };

  function submit(t, form, by) {
    const w = form.ownerDocument.defaultView, fd = new w.FormData(form), act = form.dataset.amzAction || entry(t).url;
    if (by && by.name) fd.append(by.name, by.value);
    if (form.dataset.amzMethod !== 'get') {
      const pass = form.querySelector('input[type=password]');
      return ask(pass ? 'Formulir masuk akun' : 'Formulir ini mengirim data', pass ? 'Kata sandi tidak pernah dikirim lewat relay. Buka situsnya langsung untuk masuk.' : 'Relay hanya bisa membaca halaman. Buka situsnya langsung untuk mengirim formulir ini.', entry(t).url);
    }
    const u = new URL(act); u.search = ''; u.hash = '';
    for (const [k, v] of fd) if (typeof v === 'string') u.searchParams.append(k, v);
    go(t, Engine.unwrap(u.href));
  }
  function ask(h, p, url) { sheet(h, el('p', { className: 'note', textContent: p }), el('div', { className: 'acts', style: 'margin-top:14px' }, btn('Buka di tab browser asli', () => { shut(); window.open(url, '_blank', 'noopener'); }, 'hot', 'out'), btn('Batal', shut))); }

  function bind(t, d) {
    const near = (e, s) => { const n = e.target; return n && n.closest ? n.closest(s) : n?.parentElement?.closest(s); };
    d.addEventListener('click', e => {
      closeCtx(); if (held) { e.preventDefault(); e.stopPropagation(); held = false; return; }
      const a = near(e, 'a[href],area[href],a'); if (a && (a.hasAttribute('href') || a.hasAttribute('xlink:href'))) { e.preventDefault(); return follow(t, a, e); }
      const b = near(e, 'button,input[type=submit],input[type=image]');
      if (b && b.form && (b.type === 'submit' || b.type === 'image')) { e.preventDefault(); submit(t, b.form, b); }
    }, true);
    d.addEventListener('auxclick', e => { const a = near(e, 'a[href]'); if (a && e.button === 1) { e.preventDefault(); follow(t, a, e); } }, true);
    d.addEventListener('submit', e => { e.preventDefault(); submit(t, e.target); }, true);
    d.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.form && e.target.tagName === 'INPUT' && !/^(submit|button|checkbox|radio)$/.test(e.target.type)) { e.preventDefault(); return submit(t, e.target.form); }
      keys(e);
    }, true);
    d.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); e.stopPropagation(); wheelZoom(e.deltaY); } }, { passive: false, capture: true });
    const menu = (target, x, y) => {
      const n = target.closest ? target : target.parentElement, a = n?.closest('a[href]'), im = n?.closest('img[data-amz-src]'); if (!a && !im) return false;
      const r = t.frame.getBoundingClientRect(), k = r.width / t.frame.offsetWidth || 1; ctx(t, a && Engine.abs(a.getAttribute('href')), im && im.dataset.amzSrc, r.left + x * k, r.top + y * k); return true;
    };
    d.addEventListener('contextmenu', e => { if (menu(e.target, e.clientX, e.clientY)) e.preventDefault(); }, true);
    let held = false, tm, p0;                // iPhone has no contextmenu event: hold for half a second
    d.addEventListener('touchstart', e => { held = false; clearTimeout(tm); if (e.touches.length > 1) return; const c = e.touches[0]; p0 = [c.clientX, c.clientY]; tm = setTimeout(() => { if ($('#ctx').hidden && menu(e.target, ...p0)) held = true; }, 520); }, { passive: true });
    d.addEventListener('touchmove', e => { const c = e.touches[0]; if (p0 && Math.hypot(c.clientX - p0[0], c.clientY - p0[1]) > 9) clearTimeout(tm); }, { passive: true });
    d.addEventListener('touchend', () => { clearTimeout(tm); if (held) setTimeout(() => { held = false; }, 400); }, { passive: true });
    d.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.src.startsWith('https://images.weserv.nl/')) i.src = i.src.replace('images.weserv.nl', 'wsrv.nl'); }, true);
  }

  // ---------- how the page is laid out: device, direction, zoom ----------
  function layout(t) {
    if (!t || !t.box) return;
    const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
    const mob = view.mode === 'mobile', o = view.orient, big = W > 700;
    let w = W, h = H, base = W, turn = false, dev = false;
    if (big) {
      if (mob) {
        dev = true; [w, h] = o === 'h' ? [892, 412] : [412, 892]; base = w;
        const k = Math.min(1, (H - 28) / h, (W - 28) / w); w *= k; h *= k;
      } else if (o === 'v' && W > H * .8) { dev = true; h = H - 28; w = Math.round(h * .75); base = 900; }
      else if (o === 'h' && H > W * .7) { dev = true; w = W - 28; h = Math.round(w * .6); base = Math.max(1180, w); } else base = Math.max(1024, W);
    } else {
      turn = (o === 'h' && H > W) || (o === 'v' && W > H); if (turn) [w, h] = [H, W];
      base = mob ? w : Math.max(1180, w);
    }
    const b = t.box.style, k = w / base * view.zoom;
    t.box.className = 'box' + (dev ? ' dev' : '') + (t.box.classList.contains('dark') ? ' dark' : '');
    b.width = w + 'px'; b.height = h + 'px'; b.transformOrigin = '0 0';
    b.left = turn ? W + 'px' : Math.max(0, (W - w) / 2) + 'px'; b.top = turn ? 0 : Math.max(0, (H - h) / 2) + 'px'; b.transform = turn ? 'rotate(90deg)' : '';
    Object.assign(t.frame.style, { width: w / k + 'px', height: h / k + 'px', transform: `scale(${k})` });
  }
  new ResizeObserver(() => layout(cur)).observe(stage);
  const STEPS = [.3, .4, .5, .6, .7, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  function zoom(d) {
    const z = d === 0 ? 1 : d > 0 ? STEPS.find(s => s > view.zoom + .01) || 3 : [...STEPS].reverse().find(s => s < view.zoom - .01) || .3;
    putView('zoom', z); layout(cur); if (cur.live?.vid || !cur.box) root.style.setProperty('--z', z); doc.querySelectorAll('.pc').forEach(b => { b.textContent = Math.round(z * 100) + '%'; });
    if ($('#veil').hidden) toast('Zoom ' + Math.round(z * 100) + '%');
  }
  let wz = 0; const wheelZoom = dy => { const n = Date.now(); if (n - wz < 90) return; wz = n; zoom(dy < 0 ? 1 : -1); };
  function setMode(m) { if (m === view.mode) return; putView('mode', m); const e = entry(cur); if (e && cur.kind !== 'yt') { remember(cur); show(cur); } chrome(); }
  async function setOrient(o) {
    putView('orient', o);
    try { if (doc.fullscreenElement && screen.orientation?.lock) { if (o === 'auto') screen.orientation.unlock(); else { await screen.orientation.lock(o === 'h' ? 'landscape' : 'portrait'); } } } catch { }
    layout(cur);
  }
  async function full(on = !doc.body.classList.contains('full')) {
    doc.body.classList.toggle('full', on); $('#show').hidden = !on; shut(); closeCtx();
    try { if (on && root.requestFullscreen && !doc.fullscreenElement) await root.requestFullscreen({ navigationUI: 'hide' }); else if (!on && doc.fullscreenElement) await doc.exitFullscreen(); } catch { }
    layout(cur); if (on) toast(matchMedia('(hover:hover)').matches ? 'Tekan Esc untuk menampilkan bilah lagi' : 'Ketuk tombol bulat untuk menampilkan bilah lagi');
  }
  doc.addEventListener('fullscreenchange', () => { if (!doc.fullscreenElement && doc.body.classList.contains('full')) full(false); else layout(cur); });

  // ---------- home ----------
  const fav = u => { const d = el('span', { className: 'dot' }), h = host(u); if (!h || Engine.isPrivate(h)) return d; const i = el('img', { alt: '', loading: 'lazy', src: Engine.icon(h) }); i.onerror = () => i.replaceWith(d); return i; };
  function rowOf(h, open, del) {
    const r = el('div', { className: 'row' }, fav(h.u), el('div', {}, el('b', { textContent: h.t || h.u }), el('small', { textContent: h.u.replace(/^https?:\/\/(www\.)?/, '') })), h.at && el('time', { textContent: new Date(h.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) }),
      del && el('button', { type: 'button', className: 'del', ariaLabel: 'Hapus ' + (h.t || h.u), onclick: e => { e.stopPropagation(); del(r); } }, ic('x')));
    r.tabIndex = 0; r.setAttribute('role', 'link'); r.style.cursor = 'pointer';
    r.onclick = open; r.onkeydown = e => { if (e.key === 'Enter' && e.target === r) open(); };
    return r;
  }
  function home(t) {
    t.ctl?.abort(); progress(t, 0); wipe(t); t.page = null; t.kind = 'home'; t.title = 'Tab baru'; t.blocked = 0;
    const inp = el('input', { type: 'text', enterKeyHint: 'go', placeholder: 'Kata pencarian atau alamat situs', ariaLabel: 'Cari atau ketik alamat', autocapitalize: 'off', spellcheck: false });
    const dial = el('div', { className: 'dial' }, ...marks.map(m => {
      const i = el('i', { textContent: (m.t || host(m.u))[0]?.toUpperCase() || '?' }), im = el('img', { alt: '', src: Engine.icon(host(m.u)) }); im.onload = () => { if (im.naturalWidth > 16) i.replaceChildren(im); };
      const b = el('button', { type: 'button', title: m.u, onclick: e => e.ctrlKey || e.metaKey ? newTab(m.u, { back: true }) : go(t, m.u) }, i, el('span', { textContent: m.t || host(m.u) }));
      b.dataset.url = m.u; b.dataset.mark = '1'; return b;
    }));
    const rec = hist.slice(0, 5);
    t.pane.append(el('div', { className: 'scroll' }, el('div', { className: 'home' }, el('h1', { textContent: 'Mau buka apa?' }),
      el('form', { onsubmit: e => { e.preventDefault(); if (inp.value.trim()) go(t, Engine.parse(inp.value)); } }, ic('find'), inp, el('button', { type: 'submit', textContent: 'Buka' })), dial,
      !!rec.length && el('h2', { textContent: 'Terakhir dibuka' }), ...rec.map(h => rowOf(h, () => go(t, h.u))))));
    if (t === cur) { chrome(); if (matchMedia('(hover:hover)').matches) inp.focus(); }
    keepTabs();
  }

  // ---------- bars ----------
  function drawTabs() {
    const r = $('#tabs'); $('#tabn').textContent = tabs.length;
    r.replaceChildren(...tabs.map(t => {
      const e = entry(t), b = el('div', { className: 'tab', title: t.title, onclick: () => pick(t), onauxclick: x => { if (x.button === 1) close(t); } }, e && t.i >= 0 ? fav(e.url) : el('span', { className: 'dot' }), el('span', { textContent: t.title }),
        el('button', { type: 'button', ariaLabel: 'Tutup tab', onclick: x => { x.stopPropagation(); close(t); } }, ic('x')));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === cur); b.tabIndex = 0; b.onkeydown = x => { if (x.key === 'Enter' && x.target === b) pick(t); }; return b;
    }), el('button', { type: 'button', id: 'newtab', title: 'Tab baru', ariaLabel: 'Tab baru', onclick: () => newTab() }, ic('plus')));
    r.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function chrome() {
    if (!cur) return;
    const t = cur, e = t.i >= 0 ? entry(t) : null, u = $('#url');
    drawTabs();
    if (doc.activeElement !== u) u.value = e ? Engine.queryOf(e.url) || e.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '') : '';
    doc.querySelectorAll('[data-do=back]').forEach(b => { b.disabled = t.i < 0; }); doc.querySelectorAll('[data-do=fwd]').forEach(b => { b.disabled = t.i >= t.hist.length - 1; });
    const off = !!e?.direct; $('#vpn').classList.toggle('off', off); $('#vpn b').textContent = off ? 'Langsung' : 'VPN'; $('#vpn use').setAttribute('href', off ? '#i-open' : '#i-shield');
    $('#mk').setAttribute('aria-pressed', !!e && marks.some(m => m.u === e.url)); $('#mk').disabled = $('#rl').disabled = !e;
    doc.title = t.title + ' · Browser'; progress(t, t.busy);
  }
  const keepTabs = () => { if (!set.priv) save(K.tabs, { l: tabs.map(t => t.i >= 0 ? { u: entry(t).url, t: t.title, d: entry(t).direct } : null), c: tabs.indexOf(cur) }); };

  // address bar
  const U = $('#url'), S = $('#sug'); let pickd = -1;
  function suggest() {
    const q = U.value.trim().toLowerCase(); pickd = -1;
    if (!q || doc.activeElement !== U) { S.hidden = true; return; }
    const seen = new Set(), m = [...marks, ...hist].filter(h => (h.t + ' ' + h.u).toLowerCase().includes(q) && !seen.has(h.u) && seen.add(h.u)).slice(0, 5);
    const row = (icon, t, sub, u) => { const b = el('button', { type: 'button', tabIndex: -1, onpointerdown: e => e.preventDefault(), onclick: () => { U.blur(); S.hidden = true; go(cur, u); } }, ic(icon), el('span', { textContent: t }), sub && el('small', { textContent: sub })); b.dataset.u = u; return b; };
    const p = Engine.parse(U.value), isQ = !!Engine.queryOf(p) && !/^https?:/i.test(U.value);
    S.replaceChildren(row(isQ ? 'find' : 'out', U.value.trim(), isQ ? 'Cari di ' + (Engine.ENGINES[set.engine] || {}).n : 'Buka situs', p), ...m.map(h => row('clock', h.t || h.u, host(h.u), h.u))); S.hidden = false;
  }
  U.addEventListener('focus', () => { const e = cur && cur.i >= 0 && entry(cur); if (e) U.value = Engine.queryOf(e.url) || e.url; requestAnimationFrame(() => U.select()); });
  U.addEventListener('input', suggest);
  U.addEventListener('blur', () => { S.hidden = true; chrome(); });
  U.addEventListener('keydown', e => {
    const b = [...S.children];
    if (/^Arrow(Down|Up)$/.test(e.key) && !S.hidden) { e.preventDefault(); pickd = (pickd + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === pickd)); } else if (e.key === 'Escape') U.blur();
  });
  $('#nav').addEventListener('submit', e => { e.preventDefault(); const v = pickd >= 0 ? S.children[pickd].dataset.u : Engine.parse(U.value); U.blur(); S.hidden = true; if (v) go(cur, v); });

  // ---------- history ----------
  function log(e) {
    if (set.priv) return;
    if (hist[0] && hist[0].u === e.url) Object.assign(hist[0], { t: e.title, at: Date.now() }); else hist.unshift({ u: e.url, t: e.title, at: Date.now() });
    hist.length = Math.min(hist.length, 1000);
    while (!save(K.hist, hist) && hist.length > 50) hist.length = Math.floor(hist.length / 2);
  }
  async function clearAll() {
    hist = []; save(K.hist, hist); memo.clear(); await Engine.forget();
    for (const t of tabs) { const e = entry(t); if (t.i >= 0 && e) { t.hist = [e]; t.i = 0; } else { t.hist = []; t.i = -1; } if (t.kind === 'home') home(t); }
    if (set.priv) localStorage.removeItem(K.tabs); else keepTabs(); chrome();
  }
  const day = ts => { const d = new Date(ts), n = new Date(); const k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return k === 0 ? 'Hari ini' : k === 1 ? 'Kemarin' : d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  function historySheet() {
    const list = el('div'), inp = el('input', { className: 'inp', type: 'search', placeholder: 'Cari di riwayat', ariaLabel: 'Cari di riwayat', oninput: () => draw() }), bar = el('div', { className: 'acts', style: 'margin:12px 0 4px' });
    const draw = () => {
      const q = inp.value.trim().toLowerCase(), f = hist.filter(h => !q || (h.t + ' ' + h.u).toLowerCase().includes(q)).slice(0, 300); let last = ''; list.replaceChildren();
      for (const h of f) { const d = day(h.at); if (d !== last) list.append(el('h3', { textContent: last = d })); list.append(rowOf(h, () => { shut(); go(cur, h.u); }, r => { hist = hist.filter(x => x !== h); save(K.hist, hist); r.remove(); if (cur.kind === 'home') home(cur); if (!hist.length) { ask0(); draw(); } })); }
      if (!f.length) list.append(el('p', { className: 'note', textContent: hist.length ? 'Tidak ada yang cocok.' : set.priv ? 'Mode privat aktif, jadi tidak ada yang dicatat.' : 'Belum ada riwayat. Situs yang Anda buka muncul di sini.' }));
    };
    const ask0 = () => bar.replaceChildren(...(hist.length ? [btn('Hapus semua riwayat', () => bar.replaceChildren(btn(`Ya, hapus ${hist.length} catatan`, async () => { await clearAll(); ask0(); draw(); toast('Semua riwayat dihapus'); }, 'bad', 'trash'), btn('Batal', ask0)), 'bad', 'trash')] : []));
    ask0(); draw(); sheet('Riwayat', inp, bar, list, el('p', { className: 'note', textContent: 'Riwayat hanya tersimpan di perangkat ini dan tidak ikut disinkronkan.' }));
  }

  // ---------- downloads ----------
  const size = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  function note(name, u, n) { dls.unshift({ t: name, u, n: n || 0, at: Date.now() }); dls.length = Math.min(dls.length, 200); if (!set.priv) save(K.dl, dls); }
  async function keepFile(blob, name, u) {
    const standalone = navigator.standalone === true, f = new File([blob], name, { type: blob.type });
    if (standalone && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { return; } } else {
      const a = el('a', { href: URL.createObjectURL(blob), download: name }); doc.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
    }
    note(name, u, blob.size); toast(`${name} tersimpan (${size(blob.size)})`);
  }
  const nameOf = u => { const x = new URL(u); let n = x.pathname.split('/').pop(); try { n = decodeURIComponent(n); } catch { } return clean(n || x.hostname); };
  async function image(u) {
    toast('Mengunduh gambar');
    try {
      const r = await fetch(Engine.original(u), { credentials: 'omit' }); if (!r.ok) throw 0;
      const b = await r.blob(), ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' }[b.type] || 'jpg';
      await keepFile(b, nameOf(u).replace(/\.(jpe?g|png|webp|gif|svg|avif)$/i, '') + '.' + ext, u);
    } catch { toast('Gambar ini tidak bisa diambil lewat relay'); }
  }
  function fileSheet(u, name) {
    const n = clean(name || nameOf(u)), p = el('div', { className: 'prog', hidden: true }, el('i')), msg = el('p', { className: 'note', textContent: 'File diunduh langsung dari situsnya, jadi situs itu melihat IP Anda. Pastikan Anda percaya pada sumbernya.' });
    const ctl = new AbortController();
    const start = async () => {
      p.hidden = false; go1.disabled = true;
      try {
        const r = await fetch(u, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok || !r.body) throw 0;
        const all = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let got = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; p.firstChild.style.width = all ? got / all * 100 + '%' : '60%'; msg.textContent = all ? `${size(got)} dari ${size(all)}` : size(got); }
        await keepFile(new Blob(parts, { type: r.headers.get('content-type') || '' }), n, u); shut();
      } catch {                              // most sites forbid reading their files from another page: let the browser itself fetch it
        if (ctl.signal.aborted) return; window.open(u, '_blank', 'noopener'); note(n, u); shut(); toast('Unduhan diteruskan ke browser perangkat Anda');
      }
    };
    const go1 = btn('Unduh', start, 'hot', 'down'), acts = el('div', { className: 'acts' }, go1);
    if (/\.pdf$/i.test(new URL(u).pathname)) acts.append(btn('Baca isinya lewat VPN', () => { shut(); go(cur, u); }));
    sheet('Unduh file', el('dl', { className: 'facts' }, el('dt', { textContent: 'Nama' }), el('dd', { textContent: n }), el('dt', { textContent: 'Dari' }), el('dd', { textContent: host(u) })), p, msg, acts); onShut = () => ctl.abort();
  }
  function media(u, label) {
    const v = el(/audio/i.test(label) ? 'audio' : 'video', { src: u, controls: true, playsInline: true, style: 'width:100%;border-radius:12px;background:#000;max-height:60vh' });
    sheet(/audio/i.test(label) ? 'Audio' : 'Video', v, el('p', { className: 'note', textContent: 'Media diputar langsung dari situsnya karena relay tidak membawa video, jadi situs itu melihat IP Anda.' }), el('div', { className: 'acts' }, btn('Unduh', () => fileSheet(u), 'hot', 'down')));
    onShut = () => { v.pause(); v.removeAttribute('src'); v.load(); }; v.play().catch(() => { });
  }
  function getVideo(u) { try { navigator.clipboard?.writeText(u).catch(() => { }); } catch { } note('Video YouTube', u); window.open('/downloader/', 'amatu-downloader'); toast('Tautan disalin. Tempel di Downloader.'); }
  function downloadsSheet() {
    const list = el('div'), bar = el('div', { className: 'acts', style: 'margin:0 0 8px' });
    const draw = () => {
      bar.replaceChildren(...(dls.length ? [btn('Kosongkan daftar', () => { dls = []; save(K.dl, dls); draw(); }, '', 'trash')] : []));
      list.replaceChildren(...dls.map(d => { const r = rowOf({ t: d.t, u: d.u, at: d.at }, () => { shut(); go(cur, d.u); }, () => { dls = dls.filter(x => x !== d); save(K.dl, dls); draw(); }); r.querySelector('small').textContent = [d.n ? size(d.n) : '', host(d.u)].filter(Boolean).join(', '); return r; }));
      if (!dls.length) list.append(el('p', { className: 'note', textContent: 'Belum ada unduhan. Ketuk tautan file, tahan gambar, atau simpan halaman ke PDF.' }));
    };
    draw();
    const can = cur.kind === 'page';
    sheet('Unduhan', can && el('div', { className: 'acts', style: 'margin-bottom:14px' }, btn('Halaman ini ke PDF', pdfSheet, 'hot', 'pdf'), btn('Simpan HTML', saveHtml, '', 'down')), el('h3', { textContent: 'Sudah diunduh' }), bar, list, el('p', { className: 'note', textContent: 'Filenya ada di folder Unduhan perangkat Anda.' }));
  }
  const saveHtml = () => { if (cur.page) { keepFile(new Blob([cur.page.html], { type: 'text/html' }), clean(cur.title) + '.html', entry(cur).url); shut(); } };

  // ---------- PDF ----------
  let pdfLand = false;
  function pdfSheet() {
    if (cur.kind !== 'page') return toast(cur.kind === 'direct' ? 'Simpan ke PDF hanya bisa di mode VPN' : 'Buka halaman situs dulu');
    const t = cur, p = el('div', { className: 'prog', hidden: true }, el('i')), msg = el('p', { className: 'note', ariaLive: 'polite' }), ctl = new AbortController();
    const run = btn('Unduh PDF', async () => {
      run.disabled = true; p.hidden = false;
      try {
        const r = await PDF.make(t.page.html, t.title, { landscape: pdfLand, signal: ctl.signal, step: (v, m) => { p.firstChild.style.width = v * 100 + '%'; if (m) msg.textContent = m; } });
        if (ctl.signal.aborted) return;
        await keepFile(r.blob, clean(t.title) + '.pdf', entry(t).url); if (r.cut) toast('Halaman sangat panjang: PDF berisi 60 lembar pertama.'); shut();
      } catch (x) { if (!ctl.signal.aborted) { msg.textContent = 'PDF gagal dibuat. Pakai Cetak, lalu pilih Simpan sebagai PDF.'; run.disabled = false; p.hidden = true; } }
    }, 'hot', 'pdf');
    sheet('Simpan ke PDF', el('p', { className: 'note', textContent: t.title }), el('h3', { textContent: 'Kertas A4' }), seg([['Tegak', false], ['Mendatar', true]], pdfLand, v => { pdfLand = v; }), p, msg, el('div', { className: 'acts', style: 'margin-top:14px' }, run, btn('Cetak', () => { shut(); print(); }, '', 'print')),
      el('p', { className: 'note', textContent: 'Unduh PDF menyimpan tampilan halaman sebagai gambar. Cetak menghasilkan PDF dengan teks yang bisa dipilih, lewat dialog cetak perangkat.' }));
    onShut = () => ctl.abort();
  }
  function print() { if (cur.kind !== 'page') return toast('Buka halaman situs dulu'); cur.frame.contentWindow.focus(); cur.frame.contentWindow.print(); }

  // ---------- sheets ----------
  let onShut = null, lastFocus = null;
  function sheet(title, ...c) {
    const f = onShut; onShut = null; f?.(); closeCtx(); if ($('#veil').hidden) lastFocus = doc.activeElement;
    $('#sheet').replaceChildren(el('div', { className: 'top' }, el('h2', { id: 'sheetT', textContent: title }), el('button', { type: 'button', ariaLabel: 'Tutup', onclick: shut }, ic('x'))), ...c.filter(Boolean));
    $('#veil').hidden = false; $('#sheet').scrollTop = 0; $('#sheet').focus();
  }
  function shut() { if ($('#veil').hidden) return; $('#veil').hidden = true; const f = onShut; onShut = null; f?.(); $('#sheet').replaceChildren(); lastFocus?.focus?.({ preventScroll: true }); }
  $('#veil').addEventListener('pointerdown', e => { if (e.target.id === 'veil') shut(); });
  function seg(opts, val, on) {
    const r = el('div', { className: 'seg' });
    r.append(...opts.map(([t, v, i]) => { const b = el('button', { type: 'button', onclick: () => { r.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); on(v); } }, i && ic(i), t); b.setAttribute('aria-pressed', v === val); return b; })); return r;
  }
  function sw(t, sub, val, on) { const b = el('button', { type: 'button', className: 'item', onclick: () => { val = !val; b.setAttribute('aria-checked', val); on(val); } }, el('span', {}, t, sub && el('small', { textContent: sub })), el('i', { className: 'sw' })); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', val); return b; }
  const item = (i, t, fn, sub) => el('button', { type: 'button', className: 'item', onclick: fn }, ic(i), el('span', {}, t, sub && el('small', { textContent: sub })));
  const setDark = v => { put('dark', v); tabs.forEach(darken); };

  function menuSheet() {
    const e = cur.i >= 0 && entry(cur);
    sheet('Menu',
      seg([['Desktop', 'desktop', 'desk'], ['Mobile', 'mobile', 'phone']], view.mode, setMode),
      el('h3', { textContent: 'Arah layar' }), seg([['Otomatis', 'auto'], ['Vertikal', 'v'], ['Horizontal', 'h']], view.orient, setOrient),
      el('h3', { textContent: 'Zoom' }), el('div', { className: 'zoom' }, el('button', { type: 'button', ariaLabel: 'Perkecil', onclick: () => zoom(-1) }, ic('minus')), el('button', { type: 'button', className: 'pc', title: 'Kembali ke 100%', onclick: () => zoom(0), textContent: Math.round(view.zoom * 100) + '%' }), el('button', { type: 'button', ariaLabel: 'Perbesar', onclick: () => zoom(1) }, ic('plus'))),
      el('div', { style: 'margin-top:14px' },
        item('full', 'Layar penuh', () => full(true), 'Sembunyikan semua bilah'), sw('Gelapkan situs', 'Situs terang ikut menjadi gelap', set.dark, setDark),
        item('pdf', 'Simpan ke PDF', pdfSheet), item('print', 'Cetak', () => { shut(); print(); }), item('down', 'Unduhan', downloadsSheet), item('clock', 'Riwayat', historySheet), item('star', 'Penanda', marksSheet),
        e && item('out', 'Buka di browser asli', () => { shut(); window.open(e.url, '_blank', 'noopener'); }, 'Untuk masuk akun, belanja, atau mengisi formulir'),
        item('gear', 'Pengaturan', settingsSheet)));
  }
  function marksSheet() {
    const l = el('div'), draw = () => l.replaceChildren(...marks.map(m => rowOf(m, () => { shut(); go(cur, m.u); }, () => { marks = marks.filter(x => x !== m); save(K.marks, marks); draw(); chrome(); if (cur.kind === 'home') home(cur); })), marks.length ? '' : el('p', { className: 'note', textContent: 'Belum ada penanda. Ketuk bintang di bilah alamat untuk menambah.' }));
    draw(); sheet('Penanda', l);
  }
  function tabsSheet() {
    const l = el('div'), draw = () => l.replaceChildren(...tabs.map(t => { const r = rowOf({ t: t.title, u: t.i >= 0 ? entry(t).url : 'https://Beranda' }, () => { shut(); pick(t); }, () => { const n = tabs.length; close(t); n > 1 ? draw() : shut(); }); if (t.i < 0) r.querySelector('small').textContent = 'Beranda'; if (t === cur) r.style.background = 'var(--soft)'; return r; }));
    draw(); sheet('Tab', el('div', { className: 'acts', style: 'margin-bottom:10px' }, btn('Tab baru', () => { shut(); newTab(); }, 'hot', 'plus')), l);
  }
  function settingsSheet() {
    const key = el('input', { className: 'inp', type: 'password', autocomplete: 'off', value: raw(K.key) || '', placeholder: 'Opsional', ariaLabel: 'Kunci Jina', onchange: () => { if (key.value.trim()) save(K.key, key.value.trim()); else localStorage.removeItem(K.key); sync(); toast('Disimpan di perangkat ini'); } });
    const eng = el('select', { className: 'inp', ariaLabel: 'Mesin pencari', onchange: () => put('engine', eng.value) }, ...Object.entries(Engine.ENGINES).map(([k, v]) => el('option', { value: k, textContent: v.n, selected: k === set.engine })));
    sheet('Pengaturan', el('h3', { textContent: 'Tema' }), seg([['Otomatis', 'auto'], ['Terang', 'light'], ['Gelap', 'dark']], set.theme, v => put('theme', v)),
      sw('Gelapkan situs', 'Situs terang ikut menjadi gelap', set.dark, setDark),
      sw('Blokir iklan', 'Iklan, pelacak, dan spanduk cookie', set.adblock, v => { put('adblock', v); if (cur.kind === 'page') show(cur); }),
      sw('Mode privat', 'Riwayat, unduhan, dan tab tidak dicatat', set.priv, v => { put('priv', v); if (v) localStorage.removeItem(K.tabs); else keepTabs(); }),
      el('h3', { textContent: 'Gambar' }), seg([['Hemat', 'hemat'], ['Normal', 'normal'], ['Tajam', 'tajam']], set.quality, v => { put('quality', v); if (cur.kind === 'page') show(cur); }),
      el('h3', { textContent: 'Mesin pencari' }), eng,
      el('h3', { textContent: 'Kunci Jina' }), key, el('p', { className: 'note', textContent: 'Tanpa kunci: 20 permintaan per menit. Kunci sendiri dari jina.ai menaikkan batas itu. Disimpan di perangkat ini saja.' }));
  }
  function vpnSheet() {
    const e = cur.i >= 0 ? entry(cur) : null, off = !!e?.direct, dd = t => el('dd', { textContent: t }), a = dd('memeriksa'), b = dd('memeriksa');
    sheet(off ? 'Terhubung langsung' : 'VPN halaman aktif', el('p', { className: 'note', textContent: off ? 'Situs ini dibuka langsung dari perangkat Anda. IP Anda terlihat dan iklan tidak disaring.' : 'Situs dibuka oleh server relay, lalu hasilnya dikirim ke sini tanpa skrip dan iklan. Situs dan operator internet tidak bisa mengaitkan halaman yang dibuka dengan IP Anda. Operator relay bisa melihat alamat yang dibuka.' }),
      el('dl', { className: 'facts' }, el('dt', { textContent: 'IP yang dilihat situs' }), a, el('dt', { textContent: 'IP asli Anda' }), b, !off && cur.kind === 'page' && el('dt', { textContent: 'Iklan dibuang' }), !off && cur.kind === 'page' && dd(String(cur.blocked || 0)), el('dt', { textContent: 'Sisa kuota menit ini' }), dd(Engine.left() + ' permintaan')),
      e && el('div', { className: 'acts' }, off ? btn('Pindah ke VPN', () => { shut(); go(cur, e.url, { replace: true, direct: false }); }, 'hot', 'shield') : btn('Buka situs ini langsung', () => { shut(); openDirect(cur, e.url); }, '', 'open')),
      el('h3', { textContent: 'Melindungi seluruh perangkat' }), el('p', { className: 'note', textContent: 'Halaman web tidak bisa memasang VPN untuk aplikasi lain. Untuk itu pasang Cloudflare WARP (gratis), lalu nyalakan sebelum membuka browser ini.' }), el('a', { className: 'btn', href: 'https://one.one.one.one/', target: '_blank', rel: 'noopener noreferrer', textContent: 'Buka situs WARP' }));
    const mine = fetch('https://api.ipify.org?format=json', { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(j => { b.textContent = j.ip; return j.ip; }).catch(() => { b.textContent = 'tidak terbaca'; });
    if (off) mine.then(ip => { a.textContent = ip || 'tidak terbaca'; });
    else Engine.relay('https://ipinfo.io/json', { fmt: 'text', fresh: true, ms: 15e3 }).then(s => { const j = JSON.parse(s); a.textContent = `${j.ip} (${[j.city, j.country].filter(Boolean).join(', ')})`; }).catch(() => { a.textContent = 'IP server relay'; });
  }

  // ---------- link / picture menu ----------
  function ctx(t, link, img, x, y, mark) {
    const c = $('#ctx'), add = (i, s, f) => { const b = el('button', { type: 'button', onclick: () => { closeCtx(); f(); } }, ic(i), s); b.setAttribute('role', 'menuitem'); c.append(b); };
    const copy = s => navigator.clipboard?.writeText(s).then(() => toast('Tautan disalin'), () => toast('Browser menolak menyalin'));
    c.replaceChildren();
    if (link) { add('plus', 'Buka di tab baru', () => newTab(link, { back: true })); add('out', 'Salin tautan', () => copy(link)); if (FILE.test(new URL(link).pathname)) add('down', 'Unduh file', () => fileSheet(link)); }
    if (img) add('down', 'Unduh gambar', () => image(img));
    if (mark) add('trash', 'Hapus dari beranda', () => { marks = marks.filter(m => m.u !== link); save(K.marks, marks); home(t); });
    c.hidden = false; const r = c.getBoundingClientRect();
    c.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; c.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  }
  const closeCtx = () => { $('#ctx').hidden = true; };
  doc.addEventListener('pointerdown', e => { if (!e.target.closest('#ctx')) closeCtx(); }, true);
  stage.addEventListener('contextmenu', e => { const b = e.target.closest('[data-url]'); if (b) { e.preventDefault(); ctx(cur, b.dataset.url, null, e.clientX, e.clientY, b.dataset.mark); } });

  // ---------- commands ----------
  const DO = {
    back: () => step(cur, -1), fwd: () => step(cur, 1), home: () => { if (cur.i < 0 && cur.kind === 'home') return; remember(cur); cur.hist.splice(0, cur.hist.length); cur.i = -1; home(cur); }, reload: () => cur.busy > 0 ? stop(cur) : reload(cur),
    mark: () => { const e = entry(cur); if (!e) return; const on = marks.some(m => m.u === e.url); marks = on ? marks.filter(m => m.u !== e.url) : [...marks, { t: cur.title.slice(0, 60), u: e.url }]; save(K.marks, marks); chrome(); toast(on ? 'Penanda dihapus' : 'Ditambahkan ke beranda'); },
    vpn: vpnSheet, menu: menuSheet, history: historySheet, downloads: downloadsSheet, pdf: pdfSheet, tabs: tabsSheet, full: () => full(),
  };
  doc.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](); });
  function keys(e) {
    if (e.key === 'Escape') { if (!$('#ctx').hidden) closeCtx(); else if (!$('#veil').hidden) shut(); else if (doc.body.classList.contains('full')) full(false); else if (cur.busy > 0) stop(cur); return; }
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === 'l') { e.preventDefault(); if (doc.body.classList.contains('full')) full(false); U.focus(); } else if (c && k === 'p') { e.preventDefault(); print(); } else if (c && (k === '=' || k === '+')) { e.preventDefault(); zoom(1); } else if (c && k === '-') { e.preventDefault(); zoom(-1); } else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); DO.back(); } else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); DO.fwd(); } else if (e.key === 'F5' && !c) { e.preventDefault(); reload(cur); }
  }
  addEventListener('keydown', keys);
  addEventListener('wheel', e => { if ((e.ctrlKey || e.metaKey) && cur?.box) { e.preventDefault(); wheelZoom(e.deltaY); } }, { passive: false });
  addEventListener('pagehide', () => { if (cur) { remember(cur); keepTabs(); } });

  window.App = { set, put, toast, getVideo, _: { tabs, view, cur: () => cur, go, newTab, memo, layout, zoom, setMode, setOrient, full, hist: () => hist, clearAll } };
  sync(); Engine.loadHosts();

  // ---------- start: a link handed over (?u=), else the tabs of last time ----------
  const given = new URLSearchParams(location.search).get('u'), old = !set.priv && raw(K.tabs);
  if (old && Array.isArray(old.l)) old.l.slice(0, 20).forEach(o => {
    const t = newTabQuiet(); if (o && /^https?:/.test(o.u)) { t.hist = [{ url: o.u, title: o.t, y: 0, direct: !!o.d }]; t.i = 0; t.title = o.t || host(o.u); t.asleep = true; } else t.fresh = true;
  });
  function newTabQuiet() { const t = { id: ++seq, hist: [], i: -1, pane: el('div', { className: 'pane', hidden: true }), title: 'Tab baru', busy: 0, used: 0 }; tabs.push(t); stage.append(t.pane); return t; }
  tabs.filter(t => t.fresh).forEach(home);
  if (given && /^https?:\/\//i.test(given)) { history.replaceState(null, '', location.pathname); newTab(Engine.unwrap(Engine.abs(given)), { at: tabs.length }); } else if (tabs.length) pick(tabs[Math.max(0, Math.min(old.c, tabs.length - 1))]); else newTab();
})();
