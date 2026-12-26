const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY), $ = id => document.getElementById(id);
let me, names = {}, pages = [], marks = new Set(), cur = 1, bag = [];
const ACTS = ['Exchange three songs','Draw something in five minutes','Photograph something blue','Write a story together, one line each','Invent a conspiracy theory about a spoon','Describe each other as weather','Design a cover for a book that does not exist','Make a 30-second documentary about something ordinary','Find an object that matches your mood','Watch a film from a genre you never pick','Write a poem using five random words','Make something using only three colours','Discuss: is a hotdog a sandwich?','Take a short walk and report one odd thing','Play a quick online game'];
const say = t => $('status').textContent = t;
const check = r => { if (r.error) { say('Not saved: ' + r.error.message); alert(r.error.message); throw r.error } return r.data };
const el = (tag, text, parent) => { const e = document.createElement(tag); e.textContent = text ?? ''; parent?.append(e); return e };
const show = id => ['hello','login','app'].forEach(s => $(s).hidden = s !== id);
const draft = () => 'draft:' + me + ':' + cur;

async function start() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return show('login');
  me = session.user.id;
  check(await db.from('members').select()).forEach(m => names[m.user_id] = m.name);
  if (!names[me]) { alert('This account is not invited.'); return db.auth.signOut() }
  pages = check(await db.from('pages').select().order('n'));
  marks = new Set(check(await db.from('bookmarks').select()).map(b => b.page));
  if (names[me] === 'Senpai' && !localStorage.getItem('greeted')) {
    show('hello');
    for (let i = 0; i < 40; i++) { const c = el('i', '', $('confetti')); c.style.cssText = `left:${Math.random()*100}vw;animation-delay:${Math.random()*2}s;background:${['#7891a8','#b8862f','#24344f'][i%3]}` }
  } else { show('app'); open_(1) }
}
async function open_(n) {
  cur = n; const p = pages[n - 1];
  $('list').hidden = true; $('page').hidden = false;
  $('page').classList.remove('turn'); void $('page').offsetWidth; $('page').classList.add('turn');
  $('num').textContent = `Page ${n} of 100, ${p.category}`; $('title').textContent = p.title; $('prompt').textContent = p.prompt || '';
  $('day').value = p.day || ''; $('mark').textContent = marks.has(n) ? 'Bookmarked' : 'Bookmark';
  $('text').value = localStorage.getItem(draft()) || ''; say($('text').value ? 'Draft restored from this device' : '');
  wipe(); await load();
}
async function load() {
  const n = cur, rows = check(await db.from('entries').select().eq('page', n).order('created_at'));
  const urls = await Promise.all(rows.map(async r => r.path ? (await db.storage.from('media').createSignedUrl(r.path, 3600)).data?.signedUrl : null));
  if (n !== cur) return;
  $('entries').replaceChildren();
  rows.forEach((r, i) => {
    const a = el('article', '', $('entries'));
    el('small', `${names[r.author]}, ${new Date(r.created_at).toLocaleString()}${r.updated_at !== r.created_at ? ' (edited)' : ''}\n`, a);
    if (r.kind === 'photo' || r.kind === 'drawing') { const m = el('img', '', a); m.src = urls[i]; m.alt = r.body || r.kind }
    if (r.kind === 'voice') { const m = el('audio', '', a); m.controls = true; m.src = urls[i] }
    if (r.kind === 'task') { const c = el('input', '', a); c.type = 'checkbox'; c.checked = r.done; c.onchange = async () => { check(await db.rpc('toggle_done', { entry: r.id })); load() } }
    String(r.body || '').split(/(https?:\/\/\S+)/).forEach((s, j) => { if (j % 2) { const l = el('a', s, a); l.href = s; l.target = '_blank'; l.rel = 'noopener' } else a.append(s) });
    if (r.author === me) {
      const bar = el('nav', '', a);
      el('button', r.path ? 'Caption' : 'Edit', bar).onclick = async () => { const body = prompt('Edit', r.body || ''); if (body !== null) { check(await db.from('entries').update({ body }).eq('id', r.id)); load() } };
      el('button', 'Delete', bar).onclick = async () => { if (!confirm('Delete this for good?')) return; check(await db.from('entries').delete().eq('id', r.id)); if (r.path) await db.storage.from('media').remove([r.path]); load() };
    }
  });
  if (!rows.length) el('p', 'A blank page. That is perfectly allowed.', $('entries'));
}
async function add(kind, body, path, page = cur) { check(await db.from('entries').insert({ page, kind, body, path })); say('Synced to the server'); await load() }
async function post(kind) {
  const body = $('text').value.trim(), key = draft(); if (!body) return;
  $('save').disabled = $('task').disabled = true; say('Saving…');
  try { await add(kind, body); localStorage.removeItem(key); $('text').value = '' } finally { $('save').disabled = $('task').disabled = false }
}
async function upload(kind, blob, page = cur) {
  if (blob.size > 10485760) return alert('Files must be under 10 MB.');
  const type = blob.type.split(';')[0], path = `${me}/${crypto.randomUUID()}.${type.split('/')[1]}`;
  say('Uploading…'); check(await db.storage.from('media').upload(path, blob, { contentType: type }));
  await add(kind, '', path, page); say('Uploaded to the server');
}
$('save').onclick = () => post('text'); $('task').onclick = () => post('task');
$('text').oninput = () => { localStorage.setItem(draft(), $('text').value); say('Draft kept on this device, not yet synced') };
$('dice').onclick = () => { const a = ACTS[Math.random() * ACTS.length | 0]; if (confirm(a + '\n\nAdd it to this page? (Cancel to skip)')) add('task', '🎲 ' + a) };
$('photo').onchange = async e => { const page = cur; for (const f of e.target.files) if (confirm(`Upload ${f.name}?`)) await upload('photo', f, page); e.target.value = '' };
$('day').onchange = async () => { const p = pages[cur-1]; p.day = $('day').value || null; check(await db.from('pages').update({ day: p.day }).eq('n', p.n)) };
$('mark').onclick = async () => { const had = marks.has(cur); check(had ? await db.from('bookmarks').delete().eq('page', cur).eq('user_id', me) : await db.from('bookmarks').insert({ page: cur })); had ? marks.delete(cur) : marks.add(cur); $('mark').textContent = had ? 'Bookmark' : 'Bookmarked' };

