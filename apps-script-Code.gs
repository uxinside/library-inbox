/**
 * 작은 도서관 입고 앱 — 구글 시트 '입고 대기' 연결 (Apps Script 웹앱)
 *
 * 폰 앱(GitHub Pages)이 이 웹앱으로 기록과 사진을 보낸다.
 * - 기록: 이 스프레드시트의 '입고 대기' 탭에 한 줄씩
 * - 사진: 볼트 ReaDelight/3. 지식노트/_시스템/입고사진/ 폴더에
 * - 처리 대기 목록: 볼트 _시스템/입고대기.json (주간 '서재 동기화'가 읽어 앱에 반영)
 * - 서재 목록: 볼트 _시스템/서재_목록.json (동기화가 씀) → 폰 앱의 '있나 확인'에 씀
 *
 * - 페이지 찍기: 사진 글자 읽기(action ocr), 확인한 글과 사진은 볼트 _시스템/페이지찍기/ 폴더에
 *   밤 동기화가 노트로 옮긴 뒤 처리.json 에 적으면, 7일 뒤 사진을 휴지통으로 보낸다.
 *
 * 처음 한 번: 편집기에서 setup 을 실행해 비밀 키를 만들고, 웹앱으로 배포한다.
 */
const SHEET = '입고 대기';
const SPREADSHEET_ID = '1sF9DSeLFCQzd-68JqRcVp3qK0gK9AN0rTQR_DxTN0O4'; // 구글 시트 '작은 도서관'
const HEAD = ['id', '시각', '종류', 'ISBN', '제목', '저자', '금액', '곳', '메모', '사진', '상태', '처리 메모'];

function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', Utilities.getUuid().replace(/-/g, ''));
  sheet_();
  sys_();
  Logger.log('비밀 키: ' + p.getProperty('KEY'));
}

function doGet(e) {
  const q = e.parameter || {};
  if (!ok_(q.key)) return out_({ ok: false, error: 'key' });
  applyDone_();
  if (q.action === 'list') {
    try { cleanPages_(); } catch (err) {}
    const f = file_(sys_(), '서재_목록.json');
    return out_({ ok: true, list: f ? JSON.parse(f.getBlob().getDataAsString('UTF-8')) : null, pages: pageResults_(), pend: pend_() });
  }
  if (q.action === 'pending') return out_({ ok: true, rows: rows_().filter(r => r['상태'] === '대기') });
  return out_({ ok: true, hello: '작은 도서관 입고' });
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'json' }); }
  if (!ok_(body.key)) return out_({ ok: false, error: 'key' });
  if (body.action === 'book') { try { return out_({ ok: true, book: book_(body.isbn, body.item) }); } catch (err) { return out_({ ok: false, error: String(err) }); } }
  if (body.action === 'find') { try { return out_({ ok: true, books: find_([String(body.q || '').slice(0, 80)]).slice(0, 12) }); } catch (err) { return out_({ ok: false, error: String(err) }); } }
  if (body.action === 'cover') { try { return out_({ ok: true, books: cover_(ocr_(body.image)) }); } catch (err) { return out_({ ok: false, error: String(err) }); } }
  if (body.action === 'ocr') { try { return out_({ ok: true, text: ocr_(body.image) }); } catch (err) { return out_({ ok: false, error: String(err) }); } }
  if (body.action === 'keep') { setKeep_(String(body.id || ''), !!body.keep); return out_({ ok: true }); }
  if (body.action === 'answer') { setAnswer_(String(body.id || ''), String(body.text || '').slice(0, 4000)); return out_({ ok: true }); }
  if (body.action === 'page') { savePage_(body.page || {}); return out_({ ok: true, saved: [body.page.id] }); }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    applyDone_();
    const sh = sheet_();
    const have = new Set(sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(r => String(r[0])));
    const saved = [];
    for (const it of (body.items || [])) {
      if (!it.id || have.has(it.id)) { saved.push(it.id); continue; }
      const IN = ['구입', '증정', '위시'];
      if (it.isbn && IN.indexOf(it.kind) >= 0) { // 같은 책을 두 번 들이면 앞 기록의 빈칸만 채운다
        const n = sh.getLastRow() - 1, V = n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [], k = V.findIndex(r => r[10] === '대기' && r[2] === it.kind && String(r[3]).replace(/\D/g, '') === String(it.isbn));
        if (k >= 0) { [it.title, it.author, it.amount, it.store, it.memo].forEach((v, j) => { if (v && !V[k][4 + j]) sh.getRange(k + 2, 5 + j).setValue(v); }); saved.push(it.id); continue; }
      }
      let photo = '';
      if (it.photo && /^data:image\//.test(it.photo)) {
        const m = it.photo.match(/^data:(image\/\w+);base64,(.*)$/);
        const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], it.id + '.jpg');
        photo = photos_().createFile(blob).getName();
      }
      sh.appendRow([it.id, it.at || new Date().toISOString(), it.kind || '', it.isbn ? "'" + it.isbn : '', it.title || '', it.author || '',
        it.amount || '', it.store || '', it.memo || '', photo, '대기', '']);
      have.add(it.id); saved.push(it.id);
    }
    writePending_();
    return out_({ ok: true, saved });
  } finally { lock.releaseLock(); }
}

