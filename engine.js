// Amatu Browser · page engine: loads a page through the relay, strips ads and scripts, and returns a locked document.
//
// How a page travels:  this device → r.jina.ai (opens the page in its own Chrome) → cleaned here → <iframe srcdoc>
//                      pictures → images.weserv.nl (shrinks them to WebP)
// The site only ever sees the relay. The document carries a CSP that allows no other address at all, so a picture,
// font or style that was missed below cannot reach the site on its own: it stays empty.
(() => {
  'use strict';
  const RELAY = 'https://r.jina.ai/', PIC = 'https://images.weserv.nl/', PIC2 = 'https://i0.wp.com/';
  const PER_MIN = 20;                      // the relay's limit per IP without a key
  const UA = {
    desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
    mobile: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  };
  // WebKit delivers no events from a frame whose sandbox forbids scripts, so there the CSP alone (script-src 'none') forbids them.
  const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
  const SANDBOX = 'allow-same-origin allow-modals' + (WEBKIT ? ' allow-scripts' : '');
  const CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src https://images.weserv.nl https://wsrv.nl https://i0.wp.com data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'";

  class LoadError extends Error { constructor(code, msg, wait) { super(msg || code); this.code = code; this.wait = wait || 0; } }

  // ---------- relay ----------
  const calls = [];
  const spent = () => { const t = Date.now() - 60e3; while (calls.length && calls[0] < t) calls.shift(); return calls.length; };
  const left = () => (E.key ? 400 : PER_MIN) - spent();
  const waitMs = () => calls.length ? Math.max(1000, calls[0] + 60500 - Date.now()) : 1000;

  // Phone networks cut a connection now and then: a request that fails at once is simply asked again
  async function relay(url, o = {}) {
    const t = Date.now();
    try { return await relay1(url, o); } catch (x) {
      if (x.code !== 'jaringan' || Date.now() - t > 8000 || left() <= 1) throw x;
      await new Promise(r => setTimeout(r, 700)); if (o.signal?.aborted) throw new LoadError('batal');
      return relay1(url, o);
    }
  }
  async function relay1(url, { fmt = 'html', fresh = false, mobile = false, run = 0, signal, ms = 45e3 } = {}) {
    if (left() <= 0) throw new LoadError('penuh', '', waitMs());
    calls.push(Date.now());
    const h = { 'X-Return-Format': fmt, 'X-User-Agent': mobile ? UA.mobile : UA.desktop };      // no X-Locale: it makes many sites answer with their robot wall
    if (fresh) h['X-No-Cache'] = 'true';
    if (run) { h['X-Timeout'] = String(run); h['X-With-Shadow-Dom'] = 'true'; delete h['X-User-Agent']; }      // let the site's own scripts finish first
    if (E.key) h.Authorization = 'Bearer ' + E.key;
    const tm = new AbortController(), t = setTimeout(() => tm.abort(), ms);
    const stop = () => tm.abort();
    if (signal) { if (signal.aborted) tm.abort(); else signal.addEventListener('abort', stop, { once: true }); }
    let r, s;
    try {
      r = await fetch(RELAY + url.replace(/#.*$/, ''), { headers: h, signal: tm.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      s = await r.text();
    } catch {
      if (signal && signal.aborted) throw new LoadError('batal');
      throw new LoadError(tm.signal.aborted ? 'lambat' : navigator.onLine === false ? 'offline' : 'jaringan');
    } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); }
    if (r.status === 429) { while (calls.length < PER_MIN) calls.push(Date.now()); throw new LoadError('penuh', '', (+r.headers.get('retry-after') || 30) * 1000); }
    if (!r.ok || /^\{"data":null,"code":\d+/.test(s)) {
      let m = ''; try { const j = JSON.parse(s); m = j.readableMessage || j.message || ''; } catch { }
      if (r.status === 401 || r.status === 402) throw new LoadError('kunci', m);
      throw new LoadError(/Anonymous access|abuse/i.test(m) ? 'tolak' : /resolve|ENOTFOUND|DNS/i.test(m) ? 'alamat' : 'situs', m.slice(0, 200));
    }
    return s;
  }

  // ---------- addresses ----------
  const abs = (u, base) => { try { const x = new URL(String(u).trim(), base || undefined); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  const isPrivate = h => /^(localhost|.*\.(local|lan|home|internal|localhost|test)|\[.*\]|0\.|10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(h) || !h.includes('.');

  // What was typed: an address or words to look up
  function parse(text) {
    const s = String(text || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return abs(s);
    if (!/\s/.test(s) && /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.(\p{L}{2,}|xn--[a-z0-9]+)(:\d+)?([/?#].*)?$/u.test(s)) return abs('https://' + s);
    if (!/\s/.test(s) && /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(s)) return abs('http://' + s);
    return search(s);
  }
  const ENGINES = {
    yahoo: { n: 'Yahoo Indonesia', u: 'https://id.search.yahoo.com/search?p=' },
    searx: { n: 'SearXNG', u: 'https://searx.ro/search?q=' },
    bing: { n: 'Bing', u: 'https://www.bing.com/search?setlang=id&q=' },
    wiki: { n: 'Wikipedia', u: 'https://id.wikipedia.org/w/index.php?fulltext=1&search=' },
  };
  const search = q => (ENGINES[E.engine] || ENGINES.yahoo).u + encodeURIComponent(q);
  const queryOf = u => { try { const x = new URL(u); return /(^|\.)(searx|bing|google|duckduckgo|search\.yahoo)\./.test(x.hostname) && /^\/(search|html)?\/?$/.test(x.pathname) ? x.searchParams.get('q') || x.searchParams.get('p') || '' : ''; } catch { return ''; } };

  // Links that only pass through a counter: go straight to the page they point at
  function unwrap(u) {
    for (let i = 0; i < 3; i++) {
      let x; try { x = new URL(u); } catch { return u; }
      const h = x.hostname.replace(/^www\./, ''), q = k => x.searchParams.get(k) || '';
      let to = '';
      if (h === 'bing.com' && x.pathname === '/ck/a') {
        const m = /^a1(.+)$/.exec(q('u'));
        if (m) try { to = new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch { }
        if (to.startsWith('/')) to = 'https://www.bing.com' + to;
      } else if (/^google\.[a-z.]+$/.test(h) && x.pathname === '/url') to = q('q') || q('url');
      else if (h === 'duckduckgo.com' && x.pathname.startsWith('/l/')) to = q('uddg');
      else if (/^(l|lm)\.(facebook|instagram|threads)\.com$/.test(h)) to = q('u');
      else if (h === 'youtube.com' && x.pathname === '/redirect') to = q('q');
      else if (/(^|\.)search\.yahoo\.com$/.test(h) && /\/RU=/.test(x.pathname)) { try { to = decodeURIComponent(/\/RU=([^/]+)/.exec(x.pathname)[1]); } catch { } }
      else if (h === 'out.reddit.com') to = q('url');
      to = abs(to); if (!to || to === u) break; u = to;
    }
    try {                                  // tracking tags in the address itself
      const x = new URL(u); let cut = false;
      for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|dclid$|msclkid$|yclid$|igshid$|mc_eid$|_hsenc$|_hsmi$)/i.test(k)) { x.searchParams.delete(k); cut = true; }
      return cut ? x.href : u;
    } catch { return u; }
  }

  // ---------- pictures ----------
  const QUALITY = { hemat: [720, 55], normal: [1280, 74], tajam: [2200, 86] };
  function pic(u, base, max) {
    u = String(u || '').trim();
    if (/^data:image\//i.test(u)) return u;
    u = abs(u, base).replace(/(?:%20)+[\d.]+[wx]$/i, ''); if (!u) return '';      // a srcset size that stuck to the address
    if (u.startsWith(PIC)) return u;
    const [w, q] = QUALITY[E.quality] || QUALITY.normal, p = new URLSearchParams({ url: u, w: String(Math.min(max || w, w)), output: 'webp', q: String(q) });
    if (/\.gif(\?|$)/i.test(u)) p.set('n', '-1');
    return PIC + '?' + p + '&we';
  }
  // A picture that did not load: ask the next picture server. They are separate networks, so a site that refuses one often accepts another.
  function nextPic(src) {
    if (src.startsWith(PIC)) return src.replace('images.weserv.nl', 'wsrv.nl');
    if (!src.startsWith('https://wsrv.nl/')) return '';
    const q = new URL(src).searchParams, u = q.get('url') || ''; if (!/^https?:/.test(u)) return '';
    const x = new URL(u); return x.search ? '' : PIC2 + x.host + x.pathname + '?w=' + (q.get('w') || 1280) + (x.protocol === 'https:' ? '&ssl=1' : '');
  }
  const original = u => PIC + '?' + new URLSearchParams({ url: u });
  const icon = host => PIC + '?' + new URLSearchParams({ url: 'https://www.google.com/s2/favicons?sz=64&domain=' + host, w: '64', output: 'png' });
  function fromSet(v) {                    // best candidate of a srcset: the smallest one that is still sharp
    const list = String(v || '').replace(/(\s[\d.]+[wx]),/g, '$1, ').split(/,\s+/).map(c => c.trim().split(/\s+/)).filter(c => c[0]).map(([u, d]) => ({ u: u.replace(/,$/, ''), n: /^[\d.]+w$/.test(d) ? parseFloat(d) : (parseFloat(d) || 1) * 800 }));
    if (!list.length) return '';
    list.sort((a, b) => a.n - b.n);
    return (list.find(c => c.n >= 1000) || list[list.length - 1]).u;
  }

  // ---------- ads ----------
  let hosts = null;
  const loadHosts = () => hosts ? Promise.resolve(hosts) : fetch('data/ads.txt?v=1').then(r => r.ok ? r.text() : '').then(t => (hosts = new Set(t.split('\n').filter(Boolean)))).catch(() => new Set());
  function isAd(u) {
    if (!hosts || !u) return false;
    let h; try { h = new URL(u).hostname; } catch { return false; }
    for (const p = h.split('.'); p.length > 1; p.shift()) if (hosts.has(p.join('.'))) return true;
    return false;
  }
  const AD_SEL = 'ins.adsbygoogle,amp-ad,amp-embed,[id^="google_ads"],[id^="div-gpt-ad"],[data-ad-slot],[data-ad-client],[data-google-query-id],[id^="taboola-"],.OUTBRAIN,[id^="mgid"],[data-type="_mgwidget"],' +
    '.b_ad,#b_pole .b_adSlug,.result--ad,shreddit-ad-post,[data-testid="ad"],[aria-label="Advertisement" i],[aria-label="Iklan" i]';
  const AD_WORD = /^(?:ads?|adv|advert|adverts|advertisement|advertising|adsense|adslot|adunit|adbox|adbanner|adcontainer|adwrapper|iklan|bannerads?|sponsored|sponsor|promoted)(?:[-_]|$)|[-_](?:ads?|iklan|advert|advertisement|adslot|sponsored)(?:[-_]?\d*)$/i;
  const AD_TEXT = /^(advertisements?|advertising|iklan|close ads?|tutup iklan|ads by .{2,20}|scroll to continue with content|lanjutkan dengan konten|bebas iklan, penuh insight.*)$/i;
  const AD_ALL = /advertisements?|advertising|iklan|close ads?|tutup|bebas|penuh insight|gabung|kompas\.com\+|scroll to continue with content|[,+×x]/gi;
  const NAG_SEL = '#onetrust-consent-sdk,#onetrust-banner-sdk,#CybotCookiebotDialog,#CybotCookiebotDialogBodyUnderlay,.fc-consent-root,#didomi-host,.qc-cmp2-container,#usercentrics-root,#cookie-law-info-bar,.cookie-banner,.cookie-notice,' +
    '#cookie-notice,[id*="cookie-consent" i],[class*="cookie-consent" i],[id*="cookie-banner" i],[class*="cookie-banner" i],[id^="sp_message_container"],.truste_overlay,.truste_box_overlay,#bnp_container,[role="dialog"][aria-label*="cookie" i]';
  const adName = el => {
    const c = (el.getAttribute('class') || '') + ' ' + (el.id || '');
    return c.length > 1 && c.length < 600 && c.split(/\s+/).some(w => AD_WORD.test(w));
  };
  const keep = el => /^(HTML|BODY|HEAD|MAIN|ARTICLE|FORM|INPUT|TABLE|TBODY)$/.test(el.tagName) || el.textContent.length > 700 || !!el.querySelector('main,article,h1');

  function dropAds(doc) {
    let n = 0;
    const kill = el => {
      if (!el.isConnected) return;
      let p = el.parentElement; el.remove(); n++;
      while (p && /^(DIV|ASIDE|SECTION|INS|SPAN|CENTER)$/.test(p.tagName) && !p.childElementCount && !p.textContent.trim()) { const q = p.parentElement; p.remove(); p = q; }
    };
    doc.querySelectorAll('script[src],iframe[src],link[href],img[src]').forEach(el => { if (isAd(abs(el.getAttribute('src') || el.getAttribute('href'), doc._url))) kill(el); });
    doc.querySelectorAll(AD_SEL).forEach(el => { if (!keep(el)) kill(el); });
    doc.querySelectorAll('div[class],div[id],section[class],aside[class],aside[id],span[class],li[class],a[class],ins,figure[class]').forEach(el => { if (el.isConnected && adName(el) && !keep(el)) kill(el); });
    doc.querySelectorAll('a[href]').forEach(a => { if (isAd(abs(a.getAttribute('href'), doc._url))) kill(a); });
    // a box that holds nothing but the word "Advertisement", and the empty frame around it
    const w = doc.createTreeWalker(doc.body, 4), boxes = [];
    while (w.nextNode()) if (w.currentNode.data.length < 60 && AD_TEXT.test(w.currentNode.data.trim())) boxes.push(w.currentNode.parentElement);
    for (let b of boxes) {
      if (!b.isConnected || /^(LI|H[1-6]|BODY|STYLE|SCRIPT|OPTION)$/.test(b.tagName) || b.tagName === 'A' && !/close|tutup/i.test(b.textContent)) continue;
      const empty = x => !x.querySelector('img,video,iframe,form,h1,h2,h3') && !x.textContent.replace(/\s+/g, ' ').replace(AD_ALL, '').trim();
      while (b.parentElement && b.parentElement !== doc.body && empty(b.parentElement)) b = b.parentElement;
      if (empty(b)) kill(b);
    }
    doc.querySelectorAll(NAG_SEL).forEach(el => { if (!keep(el) || /cookie|consent/i.test(el.id + el.className)) el.remove(); });
    return n;
  }

  // ---------- styles ----------
  const cssUrls = (css, base) => css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi, (all, a, b, c) => {
    const u = (a ?? b ?? c ?? '').trim();
    if (!u || u[0] === '#' || /^data:/i.test(u)) return all;
    const p = pic(u, base); return p ? `url("${p.replace(/"/g, '%22')}")` : 'none';
  });
  const tidyCss = (css, base) => cssUrls(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@charset[^;]*;/gi, '').replace(/@import\s*(?:url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)|"[^"]*"|'[^']*')[^;]*;/gi, '').replace(/@font-face\s*\{[^}]*\}/gi, ''), base).replace(/<\/style/gi, '<\\/style');

  const CSS_CACHE = 'amatu-browser-css';
  const kept = new Map();                  // incognito: style sheets live in memory only
  const box = () => E.keep && 'caches' in window ? caches.open(CSS_CACHE).catch(() => null) : Promise.resolve(null);
  async function sheet(url, opt) {         // one style sheet, kept for a day at most so the next page of the site is quick
    const m = kept.get(url); if (m && Date.now() - m.at < 864e5) return m.s;
    const c = await box(), k = 'https://css.amatu.invalid/?u=' + encodeURIComponent(url);
    const hit = c && await c.match(k).catch(() => null);
    if (hit && Date.now() - (+hit.headers.get('x-at') || 0) < 864e5) return hit.text();
    const ask = () => left() <= 4 ? Promise.reject(new LoadError('penuh', '', waitMs())) : relay(url, { ...opt, fmt: 'text', fresh: false, ms: 15e3 });   // 4 = room for pages
    const s = await ask().catch(async x => {
      if (x.code !== 'penuh' || opt.signal?.aborted) return '';
      await new Promise(r => setTimeout(r, Math.min(x.wait, 45e3)));      // the page is readable already; its looks follow
      return opt.signal?.aborted ? '' : ask().catch(() => '');
    });
    if (!s || /^\s*</.test(s) || !s.includes('{')) return '';
    kept.delete(url); kept.set(url, { s, at: Date.now() }); if (kept.size > 40) kept.delete(kept.keys().next().value);
    if (c) c.put(k, new Response(s, { headers: { 'x-at': String(Date.now()) } })).catch(() => { });
    return s;
  }
  const forget = () => (kept.clear(), 'caches' in window) ? caches.delete(CSS_CACHE).catch(() => { }) : Promise.resolve();

  // ---------- the page ----------
  // Long work is cut into slices of about one frame, so taps and scrolling keep working while a big page is prepared.
  let slice = 0;
  const breathe = async signal => {
    if (signal && signal.aborted) throw new LoadError('batal');
    if (performance.now() - slice < 10) return;
    await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
    slice = performance.now();
  };
  const BASE_CSS = '[data-amz-hid]{display:none!important}html,body{overflow:visible!important;position:static!important;height:auto!important}html{overflow-x:auto!important;-webkit-text-size-adjust:100%}body{min-height:100vh}' +
    '[data-aos],.wow,.lazyload,.lazyloading{opacity:1!important;visibility:visible!important;transform:none!important}img{max-width:100%}a,img{-webkit-touch-callout:none}' +
    '.amz-media{display:flex;align-items:center;justify-content:center;gap:10px;box-sizing:border-box;width:100%;max-width:100%;min-height:120px;margin:8px 0;padding:18px;border:1px solid #9aa7b4;border-radius:12px;background:#17222d center/cover no-repeat;color:#fff!important;font:600 15px/1.35 system-ui,sans-serif!important;text-decoration:none!important;cursor:pointer;text-align:center}' +
    '.amz-media span{background:rgba(10,18,26,.82);color:#fff;padding:10px 16px;border-radius:99px}';
  const PLAIN_CSS = 'body{max-width:780px;margin:0 auto;padding:20px 18px 60px;font:17px/1.6 system-ui,sans-serif;color:#17222d;background:#fff}img{height:auto}svg:not([width]){width:1.2em;height:1.2em}a{color:#0a5ea8}body *{position:static!important;float:none!important;transform:none!important;max-width:100%;max-height:none!important}body :not(img,svg,video,svg *){height:auto!important;min-height:0!important}ul{padding:0;margin:10px 0;display:flex;flex-wrap:wrap;gap:4px 14px;list-style:none}li{margin:0}li img{max-width:120px;max-height:80px;vertical-align:middle}article,section{margin:18px 0}';

  const ytId = u => { const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/.exec(u || ''); return m ? m[1] : ''; };

  const IMG = /^\s*(https?:)?\/{0,2}[^\s"'<>{}]+\.(jpe?g|png|webp|avif|gif)([?#\s]|$)/i;
  async function build(html, url, signal) {
    slice = performance.now();
    const doc = new DOMParser().parseFromString(html, 'text/html'); await breathe(signal);
    const b = doc.querySelector('base[href]'); doc._url = (b && abs(b.getAttribute('href'), url)) || url;
    const base = doc._url;
    const found = Play.find(doc, base); await breathe(signal);
    let blocked = E.adblock ? dropAds(doc) : 0; await breathe(signal);
    const title = (doc.querySelector('title')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);

    const sheets = [...doc.querySelectorAll('link[rel~="stylesheet" i][href]')].filter(l => !/\bprint\b/i.test(l.media || '') && !/alternate/i.test(l.rel))
      .map(l => ({ u: abs(l.getAttribute('href'), base), m: l.media && l.media !== 'all' ? l.media : '' })).filter(s => s.u && !/fonts\.googleapis|font-?awesome|use\.typekit/i.test(s.u));

    // embedded players and media become a card; the app plays them when asked
    const card = (el, to, kind, label, poster) => {
      const a = doc.createElement('a'); a.className = 'amz-media'; a.setAttribute('href', to); a.setAttribute('data-amz', kind);
      const s = doc.createElement('span'); s.textContent = label; a.append(s);
      if (poster) a.setAttribute('style', `min-height:220px;background-image:url("${poster.replace(/"/g, '%22')}")`);
      el.replaceWith(a);
    };
    const host = u => new URL(u).hostname.replace(/^www\./, ''), ytPic = y => pic('https://i.ytimg.com/vi/' + y + '/hqdefault.jpg', base);
    const ytCard = (el, y) => card(el, 'https://www.youtube.com/watch?v=' + y, 'yt', 'Putar video YouTube', ytPic(y));
    doc.querySelectorAll('iframe').forEach(f => {
      const g = k => f.getAttribute(k) || '', u = abs(g('src') || g('data-src') || g('data-lazy-src') || g('data-litespeed-src'), base), y = ytId(u);
      const tiny = (g('width') && parseInt(g('width')) < 120 && !/%/.test(g('width'))) || (g('height') && parseInt(g('height')) < 60 && !/%/.test(g('height')));
      if (y) return ytCard(f, y);
      if (!u || isAd(u) || new URL(u).origin === location.origin) return f.remove();
      const p = Play.embed(u);
      if (p) return card(f, u, 'frame', 'Putar dari ' + p.name);
      if (!tiny && (/google\.[^/]+\/maps|openstreetmap/.test(u) || (f.hasAttribute('allowfullscreen') || /autoplay|fullscreen/.test(g('allow'))) && /player|embed|video|stream|live|watch|tv|media|play/i.test(u))) return card(f, u, 'frame', (/maps|openstreetmap/.test(u) ? 'Buka peta dari ' : 'Putar video dari ') + host(u));
      f.remove();
    });
    let lost = null;                       // where a player stood whose file only its script knew
    doc.querySelectorAll('video,audio').forEach(v => {
      const all = [v.getAttribute('src'), v.getAttribute('data-src'), ...[...v.querySelectorAll('source')].map(x => x.getAttribute('src') || x.getAttribute('data-src'))].map(x => x && abs(x, base)).filter(x => x && !/\.mpd(\?|$)/i.test(x));
      const best = x => ({ video: /\.webm/i.test(x) ? 1 : 0, audio: /\.(ogg|oga|opus)/i.test(x) ? 1 : 0, hls: 2 })[Play.kind(x)] ?? 3, u = all.sort((a, b) => best(a) - best(b))[0];
      const po = v.getAttribute('poster');
      if (u) card(v, u, 'media', v.tagName === 'AUDIO' ? 'Putar audio' : 'Putar video', po && pic(po, base)); else if (!lost && v.tagName === 'VIDEO' && found.length) { lost = v; } else v.remove();
    });
    if (found.length && !doc.querySelector('.amz-media') && (lost || found[0].sure)) {
      const f = found[0], at = lost || doc.createElement('div'), po = f.poster && pic(f.poster, base);
      if (!lost) { const h = doc.querySelector('article h1,main h1,h1'), m = h || doc.querySelector('article,main'); if (h) h.after(at); else if (m) m.prepend(at); else doc.body.prepend(at); }
      if (f.y) ytCard(at, f.y); else card(at, f.u, f.k ? 'media' : 'frame', f.k === 'audio' ? 'Putar audio' : 'Putar video', po);
    } else if (lost) lost.remove();
    // The page names the file itself: play that in our own player. The site's frame, or another address of the same video, is the second try.
    const sure = found.filter(f => f.sure), file = sure.find(f => f.k);
    if (file) {
      const site = h => h.split('.').slice(/\.(co|com|net|org|or|go|ac|web|my)\.\w\w$/.test(h) ? -3 : -2).join('.'), here = site(new URL(base).hostname);
      const a = [...doc.querySelectorAll('.amz-media')].find(x => x.getAttribute('href') === file.u) || [...doc.querySelectorAll('.amz-media[data-amz=frame]')].find(x => site(new URL(x.getAttribute('href')).hostname) === here && !/maps/.test(x.getAttribute('href')));
      if (a) {
        const was = a.getAttribute('href'), rest = [...new Set([was, ...sure.map(f => f.u)])].filter(u => u !== file.u && !ytId(u)).slice(0, 3);
        if (was !== file.u) { const po = file.poster && pic(file.poster, base); a.setAttribute('href', file.u); a.setAttribute('data-amz', 'media'); a.firstChild.textContent = file.k === 'audio' ? 'Putar audio' : 'Putar video'; if (po) a.setAttribute('style', `min-height:220px;background-image:url("${po.replace(/"/g, '%22')}")`); }
        if (rest.length) a.setAttribute('data-amz-alt', rest.join('\n'));
      }
    }
    await breathe(signal);

    // the real picture of a lazy page often sits in <noscript>, next to a placeholder only a script would have replaced
    const blank = i => { const v = i.getAttribute('src') || ''; return !v || /^data:|blank|spacer|placeholder|pixel\.|lazy|loading|transparent/i.test(v); };
    doc.querySelectorAll('noscript').forEach(x => {
      const i = x.querySelector('img'); if (!i || blank(i) || x.closest('head') || +i.getAttribute('width') === 1 || +i.getAttribute('height') === 1) return;
      const o = [x.previousElementSibling, x.nextElementSibling].map(e => e && (e.matches('img') ? e : e.querySelector('img'))).find(Boolean);
      if (!o) x.before(i); else if (blank(o) && ![...o.attributes].some(a => /^data-/.test(a.name) && IMG.test(a.value))) { for (const k of ['src', 'srcset']) if (i.getAttribute(k)) o.setAttribute(k, i.getAttribute(k)); }
    });
    doc.querySelectorAll('script,noscript,template,object,embed,applet,frame,frameset,portal,base,meta[http-equiv],link,track').forEach(el => el.remove());

    let n = 0;
    for (const im of doc.querySelectorAll('img')) {
      if (++n % 60 === 0) await breathe(signal);
      const g = k => im.getAttribute(k) || '';
      let u = fromSet(g('data-srcset') || g('data-lazy-srcset')) || g('data-src') || g('data-lazy-src') || g('data-original') || g('data-lazy') || fromSet(g('srcset')) || g('src');
      if (blank({ getAttribute: () => u })) {      // any other attribute that holds a picture address
        const a = [...im.attributes].find(a => /^data-/.test(a.name) && !/^data-amz/.test(a.name) && IMG.test(a.value)); if (a) u = /\s[\d.]+[wx](,|$)/.test(a.value) ? fromSet(a.value) : a.value.trim();
      }
      if (!u) u = fromSet(im.closest('picture')?.querySelector('source')?.getAttribute('srcset') || '');
      const raw = /^data:/i.test(u) ? '' : abs(u, base), small = +g('width') > 0 && +g('width') <= 400 ? +g('width') * 2 : 0;
      for (const k of ['srcset', 'sizes', 'data-src', 'data-srcset', 'data-lazy-src', 'data-lazy-srcset', 'data-original', 'data-lazy', 'crossorigin']) im.removeAttribute(k);
      const p = pic(u, base, small);
      if (p) im.setAttribute('src', p); else im.removeAttribute('src');
      if (raw) im.setAttribute('data-amz-src', raw);
      im.setAttribute('loading', 'lazy'); im.setAttribute('decoding', 'async');
    }
    doc.querySelectorAll('picture > source').forEach(s => s.remove());
    for (const s of doc.querySelectorAll('style')) { s.textContent = tidyCss(s.textContent, base); await breathe(signal); }

    for (const el of doc.querySelectorAll('*')) {
      if (++n % 250 === 0) await breathe(signal);
      for (const a of [...el.attributes]) if (/^on/i.test(a.name) || a.name === 'srcdoc' || a.name === 'ping' || a.name === 'autofocus') el.removeAttribute(a.name);
      const st = el.getAttribute('style'); if (st && /url\(/i.test(st) && !el.classList.contains('amz-media')) el.setAttribute('style', cssUrls(st, base));
      const bg = el.getAttribute('background'); if (bg) el.setAttribute('background', pic(bg, base));
      const db = el.getAttribute('data-bg') || el.getAttribute('data-background-image'); if (db && !/^(#|rgb)/.test(db)) { const p = pic(db.replace(/^url\(["']?|["']?\)$/g, ''), base); if (p) el.style.backgroundImage = `url("${p}")`; }
    }
    for (const a of doc.querySelectorAll('a[href],area[href]')) {
      if (++n % 120 === 0) await breathe(signal);
      const h = a.getAttribute('href').trim(); a.removeAttribute('target');
      if (h[0] === '#') continue;
      const u = abs(h, base);
      if (u) a.setAttribute('href', a.dataset.amz ? u : unwrap(u)); else a.removeAttribute('href');
    }
    doc.querySelectorAll('form').forEach(f => { f.setAttribute('data-amz-action', abs(f.getAttribute('action') || url, base) || url); f.setAttribute('data-amz-method', (f.getAttribute('method') || 'get').toLowerCase()); f.removeAttribute('action'); });
    doc.querySelectorAll('use').forEach(u => { const h = u.getAttribute('href') || u.getAttribute('xlink:href') || ''; if (h && h[0] !== '#') u.remove(); });

    // these three must come first in <head>: nothing may load before the lock is read
    const head = doc.head, first = [];
    const meta = (k, v, c) => { const m = doc.createElement('meta'); m.setAttribute(k, v); m.setAttribute('content', c); first.push(m); };
    meta('http-equiv', 'Content-Security-Policy', CSP); meta('name', 'referrer', 'no-referrer');
    if (!doc.querySelector('meta[name="viewport" i]')) meta('name', 'viewport', 'width=device-width, initial-scale=1');
    head.prepend(...first);
    const w = doc.createTreeWalker(doc.body, 4, n => n.parentNode.localName === 'style' ? 2 : 1); let text = '';
    while (text.length < 4000 && w.nextNode()) text += w.currentNode.data.replace(/\s+/g, ' ');
    return { doc, title, sheets, blocked, text: text.trim() };
  }

  const BOT = /(confirm|prove|verify) (that )?you('re| are) (not )?(an? )?(human|robot|bot)|verify to continue|needs to review the security of your connection|checking if the site connection is secure|blocked by network security|blocked due to a network policy|verify(ing)? (that )?you('re| are) (not a |a )?(bot|human|robot)|not a robot|are you a robot|just a moment\.\.\.|checking your browser|enable javascript and cookies to continue|attention required! \| cloudflare|access (to this page has been )?denied|request (was )?blocked|unusual traffic|complete the (captcha|security check)|pardon our interruption/i;

  // Pictures a site's own script would have revealed (hidden <img> inside an empty, visible box): show them ourselves
  const MEDIA = 'img,svg,video,audio,canvas,picture,input,button,select,textarea,iframe,object,[data-amz],[style*="background"]';
  function mend(d) {
    const w = d.defaultView; if (!w || !d.body) return;
    const show = [], hide = [], H = w.innerHeight, css = (e, p) => w.getComputedStyle(e, p);
    // every box that holds words or a picture, found in one walk from the leaves up
    const full = new WeakSet(), mark = e => { while (e && !full.has(e)) { full.add(e); e = e.parentElement; } };
    const tw = d.createTreeWalker(d.body, 4); while (tw.nextNode()) if (/\S/.test(tw.currentNode.data)) mark(tw.currentNode.parentElement);
    for (const e of d.body.querySelectorAll(MEDIA)) mark(e);
    for (const i of d.images) {
      const p = i.parentElement; if (!p || !i.getAttribute('src') || p.childElementCount > 2) continue;
      const s = css(i); if (s.display !== 'none' && s.opacity !== '0' && s.visibility !== 'hidden') continue;
      if (p.textContent.trim().length > 3) continue;
      const ps = css(p), r = p.getBoundingClientRect(); if (ps.display === 'none' || ps.visibility === 'hidden' || r.width < 60 || r.height < 40 || ps.backgroundImage !== 'none') continue;
      show.push(i);
    }
    // Left behind once ads and scripts are gone: tall empty boxes, and floating boxes whose close button can no longer work.
    const pad = parseFloat(css(d.body).paddingTop);
    const flat = pad > 90 && !w.scrollY && [20, pad / 2, pad - 10].every(y => /^(BODY|HTML)$/.test((d.elementFromPoint(w.innerWidth / 2, y) || d.body).tagName));
    for (const e of d.body.querySelectorAll('[class*="skeleton"],[class*="shimmer"],[class*="animate-pulse"],[class*="ph-item"],[class*="placeholder"]')) if (!full.has(e)) hide.push(e);
    for (const e of d.body.querySelectorAll('div,section,aside,ins,figure')) {
      const h = e.offsetHeight; if (h < 70) continue;
      const empty = !full.has(e), s = css(e);
      if (s.position === 'fixed') { const r = e.getBoundingClientRect(); if (r.top > 100 && h < H * .6 && r.width * h > 8000) hide.push(e); continue; }
      if (!empty || s.position === 'absolute') continue;
      const kids = e.getElementsByTagName('*'); if (kids.length > 200) continue;
      if ([e, ...kids].some(x => css(x).backgroundImage !== 'none' || css(x, '::before').content.length > 6 || css(x, '::before').backgroundImage !== 'none')) continue;
      hide.push(e);
    }
    for (const i of show) i.style.cssText += ';display:block!important;visibility:visible!important;opacity:1!important;width:100%!important;height:100%!important;object-fit:cover';
    for (const e of hide) e.setAttribute('data-amz-hid', '');
    if (flat) d.body.style.setProperty('padding-top', '0', 'important');
  }

  // Some sites send the relay their desktop page even when it asks as a phone. On a phone-wide screen a fixed 1000 px layout is folded into one column here:
  // wide boxes shrink, side-by-side columns stack, rows of links and dead carousels become swipeable.
  const FIT_CSS = `[data-amz-f~=w]{max-width:100%!important;min-width:0!important;box-sizing:border-box!important}
[data-amz-f~=m]{margin-left:0!important;margin-right:0!important}
[data-amz-f~=s]{overflow-x:auto!important;-webkit-overflow-scrolling:touch;scrollbar-width:none;flex-wrap:nowrap!important;justify-content:flex-start!important;max-width:100%!important;min-width:0!important}[data-amz-f~=s]>*{flex-shrink:0!important}[data-amz-f~=s]::-webkit-scrollbar{display:none}
[data-amz-f~=n]{transform:none!important}
[data-amz-f~=f]{flex-wrap:wrap!important;max-width:100%!important;min-width:0!important}
[data-amz-f~=g]{grid-template-columns:minmax(0,1fr)!important;grid-template-areas:none!important;max-width:100%!important}[data-amz-f~=g]>*{grid-column:auto!important;grid-row:auto!important;min-width:0!important}
[data-amz-f~=c]{width:100%!important;max-width:100%!important;min-width:0!important;flex:1 1 100%!important;float:none!important;box-sizing:border-box!important}
[data-amz-f~=p]{left:0!important;right:auto!important;max-width:100%!important}
[data-amz-f~=u]{position:static!important}
[data-amz-f~=t]{display:block!important;overflow-x:auto!important;max-width:100%!important}`;
  async function fit(d) {
    const w = d.defaultView, b = d.body; if (!w || !b) return;
    const run = d._amzFit = {}, V = w.innerWidth, root = d.documentElement, css = e => w.getComputedStyle(e); if (V > 700 || V < 200) return;
    d.querySelectorAll('[data-amz-f]').forEach(e => e.removeAttribute('data-amz-f')); for (const e of [root, b]) e.style.removeProperty('overflow-x');
    for (const e of [root, b]) if (parseFloat(css(e).minWidth) > V || e.offsetWidth > V + 2) { e.style.setProperty('min-width', '0', 'important'); e.style.setProperty('width', 'auto', 'important'); }      // a desktop width set on the page itself
    // a window that floats over the page never makes the page wider, so it has to be measured on its own
    const wide = () => [...b.querySelectorAll('div,section,dialog,aside')].some(e => css(e).position === 'fixed' && e.offsetWidth && [e, ...e.querySelectorAll('div,section,form')].slice(0, 60).some(k => k.offsetWidth > V + 2 && k.getBoundingClientRect().left < V && k.getBoundingClientRect().right > 0));
    if (root.scrollWidth <= V * 1.12 && !wide()) return;          // already made for a phone
    if (!d.getElementById('amz-fit')) { const s = d.createElement('style'); s.id = 'amz-fit'; s.textContent = FIT_CSS; d.head.append(s); }
    const add = (e, f) => { const a = e.getAttribute('data-amz-f') || ''; if (a.split(' ').includes(f)) return false; todo.push([e, f]); return true; };
    const len = new Map(), words = e => {                        // length of the text inside, counted once per element
      let n = len.get(e); if (n !== undefined) return n;
      n = 0; for (let c = e.firstChild; c; c = c.nextSibling) n += c.nodeType === 3 ? (/\S/.test(c.data) ? c.data.length : 0) : c.nodeType === 1 ? words(c) : 0;
      len.set(e, n); return n;
    };
    let todo = [];
    for (let pass = 0; pass < 7; pass++) {
      todo = [];
      const walk = (e, X) => {                                  // X: width this box may use
        for (const c of e.children) {
          const tag = c.tagName; if (/^(STYLE|SCRIPT|TEMPLATE|LINK|META|NOSCRIPT|BR)$/i.test(tag)) continue;
          const r = c.getBoundingClientRect(); if (!r.width && !r.height && !c.childElementCount) continue;
          const s = w.getComputedStyle(c); if (s.display === 'none' || s.visibility === 'hidden') continue;
          const svg = tag.toLowerCase() === 'svg', kids = [...c.children].filter(k => k.offsetWidth > 0 && !/absolute|fixed/.test(w.getComputedStyle(k).position));
          const scrolls = /auto|scroll/.test(s.overflowX) && !(s.position === 'fixed' && r.height > w.innerHeight * .8);      // a full-screen window scrolls down, not sideways
          if (r.width > X + 2) {
            if (/absolute|fixed/.test(s.position)) { add(c, 'p'); if (svg) continue; }
            else if (tag === 'TABLE') { add(c, 't'); continue; }
            else add(c, 'w');
            if (svg || /^(IMG|VIDEO|IFRAME|PICTURE)$/.test(tag)) continue;
          }
          if (r.width <= X + 2 && (parseFloat(s.marginLeft) < -20 && r.left < -4 || parseFloat(s.marginLeft) > X * .3)) add(c, 'm');
          if (scrolls) { if (r.width > X + 2) add(c, 's'); continue; }
          if (/sticky|fixed/.test(s.position) && r.height > 90 && (s.position === 'sticky' || r.top < 100) && r.height < w.innerHeight * .7) add(c, 'u');
          const inner = Math.min(X, c.clientWidth || X);
          if (kids.length > 1) {
            const sizes = kids.map(k => k.getBoundingClientRect()), flex = /flex/.test(s.display) && !/column/.test(s.flexDirection), grid = /grid/.test(s.display);
            const sum = sizes.reduce((a, q) => a + q.width, 0), avg = sum / sizes.length;
            const side = sizes.some((q, i) => { const o = sizes[i - 1]; return i && q.top < o.bottom - 8 && o.top < q.bottom - 8 && (q.left >= o.right - 12 || o.left >= q.right - 12); });
            const far = Math.max(...sizes.map(q => q.right)) - Math.max(0, r.left);
            if (side && far > inner + 6 && (flex || /nowrap/.test(s.whiteSpace)) && !grid) {
              const same = sizes.filter(q => Math.abs(q.width - sizes[0].width) < 3).length;
              if (avg < 170 && (words(c) < 60 * kids.length || kids.length > 3 && sizes.every(q => q.height < 70)) || kids.length > 2 && same >= kids.length - 1 && avg < X) { add(c, 's'); if (s.transform !== 'none') add(c, 'n'); continue; }   // links or cards: swipe
              add(c, 'f'); kids.forEach((k, i) => { if (sizes[i].width > X * .45) add(k, 'c'); });
            } else if (grid && side && (far > inner + 6 || avg < 120 && words(c) > 80 * kids.length)) add(c, 'g');
            else if (side && kids.length < 7 && sizes.some((q, i) => q.width < 150 && q.height > q.width * 1.5 && words(kids[i]) > 30) && sizes.some(q => q.width > X * .4)) { if (flex) add(c, 'f'); kids.forEach(k => add(k, 'c')); }
            else if (side && kids.length < 7) kids.forEach((k, i) => { if (sizes[i].width < 150 && sizes[i].width > 20 && words(k) > 90 && k.childElementCount || sizes[i].width < X * .72 && words(k) > 900) kids.forEach(z => { if (words(z) > 90 || z.querySelector('img')) add(z, 'c'); }), flex && add(c, 'f'); });
          }
          if (c.childElementCount) walk(c, inner);
        }
      };
      walk(b, V);
      if (!todo.length) break;
      for (const [e, f] of todo) e.setAttribute('data-amz-f', ((e.getAttribute('data-amz-f') || '') + ' ' + f).trim());
      await new Promise(r => setTimeout(r)); if (d._amzFit !== run || !d.defaultView) return;      // let taps through between passes
    }
    for (const e of [root, b]) e.style.setProperty('overflow-x', 'clip', 'important');
  }

  // ---------- text mode ----------
  // Without a key the relay hands out HTML as the site sends it, before any script has run: many modern sites are empty then.
  // Its text mode does run the scripts and gives Markdown, with every link and picture. That becomes a simple page here.
  const esc = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function inline(v) {
    const kept = [], put = h => '\u0001' + (kept.push(h) - 1) + '\u0002', to = '\\(\\s*<?((?:[^()\\s]|\\([^()\\s]*\\))*)>?(?:\\s+"[^"]*")?\\s*\\)';
    v = v.replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, (_, c) => put(esc(c))).replace(/`([^`]+)`/g, (_, c) => put('<code>' + esc(c) + '</code>'))
      .replace(new RegExp('!\\[([^\\]]*)\\]' + to, 'g'), (_, a, u) => /^(https?:)?\/\//.test(u) && !/\.svg(\?|$)/i.test(u) ? put(`<img src="${esc(u)}" alt="${esc(a.replace(/^Image \d+:?\s*/, ''))}">`) : '')
      .replace(new RegExp('\\[Video \\d+[^\\]]*\\]' + to, 'g'), (_, u) => {
        const k = ytId(u) ? 'yt' : Play.kind(u) ? 'media' : Play.embed(u) ? 'frame' : '';
        return k ? put(`<a class="amz-media" data-amz="${k}" href="${esc(u)}"><span>Putar video</span></a>`) : '';
      })
      .replace(new RegExp('\\[((?:[^\\[\\]]|\\[[^\\[\\]]*\\])*)\\]' + to, 'g'), (_, a, u) => a.trim() ? put(`<a href="${esc(u)}">`) + a + put('</a>') : '')
      .replace(new RegExp('^([^\\[\\]]*)\\]' + to), (_, a, u) => put(`<a href="${esc(u)}">`) + (a.replace(/\u0001\d+\u0002/g, '').trim() ? a : a + ' Buka') + put('</a>')).replace(/^\s*\[(?=[^\]]*$)/, '');      // a link around a whole card, spread over several lines
    v = esc(v).replace(/\*\*(?=\S)(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(>])[_*](?=\S)(.+?\S|\S)[_*](?=[\s).,;:!?<]|$)/g, '$1<i>$2</i>');
    for (let n = 0; n < 4 && v.includes('\u0001'); n++) v = v.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]);
    return v;
  }
  function fromText(md) {
    const at = md.indexOf('Markdown Content:'), top = at < 0 ? '' : md.slice(0, at), title = (/^Title:\s*(.*)$/m.exec(top) || [])[1] || '', out = [];
    const lines = (at < 0 ? md : md.slice(at + 17)).split('\n'); let para = [], list = [], code = null;
    const flat = h => h.replace(/<(?!img)[^>]*>/g, '').trim();
    const flush = () => {
      if (para.length) { const h = inline(para.join(' ')); if (flat(h)) out.push(`<p>${h}</p>`); para = []; }
      if (list.length) { const li = list.map(inline).filter(flat); if (li.length) out.push(`<ul class="${li.every(x => !/<img/.test(x) && flat(x).length < 40) ? 'row' : li.filter(x => /<img/.test(x)).length * 2 > li.length ? 'grid' : ''}">${li.map(x => `<li>${x}</li>`).join('')}</ul>`); list = []; }
    };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; let m;
      if (/^\s*```/.test(l)) { if (code) { out.push('<pre>' + esc(code.join('\n')) + '</pre>'); code = null; } else { flush(); code = []; } continue; }
      if (code) { code.push(l); continue; }
      if (!l.trim()) { if (para.length) flush(); continue; }
      if ((m = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(l))) { flush(); const h = inline(m[2]); if (flat(h)) out.push(`<h${m[1].length}>${h}</h${m[1].length}>`); continue; }
      if (para.length === 1 && /^(=+|-{3,})\s*$/.test(l)) { const h = l[0] === '=' ? 'h1' : 'h2'; out.push(`<${h}>${inline(para[0])}</${h}>`); para = []; continue; }
      if (/^\s*([-*_]\s*){3,}$/.test(l)) { flush(); out.push('<hr>'); continue; }
      if (/^\s*\|.*\|\s*$/.test(l)) { flush(); const rows = []; for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) if (!/^[\s|:-]+$/.test(lines[i])) rows.push('<tr>' + lines[i].trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => `<td>${inline(c.trim())}</td>`).join('') + '</tr>'); i--; out.push(`<div class="wide"><table>${rows.join('')}</table></div>`); continue; }
      if ((m = /^\s*(?:[*+-]|\d+[.)])\s+(.*)$/.exec(l))) { if (para.length) flush(); if (/^\[[ x]\]/i.test(m[1])) continue; list.push(m[1]); continue; }
      if ((m = /^\s*>\s?(.*)$/.exec(l))) { flush(); const h = inline(m[1]); if (flat(h)) out.push(`<blockquote>${h}</blockquote>`); continue; }
      if (list.length) { if (/^\s{2,}/.test(l)) { list[list.length - 1] += ' ' + l.trim(); continue; } flush(); }
      para.push(l.trim());
    }
    flush();
    return `<!DOCTYPE html><html><head><title>${esc(title)}</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="amz-text">${out.join('\n')}</body></html>`;
  }
  const TEXT_CSS = 'body.amz-text{max-width:820px;margin:0 auto;padding:18px 18px 70px;font:17px/1.6 system-ui,sans-serif;color:#17222d;background:#fff;overflow-wrap:anywhere}.amz-text h1,.amz-text h2,.amz-text h3{line-height:1.25;margin:1.3em 0 .5em}.amz-text a{color:#0a5ea8;text-decoration:none}.amz-text a+a{margin-left:.5em}.amz-text p{margin:.7em 0}' +
    '.amz-text img{display:inline-block;height:auto;max-height:80vh;border-radius:8px;vertical-align:middle}.amz-text ul{padding-left:1.2em}.amz-text ul.row{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:6px 16px}.amz-text ul.grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}' +
    '.amz-text blockquote{margin:.6em 0;padding-left:14px;border-left:3px solid #c9d3dc}.amz-text pre,.amz-text .wide{overflow-x:auto}.amz-text td{border:1px solid #d5dde4;padding:6px 10px}';

  // url → {html, title, blocked, url}. `late` gets the styles that arrive after the page is shown.
  async function load(url, { fresh, mobile, signal, step = () => { } } = {}) {
    const host = new URL(url).hostname;
    if (isPrivate(host)) throw new LoadError('lokal');
    const ads = loadHosts();
    step(.15);
    // The relay keeps one copy per address, made for a desktop: a phone page must be asked for anew. If the site then shows
    // its robot wall, the kept copy is still better than nothing.
    const read = async anew => {
      const raw = await relay(url, { fresh: anew, mobile, signal }); await ads; step(.6);
      const b = await build(raw, url, signal), n = b.text.length;
      const shell = n < 600 && b.doc.images.length < 3;      // only the frame of a page that its scripts would have filled
      b.thin = shell && (n < 200 || /javascript/i.test(b.text));
      b.bad = n < 20 && !b.doc.images.length || b.thin && /javascript/i.test(b.text) ? 'kosong' : n < 1500 && BOT.test(b.title + ' ' + b.text) ? 'bot' : '';
      return b;
    };
    let got = await read(fresh || mobile);
    if (got.bad === 'kosong' || !got.bad && got.thin) {
      step(.4);
      const alt = await relay(url, { fmt: 'markdown', fresh: true, run: 15, signal, ms: 40e3 }).then(t => build(fromText(t), url, signal)).catch(x => { if (x.code === 'batal' || x.code === 'penuh' && got.bad) throw x; return null; });
      if (alt && !(alt.text.length < 1500 && BOT.test(alt.title + ' ' + alt.text)) && alt.text.length + alt.doc.images.length * 150 > Math.max(150, got.text.length * 1.3)) { got = alt; got.asText = true; }
    }
    if (got.bad && (fresh || mobile)) got = await read(false);
    if (got.bad) throw new LoadError(got.bad);
    const { doc, title, sheets, blocked } = got;

    const own = doc.createElement('style'); own.id = 'amz-base'; own.textContent = BASE_CSS + (got.asText ? TEXT_CSS : ''); doc.head.append(own);
    const slots = sheets.slice(0, 9).map(s => { const e = doc.createElement('style'); if (s.m) e.setAttribute('media', s.m); own.before(e); return { ...s, e }; });
    let shown = false, good = !slots.length && doc.querySelectorAll('style').length > 1 ? 1 : 0;   // inline bits alone do not make a layout
    const late = [];
    const jobs = slots.map((s, i) => sheet(s.u, { mobile, signal }).then(t => {
      if (!t) return; good++;
      const css = tidyCss(t, s.u); s.e.textContent = css; s.e.setAttribute('data-amz-css', String(i));
      if (shown) late.forEach(f => f(i, css, s.m));
    }));
    slots.forEach((s, i) => s.e.setAttribute('data-amz-css', String(i)));
    let done = 0; jobs.forEach(j => j.then(() => { done++; if (!shown) step(.6 + .35 * done / jobs.length); }));
    await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 4000))]);
    if (signal && signal.aborted) throw new LoadError('batal');
    const plain = !good && !got.asText;
    if (plain) own.textContent += PLAIN_CSS;
    const html = () => '<!DOCTYPE html>' + doc.documentElement.outerHTML, before = done;
    const out = { url, title: title || host.replace(/^www\./, ''), blocked, plain, html: html(), onStyle: f => late.push(f) };
    shown = true;
    Promise.all(jobs).then(() => { if (good && plain) own.textContent = BASE_CSS; if (before < jobs.length) out.html = html(); if (good && plain) late.forEach(f => f(-1, BASE_CSS)); });
    step(1);
    return out;
  }

  // Search results as plain data: one request, no ads, no tracking links. Some servers hand a relay made-up results, so a
  // list only counts when it really is about the words that were asked for; otherwise the next engine is tried.
  const fits = (list, q) => {
    const w = [...new Set(q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2))]; if (!w.length) return 1;
    return list.filter(r => { const t = (r.t + ' ' + r.p + ' ' + r.u).toLowerCase(); return w.filter(x => t.includes(x)).length * 2 >= w.length; }).length / Math.max(1, list.length);
  };
  async function results(url, opt) {
    const q = queryOf(url), first = Object.values(ENGINES).find(e => url.startsWith(e.u.split('?')[0])) || ENGINES.yahoo;
    const order = [url, ...(url === first.u + encodeURIComponent(q) ? [ENGINES.yahoo, ENGINES.searx, ENGINES.bing].filter(e => e !== first).map(e => e.u + encodeURIComponent(q)) : [])];
    let best = [], score = 0, err = null;
    for (const u of order) {
      let l = [];
      try { l = await resultsOf(u, opt); } catch (x) { if (/batal|offline/.test(x.code) || (x.code === 'penuh' && !best.length)) throw x; err = x; if (x.code === 'penuh') break; }
      const n = l.length ? fits(l, q) : 0;
      if (n > score) { best = l; score = n; best.from = u; }
      if (n >= .4) break;
    }
    if (!best.length && err) throw err;
    best.weak = score > 0 && score < .4;
    return best;
  }
  async function resultsOf(url, opt) {
    let d; const seen = new Set(), yahoo = url.startsWith(ENGINES.yahoo.u.split('?')[0]);
    for (const h of yahoo ? ['id.', 'sg.', 'uk.'] : ['']) {      // Yahoo has short hiccups and the relay would keep repeating that answer: always ask anew
      d = new DOMParser().parseFromString(await relay(yahoo ? url.replace('//id.', '//' + h) : url, yahoo ? { ...opt, fresh: true } : opt), 'text/html');
      if (!yahoo || d.querySelector('div.algo')) break;
    }
    const list = [...d.querySelectorAll('div.algo,li.b_algo,article.result')].map(l => {
      const a = l.querySelector('h2 a[href],h3 a[href],.compTitle a[href]'), h = l.querySelector('h2,h3'), p = l.querySelector('.compText,p.content,.b_caption p,[class*="b_lineclamp"],.b_paractl,.b_algoSlug');
      if (!a || !h) return null;
      if (l.matches('.algo')) h.querySelectorAll('span.d-ib.p-abs,span.ls-n').forEach(x => x.remove());      // Yahoo puts the address inside the title
      p?.querySelectorAll('.news_dt,.algoSlug_icon').forEach(x => x.remove());
      return { t: h.textContent.replace(/\s+/g, ' ').trim(), u: unwrap(abs(a.getAttribute('href'), url)), p: (p?.textContent || '').replace(/^\s*WEB\s*/, '').replace(/\s+/g, ' ').replace(/Baca selengkapnya\s*$/, '').replace(/^\s*·\s*/, '').trim().slice(0, 260) };
    }).filter(r => r && r.t && r.u && !isAd(r.u) && !/\/\/(r|rd)\.search\.yahoo|yahoo\.com\/cbclk/.test(r.u) && !seen.has(r.u) && seen.add(r.u));
    if (!list.length && BOT.test((d.body?.textContent || '').slice(0, 4000))) throw new LoadError('bot');
    return list;
  }

  const E = window.Engine = {
    keep: false, adblock: true, quality: 'normal', engine: 'yahoo', key: '', ENGINES, SANDBOX, WEBKIT, LoadError,
    load, results, mend, fit, relay, parse, search, queryOf, unwrap, abs, pic, nextPic, original, icon, ytId, isAd, isPrivate, left, forget, loadHosts, _build: build, _fromText: fromText,
  };
})();
