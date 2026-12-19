// Amatu Browser · YouTube. Videos play in YouTube's own embed player: it starts at once and adapts to the connection.
// Lists, titles and the optional ad-free player come from a public Invidious server. That server also carries the video
// itself, so Google does not see this device, but it is a volunteer's machine: measured at about 100 KB/s (2026-12-19).
// It offers picture and sound apart: <video> plays the picture, <audio> follows it.
(() => {
  'use strict';
  const HOME = ['https://yt.chocolatemoo53.com'];
  const el = (t, p, ...c) => { const e = Object.assign(document.createElement(t), p || {}); e.append(...c.filter(x => x != null)); return e; };
  const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + n); s.append(u); return s; };
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const views = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n || 0);

  let list = null, good = '';
  async function servers() {
    if (list) return list;
    list = [...HOME];
    try {
      const r = await fetch('https://api.invidious.io/instances.json?sort_by=health', { signal: AbortSignal.timeout(5000) });
      for (const [h, i] of await r.json()) if (i.type === 'https' && i.api && i.cors && !list.includes(i.uri)) list.push(i.uri);
    } catch { }
    return list;
  }
  async function api(path, signal) {
    const tried = new Set();
    const go = async h => {
      tried.add(h);
      const t = AbortSignal.timeout(10e3), r = await fetch(h + '/api/v1/' + path, { signal: signal && AbortSignal.any ? AbortSignal.any([signal, t]) : t, credentials: 'omit' });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.status);
      good = h; return j;
    };
    let last;
    for (const h of [good, ...HOME].filter(Boolean)) if (!tried.has(h)) try { return await go(h); } catch (e) { last = e; if (signal?.aborted) throw e; }
    for (const h of await servers()) if (!tried.has(h)) try { return await go(h); } catch (e) { last = e; if (signal?.aborted) throw e; }
    throw last || new Error('yt');
  }

  const thumb = id => Engine.pic('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', null, 480);
  function card(v, open) {
    const b = el('button', { type: 'button', className: 'vid', onclick: () => open('https://www.youtube.com/watch?v=' + v.videoId) },
      el('span', { className: 'th' }, el('img', { src: thumb(v.videoId), loading: 'lazy', alt: '' }), v.lengthSeconds > 0 ? el('em', { textContent: clock(v.lengthSeconds) }) : null),
      el('b', { textContent: v.title }), el('small', { textContent: [v.author, v.viewCount ? views(v.viewCount) + ' tayangan' : v.viewCountText].filter(Boolean).join(', ') }));
    b.dataset.url = 'https://www.youtube.com/watch?v=' + v.videoId;
    return b;
  }

  // YouTube's own player. It reports through postMessage; `refuse` runs when the owner forbids playing outside YouTube.
  function official(id, title, refuse) {
    const root = el('div', { className: 'player' }), msg = el('div', { className: 'msg' }, el('i', { className: 'spin' }));
    const f = el('iframe', { title: title || 'YouTube', allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' });
    const tell = o => { try { f.contentWindow.postMessage(JSON.stringify(o), 'https://www.youtube-nocookie.com'); } catch { } };
    let dead = false, heard = false, up = false, n = 0, tries = 0;
    const call = setInterval(() => { if (!up) return; if (heard || ++n > 60) clearInterval(call); else tell({ event: 'listening', id: 1, channel: 'widget' }); }, 250);
    // no sign of life: the connection was cut. Load it again by itself, then ask.
    const alive = setInterval(() => {
      if (heard || dead) return clearInterval(alive);
      if (tries++ < 2) { n = 0; up = false; f.src = f.src; return; }
      clearInterval(alive); msg.replaceChildren(el('div', { className: 'why low' }, el('p', { textContent: 'YouTube belum menjawab. Periksa koneksi internet Anda.' }), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'btn', textContent: 'Coba lagi', onclick: () => { n = 0; msg.replaceChildren(); f.src = f.src; } }), el('button', { type: 'button', className: 'btn hot', textContent: 'Buka di YouTube', onclick: () => window.open('https://www.youtube.com/watch?v=' + id, '_blank', 'noopener') }))));
    }, 9000);
    const hear = e => {
      if (e.source !== f.contentWindow || typeof e.data !== 'string') return;
      let j; try { j = JSON.parse(e.data); } catch { return; }
      if (j.event) { heard = true; msg.replaceChildren(); }
      if (j.event === 'onError' && !dead) refuse(+j.info || 0);
      const s = j.info && j.info.playerState; if (typeof s === 'number') api.state = s;
      if (j.info && typeof j.info.currentTime === 'number') api.time = j.info.currentTime;
    };
    addEventListener('message', hear); f.addEventListener('load', () => { up = true; if (!tries) msg.replaceChildren(); });
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    root.append(f, msg);
    const api = { root, state: -1, time: 0, stop() { dead = true; clearInterval(call); clearInterval(alive); removeEventListener('message', hear); f.src = 'about:blank'; }, pause() { tell({ event: 'command', func: 'pauseVideo', args: [] }); } };
    return api;
  }

  // The ad-free player. `give` runs when it cannot keep up, so the caller can fall back.
  function player(v, give) {
    const mp4 = (v.adaptiveFormats || []).filter(f => /^video\/mp4; codecs="avc1/.test(f.type)), best = new Map();
    for (const f of mp4) { const q = parseInt(f.qualityLabel); if (q && q <= 1080 && !best.has(q)) best.set(q, f); }
    const sound = (v.adaptiveFormats || []).find(f => f.itag == 140) || (v.adaptiveFormats || []).find(f => /^audio\/mp4/.test(f.type));
    const whole = (v.formatStreams || [])[0], solo = !best.size || !sound;
    if (!whole && solo) return null;
    const root = el('div', { className: 'player', tabIndex: 0 }), fix = u => new URL(u, good).href;
    const vid = el('video', { playsInline: true, preload: 'auto', poster: thumb(v.videoId) }), au = el('audio', { preload: 'auto' });
    const want = Math.min(1080, App.set.ytq || 360);          // this server is slow: start low, the viewer may raise it
    let q = [...best.keys()].sort((a, b) => b - a).find(x => x <= want) || [...best.keys()][0], dead = false, fails = 0, idle = 0;
    let on = true, ours = 0, jumped = 0, seen = false, late = 0;  // on: the viewer wants it to play; ours: pauses made here while one half is loading
    const len = () => vid.duration || v.lengthSeconds || 0;
    const msg = el('div', { className: 'msg' }), big = el('button', { type: 'button', className: 'big', ariaLabel: 'Putar' }, ic('play')), spin = el('i', { className: 'spin' });
    const bp = el('button', { type: 'button', ariaLabel: 'Putar atau jeda' }, ic('play')), seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, ariaLabel: 'Posisi video' }), time = el('span', { textContent: '0:00' });
    const bm = el('button', { type: 'button', ariaLabel: 'Bisukan' }, ic('vol')), vol = el('input', { type: 'range', min: 0, max: 100, value: App.set.vol ?? 100, className: 'v', ariaLabel: 'Volume' });
    const sel = el('select', { ariaLabel: 'Kualitas video' }, ...[...best.keys()].sort((a, b) => b - a).map(k => el('option', { value: k, textContent: k + 'p', selected: k === q })));
    const bf = el('button', { type: 'button', ariaLabel: 'Layar penuh' }, ic('full'));
    root.append(vid, au, msg, el('div', { className: 'ctl' }, bp, seek, time, bm, vol, best.size ? sel : null, bf));

    const out = solo ? vid : au, ok = m => m.readyState >= 3 || m.ended;
    out.volume = vol.value / 100;
    const face = x => { if (msg.firstChild !== x || msg.childElementCount > (x ? 1 : 0)) msg.replaceChildren(...(x ? [x] : [])); };
    const halt = m => { if (!m.paused) { if (m === vid) ours = Date.now(); m.pause(); } };
    const start = m => m.play().catch(x => { if (x && x.name === 'NotAllowedError' && !dead) { on = false; halt(vid); halt(au); draw(); } });
    const draw = () => { bp.replaceChildren(ic(on ? 'pause' : 'play')); face(!on ? (vid.ended ? null : big) : ok(vid) && (solo || ok(au)) ? null : spin); };
    // Keeps the two halves together: whoever is ready waits for the other. Small drift is caught up by speed, large drift by one jump.
    function tick() {
      if (dead) return; draw();
      if (!on) return;
      if (vid.ended) { on = false; halt(au); return draw(); }
      if (solo) { if (vid.paused && ok(vid)) start(vid); return; }
      if (ok(vid) && ok(au) && !vid.seeking && !au.seeking) {
        const d = au.currentTime - vid.currentTime;
        if (Math.abs(d) > .4 && !au.ended && Date.now() - jumped > 2500) { jumped = Date.now(); au.currentTime = vid.currentTime; return; }
        au.playbackRate = vid.playbackRate * (Math.abs(d) < .05 || Math.abs(d) > .4 ? 1 : d > 0 ? .96 : 1.04);
        if (vid.paused) start(vid); if (au.paused && !au.ended) start(au);
      } else for (const m of [vid, au]) { if (ok(m)) halt(m); else if (m.paused) start(m); }      // phones only load what is told to play
    }
    const src = at => { vid.src = fix(solo ? whole.url : best.get(q).url); if (!solo && !au.getAttribute('src')) au.src = fix(sound.url); if (at) { vid.currentTime = at; if (!solo) au.currentTime = at; } start(vid); if (!solo) start(au); watch(); };
    const watch = () => { clearTimeout(late); late = setTimeout(() => { if (!dead && on && !seen) fall(); }, 14e3); };
    const fall = () => { if (dead) return; stop(); give(vid.currentTime || 0); };
    const toggle = () => { on = !on; if (on) { if (vid.ended) { vid.currentTime = 0; au.currentTime = 0; } start(vid); if (!solo) start(au); } else { halt(vid); halt(au); } draw(); };
    const move = t => { t = Math.max(0, Math.min(len(), t)); vid.currentTime = t; if (!solo) au.currentTime = t; jumped = Date.now(); tick(); };
    vid.addEventListener('pause', () => { if (Date.now() - ours > 400 && !vid.ended && !vid.seeking && !dead) { on = false; halt(au); } draw(); });   // paused from outside: headset, lock screen
    vid.addEventListener('playing', () => { seen = true; clearTimeout(late); });
    for (const m of [vid, au]) for (const t of ['waiting', 'canplay', 'seeked', 'ended', 'playing']) m.addEventListener(t, tick);
    vid.addEventListener('timeupdate', () => { if (!seek.matches(':active')) seek.value = len() ? vid.currentTime / len() * 1000 : 0; time.textContent = clock(vid.currentTime) + ' / ' + clock(len()); });
    const beat = setInterval(tick, 400);
    const broke = () => { if (dead) return; if (fails++ < 1) { const t = vid.currentTime; setTimeout(() => { if (!dead) { au.removeAttribute('src'); src(t); } }, 900); } else fall(); };
    vid.addEventListener('error', () => { if (vid.getAttribute('src')) broke(); }); au.addEventListener('error', () => { if (au.getAttribute('src')) broke(); });
    seek.onchange = () => move(seek.value / 1000 * len()); seek.oninput = () => { time.textContent = clock(seek.value / 1000 * len()) + ' / ' + clock(len()); };
    vol.oninput = () => { out.muted = false; out.volume = vol.value / 100; App.put('vol', +vol.value); bm.replaceChildren(ic(+vol.value ? 'vol' : 'mute')); };
    bm.onclick = () => { out.muted = !out.muted; bm.replaceChildren(ic(out.muted ? 'mute' : 'vol')); };
    sel.onchange = () => { q = +sel.value; App.put('ytq', q); ours = Date.now(); src(vid.currentTime); };
    bp.onclick = big.onclick = toggle; vid.onclick = () => { if (matchMedia('(hover:hover)').matches || !root.classList.contains('idle')) toggle(); };
    bf.onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen ? root.requestFullscreen() : vid.webkitEnterFullscreen && vid.webkitEnterFullscreen();
    const wake = () => { root.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (on) root.classList.add('idle'); }, 2600); };
    for (const t of ['pointermove', 'pointerdown', 'keydown']) root.addEventListener(t, wake);
    root.addEventListener('keydown', e => {
      if (/INPUT|SELECT/.test(e.target.tagName)) return;
      if (e.key === ' ' || e.key === 'k') { if (e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); } } else if (e.key === 'ArrowRight') move(vid.currentTime + 10); else if (e.key === 'ArrowLeft') move(vid.currentTime - 10); else if (e.key === 'f') bf.click(); else if (e.key === 'm') bm.click();
    });
    function stop() { dead = true; clearTimeout(idle); clearTimeout(late); clearInterval(beat); for (const m of [vid, au]) { m.pause(); m.removeAttribute('src'); m.load(); } }
    src(); wake(); draw();
    return { root, stop, pause: () => { on = false; halt(vid); halt(au); draw(); }, vid, au };
  }

  // The list server is down: read YouTube's own page through the relay
  async function viaRelay(url, signal) {
    const d = new DOMParser().parseFromString(await Engine.relay(url, { signal, ms: 30e3 }), 'text/html'), got = new Map();
    for (const a of d.querySelectorAll('a[href*="/watch?v="],a[href*="/shorts/"]')) {
      const id = Engine.ytId(new URL(a.getAttribute('href'), 'https://www.youtube.com').href), t = (a.getAttribute('title') || a.textContent).replace(/\s+/g, ' ').trim(); if (!id) continue;
      const o = got.get(id) || { videoId: id, title: '' }; if (t.length > o.title.length && !/^[\d:.\s]+$/.test(t)) o.title = t.slice(0, 140); got.set(id, o);
    }
    return [...got.values()].filter(x => x.title.length > 3);
  }

  // Draws one YouTube address into `host`; returns {title, stop}
  async function show(host, url, { open, signal }) {
    const u = new URL(url), id = Engine.ytId(url), q = u.searchParams.get('search_query') || u.searchParams.get('q') || '';
    const wrap = el('div', { className: 'yt' }), inp = el('input', { className: 'inp', type: 'search', value: q, placeholder: 'Cari di YouTube', enterKeyHint: 'search', ariaLabel: 'Cari di YouTube' });
    wrap.append(el('form', { className: 'find', onsubmit: e => { e.preventDefault(); if (inp.value.trim()) open('https://www.youtube.com/results?search_query=' + encodeURIComponent(inp.value.trim())); } }, inp, el('button', { className: 'btn hot', type: 'submit', textContent: 'Cari' })));
    host.replaceChildren(wrap);
    if (id) {
      // The video starts right away; title and suggestions follow when the list server answers.
      const seat = el('div'), h1 = el('h1', { textContent: 'Video YouTube' }), by = el('p', { className: 'note' }), side = el('div', { className: 'vids' }), acts = el('div', { className: 'acts', style: 'margin-top:12px' });
      const btn = (i, t, f) => el('button', { type: 'button', className: 'btn', onclick: f }, ic(i), t), live = { title: 'Video YouTube', player: null, stop() { gone = true; live.player?.stop(); }, pause() { live.player?.pause(); } };
      let gone = false, tried = false, turn = 0;
      const info = api('videos/' + id + '?local=true&region=ID', signal).then(v => { v.videoId = id; return v; }); info.catch(() => { });
      const out = () => window.open('https://www.youtube.com/watch?v=' + id, '_blank', 'noopener');
      const use = p => { live.player?.stop(); live.player = p; live.open = !p.vid; seat.replaceChildren(p.root); App.paint(); };      // open: this device talks to YouTube itself
      const bar = clean => acts.replaceChildren(btn(clean ? 'play' : 'shield', clean ? 'Pakai pemutar YouTube' : 'Putar tanpa iklan', () => clean ? normal() : pure()), btn('out', 'Buka di YouTube', out), btn('down', 'Unduh MP4 atau MP3', () => App.getVideo(url)));
      const wall = text => { live.player?.stop(); live.player = null; seat.replaceChildren(el('div', { className: 'player' }, el('div', { className: 'msg' }, el('div', { className: 'why' }, el('p', { textContent: text }), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'btn hot', textContent: 'Buka di YouTube', onclick: out })))))); };
      const normal = () => { turn++; bar(false); use(official(id, live.title, code => { if (gone) return; if (code === 100) wall('Video ini sudah dihapus atau bersifat pribadi.'); else if (tried) wall('Pemilik video ini hanya mengizinkannya diputar di YouTube.'); else { App.toast('Video ini dilarang di luar YouTube. Mencoba jalur tanpa iklan.'); pure(); } })); };
      const pure = async () => {
        const my = ++turn; tried = true; bar(true); live.player?.stop(); live.player = null;
        seat.replaceChildren(el('div', { className: 'player' }, el('div', { className: 'msg' }, el('i', { className: 'spin' }))));
        const back = () => { if (gone || my !== turn) return; App.toast('Server tanpa iklan terlalu lambat. Diputar lewat YouTube.'); normal(); };
        const v = await Promise.race([info.catch(() => null), new Promise(r => setTimeout(r, 12e3, null))]);
        if (gone || my !== turn) return;
        const p = v && player(v, back); if (p) use(p); else back();
      };
      wrap.append(el('div', { className: 'watch' }, el('div', {}, seat, h1, by, acts), side));
      if (App.set.ytads === 'bersih') pure(); else normal();
      live.late = info.then(v => {
        if (gone) return ''; h1.textContent = live.title = v.title || live.title; by.textContent = [v.author, v.viewCount ? views(v.viewCount) + ' tayangan' : ''].filter(Boolean).join(', ');
        side.replaceChildren(...(v.recommendedVideos || []).slice(0, 14).map(x => card(x, open))); return live.title;
      }, () => '');
      return live;
    }
    const m = /^\/(?:channel\/(UC[\w-]{22})|playlist)/.exec(u.pathname);
    const r = await (() => q ? api('search?type=video&region=ID&q=' + encodeURIComponent(q), signal)
      : m && m[1] ? api('channels/' + m[1] + '/videos', signal).then(j => j.videos || [])
        : m && u.searchParams.get('list') ? api('playlists/' + encodeURIComponent(u.searchParams.get('list')), signal).then(j => j.videos || [])
          : u.pathname.length > 1 && /^\/(@|c\/|user\/)/.test(u.pathname) ? api('search?type=video&region=ID&q=' + encodeURIComponent(u.pathname.replace(/^\/(@|c\/|user\/)/, '').split('/')[0]), signal)
            : api('search?type=video&region=ID&sort=views&date=week&q=' + encodeURIComponent('indonesia'), signal).then(a => a.length ? a : api('popular', signal)))().catch(e => { if (signal?.aborted) throw e; return viaRelay(url, signal); });
    const vs = (Array.isArray(r) ? r : []).filter(x => x.videoId);
    if (!vs.length) throw new Engine.LoadError('yt');
    wrap.append(el('div', { className: 'vids' }, ...vs.slice(0, 40).map(x => card(x, open))));
    return { title: q ? q + ' di YouTube' : 'YouTube', stop() { } };
  }
  const is = u => { try { const h = new URL(u).hostname; return /(^|\.)youtube(-nocookie)?\.com$/.test(h) && !/^(music|studio|accounts)\./.test(h) || h === 'youtu.be'; } catch { return false; } };
  window.YT = { show, is, api };
})();
