/* Příprava vlastních videí pro web: náhled, odstranění polohy, zmenšení velkých souborů. */
window.VIDEO = (() => {
  const MAX = 35e6; // víc GitHub na jeden soubor nepřijme (vyzkoušeno: 36 MB ano, 45 MB ne)
  const nase = t => Object.assign(new Error(t), { nase: true }); // chyba s textem pro člověka

  const udalost = (el, jmeno, ms = 20000) => new Promise((ok, ko) => {
    const konec = f => () => { clearTimeout(c); el.removeEventListener(jmeno, a); el.removeEventListener('error', b); f(); };
    const a = konec(ok), b = konec(() => ko(new Error(jmeno))), c = setTimeout(b, ms);
    el.addEventListener(jmeno, a); el.addEventListener('error', b);
  });
  const naCas = async (v, s) => { const u = udalost(v, 'seeked'); v.currentTime = s; await u; };

  // MP4 s obrazem H.264 přehraje každý prohlížeč: vrátí ho beze změny, jen bez údajů o poloze. Jinak null.
  const bezPolohy = async soubor => {
    const b = new Uint8Array(await soubor.arrayBuffer()), dv = new DataView(b.buffer);
    let p = 0, h264 = false, jine = false;
    while (p + 8 <= b.length) {
      let d = dv.getUint32(p);
      const typ = String.fromCharCode(...b.subarray(p + 4, p + 8));
      if (d === 1) d = Number(dv.getBigUint64(p + 8)); else if (d === 0) d = b.length - p;
      if (d < 8) return null;
      if (typ !== 'mdat') {
        const cast = b.subarray(p, p + d), t = new TextDecoder('latin1').decode(cast);
        if (typ === 'moov') { h264 = t.includes('avc1'); jine = /hvc1|hev1|av01|vp09/.test(t); }
        // zápis typu +49.1234+016.5678 přepíše nulami, krabičku "loci" označí jako prázdnou
        for (const m of t.matchAll(/[+-]\d{2}\.\d+[+-]\d{3}\.\d+/g)) for (let i = 0; i < m[0].length; i++) if (/\d/.test(m[0][i])) cast[m.index + i] = 48;
        for (const m of t.matchAll(/loci/g)) cast.set([102, 114, 101, 101], m.index);
      }
      p += d;
    }
    return h264 && !jine ? new Blob([b], { type: 'video/mp4' }) : null;
  };

  // přehraje video a znovu ho nahraje menší; trvá zhruba tak dlouho jako video samo
  let zrus = null;
  // kvalita se řídí délkou: využije skoro celých 35 MB, krátká videa zůstanou ve Full HD
  const zmensi = async (url, delka, prubeh, bity) => {
    const typ = ['video/mp4;codecs=avc1.64002A,mp4a.40.2', 'video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1'].find(x => window.MediaRecorder?.isTypeSupported(x));
    if (!typ) throw nase('je potřeba zmenšit a tento prohlížeč to neumí. Otevřete Správu v prohlížeči Chrome nebo Edge');
    if (bity < 1e6) throw nase('je moc dlouhé, vejdou se asi čtyři minuty. Zkraťte ho, nebo ho nahrajte na YouTube');
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto';
    const nacteno = udalost(v, 'loadeddata'); v.src = url; await nacteno;
    const m = Math.min(1, (bity >= 4e6 ? 1920 : bity >= 2e6 ? 1280 : 960) / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * m / 2) * 2; c.height = Math.round(v.videoHeight * m / 2) * 2;
    const g = c.getContext('2d'), kresli = () => g.drawImage(v, 0, 0, c.width, c.height);
    await naCas(v, 0); kresli();
    // zvuk jde do záznamu, ne do reproduktorů
    const zvuk = new AudioContext(), cil = zvuk.createMediaStreamDestination();
    zvuk.createMediaElementSource(v).connect(cil); v.muted = false;
    const proud = c.captureStream(); cil.stream.getAudioTracks().forEach(s => proud.addTrack(s));
    const rec = new MediaRecorder(proud, { mimeType: typ, videoBitsPerSecond: bity, audioBitsPerSecond: 128000 }), casti = [];
    rec.ondataavailable = e => { if (e.data.size) casti.push(e.data); };
    let bezi = true;
    const dalsi = f => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(f) : requestAnimationFrame(f);
    const snimek = () => { if (!bezi) return; kresli(); prubeh(Math.min(99, Math.round(v.currentTime / delka * 100))); dalsi(snimek); };
    // skrytá karta se zpomalí, proto se počká, až se k ní člověk vrátí
    const viditelnost = () => {
      if (document.hidden) { v.pause(); if (rec.state === 'recording') rec.pause(); }
      else if (!v.ended) { if (rec.state === 'paused') rec.resume(); v.play(); }
    };
    const zamek = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
      await zvuk.resume();
      await new Promise((ok, ko) => {
        zrus = () => ko(nase('jste přestali zmenšovat, na web se nepřidá'));
        v.onended = ok; v.onerror = () => ko(new Error('video'));
        document.addEventListener('visibilitychange', viditelnost);
        rec.start(1000); snimek(); v.play().catch(e => v.ended ? ok() : ko(e)); // velmi krátké video skončí dřív, než se rozběhne
      });
      const hotovo = new Promise(ok => { rec.onstop = ok; }); rec.stop(); await hotovo;
    } finally {
      bezi = false; zrus = null; document.removeEventListener('visibilitychange', viditelnost); v.pause();
      if (rec.state !== 'inactive') rec.stop();
      proud.getTracks().forEach(s => s.stop()); zvuk.close(); zamek?.release();
      v.onended = v.onerror = null; v.removeAttribute('src'); v.load();
    }
    return new Blob(casti, { type: 'video/mp4' });
  };

  const priprav = async (soubor, prubeh) => {
    const v = document.createElement('video'), url = URL.createObjectURL(soubor);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    try {
      const nacteno = udalost(v, 'loadeddata'); v.src = url; await nacteno;
      if (!v.videoWidth) throw new Error('bez obrazu');
      if (!Number.isFinite(v.duration)) await naCas(v, 1e7);
      const delka = Number.isFinite(v.duration) ? v.duration : v.currentTime;
      await naCas(v, Math.min(1, delka / 3));
      const c = document.createElement('canvas'), m = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
      c.width = Math.round(v.videoWidth * m); c.height = Math.round(v.videoHeight * m);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      const mala = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
      let film = soubor.size <= MAX && await bezPolohy(soubor), bity = Math.min(16e6, 31e6 * 8 / delka);
      if (!film) film = await zmensi(url, delka, prubeh, bity);
      // prohlížeč občas zvolený objem překročí, pak se to zkusí ještě jednou úsporněji
      if (film.size > MAX) film = await zmensi(url, delka, prubeh, Math.max(1e6, bity * .85 * 31e6 / film.size));
      if (film.size > MAX) throw nase('je i po zmenšení moc velké. Zkraťte ho, nebo ho nahrajte na YouTube');
      return { film, mala, delka, w: v.videoWidth, h: v.videoHeight };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  };

  return { priprav, nase, prerus: () => zrus?.() };
})();
