// Amatu Browser · YouTube without ads. Lists, titles and the video itself come from a public Invidious server, so there is
// no advert to show and Google does not see this device. It is a volunteer's machine: one connection gives about 75 KB/s,
// several together about 400 KB/s (2026-12-19). So `feed` fetches small pieces over a few connections, never more than
// AHEAD seconds in advance. Browsers without MediaSource get picture and sound apart: <audio> follows <video>.
// YouTube's own player (with adverts) only starts when the viewer asks for it.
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

  // Behind that one address stand several machines and now and then one of them hangs: it takes 20 seconds to answer 502
  // (2026-12-24). So every answer is tried with two bytes of its video first, and while one is slow the next is asked already.
  const sick = new Map();                  // machine → when it last failed
  const maker = v => { const f = (v.adaptiveFormats || [])[0] || (v.formatStreams || [])[0]; try { return new URL(f.url, good).searchParams.get('issuer') || ''; } catch { return ''; } };
  async function alive(v, sig) {
    const all = v.adaptiveFormats || [], f = all.find(x => x.itag == 134) || all.find(x => /avc1/.test(x.type)) || (v.formatStreams || [])[0]; if (!f) throw new Error('kosong');
    const m = maker(v); if (Date.now() - (sick.get(m) || 0) < 6e4) throw new Error('sakit');
    const r = await fetch(new URL(f.url, good).href, { headers: { Range: 'bytes=0-1' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: sig });
    if (r.status !== 206) { sick.set(m, Date.now()); throw new Error('http ' + r.status); }
    r.body?.cancel().catch(() => { });
  }
  function source(ask, first) {            // → the first description whose video really flows
    return new Promise((ok, no) => {
      const MAX = 5, stop = new AbortController(); let n = 0, live = 0, done = false, tm = 0, last = null;
      const end = (f, x) => { if (done) return; done = true; clearTimeout(tm); clearTimeout(cap); stop.abort(); f(x); };
      const cap = setTimeout(() => end(no, last || new Error('lambat')), 26e3);
      const run = () => {
        clearTimeout(tm); if (done || n >= MAX) return;
        const p = n++ ? ask() : first || ask(), at = Date.now(); let m = ''; live++; tm = setTimeout(run, 3500);
        p.then(async v => { if (!v.liveNow) { m = maker(v); await alive(v, stop.signal); } end(ok, v); }).catch(x => {
          last = x; live--; if (done) { if (m && Date.now() - at > 6000) sick.set(m, Date.now()); return; }
          if (n < MAX) { clearTimeout(tm); tm = setTimeout(run, Math.max(0, Math.min(700, 700 - (Date.now() - at)))); } else if (!live) end(no, x);
        });
      };
      run();
    });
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

  // ---------- the ad-free stream: fragmented MP4 pieces put together in one <video> ----------
  const MS = window.MediaSource || window.ManagedMediaSource, LINES = 5, AHEAD = 60, PIECE = 131072;      // iPhones only have the managed kind
  const canFeed = (...f) => !!MS && f.every(x => x && x.init && x.index && MS.isTypeSupported(x.type));
  const span = s => s.split('-').map(Number);
  function sidx(buf, base) {                // the file's table of contents → [{a, b, t0, t1}]: bytes and seconds of every fragment
    const d = new DataView(buf), v = d.getUint8(8), scale = d.getUint32(16), u64 = o => d.getUint32(o) * 4294967296 + d.getUint32(o + 4);
    let t = v ? u64(20) : d.getUint32(20), a = base + (v ? u64(28) : d.getUint32(24)), o = v ? 36 : 28; const n = d.getUint16(o + 2), out = []; o += 4;
    for (let i = 0; i < n; i++, o += 12) { const size = d.getUint32(o) & 0x7fffffff, len = d.getUint32(o + 4); out.push({ a, b: a + size - 1, t0: t / scale, t1: (t + len) / scale }); a += size; t += len; }
    return out;
  }
  function feed(vid, formats, at, broke) {
    const ms = new MS(), link = URL.createObjectURL(ms); let dead = false, busy = 0;
    const tracks = formats.map(f => ({ f, url: new URL(f.url, good).href, q: [], segs: [], i: 0, off: 0, sb: null, ctl: new AbortController(), redo: false, at: 0 }));
    const end = () => Math.max(...tracks.map(t => t.segs.length ? t.segs[t.segs.length - 1].t1 : 0)), now = () => vid.readyState ? vid.currentTime : at;
    const die = x => { if (!dead) { stop(); broke(x); } };
    async function get(url, a, b, sig) {
      for (let n = 0; ; n++) {
        try {
          const tm = AbortSignal.timeout(15e3), r = await fetch(url, { headers: { Range: `bytes=${a}-${b}` }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.any ? AbortSignal.any([sig, tm]) : sig });
          if (r.status !== 206) throw Object.assign(new Error('http ' + r.status), { hard: r.status === 403 || r.status === 410 || r.status >= 500 && n > 0 });
          const d = await r.arrayBuffer(); if (d.byteLength !== b - a + 1) throw new Error('cut'); return d;
        } catch (x) { if (sig.aborted || dead || x.hard || n >= 3) throw x; await new Promise(r => setTimeout(r, 500 * (n + 1))); }
      }
    }
    const has = (t, a, b = a) => { const r = t.sb.buffered; for (let i = 0; i < r.length; i++) if (r.start(i) <= a && r.end(i) >= b) return true; return false; };
    const whole = (t, s) => s.t1 - s.t0 > .4 && has(t, s.t0 + .15, s.t1 - .15);
    const next = t => { while (t.i < t.segs.length && !t.off && whole(t, t.segs[t.i])) t.i++; return t.segs[t.i]; };
    function grab(t, s) {                   // one more piece of fragment s, put in line before it arrives so the order stays right
      const a = s.a + t.off, b = Math.min(s.b, a + PIECE - 1), p = { buf: null }, ctl = t.ctl; t.q.push(p); busy++;
      if (b >= s.b) { t.i++; t.off = 0; } else t.off += PIECE;
      get(t.url, a, b, ctl.signal).then(d => { p.buf = d; }, x => { if (!ctl.signal.aborted) die(x); }).finally(() => { busy--; pump(); });
    }
    function restart(t) {                   // the viewer jumped: forget what is on its way and begin at the new place
      t.ctl.abort(); t.ctl = new AbortController(); t.q = t.q.filter(p => p.head); t.off = 0; t.at = Date.now();
      const c = now(), k = t.segs.findIndex(s => s.t1 > c + .01); t.i = k < 0 ? t.segs.length : k;
      try { if (ms.readyState === 'open') t.sb.abort(); t.redo = false; } catch { t.redo = true; }
    }
    function tidy(t, gap) {                 // drop what was watched already; memory on phones is small
      const r = t.sb.buffered, c = now() - gap; if (t.sb.updating || !r.length || r.start(0) >= c - 8) return false;
      try { t.sb.remove(0, c); return true; } catch { return false; }
    }
    function push(t) {
      if (!t.sb || t.sb.updating) return; if (t.redo) { try { t.sb.abort(); } catch { } t.redo = false; }
      if (tidy(t, 40) || !t.q.length || !t.q[0].buf) return;
      try { t.sb.appendBuffer(t.q[0].buf); t.q.shift(); } catch (x) { if (x.name === 'QuotaExceededError') tidy(t, 6); else die(x); }
    }
    function pump() {
      if (dead || tracks.some(t => !t.sb)) return; tracks.forEach(push); if (dead) return;
      while (busy < LINES) {
        const [t, s] = tracks.map(t => [t, next(t)]).filter(x => x[1]).sort((a, b) => a[1].t0 - b[1].t0)[0] || [];
        if (!t || s.t0 > now() + AHEAD || t.q.length > 16) break; grab(t, s);
      }
      if (ms.readyState === 'open' && tracks.every(t => !next(t) && !t.q.length && !t.sb.updating)) try { ms.endOfStream(); } catch { }
    }
    const jump = () => { if (dead || tracks.some(t => !t.sb)) return; const c = now(); for (const t of tracks) if (!has(t, c) || (t.segs[t.i] || { t0: 0 }).t0 < c - 12) restart(t); pump(); };
    const beat = setInterval(() => {        // also heals: the browser itself may have thrown pieces away
      if (dead) return; const c = now();
      if (vid.readyState && vid.readyState < 3 && c < end() - .5) for (const t of tracks) if (t.sb && !t.q.length && Date.now() - t.at > 5000 && !has(t, c) && !has(t, c + .3) && (t.segs[t.i]?.t0 ?? 1e9) > c) restart(t);
      pump();
    }, 1000);
    function stop() { dead = true; clearInterval(beat); vid.removeEventListener('seeking', jump); tracks.forEach(t => t.ctl.abort()); URL.revokeObjectURL(link); }
    ms.addEventListener('sourceopen', async () => {
      if (tracks[0].segs.length || dead) return;
      try {
        await Promise.all(tracks.map(async t => {
          const [ia, ib] = span(t.f.init), [xa, xb] = span(t.f.index), d = await get(t.url, 0, xb, t.ctl.signal);
          t.q.push({ buf: d.slice(ia, ib + 1), head: true }); t.segs = sidx(d.slice(xa, xb + 1), xb + 1); if (!t.segs.length) throw new Error('sidx');
        }));
        if (dead) return; ms.duration = end();
        for (const t of tracks) { t.sb = ms.addSourceBuffer(t.f.type); t.i = Math.max(0, t.segs.findIndex(s => s.t1 > at)); t.sb.addEventListener('updateend', pump); }
        vid.addEventListener('seeking', jump); pump();
      } catch (x) { die(x); }
    });
    if (at) vid.addEventListener('loadedmetadata', () => { if (!dead) vid.currentTime = at; }, { once: true });
    vid.disableRemotePlayback = true; vid.src = link;
    return { stop };
  }

  // The ad-free player. `give` runs with the time reached when it cannot go on, so the caller can try again.
  function player(v, give, from = 0) {
    const mp4 = (v.adaptiveFormats || []).filter(f => /^video\/mp4; codecs="avc1/.test(f.type)), best = new Map();
    for (const f of mp4) { const q = parseInt(f.qualityLabel); if (q && q <= 1080 && !best.has(q)) best.set(q, f); }
    const a140 = (v.adaptiveFormats || []).filter(f => f.itag == 140), sound = a140.find(f => !/dubbed|descriptive|drc/i.test(f.url)) || a140[0] || (v.adaptiveFormats || []).find(f => /^audio\/mp4/.test(f.type));
    const mse = best.size > 0 && canFeed(...best.values(), sound), whole = (v.formatStreams || [])[0], solo = mse || !best.size || !sound;      // solo: one element carries picture and sound
    if (!whole && solo && !mse) return null;
    const root = el('div', { className: 'player', tabIndex: 0 }), fix = u => new URL(u, good).href;
    const vid = el('video', { playsInline: true, preload: 'auto', poster: thumb(v.videoId) }), au = el('audio', { preload: 'auto' });
    const want = Math.min(1080, App.set.ytq || (mse && innerWidth > 700 ? 480 : 360));          // the server is modest: start in the middle, the viewer may raise it
    let q = [...best.keys()].sort((a, b) => b - a).find(x => x <= want) || [...best.keys()][0], dead = false, fails = 0, idle = 0;
    let fd = null, on = true, ours = 0, jumped = 0, seen = false, late = 0, dry = 0;  // on: the viewer wants it to play; ours: pauses made here while one half is loading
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
      // too slow for this quality: go one step down by itself instead of stopping again and again
      if (ok(vid) || vid.seeking || document.hidden || !seen) dry = 0; else if (!dry) dry = Date.now(); else if (mse && Date.now() - dry > 9000) { dry = 0; if (lower()) return; }
      if (vid.ended) { on = false; halt(au); return draw(); }
      if (solo) { if (vid.paused && ok(vid)) start(vid); return; }
      if (ok(vid) && ok(au) && !vid.seeking && !au.seeking) {
        const d = au.currentTime - vid.currentTime;
        if (Math.abs(d) > .4 && !au.ended && Date.now() - jumped > 2500) { jumped = Date.now(); au.currentTime = vid.currentTime; return; }
        au.playbackRate = vid.playbackRate * (Math.abs(d) < .05 || Math.abs(d) > .4 ? 1 : d > 0 ? .96 : 1.04);
        if (vid.paused) start(vid); if (au.paused && !au.ended) start(au);
      } else for (const m of [vid, au]) { if (ok(m)) halt(m); else if (m.paused) start(m); }      // phones only load what is told to play
    }
    const lower = () => { const k = [...best.keys()].filter(x => x < q).sort((a, b) => b - a)[0]; if (!k) return false; q = k; sel.value = k; ours = Date.now(); src(vid.currentTime); App.toast('Koneksi lambat. Kualitas diturunkan ke ' + k + 'p.'); return true; };
    const src = (at = 0) => { if (mse) { fd?.stop(); fd = feed(vid, [best.get(q), sound], at, broke); start(vid); return watch(); } vid.src = fix(solo ? whole.url : best.get(q).url); if (!solo && !au.getAttribute('src')) au.src = fix(sound.url); if (at) { vid.currentTime = at; if (!solo) au.currentTime = at; } start(vid); if (!solo) start(au); watch(); };
    const watch = () => { clearTimeout(late); late = setTimeout(() => { if (!dead && on && !seen) fall(); }, mse ? 18e3 : 14e3); };
    const fall = () => { if (dead) return; const t = vid.currentTime || from; stop(); give(t); };
    const toggle = () => { on = !on; if (on) { if (vid.ended) { vid.currentTime = 0; au.currentTime = 0; } start(vid); if (!solo) start(au); } else { halt(vid); halt(au); } draw(); };
    const move = t => { t = Math.max(0, Math.min(len(), t)); vid.currentTime = t; if (!solo) au.currentTime = t; jumped = Date.now(); tick(); };
    vid.addEventListener('pause', () => { if (Date.now() - ours > 400 && !vid.ended && !vid.seeking && !dead) { on = false; halt(au); } draw(); });   // paused from outside: headset, lock screen
    vid.addEventListener('playing', () => { seen = true; clearTimeout(late); });
    for (const m of [vid, au]) for (const t of ['waiting', 'canplay', 'seeked', 'ended', 'playing']) m.addEventListener(t, tick);
    vid.addEventListener('timeupdate', () => { if (!seek.matches(':active')) seek.value = len() ? vid.currentTime / len() * 1000 : 0; time.textContent = clock(vid.currentTime) + ' / ' + clock(len()); });
    const beat = setInterval(tick, 400);
    const broke = () => { if (dead) return; if (fails++ < 1) { const t = vid.currentTime || from; setTimeout(() => { if (!dead) { au.removeAttribute('src'); src(t); } }, 900); } else fall(); };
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
    function stop() { dead = true; clearTimeout(idle); clearTimeout(late); clearInterval(beat); fd?.stop(); for (const m of [vid, au]) { m.pause(); m.removeAttribute('src'); m.load(); } }
    src(from); wake(); draw();
    return { root, stop, pause: () => { on = false; halt(vid); halt(au); draw(); }, vid, au };
  }

  // One video inside another page: only the player, ad-free first
  function box(url) {
    const id = Engine.ytId(url), root = el('div', { className: 'player' }); let p = null, dead = false, turn = 0;
    const ask = () => api('videos/' + id + '?local=true&region=ID').then(v => { v.videoId = id; return v; });
    const use = q => { p?.stop(); p = q; root.replaceChildren(q.root); }, wait = () => { p?.stop(); p = null; root.replaceChildren(el('div', { className: 'msg' }, el('i', { className: 'spin' }))); };
    const b = (t, f, hot) => el('button', { type: 'button', className: 'btn' + (hot ? ' hot' : ''), textContent: t, onclick: f });
    const say = (text, at, ads) => { p?.stop(); p = null; root.replaceChildren(el('div', { className: 'msg' }, el('div', { className: 'why' }, el('p', { textContent: text }), el('div', { className: 'acts' }, b('Coba lagi', () => pure(1, at), !ads), ads ? null : b('Putar dengan iklan', normal), b('Buka di YouTube', () => window.open(url, '_blank', 'noopener'), ads))))); };
    const normal = () => { turn++; use(official(id, '', () => { if (!dead) say('Pemilik video ini tidak mengizinkannya diputar di luar YouTube.', 0, true); })); };
    const pure = async (n = 0, at = 0) => {
      const my = ++turn, stale = () => dead || my !== turn; wait(); const v = await source(ask).catch(() => null); if (stale()) return;
      const q = v && !v.liveNow && player(v, t => { if (stale()) return; if (n < 2) pure(n + 1, t); else say('Server tanpa iklan sedang sibuk.', t); }, at);
      if (q) use(q); else say(v && v.liveNow ? 'Siaran langsung belum bisa diputar tanpa iklan.' : 'Server tanpa iklan belum bisa memutar video ini.', at);
    };
    if (App.set.yt === 'iklan') normal(); else pure();
    return { root, stop() { dead = true; p?.stop(); }, pause() { p?.pause?.(); } };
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
      const ask = () => api('videos/' + id + '?local=true&region=ID', signal).then(v => { v.videoId = id; return v; }), info = ask(); info.catch(() => { });
      const out = () => window.open('https://www.youtube.com/watch?v=' + id, '_blank', 'noopener');
      const use = p => { live.player?.stop(); live.player = p; live.open = !p.vid; seat.replaceChildren(p.root); App.paint(); };      // open: this device talks to YouTube itself
      const bar = clean => acts.replaceChildren(btn(clean ? 'play' : 'shield', clean ? 'Pemutar YouTube (ada iklan)' : 'Putar tanpa iklan', () => clean ? normal() : pure()), btn('out', 'Buka di YouTube', out), btn('down', 'Unduh MP4 atau MP3', () => App.getVideo(url)));
      const wall = text => { live.player?.stop(); live.player = null; seat.replaceChildren(el('div', { className: 'player' }, el('div', { className: 'msg' }, el('div', { className: 'why' }, el('p', { textContent: text }), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'btn hot', textContent: 'Buka di YouTube', onclick: out })))))); };
      const normal = () => { turn++; bar(false); use(official(id, live.title, code => { if (gone) return; if (code === 100) wall('Video ini sudah dihapus atau bersifat pribadi.'); else if (tried) wall('Pemilik video ini hanya mengizinkannya diputar di YouTube.'); else { App.toast('Video ini dilarang di luar YouTube. Mencoba jalur tanpa iklan.'); pure(); } })); };
      // Never falls back to the player with adverts by itself: the viewer decides.
      const stuck = (text, at) => { live.player?.stop(); live.player = null; seat.replaceChildren(el('div', { className: 'player' }, el('div', { className: 'msg' }, el('div', { className: 'why' }, el('p', { textContent: text }), el('div', { className: 'acts' },
        el('button', { type: 'button', className: 'btn hot', textContent: 'Coba lagi', onclick: () => pure(1, at) }), el('button', { type: 'button', className: 'btn', textContent: 'Putar dengan iklan', onclick: () => normal() })))))); };
      const pure = async (n = 0, at = 0) => {      // n: how often it was tried already
        const my = ++turn, stale = () => gone || my !== turn; tried = true; bar(true); live.player?.stop(); live.player = null; live.open = false;
        seat.replaceChildren(el('div', { className: 'player' }, el('div', { className: 'msg' }, el('i', { className: 'spin' })))); App.paint();
        const v = await source(ask, n ? null : info).catch(() => null); if (stale()) return;
        if (v && v.liveNow) return stuck('Siaran langsung belum bisa diputar tanpa iklan.', 0);
        const p = v && player(v, t => { if (stale()) return; if (n < 2) pure(n + 1, t); else stuck('Server tanpa iklan sedang sibuk. Coba lagi sebentar lagi.', t); }, at);
        if (p) use(p); else if (n < 1) pure(n + 1, at); else stuck('Server tanpa iklan belum bisa memutar video ini.', at);
      };
      wrap.append(el('div', { className: 'watch' }, el('div', {}, seat, h1, by, acts), side));
      if (App.set.yt === 'iklan') normal(); else pure();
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
  window.YT = { show, is, api, box, source, _sidx: sidx };
})();
