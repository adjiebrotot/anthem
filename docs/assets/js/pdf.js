/* Anthem Madness: a score as a PDF file, made in the reader's browser.

   Runs as a worker, so the page it was asked from (and the music it plays) never stops: score.js posts a job
     { verovio: the toolkit's address, src: the MEI file, full: a full score, print: options build.py counted the
       pages with, name: the file name, footer: the line at the foot of each page }
   and this posts back { step, page, pages, progress: 0..1 } as it goes, then { pdf, pages }, or { error, net }.
   Where a browser will not start a worker, score.js loads this same file into the page and calls AnthemPdf.make.

   Verovio draws the score again at A4 (the options build.py counts the pages with), pdfmake sets each page as vectors
   with the anthem.adjiebrotots.com watermark behind the notes and a footer. The words are real text in an embedded
   font (assets/fonts/pdf/), or outlines the build drew for the scripts it does not hold (<score>.letters.json); both
   come from build/letters.py. Nothing here is loaded before a reader asks for a PDF, and nothing is stored as PDF. */
(function (self) {
  'use strict';
  var PDFMAKE = 'https://cdn.jsdelivr.net/npm/pdfmake@0.2.12/build/pdfmake.min.js';
  var FONTS = '/assets/fonts/pdf/', FILES = ['serif-400', 'serif-700', 'serif-400i', 'music', 'sans-500', 'sans-700'];
  var MM = 72 / 25.4, W = 595.28, H = 841.89;
  // letters.py TEXT: what the embedded font sets as text. Anything else in a word, and the word is drawn as outlines
  var DRAWN = /[^\u0020-\u02ff\u0370-\u0482\u048a-\u052f\u05be\u05d0-\u05f4\u1e00-\u1fff\u2010-\u2027\u2030-\u205e\u20a0-\u20bf\u266d-\u266f\ue551\ueca0-\uecbf\u200b\u200e\u200f\n]/;

  function printOptions(full) {      // build.py print_options()
    var o = { pageWidth: 2100, pageHeight: 2970, scale: full ? 28 : 40, font: 'Leland', footer: 'none', header: 'auto',
      adjustPageHeight: true, svgViewBox: true, svgRemoveXlink: true, pageMarginTop: 80, pageMarginBottom: 140,
      pageMarginLeft: 90, pageMarginRight: 90, spacingSystem: full ? 14 : 10 };
    if (full) { o.condense = 'auto'; o.condenseFirstPage = false; }
    return o;
  }

  /* ------------------------------------------------------------------ what the job needs */
  function net(e) { e = e instanceof Error ? e : new Error(String(e)); e.net = true; return e; }
  function get(url, as) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ': ' + r.status); return r[as](); }).catch(function (e) { throw net(e); });
  }
  function base64(buf) {
    var a = new Uint8Array(buf), s = '';
    for (var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768));
    return btoa(s);
  }
  var inWorker = typeof document === 'undefined';
  function script(url, there) {
    if (there()) return Promise.resolve();
    if (inWorker) {
      try { self.importScripts(url); } catch (e) { return Promise.reject(net(e)); }
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url; s.onload = resolve; s.onerror = function () { s.remove(); reject(net(url + ' did not load')); };
      document.head.appendChild(s);
    });
  }
  function toolkit(url) {
    return script(url, function () { return self.verovio; }).then(function () {
      var m = self.verovio && self.verovio.module;
      if (!m) throw new Error('Verovio did not start');
      if (m._vrvToolkit_constructor) return;       // running already: the page has drawn its score with it
      return new Promise(function (resolve) {
        var prev = m.onRuntimeInitialized;
        m.onRuntimeInitialized = function () { if (prev) prev(); resolve(); };
      });
    });
  }
  function library() {
    if (inWorker && !self.window) {   // pdfmake is written for a page and looks for these two; it draws with neither
      self.window = self;
      self.document = { createElement: function () { return { style: {} }; }, createElementNS: function () { return {}; }, documentElement: { style: {} } };
    }
    return script(PDFMAKE, function () { return self.pdfMake; });
  }

  /* ------------------------------------------------------------------ Verovio's SVG as pdfmake takes it */
  // Verovio's own style sheet (which pdfmake does not read) as attributes: the classes that change how a mark looks
  var LOOK = { tempo: ' font-weight="bold"', reh: ' font-weight="bold"', ending: ' font-weight="bold"', fing: ' font-weight="bold"',
    dir: ' font-style="italic"', dynam: ' font-style="italic"', mNum: ' font-style="italic"', placeholder: ' visibility="hidden"' };
  function unescape(t) {
    return t.replace(/&#x([0-9a-f]+);|&#(\d+);|&(lt|gt|quot|apos|amp);/gi, function (m, hex, dec, name) {
      return name ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name] : String.fromCodePoint(hex ? parseInt(hex, 16) : +dec);
    });
  }
  function hasDrawn(svg) {
    return (svg.match(/<text\b[\s\S]*?<\/text>/g) || []).some(function (t) { return DRAWN.test(unescape(t.replace(/<[^>]*>/g, ''))); });
  }
  function clean(svg, letters) {
    svg = svg.replace(/<style\b[\s\S]*?<\/style>|<desc>[\s\S]*?<\/desc>/g, '').replace(/>\s+</g, '><')
      .replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, function (whole, at, inner) {
        var text = unescape(inner.replace(/<[^>]*>/g, ''));
        if (!DRAWN.test(text)) return whole.replace(/[\u200b\u200e\u200f]/g, '')
          .replace(/<tspan font-size="([\d.]+)px">[ \u00a0]+(?=[^<\s])/g, function (m, em) {   // "♩" + " = 60": pdfmake drops the space
            return '<tspan font-size="' + em + 'px" dx="' + Math.round(em / 4) + '">';
          });
        var size = /font-size="([\d.]+)px"[^>]*>[^<]*[^<\s]/.exec(inner), x = /\bx="([-\d.]+)"/.exec(at), y = /\by="([-\d.]+)"/.exec(at);
        var word = letters && letters[text.replace(/\u200b/g, '').trim()];
        if (!size || !x || !y || !word) throw new Error('no letters for "' + text + '"');
        var k = size[1] / 1000, left = +x[1], anchor = (/text-anchor="(\w+)"/.exec(at + inner) || [])[1];
        if (anchor === 'middle') left -= word[0] * k / 2;
        if (anchor === 'end') left -= word[0] * k;
        return '<path transform="translate(' + left + ',' + y[1] + ') scale(' + k + ')" fill="#000" stroke="none" d="' + word[1] + '"/>';
      });
    var notes = svg.indexOf('</defs>');      // the glyphs above it are filled shapes, everything below has an outline
    return svg.slice(0, notes) + svg.slice(notes)
      .replace(/<g\b[^>]*?\bclass="([^"]*)"/g, function (g, names) {
        return '<g' + names.split(' ').map(function (n) { return LOOK.hasOwnProperty(n) ? LOOK[n] : ''; }).join('');
      })
      .replace(/<(ellipse|path|polygon|polyline|rect)\b(?![^>]*\bstroke=)/g, '<$1 stroke="#000"');
  }

  /* ------------------------------------------------------------------ the pages */
  function layout(pages, job) {
    var foot = /^(.*?)([\w.-]+\.[a-z]{2,}\/\S*)$/.exec(job.footer) || [null, job.footer, ''], url = foot[2] && 'https://' + foot[2];
    var mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><g transform="translate(105,148.5) rotate(-38)">' +
      '<text x="0" y="5.3" text-anchor="middle" font-family="Sans" font-weight="bold" font-size="15" letter-spacing="0.5" fill="#000" fill-opacity="0.07">anthem.adjiebrotots.com</text></g></svg>';
    return {
      pageSize: 'A4', pageMargins: [0, 0, 0, 9.84 * MM],
      info: { title: job.name.replace(/\.pdf$/, ''), author: 'Anthem Madness by adjiebrotot', creator: url || 'anthem.adjiebrotots.com', producer: 'anthem.adjiebrotots.com' },
      defaultStyle: { font: 'Sans', fontSize: 3.2 * MM, color: '#555555' },
      background: function () { return { svg: mark, width: W }; },          // behind the notes, never over one
      footer: function (page, count) {
        return { text: [foot[1], { text: foot[2], link: url || undefined }, ' · page ' + page + ' of ' + count], alignment: 'center' };
      },
      // each page is as tall as its music: from the top of the paper, scaled down if Verovio overfilled it
      content: pages.map(function (svg, i) {
        var box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg), k = Math.min(W / box[1], H / box[2]), w = box[1] * k;
        var node = { svg: svg, width: w, absolutePosition: { x: (W - w) / 2, y: 0 } };
        if (i) node.pageBreak = 'before';
        return node;
      })
    };
  }

  function make(job, tell) {
    var files = Promise.all([get(job.src, 'text')].concat(FILES.map(function (f) { return get(FONTS + f + '.ttf', 'arrayBuffer'); })));
    files.catch(function () {});
    tell({ step: 'load', progress: 0.05 });
    return toolkit(job.verovio).then(library).then(function () { return files; }).then(function (got) {
      var tk = new self.verovio.toolkit(), options = printOptions(job.full), pages = [];
      Object.keys(job.print || {}).forEach(function (k) { options[k] = job.print[k]; });
      tk.setOptions(options);
      if (!tk.loadData(got[0])) throw new Error('the score could not be read');
      var n = tk.getPageCount();
      for (var i = 1; i <= n; i++) {
        tell({ step: 'draw', page: i, pages: n, progress: 0.15 + 0.2 * i / n });
        pages.push(tk.renderToSVG(i));
      }
      if (tk.destroy) tk.destroy();
      var outlines = pages.some(hasDrawn) ? get(job.src.replace(/\.mei\.xml(?=$|\?)/, '.letters.json'), 'json') : null;
      return Promise.resolve(outlines).then(function (letters) {
        var pdf = self.pdfMake, face = function (f, bold, slant) { return { normal: f, bold: bold || f, italics: slant || f, bolditalics: bold || f }; };
        pdf.vfs = {};
        FILES.forEach(function (f, i) { pdf.vfs[f] = base64(got[i + 1]); });
        pdf.fonts = { Times: face('serif-400', 'serif-700', 'serif-400i'), Leland: face('music'), Leipzig: face('music'), Sans: face('sans-500', 'sans-700') };
        var doc = layout(pages.map(function (svg) { return clean(svg, letters); }), job);
        tell({ step: 'write', progress: 0.4 });
        return new Promise(function (resolve, reject) {
          var last = 0;
          try {
            pdf.createPdf(doc).getBuffer(function (b) {
              resolve({ pdf: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), pages: n });
            }, { progressCallback: function (p) { if (p - last > 0.02) { last = p; tell({ step: 'write', progress: 0.4 + 0.6 * p }); } } });
          } catch (e) { reject(e); }
        });
      });
    });
  }

  if (inWorker) {
    self.onmessage = function (ev) {
      make(ev.data, function (m) { self.postMessage(m); }).then(function (out) { self.postMessage(out, [out.pdf]); },
        function (e) { self.postMessage({ error: String(e && e.message || e), net: !!(e && e.net) }); });
    };
  } else self.AnthemPdf = { make: make };
})(self);
