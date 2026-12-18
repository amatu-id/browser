// Amatu Browser · YouTube without ads. Lists and streams come from a public Invidious server, which also carries the
// video itself, so neither the ad system nor Google sees this device. YouTube only offers picture and sound apart
// nowadays: <video> plays the picture, <audio> follows it.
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
      const t = AbortSignal.timeout(15e3), r = await fetch(h + '/api/v1/' + path, { signal: signal && AbortSignal.any ? AbortSignal.any([signal, t]) : t, credentials: 'omit' });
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

  function player(v) {
    const mp4 = (v.adaptiveFormats || []).filter(f => /^video\/mp4; codecs="avc1/.test(f.type)), best = new Map();
    for (const f of mp4) { const q = parseInt(f.qualityLabel); if (q && q <= 1080 && !best.has(q)) best.set(q, f); }
    const sound = (v.adaptiveFormats || []).find(f => f.itag == 140) || (v.adaptiveFormats || []).find(f => /^audio\/mp4/.test(f.type));
    const whole = (v.formatStreams || [])[0];
    const root = el('div', { className: 'player', tabIndex: 0 });
    const embed = why => {
      stop(); root.replaceChildren(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + v.videoId + '?autoplay=1&playsinline=1&rel=0', allow: 'autoplay; fullscreen; picture-in-picture', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin', title: v.title || 'YouTube' }));
      App.toast(why);
    };
    const fix = u => new URL(u, good).href;
    if (!whole && (!best.size || !sound)) { const s = () => { }; queueMicrotask(() => embed('Video ini hanya bisa lewat pemutar YouTube, jadi iklan mungkin muncul.')); return { root, stop: s }; }

    const vid = el('video', { playsInline: true, preload: 'auto', poster: thumb(v.videoId) }), au = el('audio', { preload: 'auto' });
    const solo = !best.size || !sound;
    const want = Math.min(1080, (App.set.ytq || (innerWidth < 700 ? 480 : 720)));
    let q = [...best.keys()].sort((a, b) => b - a).find(x => x <= want) || [...best.keys()][0], dead = false, fails = 0, idle = 0;
    const len = () => vid.duration || v.lengthSeconds || 0;
    const msg = el('div', { className: 'msg' }), big = el('button', { type: 'button', className: 'big', ariaLabel: 'Putar' }, ic('play'));
    const bp = el('button', { type: 'button', ariaLabel: 'Putar atau jeda' }, ic('play')), seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, ariaLabel: 'Posisi video' }), time = el('span', { textContent: '0:00' });
    const bm = el('button', { type: 'button', ariaLabel: 'Bisukan' }, ic('vol')), vol = el('input', { type: 'range', min: 0, max: 100, value: App.set.vol ?? 100, className: 'v', ariaLabel: 'Volume' });
    const sel = el('select', { ariaLabel: 'Kualitas video' }, ...[...best.keys()].sort((a, b) => b - a).map(k => el('option', { value: k, textContent: k + 'p', selected: k === q })));
    const bf = el('button', { type: 'button', ariaLabel: 'Layar penuh' }, ic('full'));
    root.append(vid, au, msg, el('div', { className: 'ctl' }, bp, seek, time, bm, vol, best.size ? sel : null, bf));

    const out = solo ? vid : au;
    out.volume = vol.value / 100;
    const line = (on) => { if (solo || dead) return; const d = au.currentTime - vid.currentTime; if (Math.abs(d) > (on ? .12 : .3)) au.currentTime = vid.currentTime; };
    const play = () => { const p = [vid.play()]; if (!solo) { line(true); p.push(au.play()); } return Promise.all(p).then(() => msg.replaceChildren(), () => { if (!dead && vid.paused) msg.replaceChildren(big); }); };
    const src = at => { vid.src = fix(solo ? whole.url : best.get(q).url); if (!solo && !au.src) au.src = fix(sound.url); if (at) vid.currentTime = at; };
    const toggle = () => vid.paused ? play() : (vid.pause(), au.pause());
    vid.addEventListener('pause', () => { if (!vid.seeking) au.pause(); bp.replaceChildren(ic('play')); });
    vid.addEventListener('play', () => bp.replaceChildren(ic('pause')));
    vid.addEventListener('playing', () => { msg.replaceChildren(); if (!solo) { line(true); au.play().catch(() => { }); } });
    vid.addEventListener('waiting', () => au.pause());
    vid.addEventListener('seeking', () => { if (!solo) au.currentTime = vid.currentTime; });
    vid.addEventListener('ratechange', () => { au.playbackRate = vid.playbackRate; });
    vid.addEventListener('timeupdate', () => { line(); if (!seek.matches(':active')) seek.value = len() ? vid.currentTime / len() * 1000 : 0; time.textContent = clock(vid.currentTime) + ' / ' + clock(len()); });
    vid.addEventListener('ended', () => au.pause());
    const broke = () => { if (dead) return; if (fails++ < 2) { const t = vid.currentTime; setTimeout(() => { if (!dead) { au.removeAttribute('src'); src(t); play(); } }, 900); } else embed('Server bebas iklan sedang tidak menjawab. Diputar lewat YouTube, iklan mungkin muncul.'); };
    vid.addEventListener('error', broke); au.addEventListener('error', () => { if (au.getAttribute('src')) broke(); });
    seek.oninput = () => { vid.currentTime = seek.value / 1000 * len(); };
    vol.oninput = () => { out.muted = false; out.volume = vol.value / 100; App.put('vol', +vol.value); bm.replaceChildren(ic(+vol.value ? 'vol' : 'mute')); };
    bm.onclick = () => { out.muted = !out.muted; bm.replaceChildren(ic(out.muted ? 'mute' : 'vol')); };
    sel.onchange = () => { q = +sel.value; App.put('ytq', q); const t = vid.currentTime, on = !vid.paused; src(t); if (on) play(); };
    bp.onclick = big.onclick = toggle; vid.onclick = () => { if (matchMedia('(hover:hover)').matches || !root.classList.contains('idle')) toggle(); };
    bf.onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen ? root.requestFullscreen() : vid.webkitEnterFullscreen && vid.webkitEnterFullscreen();
    const wake = () => { root.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (!vid.paused) root.classList.add('idle'); }, 2600); };
    for (const t of ['pointermove', 'pointerdown', 'keydown']) root.addEventListener(t, wake);
    root.addEventListener('keydown', e => {
      if (/INPUT|SELECT/.test(e.target.tagName)) return;
      if (e.key === ' ' || e.key === 'k') { if (e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); } } else if (e.key === 'ArrowRight') vid.currentTime += 10; else if (e.key === 'ArrowLeft') vid.currentTime -= 10; else if (e.key === 'f') bf.click(); else if (e.key === 'm') bm.click();
    });
    function stop() { dead = true; clearTimeout(idle); for (const m of [vid, au]) { m.pause(); m.removeAttribute('src'); m.load(); } }
    src(); play(); wake();
    return { root, stop, pause: () => { vid.pause(); au.pause(); }, vid, au };
  }

  // Draws one YouTube address into `host`; returns {title, stop}
  async function show(host, url, { open, signal }) {
    const u = new URL(url), id = Engine.ytId(url), q = u.searchParams.get('search_query') || u.searchParams.get('q') || '';
    const wrap = el('div', { className: 'yt' }), inp = el('input', { className: 'inp', type: 'search', value: q, placeholder: 'Cari di YouTube', enterKeyHint: 'search', ariaLabel: 'Cari di YouTube' });
    wrap.append(el('form', { className: 'find', onsubmit: e => { e.preventDefault(); if (inp.value.trim()) open('https://www.youtube.com/results?search_query=' + encodeURIComponent(inp.value.trim())); } }, inp, el('button', { className: 'btn hot', type: 'submit', textContent: 'Cari' })));
    host.replaceChildren(wrap);
    if (id) {
      const v = await api('videos/' + id + '?local=true&region=ID', signal).catch(e => { if (signal?.aborted) throw e; return { videoId: id, title: 'Video YouTube' }; });
      if (signal?.aborted) throw new Engine.LoadError('batal');
      v.videoId = id;
      const p = player(v);
      wrap.append(el('div', { className: 'watch' },
        el('div', {}, p.root, el('h1', { textContent: v.title }), el('p', { className: 'note', textContent: [v.author, v.viewCount ? views(v.viewCount) + ' tayangan' : ''].filter(Boolean).join(', ') }),
          el('div', { className: 'acts', style: 'margin-top:12px' }, el('button', { type: 'button', className: 'btn', onclick: () => App.getVideo(url) }, ic('down'), 'Unduh MP4 atau MP3'))),
        el('div', { className: 'vids' }, ...(v.recommendedVideos || []).slice(0, 14).map(x => card(x, open)))));
      return { title: v.title, stop: p.stop, pause: p.pause, player: p };
    }
    const m = /^\/(?:channel\/(UC[\w-]{22})|playlist)/.exec(u.pathname);
    const r = await (q ? api('search?type=video&region=ID&q=' + encodeURIComponent(q), signal)
      : m && m[1] ? api('channels/' + m[1] + '/videos', signal).then(j => j.videos || [])
        : m && u.searchParams.get('list') ? api('playlists/' + encodeURIComponent(u.searchParams.get('list')), signal).then(j => j.videos || [])
          : u.pathname.length > 1 && /^\/(@|c\/|user\/)/.test(u.pathname) ? api('search?type=video&region=ID&q=' + encodeURIComponent(u.pathname.replace(/^\/(@|c\/|user\/)/, '').split('/')[0]), signal)
            : api('search?type=video&region=ID&sort=views&date=week&q=' + encodeURIComponent('indonesia'), signal).then(a => a.length ? a : api('popular', signal)));
    const vs = (Array.isArray(r) ? r : []).filter(x => x.videoId);
    if (!vs.length) throw new Engine.LoadError('kosong');
    wrap.append(el('div', { className: 'vids' }, ...vs.slice(0, 40).map(x => card(x, open))));
    return { title: q ? q + ' di YouTube' : 'YouTube', stop() { } };
  }
  const is = u => { try { const h = new URL(u).hostname; return /(^|\.)youtube(-nocookie)?\.com$/.test(h) && !/^(music|studio|accounts)\./.test(h) || h === 'youtu.be'; } catch { return false; } };
  window.YT = { show, is, api };
})();
