import './style.css';
import { renderMarkdown, excerpt } from './markdown.js';
import { mountEditor } from './editor.js';
import { auth, db, configured } from './firebase.js';
import {
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile, sendPasswordResetEmail, sendEmailVerification,
  GoogleAuthProvider, signInWithPopup, getAdditionalUserInfo
} from 'firebase/auth';
import {
  collection, doc, addDoc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  query, orderBy, limit, serverTimestamp, getCountFromServer
} from 'firebase/firestore';

const CATS = ['Technology', 'Programming', 'Travel', 'Food', 'Education', 'Sports', 'Business'];
const PER_PAGE = 9;
const $ = (id) => document.getElementById(id);
const view = $('main');
let user = null;
let cache = [];
let cacheAt = 0;
let authReady = false;

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'post';
const fmt = (ts) => (ts && ts.toDate ? ts.toDate().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const readMins = (t) => Math.max(1, Math.round(t.trim().split(/\s+/).length / 200));
const safeImg = (u) => (/^https:\/\//i.test(u || '') ? u : '');
const avatar = (name) => { const n = String(name || '?').trim(); return `<span class="av av${(n.codePointAt(0) || 0) % 6}" aria-hidden="true">${esc(n.slice(0, 1).toUpperCase())}</span>`; };
const go = (hash) => { location.hash = hash; };

function toast(msg, action) {
  const t = $('toast');
  t.replaceChildren();
  const s = document.createElement('span');
  s.textContent = msg;
  t.append(s);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.className = 'link';
    b.addEventListener('click', action.fn);
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toast.timer);
  if (!action) toast.timer = setTimeout(() => { t.hidden = true; }, 4500);
}

function confirmDelete(message) {
  const d = $('dlg');
  $('dlgMsg').textContent = message;
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true });
    d.returnValue = 'no';
    d.showModal();
  });
}

function friendly(err) {
  const c = err && err.code ? err.code : '';
  const map = {
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
    'auth/weak-password': 'Choose a password with at least 6 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a bit and try again.',
    'auth/network-request-failed': 'No internet connection. Check your network and try again.',
    'auth/unauthorized-domain': 'This website address is not authorised in Firebase yet. See docs/FIREBASE_SETUP.md.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/popup-closed-by-user': '',
    'auth/cancelled-popup-request': '',
    'auth/operation-not-allowed': 'Google sign-in is not switched on in Firebase yet.',
    'permission-denied': 'You are not allowed to do that.',
    'unavailable': 'You appear to be offline. Try again when you are connected.'
  };
  return map[c] || 'Something went wrong. Please try again.';
}

const skeleton = '<div class="wrap"><div class="grid">' + '<div class="card skel"></div>'.repeat(6) + '</div></div>';

function setTitle(t) { document.title = t ? `${t} · Inkwell` : 'Inkwell · Write, read and share'; }

/* ---------- navigation ---------- */
function renderNav() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const links = [`<a href="#/">Home</a>`];
  if (user) {
    links.push(`<a href="#/write" class="btn small">Write</a>`);
    links.push(`<a href="#/profile">${esc(user.displayName || 'Account')}</a>`);
    links.push(`<button id="logout" class="link">Log out</button>`);
  } else if (configured) {
    links.push(`<a href="#/login" class="btn small">Log in</a>`);
  }
  links.push(`<button id="theme" class="icon" aria-label="Switch to ${dark ? 'light' : 'dark'} theme" aria-pressed="${dark}">${dark ? '☀' : '☾'}</button>`);
  $('nav').innerHTML = links.join('');
  const lo = $('logout');
  if (lo) lo.addEventListener('click', async () => { await signOut(auth); toast('You have been logged out.'); go('#/'); });
  $('theme').addEventListener('click', () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) { /* storage unavailable */ }
    renderNav();
  });
}

/* ---------- data ---------- */
async function loadPosts(force) {
  if (!force && cache.length && Date.now() - cacheAt < 60000) return cache;
  const snap = await getDocs(query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(100)));
  cache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  cacheAt = Date.now();
  return cache;
}

