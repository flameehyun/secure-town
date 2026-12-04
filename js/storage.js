/* 저장소: 카드·문제 진행·마을·플레이 기록·설정을 localStorage에 보관한다.
 * - 저장할 때마다 '.bak'에 마지막 정상 값을 함께 남기고, 읽다가 값이 깨져 있으면 그 백업으로 복구한다.
 * - 주소에 ?test 를 붙이면 'secureTown.test.' 접두사를 써서 진짜 데이터와 완전히 분리된 공간을 쓴다.
 * - 마을 슬롯 3칸(1번은 예전 키 그대로), 서버 없는 '기기 옮기기 코드'를 지원한다. */
(function () {
  'use strict';

  var TEST = /[?&]test\b/.test(window.location.search);
  var BASE = TEST ? 'secureTown.test.' : 'secureTown.';

  // 마을 슬롯 3칸: 같은 기기를 여러 사람이 써도 마을이 섞이지 않게.
  // 1번 슬롯은 예전 키를 그대로 쓴다(기존 데이터 그대로), 2·3번은 's2.' 's3.' 접두사.
  var SLOT_COUNT = 3;
  var SLOT_KEY = BASE + 'slot';
  function slotNS(n) { return n === 1 ? BASE : BASE + 's' + n + '.'; }
  function readSlot() {
    var n = 1;
    try { n = Number(window.localStorage.getItem(SLOT_KEY)) || 1; } catch (e) { n = 1; }
    return n >= 1 && n <= SLOT_COUNT ? Math.floor(n) : 1;
  }
  var SLOT = readSlot();
  function keysFor(ns) {
    return {
      cards: ns + 'cards.v1',
      progress: ns + 'progress.v1',
      subjects: ns + 'subjects.v1',
      renames: ns + 'renames.v1',
      town: ns + 'town.v1',
      log: ns + 'log.v1',
      settings: ns + 'settings.v1'
    };
  }
  var KEYS = keysFor(slotNS(SLOT));
  var GAME_KEYS = ['cards', 'progress', 'subjects', 'renames', 'town'];   // '새 게임'이 지우는 것

  // 사생활 보호 모드 등에서 localStorage가 막혀도 앱은 메모리로 계속 돈다.
  var memory = {};
  function readRaw(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return key in memory ? memory[key] : null; }
  }
  function writeRaw(key, value) {
    memory[key] = value;
    try { window.localStorage.setItem(key, value); } catch (e) { /* 메모리에만 저장 */ }
  }
  function removeRaw(key) {
    delete memory[key];
    try { window.localStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  // 복구 결과를 모아 두었다가 앱이 시작할 때 알려 준다
  var notices = [];

  function parse(raw, check) {
    try {
      var v = JSON.parse(raw);
      return check(v) ? { ok: true, value: v } : { ok: false };
    } catch (e) { return { ok: false }; }
  }

  // 저장값을 읽는다. 깨졌으면 백업 → 그래도 안 되면 기본값. 깨진 원본은 '.broken'에 남긴다.
  function readJSON(key, fallback, check) {
    var raw = readRaw(key);
    if (raw === null) return fallback;
    var main = parse(raw, check);
    if (main.ok) return main.value;
    writeRaw(key + '.broken', raw);
    var bak = readRaw(key + '.bak');
    var backup = bak === null ? { ok: false } : parse(bak, check);
    if (backup.ok) {
      writeRaw(key, bak);
      notices.push({ type: 'recovered', key: key });
      return backup.value;
    }
    removeRaw(key);
    notices.push({ type: 'reset', key: key });
    return fallback;
  }

  function writeJSON(key, value) {
    var raw = JSON.stringify(value);
    writeRaw(key, raw);
    writeRaw(key + '.bak', raw);   // 마지막 정상 상태
  }

  var isArray = function (v) { return Array.isArray(v); };
  var isObject = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };

  /* ---------- 날짜 (로컬 기준 YYYY-MM-DD) ---------- */
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(key, days) {
    var p = key.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    d.setDate(d.getDate() + days);
    return dateKey(d);
  }
  function today() { return dateKey(new Date()); }

  /* ---------- 내가 추가한 문제(카드) ---------- */
  // card: { id, term, desc, subject, certTag, stars, createdAt, vulnerable, wrong, lastWrong }
  function isValidCard(c) {
    return c && typeof c.id === 'string' && typeof c.term === 'string' &&
      typeof c.desc === 'string' && typeof c.subject === 'string';
  }
  function loadCards() { return readJSON(KEYS.cards, [], isArray).filter(isValidCard); }
  function saveCards(cards) { writeJSON(KEYS.cards, cards); }

  function newId() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function addCard(input) {
    var cards = loadCards();
    var card = {
      id: newId(),
      term: input.term.trim().slice(0, 60),
      desc: input.desc.trim().slice(0, 300),
      subject: input.subject,
      certTag: (input.certTag || '').trim().slice(0, 60),
      stars: 0,
      createdAt: new Date().toISOString(),
      vulnerable: false,
      wrong: 0,
      lastWrong: null
    };
    cards.push(card);
    saveCards(cards);
    return card;
  }

  function updateCard(card) {
    var cards = loadCards();
    for (var i = 0; i < cards.length; i++) if (cards[i].id === card.id) { cards[i] = card; break; }
    saveCards(cards);
  }

  function deleteCard(id) { saveCards(loadCards().filter(function (c) { return c.id !== id; })); }

  /* ---------- 기본 문제 진행 상황 ---------- */
  // progress: { 문제id: { stars, vulnerable, wrong, lastWrong } }
  function loadProgress() { return readJSON(KEYS.progress, {}, isObject); }
  function saveProgress(p) { writeJSON(KEYS.progress, p); }

  /* ---------- 분야 목록과 이름 바꾸기 ---------- */
  // subject: { name, building, art, auto } — 순서대로 마을 건물 자리에 들어간다
  function loadSubjects() {
    var list = readJSON(KEYS.subjects, null, isArray);
    return list ? list.filter(function (s) { return s && typeof s.name === 'string' && s.name; }) : null;
  }
  function saveSubjects(list) { writeJSON(KEYS.subjects, list); }

  // 기본 문제의 원래 분야 이름 → 사용자가 바꾼 이름
  function loadRenames() { return readJSON(KEYS.renames, {}, isObject); }
  function saveRenames(r) { writeJSON(KEYS.renames, r); }

  function renameCardsSubject(from, to) {
    var cards = loadCards();
    cards.forEach(function (c) { if (c.subject === from) c.subject = to; });
    saveCards(cards);
  }

  /* ---------- 마을 ---------- */
  function defaultTown() {
    return {
      owner: '',            // 사용자가 정한 이름(닉네임). 마을 이름은 '<owner>의 시큐어 타운'
      name: '',
      character: null,      // 'guard' | 'cat' | 'lock' — 정해지지 않았으면 첫 설정 화면으로 간다
      coins: 0,
      securityScore: 50,    // 방패: 0~100의 상태 값, 50 = 기본 보안 상태
      streak: 0,
      lastStudyDate: null,
      visitStreak: 0,
      lastVisitDate: null,
      lastRaidDate: null,   // 마지막 (진짜) 습격 날짜
      occupied: null,       // 습격 실패로 점거된 분야 이름
      decorations: [],      // 습격 방어 성공 장식 ('monument')
      items: { shield: 0, time: 0 },   // 상점에서 산 습격 아이템
      buildings: {}         // 분야 -> { bricks, level }
    };
  }
  function loadTown() {
    var t = readJSON(KEYS.town, null, isObject);
    var base = defaultTown();
    if (!t) return base;
    for (var k in base) if (!(k in t)) t[k] = base[k];
    if (!isObject(t.buildings)) t.buildings = {};
    if (!isObject(t.items)) t.items = { shield: 0, time: 0 };
    return t;
  }
  function saveTown(t) { writeJSON(KEYS.town, t); }

  var VISIT_REWARD = 5;
  function recordVisit() {
    var town = loadTown();
    var date = today();
    if (!town.character || town.lastVisitDate >= date) return null;
    var continued = town.lastVisitDate === addDays(date, -1);
    var streak = Number.isSafeInteger(town.visitStreak) && town.visitStreak > 0 ? town.visitStreak : 1;
    town.visitStreak = continued ? streak + 1 : 1;
    town.lastVisitDate = date;
    var coins = continued ? VISIT_REWARD : 0;
    town.coins = (Number(town.coins) || 0) + coins;
    saveTown(town);
    return { streak: town.visitStreak, coins: coins };
  }

  // 꾸준함 보너스: 연속 공부 7일마다 방패 +5, 30일마다 +15 (30의 배수 날은 +15만)
  var STREAK_BONUS = { week: 5, month: 15 };

  // 오늘 공부했음을 기록한다. 연속 공부일이 보너스 날에 닿으면 { streak, bonus }를 돌려준다.
  function markStudied(town) {
    var t = today();
    if (town.lastStudyDate === t) return null;
    town.streak = town.lastStudyDate === addDays(t, -1) ? town.streak + 1 : 1;
    town.lastStudyDate = t;
    var bonus = town.streak % 30 === 0 ? STREAK_BONUS.month : town.streak % 7 === 0 ? STREAK_BONUS.week : 0;
    if (!bonus) return null;
    town.securityScore = Math.min(100, (town.securityScore || 0) + bonus);
    return { streak: town.streak, bonus: bonus };
  }

  /* ---------- 설정 (난이도 · 효과) ---------- */
  var DEFAULT_SETTINGS = { raidSeconds: 60, bonusSeconds: 5, reduceMotion: false, theme: 'sky', sound: false, quizLang: 'ko', quizSubjects: [] };
  function loadSettings() {
    var s = readJSON(KEYS.settings, {}, isObject);
    for (var k in DEFAULT_SETTINGS) if (!(k in s)) s[k] = DEFAULT_SETTINGS[k];
    if (s.raidSeconds !== 60 && s.raidSeconds !== 30) s.raidSeconds = DEFAULT_SETTINGS.raidSeconds;
    return s;
  }
  function saveSettings(s) { writeJSON(KEYS.settings, s); }

  /* ---------- 플레이 기록 (난이도 비교용) ---------- */
  // entry: { at, mode, subject, total, correct, seconds, raidSeconds, bonusSeconds, result }
  var LOG_MAX = 1000;
  function loadLog() { return readJSON(KEYS.log, [], isArray); }
  function addLog(entry) {
    var log = loadLog();
    log.push(entry);
    writeJSON(KEYS.log, log.slice(-LOG_MAX));
  }
  function clearLog() { writeJSON(KEYS.log, []); }

  /* ---------- 초기화 · 복구 테스트 ---------- */
  // 새 게임: 마을·문제 진행·내 문제를 지운다. 플레이 기록과 설정은 남긴다.
  function resetGame() {
    GAME_KEYS.forEach(function (k) {
      removeRaw(KEYS[k]); removeRaw(KEYS[k] + '.bak'); removeRaw(KEYS[k] + '.broken');
    });
  }

  // 복구가 되는지 직접 확인하는 버튼용: 마을 저장값을 일부러 깨뜨린다(백업은 그대로)
  function corruptTownForTest() { writeRaw(KEYS.town, '{"이건": 깨진 값'); }

  function takeNotices() { var n = notices; notices = []; return n; }

  /* ---------- 백업 파일 (다른 기기·브라우저로 옮기기, 로그인 없이) ---------- */
  var BACKUP_KIND = 'secure-town-backup';
  function exportAll() {
    var data = {};
    Object.keys(KEYS).forEach(function (k) {
      var raw = readRaw(KEYS[k]);
      if (raw !== null) { try { data[k] = JSON.parse(raw); } catch (e) { /* 깨진 값은 빼고 저장 */ } }
    });
    return { kind: BACKUP_KIND, version: 1, savedAt: new Date().toISOString(), data: data };
  }

  /* ---------- 마을 슬롯 ---------- */
  // 다른 슬롯의 마을 요약 (전환하지 않고 미리 보기용). 비었거나 깨졌으면 null
  function peekSlot(n) {
    var raw = readRaw(keysFor(slotNS(n)).town);
    if (raw === null) return null;
    try {
      var t = JSON.parse(raw);
      if (!isObject(t) || !t.character) return null;
      var lv = 0;
      if (isObject(t.buildings)) Object.keys(t.buildings).forEach(function (k) { lv += (t.buildings[k] && t.buildings[k].level) || 0; });
      return { owner: String(t.owner || ''), name: String(t.name || ''), character: String(t.character), streak: Number(t.streak) || 0, levelSum: lv, lastStudyDate: t.lastStudyDate || null };
    } catch (e) { return null; }
  }
  // 슬롯을 바꾼다. 저장 키가 통째로 바뀌므로 부르는 쪽에서 새로 고친다
  function switchSlot(n) {
    if (n < 1 || n > SLOT_COUNT) return;
    try { window.localStorage.setItem(SLOT_KEY, String(n)); } catch (e) { /* 막혀 있으면 1번만 쓴다 */ }
  }

  /* ---------- 기기 옮기기 코드 (서버 없이, 복사·붙여넣기) ---------- */
  // 백업과 같은 내용(플레이 기록 제외)을 'ST1.' + base64 한 줄로 만든다. 한글도 깨지지 않게 UTF-8로 바꿔 담는다.
  var CODE_PREFIX = 'ST1.';
  function toBase64(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function fromBase64(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function exportCode() {
    var all = exportAll();
    delete all.data.log;
    return CODE_PREFIX + toBase64(JSON.stringify(all));
  }
  function importCode(code) {
    var text = String(code || '').replace(/\s+/g, '');
    if (text.indexOf(CODE_PREFIX) !== 0) return '시큐어 타운 옮기기 코드가 아니에요. ST1. 로 시작하는 코드를 붙여 넣어 주세요.';
    if (text.length > 3 * 1024 * 1024) return '코드가 너무 길어요.';
    var obj;
    try { obj = JSON.parse(fromBase64(text.slice(CODE_PREFIX.length))); } catch (e) { return '코드가 잘렸거나 바뀌었어요. 처음부터 끝까지 다시 복사해 주세요.'; }
    return importAll(obj, { keepLog: true });
  }

  // 형식이 맞는지 먼저 전부 확인한 뒤에만 덮어쓴다. 실패하면 지금 데이터는 그대로다.
  function importAll(obj, opts) {
    if (!isObject(obj) || obj.kind !== BACKUP_KIND || !isObject(obj.data)) return '시큐어 타운 백업 파일이 아니에요.';
    var d = obj.data;
    var checks = { cards: isArray, progress: isObject, subjects: isArray, renames: isObject, town: isObject, log: isArray, settings: isObject };
    for (var k in d) {
      if (!checks[k]) return '알 수 없는 항목이 있어요: ' + k;
      if (!checks[k](d[k])) return k + ' 항목의 형식이 올바르지 않아요.';
    }
    GAME_KEYS.concat(opts && opts.keepLog ? ['settings'] : ['log', 'settings']).forEach(function (k) { if (!(k in d)) { removeRaw(KEYS[k]); removeRaw(KEYS[k] + '.bak'); } });
    Object.keys(d).forEach(function (k) { writeJSON(KEYS[k], d[k]); });
    return null;
  }

  window.Store = {
    TEST: TEST,
    SLOT: SLOT,
    SLOT_COUNT: SLOT_COUNT,
    peekSlot: peekSlot,
    switchSlot: switchSlot,
    exportCode: exportCode,
    importCode: importCode,
    STREAK_BONUS: STREAK_BONUS,
    today: today,
    addDays: addDays,
    loadCards: loadCards,
    addCard: addCard,
    updateCard: updateCard,
    deleteCard: deleteCard,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    loadSubjects: loadSubjects,
    saveSubjects: saveSubjects,
    loadRenames: loadRenames,
    saveRenames: saveRenames,
    renameCardsSubject: renameCardsSubject,
    loadTown: loadTown,
    saveTown: saveTown,
    markStudied: markStudied,
    recordVisit: recordVisit,
    VISIT_REWARD: VISIT_REWARD,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    loadLog: loadLog,
    addLog: addLog,
    clearLog: clearLog,
    resetGame: resetGame,
    corruptTownForTest: corruptTownForTest,
    takeNotices: takeNotices,
    exportAll: exportAll,
    importAll: importAll
  };
})();
