/* Heslo majitele. Přístupový klíč ke GitHubu je v souboru heslo.json zašifrovaný tímto heslem,
   takže se majitel přihlásí heslem, které si pamatuje, na kterémkoli počítači. */
window.HESLO = (() => {
  const KOL = 2000000; // záměrně pomalé, aby se heslo nedalo rychle hádat
  const na64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
  const z64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const odvod = async (heslo, sul, kol) => {
    const zaklad = await crypto.subtle.importKey('raw', new TextEncoder().encode(heslo.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sul, iterations: kol }, zaklad, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  const zamkni = async (klic, heslo) => {
    const sul = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await odvod(heslo, sul, KOL), new TextEncoder().encode(klic));
    return JSON.stringify({ v: 1, kol: KOL, sul: na64(sul), iv: na64(iv), data: na64(data) });
  };
  // vrátí klíč, nebo null při špatném heslu
  const odemkni = async (text, heslo) => {
    const z = JSON.parse(text);
    try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: z64(z.iv) }, await odvod(heslo, z64(z.sul), z.kol), z64(z.data))); }
    catch { return null; }
  };
  const jeKlic = s => /^(github_pat_|ghp_)\w{20,}$/.test(s);
  return { zamkni, odemkni, jeKlic };
})();