// ---------- helpers
function ok_(k) { const key = PropertiesService.getScriptProperties().getProperty('KEY'); return key && k === key; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(SHEET);
  if (!sh) { sh = ss.insertSheet(SHEET); sh.appendRow(HEAD); sh.setFrozenRows(1); sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold'); }
  return sh;
}
function rows_() {
  const sh = sheet_(); const n = sh.getLastRow() - 1; if (n < 1) return [];
  return sh.getRange(2, 1, n, HEAD.length).getValues().map(r => Object.fromEntries(HEAD.map((h, i) => [h, r[i] instanceof Date ? r[i].toISOString() : String(r[i])])));
}
function sub_(parent, name, create) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : (create ? parent.createFolder(name) : null);
}
function sys_() {
  const cache = PropertiesService.getScriptProperties().getProperty('SYS');
  if (cache) { try { return DriveApp.getFolderById(cache); } catch (e) {} }
  const roots = DriveApp.getFoldersByName('ReaDelight');
  while (roots.hasNext()) {
    const r = roots.next(); const k = sub_(r, '3. 지식노트'); const s = k && sub_(k, '_시스템');
    if (s) { PropertiesService.getScriptProperties().setProperty('SYS', s.getId()); return s; }
  }
  throw new Error('볼트 ReaDelight/3. 지식노트/_시스템 폴더를 찾지 못했어요');
}
function photos_() { return sub_(sys_(), '입고사진', true); }
function file_(folder, name) { const it = folder.getFilesByName(name); return it.hasNext() ? it.next() : null; }
// 아직 밤 정리를 거치지 않은 기록: 폰이 목록 위에 얹어 바로 보여 준다
function pend_() {
  return rows_().filter(r => r['상태'] === '대기' && ['글', '글연결', '추천빼기', '확인'].indexOf(r['종류']) < 0 && (r['ISBN'] || r['제목']))
    .map(r => ({ id: r.id, at: r['시각'], kind: r['종류'], isbn: r['ISBN'].replace(/\D/g, ''), title: r['제목'], author: r['저자'], memo: r['메모'] }));
}
function writePending_() {
  const pend = rows_().filter(r => r['상태'] === '대기');
  const txt = JSON.stringify({ at: new Date().toISOString(), rows: pend });
  const f = file_(sys_(), '입고대기.json');
  if (f) f.setContent(txt); else sys_().createFile('입고대기.json', txt, 'application/json');
}
// 동기화가 처리한 id 목록(_시스템/입고처리.json: {"done": {"id": "메모"}})을 시트에 반영
function applyDone_() {
  const f = file_(sys_(), '입고처리.json'); if (!f) return;
  let done = {};
  try { done = JSON.parse(f.getBlob().getDataAsString('UTF-8')).done || {}; } catch (e) { return; }
  const sh = sheet_(); const n = sh.getLastRow() - 1; if (n < 1) return;
  const vals = sh.getRange(2, 1, n, HEAD.length).getValues(); let changed = false;
  vals.forEach((r, i) => {
    if (r[10] === '대기' && done[r[0]] !== undefined) { sh.getRange(i + 2, 11, 1, 2).setValues([['처리됨', String(done[r[0]] || '')]]); changed = true; }
  });
  if (changed) writePending_();
}

