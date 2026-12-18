// Amatu Browser · page → A4 PDF. The cleaned page is laid out once more in a hidden frame, drawn in strips, and cut where
// a row of the picture is a single colour, so no line of text is split across two sheets.
(() => {
  'use strict';
  const A4 = [595.28, 841.89], MARGIN = 24, MAX_PAGES = 60;
  let lib;
  const need = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/html2canvas-pro.min.js?v=1'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('lib')); }; document.head.append(s); });
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function write(pages, [W, H], title) {
    const enc = new TextEncoder(), parts = [], off = []; let len = 0;
    const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { off[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
    const hex = s => '<FEFF' + [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
    put('%PDF-1.4\n%\u00e2\u00e3\n');
    obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>'));
    obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => 4 + i * 3 + ' 0 R').join(' ')}]>>`));
    obj(3, () => put(`<</Title${hex(title.slice(0, 120))}/Producer(Amatu Browser)>>`));
    pages.forEach((p, i) => {
      const n = 4 + i * 3, w = W - MARGIN * 2, h = w * p.h / p.w, cmd = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${MARGIN} ${(H - MARGIN - h).toFixed(2)} cm /I Do Q`;
      obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`));
      obj(n + 1, () => put(`<</Length ${cmd.length}>>stream\n${cmd}\nendstream`));
      obj(n + 2, () => { put(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>stream\n`); put(p.jpg); put('\nendstream'); });
    });
    const at = len, n = 4 + pages.length * 3;
    put(`xref\n0 ${n}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${at}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  // the lowest single-coloured row in the last fifth of the sheet
  function cutAt(ctx, w, top, full) {
    const from = Math.floor(full * .8), d = ctx.getImageData(0, top + from, w, full - from).data;
    for (let y = full - from - 1, run = 0; y >= 0; y--) {
      const o = y * w * 4; let same = true;
      for (let x = 4; x < w * 4; x += 8) if (Math.abs(d[o + x] - d[o]) + Math.abs(d[o + x + 1] - d[o + 1]) + Math.abs(d[o + x + 2] - d[o + 2]) > 18) { same = false; break; }
      run = same ? run + 1 : 0; if (run >= 4) return from + y + 2;
    }
    return full;
  }
  const jpeg = c => new Promise((ok, no) => c.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a))) : no(new Error('memori')), 'image/jpeg', .8));

  async function make(html, title, { landscape = false, mobile = false, step = () => { }, signal } = {}) {
    await need();
    const [W, H] = landscape ? [A4[1], A4[0]] : A4, vw = mobile ? 430 : landscape ? 1400 : 1040, scale = mobile ? 2.2 : 1.4;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', Engine.SANDBOX); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:-20000px;top:0;width:${vw}px;height:1200px;border:0;visibility:visible`;
    const halt = () => { if (signal?.aborted) throw new Error('batal'); };
    try {
      await new Promise((ok, no) => { f.onload = ok; setTimeout(() => no(new Error('lambat')), 20e3); f.srcdoc = html.replace(/ loading="lazy"/g, ' crossorigin="anonymous"'); document.body.append(f); });
      const doc = f.contentDocument, im = [...doc.images], t0 = Date.now();
      while (im.some(i => i.getAttribute('src') && !i.complete) && Date.now() - t0 < 12e3) { halt(); step(.02 + .18 * im.filter(i => i.complete).length / im.length, 'Menunggu gambar'); await sleep(150); }
      Engine.mend(doc);
      // a bar that follows the scroll would be printed on every strip
      for (const e of doc.body.querySelectorAll('*')) { const p = f.contentWindow.getComputedStyle(e).position; if (p === 'fixed') e.style.setProperty('display', 'none', 'important'); else if (p === 'sticky') e.style.setProperty('position', 'static', 'important'); }
      const total = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight), px = Math.round(vw * scale), full = Math.floor(px * (H - MARGIN * 2) / (W - MARGIN * 2));
      const strip = Math.max(1, Math.floor(15e6 / px / full)) * full, pages = [];
      let y = 0, cut = false;
      while (y < total - 4) {
        halt(); if (pages.length >= MAX_PAGES) { cut = true; break; }
        step(.2 + .78 * y / total, `Menyusun halaman ${pages.length + 1}`); await sleep(0);
        const hCss = Math.min(Math.ceil(strip / scale), total - y), last = y + hCss >= total;
        const c = await window.html2canvas(doc.body, { useCORS: true, logging: false, backgroundColor: '#ffffff', scale, x: 0, y, width: vw, height: hCss, windowWidth: vw, windowHeight: 1200, scrollX: 0, scrollY: 0, imageTimeout: 8000 });
        const ctx = c.getContext('2d', { willReadFrequently: true }); let top = 0;
        while (c.height - top > 4 && pages.length < MAX_PAGES) {
          const rest = c.height - top; if (rest < full && !last) break;
          const h = rest <= full ? rest : cutAt(ctx, c.width, top, full), p = document.createElement('canvas');
          p.width = c.width; p.height = h; p.getContext('2d').drawImage(c, 0, -top);
          pages.push({ w: p.width, h, jpg: await jpeg(p) }); p.width = 0; top += h;
        }
        c.width = 0;
        if (!top) break;
        y += top / scale;
      }
      if (!pages.length) throw new Error('kosong');
      step(1, 'Selesai');
      return { blob: write(pages, [W, H], title), pages: pages.length, cut };
    } finally { f.remove(); }
  }
  window.PDF = { make, write };
})();