// Navigation
$('prev').onclick = () => open_(cur === 1 ? 100 : cur - 1); $('next').onclick = () => open_(cur % 100 + 1);
$('rand').onclick = () => { if (!bag.length) bag = pages.map(p => p.n).filter(n => n !== cur).sort(() => Math.random() - .5); open_(bag.pop()) };
function list(items, heading) {
  $('page').hidden = true; $('list').hidden = false; $('list').replaceChildren(); el('h3', heading, $('list'));
  items.forEach(p => el('button', `${p.n}. ${p.title} (${p.category})`, $('list')).onclick = () => open_(p.n));
  $('list').querySelectorAll('button').forEach(b => b.className = 'wide');
  if (!items.length) el('p', 'Nothing here yet.', $('list'));
}
$('toc').onclick = () => list(pages, 'Contents');
$('marks').onclick = () => list(pages.filter(p => marks.has(p.n)), 'Bookmarks');
$('search').onchange = async () => {
  const q = $('search').value.trim().toLowerCase(); if (!q) return;
  if (+q >= 1 && +q <= 100 && Number.isInteger(+q)) return open_(+q);
  const hits = new Set(check(await db.from('entries').select('page').ilike('body', `%${q}%`)).map(r => r.page));
  list(pages.filter(p => hits.has(p.n) || (p.title + p.category + p.prompt).toLowerCase().includes(q)), 'Search results');
};
$('week').onclick = async () => {
  const rows = check(await db.from('entries').select().gte('created_at', new Date(Date.now() - 6048e5).toISOString()));
  list(pages.filter(p => rows.some(r => r.page === p.n)), 'The last 7 days');
  Object.entries(names).forEach(([id, name]) => {
    const mine = rows.filter(r => r.author === id), c = k => mine.filter(r => r.kind === k).length;
    el('p', `${name}: ${mine.length} entries (${c('text')} written, ${c('photo')} photos, ${c('drawing')} drawings, ${c('voice')} voice notes, ${c('task')} to-dos, ${mine.filter(r => r.done).length} of them done)`, $('list'));
  });
};
$('backup').onclick = async () => {
  const entries = check(await db.from('entries').select().order('created_at'));
  const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ names, pages, entries }, null, 2)])); a.download = 'archive.json'; a.click();
};

