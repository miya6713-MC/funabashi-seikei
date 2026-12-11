// 案内PDFからの自動入力（下書き）と、1ページ目プレビュー画像の生成。
// どちらもブラウザ側で処理します。
//
// プレビュー画像が無言で失敗しないための対策:
//  - pdf.js 本体とワーカーのバージョンを必ず一致させる
//    (workerSrc を pdfjsLib.version から組み立てる)
//  - ワーカーが起動できない/応答しない場合は、ワーカーのコードを
//    メインスレッドに読み込んで再試行する(pdf.js の fake worker)
//  - それでも失敗したら管理画面に表示し、保存時は確認ダイアログを出す
//    (黙って画像なしで保存しない)
var PDFJS_VERSION = (window.pdfjsLib && pdfjsLib.version) || '3.11.174';
var PDF_WORKER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' +
  PDFJS_VERSION + '/pdf.worker.min.js';
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

function setVal(id, v){ if(v){ var el=document.getElementById(id); if(el) el.value=v; } }
function status(t){ var el=document.getElementById('pdf-status'); if(el) el.textContent=t; }
// プレビュー画像に関するお知らせは、自動入力欄とプレビュー欄の両方に出す
function thumbStatus(t){
  status(t);
  var el=document.getElementById('pdf-image-status');
  if(el) el.textContent=t;
}
function withTimeout(promise, ms, message){
  return Promise.race([
    promise,
    new Promise(function(_, reject){
      setTimeout(function(){ reject(new Error(message)); }, ms);
    })
  ]);
}
var _workerScriptPromise = null;
function loadWorkerScriptOnMainThread(){
  if (window.pdfjsWorker) return Promise.resolve();
  if (_workerScriptPromise) return _workerScriptPromise;
  _workerScriptPromise = withTimeout(new Promise(function(resolve, reject){
    var s = document.createElement('script');
    s.src = PDF_WORKER_SRC;
    s.onload = function(){ resolve(); };
    s.onerror = function(){ reject(new Error('PDFワーカーを読み込めませんでした')); };
    document.head.appendChild(s);
  }), 15000, 'PDFワーカーの読み込みがタイムアウトしました');
  return _workerScriptPromise;
}
function pdfDocumentParams(buf){
  return {
    data: buf.slice(0), // 再試行できるよう、毎回コピーを渡す
    cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + PDFJS_VERSION + '/standard_fonts/',
    isEvalSupported: false
  };
}
async function loadPdfDocument(buf){
  if (!window.pdfjsLib) {
    throw new Error('PDF読み取りライブラリ(pdf.js)を読み込めませんでした。通信環境を確認してください');
  }
  try {
    return await withTimeout(
      pdfjsLib.getDocument(pdfDocumentParams(buf)).promise,
      20000, 'PDFの読み込みがタイムアウトしました');
  } catch (firstErr) {
    // ワーカー起動失敗の可能性があるため、ワーカーコードを
    // メインスレッドに読み込んで(fake worker)もう一度試す
    try { await loadWorkerScriptOnMainThread(); } catch (e) { throw firstErr; }
    return await withTimeout(
      pdfjsLib.getDocument(pdfDocumentParams(buf)).promise,
      30000, 'PDFの読み込みがタイムアウトしました');
  }
}

// ---- OCR（Tesseract.js）の精度改善 ----
// チラシ（文字が小さい／青い帯に白文字／2演題）向けに、
//  1) ページ全体を高解像度（幅2800px目安、プレビュー画像とは別）で描画し、
//     グレースケール化＋コントラスト強調してOCRする
//  2) 濃い色の帯（青い帯など）を検出して切り出し、反転して
//     白文字だけを別途OCRする（全画面反転はTesseractが自動で戻して
//     しまうため、帯だけを切り出すのが要点）
//  3) 演題の帯の直下にある「座長」「演者」の行（小さい文字）を
//     切り出して拡大し、別途OCRする。座長名・座長の所属は
//     全体OCRだけでは欠けやすいため。
// 項目抽出は全体テキストと帯・座長演者行テキストを統合して行う。
// 意味不明な文字列は項目に入れず空欄にする（会場・単位・演題名）。

function normalizeOcrText(t) {
  var s = String(t || '');
  // 全角英数字・記号を半角に
  s = s.replace(/[Ａ-Ｚａ-ｚ０-９：／（）［］【】]/g, function (c) {
    if (c === '【') return '[';
    if (c === '】') return ']';
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });
  return applyOcrCorrections(s);
}
// 日本語同士・日本語と数字の間の空白を取り除く（OCRが字間に入れる空白対策）。
// 英単語同士の空白は残す。氏名の区切り判定には空白あり版も使う。
function applyOcrCorrections(s) {
  // よくある誤読の補正（この医会のチラシで頻出する語だけ、保守的に）
  return String(s || '')
    .replace(/[軸幣加撃沿]形外科/g, '整形外科')
    .replace(/譜演会/g, '講演会')
    .replace(/[骨賞堂竹]粗[^鬆\s]症/g, '骨粗鬆症')
    .replace(/症の人+り口/g, '症の入り口')
    .replace(/骨軟化[^症\s]/g, '骨軟化症')
    .replace(/骨粗症/g, '骨粗鬆症')
    .replace(/[楼栓]骨[遠選避]位端骨折/g, '橈骨遠位端骨折')
    .replace(/[硝昔脊]推外科/g, '脊椎外科')
    .replace(/光日整会/g, '日整会');
}
function compactJapanese(s) {
  var out = String(s || '');
  for (var i = 0; i < 3; i++) {
    out = out.replace(/([^\x00-\x7F])\s+(?=[^\x00-\x7F0-9])/g, '$1')
             .replace(/([0-9])\s+(?=[^\x00-\x7F])/g, '$1')
             .replace(/([^\x00-\x7F])\s+(?=[0-9])/g, '$1');
  }
  return applyOcrCorrections(out.replace(/[ \t]+/g, ' ').trim());
}
function ocrLines(text) {
  return normalizeOcrText(text).split('\n').map(function (line) {
    return line.replace(/^[|｜>»\s]+/, '').replace(/[|｜\s]+$/, '').trim();
  }).filter(Boolean);
}

