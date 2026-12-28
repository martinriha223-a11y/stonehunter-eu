{
  const { esc, datum, delka, nahled, txt } = window.S;
  const A = window.OBSAH.akce, $ = id => document.getElementById(id), hlavni = $('obsah');
  const SEKCE = Object.fromEntries(window.OBSAH.sekce.map(s => [s.id, s]));
  const VSE = 6; // tolik fotek a videí se v přehledu ukáže celých, u delších příspěvků jen začátek
  let sirka = 0, vrat = null, galerie = [], kde = 0;

  /* ---------- čeština a angličtina ---------- */
  const T = {
    cs: { jazyk: 'English', sprava: 'Správa webu', preskoc: 'Přeskočit na obsah', uvod: 'Stonehunter, úvodní stránka', casti: 'Části webu', detail: 'Fotografie a videa', prehraj: 'Přehrát video', zvetsi: 'Zvětšit fotku', zpet: 'Předchozí', dal: 'Další', zavri: 'Zavřít',
      vse: n => `Zobrazit všech ${n}`, zpetNa: s => `Zpět: ${s}`, poradi: (i, n) => `${i} z ${n}`, nic: 'Zatím tu nic není.', brus: 'Všechny broušené kameny jsou na samostatném webu' },
    en: { jazyk: 'Česky', sprava: 'Manage site', preskoc: 'Skip to content', uvod: 'Stonehunter, home page', casti: 'Site sections', detail: 'Photos and videos', prehraj: 'Play video', zvetsi: 'Enlarge photo', zpet: 'Previous', dal: 'Next', zavri: 'Close',
      vse: n => `Show all ${n}`, zpetNa: s => `Back: ${s}`, poradi: (i, n) => `${i} of ${n}`, nic: 'Nothing here yet.', brus: 'All faceted stones have a website of their own' }
  };
  let en = false; try { en = localStorage.getItem('jazyk') === 'en'; } catch {}
  let t = T[en ? 'en' : 'cs'];
  // text v obou jazycích zabírá stejné místo, rozvržení se proto přepnutím nepohne
  const dvoji = f => `<span class="dvoji" data-druhy="${esc(f(T[en ? 'cs' : 'en'], !en))}"><span>${esc(f(t, en))}</span></span>`;

  /* ---------- fotky v řadách ---------- */
  const pomer = m => m.yt ? 16 / 9 : Math.min(2.4, Math.max(.6, m.w / m.h));
  // rozdělí fotky do řad tak, aby byly všechny řady podobně vysoké
  const rady = (ms, cil) => {
    const p = ms.map(pomer), cena = [0], od = [0];
    for (let k = 1; k <= p.length; k++) {
      cena[k] = Infinity;
      for (let z = k - 1, s = 0; z >= 0; z--) {
        s += p[z]; const c = cena[z] + (s < cil ? (cil / s - 1) * 1.4 : s / cil - 1) ** 2;
        if (c < cena[k]) { cena[k] = c; od[k] = z; }
        if (s > cil * 2.2) break;
      }
    }
    const v = []; for (let k = p.length; k > 0; k = od[k]) v.unshift([od[k], k]);
    return v;
  };
  const mriz = (a, ms) => {
    const uzka = innerWidth <= 860, plocha = uzka ? innerWidth - 36 : Math.min(innerWidth, 1900) * .67;
    const siroka = ms.length > 2 && pomer(ms[0]) > 1.9 ? 1 : 0; // široká úvodní fotka má řadu sama pro sebe
    const cil = uzka ? 1.9 : 3.3, vse = [...(siroka ? [[0, 1]] : []), ...rady(ms.slice(siroka), cil).map(([z, k]) => [z + siroka, k + siroka])];
    return vse.map(([z, k]) => {
      const r = ms.slice(z, k), s = r.reduce((x, m) => x + pomer(m), 0);
      // samotná fotka na výšku se neroztáhne přes celou obrazovku
      return `<div class="rada" style="max-width:${Math.round(s * 82)}svh">${r.map((m, i) => {
        const sir = Math.round(Math.min(plocha, s * innerHeight * .82) * pomer(m) / s), video = m.film || m.yt;
        const alt = [txt(m, 'popis', en) || txt(a, 'nazev', en), !m.popis && txt(a, 'misto', en)].filter(Boolean).join(', ');
        return `<button class="f" data-a="${esc(a.id)}" data-i="${z + i}" style="flex:${pomer(m).toFixed(3)} 1 0;aspect-ratio:${pomer(m).toFixed(3)}" aria-label="${video ? t.prehraj : t.zvetsi}: ${esc(alt)}"><img src="${esc(nahled(m))}"${m.foto ? ` srcset="${esc(nahled(m))} ${Math.round(m.w * Math.min(1, 1000 / Math.max(m.w, m.h)))}w, foto/velke/${esc(m.foto)} ${m.w}w" sizes="${sir}px"` : ''} alt="" loading="lazy" decoding="async">${video ? `<i>${m.delka ? delka(m.delka) : 'Video'}</i>` : ''}</button>`;
      }).join('')}</div>`;
    }).join('');
  };

  /* ---------- stránky ---------- */
  const prispevek = (a, cely) => {
    const ms = cely || a.media.length <= VSE ? a.media : a.media.slice(0, pomer(a.media[0]) > 1.9 ? 4 : 5), h = cely ? 'h1' : 'h2';
    const nazev = dvoji((x, e) => txt(a, 'nazev', e)), n = cely ? nazev : `<a href="#/akce/${encodeURIComponent(a.id)}">${nazev}</a>`;
    return `<article class="akce"><header><${h}>${n}</${h}><p>${dvoji((x, e) => [txt(a, 'misto', e), datum(a.datum, e)].filter(Boolean).join(', '))}</p></header>${txt(a, 'text', true) ? `<p class="text">${dvoji((x, e) => txt(a, 'text', e))}</p>` : ''}${mriz(a, ms)}${ms.length < a.media.length ? `<a class="odkaz" href="#/akce/${encodeURIComponent(a.id)}">${dvoji(x => x.vse(a.media.length))}</a>` : ''}</article>`;
  };
  const vykresli = () => {
    const [str, id] = location.hash.replace(/^#\/?/, '').split('/'), a = str === 'akce' && A.find(x => x.id === decodeURIComponent(id || ''));
    const sekce = a ? a.sekce : SEKCE[str] ? str : '';
    // prázdná sekce se v nabídce ukáže, až v ní něco bude
    $('nav').innerHTML = window.OBSAH.sekce.filter(s => A.some(x => x.sekce === s.id)).map(s => `<a href="#/${esc(s.id)}"${s.id === sekce ? ' aria-current="page"' : ''}>${dvoji((x, e) => txt(s, 'nazev', e))}</a>`).join('');
    document.documentElement.lang = en ? 'en' : 'cs';
    $('jazyk').innerHTML = dvoji(x => x.jazyk); $('jazyk').lang = en ? 'cs' : 'en';
    $('sprava').innerHTML = dvoji(x => x.sprava);
    $('preskoc').textContent = t.preskoc; $('kamen').alt = t.uvod; $('nav').ariaLabel = t.casti; $('detail').ariaLabel = t.detail; $('d-zpet').ariaLabel = t.zpet; $('d-dal').ariaLabel = t.dal; $('d-zavri').ariaLabel = t.zavri;
    const vyber = sekce ? A.filter(x => x.sekce === sekce) : A;
    hlavni.innerHTML = a ? `<a class="odkaz zpet" href="#/${a.sekce}">${dvoji((x, e) => x.zpetNa(txt(SEKCE[a.sekce], 'nazev', e)))}</a>${prispevek(a, true)}`
      : (vyber.map(x => prispevek(x)).join('') || '<article class="akce"><p class="text">' + t.nic + '</p></article>')
        + (sekce === 'brousene' ? '<aside class="brus"><p>' + dvoji(x => x.brus) + '</p><a class="odkaz" href="https://www.brusickamenu.eu">brusickamenu.eu</a></aside>' : '');
    document.title = [a ? txt(a, 'nazev', en) : sekce && txt(SEKCE[sekce], 'nazev', en), 'Stonehunter'].filter(Boolean).join(' – ');
    sirka = innerWidth;
  };

  /* ---------- velké zobrazení ---------- */
  const d = $('detail');
  const ukaz = i => {
    kde = (i + galerie.length) % galerie.length;
    const m = galerie[kde], p = $('d-plocha');
    p.querySelector('video')?.pause();
    p.innerHTML = m.yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.yt)}?autoplay=1&rel=0" title="Video" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : m.film ? `<video src="video/${esc(m.film)}" poster="${esc(nahled(m))}" controls autoplay playsinline></video>`
        : `<img src="foto/velke/${esc(m.foto)}" width="${m.w}" height="${m.h}" alt="${esc(txt(m, 'popis', en) || galerie.nazev)}">`;
    const poradi = galerie.length > 1 ? t.poradi(kde + 1, galerie.length) : '';
    $('d-popis').textContent = [txt(m, 'popis', en), poradi].filter(Boolean).join(' · ');
    $('d-zpet').hidden = $('d-dal').hidden = galerie.length < 2;
    const dalsi = galerie[(kde + 1) % galerie.length]; if (dalsi.foto) new Image().src = 'foto/velke/' + dalsi.foto;
  };
  const zavri = () => { if (d.open) { d.close(); $('d-plocha').innerHTML = ''; vrat?.focus({ preventScroll: true }); } };
  hlavni.addEventListener('click', e => {
    const b = e.target.closest('.f'); if (!b) return;
    const a = A.find(x => x.id === b.dataset.a);
    galerie = [...a.media]; galerie.nazev = txt(a, 'nazev', en); vrat = b;
    history.pushState({ detail: true }, ''); d.showModal(); ukaz(Number(b.dataset.i));
  });
  // zavření vždy přes historii, aby fungovalo i tlačítko Zpět v telefonu
  const odejdi = () => history.back();
  d.addEventListener('cancel', e => { e.preventDefault(); odejdi(); });
  $('d-zavri').onclick = odejdi; $('d-zpet').onclick = () => ukaz(kde - 1); $('d-dal').onclick = () => ukaz(kde + 1);
  $('d-plocha').onclick = e => { if (e.target === e.currentTarget) odejdi(); };
  d.addEventListener('keydown', e => { if (e.target.tagName === 'VIDEO' || galerie.length < 2) return; if (e.key === 'ArrowLeft') ukaz(kde - 1); if (e.key === 'ArrowRight') ukaz(kde + 1); });
  let x0 = null;
  d.addEventListener('touchstart', e => { x0 = e.touches.length === 1 && e.target.tagName !== 'VIDEO' ? e.touches[0].clientX : null; }, { passive: true });
  d.addEventListener('touchend', e => { if (x0 === null || galerie.length < 2) return; const r = e.changedTouches[0].clientX - x0; if (Math.abs(r) > 50) ukaz(kde + (r < 0 ? 1 : -1)); x0 = null; });

  $('jazyk').onclick = () => {
    en = !en; t = T[en ? 'en' : 'cs']; try { localStorage.setItem('jazyk', en ? 'en' : 'cs'); } catch {}
    const y = scrollY; vykresli(); scrollTo(0, y);
  };
  addEventListener('popstate', zavri);
  addEventListener('hashchange', () => { zavri(); vykresli(); scrollTo(0, 0); hlavni.focus({ preventScroll: true }); });
  // při otočení telefonu nebo změně okna se řady přepočítají
  addEventListener('resize', () => { if (!d.open && Math.abs(innerWidth - sirka) > 40) vykresli(); });
  if (history.state?.detail) history.replaceState(null, '');
  vykresli();
}