function cardHtml(p, featured) {
  const img = safeImg(p.imageUrl);
  const href = `#/post/${esc(p.id)}/${esc(slugify(p.title))}`;
  return `<article class="card${featured ? ' feat' : ''}">
    <a class="thumb" href="${href}" tabindex="-1" aria-hidden="true">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : `<div class="ph" data-cat="${esc(p.category)}"></div>`}</a>
    <div class="body">
      <a class="chip" data-cat="${esc(p.category)}" href="#/?cat=${encodeURIComponent(p.category)}">${esc(p.category)}</a>
      <h2><a href="${href}">${esc(p.title)}</a></h2>
      <p class="excerpt">${esc(excerpt(p.content, featured ? 220 : 120))}</p>
      <p class="byline">${avatar(p.authorName)}<span>${esc(p.authorName)}<small>${esc(fmt(p.createdAt))} · ${readMins(p.content)} min read</small></span></p>
    </div></article>`;
}

/* ---------- views ---------- */
async function homeView(params) {
  setTitle('');
  const q = (params.get('q') || '').trim().toLowerCase();
  const cat = params.get('cat') || '';
  const page = Math.max(1, parseInt(params.get('page') || '1', 10));
  view.innerHTML = skeleton;
  let posts;
  try { posts = await loadPosts(); } catch (e) { view.innerHTML = `<div class="wrap"><p class="err">Could not load articles. ${esc(friendly(e))}</p></div>`; return; }
  let list = posts;
  if (cat) list = list.filter((p) => p.category === cat);
  if (q) list = list.filter((p) => [p.title, p.authorName, p.category, p.content].join(' ').toLowerCase().includes(q));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const slice = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const link = (n) => `#/?${new URLSearchParams({ ...(q && { q }), ...(cat && { cat }), page: n })}`;
  view.innerHTML = `
    <section class="hero wrap">
      <h1>Stories worth <span class="ink">writing<svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9 C 60 2, 120 14, 180 6 S 270 4, 298 8"/></svg></span>.</h1>
      <p class="lede">Read fresh articles from the community, or create a free account and publish your own.</p>
      <form id="search" role="search" class="searchbar">
        <label for="q" class="sr">Search articles</label>
        <input id="q" type="search" placeholder="Search by title, author, category or keyword" value="${esc(q)}" autocomplete="off" enterkeyhint="search">
        <button class="btn">Search</button>
      </form>
      <div class="chips" role="group" aria-label="Categories">
        <a class="chip ${cat ? '' : 'on'}" href="#/" ${cat ? '' : 'aria-current="true"'}>All</a>
        ${CATS.map((c) => `<a class="chip ${c === cat ? 'on' : ''}" href="#/?cat=${encodeURIComponent(c)}" ${c === cat ? 'aria-current="true"' : ''}>${c}</a>`).join('')}
      </div>
    </section>
    <section class="wrap" aria-label="Articles">
      <h2 class="sr">${q || cat ? 'Results' : 'Latest articles'}</h2>
      ${slice.length ? `<div class="grid">${slice.map((p, i) => cardHtml(p, i === 0 && page === 1 && !q && !cat)).join('')}</div>` :
        `<div class="empty"><p>${posts.length ? 'No articles match your search.' : 'No articles yet. Be the first to publish one.'}</p><a class="btn" href="${user ? '#/write' : '#/login'}">Write an article</a></div>`}
      ${pages > 1 ? `<nav class="pager" aria-label="Pages">${page > 1 ? `<a class="btn ghost" href="${link(page - 1)}">← Newer</a>` : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? `<a class="btn ghost" href="${link(page + 1)}">Older →</a>` : '<span></span>'}</nav>` : ''}
    </section>`;
  $('search').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('q').value.trim();
    go(`#/?${new URLSearchParams({ ...(v && { q: v }), ...(cat && { cat }) })}`);
  });
}

