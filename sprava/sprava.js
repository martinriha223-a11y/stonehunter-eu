/* Správa: přidávání, úpravy a mazání příspěvků s fotkami a videi.
   Každé uložení je jeden zápis do úložiště GitHub, takže se dá vrátit zpět. */
{
  const { MES, MES2, esc, datum, delka, nahled, klic: klicM, zapis, nacti } = window.S;
  const V = window.VIDEO, H = window.HESLO, $ = id => document.getElementById(id);
  const repo = 'martinriha223-a11y/stonehunter-eu'; // kam se ukládá; heslo majitele je přístupový klíč k tomuto úložišti
  const PAMET = 'sprava-eu';
  // zápisy jsou veřejné, proto bez skutečného e-mailu
  const AUTOR = { name: 'Stonehunter', email: '373955376+martinriha223-a11y@users.noreply.github.com' };
  const MISTO = 950e6; // celý web smí mít na GitHub Pages nejvýš 1 GB
  let O = { sekce: [], akce: [] }, klic = '', bezi = false, sekceId = null;
  const jmenoSekce = id => O.sekce.find(s => s.id === id)?.nazev || '';
  let P = null; // rozepsaný příspěvek: { id, puvodni, media: [{ m, nahled, velka, mala, film }], zmena }
  const nahledy = {}; // náhledy právě přidaných fotek, než se objeví na webu

  /* ---------- GitHub ---------- */
  const gh = async (cesta, metoda = 'GET', data) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${cesta}`, {
      method: metoda, cache: 'no-store', body: data && JSON.stringify(data),
      headers: { Authorization: 'Bearer ' + klic, Accept: 'application/vnd.github+json' }
    });
    if (!r.ok) throw Object.assign(new Error('GitHub ' + r.status), { status: r.status });
    return r.json();
  };
  const naB64 = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = ko; r.readAsDataURL(blob); });
  const zB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));
  // větší soubor se nahrává přes XHR, protože umí hlásit průběh
  const nahrajBlob = async (blob, prubeh) => {
    const telo = { content: await naB64(blob), encoding: 'base64' };
    if (blob.size < 3e6) return (await gh('/git/blobs', 'POST', telo)).sha;
    return new Promise((ok, ko) => {
      const x = new XMLHttpRequest(); x.open('POST', `https://api.github.com/repos/${repo}/git/blobs`);
      x.setRequestHeader('Authorization', 'Bearer ' + klic); x.setRequestHeader('Accept', 'application/vnd.github+json');
      x.upload.onprogress = e => prubeh(Math.round(e.loaded / e.total * 100));
      x.onerror = () => ko(new TypeError('spojení'));
      x.onload = () => x.status < 300 ? ok(JSON.parse(x.responseText).sha) : ko(Object.assign(new Error('GitHub ' + x.status), { status: x.status }));
      x.send(JSON.stringify(telo));
    });
  };
  const stavUloziste = async () => {
    const vetev = (await gh('')).default_branch;
    const hlava = (await gh(`/git/ref/heads/${vetev}`)).object.sha;
    const strom = (await gh(`/git/commits/${hlava}`)).tree.sha;
    const obsah = nacti(zB64((await gh(`/contents/data/obsah.js?ref=${hlava}`)).content));
    return { vetev, hlava, strom, obsah };
  };
  // zmena(obsah) upraví čerstvě načtená data; soubory = [{ cesta, blob }], smazat = [cesta]
  const uloz = async (zmena, soubory, smazat, zprava) => {
    const bloby = [], noveB = soubory.reduce((a, s) => a + s.blob.size, 0);
    const vStromu = async strom => (await gh(`/git/trees/${strom}?recursive=1`)).tree;
    if (noveB > 5e6 && (await vStromu((await stavUloziste()).strom)).reduce((a, x) => a + (x.size || 0), noveB) > MISTO)
      throw V.nase('Na webu už není dost místa. Smažte nějaké starší video, nebo nové nahrajte na YouTube a vložte odkaz.');
    for (const [i, s] of soubory.entries()) {
      const kde = `Nahrávám ${i + 1} z ${soubory.length}…`; hlas(kde);
      s.sha ||= await nahrajBlob(s.blob, p => hlas(`${kde} ${p} %`));
      bloby.push({ path: s.cesta, mode: '100644', type: 'blob', sha: s.sha });
    }
    for (let pokus = 0; ; pokus++) {
      const u = await stavUloziste(); zmena(u.obsah);
      // GitHub odmítne smazat soubor, který už neexistuje
      const jsou = smazat.length ? new Set((await vStromu(u.strom)).map(x => x.path)) : new Set();
      const tree = [...bloby, ...smazat.filter(c => jsou.has(c)).map(path => ({ path, mode: '100644', type: 'blob', sha: null })),
        { path: 'data/obsah.js', mode: '100644', type: 'blob', content: zapis(u.obsah) }];
      const strom = await gh('/git/trees', 'POST', { base_tree: u.strom, tree });
      const zap = await gh('/git/commits', 'POST', { message: zprava, tree: strom.sha, parents: [u.hlava], author: AUTOR });
      try { await gh(`/git/refs/heads/${u.vetev}`, 'PATCH', { sha: zap.sha }); O = u.obsah; return; }
      catch (e) { if (e.status !== 422 || pokus > 1) throw e; } // někdo uložil mezitím: načíst znovu
    }
  };

  const chybou = e => e.nase ? e.message : e.status === 401 ? 'Heslo neplatí. Zkontrolujte ho, nebo požádejte správce webu o nové.'
    : e.status === 403 || e.status === 404 ? 'Tohle heslo nemá právo měnit web. Požádejte správce webu o nové.'
    : e instanceof TypeError ? 'Nepodařilo se připojit. Zkontrolujte internet a zkuste to znovu.' : 'Uložení se nepovedlo (' + e.message + '). Zkuste to prosím znovu.';
  const lista = () => { $('ulozeni').hidden = !P; $('lista').hidden = !P && !$('stav').textContent; };
  const hlas = (t, tr = '') => { $('stav').textContent = t; $('stav').className = tr; lista(); };
  const zamkni = (ano, ipole) => {
    bezi = ano; $('soubory').disabled = $('film').disabled = ano; $('uprava').inert = !!(ano && ipole);
    document.querySelectorAll('#prace button:not(#prerusit)').forEach(b => { b.disabled = ano; });
    $('soubory0').disabled = $('film0').disabled = ano;
    if (!ano) { if (P) kresliMedia(); else kresliSeznam(); }
  };

  /* ---------- pomocné ---------- */
  const zmensi = async (bmp, max) => {
    const m = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * m)); c.height = Math.max(1, Math.round(bmp.height * m));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
    const udelej = (typ, q) => new Promise(ok => c.toBlob(ok, typ, q));
    let b = await udelej('image/webp', .84);
    if (b?.type !== 'image/webp') b = await udelej('image/jpeg', .86); // starší Safari
    return { b, w: c.width, h: c.height };
  };
  const hladke = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const slug = s => hladke(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
  const nahoda = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const idVidea = u => {
    const s = (u || '').trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    return s.match(/^(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/)?.[1] || null;
  };
  // neexistující video pozná podle náhradního obrázku širokého 120 bodů; bez spojení se neblokuje
  const jeNaYouTube = id => new Promise(ok => {
    const i = new Image(); setTimeout(() => ok(true), 6000);
    i.onload = () => ok(i.naturalWidth > 120); i.onerror = () => ok(true);
    i.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  });
  // přijme 30. 10. 2026, 10/2026, říjen 2026, 30. října 2026, 2026; vrátí 2026-10-30, 2026-10 nebo 2026
  const ctiDatum = t => {
    const s = t.trim().toLowerCase(), spatne = () => { throw Error('Datum napište třeba 30. 10. 2026, 10/2026 nebo jen 2026.'); };
    if (!s) return '';
    let d, m, r, x;
    if (x = s.match(/^(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4})$/)) [, d, m, r] = x.map(Number);
    else if (x = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)) [, r, m, d] = x.map(Number);
    else if (x = s.match(/^(\d{1,2})\s*[./]\s*(\d{4})$/)) [, m, r] = x.map(Number);
    else if (x = s.match(/^(\d{4})$/)) r = Number(x[1]);
    else if (x = s.match(/^(?:(\d{1,2})\s*\.?\s*)?([^\d\s.]+)\s+(\d{4})$/)) {
      const n = hladke(x[2]), i = [MES, MES2].map(a => a.findIndex(y => hladke(y) === n)).find(i => i >= 0);
      if (i === undefined) spatne(); d = x[1] && Number(x[1]); m = i + 1; r = Number(x[3]);
    } else spatne();
    if (r < 1900 || r > 2100 || (m !== undefined && (m < 1 || m > 12))) spatne();
    if (d !== undefined && (d < 1 || new Date(r, m - 1, d).getDate() !== d)) spatne();
    return [r, m && String(m).padStart(2, '0'), d && String(d).padStart(2, '0')].filter(Boolean).join('-');
  };
  const pisDatum = d => { const [r, m, t] = (d || '').split('-').map(Number); return !r ? '' : !m ? String(r) : t ? `${t}. ${m}. ${r}` : `${m}/${r}`; };
  // nejnovější nahoře; příspěvek bez data se přidá na začátek, při úpravě zůstane na svém místě
  const zarad = (akce, a) => {
    const i = akce.findIndex(x => x.id === a.id), stary = akce[i];
    if (stary && (stary.datum || '') === (a.datum || '')) { akce[i] = a; return; }
    if (stary) akce.splice(i, 1);
    if (!a.datum) { akce.splice(stary ? i : 0, 0, a); return; }
    if (!akce.some(x => x.datum && x.datum >= a.datum)) { akce.unshift(a); return; }
    const pred = akce.findIndex(x => x.datum && x.datum < a.datum);
    akce.splice(pred >= 0 ? pred : akce.findLastIndex(x => x.datum) + 1, 0, a);
  };
  const cesty = m => m.foto ? ['foto/velke/' + m.foto, 'foto/nahled/' + m.foto] : m.film ? ['video/' + m.film, 'foto/video/' + m.film.replace(/\.\w+$/, '.jpg')] : [];
  const obrazek = m => nahledy[klicM(m)] || (m.yt ? nahled(m) : '../' + nahled(m));

  /* ---------- sekce ---------- */
  // nová sekce dostane adresu podle názvu; stejný název se nezaloží podruhé
  const zalozSekci = (o, nazev, id, nazev_en) => {
    const je = o.sekce.find(s => hladke(s.nazev) === hladke(nazev)); if (je) return je.id;
    o.sekce.push({ id, nazev, ...(nazev_en && { nazev_en }) }); return id;
  };
  const idSekce = nazev => { const z = slug(nazev); return !z || z === 'akce' || O.sekce.some(s => s.id === z) ? `${z || 'sekce'}-${nahoda()}` : z; };
  const ukazNovou = () => { $('nova-obal').hidden = $('p-sekce').value !== '+'; };
  const naplnSekce = vyber => {
    $('p-sekce').innerHTML = O.sekce.map(s => `<option value="${esc(s.id)}">${esc(s.nazev)}</option>`).join('') + '<option value="+">Nová sekce…</option>';
    $('p-sekce').value = vyber && O.sekce.some(s => s.id === vyber) ? vyber : O.sekce[0]?.id || '+'; ukazNovou();
  };
  const otevriSekci = id => {
    sekceId = id || null; $('sekce-popis').textContent = id ? `Název sekce ${jmenoSekce(id)}` : 'Název nové sekce'; $('sekce-nazev').value = id ? jmenoSekce(id) : ''; $('sekce-en').value = O.sekce.find(s => s.id === id)?.nazev_en || ''; $('sekce-chyba').textContent = ''; hlas('');
    $('f-sekce').hidden = false; $('f-sekce').scrollIntoView({ block: 'center' }); $('sekce-nazev').focus();
  };

  /* ---------- rozepsaný příspěvek ---------- */
  const pole = ['p-sekce', 'p-nova', 'p-nova-en', 'p-nazev', 'p-misto', 'p-datum', 'p-text', 'p-nazev-en', 'p-misto-en', 'p-text-en'];
  const vypln = a => {
    naplnSekce(a?.sekce); $('p-nova').value = ''; $('p-nazev').value = a?.nazev || ''; $('p-misto').value = a?.misto || ''; $('p-datum').value = pisDatum(a?.datum); $('p-text').value = a?.text || '';
    $('p-nova-en').value = ''; for (const k of ['nazev', 'misto', 'text']) $(`p-${k}-en`).value = a?.[k + '_en'] || '';
    $('anglicky').open = !!a && [a, ...a.media].some(x => Object.keys(x).some(k => k.endsWith('_en')));
  };
  const zWebu = a => a.media.map(m => ({ m: { ...m }, nahled: obrazek(m) }));
  const otevri = a => {
    P = { id: a?.id, puvodni: a && structuredClone(a), media: a ? zWebu(a) : [], zmena: false };
    $('u-nadpis').textContent = a ? 'Úprava: ' + a.nazev : 'Co přidáváte';
    vypln(a); $('kam-obal').hidden = !!a || !O.akce.length;
    $('p-kam').innerHTML = '<option value="">Jako nový příspěvek</option>' + O.sekce.map(s => {
      const v = O.akce.filter(x => x.sekce === s.id);
      return v.length ? `<optgroup label="Přidat k tomu, co už je v sekci ${esc(s.nazev)}">${v.map(x => `<option value="${esc(x.id)}">${esc([x.nazev, x.misto].filter(Boolean).join(', '))}</option>`).join('')}</optgroup>` : '';
    }).join('');
    $('uprava').hidden = false; $('pridat').hidden = $('pridat-rada').hidden = $('seznam-obal').hidden = $('f-sekce').hidden = true; $('f-yt').hidden = true; $('yt').value = $('yt-chyba').textContent = '';
    kresliMedia(); hlas(''); scrollTo(0, 0);
  };
  // přepnutí mezi novým příspěvkem a přidáním k existujícímu: nové fotky zůstanou, rozepsané údaje se schovají
  const zmenKam = id => {
    const nove = P.media.filter(x => x.velka || x.film || x.pridane), a = O.akce.find(x => x.id === id);
    if (!P.puvodni) P.schovane = pole.map(i => $(i).value);
    P.id = a?.id; P.puvodni = a && structuredClone(a); P.media = [...(a ? zWebu(a) : []), ...nove]; vypln(a);
    if (!a) { P.schovane?.forEach((h, i) => { $(pole[i]).value = h; }); ukazNovou(); $('anglicky').open = pole.some(x => x.endsWith('-en') && $(x).value); }
    kresliMedia(); hlas('');
  };
  const zavriUpravu = () => { P = null; $('uprava').hidden = true; $('pridat').hidden = $('pridat-rada').hidden = $('seznam-obal').hidden = false; $('media').innerHTML = ''; kresliSeznam(); lista(); scrollTo(0, 0); };
  const kresliMedia = () => {
    $('media').innerHTML = P.media.map((x, i) => `<li><div class="obr"><img src="${esc(x.nahled)}" alt="">${x.m.foto || x.velka ? '' : `<span>Video${x.m.delka ? ' ' + delka(x.m.delka) : ''}</span>`}</div>
      <label>Popisek (nemusíte)<input data-popis="${i}" value="${esc(x.m.popis)}" autocomplete="off"></label>
      <label class="angl">Popisek anglicky<input data-popis-en="${i}" lang="en" value="${esc(x.m.popis_en)}" autocomplete="off"></label>
      <div class="tl"><button data-posun="${i}" data-o="-1" aria-label="Posunout dopředu"${i ? '' : ' disabled'}>←</button><button data-posun="${i}" data-o="1" aria-label="Posunout dozadu"${i < P.media.length - 1 ? '' : ' disabled'}>→</button><button class="smazat" data-odeber="${i}">Odebrat</button></div></li>`).join('');
  };

  const pridejSoubory = async files => {
    if (bezi || !P) return;
    zamkni(true); P.zmena = true;
    const spatne = [], potize = [];
    for (const [i, s] of files.entries()) {
      const kolikate = files.length > 1 ? ` ${i + 1} z ${files.length}` : '';
      if (s.type.startsWith('video/') || /\.(mp4|mov|m4v|avi|mkv|webm|3gp|mts|m2ts|wmv|mpe?g)$/i.test(s.name)) {
        hlas(`Připravuji video${kolikate}…`);
        try {
          const v = await V.priprav(s, p => { $('prerusit').hidden = false; hlas(`Zmenšuji video${kolikate}: ${p} %. Nechte tuto stránku otevřenou.`); });
          P.media.push({ film: v.film, mala: v.mala, nahled: URL.createObjectURL(v.mala), m: { w: v.w, h: v.h, delka: Math.round(v.delka) } });
        } catch (e) { console.warn(e); potize.push(`Video „${s.name}“ ${e.nase ? e.message : 'se nepodařilo otevřít. Nahrajte ho na YouTube a vložte odkaz'}.`); }
        $('prerusit').hidden = true; continue;
      }
      hlas(`Připravuji fotku${kolikate}…`);
      try {
        const bmp = await createImageBitmap(s, { imageOrientation: 'from-image' });
        const velka = await zmensi(bmp, 1920), mala = await zmensi(bmp, 1000); bmp.close();
        P.media.push({ velka: velka.b, mala: mala.b, nahled: URL.createObjectURL(mala.b), m: { w: velka.w, h: velka.h } });
      } catch { spatne.push(s.name); }
    }
    zamkni(false);
    if (spatne.length) potize.push(`Tyto soubory se nepodařilo otevřít: ${spatne.join(', ')}. Uložte je jako JPG a zkuste to znovu.`);
    hlas(potize.join(' '), potize.length ? 'chyba' : '');
  };

  const pracuj = async (prace, potom, hotovo = 'Uloženo. Na webu se změna objeví během několika minut.') => {
    if (bezi) return;
    zamkni(true, true); hlas('Ukládám…');
    let t = hotovo, tr = 'ok';
    try { await prace(); potom?.(); } catch (e) { console.error(e); t = chybou(e); tr = 'chyba'; }
    zamkni(false); kresliSeznam(); hlas(t, tr);
  };

  const ulozPrispevek = async () => {
    if (bezi || !P) return;
    const v = id => $(id).value.trim(), a = { sekce: v('p-sekce'), nazev: v('p-nazev'), misto: v('p-misto') };
    try {
      if (a.sekce === '+' && !v('p-nova')) { $('p-nova').focus(); throw Error('Napište název nové sekce.'); }
      if (!a.nazev) { $('p-nazev').focus(); throw Error('Doplňte název.'); }
      let d; try { d = ctiDatum(v('p-datum')); } catch (e) { $('p-datum').focus(); throw e; }
      if (d) a.datum = d;
      if (v('p-text')) a.text = v('p-text');
      if (!P.media.length) throw Error('Přidejte aspoň jednu fotku nebo video.');
    } catch (e) { return hlas(e.message, 'chyba'); }
    if (!a.misto) delete a.misto;
    for (const k of ['nazev', 'misto', 'text']) if (v(`p-${k}-en`)) a[k + '_en'] = v(`p-${k}-en`);
    const novaS = a.sekce === '+' && { nazev: v('p-nova'), en: v('p-nova-en'), id: idSekce(v('p-nova')) }, stara = O.sekce.find(s => s.id === a.sekce);
    // označení dostane příspěvek i soubor jen jednou, opakované uložení je proto nezdvojí
    P.id ||= `${slug(a.nazev) || 'prispevek'}-${nahoda()}`;
    const soubory = [], zaklad = slug(a.nazev) || 'foto';
    for (const x of P.media) {
      x.jmeno ||= `${zaklad}-${nahoda()}`;
      if (x.velka) {
        x.m.foto = x.jmeno + (x.velka.type === 'image/webp' ? '.webp' : '.jpg');
        soubory.push(x.s1 ||= { cesta: 'foto/velke/' + x.m.foto, blob: x.velka }, x.s2 ||= { cesta: 'foto/nahled/' + x.m.foto, blob: x.mala });
      } else if (x.film) {
        x.m.film = x.jmeno + '.mp4';
        soubory.push(x.s1 ||= { cesta: 'video/' + x.m.film, blob: x.film }, x.s2 ||= { cesta: `foto/video/${x.jmeno}.jpg`, blob: x.mala });
      }
      if (x.velka || x.film) nahledy[klicM(x.m)] = x.nahled;
    }
    const poradi = ['foto', 'film', 'yt', 'w', 'h', 'delka', 'popis', 'popis_en'];
    a.media = P.media.map(x => Object.fromEntries(poradi.filter(k => x.m[k]).map(k => [k, x.m[k]])));
    const cely = { id: P.id, ...a }, zustaly = new Set(a.media.map(klicM));
    const smazat = (P.puvodni?.media || []).filter(m => !zustaly.has(klicM(m))).flatMap(cesty);
    await pracuj(() => uloz(o => {
      if (novaS) cely.sekce = zalozSekci(o, novaS.nazev, novaS.id, novaS.en);
      else if (!o.sekce.some(s => s.id === cely.sekce)) o.sekce.push(stara); // sekci mezitím někdo smazal
      zarad(o.akce, cely);
    }, soubory, smazat, `Web: ${P.puvodni ? 'úprava' : 'nový příspěvek'} ${a.nazev}`), zavriUpravu);
  };

  /* ---------- seznam ---------- */
  const kresliSeznam = () => {
    const slova = hladke($('hledat').value).split(/\s+/).filter(Boolean);
    const vse = O.akce.filter(a => { const t = hladke([a.nazev, a.misto, a.text, jmenoSekce(a.sekce), datum(a.datum), ...a.media.map(m => m.popis)].filter(Boolean).join(' ')); return slova.every(s => t.includes(s)); });
    const pocet = a => { const f = a.media.filter(m => m.foto).length, v = a.media.length - f; return [f && `fotky: ${f}`, v && `videa: ${v}`].filter(Boolean).join(', '); };
    $('seznam').innerHTML = vse.map(a => `<div class="radek"><img src="${esc(obrazek(a.media[0]))}" alt="" loading="lazy"><div><b>${esc(a.nazev)}</b><small>${esc([jmenoSekce(a.sekce), a.misto, datum(a.datum)].filter(Boolean).join(' · '))}<br>${pocet(a)}</small></div><div class="akce"><button data-uprav="${esc(a.id)}">Upravit</button><button class="smazat" data-smaz="${esc(a.id)}">Smazat</button></div></div>`).join('') || '<p>Nic takového tu není.</p>';
    $('sekce').innerHTML = O.sekce.map((s, i) => {
      const n = O.akce.filter(a => a.sekce === s.id).length;
      return `<div class="radek"><div><b>${esc(s.nazev)}</b><small>${n ? `příspěvky: ${n}` : 'zatím prázdná'}</small></div><div class="akce"><button data-sposun="${esc(s.id)}" data-o="-1" aria-label="${esc(s.nazev)}: posunout nahoru"${i ? '' : ' disabled'}>↑</button><button data-sposun="${esc(s.id)}" data-o="1" aria-label="${esc(s.nazev)}: posunout dolů"${i < O.sekce.length - 1 ? '' : ' disabled'}>↓</button><button data-sprejmenuj="${esc(s.id)}">Přejmenovat</button><button class="smazat" data-ssmaz="${esc(s.id)}">Smazat</button></div></div>`;
    }).join('');
  };

  /* ---------- ovládání ---------- */
  $('hledat').oninput = kresliSeznam;
  $('p-sekce').onchange = () => { ukazNovou(); if ($('p-sekce').value === '+') $('p-nova').focus(); };
  $('p-kam').onchange = e => zmenKam(e.target.value);
  $('soubory0').onchange = $('film0').onchange = async e => { const s = [...e.target.files]; e.target.value = ''; if (!s.length || bezi) return; otevri(); await pridejSoubory(s); };
  $('yt0').onclick = () => { otevri(); $('pridat-yt').click(); };
  $('nova-sekce').onclick = () => otevriSekci();
  $('sekce-zrus').onclick = () => { $('f-sekce').hidden = true; };
  $('f-sekce').onsubmit = async e => {
    e.preventDefault(); if (bezi) return;
    const n = $('sekce-nazev').value.trim(), angl = $('sekce-en').value.trim(), id = sekceId, ch = $('sekce-chyba'); ch.textContent = '';
    if (!n) { ch.textContent = 'Napište název sekce.'; return; }
    if (O.sekce.some(s => s.id !== id && hladke(s.nazev) === hladke(n))) { ch.textContent = 'Sekce s tímto názvem už je.'; return; }
    const nove = idSekce(n);
    await pracuj(() => uloz(o => { if (id) { const s = o.sekce.find(x => x.id === id); if (s) { s.nazev = n; if (angl) s.nazev_en = angl; else delete s.nazev_en; } } else zalozSekci(o, n, nove, angl); }, [], [], `Web: sekce ${n}`),
      () => { $('f-sekce').hidden = true; }, id ? 'Sekce je upravená. Na webu se změna objeví během několika minut.' : 'Sekce je přidaná. Na webu se ukáže, až do ní něco přidáte.');
  };
  $('sekce').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || bezi) return;
    const { sposun, sprejmenuj, ssmaz, o: kam } = b.dataset;
    if (sprejmenuj) return otevriSekci(sprejmenuj);
    if (sposun) return pracuj(() => uloz(o => { const i = o.sekce.findIndex(s => s.id === sposun), j = i + Number(kam); if (i >= 0 && o.sekce[j]) [o.sekce[i], o.sekce[j]] = [o.sekce[j], o.sekce[i]]; }, [], [], 'Web: pořadí sekcí'));
    const n = jmenoSekce(ssmaz);
    if (O.akce.some(a => a.sekce === ssmaz)) return hlas(`Sekce ${n} není prázdná. Nejdřív její příspěvky smažte, nebo je v úpravě přesuňte jinam.`, 'chyba');
    if (confirm(`Opravdu smazat sekci ${n}?`)) pracuj(() => uloz(o => {
      if (o.akce.some(a => a.sekce === ssmaz)) throw V.nase('Do sekce mezitím něco přibylo, proto zůstala.');
      o.sekce = o.sekce.filter(s => s.id !== ssmaz);
    }, [], [], 'Web: smazaná sekce ' + n));
  });
  $('uprava').addEventListener('input', () => { if (P) P.zmena = true; });
  $('media').addEventListener('input', e => { const { popis, popisEn } = e.target.dataset, h = e.target.value.trim(); if (popis) P.media[popis].m.popis = h; if (popisEn) P.media[popisEn].m.popis_en = h; });
  $('anglicky').addEventListener('toggle', () => $('media').classList.toggle('en', $('anglicky').open));
  $('media').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || bezi) return;
    if (b.dataset.odeber) P.media.splice(Number(b.dataset.odeber), 1);
    else { const i = Number(b.dataset.posun), j = i + Number(b.dataset.o); [P.media[i], P.media[j]] = [P.media[j], P.media[i]]; }
    P.zmena = true; kresliMedia(); hlas('');
    if (b.dataset.posun) { const j = Number(b.dataset.posun) + Number(b.dataset.o); ($('media').querySelector(`[data-posun="${j}"][data-o="${b.dataset.o}"]:not(:disabled)`) || $('media').querySelector(`[data-posun="${j}"]:not(:disabled)`))?.focus(); }
  });
  $('soubory').onchange = $('film').onchange = async e => { const s = [...e.target.files]; e.target.value = ''; if (s.length) await pridejSoubory(s); };
  $('prerusit').onclick = V.prerus;
  $('pridat-yt').onclick = () => { $('f-yt').hidden = false; $('yt').focus(); };
  $('f-yt').onsubmit = async e => {
    e.preventDefault(); if (bezi) return;
    const id = idVidea($('yt').value), ch = $('yt-chyba'); ch.textContent = '';
    if (!id) { ch.textContent = 'Odkaz nevypadá jako video z YouTube.'; return; }
    if (P.media.some(x => x.m.yt === id)) { ch.textContent = 'Tohle video už tu je.'; return; }
    zamkni(true); const je = await jeNaYouTube(id); zamkni(false);
    if (!je) { ch.textContent = 'Takové video na YouTube není. Zkontrolujte odkaz.'; return; }
    P.media.push({ pridane: true, m: { yt: id }, nahled: nahled({ yt: id }) }); P.zmena = true; $('yt').value = ''; $('f-yt').hidden = true; kresliMedia();
  };
  $('ulozit').onclick = ulozPrispevek;
  $('zahodit').onclick = () => { if (!P.zmena || confirm('Opravdu zavřít bez uložení? Rozepsané změny se ztratí.')) { zavriUpravu(); hlas(''); } };
  $('seznam').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || bezi) return;
    const a = O.akce.find(x => x.id === (b.dataset.uprav || b.dataset.smaz));
    if (b.dataset.uprav) return otevri(a);
    if (confirm(`Opravdu smazat z webu celý příspěvek „${a.nazev}“ i s fotkami a videi (${a.media.length})?`))
      pracuj(() => uloz(o => { o.akce = o.akce.filter(x => x.id !== a.id); }, [], a.media.flatMap(cesty), 'Web: smazáno ' + a.nazev));
  });

  /* ---------- přihlášení ---------- */
  const doPrace = spravce => { $('nastav-heslo').hidden = !spravce; $('prihlaseni').hidden = true; $('prace').hidden = false; kresliSeznam(); };
  const naPrihlaseni = t => { $('prihlaseni').hidden = false; $('prace').hidden = true; $('prihl-chyba').textContent = t || ''; };
  const klicZHesla = async heslo => {
    if (!window.crypto?.subtle) throw V.nase('Otevřete Správu přes zabezpečenou adresu, která začíná https://.');
    const r = await fetch(`https://api.github.com/repos/${repo}/contents/sprava/heslo.json`, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } });
    if (r.status === 404) throw V.nase('Heslo pro majitele ještě není nastavené. Správce se nejdřív přihlásí kódem z GitHubu, který začíná github_pat_, a heslo pak nastaví dole na stránce.');
    if (!r.ok) throw V.nase('Přihlášení se teď nepovedlo. Zkuste to prosím za chvíli.');
    const k = await H.odemkni(await r.text(), heslo);
    if (!k) throw V.nase('Heslo nesouhlasí. Pozor na velká a malá písmena.');
    return k;
  };
  // nastavení hesla vidí jen ten, kdo se přihlásil přímo klíčem z GitHubu
  $('f-heslo').onsubmit = async e => {
    e.preventDefault();
    const a = $('heslo1').value.trim(), ch = $('heslo-chyba'); ch.textContent = '';
    if (a.length < 12) { ch.textContent = 'Heslo musí mít aspoň 12 znaků.'; return; }
    if (a !== $('heslo2').value.trim()) { ch.textContent = 'Hesla se neshodují.'; return; }
    await pracuj(async () => {
      const text = await H.zamkni(klic, a);
      await uloz(() => {}, [{ cesta: 'sprava/heslo.json', blob: new Blob([text], { type: 'application/json' }) }], [], 'Správa: heslo majitele');
    }, () => { $('f-heslo').reset(); }, 'Heslo je nastavené. Odhlaste se a vyzkoušejte ho.');
  };
  $('f-prihl').onsubmit = async e => {
    e.preventDefault();
    const zadane = $('klic').value.trim(), b = $('f-prihl').querySelector('button');
    $('prihl-chyba').textContent = ''; b.disabled = true; b.textContent = 'Ověřuji…';
    try {
      const spravce = H.jeKlic(zadane);
      klic = spravce ? zadane : await klicZHesla(zadane);
      O = (await stavUloziste()).obsah; localStorage.setItem(PAMET, JSON.stringify({ klic, spravce })); $('klic').value = ''; doPrace(spravce);
    } catch (x) { naPrihlaseni(chybou(x)); }
    b.disabled = false; b.textContent = 'Přihlásit';
  };
  $('odhlasit').onclick = () => { if (confirm('Opravdu odhlásit? Příště bude potřeba znovu zadat heslo.')) { localStorage.removeItem(PAMET); location.reload(); } };
  $('znovu').onclick = () => location.reload();
  addEventListener('beforeunload', e => { if (P?.zmena) e.preventDefault(); });

  // prohlížeč si stránku chvíli pamatuje; když je na webu novější, načte se sama
  const jeStara = async () => {
    try {
      const v = t => t.match(/sprava\.js\?v=([\w-]+)/)?.[1], tady = v(document.documentElement.innerHTML);
      const nova = v(await (await fetch('index.html', { cache: 'no-store' })).text());
      if (!nova || nova === tady || new URLSearchParams(location.search).get('v') === nova) return false;
      location.replace('index.html?v=' + nova); return true;
    } catch { return false; }
  };
  (async () => {
    if (await jeStara()) return;
    let u = null; try { u = JSON.parse(localStorage.getItem(PAMET)); } catch {}
    if (!u) return naPrihlaseni();
    klic = u.klic;
    try { O = (await stavUloziste()).obsah; doPrace(u.spravce); }
    catch (e) { if ([401, 403, 404].includes(e.status)) naPrihlaseni(chybou(e)); else $('spojeni').hidden = false; }
  })();
}