function isPlausibleTitle(line) {
  var s = compactJapanese(line).replace(/\s/g, '');
  if (s.length < 6 || s.length > 64) return false;
  if (/先生|会場|単位|注意事項|参加|登録|軽食|視聴|Webinar|Zoom|Closing|開会|閉会|挨拶|一般講演|特別講演|学術講演会|整形外科医会|医会学術|取得可能/.test(s)) return false;
  if (/ます。|です。|しております|お願いいたします/.test(s)) return false;
  if (s.indexOf('。') >= 0) return false;
  if (/\d{1,2}:\d{2}/.test(s)) return false; // 時刻を含む行は区切り行
  if (/^[ー―—\-–~〜]/.test(s)) return false; // 副題・区切り線
  if (/[ー―—\-–]{3,}/.test(s)) return false;
  var jp = (s.match(/[一-龥ぁ-んァ-ヶー]/g) || []).length;
  var kanji = (s.match(/[一-龥]/g) || []).length;
  var latinTokens = s.match(/[A-Za-z]+/g) || [];
  var digits = (s.match(/[0-9]/g) || []).length;
  var symbols = (s.match(/[^一-龥ぁ-んァ-ヶーA-Za-z0-9・〜～「」『』()]/g) || []).length;
  if (jp / s.length < 0.55) return false;
  if (kanji < 3 && jp < 10) return false;
  if (latinTokens.length >= 4) return false;
  if (latinTokens.length >= 3 && (symbols > 0 || digits > 0)) return false;
  if (digits > 6 || symbols > 2) return false;
  return true;
}

function cleanVenue(v) {
  v = compactJapanese(v).replace(/^[|｜:：\s]+/, '').replace(/^(では|には|は|に|の)/, '');
  v = v.split(/[、。]/)[0].replace(/TEL.*$/i, '').replace(/[（(].*$/, '').trim();
  if (/ます|です|軽食|ご用意|参加|登録|視聴|Web|Zoom|お願い/.test(v)) return '';
  if (v.length < 3 || v.length > 42) return '';
  return v;
}
function extractVenue(lines) {
  var i, m, v;
  // 1) 「会場」ラベルの直後（「会場では軽食…」のような文は除外して次を探す）
  for (i = 0; i < lines.length; i++) {
    m = compactJapanese(lines[i]).match(/^(?:[|｜(\[【])?会場(?:[|｜)\]】:：])?\s*(.+)$/);
    if (m) { v = cleanVenue(m[1]); if (v) return v; }
    if (compactJapanese(lines[i]).replace(/\s/g, '') === '会場' && lines[i + 1]) {
      v = cleanVenue(lines[i + 1]); if (v) return v;
    }
  }
  // 2) ホテル名など、会場らしい固有名詞
  for (i = 0; i < lines.length; i++) {
    var line = compactJapanese(lines[i]);
    m = line.match(/ホテル[^\s、。]{2,24}/) ||
        line.match(/[^\s、。]{2,20}(?:医師会館|会館|ホール|コンベンションセンター)/);
    if (m) { v = cleanVenue(m[0]); if (v) return v; }
  }
  return '';
}

function extractUnits(lines) {
  var text = lines.map(compactJapanese).join('\n');
  var seg = '';
  var m = text.match(/取得可能単位([\s\S]{0,200})/);
  if (m) seg = m[1];
  var scope = (seg || text).split(/注意事項|取得に関する/)[0].replace(/\n/g, '');
  var found = [];
  function collect(re, fmt) {
    var mm, r = new RegExp(re.source, 'g');
    while ((mm = r.exec(scope)) !== null) {
      found.push({ at: mm.index, text: fmt ? fmt(mm) : mm[0] });
    }
  }
  collect(/日整会教育研修単位?/);
  collect(/\[[0-9]+\](?:(?!日医|日整会|専門医)[^／\/、。]){2,32}/, function (mm) {
    var c = mm[0].replace(/\s/g, '').replace(/[ノ/]+$/, '');
    if (c.indexOf('(') < 0) c = c.replace(/[)）]+$/, '');
    return c;
  });
  collect(/日医生涯教育[0-9]*単(?:位)?/, function (mm) {
    var n = mm[0].match(/[0-9]+/);
    return '日医生涯教育' + (n ? n[0] + '単位' : '');
  });
  collect(/専門医共通講習[^／\/、。]{0,24}/);
  found.sort(function (a, b) { return a.at - b.at; });
  var chunks = [];
  found.forEach(function (f) {
    var c = f.text.trim();
    if (c && chunks.indexOf(c) < 0) chunks.push(c);
  });
  if (!chunks.length) {
    // 定型が取れない場合は、短い「単位」行だけを採用（長文は入れない）
    for (var i = 0; i < lines.length; i++) {
      var line = compactJapanese(lines[i]);
      if (/単位/.test(line) && line.length <= 42 &&
          !/注意事項|取得に関する|ます|です/.test(line)) {
        return line.replace(/^.*?(?=(?:日整会|日医|専門医|[0-9]+単位))/, '');
      }
    }
    return '';
  }
  var joined = chunks.join('／');
  return joined.length > 90 ? chunks.slice(0, 2).join('／') : joined;
}

// 「座長／演者」行から氏名と所属・肩書を分ける。
// チラシの並びは「小ラベル（座長・演者）＋小さく所属・肩書＋大きく氏名＋先生」。
// OCRでは行が分かれたり（ラベルだけ／所属だけ／氏名だけ）、逆に座長と演者が
// 1行にくっついたり、「て演者」のようにラベルの残りが所属の先頭に付いたりする。
// そのため、行単位の解析（parsePersonLine）に加えて、前後の行から
// ラベル・所属・氏名の断片を補う処理（extractTalks）を組み合わせる。
var AFF_SUFFIX = /(副部長|部長|院長|副院長|教授|准教授|講師|助教|センター長|理事長|主任|医長|科長|代表)$/;
var AFF_KEYWORD = /(整形外科|病院|大学|クリニック|医院|センター|医会|院長|副院長|部長|副部長|教授|准教授|講師|助教|医長|科長|主任|理事長|代表)/;

