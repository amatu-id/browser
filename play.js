// Amatu Browser · one player for everything that is not YouTube: media files, HLS streams and the official embed players of
// the big sites. Scripts of a page never run in this browser, so a site's own player cannot work; its official embed can.
(() => {
  'use strict';
  const el = (t, p, ...c) => { const e = Object.assign(document.createElement(t), p || {}); e.append(...c.filter(x => x != null && x !== false)); return e; };
  const VIDEO = /\.(mp4|m4v|webm|mov|ogv)$/i, AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i, HLS = /\.m3u8$/i;
  const kind = u => { let p; try { p = new URL(u).pathname; } catch { return ''; } return HLS.test(p) ? 'hls' : VIDEO.test(p) ? 'video' : AUDIO.test(p) ? 'audio' : ''; };
  const enc = encodeURIComponent;

  // address of a page or of an embedded frame → its official player: {src, name, ratio | height}
  function embed(u) {
    let x; try { x = new URL(u); } catch { return null; }
    const h = x.hostname.replace(/^(www|m|web)\./, ''), p = x.pathname, q = k => x.searchParams.get(k) || '';
    const r = (name, src, more) => ({ name, src, ratio: 16 / 9, ...more }); let m;
    if (h === 'player.vimeo.com') return /^\/video\/\d+/.test(p) ? r('Vimeo', u) : null;
    if (h === 'vimeo.com' && (m = /^\/(?:[a-z]+\/[^/]+\/(?:videos?\/)?)?(\d{6,})(?:\/([0-9a-f]{8,}))?\/?$/.exec(p))) return r('Vimeo', `https://player.vimeo.com/video/${m[1]}?dnt=1${m[2] ? '&h=' + m[2] : ''}`);
    if ((h === 'dailymotion.com' && (m = /^\/(?:embed\/)?video\/([a-z0-9]+)/i.exec(p))) || (h === 'dai.ly' && (m = /^\/([a-z0-9]+)/i.exec(p)))) return r('Dailymotion', 'https://geo.dailymotion.com/player.html?video=' + m[1]);
    if (h === 'geo.dailymotion.com') return r('Dailymotion', u);
    if (h === 'tiktok.com' && (m = /\/(?:video|v|embed(?:\/v2)?|player\/v1)\/(\d{8,})/.exec(p))) return r('TikTok', 'https://www.tiktok.com/player/v1/' + m[1], { ratio: 9 / 16 });
    if (h === 'facebook.com') {
      if (/^\/plugins\/(video|post)\.php/.test(p)) return r('Facebook', u);
      if (/^\/reel\/\d+/.test(p)) return r('Facebook', `https://www.facebook.com/plugins/video.php?href=${enc(x.href)}&show_text=false`, { ratio: 9 / 16 });
      if (/\/videos\/(?:[^/]+\/)?\d+/.test(p) || (p.startsWith('/watch') && q('v'))) return r('Facebook', `https://www.facebook.com/plugins/video.php?href=${enc(x.href)}&show_text=false`);
    }
    const par = '&parent=' + location.hostname;
    if (h === 'twitch.tv') {
      if ((m = /^\/videos\/(\d+)/.exec(p))) return r('Twitch', `https://player.twitch.tv/?video=${m[1]}${par}`);
      if ((m = /\/clip\/([\w-]+)/.exec(p))) return r('Twitch', `https://clips.twitch.tv/embed?clip=${m[1]}${par}`);
      if ((m = /^\/([a-z0-9_]{3,25})\/?$/i.exec(p)) && !/^(directory|downloads|jobs|turbo|settings|search|store|prime|subscriptions)$/i.test(m[1])) return r('Twitch', `https://player.twitch.tv/?channel=${m[1]}${par}`);
    }
    if (h === 'clips.twitch.tv' && (m = /^\/(?!embed)([\w-]+)/.exec(p))) return r('Twitch', `https://clips.twitch.tv/embed?clip=${m[1]}${par}`);
    if (h === 'player.twitch.tv') { x.searchParams.delete('parent'); x.searchParams.set('parent', location.hostname); return r('Twitch', x.href); }
    if (/^(x|twitter)\.com$/.test(h) && (m = /^\/[^/]+\/status\/(\d+)/.exec(p))) return r('X', `https://platform.twitter.com/embed/Tweet.html?id=${m[1]}&dnt=true`, { height: 640 });
    if (h === 'open.spotify.com' && (m = /^\/(?:intl-[a-z]+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/(\w+)/.exec(p))) return r('Spotify', `https://open.spotify.com/embed/${m[1]}/${m[2]}`, { height: 352 });
    if (h === 'w.soundcloud.com') return r('SoundCloud', u, { height: 300 });
    if (h === 'soundcloud.com' && /^\/[^/]+\/(sets\/)?[^/]+\/?$/.test(p) && !/^\/(discover|search|you|charts|stream)\b/.test(p)) return r('SoundCloud', 'https://w.soundcloud.com/player/?visual=true&url=' + enc(x.origin + p), { height: 300 });
    if (h === 'streamable.com' && (m = /^\/(?:e\/)?([a-z0-9]{4,8})$/.exec(p))) return r('Streamable', 'https://streamable.com/e/' + m[1]);
    if (h === 'bilibili.com' && (m = /^\/video\/(BV\w+)/.exec(p))) return r('Bilibili', 'https://player.bilibili.com/player.html?autoplay=0&bvid=' + m[1]);
    if (h === 'player.bilibili.com') return r('Bilibili', u);
    if (h === 'ok.ru' && (m = /^\/(?:video|videoembed|live)\/(\d+)/.exec(p))) return r('OK', 'https://ok.ru/videoembed/' + m[1]);
    if (h === 'drive.google.com' && (m = /^\/file\/d\/([\w-]+)/.exec(p))) return r('Google Drive', `https://drive.google.com/file/d/${m[1]}/preview`);
    if (h === 'loom.com' && (m = /^\/(?:share|embed)\/(\w+)/.exec(p))) return r('Loom', 'https://www.loom.com/embed/' + m[1]);
    if (h === 'rumble.com' && p.startsWith('/embed/')) return r('Rumble', u);
    if (h === 'archive.org' && p.startsWith('/embed/')) return r('Internet Archive', u);
    if (/^(fast\.wistia\.(net|com)|players\.brightcove\.net|cdn\.jwplayer\.com|content\.jwplatform\.com|iframe\.(mediadelivery|videodelivery)\.net|embed\.(ted|reddit)\.com|player\.kick\.com|cdn\.iframe\.ly|videopress\.com)$/.test(h)) return r(h, u);
    return null;
  }

  // what a typed or tapped address plays, or null when it is an ordinary page
  function of(u) {
    const k = kind(u); if (k) { let n = ''; try { n = decodeURIComponent(new URL(u).pathname.split('/').pop()); } catch { } return { media: u, kind: k, name: n || 'Media' }; }
    return embed(u);
  }

  let hls = null;                          // only fetched for browsers that cannot play a stream themselves
  const hlsLib = () => window.Hls ? Promise.resolve(window.Hls) : hls || (hls = new Promise((ok, no) => { const s = el('script', { src: 'lib/hls.light.min.js?v=1.7.3', onload: () => ok(window.Hls), onerror: () => { hls = null; s.remove(); no(new Error('hls')); } }); document.head.append(s); }));

  // Can this device reach that server at all? Asked three times, because phone networks drop single connections.
  async function reach(u) {
    let o; try { o = new URL(u).origin; } catch { return true; }
    for (let i = 0; i < 3; i++) {
      if (await fetch(o + '/favicon.ico', { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) }).then(() => true, () => false)) return true;
      await new Promise(r => setTimeout(r, 900));
    }
    return navigator.onLine === false;      // without any internet nothing is blocked
  }
  // The name of a video whose player cannot be reached, so it can be looked for on YouTube
  async function nameOf(item, url) {
    const m = /player\.vimeo\.com\/video\/(\d+)/.exec(item.src || '');
    if (m) try { return JSON.parse(await Engine.relay('https://vimeo.com/api/oembed.json?url=https://vimeo.com/' + m[1], { fmt: 'text', ms: 12e3 })).title || ''; } catch { }
    const t = App.title(); return /^Video /.test(t) || t === url ? '' : t;
  }

  // item: {src} for an embed player or {media, kind, poster} for a file. Never leaves a black box behind: it plays or says why not.
  // `lose` is asked before giving up: true when the caller put another source in its place.
  function box(item, url, lose) {
    const root = el('div', { className: 'player' + (item.kind === 'audio' ? ' sound' : '') }), msg = el('div', { className: 'msg' });
    if (item.height) { root.style.aspectRatio = 'auto'; root.style.height = `min(${item.height}px,72vh)`; } else if (item.ratio && item.ratio < 1) { root.classList.add('tall'); root.style.aspectRatio = String(item.ratio); }
    const out = () => window.open(url || item.src || item.media, '_blank', 'noopener');
    const spin = text => msg.replaceChildren(el('i', { className: 'spin' }), text ? el('p', { textContent: text }) : '');
    const say = (text, again) => msg.replaceChildren(el('div', { className: 'why' }, el('p', { textContent: text }), el('div', { className: 'acts' }, again && el('button', { type: 'button', className: 'btn', textContent: 'Coba lagi', onclick: again }), el('button', { type: 'button', className: 'btn hot', textContent: 'Buka di browser asli', onclick: out }))));
    const barred = async () => {             // the provider blocks the server of this video
      if (lose?.()) return;
      const h = new URL(item.src || item.media).hostname, t = await nameOf(item, url).catch(() => ''); if (dead) return;
      root.querySelector('iframe')?.style.setProperty('visibility', 'hidden');      // a cut-off frame is a white sheet
      msg.replaceChildren(el('div', { className: 'why' }, el('p', { textContent: `Video ini ada di ${h}, yang diblokir operator internet Anda.` }), el('div', { className: 'acts' },
        t && el('button', { type: 'button', className: 'btn hot', textContent: 'Cari di YouTube', onclick: () => App.ytFind(t) }), el('button', { type: 'button', className: 'btn' + (t ? '' : ' hot'), textContent: 'Cara membukanya', onclick: () => App.blocked(url || item.src || item.media, t) }))));
    };
    const low = (text, again) => { say(text, again); msg.firstChild.classList.add('low'); };
    let dead = false, tm = 0;

    if (item.src) {
      const f = el('iframe', { title: item.name || 'Pemutar', allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' });
      if (item.lock) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation');   // a player we do not know: it may not steer this app
      let fine = false, up = false;      // a cut-off frame also reports `load`: show it only once its server has answered
      const clear = () => { up = true; if (!fine) return; clearTimeout(tm); f.style.removeProperty('visibility'); msg.replaceChildren(); }, pass = () => { fine = true; if (up) clear(); };
      f.style.visibility = 'hidden';
      spin('Memuat pemutar'); tm = setTimeout(() => { if (!dead) say('Pemutar ini lama menjawab.', () => { spin(); pass(); f.src = item.src; }); }, 15e3);
      f.addEventListener('load', clear); f.src = item.src; root.append(f, msg);
      // A frame that was cut off or blocked stays empty without any error, so ask the server itself, three times: phone
      // networks drop single connections. Even then only a strip is shown, never instead of the player: the answer can be wrong.
      fetch(new URL('/favicon.ico', item.src), { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) }).then(pass, () => reach(item.src).then(ok => {
        if (dead) return; if (ok && navigator.onLine !== false) { pass(); f.src = item.src; return; }
        clearTimeout(tm); if (navigator.onLine === false) low('Tidak ada koneksi internet.', () => { msg.replaceChildren(); pass(); f.src = item.src; }); else barred();
      }));
      const gone = () => { f.removeEventListener('load', clear); f.src = 'about:blank'; };
      return { root, reload() { if (fine) f.src = item.src; else { spin('Memuat pemutar'); f.src = item.src; reach(item.src).then(ok => { if (dead) return; if (ok) { pass(); f.src = item.src; } else barred(); }); } }, stop() { dead = true; clearTimeout(tm); gone(); }, pause() { } };
    }

    const media = location.protocol === 'https:' ? item.media.replace(/^http:/, 'https:') : item.media, v = el(item.kind === 'audio' ? 'audio' : 'video', { controls: true, playsInline: true, preload: 'metadata' });
    if (item.poster) v.poster = item.poster;
    root.append(v, msg);
    let lib = null, step = -1;
    const native = () => { v.src = media; }, viaLib = async () => {
      const H = await hlsLib(); if (dead) return; if (!H || !H.isSupported()) throw new Error('hls');
      lib = new H({ maxBufferLength: 30, capLevelToPlayerSize: true }); let healed = 0;
      lib.on(H.Events.ERROR, (_, d) => { if (!d.fatal || dead) return; if (d.type === H.ErrorTypes.MEDIA_ERROR && healed++ < 2) lib.recoverMediaError(); else next(); });
      lib.loadSource(media); lib.attachMedia(v);
    };
    const again = () => new Promise(r => setTimeout(r, 900)).then(() => { if (!dead) native(); });      // a dropped connection deserves a second try
    const ways = item.kind !== 'hls' ? [native, again] : v.canPlayType('application/vnd.apple.mpegurl') ? [native, viaLib] : [viaLib];
    const drop = () => { lib?.destroy(); lib = null; clearTimeout(tm); };
    const next = () => {
      drop(); if (dead) return;
      if (++step >= ways.length) { v.removeAttribute('src'); if (lose?.()) return; say('Media ini tidak bisa diputar di sini. Pemiliknya mungkin hanya mengizinkannya di situs asli.', () => { step = -1; next(); }); reach(media).then(ok => { if (!ok && !dead && step >= ways.length) barred(); }); return; }
      spin(); tm = setTimeout(() => { if (!dead && v.readyState < 1) next(); }, 14e3);
      Promise.resolve().then(ways[step]).then(() => v.play()).catch(x => { if (!dead && x && x.message === 'hls') next(); else if (x && x.name === 'NotAllowedError') msg.replaceChildren(); });
    };
    v.addEventListener('error', () => { if (!dead && !lib && v.getAttribute('src')) next(); });
    v.addEventListener('loadedmetadata', () => { clearTimeout(tm); if (v.paused) msg.replaceChildren(); if (v.videoWidth && v.videoHeight > v.videoWidth) { root.classList.add('tall'); root.style.aspectRatio = v.videoWidth + '/' + v.videoHeight; } });
    v.addEventListener('waiting', () => spin()); for (const t of ['playing', 'canplay', 'pause']) v.addEventListener(t, () => { if (v.readyState > 1) msg.replaceChildren(); });
    next();
    return { root, vid: v, stop() { dead = true; drop(); v.pause(); v.removeAttribute('src'); v.load(); }, pause() { v.pause(); } };
  }

  // Videos a page only names in its data or scripts (its own player would have fetched them): best candidates first
  const plain = s => s.replace(/\\u002[fF]/g, '/').replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/&amp;/g, '&');
  function find(doc, base) {
    const list = [], seen = new Set();
    const add = (u, poster, sure) => {
      try { u = new URL(plain(String(u || '')), base).href; } catch { return; }
      if (!/^https?:/.test(u) || seen.has(u) || Engine.isAd(u) || /(^|[/_.-])(ads?|preroll|midroll|vast|vpaid|promo|silent|blank)([/_.-]|$)/i.test(u)) return;
      const y = Engine.ytId(u), k = kind(u), e = !y && !k && embed(u); if (!y && !k && !e) return;
      seen.add(u); list.push({ u, y, k, poster, sure });
    };
    const walk = (o, n) => {
      if (!o || typeof o !== 'object' || n > 6) return;
      if (Array.isArray(o)) { for (const x of o.slice(0, 40)) walk(x, n + 1); return; }
      if (/VideoObject|AudioObject/.test(String(o['@type'] || ''))) { const t = [o.thumbnailUrl].flat()[0]; add(o.contentUrl, t, true); add(o.embedUrl, t, true); }
      for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], n + 1);
    };
    doc.querySelectorAll('script[type="application/ld+json"]').forEach(s => { if (s.textContent.length < 3e5) try { walk(JSON.parse(s.textContent), 0); } catch { } });
    const meta = n => doc.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.getAttribute('content') || '', pic = meta('og:image');
    for (const n of ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream', 'twitter:player', 'og:audio']) add(meta(n), pic, true);
    for (const s of doc.querySelectorAll('script:not([src])')) {
      const t = s.textContent; if (t.length > 1.5e6 || !/\.(m3u8|mp4)/.test(t)) continue;
      let n = 0; for (const m of t.matchAll(/https?:(?:\\?\/|\\u002[fF]){2}[^\s"'<>]{4,600}?\.(?:m3u8|mp4)[^\s"'<>\\]{0,600}/g)) { add(m[0], pic, false); if (++n > 20) break; }
    }
    const rank = x => (x.sure ? 0 : 10) + (x.y ? 0 : x.k === 'hls' ? 2 : x.k ? 1 : 3);
    return list.sort((a, b) => rank(a) - rank(b));
  }

  window.Play = { reach, of, embed, kind, box, find };
})();