async function postView(id) {
  view.innerHTML = '<div class="wrap narrow"><div class="skel line"></div><div class="skel line"></div><div class="skel line"></div></div>';
  let snap;
  try { snap = await getDoc(doc(db, 'posts', id)); } catch (e) { view.innerHTML = `<div class="wrap"><p class="err">${esc(friendly(e))}</p></div>`; return; }
  if (!snap.exists()) return notFound();
  const p = { id, ...snap.data() };
  setTitle(p.title);
  const mine = user && user.uid === p.authorId;
  const img = safeImg(p.imageUrl);
  let count = 0; let liked = false; let comments = [];
  try {
    const [c, cs] = await Promise.all([
      getCountFromServer(collection(db, 'posts', id, 'likes')),
      getDocs(query(collection(db, 'posts', id, 'comments'), orderBy('createdAt', 'asc'), limit(100)))
    ]);
    count = c.data().count;
    comments = cs.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (user) liked = (await getDoc(doc(db, 'posts', id, 'likes', user.uid))).exists();
  } catch (e) { /* show the post even if extras fail */ }
  const related = (cache.length ? cache : []).filter((x) => x.category === p.category && x.id !== id).slice(0, 3);

  view.innerHTML = `<article class="wrap narrow post">
    <a class="chip" data-cat="${esc(p.category)}" href="#/?cat=${encodeURIComponent(p.category)}">${esc(p.category)}</a>
    <h1>${esc(p.title)}</h1>
    <p class="byline big">${avatar(p.authorName)}<span>${esc(p.authorName)}<small>${esc(fmt(p.createdAt))}${p.updatedAt ? ' (updated)' : ''} · ${readMins(p.content)} min read</small></span></p>
    ${img ? `<img class="hero-img" src="${esc(img)}" alt="" decoding="async">` : ''}
    <div class="prose">${renderMarkdown(p.content)}</div>
    <div class="actions">
      <button id="like" class="btn ghost" aria-pressed="${liked}" ${user ? '' : 'data-guest="1"'}>${liked ? '♥ Liked' : '♡ Like'} · <span id="count">${count}</span></button>
      <button id="share" class="btn ghost">Share</button>
      ${mine ? `<a class="btn ghost" href="#/edit/${esc(id)}">Edit</a><button id="del" class="btn danger">Delete</button>` : ''}
    </div>
    <section aria-labelledby="ch"><h2 id="ch">Comments (${comments.length})</h2>
      <ul class="comments">${comments.map((c) => `<li data-id="${esc(c.id)}"><p class="byline">${avatar(c.authorName)}<span>${esc(c.authorName)}<small>${esc(fmt(c.createdAt))}</small></span></p><p class="cm">${esc(c.message)}</p>
        ${user && (user.uid === c.authorId) ? `<button class="link edit">Edit</button> ` : ''}${user && (user.uid === c.authorId || mine) ? `<button class="link rm">Delete</button>` : ''}</li>`).join('') || '<li class="muted">No comments yet.</li>'}</ul>
      ${user ? `<form id="cform"><label for="msg">Add a comment</label><textarea id="msg" required maxlength="1000" rows="3"></textarea><button class="btn">Post comment</button></form>` : `<p><a href="#/login">Log in</a> to like and comment.</p>`}
    </section>
    ${related.length ? `<section><h2>Related articles</h2><div class="grid">${related.map(cardHtml).join('')}</div></section>` : ''}
  </article>`;

  $('share').addEventListener('click', async () => {
    const data = { title: p.title, url: location.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(location.href); toast('Link copied.'); } } catch (e) { /* cancelled */ }
  });
  $('like').addEventListener('click', async () => {
    if (!user) return go('#/login');
    const ref = doc(db, 'posts', id, 'likes', user.uid);
    try {
      if (liked) { await deleteDoc(ref); count -= 1; } else { await setDoc(ref, { at: serverTimestamp() }); count += 1; }
      liked = !liked;
      $('like').setAttribute('aria-pressed', String(liked));
      $('like').innerHTML = `${liked ? '♥ Liked' : '♡ Like'} · <span id="count">${count}</span>`;
    } catch (e) { toast(friendly(e)); }
  });
  const del = $('del');
  if (del) del.addEventListener('click', async () => {
    if (!(await confirmDelete('Delete this article permanently? This cannot be undone.'))) return;
    try {
      const cs = await getDocs(collection(db, 'posts', id, 'comments'));
      await Promise.all(cs.docs.map((d) => deleteDoc(d.ref)));
      await deleteDoc(doc(db, 'posts', id));
      cache = []; toast('Article deleted.'); go('#/');
    } catch (e) { toast(friendly(e)); }
  });
  const form = $('cform');
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = $('msg').value.trim();
    if (!message) return;
    try {
      await addDoc(collection(db, 'posts', id, 'comments'), { message, authorId: user.uid, authorName: user.displayName || 'Reader', createdAt: serverTimestamp() });
      postView(id);
    } catch (err) { toast(friendly(err)); }
  });
  view.querySelectorAll('.comments li[data-id]').forEach((li) => {
    const cid = li.dataset.id;
    const rm = li.querySelector('.rm');
    if (rm) rm.addEventListener('click', async () => {
      if (!(await confirmDelete('Delete this comment?'))) return;
      try { await deleteDoc(doc(db, 'posts', id, 'comments', cid)); postView(id); } catch (err) { toast(friendly(err)); }
    });
    const ed = li.querySelector('.edit');
    if (ed) ed.addEventListener('click', () => {
      const cm = li.querySelector('.cm');
      const old = cm.textContent;
      li.innerHTML = `<label class="sr" for="e${esc(cid)}">Edit comment</label><textarea id="e${esc(cid)}" maxlength="1000" rows="3"></textarea><button class="btn small save">Save</button> <button class="link cancel">Cancel</button>`;
      const ta = li.querySelector('textarea');
      ta.value = old; ta.focus();
      li.querySelector('.cancel').addEventListener('click', () => postView(id));
      li.querySelector('.save').addEventListener('click', async () => {
        const message = ta.value.trim();
        if (!message) return;
        try { await updateDoc(doc(db, 'posts', id, 'comments', cid), { message }); postView(id); } catch (err) { toast(friendly(err)); }
      });
    });
  });
}