function nameKey(n) { return String(n || '').replace(/\s/g, ''); }
function isPlausiblePersonName(n) {
  var k = nameKey(n);
  return /^[一-龥ぁ-んァ-ヶー]{2,6}$/.test(k) &&
    !/(座長|演者|先生|整形|病院|大学|院長|部長|教授|講師|会場|単位)/.test(k);
}
// 所属の先頭に残る「て演者」「（座長）」などのラベル残りを除去する
function cleanAffiliation(aff) {
  var a = compactJapanese(aff || '').replace(/\s/g, '')
    .replace(/["”'’_＿]/g, '');
  a = a.replace(/\d{1,2}:\d{2}([〜~～\-–—へご一]\d{1,2}:\d{2})?/g, '');
  if (/(一般講演|特別講演)/.test(a)) a = a.replace(/^.*?(一般講演|特別講演)/, '');
  a = a.replace(/^[|｜()\[\]【】（）>»・:：]+/, '');
  a = a.replace(/^[てでしと]?(?:座[長帳]|演[者音]|講師)[|｜()\[\]【】（）:：]*/, '');
  a = a.replace(/^.{1,3}?(?:座[長帳]|演[者音])(?=[一-龥ぁ-んァ-ヶー])/, '');
  if (/^て[一-龥]/.test(a) && AFF_KEYWORD.test(a)) a = a.slice(1);
  a = a.replace(/[|｜()\[\]【】（）"”'’]+$/, '');
  if (a.length > 42) {
    a = a.slice(a.length - 42)
         .replace(/^[てでしと]?(?:座[長帳]|演[者音])[|｜()\[\]【】（）:：]*/, '');
  }
  if (/^(座長|演者|講師)$/.test(a)) return '';
  return a;
}
function isAffiliationLike(s) {
  var a = cleanAffiliation(s);
  if (!a || a.length < 4 || a.length > 42) return false;
  if (/先生|会場|単位|講演会|演題|参加|登録|軽食|注意事項|視聴/.test(a)) return false;
  return AFF_KEYWORD.test(a);
}
function roleLabelIn(compact) {
  if (/座[長帳]/.test(compact)) return 'chair';
  if (/演[者音]/.test(compact)) return 'speaker';
  if (/^講師/.test(compact)) return 'speaker';
  return null;
}

function scoreNameAff(name, aff, consumesAll) {
  var score = 0;
  if (aff && AFF_SUFFIX.test(aff)) score += 4;
  if (aff && AFF_KEYWORD.test(aff)) score += 2;
  if (!aff && consumesAll) score += 2; // 「大数加 光治 先生」のような氏名だけの行
  if (aff && !AFF_KEYWORD.test(aff) && aff.length <= 4) score -= 3; // 姓を所属側に残した切り方
  if (name.length >= 4 && name.length <= 5) score += 2;
  else if (name.length === 3) score += 1;
  if (aff && aff.length > 42) score -= 2;
  return score;
}
// 「所属 氏名 先生」1件分（先生を含む断片）を解析する
function parsePersonLine(rawLine) {
  var line = normalizeOcrText(rawLine).replace(/[ \t]+/g, ' ').trim();
  if (!/先生/.test(line)) return null;
  var before = line.split('先生')[0];
  var role = roleLabelIn(compactJapanese(before).replace(/\s/g, ''));
  // ラベル自体は所属・氏名から除く（「講師」は肩書のこともあるので行頭だけ）
  before = before.replace(/座[長帳]|演[者音]/, ' ')
                 .replace(/^\s*[|｜()\[\]【】（）]*講師[|｜()\[\]【】（）:：]*/, ' ');
  var tokens = before.split(' ').filter(Boolean).map(function (t) {
    return compactJapanese(t)
      .replace(/^[|｜()\[\]【】（）>»・:：]+|[|｜()\[\]【】（）>»・:：]+$/g, '')
      .replace(/^[てでしと]?(?:座[長帳]|演[者音])[|｜()\[\]【】（）:：]*/, '');
  }).filter(function (t) {
    return t && !/^[_＿]+$/.test(t) && !/^(座長|演者)$/.test(t) &&
      !/^\d{1,2}:\d{2}$/.test(t) && !/^(一般講演|特別講演)$/.test(t);
  });
  var best = null;
  function consider(nameTokens, affRaw, consumesAll) {
    var name = nameTokens.join('');
    if (!isPlausiblePersonName(name)) return;
    var aff = cleanAffiliation(affRaw);
    var score = scoreNameAff(name, aff, consumesAll);
    // 姓・名の2トークンなら空白を残す（例：大数加 光治）
    var display = (nameTokens.length === 2 &&
      nameTokens[0].length <= 3 && nameTokens[1].length <= 3)
      ? nameTokens.join(' ') : name;
    if (!best || score > best.score) {
      best = { role: role, name: display, aff: aff, score: score, labeled: !!role };
    }
  }
  // 空白区切りを優先（末尾1〜5トークンを氏名候補にする）
  for (var k = 1; k <= 5 && k <= tokens.length; k++) {
    consider(tokens.slice(tokens.length - k),
             tokens.slice(0, tokens.length - k).join(''),
             k === tokens.length);
  }
  if (!best || best.score < 4) {
    // 空白なし／肩書が字間空白で割れた場合：切り位置を総当たりする
    var compact = compactJapanese(before).replace(/\s/g, '')
      .replace(/^[|｜()\[\]【】（）>»・:：]+/, '');
    for (var nl = 2; nl <= 6 && nl < compact.length; nl++) {
      consider([compact.slice(compact.length - nl)],
               compact.slice(0, compact.length - nl), false);
    }
  }
  if (!best) return null;
  delete best.score;
  return best;
}

// 行の並びから座長・演者を拾う。ラベル（座長／演者）の出現順に
// 第1演題・第2演題へ対応付け、拾えない項目は空欄のままにする。
function extractTalks(lines) {
  var entries = [], sections = 0, ignorePersons = false;
  var pendingRole = null, pendingAff = '', pendingName = '', pendingTtl = 0;
  var lastEntry = null, linesSinceEntry = 99;
  function clearPending() {
    pendingRole = null; pendingAff = ''; pendingName = ''; pendingTtl = 0;
  }
  function pushEntry(e) {
    if (!e || ignorePersons) return null;
    if (!e.role && pendingRole) { e.role = pendingRole; e.labeled = true; }
    if (!e.aff && pendingAff) e.aff = pendingAff;
    // 姓だけ先に読めていて、この行が名（1〜2文字）だけの場合に繋げる
    if (pendingName && nameKey(e.name).length <= 2 &&
        nameKey(e.name).indexOf(nameKey(pendingName)) !== 0 &&
        isPlausiblePersonName(pendingName + e.name)) {
      e.name = pendingName + ' ' + e.name;
    }
    e.aff = cleanAffiliation(e.aff);
    clearPending();
    // 全体OCRと座長・演者行OCRで同じ人が重複したら統合する
    // （姓だけ→氏名全体、所属なし→所属あり、のように良い方へ寄せる）
    for (var i = 0; i < entries.length; i++) {
      var old = entries[i];
      if (old.role && e.role && old.role !== e.role) continue;
      var ok = nameKey(old.name), nk = nameKey(e.name);
      if (ok === nk || ok.indexOf(nk) === 0 || nk.indexOf(ok) === 0) {
        if (nk.length > ok.length) old.name = e.name;
        if (e.aff && (!old.aff || e.aff.length > old.aff.length)) old.aff = e.aff;
        if (!old.role && e.role) old.role = e.role;
        old.labeled = old.labeled || e.labeled;
        lastEntry = old; linesSinceEntry = 0;
        return old;
      }
    }
    entries.push(e);
    lastEntry = e; linesSinceEntry = 0;
    return e;
  }
  function setPendingFromTail(tail) {
    var compact = compactJapanese(tail).replace(/\s/g, '');
    var role = roleLabelIn(compact);
    var rest = compact.replace(/座[長帳]|演[者音]/, '')
                      .replace(/^[|｜()\[\]【】（）>»・:：]+/, '');
    if (role) { pendingRole = role; pendingTtl = 3; }
    var tp = (role && rest) ? parsePersonLine(tail + '先生') : null;
    if (tp && tp.aff && isAffiliationLike(tp.aff)) {
      tp.role = role; tp.labeled = true; pushEntry(tp);
    }
    else if (rest && isAffiliationLike(rest)) { pendingAff = cleanAffiliation(rest); pendingTtl = 3; }
    else if (rest && isPlausiblePersonName(rest) && rest.length <= 4) {
      pendingName = rest; pendingTtl = 2;
    }
  }
  lines.forEach(function (line) {
    linesSinceEntry++;
    var compact = compactJapanese(line).replace(/\s/g, '');
    if (/Closing|閉会/.test(line)) { ignorePersons = true; clearPending(); return; }
    if (ignorePersons) return;
    if (/(一般講演|特別講演|第[0-9]+演題)/.test(compact) && !/先生/.test(line)) {
      sections++; clearPending(); return;
    }
    if (/先生/.test(line)) {
      // 座長と演者が1行にくっついている場合は「先生」で分けて両方拾う
      var segments = line.split('先生');
      for (var i = 0; i < segments.length - 1; i++) {
        var person = parsePersonLine(segments[i] + '先生');
        if (person) pushEntry(person);
        else if (pendingName || pendingAff || pendingRole) {
          var frag = compactJapanese(segments[i]).replace(/\s/g, '')
            .replace(/座[長帳]|演[者音]/g, '')
            .replace(/^[|｜()\[\]【】（）>»・:：]+|[|｜()\[\]【】（）>»・:：]+$/g, '');
          if (frag && frag.length <= 3 && /^[一-龥ぁ-んァ-ヶー]+$/.test(frag)) {
            pushEntry({ role: null, name: frag, aff: '', labeled: false });
          } else if (!frag && pendingName) {
            pushEntry({ role: null, name: pendingName, aff: '', labeled: false });
          }
        }
      }
      var tail = segments[segments.length - 1];
      if (tail && tail.trim()) setPendingFromTail(tail);
      return;
    }
    // ここから「先生」を含まない行
    var role = roleLabelIn(compact);
    if (role && compact.replace(/座[長帳]|演[者音]|講師/g, '')
        .replace(/[|｜()\[\]【】（）>»・:：]/g, '') === '') {
      pendingRole = role; pendingTtl = 3; return; // ラベルだけの行
    }
    if (role && /^(?:[|｜()\[\]【】（）>»・:：てでしと])*(座[長帳]|演[者音])/.test(compact)) {
      // 「座長 所属 氏名」で先生が落ちた行は、そのまま1件として拾う
      var rest = compact.replace(
        /^(?:[|｜()\[\]【】（）>»・:：てでしと])*(座[長帳]|演[者音])[|｜()\[\]【】（）:：]*/, '');
      var p2 = rest ? parsePersonLine(rest + '先生') : null;
      pendingRole = role; pendingTtl = 3;
      if (p2 && p2.aff && isAffiliationLike(p2.aff)) {
        p2.role = role; p2.labeled = true; pushEntry(p2);
      }
      else if (rest && isAffiliationLike(rest)) pendingAff = cleanAffiliation(rest);
      else if (rest && isPlausiblePersonName(rest) && rest.length <= 4) pendingName = rest;
      return;
    }
    if (isAffiliationLike(line)) {
      var aff = cleanAffiliation(line);
      // 氏名の直後に所属だけの行が来たら、その人へ付ける
      if (lastEntry && !lastEntry.aff && linesSinceEntry <= 1 && !pendingRole) {
        lastEntry.aff = aff;
      } else { pendingAff = aff; pendingTtl = 3; }
      return;
    }
    var tokens = line.split(' ').filter(Boolean);
    if ((pendingRole || pendingAff) && tokens.length === 1 &&
        isPlausiblePersonName(compact) && compact.length <= 3) {
      pendingName = compact; pendingTtl = 2; return;
    }
    if ((pendingRole || pendingAff) && tokens.length <= 2 &&
        isPlausiblePersonName(compact) && compact.length <= 6) {
      // ラベル／所属の次の行が氏名だけ（先生なし）
      pushEntry({ role: null,
        name: tokens.length === 2 ? tokens.join(' ') : compact,
        aff: '', labeled: false });
      return;
    }
    if (pendingRole) {
      var p3 = parsePersonLine(line + '先生');
      if (p3 && p3.aff && isAffiliationLike(p3.aff)) { pushEntry(p3); return; }
    }
    if (isPlausiblePersonName(compact) && compact.length <= 3) {
      pendingName = compact; pendingTtl = 2; return; // 姓だけの断片かもしれない
    }
    if (pendingTtl > 0 && --pendingTtl <= 0) clearPending();
  });
  // ラベル付き（座長／演者）を出現順に第1・第2演題へ先に割り当て、
  // ラベルなしは残りの枠へ順に入れる（演者ラベルが読めない行への対策）
  var talks = [];
  function ensureTalk(i) {
    while (talks.length <= i) {
      talks.push({ title: '', speaker: '', speaker_aff: '',
                   chair: '', chair_aff: '', _labeled: false });
    }
    return talks[i];
  }
  function assign(e, field) {
    for (var i = 0; i < 2; i++) {
      var t = ensureTalk(i);
      if (!t[field]) {
        t[field] = e.name;
        t[field + '_aff'] = e.aff || '';
        if (e.labeled) t._labeled = true;
        return true;
      }
    }
    return false;
  }
  entries.forEach(function (e) {
    if (e.role === 'chair') assign(e, 'chair');
    else if (e.role === 'speaker') assign(e, 'speaker');
  });
  var slotOrder = [[0, 'chair'], [0, 'speaker'], [1, 'chair'], [1, 'speaker']];
  entries.forEach(function (e) {
    if (e.role) return;
    for (var i = 0; i < slotOrder.length; i++) {
      var t = ensureTalk(slotOrder[i][0]);
      if (!t[slotOrder[i][1]]) {
        t[slotOrder[i][1]] = e.name;
        t[slotOrder[i][1] + '_aff'] = e.aff || '';
        return;
      }
    }
  });
  // 空の演題枠は落とす（第2演題だけ残ることはない）
  talks = talks.filter(function (t, i) {
    return i === 0 || t.chair || t.speaker;
  });
  talks.sections = sections;
  return talks;
}

function bandTitles(bandTexts) {
  var titles = [];
  (bandTexts || []).forEach(function (bt) {
    var lines = ocrLines(bt).map(compactJapanese);
    for (var i = 0; i < lines.length; i++) {
      if (!isPlausibleTitle(lines[i])) continue;
      var title = lines[i].replace(/\s/g, '');
      // 次の行が副題（〜…〜）でなく演題の続きならつなげる
      var next = lines[i + 1] ? lines[i + 1].replace(/\s/g, '') : '';
      if (next && isPlausibleTitle(next) &&
          (/[のとにをがはへ・]$/.test(title) || /^[のとにをがはへ]/.test(next))) title += next;
      titles.push(title);
      break; // 1つの帯からは演題名1件
    }
  });
  return titles;
}

function fallbackTitles(lines, talkCount) {
  var titles = [], inSection = false;
  for (var i = 0; i < lines.length && titles.length < Math.max(talkCount, 1); i++) {
    var line = compactJapanese(lines[i]);
    if (/一般講演|特別講演|第[0-9]+演題/.test(line)) { inSection = true; continue; }
    if (/先生/.test(line)) { inSection = false; continue; }
    if (!isPlausibleTitle(line)) continue;
    if (/ホテル|会館|20[0-9]{2}年/.test(line)) continue;
    if (inSection || titles.length < talkCount) titles.push(line.replace(/\s/g, ''));
  }
  return titles;
}

function parseLectureText(text, bandTexts, personTexts) {
  var lines = ocrLines(text);
  var personLines = [];
  (personTexts || []).forEach(function (pt) {
    personLines = personLines.concat(ocrLines(pt));
  });
  var compact = lines.map(compactJapanese).join('\n');
  var out = { date: '', start: '', end: '', number: '', venue: '', units: '', talks: [] };
  var m = compact.match(/(20[0-9]{2})年\s*([0-9]{1,2})月\s*([0-9]{1,2})日/) ||
          compact.match(/(20[0-9]{2})[\/\-]([0-9]{1,2})[\/\-]([0-9]{1,2})/) ||
          compact.match(/(20[0-9]{2})年\s*([0-9]{1,2})月\s*([0-9]{1,2})(?=[^0-9]|$)/);
  if (m) out.date = m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
  // 時刻範囲は最も長いものを全体の開始・終了とする
  // （「19:00〜20:30」と各演題の「19:00〜19:20」が併記されるため。
  //   区切りが落ちた「19:2020:20」も拾う）
  var rangeRe = /([0-9]{1,2}):([0-9]{2})\s*(?:[〜~～\-–—へご一]\s*)?([0-9]{1,2}):([0-9]{2})/g;
  var best = null, rm;
  while ((rm = rangeRe.exec(compact)) !== null) {
    var sMin = (+rm[1]) * 60 + (+rm[2]), eMin = (+rm[3]) * 60 + (+rm[4]);
    if (+rm[1] > 23 || +rm[3] > 23 || +rm[2] > 59 || +rm[4] > 59) continue;
    if (eMin <= sMin || eMin - sMin > 12 * 60) continue;
    if (!best || eMin - sMin > best.dur) {
      best = { dur: eMin - sMin, start: String(rm[1]).padStart(2, '0') + ':' + rm[2],
               end: String(rm[3]).padStart(2, '0') + ':' + rm[4] };
    }
  }
  if (best) { out.start = best.start; out.end = best.end; }
  m = compact.match(/第\s*([0-9]+)\s*回/);
  if (m) out.number = m[1];
  out.venue = extractVenue(lines);
  out.units = extractUnits(lines);
  out.talks = extractTalks(lines.concat(personLines));
  var sections = out.talks.sections || 0;
  var titles = bandTitles(bandTexts);
  var fb = fallbackTitles(lines, Math.max(out.talks.length, titles.length));
  var count = Math.max(out.talks.length, titles.length, 1);
  for (var i = 0; i < Math.min(count, 2); i++) {
    if (!out.talks[i]) out.talks[i] = { title: '', speaker: '', speaker_aff: '', chair: '', chair_aff: '' };
    out.talks[i].title = titles[i] || fb[i] || '';
  }
  // 第2演題が「ラベルなしの氏名1件だけ」で演題名も区切りも無い場合は、
  // Closing Remarks の氏名などの拾い違いとして落とす
  if (out.talks[1] && !out.talks[1].title && !out.talks[1]._labeled &&
      sections < 2 && !(out.talks[1].chair && out.talks[1].speaker)) {
    out.talks.pop();
  }
  out.talks.forEach(function (t) { delete t._labeled; });
  return out;
}

function setFieldIfParsed(id, value) { if (value) setVal(id, value); }
// 読み取れなかった項目は、既存値が意味不明な文字列の場合だけ空欄に戻す
// （手入力済み・登録済みの妥当な値は消さない）
function setFieldOrClearGarbage(id, value, plausible) {
  var el = document.getElementById(id);
  if (!el) return;
  if (value) { el.value = value; return; }
  if (el.value && !plausible(el.value)) el.value = '';
}
function fillFromText(text, bandTexts, personTexts) {
  var f = parseLectureText(text, bandTexts || [], personTexts || []);
  setFieldIfParsed('date', f.date);
  setFieldIfParsed('start', f.start);
  setFieldIfParsed('end', f.end);
  setFieldIfParsed('number', f.number);
  setFieldOrClearGarbage('venue', f.venue, function (v) { return !!cleanVenue(v); });
  setFieldOrClearGarbage('units', f.units, function (v) {
    return v.length <= 90 && !/注意事項|取得に関する/.test(v);
  });
  for (var i = 0; i < 2; i++) {
    var t = f.talks[i] || { title: '', speaker: '', speaker_aff: '', chair: '', chair_aff: '' };
    setFieldOrClearGarbage('title' + (i + 1), t.title, isPlausibleTitle);
    setFieldOrClearGarbage('speaker' + (i + 1), t.speaker, isPlausiblePersonName);
    setFieldOrClearGarbage('speaker_aff' + (i + 1), t.speaker_aff, function (v) {
      return v.length <= 42 && !/^[てでしと]?(座長|演者)/.test(v);
    });
    setFieldOrClearGarbage('chair' + (i + 1), t.chair, isPlausiblePersonName);
    setFieldOrClearGarbage('chair_aff' + (i + 1), t.chair_aff, function (v) {
      return v.length <= 42 && !/^[てでしと]?(座長|演者)/.test(v);
    });
  }
  return f;
}

// ---- OCR用画像の前処理 ----
async function renderOcrCanvas(pdf) {
  var page = await pdf.getPage(1);
  var base = page.getViewport({ scale: 1 });
  var scale = 2800 / base.width; // 幅2800px目安（2400〜3000px）
  var vp = page.getViewport({ scale: scale });
  var w = Math.round(vp.width), h = Math.round(vp.height);
  var maxPixels = 14000000;
  if (w * h > maxPixels) {
    var shrink = Math.sqrt(maxPixels / (w * h));
    vp = page.getViewport({ scale: scale * shrink });
    w = Math.round(vp.width); h = Math.round(vp.height);
  }
  var cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  var ctx = cv.getContext('2d');
  if (!ctx) throw new Error('画像描画(canvas)を使えませんでした');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
  await withTimeout(page.render({ canvasContext: ctx, viewport: vp }).promise,
    60000, 'OCR用画像の描画がタイムアウトしました');
  return cv;
}
function grayscaleStretchCanvas(source, invert, crop, scaleFactor) {
  var sx = crop ? crop.x : 0, sy = crop ? crop.y : 0;
  var sw = crop ? crop.w : source.width, sh = crop ? crop.h : source.height;
  var outScale = scaleFactor || 1;
  var ow = Math.round(sw * outScale), oh = Math.round(sh * outScale);
  var border = crop ? 40 : 0;
  var cv = document.createElement('canvas');
  cv.width = ow + border * 2; cv.height = oh + border * 2;
  var ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(source, sx, sy, sw, sh, border, border, ow, oh);
  var img = ctx.getImageData(border, border, ow, oh);
  var data = img.data, n = ow * oh;
  var gray = new Float32Array(n);
  var hist = new Uint32Array(256);
  for (var i = 0, p = 0; i < n; i++, p += 4) {
    var g = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    if (invert) g = 255 - g;
    gray[i] = g;
    hist[Math.max(0, Math.min(255, Math.round(g)))]++;
  }
  // 1〜99パーセンタイルでコントラストを伸ばす（二値化はしない）
  function percentile(q) {
    var target = n * q, acc = 0;
    for (var v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
    return 255;
  }
  var lo = percentile(0.01), hi = percentile(0.99);
  var scaleF = hi > lo ? 255 / (hi - lo) : 1;
  for (var j = 0, q2 = 0; j < n; j++, q2 += 4) {
    var v2 = Math.max(0, Math.min(255, (gray[j] - lo) * scaleF));
    data[q2] = data[q2 + 1] = data[q2 + 2] = v2;
    data[q2 + 3] = 255;
  }
  ctx.putImageData(img, border, border);
  return cv;
}
// 濃い色の帯（青い帯に白文字など）を検出する
function detectDarkBands(source) {
  var w = source.width, h = source.height;
  var ctx = source.getContext('2d');
  var data = ctx.getImageData(0, 0, w, h).data;
  var rowFrac = new Float32Array(h);
  var step = 4; // 4pxおきに数えて高速化
  for (var y = 0; y < h; y++) {
    var dark = 0, total = 0;
    var rowOff = y * w * 4;
    for (var x = 0; x < w; x += step) {
      var p = rowOff + x * 4;
      var r = data[p], g = data[p + 1], b = data[p + 2];
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      var gray = 0.299 * r + 0.587 * g + 0.114 * b;
      var sat = mx > 0 ? (mx - mn) / mx : 0;
      if ((sat > 0.3 && gray < 200) || gray < 110) dark++;
      total++;
    }
    rowFrac[y] = dark / total;
  }
  var bands = [], y2 = 0;
  while (y2 < h) {
    if (rowFrac[y2] > 0.3) {
      var y0 = y2;
      while (y2 < h && rowFrac[y2] > 0.3) y2++;
      if (y2 - y0 >= 48 && y2 - y0 < h * 0.45) bands.push({ y0: y0, y1: y2 });
    } else y2++;
  }
  // 近い帯はまとめる
  var merged = [];
  bands.forEach(function (band) {
    var last = merged[merged.length - 1];
    if (last && band.y0 - last.y1 <= 24) last.y1 = band.y1;
    else merged.push({ y0: band.y0, y1: band.y1 });
  });
  return merged.slice(0, 6).map(function (band) {
    // 帯の左右範囲
    var colDark = new Uint32Array(Math.ceil(w / step));
    for (var yy = band.y0; yy < band.y1; yy += step) {
      var off = yy * w * 4;
      for (var xx = 0, ci = 0; xx < w; xx += step, ci++) {
        var pp = off + xx * 4;
        var rr = data[pp], gg = data[pp + 1], bb = data[pp + 2];
        var mx2 = Math.max(rr, gg, bb), mn2 = Math.min(rr, gg, bb);
        var gray2 = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        var sat2 = mx2 > 0 ? (mx2 - mn2) / mx2 : 0;
        if ((sat2 > 0.3 && gray2 < 200) || gray2 < 110) colDark[ci]++;
      }
    }
    var rows = Math.ceil((band.y1 - band.y0) / step);
    var x0 = 0, x1 = w;
    for (var c1 = 0; c1 < colDark.length; c1++) {
      if (colDark[c1] / rows > 0.3) { x0 = c1 * step; break; }
    }
    for (var c2 = colDark.length - 1; c2 >= 0; c2--) {
      if (colDark[c2] / rows > 0.3) { x1 = Math.min(w, (c2 + 1) * step); break; }
    }
    var pad = 10;
    return {
      x: Math.max(0, x0 - pad), y: Math.max(0, band.y0 - pad),
      w: Math.min(w, x1 + pad) - Math.max(0, x0 - pad),
      h: Math.min(h, band.y1 + pad) - Math.max(0, band.y0 - pad)
    };
  }).filter(function (b) { return b.w > 200 && b.h >= 48; });
}

// 演題の帯の直下にある「座長」「演者」行の切り出し範囲。
// 先頭の見出し帯（ページ上部）は除き、演題の帯は最大2つまで。
// 次の帯に食い込まないよう高さを制限する。
function personRowCrops(source, bands) {
  var pageH = source.height, pageW = source.width;
  var titleBands = (bands || []).filter(function (b) {
    return b.y > pageH * 0.12;
  }).slice(0, 2);
  var crops = [];
  titleBands.forEach(function (band, i) {
    var y = band.y + band.h;
    var h = Math.min(Math.max(band.h * 1.15, pageH * 0.11), pageH - y);
    var next = titleBands[i + 1];
    if (next && next.y > y) h = Math.min(h, Math.max(next.y - y, band.h * 0.6));
    h = Math.round(h);
    if (h < 60) return;
    var x = Math.max(0, band.x - Math.round(pageW * 0.03));
    crops.push({
      x: x, y: y,
      w: Math.min(pageW - x, band.w + Math.round(pageW * 0.06)),
      h: h
    });
  });
  return crops;
}

async function runOcr(pdf) {
  var phase = 'OCRエンジンを起動しています';
  function logger(m) {
    if (!m) return;
    if (m.status === 'recognizing text' && typeof m.progress === 'number') {
      status(phase + '… ' + Math.round(m.progress * 100) + '%');
    } else if (m.status === 'loading language traineddata') {
      status('OCRの日本語データを読み込んでいます…');
    }
  }
  status('OCR用の高解像度画像を準備しています…');
  var source = await renderOcrCanvas(pdf);
  var normal = grayscaleStretchCanvas(source, false, null);
  var bands = [];
  try { bands = detectDarkBands(source); } catch (e) { bands = []; }
  var bandCanvases = bands.map(function (b) {
    return grayscaleStretchCanvas(source, true, b);
  });
  // 座長・演者行は小さい文字なので、帯の下を切り出して拡大して読む
  var personCanvases = [];
  try {
    personCanvases = personRowCrops(source, bands).map(function (c) {
      return grayscaleStretchCanvas(source, false, c, 1.6);
    });
  } catch (e) { personCanvases = []; }

  var worker = null;
  try {
    if (Tesseract.createWorker) {
      worker = await withTimeout(
        Tesseract.createWorker('jpn', undefined, { logger: logger }),
        120000, 'OCRエンジン（Tesseract.js）の起動がタイムアウトしました（120秒）');
    }
  } catch (e) {
    worker = null; // 下の recognize 方式で再試行する
  }
  try {
    var fullText = '';
    phase = 'OCRで読み取り中です（全体）';
    status(phase + '…');
    if (worker) {
      await worker.setParameters({ tessedit_pageseg_mode: '3', user_defined_dpi: '300' });
      var res = await withTimeout(worker.recognize(normal),
        300000, 'OCRがタイムアウトしました（300秒）');
      fullText = (res && res.data && res.data.text) || '';
    } else {
      var res2 = await withTimeout(Tesseract.recognize(normal, 'jpn', { logger: logger }),
        300000, 'OCRがタイムアウトしました（300秒）');
      fullText = (res2 && res2.data && res2.data.text) || '';
    }
    var bandTexts = [];
    if (worker && bandCanvases.length) {
      phase = 'OCRで読み取り中です（青い帯の白文字）';
      status(phase + '…');
      try {
        await worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '300' });
        for (var i = 0; i < bandCanvases.length; i++) {
          try {
            var br = await withTimeout(worker.recognize(bandCanvases[i]),
              120000, '帯部分のOCRがタイムアウトしました');
            bandTexts.push((br && br.data && br.data.text) || '');
          } catch (e) { bandTexts.push(''); }
        }
      } catch (e) { /* 帯が読めなくても全体テキストで続ける */ }
    }
    var personTexts = [];
    if (worker && personCanvases.length) {
      phase = 'OCRで読み取り中です（座長・演者）';
      status(phase + '…');
      try {
        await worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '300' });
        for (var j = 0; j < personCanvases.length; j++) {
          try {
            var pr = await withTimeout(worker.recognize(personCanvases[j]),
              120000, '座長・演者行のOCRがタイムアウトしました');
            personTexts.push((pr && pr.data && pr.data.text) || '');
          } catch (e) { personTexts.push(''); }
        }
      } catch (e) { /* 読めなくても全体テキストで続ける */ }
    }
    return { text: fullText, bandTexts: bandTexts, personTexts: personTexts };
  } finally {
    if (worker) { try { await worker.terminate(); } catch (e) {} }
  }
}

async function extractPdf(useOcr) {
  var input = document.getElementById('pdf-file');
  if (!input.files || !input.files[0]) { status('先に案内PDFファイルを選んでください。'); return; }
  var file = input.files[0];
  try { var dt = new DataTransfer(); dt.items.add(file); document.getElementById('pdf').files = dt.files; } catch (e) {}
  status('読み取り中です…');
  var thumbError = null;
  try {
    var buf = await file.arrayBuffer();
    var pdf = await loadPdfDocument(buf);
    if (_fileKey(file) !== _thumbDoneKey) clearPdfThumbnailInput();
    try { await makePdfThumbnail(pdf, _fileKey(file)); }
    catch (e) { thumbError = e; }
    var embedded = '';
    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      embedded += tc.items.map(function (i) { return i.str; }).join('\n') + '\n';
    }
    var embeddedParsed = parseLectureText(embedded, []);
    var embeddedUseful = embedded.replace(/\s/g, '').length >= 40 &&
      (embeddedParsed.talks.some(function (t) { return t.title || t.speaker; }));
    var text = embedded, bandTexts = [], personTexts = [];
    if (useOcr || !embeddedUseful) {
      if (!window.Tesseract) {
        if (thumbError) thumbStatus('プレビュー画像を生成できませんでした。PDF自体は登録されます。');
        status('OCRの読み込みに失敗しました。手入力で登録してください。' +
          (thumbError ? ' プレビュー画像も生成できませんでした（PDF自体は登録されます）。保存時に確認が出ます。' : ''));
        if (embedded.trim()) fillFromText(embedded, []);
        return;
      }
      try {
        var ocr = await runOcr(pdf);
        bandTexts = ocr.bandTexts;
        personTexts = ocr.personTexts || [];
        text = embedded.trim() ? embedded + '\n' + ocr.text : ocr.text;
      } catch (ocrErr) {
        if (!embedded.trim()) throw ocrErr;
        status('OCRに失敗しました（' + ocrErr.message + '）。PDF内の文字だけで入力します。');
      }
    }
    if (!text.trim()) {
      if (thumbError) thumbStatus('プレビュー画像を生成できませんでした。PDF自体は登録されます。');
      status('文字を読み取れませんでした。手入力で登録してください。' +
        (thumbError ? ' プレビュー画像も生成できませんでした（PDF自体は登録されます）。保存時に確認が出ます。' : ''));
      return;
    }
    fillFromText(text, bandTexts, personTexts);
    if (thumbError) {
      thumbStatus('プレビュー画像を生成できませんでした。PDF自体は登録されます。');
    }
    status('無料のOCRで読み取りました（開始時刻・会場・単位・演題名・講師名・講師の所属・肩書・座長名・第2演題）。内容を必ず目視で確認し、修正の上、「保存する」を押してください。');
  } catch (err) {
    status('読み取りに失敗しました（' + err.message + '）。手入力で登録してください。' +
      'プレビュー画像も生成できていない場合は、保存時に確認が出ます。');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseLectureText: parseLectureText,
    isPlausibleTitle: isPlausibleTitle,
    extractVenue: extractVenue,
    extractUnits: extractUnits,
    extractTalks: extractTalks,
    parsePersonLine: parsePersonLine,
    cleanAffiliation: cleanAffiliation,
    personRowCrops: personRowCrops,
    ocrLines: ocrLines
  };
}

