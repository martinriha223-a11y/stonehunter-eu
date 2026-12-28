/* Funkce společné pro web i pro stránku Správa. */
window.S = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MES = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  const MES2 = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
  const MES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // datum je uložené jako 2026, 2026-10 nebo 2026-10-30
  const datum = (d, en) => {
    const [r, m, t] = (d || '').split('-').map(Number);
    if (en && m) return `${t ? t + ' ' : ''}${MES_EN[m - 1]} ${r}`;
    return !r ? '' : !m ? String(r) : t ? `${t}. ${MES2[m - 1]} ${r}` : `${MES[m - 1]} ${r}`;
  };
  const delka = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  const nahled = m => m.yt ? `https://i.ytimg.com/vi/${m.yt}/hqdefault.jpg` : m.film ? `foto/video/${m.film.replace(/\.\w+$/, '.jpg')}` : 'foto/nahled/' + m.foto;
  // anglický text; když ho majitel nevyplnil, ukáže se český
  const txt = (o, pole, en) => en && o[pole + '_en'] || o[pole] || '';
  const klic = m => m.foto || m.film || m.yt;
  const zapis = o => 'window.OBSAH = ' + JSON.stringify(o).replace(/\{"id"/g, '\n{"id"').replace(/\{"(foto|film|yt)"/g, '\n  {"$1"') + ';\n';
  const nacti = t => JSON.parse(t.replace(/^\uFEFF?\s*window\.OBSAH\s*=\s*/, '').replace(/;\s*$/, ''));
  return { MES, MES2, esc, datum, delka, nahled, txt, klic, zapis, nacti };
})();
