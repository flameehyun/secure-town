/* 마을 규칙: 분야 = 건물, 벽돌 수에 따른 레벨, 취약점, 분야 추가·수정. */
(function () {
  'use strict';

  var BRICKS_PER_LEVEL = 5;   // 벽돌 5장마다 1레벨
  var MAX_LEVEL = 5;
  // 마을 성장 5단계. need = 이 단계로 올라오기 위한 조건 (건물은 모두 Lv0에서 시작)
  //  level: 바로 앞 단계 건물 자리들의 레벨 합계, raidWins: 습격 방어 횟수, streak: 연속 공부일, shield: 보안 점수
  var STAGES = [
    { step: 1, name: '시골 마을', slots: 6, need: null },
    { step: 2, name: '읍내', slots: 8, need: { level: 8 } },
    { step: 3, name: '신도시', slots: 10, need: { level: 15, raidWins: 1 } },
    { step: 4, name: '스마트 시티', slots: 12, need: { level: 24, shield: 70 } },
    { step: 5, name: '시큐어 시티', slots: 12, need: { level: 34, shield: 85 } }
  ];
  var SLOTS = { 1: 6, 2: 8 }; // 첫 두 단계 자리 수 (분야 관리 안내문에서 쓴다)
  var NAME_MAX = 12;          // 분야 이름 최대 글자 수

  var DEFAULTS = ['네트워크', '클라우드', '데이터베이스', '정보보안', '리눅스', '프로그래밍 언어'];
  // 이름이 알려진 분야는 어울리는 건물로, 나머지는 '<분야> 연구소'로 짓는다
  var KNOWN = {
    '네트워크': { building: '방화벽 성벽', art: 'wall' },
    '클라우드': { building: '클라우드 항구', art: 'port' },
    '데이터베이스': { building: '데이터 센터', art: 'server' },
    '정보보안': { building: '보안 관제탑', art: 'tower' },
    '도커': { building: '컨테이너 항구', art: 'port' },
    '프로그래밍 언어': { building: '코딩 연구소', art: 'laptop' },
    '리눅스': { building: '서버 농장', art: 'terminal' }
  };

  // 내가 추가한 분야는 펼친 노트북 또는 쌓인 책 그림 (이름에 따라 늘 같은 쪽으로)
  function autoArt(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h + name.charCodeAt(i)) % 2;
    return h ? 'books' : 'laptop';
  }
  function makeSubject(name) {
    var k = KNOWN[name];
    return k ? { name: name, building: k.building, art: k.art, auto: false }
      : { name: name, building: name + ' 연구소', art: autoArt(name), auto: true };
  }

  // 예전에 저장된 분야 목록 다듬기 (한 번만):
  // 알려진 분야 그림 갱신(리눅스 → 터미널), 직접 만든 분야의 옛 '연구소' 그림 → 노트북·책,
  // 리눅스가 기본 분야가 되었으므로 없으면 한 번 넣는다 (그 뒤에 지우면 다시 넣지 않음)
  function upgrade(list) {
    var changed = false;
    list.forEach(function (s) {
      var k = KNOWN[s.name];
      if (k && s.art !== k.art && !s.auto) { s.art = k.art; changed = true; }
      if (s.auto && s.art === 'lab') { s.art = autoArt(s.name); changed = true; }
    });
    var st = Store.loadSettings();
    if (!st.linuxDefault) {
      if (!list.some(function (s) { return s.name === '리눅스'; })) list.push(makeSubject('리눅스'));
      st.linuxDefault = true;
      Store.saveSettings(st);
      changed = true;
    }
    if (!st.programmingDefault) {
      var programming = Store.loadRenames()['프로그래밍 언어'] || '프로그래밍 언어';
      if (!list.some(function (s) { return s.name === programming; })) list.push(makeSubject(programming));
      st.programmingDefault = true;
      Store.saveSettings(st);
      changed = true;
    }
    if (changed) Store.saveSubjects(list);
    return list;
  }

  // 분야 목록. 처음이면 기본 6개 + 예전 버전 카드에 있던 분야를 이어 붙인다.
  function subjects() {
    var list = Store.loadSubjects();
    if (list && list.length) return upgrade(list);
    var st0 = Store.loadSettings();
    if (!st0.linuxDefault || !st0.programmingDefault) {
      st0.linuxDefault = true;
      st0.programmingDefault = true;
      Store.saveSettings(st0);
    }
    list = DEFAULTS.map(makeSubject);
    var names = Object.create(null);
    list.forEach(function (s) { names[s.name] = true; });
    var extra = Store.loadCards().map(function (c) { return c.subject; })
      .concat(Object.keys(Store.loadTown().buildings || {}));
    extra.forEach(function (n) {
      if (n && !names[n]) { names[n] = true; list.push(makeSubject(n)); }
    });
    Store.saveSubjects(list);
    return list;
  }

  function subjectInfo(name) {
    var list = subjects();
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return makeSubject(name);
  }

  function cleanName(name) { return String(name || '').replace(/\s+/g, ' ').trim(); }

  function checkName(name, list, except) {
    if (!name) return '분야 이름을 적어 주세요.';
    if (Object.prototype.hasOwnProperty.call(Object.prototype, name)) return '다른 분야 이름을 써 주세요.';
    if (name.length > NAME_MAX) return '분야 이름은 ' + NAME_MAX + '자까지 쓸 수 있어요.';
    var dup = list.some(function (s) { return s.name !== except && s.name.toLowerCase() === name.toLowerCase(); });
    return dup ? '이미 있는 분야예요.' : null;
  }

  // 성공하면 null, 실패하면 이유를 돌려준다
  function addSubject(raw) {
    var name = cleanName(raw);
    var list = subjects();
    var err = checkName(name, list);
    if (err) return err;
    list.push(makeSubject(name));
    Store.saveSubjects(list);
    return null;
  }

  function renameSubject(from, raw) {
    var name = cleanName(raw);
    if (name === from) return null;
    var list = subjects();
    var err = checkName(name, list, from);
    if (err) return err;
    list.forEach(function (s) {
      if (s.name !== from) return;
      s.name = name;
      if (s.auto) s.building = name + ' 연구소';   // 자동으로 지은 건물 이름만 따라 바꾼다
    });
    Store.saveSubjects(list);
    Store.renameCardsSubject(from, name);
    // 기본 문제 분야도 새 이름을 따라가게 기록한다
    var renames = Store.loadRenames();
    var mapped = false;
    Object.keys(renames).forEach(function (k) { if (renames[k] === from) { renames[k] = name; mapped = true; } });
    if (!mapped && window.BANK.some(function (b) { return b.subject === from; })) renames[from] = name;
    Store.saveRenames(renames);
    var town = Store.loadTown();
    if (town.buildings[from]) { town.buildings[name] = town.buildings[from]; delete town.buildings[from]; }
    Store.saveTown(town);
    return null;
  }

  function deleteSubject(name) {
    var list = subjects();
    if (list.length <= 1) return '분야는 하나 이상 있어야 해요.';
    if (Quiz.allQuestions().some(function (q) { return q.subject === name && q.bank && !q.optional; })) {
      return '기본 문제가 들어 있는 분야는 지울 수 없어요. 이름은 바꿀 수 있어요.';
    }
    if (Store.loadCards().some(function (c) { return c.subject === name; })) {
      return '내가 추가한 문제가 있는 분야는 지울 수 없어요. 문제를 먼저 지우거나 이름을 바꿔 주세요.';
    }
    Store.saveSubjects(list.filter(function (s) { return s.name !== name; }));
    var town = Store.loadTown();
    delete town.buildings[name];
    Store.saveTown(town);
    return null;
  }

  // 건물은 공사 전(Lv0)으로 시작해서 첫 벽돌을 쌓으면 완공(Lv1)된다
  function building(town, subject) {
    var b = town.buildings[subject];
    if (!b) b = town.buildings[subject] = { bricks: 0, level: 0 };
    if (b.bricks === 0 && b.level === 1) b.level = 0;   // 예전 버전은 벽돌 없이 Lv1로 시작했다
    return b;
  }

  function vulnerableCards(subject, cards) {
    return cards.filter(function (c) { return c.subject === subject && c.vulnerable; });
  }

  function levelForBricks(bricks) {
    if (bricks <= 0) return 0;
    return Math.min(MAX_LEVEL, 1 + Math.floor(bricks / BRICKS_PER_LEVEL));
  }

  // 벽돌을 쌓고, 취약점이 없으면 레벨을 올린다. 레벨이 오르면 이벤트를 돌려준다.
  function addBricks(town, subject, n, cards) {
    var b = building(town, subject);
    b.bricks += n;
    return tryLevelUp(town, subject, cards);
  }

  function tryLevelUp(town, subject, cards) {
    var b = building(town, subject);
    var target = levelForBricks(b.bricks);
    if (target <= b.level) return null;
    if (vulnerableCards(subject, cards).length > 0) return null;   // 패치 전엔 업그레이드 잠김
    var from = b.level;
    b.level = target;
    return { type: 'levelup', subject: subject, from: from, to: target };
  }

  // 다음 레벨까지 진행 상황 (예: 7 / 10)
  function progress(town, subject) {
    var b = building(town, subject);
    if (b.level >= MAX_LEVEL) return { have: b.bricks, need: b.bricks, max: true };
    return { have: b.bricks, need: b.level === 0 ? 1 : b.level * BRICKS_PER_LEVEL, max: false };
  }

  function sumOf(town, list) {
    return list.reduce(function (sum, s) { return sum + building(town, s.name).level; }, 0);
  }

  // 다음 단계 조건 하나하나의 달성 여부
  function checks(town, current, next) {
    var n = next.need;
    var have = sumOf(town, subjects().slice(0, current.slots));   // 지금 단계 자리의 건물만 센다
    var list = [{ key: 'level', label: '건물 레벨 합계', have: have, goal: n.level }];
    if (n.raidWins) list.push({ key: 'raid', label: '습격 방어', have: town.raidWins || 0, goal: n.raidWins });
    if (n.streak) list.push({ key: 'streak', label: '연속 공부', have: town.streak || 0, goal: n.streak, unit: '일' });
    if (n.shield) list.push({ key: 'shield', label: '방패', have: town.securityScore || 0, goal: n.shield });
    list.forEach(function (c) { c.done = c.have >= c.goal; });
    return list;
  }

  // 지금 단계: 매번 1단계부터 조건을 다시 따져서 정한다 → 방패가 떨어지면 단계도 내려갈 수 있다.
  // 단, 이미 올랐던 단계는 방패가 기준보다 SHIELD_GRACE 넘게 떨어질 때만 내려간다 (경계에서 깜빡이지 않게).
  // 건물 레벨·습격 방어 횟수는 줄지 않으므로, 단계가 내려가는 이유는 방패(보안 점수)다.
  var SHIELD_GRACE = 5;
  function stage(town) {
    var prev = Math.max(1, Math.min(STAGES.length, town.stageReached || 1));
    var i = 0;
    while (i + 1 < STAGES.length) {
      var had = i + 2 <= prev;   // 올라갈 단계가 이미 가 봤던 단계인가
      var ok = checks(town, STAGES[i], STAGES[i + 1]).every(function (c) {
        return c.done || (had && c.key === 'shield' && c.have >= c.goal - SHIELD_GRACE);
      });
      if (!ok) break;
      i++;
    }
    town.stageReached = i + 1;
    var cur = STAGES[i], next = STAGES[i + 1] || null;
    return { step: cur.step, name: cur.name, slots: cur.slots, next: next ? next.name : null,
      nextSlots: next ? next.slots : cur.slots, checks: next ? checks(town, cur, next) : [] };
  }

  // 지금 단계에서 마을에 지어진 분야
  function built(town) { return subjects().slice(0, stage(town).slots); }

  function isBuilt(town, subject) {
    return built(town).some(function (s) { return s.name === subject; });
  }

  function levelSum(town) { return sumOf(town, built(town)); }

  window.Town = {
    BRICKS_PER_LEVEL: BRICKS_PER_LEVEL,
    STAGES: STAGES,
    SLOTS: SLOTS,
    NAME_MAX: NAME_MAX,
    SHIELD_GRACE: SHIELD_GRACE,
    subjects: subjects,
    subjectInfo: subjectInfo,
    addSubject: addSubject,
    renameSubject: renameSubject,
    deleteSubject: deleteSubject,
    building: building,
    built: built,
    isBuilt: isBuilt,
    vulnerableCards: vulnerableCards,
    addBricks: addBricks,
    tryLevelUp: tryLevelUp,
    progress: progress,
    levelSum: levelSum,
    stage: stage
  };
})();