// ---- PDFの1ページ目画像（トップページ表示用）----
// 案内PDFを選ぶと1ページ目をJPEG化し、保存時にPDFと一緒に送信します。
// PDFだけ登録済みで画像が無い講演会は、編集画面を開いたときに
// 既存PDFから画像を補完生成します（「保存する」で登録されます）。
var _thumbPendingKey = '', _thumbPendingPromise = null;
var _thumbDoneKey = '', _thumbFailedKey = '', _thumbConfirmedKey = '';
function _fileKey(f){ return f ? (f.name + ':' + f.size + ':' + f.lastModified) : ''; }
// 別のPDFに切り替えたら、前のPDFの画像が残らないよう入力を空にする
function clearPdfThumbnailInput(){
  var img = document.getElementById('pdf_image');
  if (img) img.value = '';
  var wrap = document.getElementById('pdf-image-wrap');
  if (wrap) wrap.hidden = true;
}

async function renderPdfThumbnail(pdf, key){
  var page = await pdf.getPage(1);
  var base = page.getViewport({scale: 1});
  var scale = 600 / base.width; // 表示幅300pxの2倍で描画
  var vp = page.getViewport({scale: scale});
  var cv = document.createElement('canvas');
  cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  var ctx = cv.getContext('2d');
  if (!ctx) throw new Error('画像描画(canvas)を使えませんでした');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await withTimeout(
    page.render({canvasContext: ctx, viewport: vp}).promise,
    30000, 'PDF画像の描画がタイムアウトしました');
  var blob = await new Promise(function(res){
    if (cv.toBlob) cv.toBlob(res, 'image/jpeg', 0.85);
    else res(null);
  });
  if (!blob && cv.toDataURL) {
    // toBlob が使えない/失敗する環境向けの代替
    var dataUrl = cv.toDataURL('image/jpeg', 0.85);
    var bin = atob(dataUrl.split(',')[1] || '');
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], {type: 'image/jpeg'});
  }
  if (!blob || !blob.size) throw new Error('画像を生成できませんでした');
  var imgFile = new File([blob], 'pdf-page1.jpg', {type: 'image/jpeg'});
  var dt = new DataTransfer(); dt.items.add(imgFile);
  document.getElementById('pdf_image').files = dt.files;
  var prev = document.getElementById('pdf-image-preview');
  var wrap = document.getElementById('pdf-image-wrap');
  if (prev && wrap) { prev.src = URL.createObjectURL(blob); wrap.hidden = false; }
  _thumbDoneKey = key;
  if (_thumbFailedKey === key) _thumbFailedKey = '';
}

