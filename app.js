/* =========================================================
   THE ANGEL EDIT – Testversion
   Alle Daten werden NUR in deinem Browser gespeichert.
   Für die echte Veröffentlichung ersetzt später ein Server
   (z. B. Supabase) die Teile 1 und 2.
   ========================================================= */

const KATEGORIEN = { fashion:'Fashion', 'pop-culture':'Pop Culture', vanities:'Vanities', kitchen:'The Kitchen' };
const $ = s => document.querySelector(s);
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// schützt davor, dass eingegebener Text als Code ausgeführt wird
const esc = t => String(t ?? '').replace(/[&<>"']/g, z => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[z]));
const datum = t => new Date(t).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });

/* ===== 1. Speicher (IndexedDB) ===== */
let idb, db, ich = null;
const urls = {};
const anfrage = r => new Promise((ok, nein) => { r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
const lager = modus => idb.transaction('kv', modus).objectStore('kv');
const speichern = () => anfrage(lager('readwrite').put(db, 'db'));

async function dateiSpeichern(datei) {
  if (!datei || !datei.size) return null;
  const id = 'datei-' + neueId();
  await anfrage(lager('readwrite').put(datei, id));
  urls[id] = URL.createObjectURL(datei);
  return id;
}

const START = {
  einstellungen: { untertitel:'A JOURNAL OF GLAMOUR & CULTURE', zitat:'Elegance is the only beauty that never fades.', autor:'Audrey Hepburn',
    rose:'#E5DCE0', braun:'#463633', ivoire:'#F3EDE8', serif:'Cormorant Garamond', hero:null, heroRahmen:false },
  beitraege: [
    { id:'a', titel:'The Style Edit', kategorie:'fashion', vorschau:'A look into iconic fashion moments.', text:'ok so this is where your first story goes ✨', status:'veröffentlicht', zeit:Date.now() },
    { id:'b', titel:'Pop Icons', kategorie:'pop-culture', vorschau:'The names and moments we remember.', text:'ok so this is where your first story goes ✨', status:'veröffentlicht', zeit:Date.now() - 1 }
  ],
  nutzer: [], kommentare: [], gaestebuch: [],
  playlists: [{ id:'p1', name:'Beverly Hills Nights', cover:null, songs:[] }]
};

async function start() {
  const r = indexedDB.open('angel-edit', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  idb = await anfrage(r);
  db = await anfrage(lager('readonly').get('db')) || structuredClone(START);
  db.beitraege.forEach(b => { if (b.text === 'Hier steht dein erster Artikel.') b.text = START.beitraege[0].text; });
  for (const k of await anfrage(lager('readonly').getAllKeys())) {
    if (k !== 'db') urls[k] = URL.createObjectURL(await anfrage(lager('readonly').get(k)));
  }
  ich = db.nutzer.find(n => n.id === localStorage.getItem('angel-user') && !n.gesperrt) || null;
  window.addEventListener('hashchange', () => { zeige(); scrollTo(0, 0); });
  zeige();
}

/* ===== 2. Konten und Rechte ===== */
async function hash(passwort, salz) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salz + passwort));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const istOwner = () => ich?.rolle === 'owner';
const darfSchreiben = () => istOwner() || ich?.rolle === 'editor';
const darfBearbeiten = b => istOwner() || (ich?.rolle === 'editor' && b.autor === ich.id);
const name = id => db.nutzer.find(n => n.id === id)?.name || 'deleted account';

// Badge nach Mitgliedsdauer und freigegebenen Gästebucheinträgen (kein Spam möglich)
function badge(n) {
  const tage = (Date.now() - n.seit) / 864e5;
  const frei = db.gaestebuch.filter(g => g.von === n.id && g.frei).length;
  if (tage >= 180 && frei >= 3) return 'Heavenly Angel';
  if (tage >= 30 && frei >= 1) return 'Angel';
  return 'Baby Angel';
}

/* ===== 3. Bausteine ===== */
const bild = (id, klasse = '', rahmen = false) => urls[id]
  ? `<img class="bild ${klasse} ${rahmen ? 'goldrahmen' : ''}" src="${urls[id]}" alt="">`
  : `<div class="bild ${klasse} ${rahmen ? 'goldrahmen' : ''}"></div>`;

const karten = liste => liste.length ? `<div class="raster">${liste.map(b => `
  <a href="#/beitrag/${b.id}">${bild(b.bild, '', b.rahmen)}
    <p class="rubrik">${KATEGORIEN[b.kategorie].toUpperCase()}</p><h3>${esc(b.titel)}</h3><p>${esc(b.vorschau)}</p></a>`).join('')}</div>`
  : '<p>nothing here yet, stay tuned!</p>';

const oeffentlich = () => db.beitraege.filter(b => b.status === 'veröffentlicht').sort((a, b) => b.zeit - a.zeit);

/* ===== 4. Seiten ===== */
const SEITEN = {
  home() {
    const e = db.einstellungen;
    return `${bild(e.hero, 'hero', e.heroRahmen)}
      <div class="zitat"><small></small><blockquote class="elegant">“${esc(e.zitat)}”</blockquote><div>— ${esc(e.autor)}</div></div>
      <h2>Latest News</h2>${karten(oeffentlich().slice(0, 4))}
      ${Object.entries(KATEGORIEN).map(([k, n]) => {
        const l = oeffentlich().filter(b => b.kategorie === k).slice(0, 3);
        return l.length ? `<h2><a href="#/${k}">${n} →</a></h2>${karten(l)}` : '';
      }).join('')}`;
  },

  beitrag(id) {
    const b = db.beitraege.find(x => x.id === id);
    if (!b || (b.status !== 'veröffentlicht' && !darfBearbeiten(b))) return '<h2>oops, this post is gone</h2>';
    const fav = ich?.favoriten.includes(id);
    return `<article class="artikel"><p class="rubrik">${KATEGORIEN[b.kategorie].toUpperCase()} · ${datum(b.zeit)}</p>
      <h2>${esc(b.titel)}</h2>${bild(b.bild, '', b.rahmen)}<p class="text">${esc(b.text)}</p>
      ${ich ? `<button data-tun="favorit" data-id="${id}">${fav ? '♥ saved' : '♡ save this'}</button>` : ''}
      <h3>the tea (comments)</h3>
      ${db.kommentare.filter(k => k.beitrag === id).map(k => `<div class="box"><b>${esc(name(k.von))}</b> <span class="klein">${datum(k.zeit)}</span><p class="text">${esc(k.text)}</p>
        ${istOwner() || k.von === ich?.id ? `<button class="hell" data-tun="kommentarWeg" data-id="${k.id}">delete</button>` : ''}</div>`).join('')}
      ${ich ? `<form data-form="kommentar" data-id="${id}"><textarea name="text" required maxlength="1000" placeholder="spill your thoughts..."></textarea><button>post it</button></form>`
            : '<p><a href="#/account"><u>log in</u></a> to join the chat, babe.</p>'}</article>`;
  },

  music() {
    return `<h2>Music</h2><p>pick a record, press play, feel iconic.</p>
      <div class="platten">${db.playlists.map(p => `<button class="platte" data-tun="platte" data-id="${p.id}">
        <span class="vinyl" data-vinyl="${p.id}"><span class="etikett" ${urls[p.cover] ? `style="background-image:url('${urls[p.cover]}')"` : ''}></span></span>
        <h3>${esc(p.name)}</h3></button>`).join('')}</div>
      <div id="songliste"></div>
      ${istOwner() ? `<div class="box"><h3>new record (playlist)</h3><form data-form="playlist">
        <input name="name" required placeholder="playlist name"><label>cover art (optional) <input type="file" name="cover" accept="image/*"></label><button>create</button></form></div>` : ''}`;
  },

  guestbook() {
    return `<div class="artikel"><h2>Guestbook</h2>
      ${ich ? `<form data-form="gast"><textarea name="text" required maxlength="800" placeholder="leave me a lil note..."></textarea><button>sign it</button></form><p class="klein">notes show up once approved ♡</p>`
            : '<p><a href="#/account"><u>log in</u></a> to sign my guestbook!</p>'}
      ${db.gaestebuch.filter(g => g.frei).reverse().map(g => `<div class="box"><b>${esc(name(g.von))}</b> <span class="klein">${datum(g.zeit)}</span><p class="text">${esc(g.text)}</p></div>`).join('')}</div>`;
  },

  account() {
    if (!ich) return `<div class="artikel"><h2>My Account</h2>
      ${db.nutzer.length ? '' : '<p class="box">the <b>first</b> account automatically becomes the owner (with dashboard).</p>'}
      <h3>welcome back</h3><form data-form="login"><input type="email" name="email" required placeholder="email"><input type="password" name="pw" required placeholder="password"><button>log in</button></form>
      <h3>join the angels</h3><form data-form="registrieren"><input name="name" required maxlength="30" placeholder="username"><input type="email" name="email" required placeholder="email"><input type="password" name="pw" required minlength="8" placeholder="password (min. 8 characters)"><button>sign me up</button></form></div>`;
    const meine = db.kommentare.filter(k => k.von === ich.id);
    const eintraege = db.gaestebuch.filter(g => g.von === ich.id);
    return `<div class="artikel"><h2>${esc(ich.name)}</h2>
      <div class="reihe">${urls[ich.bild] ? `<img class="avatar" src="${urls[ich.bild]}" alt="">` : '<div class="avatar"></div>'}
        <span class="badge">${badge(ich)}</span><span class="klein">angel since ${datum(ich.seit)}</span></div>
      <p class="text">${esc(ich.bio)}</p>
      <div class="reihe">${darfSchreiben() ? '<a class="knopf" href="#/dashboard">go to dashboard</a>' : ''}<button class="hell" data-tun="logout">log out</button></div>
      <h3>edit my profile</h3><form data-form="profil"><input name="name" required maxlength="30" value="${esc(ich.name)}"><textarea name="bio" maxlength="300" placeholder="a lil bio about you">${esc(ich.bio)}</textarea><label>profile pic <input type="file" name="bild" accept="image/*"></label><button>save</button></form>
      <h3>my faves</h3>${karten(oeffentlich().filter(b => ich.favoriten.includes(b.id)))}
      <h3>what i've been up to</h3>${[...meine.map(k => ({ ...k, art:'comment' })), ...eintraege.map(g => ({ ...g, art:g.frei ? 'guestbook' : 'guestbook (pending)' }))]
        .sort((a, b) => b.zeit - a.zeit).map(x => `<p><b>${x.art}</b> · ${datum(x.zeit)}<br>${esc(x.text)}</p>`).join('') || '<p>nothing yet!</p>'}
      <button class="hell" data-tun="kontoWeg">delete account</button></div>`;
  },

  dashboard(bearbeiten) {
    if (!darfSchreiben()) return '<h2>sorry babe, no access</h2>';
    const b = db.beitraege.find(x => x.id === bearbeiten && darfBearbeiten(x)) || {};
    const e = db.einstellungen;
    let html = `<h2>Dashboard</h2><div class="box"><h3>${b.id ? 'edit post' : 'new post'}</h3>
      <form data-form="beitrag" data-id="${b.id || ''}">
        <input name="titel" required placeholder="headline" value="${esc(b.titel)}">
        <select name="kategorie">${Object.entries(KATEGORIEN).map(([k, n]) => `<option value="${k}" ${b.kategorie === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input name="vorschau" required placeholder="short teaser" value="${esc(b.vorschau)}">
        <textarea name="text" rows="8" required placeholder="your story">${esc(b.text)}</textarea>
        <label>image <input type="file" name="bild" accept="image/*"></label>
        <label><input type="checkbox" name="ohneBild"> remove image</label>
        <label><input type="checkbox" name="rahmen" ${b.rahmen ? 'checked' : ''}> golden vintage frame</label>
        <select name="status"><option value="Entwurf">draft</option><option value="veröffentlicht" ${b.status === 'veröffentlicht' ? 'selected' : ''}>published</option></select>
        <button>save</button></form></div>
      <div class="box"><h3>posts</h3><ul class="songs">${db.beitraege.filter(darfBearbeiten).map(x => `<li><span>${esc(x.titel)} <span class="klein">(${x.status === 'veröffentlicht' ? 'published' : 'draft'})</span></span><span class="reihe"><a class="knopf" href="#/dashboard/${x.id}">edit</a><button class="hell" data-tun="beitragWeg" data-id="${x.id}">delete</button></span></li>`).join('')}</ul></div>`;
    if (!istOwner()) return html;
    html += `<div class="box"><h3>design & homepage</h3><form data-form="design">
        <label>subtitle <input name="untertitel" value="${esc(e.untertitel)}"></label>
        <label>quote <input name="zitat" value="${esc(e.zitat)}"></label>
        <label>by <input name="autor" value="${esc(e.autor)}"></label>
        <label>background <input type="color" name="rose" value="${e.rose}"></label>
        <label>dark color <input type="color" name="braun" value="${e.braun}"></label>
        <label>light text <input type="color" name="ivoire" value="${e.ivoire}"></label>
        <label>fancy font <select name="serif">${['Cormorant Garamond','Playfair Display','Bodoni Moda'].map(s => `<option ${e.serif === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>hero image <input type="file" name="hero" accept="image/*"></label>
        <label><input type="checkbox" name="heroRahmen" ${e.heroRahmen ? 'checked' : ''}> gold frame around hero image</label>
        <button>save</button></form></div>
      <div class="box"><h3>guestbook approvals</h3>${db.gaestebuch.map(g => `<p><b>${esc(name(g.von))}</b>: ${esc(g.text)}<br>
        ${g.frei ? '<span class="klein">approved</span>' : `<button data-tun="freigeben" data-id="${g.id}">approve</button>`} <button class="hell" data-tun="gastWeg" data-id="${g.id}">delete</button></p>`).join('') || '<p>no notes yet.</p>'}</div>
      <div class="box"><h3>members & editors</h3><ul class="songs">${db.nutzer.filter(n => n.id !== ich.id).map(n => `<li><span>${esc(n.name)} <span class="klein">(${n.rolle === 'mitglied' ? 'member' : n.rolle}${n.gesperrt ? ', blocked' : ''})</span></span><span class="reihe">
        <button data-tun="rolle" data-id="${n.id}">${n.rolle === 'editor' ? 'remove editor' : 'make editor'}</button><button class="hell" data-tun="sperren" data-id="${n.id}">${n.gesperrt ? 'unblock' : 'block'}</button></span></li>`).join('') || '<li>no other members yet.</li>'}</ul></div>`;
    return html;
  },

  about: () => '<div class="artikel"><h2>About</h2><p>hiii, welcome to The Angel Edit! tell everyone who you are here ♡</p></div>',
  datenschutz: () => '<div class="artikel"><h2>Privacy Policy</h2><p>[fill in before going live]</p></div>',
  impressum: () => '<div class="artikel"><h2>Legal Notice</h2><p>[fill in before going live]</p></div>'
};
for (const [k, n] of Object.entries(KATEGORIEN)) SEITEN[k] = () => `<h2>${n}</h2>${karten(oeffentlich().filter(b => b.kategorie === k))}`;

function zeige() {
  const [, seite = 'home', id] = location.hash.split('/');
  const e = db.einstellungen, stil = document.documentElement.style;
  ['rose','braun','ivoire'].forEach(f => stil.setProperty('--' + f, e[f]));
  stil.setProperty('--serif', `"${e.serif}"`);
  $('#untertitel').textContent = e.untertitel;
  $('#nav').innerHTML = [['home','HOME'],['fashion','FASHION'],['pop-culture','POP CULTURE'],['vanities','VANITIES'],['music','MUSIC'],['kitchen','THE KITCHEN'],['guestbook','GUESTBOOK'],['account','MY ACCOUNT']]
    .map(([k, n]) => `<a href="#/${k}" class="${k === seite ? 'aktiv' : ''}">${n}</a>`).join('');
  $('#inhalt').innerHTML = (Object.hasOwn(SEITEN, seite) ? SEITEN[seite] : SEITEN.home)(id);
  if (seite === 'music' && offen) zeigeSongs(offen);
  drehen();
}

/* ===== 5. Musikplayer und Vinyl ===== */
const audio = $('#audio');
let offen = null, laeuft = { liste:null, nr:0 };

function zeigeSongs(id) {
  const p = db.playlists.find(x => x.id === id), ziel = $('#songliste');
  if (!p || !ziel) return;
  offen = id;
  ziel.innerHTML = `<div class="box"><h3>${esc(p.name)}</h3><ul class="songs">${p.songs.map((s, i) => `<li>
      <span><b>${esc(s.titel)}</b> · ${esc(s.kuenstler)}</span><span class="reihe"><button data-tun="song" data-id="${id}" data-nr="${i}">play</button>
      ${istOwner() ? `<button class="hell" data-tun="songWeg" data-id="${id}" data-nr="${i}">remove</button>` : ''}</span></li>`).join('') || '<li>no songs on this record yet.</li>'}</ul>
    ${istOwner() ? `<form data-form="song" data-id="${id}"><input name="titel" required placeholder="song title"><input name="kuenstler" required placeholder="artist"><label>mp3 file <input type="file" name="datei" accept="audio/mpeg,.mp3" required></label><button>upload song</button></form>
      <button class="hell" data-tun="playlistWeg" data-id="${id}">delete record</button>` : '<p class="klein">songs are picked by the owner ♡</p>'}</div>`;
}

function spiele(listenId, nr) {
  const song = db.playlists.find(p => p.id === listenId)?.songs[nr];
  if (!song) return;
  laeuft = { liste:listenId, nr };
  audio.src = urls[song.datei];
  $('#titel').textContent = `${song.titel} · ${song.kuenstler}`;
  audio.play().catch(() => {});
}
function naechster() {
  const p = db.playlists.find(x => x.id === laeuft.liste);
  if (p?.songs.length) spiele(p.id, (laeuft.nr + 1) % p.songs.length);
}
// nur die Platte dreht sich, deren Musik gerade läuft
function drehen() {
  document.querySelectorAll('[data-vinyl]').forEach(v => v.classList.toggle('dreht', !audio.paused && v.dataset.vinyl === laeuft.liste));
  $('#play').textContent = audio.paused ? '▶︎' : '⏸︎';
  $('#play').setAttribute('aria-label', audio.paused ? 'play' : 'pause');
}
audio.addEventListener('play', drehen);
audio.addEventListener('pause', drehen);
audio.addEventListener('ended', naechster);
audio.volume = 0.7;
$('#lautstaerke').addEventListener('input', e => audio.volume = e.target.value);
$('#weiter').addEventListener('click', naechster);
$('#play').addEventListener('click', () => {
  if (audio.getAttribute('src')) return audio.paused ? audio.play() : audio.pause();
  const p = db.playlists.find(x => x.songs.length);
  if (p) spiele(p.id, 0); else alert('upload a song in Music first (logged in as owner).');
});

/* ===== 6. Klicks ===== */
const weg = (liste, id) => db[liste] = db[liste].filter(x => x.id !== id);
const stoppe = () => { audio.pause(); audio.removeAttribute('src'); laeuft = { liste:null, nr:0 }; $('#titel').textContent = 'nothing playing yet'; };

document.addEventListener('click', async ev => {
  const k = ev.target.closest('[data-tun]');
  if (!k) return;
  const { tun, id, nr } = k.dataset;
  if (tun === 'platte') { zeigeSongs(id); if (laeuft.liste !== id) spiele(id, 0); else if (audio.paused) audio.play(); return drehen(); }
  if (tun === 'song') return spiele(id, Number(nr));
  if (/Weg$/.test(tun) && !confirm('wait, delete this for real?')) return;

  if (tun === 'logout') { ich = null; localStorage.removeItem('angel-user'); }
  else if (!ich) return;
  else if (tun === 'favorit') ich.favoriten = ich.favoriten.includes(id) ? ich.favoriten.filter(f => f !== id) : [...ich.favoriten, id];
  else if (tun === 'kommentarWeg') { if (istOwner() || db.kommentare.find(x => x.id === id)?.von === ich.id) weg('kommentare', id); }
  else if (tun === 'beitragWeg') { if (darfBearbeiten(db.beitraege.find(x => x.id === id))) weg('beitraege', id); }
  else if (tun === 'kontoWeg') {
    if (istOwner()) return alert("the owner account can't be deleted.");
    db.kommentare = db.kommentare.filter(x => x.von !== ich.id);
    db.gaestebuch = db.gaestebuch.filter(x => x.von !== ich.id);
    weg('nutzer', ich.id); ich = null; localStorage.removeItem('angel-user');
  }
  else if (!istOwner()) return;
  else if (tun === 'freigeben') db.gaestebuch.find(g => g.id === id).frei = true;
  else if (tun === 'gastWeg') weg('gaestebuch', id);
  else if (tun === 'rolle') { const n = db.nutzer.find(x => x.id === id); n.rolle = n.rolle === 'editor' ? 'mitglied' : 'editor'; }
  else if (tun === 'sperren') { const n = db.nutzer.find(x => x.id === id); n.gesperrt = !n.gesperrt; }
  else if (tun === 'songWeg') { stoppe(); db.playlists.find(p => p.id === id).songs.splice(Number(nr), 1); }
  else if (tun === 'playlistWeg') { stoppe(); weg('playlists', id); offen = null; }
  await speichern();
  zeige();
});

/* ===== 7. Formulare ===== */
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.target, art = form.dataset.form, id = form.dataset.id;
  const f = Object.fromEntries(new FormData(form));

  if (art === 'registrieren') {
    const email = f.email.trim().toLowerCase();
    if (db.nutzer.some(n => n.email === email || n.name.toLowerCase() === f.name.trim().toLowerCase())) return alert('that email or username is already taken!');
    const salz = neueId();
    ich = { id:neueId(), name:f.name.trim(), email, salz, pw:await hash(f.pw, salz), rolle:db.nutzer.length ? 'mitglied' : 'owner', bio:'', seit:Date.now(), favoriten:[] };
    db.nutzer.push(ich); localStorage.setItem('angel-user', ich.id);
  } else if (art === 'login') {
    const n = db.nutzer.find(x => x.email === f.email.trim().toLowerCase());
    if (!n || n.pw !== await hash(f.pw, n.salz)) return alert("hmm, email or password doesn't match.");
    if (n.gesperrt) return alert('this account is blocked.');
    ich = n; localStorage.setItem('angel-user', n.id);
  } else if (!ich) return;
  else if (art === 'profil') {
    Object.assign(ich, { name:f.name.trim(), bio:f.bio, bild:await dateiSpeichern(f.bild) || ich.bild });
  } else if (art === 'kommentar') db.kommentare.push({ id:neueId(), beitrag:id, von:ich.id, text:f.text, zeit:Date.now() });
  else if (art === 'gast') { db.gaestebuch.push({ id:neueId(), von:ich.id, text:f.text, zeit:Date.now(), frei:istOwner() }); alert(istOwner() ? 'posted!' : 'thank u! your note is waiting for approval ♡'); }
  else if (art === 'beitrag') {
    let b = db.beitraege.find(x => x.id === id);
    if (!darfSchreiben() || (b && !darfBearbeiten(b))) return;
    if (!b) db.beitraege.push(b = { id:neueId(), zeit:Date.now(), autor:ich.id });
    Object.assign(b, { titel:f.titel, kategorie:f.kategorie, vorschau:f.vorschau, text:f.text, status:f.status, rahmen:!!f.rahmen,
      bild:f.ohneBild ? null : await dateiSpeichern(f.bild) || b.bild });
    await speichern();
    alert('saved ✨');
    location.hash = '#/dashboard';
  } else if (!istOwner()) return;
  else if (art === 'design') {
    const e = db.einstellungen;
    Object.assign(e, { ...f, hero:await dateiSpeichern(f.hero) || e.hero, heroRahmen:!!f.heroRahmen });
  } else if (art === 'playlist') db.playlists.push({ id:neueId(), name:f.name, cover:await dateiSpeichern(f.cover), songs:[] });
  else if (art === 'song') db.playlists.find(p => p.id === id).songs.push({ titel:f.titel, kuenstler:f.kuenstler, datei:await dateiSpeichern(f.datei) });
  await speichern();
  zeige();
});

start().catch(() => $('#inhalt').innerHTML = '<p>your browser is blocking storage. open this on a computer in Chrome or Firefox (not in private mode).</p>');