// ---------- 페이지 찍기
const KEEP_DAYS = 7;
function pagesDir_() { return sub_(sys_(), '페이지찍기', true); }
function img_(data, name) {
  const m = String(data || '').match(/^data:(image\/\w+);base64,(.*)$/);
  if (!m) throw new Error('image');
  return Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name);
}
// 구글 드라이브의 글자 인식: 임시 문서로 바꿔 글만 받고 임시 문서는 지운다
// ---------- 책 정보: 알라딘에서 바로 찾는다
const ALADIN = 'https://www.aladin.co.kr';
const AOPT = { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0' } };
function plain_(h) { return String(h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
// ISBN 이나 알라딘 상품 번호로 한 권. 못 찾으면 null
function book_(isbn, item) {
  isbn = String(isbn || '').replace(/\D/g, ''); item = String(item || '').replace(/\D/g, '');
  if (!/^97[89]\d{10}$/.test(isbn) && !item) return null;
  const cache = CacheService.getScriptCache(), ck = 'b' + (item || isbn), hit = cache.get(ck); if (hit) return JSON.parse(hit);
  const r = UrlFetchApp.fetch(ALADIN + '/shop/wproduct.aspx?' + (item ? 'ItemId=' + item : 'ISBN=' + isbn), AOPT); if (r.getResponseCode() !== 200) throw new Error('aladin ' + r.getResponseCode());
  const h = r.getContentText('UTF-8'), m = re => plain_((h.match(re) || [])[1]);
  const title = m(/class="Ere_bo_title"[^>]*>([\s\S]*?)<\/span>/), code = m(/property="og:barcode" content="([^"]*)"/) || isbn;
  if (!title || (isbn && code !== isbn)) return null;
  const b = { isbn: code, item: m(/property="og:url" content="[^"]*ItemId=(\d+)/), title: title, sub: m(/class="Ere_sub1_title"[^>]*>([\s\S]*?)<\/span>/).replace(/^-\s*/, ''), author: ko_(m(/property="og:author" content="([^"]*)"/)),
    pub: m(/PublisherSearch=[^>]*>([\s\S]*?)<\/a>/i), date: m(/itemprop="datePublished" content="([^"]*)"/), price: m(/정가<\/div>\s*<div[^>]*>(?:\s*<del>)?\s*([\d,]+)\s*원/).replace(/,/g, '') || m(/property="og:price" content="(\d+)"/), pages: m(/<li>(\d+)쪽<\/li>/), img: m(/property="og:image" content="([^"]*)"/).replace(/^http:/, 'https:').replace('/cover500/', '/cover200/') };
  cache.put(ck, JSON.stringify(b), 21600); return b;
}
// 한글 이름이 있으면 같이 적힌 외국 글자 이름은 뺀다
function ko_(a) { const p = a.split(/\s*,\s*/), k = p.filter(x => /[가-힣]/.test(x)); return (k.length ? k : p).join(', '); }
// 검색어 여러 개를 한꺼번에 찾는다
function find_(qs) {
  const rs = UrlFetchApp.fetchAll(qs.filter(String).map(q => Object.assign({ url: ALADIN + '/search/wsearchresult.aspx?SearchTarget=Book&SearchWord=' + encodeURIComponent(q) }, AOPT))), out = [], seen = {};
  rs.forEach(r => { if (r.getResponseCode() !== 200) return;
    r.getContentText('UTF-8').split('class="ss_book_box"').slice(1, 9).forEach(x => {
      const item = (x.match(/itemId="(\d+)"/) || [])[1], a = x.match(/class="bo3"[^>]*>([\s\S]*?)<\/a>/); if (!item || !a || seen[item]) return; seen[item] = 1;
      const li = (x.slice(a.index).match(/<li>([\s\S]*?)<\/li>/) || [])[1] || '', p = li.split('|').map(plain_);
      out.push({ item: item, title: plain_(a[1]), author: p[0].replace(/\s*\([^)]*\)/g, ''), pub: p.length > 2 ? p[p.length - 2] : '', date: p[p.length - 1] || '', img: (x.match(/src="(https?:)?(\/\/image\.aladin\.co\.kr\/product\/[^"]+)"/) || [])[2] ? 'https:' + x.match(/src="(?:https?:)?(\/\/image\.aladin\.co\.kr\/product\/[^"]+)"/)[1] : '' });
    }); });
  return out;
}
// 표지에서 읽은 글자로 책을 짐작한다: 줄을 검색어로 쓰고, 제목·저자·출판사가 표지 글자에 실제로 있는 책만 남긴다
function cover_(text) {
  const nz = t => String(t).toLowerCase().replace(/[^0-9a-z가-힣]/g, ''), L = String(text).split(/\n/).map(l => l.replace(/[^0-9A-Za-z가-힣 ]/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => nz(l).length >= 2 && l.length <= 40).slice(0, 14), N = nz(L.join(''));
  if (!L.length) return [];
  const qs = []; const add = q => { if (q && nz(q).length >= 2 && qs.indexOf(q) < 0 && qs.length < 10) qs.push(q); };
  add(L.slice(0, 2).join(' ')); L.slice(0, 5).forEach(add); add(L.slice(1, 3).join(' ')); add(L.slice(0, 3).join(' ')); add(L.slice(2, 4).join(' ')); L.slice(5, 8).forEach(add);
  const score = b => { const t = nz(b.title.replace(/^\[[^\]]*\]\s*/, '').split(/\s[:\-]\s/)[0]), n = t.length; if (!n) return 0; let s; if (N.indexOf(t) >= 0) s = n < 3 ? 1.5 : 3 + Math.min(n, 12) / 6; else { let c = 0; for (let i = 0; i < n - 1; i++) if (N.indexOf(t.substr(i, 2)) >= 0) c++; s = n > 2 ? c / (n - 1) * 2.6 : 0; }
    if (b.author.split(',').some(a => { a = nz(a.replace(/\b[A-Z]\.\s*/g, '')); return a.length > 1 && N.indexOf(a) >= 0; })) s += 2; if (b.pub && nz(b.pub).length > 1 && N.indexOf(nz(b.pub)) >= 0) s += .7; return /^\[세트\]/.test(b.title) ? s - 2 : s; };
  return find_(qs).map((b, i) => ({ b: b, s: score(b) - i * .002 })).filter(x => x.s >= 2.9).sort((x, y) => y.s - x.s).slice(0, 5).map(x => x.b);
}
function ocr_(data) { return ocrBlob_(img_(data, 'ocr.jpg')); }
function ocrBlob_(blob) {
  const f = Drive.Files.create({ name: '작은도서관_글자인식_임시', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'ko', fields: 'id' });
  try {
    // Drive.Files.export 는 성공해도 오류를 내는 일이 있어 주소로 직접 받는다
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + f.id + '/export?mimeType=text/plain', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('export ' + r.getResponseCode());
    return r.getContentText('UTF-8').replace(/^\uFEFF/, '').replace(/^_{5,}\s*/, '');
  } finally { try { Drive.Files.remove(f.id); } catch (e) {} }
}
// page: {id, at, bookId, isbn, title, pages:[{n, lines:[{t, m}], memo}], photo}
function savePage_(p) {
  if (!/^[A-Za-z0-9]{6,40}$/.test(p.id || '')) throw new Error('id');
  const d = pagesDir_();
  if (file_(d, p.id + '.json')) return;
  if (p.photo && !file_(d, p.id + '.jpg')) d.createFile(img_(p.photo, p.id + '.jpg'));
  const rec = Object.assign({}, p, { photo: p.photo ? p.id + '.jpg' : '' });
  d.createFile(p.id + '.json', JSON.stringify(rec), 'application/json');
}
function readJson_(folder, name) { const f = file_(folder, name); if (!f) return {}; try { return JSON.parse(f.getBlob().getDataAsString('UTF-8')); } catch (e) { return {}; } }
function setKeep_(id, keep) {
  const d = pagesDir_(), k = readJson_(d, '보관.json'); if (keep) k[id] = true; else delete k[id];
  const f = file_(d, '보관.json'), t = JSON.stringify(k); if (f) f.setContent(t); else d.createFile('보관.json', t, 'application/json');
}
// 못 읽은 곳에 대한 폴의 답 (밤 동기화가 읽어 노트에 넣는다)
function setAnswer_(id, text) {
  if (!/^[A-Za-z0-9]{6,40}$/.test(id) || !text) throw new Error('answer');
  const d = pagesDir_(), a = readJson_(d, '답변.json'); a[id] = { text, at: new Date().toISOString() };
  const f = file_(d, '답변.json'), t = JSON.stringify(a); if (f) f.setContent(t); else d.createFile('답변.json', t, 'application/json');
}
// 처리.json (밤 동기화가 씀): {"done": {id: {at:'YYYY-MM-DD', status:'완료'|'확인', title, bookId, note, chapter, pages:[..], marks, own, msg}}}
function pageResults_() {
  const d = pagesDir_(), done = readJson_(d, '처리.json').done || {}, keep = readJson_(d, '보관.json');
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  return Object.keys(done).filter(id => (done[id].at || '') >= since).map(id => Object.assign({ id, keep: !!keep[id] }, done[id]));
}
// 노트로 옮긴 지 7일이 지난 사진만 휴지통으로 (보관·확인 필요한 것은 남긴다)
function cleanPages_() {
  const d = pagesDir_(), done = readJson_(d, '처리.json').done || {}, keep = readJson_(d, '보관.json');
  const lim = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const it = d.getFiles();
  while (it.hasNext()) {
    const f = it.next(), m = f.getName().match(/^([A-Za-z0-9]+)\.jpg$/); if (!m) continue;
    const r = done[m[1]];
    if (r && r.status === '완료' && r.at && r.at <= lim && !keep[m[1]]) f.setTrashed(true);
  }
}