// Drawing
const pad = $('pad'), g = pad.getContext('2d'); let past = [], future = [], erasing = false, down = false;
const snap = () => g.getImageData(0, 0, 800, 600);
function wipe() { g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600); past = []; future = [] }
const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * 800 / r.width, (e.clientY - r.top) * 600 / r.height] };
pad.onpointerdown = e => { down = true; pad.setPointerCapture(e.pointerId); past.push(snap()); if (past.length > 20) past.shift(); future = []; g.beginPath(); g.moveTo(...at(e)) };
pad.onpointermove = e => { if (!down) return; g.strokeStyle = erasing ? '#fff' : $('color').value; g.lineWidth = $('size').value; g.lineCap = g.lineJoin = 'round'; g.lineTo(...at(e)); g.stroke() };
pad.onpointerup = pad.onpointercancel = () => down = false;
$('erase').onclick = () => { erasing = !erasing; $('erase').textContent = erasing ? 'Use pen' : 'Eraser' };
const step = (from, to) => { if (from.length) { to.push(snap()); g.putImageData(from.pop(), 0, 0) } };
$('undo').onclick = () => step(past, future); $('redo').onclick = () => step(future, past);
$('clear').onclick = () => { if (confirm('Clear the drawing?')) { past.push(snap()); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600) } };
$('savedraw').onclick = () => { const page = cur; pad.toBlob(b => upload('drawing', b, page)) };
$('dl').onclick = () => { const a = el('a'); a.href = pad.toDataURL(); a.download = `page-${cur}.png`; a.click() };

// Voice
let rec, clip, clipPage;
$('rec').onclick = async () => {
  if (rec?.state === 'recording') return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), chunks = [];
    rec = new MediaRecorder(stream); clipPage = cur;
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); clip = new Blob(chunks, { type: rec.mimeType }); $('preview').src = URL.createObjectURL(clip); $('preview').hidden = $('upvoice').hidden = false; say('Preview ready') };
    rec.start(); say('Recording…');
  } catch { alert('Recording is unavailable. Check microphone permission or try another browser.') }
};
$('pause').onclick = () => { if (rec?.state === 'recording') { rec.pause(); say('Paused') } else if (rec?.state === 'paused') { rec.resume(); say('Recording…') } };
$('stop').onclick = () => { if (rec && rec.state !== 'inactive') rec.stop() };
$('upvoice').onclick = async () => { await upload('voice', clip, clipPage); $('preview').hidden = $('upvoice').hidden = true };

$('enter').onclick = () => { localStorage.setItem('greeted', '1'); show('app'); open_(1) };
$('skip').onclick = () => $('confetti').replaceChildren();
$('signin').onclick = async () => { check(await db.auth.signInWithPassword({ email: $('email').value, password: $('pw').value })); start() };
$('signup').onclick = async () => {
  const { data, error } = await db.auth.signUp({ email: $('email').value, password: $('pw').value });
  if (error) return alert(error.message);
  if (!data.session) return alert('Account not ready. Ask your Kohai to turn off email confirmation.');
  start();
};
$('out').onclick = async () => { await db.auth.signOut(); location.reload() };
start();