async function editorView(id) {
  if (!user) return go('#/login');
  let p = { title: '', content: '', category: CATS[0], imageUrl: '' };
  let restored = false;
  if (id) {
    const snap = await getDoc(doc(db, 'posts', id));
    if (!snap.exists()) return notFound();
    p = snap.data();
    if (p.authorId !== user.uid) { toast('You can only edit your own posts.'); return go('#/'); }
  } else {
    try { const d = JSON.parse(localStorage.getItem('draft:new') || 'null'); if (d && (d.title || d.content)) { p = { ...p, ...d }; restored = true; } } catch (e) { /* no draft */ }
  }
  setTitle(id ? 'Edit article' : 'Write an article');
  view.innerHTML = `<div class="wrap editor"><form id="pform" novalidate>
    <h1 class="sr">${id ? 'Edit article' : 'Write an article'}</h1>
    <label for="t" class="sr">Title</label>
    <input id="t" class="ed-title" placeholder="Article title" required minlength="3" maxlength="120" value="${esc(p.title)}" autocomplete="off">
    <div class="ed-meta">
      <div><label for="c">Category</label><select id="c">${CATS.map((c) => `<option ${c === p.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="grow"><label for="i">Featured image link (optional, https://…)</label><input id="i" type="url" inputmode="url" maxlength="500" value="${esc(p.imageUrl || '')}" placeholder="https://…"></div>
    </div>
    <div id="cover" class="cover" hidden></div>
    <div class="ed" id="ed" data-tab="write">
      <div class="ed-bar" id="bar" role="toolbar" aria-label="Formatting tools"></div>
      <div class="ed-tabs" role="tablist" aria-label="Editor view">
        <button type="button" role="tab" id="tw" aria-selected="true" aria-controls="pw">Write</button>
        <button type="button" role="tab" id="tp" aria-selected="false" aria-controls="pp">Preview</button>
      </div>
      <div class="ed-panes">
        <div class="ed-pane" id="pw" role="tabpanel" aria-labelledby="tw"><label for="b" class="sr">Article body</label><textarea id="b" required maxlength="20000" placeholder="Tell your story. Select text and use the toolbar, or type **bold**, *italic*, # Heading…">${esc(p.content)}</textarea></div>
        <div class="ed-pane prose" id="pp" role="tabpanel" aria-labelledby="tp"></div>
      </div>
      <div class="ed-foot"><span id="stats"></span><span class="muted">Shortcuts: Ctrl+B bold · Ctrl+I italic · Ctrl+K link</span></div>
    </div>
    <p id="perr" class="err" role="alert" hidden></p>
    <div class="row"><button class="btn" id="save">${id ? 'Save changes' : 'Publish'}</button><a class="btn ghost" href="#/">Cancel</a>${restored ? '<span class="muted">Draft restored from this device.</span>' : ''}</div>
  </form></div>`;
  const ta = $('b'); const ed = $('ed');
  mountEditor({ bar: $('bar'), ta, preview: $('pp'), notify: toast });
  const setTab = (t) => { ed.dataset.tab = t; $('tw').setAttribute('aria-selected', String(t === 'write')); $('tp').setAttribute('aria-selected', String(t === 'preview')); };
  $('tw').addEventListener('click', () => { setTab('write'); ta.focus(); });
  $('tp').addEventListener('click', () => setTab('preview'));
  const stats = () => { const w = ta.value.trim().split(/\s+/).filter(Boolean).length; $('stats').textContent = `${w} word${w === 1 ? '' : 's'} · ${readMins(ta.value || ' ')} min read`; };
  const cover = () => {
    const u = safeImg($('i').value.trim()); const box = $('cover');
    box.replaceChildren(); box.hidden = !u;
    if (!u) return;
    const im = document.createElement('img'); im.alt = 'Featured image preview'; im.src = u;
    im.addEventListener('error', () => { box.hidden = true; });
    box.append(im);
  };
  let dt;
  const saveDraft = () => {
    if (id) return;
    clearTimeout(dt);
    dt = setTimeout(() => { try { localStorage.setItem('draft:new', JSON.stringify({ title: $('t').value, content: ta.value, category: $('c').value, imageUrl: $('i').value })); } catch (e) { /* storage unavailable */ } }, 500);
  };
  ['t', 'b', 'c', 'i'].forEach((k) => $(k).addEventListener('input', saveDraft));
  $('c').addEventListener('change', saveDraft);
  ta.addEventListener('input', stats); $('i').addEventListener('change', cover);
  stats(); cover();
  $('pform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('t').value.trim(); const content = ta.value.trim();
    const imageUrl = $('i').value.trim(); const category = $('c').value;
    const err = $('perr'); err.hidden = true;
    if (title.length < 3) return showErr(err, 'Please enter a title of at least 3 characters.');
    if (!content) return showErr(err, 'Please write something in the article.');
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) return showErr(err, 'The image link must start with https://');
    const btn = $('save'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (id) {
        await updateDoc(doc(db, 'posts', id), { title, content, category, imageUrl, updatedAt: serverTimestamp() });
        cache = []; toast('Changes saved.'); go(`#/post/${id}/${slugify(title)}`);
      } else {
        const ref = await addDoc(collection(db, 'posts'), { title, content, category, imageUrl, authorId: user.uid, authorName: user.displayName || 'Anonymous', createdAt: serverTimestamp() });
        clearTimeout(dt); try { localStorage.removeItem('draft:new'); } catch (ex) { /* ignore */ }
        cache = []; toast('Published!'); go(`#/post/${ref.id}/${slugify(title)}`);
      }
    } catch (ex) { showErr(err, friendly(ex)); btn.disabled = false; btn.textContent = id ? 'Save changes' : 'Publish'; }
  });
}