// 同じ対象の生成は1つにまとめ、成否を状態として保持する
function trackThumbnail(key, producer){
  if (key && key === _thumbDoneKey) return Promise.resolve();
  if (key && key === _thumbPendingKey && _thumbPendingPromise) return _thumbPendingPromise;
  _thumbPendingKey = key;
  _thumbPendingPromise = (async function(){
    try {
      await producer();
    } catch (e) {
      _thumbFailedKey = key;
      throw e;
    } finally {
      if (_thumbPendingKey === key) { _thumbPendingKey = ''; _thumbPendingPromise = null; }
    }
  })();
  return _thumbPendingPromise;
}
function makePdfThumbnail(pdf, key){
  return trackThumbnail(key, function(){ return renderPdfThumbnail(pdf, key); });
}
function makePdfThumbnailFromFile(file){
  if (!file) return Promise.reject(new Error('PDFファイルが選ばれていません'));
  var key = _fileKey(file);
  return trackThumbnail(key, async function(){
    var buf = await file.arrayBuffer();
    var pdf = await loadPdfDocument(buf);
    await renderPdfThumbnail(pdf, key);
  });
}
function makePdfThumbnailFromUrl(url){
  var key = 'existing:' + url;
  return trackThumbnail(key, async function(){
    var res = await fetch(url, {credentials: 'same-origin'});
    if (!res.ok) throw new Error('登録済みPDFを取得できませんでした（HTTP ' + res.status + '）');
    var buf = await res.arrayBuffer();
    var pdf = await loadPdfDocument(buf);
    await renderPdfThumbnail(pdf, key);
  });
}

