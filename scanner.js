/* Live camera barcode scanner. Reader: zxing-wasm 3.1.9 (MIT), pinned by hash.
   Scanner.open({title, onCode}) shows the camera full screen and calls onCode once. */
(function () {
  const CDN = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/';
  const JS = ['iife/reader/index.js', 'sha384-4bgR7L4gLLFj4JAqkIitb1UdvY6YljSWi2e40joYsNNWINRFTKQuWvMBMVIeFOgh'];
  const WASM = ['reader/zxing_reader.wasm', 'sha384-e1dVFHrX4R8BrSuqYyKC65taezRJ6znlrUR+y30+08/evqUQM6lF441rMNJmrBbu'];
  const OPT = { formats: ['Code128', 'Code39', 'Code93', 'Codabar', 'EAN13', 'EAN8', 'UPCA', 'UPCE', 'ITF14', 'QRCode', 'DataMatrix'], tryHarder: true, tryRotate: true, tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 6 };

  let loading = null;
  function load() {
    return loading = loading || (async () => {
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = CDN + JS[0]; s.integrity = JS[1]; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.append(s); });
      const r = await fetch(CDN + WASM[0], { integrity: WASM[1] }); if (!r.ok) throw Error('reader');
      await ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: await r.arrayBuffer() }, fireImmediately: true });
    })().catch(e => { loading = null; throw e; });
  }

  // The barcode closest to the middle of the picture wins, so a neighbour on the shelf is not picked up.
  async function decode(img) {
    const l = (await ZXingWASM.readBarcodes(img, OPT)).filter(r => r.isValid !== false && r.text && r.text.trim());
    const far = r => { const p = r.position, x = (p.topLeft.x + p.bottomRight.x) / 2 - img.width / 2, y = (p.topLeft.y + p.bottomRight.y) / 2 - img.height / 2; return x * x + y * y; };
    l.sort((a, b) => far(a) - far(b));
    return l.length ? l[0].text.trim() : null;
  }

  const ui = document.createElement('div');
  ui.className = 'cam'; ui.hidden = true; ui.setAttribute('role', 'dialog'); ui.setAttribute('aria-modal', 'true'); ui.setAttribute('aria-label', 'Barcode scanner');
  ui.innerHTML = `<video playsinline muted autoplay></video><div class="aim" aria-hidden="true"></div>
    <div class="camtop"><b></b><button type="button" data-x>Close</button></div>
    <div class="cambot"><p role="status"></p><div class="camrow"><button type="button" data-zoom hidden>Zoom in</button><button type="button" data-light hidden>Light</button><button type="button" data-retry hidden>Try again</button></div>
    <label class="btn" data-photo hidden>Take a photo instead<input type="file" accept="image/*" capture="environment"></label></div>`;
  document.body.append(ui);
  const $ = s => ui.querySelector(s), video = $('video'), say = t => $('p').textContent = t;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  let stream = null, run = 0, job = null, before = null, audio = null;

  function beep() {
    try { navigator.vibrate && navigator.vibrate(70); } catch { }
    try { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 1400; g.gain.value = .12; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .11); } catch { }
  }
  function stop() { run++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
  function close() { stop(); if (ui.hidden) return; ui.hidden = true; job = null; document.body.classList.remove('locked'); if (before && before.isConnected) before.focus(); }
  function hit(code) { const j = job; beep(); close(); j.onCode(code); }

  function trouble(text) { stop(); say(text); $('[data-retry]').hidden = false; $('[data-photo]').hidden = false; $('[data-zoom]').hidden = $('[data-light]').hidden = true; }
  const why = e => e.name === 'NotAllowedError' ? 'The camera is blocked. Allow the camera for this site in your phone settings, then try again.'
    : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No camera was found on this device.'
      : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then try again.' : 'The camera could not start. Try again.';

  async function begin() {
    stop(); const me = run; say('Starting camera…');
    $('[data-retry]').hidden = $('[data-photo]').hidden = $('[data-zoom]').hidden = $('[data-light]').hidden = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return trouble('This browser cannot show the camera here. Open the app in Safari or Chrome.');
    const ready = load(); ready.catch(() => { });
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
    catch (e) { if (me === run) trouble(why(e)); return; }
    if (me !== run) return s.getTracks().forEach(t => t.stop());
    stream = s; video.srcObject = s; try { await video.play(); } catch { }
    const track = s.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {};
    const set = c => track.applyConstraints({ advanced: [c] });
    track.onended = () => { if (me === run) trouble('The camera stopped. Try again.'); };
    if (caps.focusMode && caps.focusMode.includes('continuous')) set({ focusMode: 'continuous' }).catch(() => { });
    const z = $('[data-zoom]'), li = $('[data-light]');
    if (caps.zoom && caps.zoom.max >= 2) {
      let on = localStorage.getItem('stockcount.zoom') === '1';
      const paint = () => { z.textContent = on ? 'Zoom out' : 'Zoom in'; z.setAttribute('aria-pressed', on); set({ zoom: on ? 2 : Math.max(1, caps.zoom.min) }).catch(() => { }); };
      z.hidden = false; paint(); z.onclick = () => { on = !on; try { localStorage.setItem('stockcount.zoom', on ? '1' : '0'); } catch { } paint(); };
    }
    if (caps.torch) { let on = false; li.hidden = false; li.textContent = 'Light on'; li.onclick = () => { on = !on; li.textContent = on ? 'Light off' : 'Light on'; set({ torch: on }).catch(() => { li.hidden = true; }); }; }
    try { await ready; } catch { if (me === run) trouble('The barcode reader did not load. Check your internet connection, then try again.'); return; }
    if (me === run) { say('Point the camera at the barcode'); loop(me); }
  }

  // Two matching reads in a row are needed, which stops a half-seen barcode opening the wrong item.
  async function loop(me) {
    let last = null, miss = 0, n = 0; const t0 = Date.now(); let tipped = false;
    while (me === run) {
      const vw = video.videoWidth, vh = video.videoHeight; let code = null;
      if (vw && video.readyState >= 2) {
        // Only what is visible on screen is read. Every third look uses the whole view.
        const k = Math.max(ui.clientWidth / vw, ui.clientHeight / vh), seenW = Math.min(vw, ui.clientWidth / k), seenH = Math.min(vh, ui.clientHeight / k);
        const sw = seenW, sh = n++ % 3 === 2 ? seenH : Math.min(seenH, seenW * .75), f = Math.min(1, 1600 / Math.max(sw, sh));
        cv.width = Math.round(sw * f); cv.height = Math.round(sh * f);
        cx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
        try { code = await decode(cx.getImageData(0, 0, cv.width, cv.height)); } catch { }
        if (me !== run) return;
      }
      if (code) { miss = 0; if (code === last) return hit(code); last = code; } else if (++miss > 4) last = null;
      if (!tipped && Date.now() - t0 > 8000) { tipped = true; say('Still looking. Hold steady, about a hand’s length away, with good light.'); }
      await new Promise(r => setTimeout(r, code ? 20 : 60));
    }
  }

  async function photo(file) {
    say('Reading barcode…');
    try {
      await load(); const b = await createImageBitmap(file); let code = null;
      for (const size of [1600, 2600, 900]) { const f = Math.min(1, size / Math.max(b.width, b.height)); cv.width = Math.round(b.width * f); cv.height = Math.round(b.height * f); cx.drawImage(b, 0, 0, cv.width, cv.height); if ((code = await decode(cx.getImageData(0, 0, cv.width, cv.height)))) break; }
      if (ui.hidden) return; if (code) return hit(code); say('No barcode found in that photo. Try again, closer and steady.');
    } catch { say('That photo could not be read. Check your connection and try again.'); }
  }

  $('[data-x]').onclick = close; $('[data-retry]').onclick = begin;
  $('input').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) photo(f); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !ui.hidden) close(); });
  addEventListener('hashchange', close); addEventListener('pagehide', close);
  document.addEventListener('visibilitychange', () => { if (ui.hidden) return; if (document.hidden) stop(); else if ($('[data-photo]').hidden) begin(); });

  window.Scanner = {
    open(o) {
      job = o; before = document.activeElement; $('b').textContent = o.title || 'Scan barcode'; ui.hidden = false; document.body.classList.add('locked'); $('[data-x]').focus();
      try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { }
      begin();
    }, close, preload: () => load().catch(() => { })
  };
})();