function showErr(el, msg) { el.textContent = msg; el.hidden = false; }

function authView(mode) {
  if (user) return go('#/');
  const reg = mode === 'register';
  setTitle(reg ? 'Create account' : 'Log in');
  view.innerHTML = `<div class="wrap narrow"><h1>${reg ? 'Create your account' : 'Welcome back'}</h1>
    <form id="aform" class="form" novalidate>
      ${reg ? `<label for="n">Display name</label><input id="n" autocomplete="name" required maxlength="60">` : ''}
      <label for="e">Email</label><input id="e" type="email" autocomplete="email" inputmode="email" required>
      <label for="p">Password</label><input id="p" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="6">
      <p id="aerr" class="err" role="alert" hidden></p>
      <button class="btn" id="go">${reg ? 'Create account' : 'Log in'}</button>
    </form>
    <p class="or"><span>or</span></p>
    <button id="google" class="btn ghost wide" type="button">Continue with Google</button>
    <p>${reg ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/register">Create an account</a> · <button id="forgot" class="link">Forgot password?</button>'}</p></div>`;
  $('aform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('e').value.trim(); const pw = $('p').value; const err = $('aerr'); err.hidden = true;
    const name = reg ? $('n').value.trim() : '';
    if (!email || pw.length < 6 || (reg && !name)) return showErr(err, 'Please fill in every field. Passwords need at least 6 characters.');
    const btn = $('go'); btn.disabled = true; btn.textContent = 'Please wait…';
    try {
      if (reg) {
        const cred = await createUserWithEmailAndPassword(auth, email, pw);
        await updateProfile(cred.user, { displayName: name });
        await setDoc(doc(db, 'users', cred.user.uid), { name, bio: '' });
        sendEmailVerification(cred.user).catch(() => {});
        toast('Account created. Check your email to verify your address.');
      } else { await signInWithEmailAndPassword(auth, email, pw); }
      go('#/');
    } catch (ex) { showErr(err, friendly(ex)); btn.disabled = false; btn.textContent = reg ? 'Create account' : 'Log in'; }
  });
  $('google').addEventListener('click', async () => {
    const err = $('aerr'); err.hidden = true;
    const btn = $('google'); btn.disabled = true;
    try {
      const res = await signInWithPopup(auth, new GoogleAuthProvider());
      const info = getAdditionalUserInfo(res);
      if (info && info.isNewUser) {
        await setDoc(doc(db, 'users', res.user.uid), { name: (res.user.displayName || 'Reader').slice(0, 60), bio: '' }).catch(() => {});
      }
      go('#/');
    } catch (ex) { const m = friendly(ex); if (ex && ex.code && m) showErr(err, m); btn.disabled = false; }
  });
  const fg = $('forgot');
  if (fg) fg.addEventListener('click', async () => {
    const email = $('e').value.trim();
    if (!email) return showErr($('aerr'), 'Type your email above first, then press “Forgot password?”.');
    try { await sendPasswordResetEmail(auth, email); toast('Password reset email sent.'); } catch (ex) { showErr($('aerr'), friendly(ex)); }
  });
}