(function(){
  var auto = document.getElementById('pdf-file');
  var main = document.getElementById('pdf');
  var form = document.getElementById('lecture-form');
  if (!form) return;
  var existingPdfUrl = form.getAttribute('data-existing-pdf') || '';
  var existingKey = existingPdfUrl ? ('existing:' + existingPdfUrl) : '';

  function generateForFile(file){
    if (_fileKey(file) !== _thumbDoneKey) clearPdfThumbnailInput();
    thumbStatus('プレビュー画像を生成しています…');
    return makePdfThumbnailFromFile(file).then(function(){
      thumbStatus('プレビュー画像を生成しました。「保存する」を押すとPDFと一緒に登録されます。');
    }, function(err){
      thumbStatus('プレビュー画像を生成できませんでした（' + err.message +
        '）。PDF自体は登録されます。保存時に確認が出ます。');
    });
  }
  if (auto) auto.addEventListener('change', function(){
    if (!auto.files || !auto.files[0]) return;
    try { var dt = new DataTransfer(); dt.items.add(auto.files[0]); if (main) main.files = dt.files; } catch(e){}
    generateForFile(auto.files[0]);
  });
  if (main) main.addEventListener('change', function(){
    if (!main.files || !main.files[0]) return;
    generateForFile(main.files[0]);
  });
  var removeBox = form.querySelector('input[name="remove_pdf"]');
  if (removeBox) removeBox.addEventListener('change', function(){
    if (removeBox.checked) {
      var img = document.getElementById('pdf_image');
      if (img) img.value = '';
    }
  });

  // PDFだけ登録済みで画像が無い場合は、既存PDFから補完生成する
  if (existingPdfUrl) {
    thumbStatus('登録済みPDFからプレビュー画像を生成しています…');
    makePdfThumbnailFromUrl(existingPdfUrl).then(function(){
      thumbStatus('登録済みPDFからプレビュー画像を生成しました。「保存する」を押すと登録され、トップページに表示されます。');
    }, function(err){
      thumbStatus('登録済みPDFからプレビュー画像を生成できませんでした（' + err.message +
        '）。PDF自体は登録されたままです。保存時に確認が出ます。');
    });
  }

  form.addEventListener('submit', function(ev){
    if (removeBox && removeBox.checked) return;
    // 保存対象のキー: 新しく選んだPDFがあればそれ、無ければ既存PDFの補完
    var key = '', file = null;
    if (main && main.files && main.files[0]) { file = main.files[0]; key = _fileKey(file); }
    else if (existingKey) { key = existingKey; }
    else return;
    if (key === _thumbDoneKey || key === _thumbConfirmedKey) return;
    // 画像生成が終わるまで保存を待つ。失敗したら黙って保存せず確認する
    ev.preventDefault();
    thumbStatus('プレビュー画像を生成しています…');
    var pending = file ? makePdfThumbnailFromFile(file)
                       : makePdfThumbnailFromUrl(existingPdfUrl);
    pending.then(function(){
      thumbStatus('プレビュー画像を生成しました。保存します…');
      form.requestSubmit();
    }, function(err){
      thumbStatus('プレビュー画像を生成できませんでした（' + err.message +
        '）。PDF自体は登録されます。');
      var ok = window.confirm(
        'プレビュー画像を生成できませんでした。\n' +
        'PDF自体は登録されますが、トップページに画像は表示されません。\n' +
        'このまま画像なしで保存しますか？');
      if (ok) { _thumbConfirmedKey = key; form.requestSubmit(); }
    });
  });
})();