async function profileView() {
  if (!user) return go('#/login');
  setTitle('Your profile');
  let bio = '';
  try { const s = await getDoc(doc(db, 'users', user.uid)); if (s.exists()) bio = s.data().bio || ''; } catch (e) { /* ignore */ }
  const mine = (await loadPosts(true).catch(() => [])).filter((p) => p.authorId === user.uid);
  view.innerHTML = `<div class="wrap narrow"><h1>Your profile</h1>
    <p class="muted">${esc(user.email)} ${user.emailVerified ? '· verified' : '· not verified yet'}</p>
    <form id="prof" class="form">
      <label for="n">Display name</label><input id="n" required maxlength="60" value="${esc(user.displayName || '')}">
      <label for="b">Short bio</label><textarea id="b" rows="3" maxlength="300">${esc(bio)}</textarea>
      <button class="btn">Save profile</button>
    </form>
    <h2>Your articles (${mine.length})</h2>
    ${mine.length ? `<div class="grid">${mine.map(cardHtml).join('')}</div>` : '<p class="muted">You have not published anything yet.</p>'}</div>`;
  $('prof').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('n').value.trim(); if (!name) return;
    try {
      await updateProfile(user, { displayName: name });
      await setDoc(doc(db, 'users', user.uid), { name, bio: $('b').value.trim() });
      renderNav(); toast('Profile saved. New posts will use your new name.');
    } catch (ex) { toast(friendly(ex)); }
  });
}

function notFound() {
  setTitle('Not found');
  view.innerHTML = '<div class="wrap empty"><h1>Page not found</h1><p>We could not find that page.</p><a class="btn" href="#/">Back to home</a></div>';
}

function setupNeeded() {
  view.innerHTML = '<div class="wrap narrow"><h1>Almost there</h1><p>This site is built, but it is not connected to Firebase yet. Follow <strong>docs/FIREBASE_SETUP.md</strong> to add the four Firebase secrets, then run the deployment again.</p></div>';
}

/* ---------- router ---------- */
async function route() {
  window.scrollTo(0, 0);
  if (!configured) { renderNav(); return setupNeeded(); }
  if (!authReady) return;
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  try {
    if (!parts.length) await homeView(new URLSearchParams(qs || ''));
    else if (parts[0] === 'post' && parts[1]) await postView(parts[1]);
    else if (parts[0] === 'write') await editorView(null);
    else if (parts[0] === 'edit' && parts[1]) await editorView(parts[1]);
    else if (parts[0] === 'login') authView('login');
    else if (parts[0] === 'register') authView('register');
    else if (parts[0] === 'profile') await profileView();
    else notFound();
  } catch (e) { view.innerHTML = `<div class="wrap"><p class="err">${esc(friendly(e))}</p></div>`; }
  view.focus({ preventScroll: true });
}

window.addEventListener('hashchange', route);
window.addEventListener('scroll', () => {
  const h = document.documentElement;
  const max = h.scrollHeight - h.clientHeight;
  $('progress').style.width = max > 0 ? `${Math.min(100, (h.scrollTop / max) * 100)}%` : '0';
}, { passive: true });

if (configured) {
  onAuthStateChanged(auth, (u) => { user = u; authReady = true; renderNav(); route(); });
} else { renderNav(); route(); }

/* ---------- PWA ---------- */
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('install').hidden = false; });
$('install').addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt(); await deferred.userChoice; deferred = null; $('install').hidden = true;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; });
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) $('ios').hidden = false;

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const prompt = (w) => toast('A new version is available.', { label: 'Refresh', fn: () => w.postMessage('SKIP_WAITING') });
      if (reg.waiting && navigator.serviceWorker.controller) prompt(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) prompt(w); });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    } catch (e) { /* offline support is optional */ }
  });
}
window.addEventListener('offline', () => toast('You are offline. Some actions will not work.'));
