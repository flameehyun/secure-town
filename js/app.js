/* 시큐어 타운 앱: 화면 전환과 각 화면
 * (타이틀 / 첫 설정 / 마을 / 오답 노트 / 점검 / 결과 / 습격 / 설정 / 플레이 기록 / 게임 설명) */
(function () {
  'use strict';

  var h = UI.h, art = UI.art;
  var screen = document.getElementById('screen');
  var tabs = document.querySelectorAll('.tab');

  var state = {
    tab: 'title',        // 앱을 열면 항상 게임 타이틀 화면부터
    onboardChar: 'guard',
    onboardName: '',
    editing: false,      // 첫 설정 화면을 '이름·지킴이 바꾸기'로 쓰는 중
    noteView: 'wrong',
    noteSubject: null,   // 오답 노트 분야 필터 (null = 전체)
    manageSubjects: false,
    session: null,       // 진행 중인 점검
    result: null,        // 방금 끝난 점검 결과
    raid: null,          // 진행 중인 습격
    raidResult: null,
    raidUse: { shield: false, time: false },
    showStages: false,
    aboutFrom: 'title'
  };
  var timer = null;

  var SCORE = { correct: 2, patchBonus: 3, wrong: -1 };   // 보안 점수(방패) 변화량 (오답 부담을 줄여 -1)
  var CHECK_PASS = 0.5;   // 점검 한 판: 절반(10문제 중 5개) 이상 맞히면 통과(성공), 아니면 실패
  var COMBO_BONUS = { 3: 2, 5: 5 };   // 연속 정답 콤보 보너스 코인 (3연속, 5연속)
  var PERFECT_SHIELD = 3;              // 한 판을 전부 맞히면 방패 +3

  // 매일 공부 가속: 연속 공부일이 길수록 정답 하나에 쌓이는 벽돌이 늘어 마을이 빨리 자란다
  // (어제나 오늘 공부했을 때만 이어진 것으로 본다)
  function activeStreak(town) {
    var t = Store.today();
    return town.lastStudyDate === t || town.lastStudyDate === Store.addDays(t, -1) ? (town.streak || 0) : 0;
  }
  function brickBoost(town) {
    var s = activeStreak(town);
    return s >= 7 ? 3 : s >= 3 ? 2 : 1;
  }
  var STAGE_EMOJI = ['🌾', '🏘️', '🏢', '🌇', null];     // 시골 마을 · 읍내 · 신도시 · 스마트 시티 · 시큐어 시티(전용 그림)
  // 습격 규칙: 시골 마을은 건물 4개를 지으면 첫 습격 한 번, 읍내부터는 불규칙하게(최소 3일 뒤, 늦어도 7일 안). 직접 입력 최대 10문제, 절반(50%) 이상 막으면 방어 성공.
  var RAID = { size: 10, pass: 0.5, minCards: 5, cooldown: 7, winScore: 10, winCoins: 50, loseScore: -10 };
  var GANGS = ['피싱 공격', '랜섬웨어 공격', '디도스 공격', 'SQL 인젝션 공격'];
  var SHOP = [
    { key: 'shield', name: '방어 방패', price: 30, desc: '습격에서 오답 1번을 막아 줘요' },
    { key: 'time', name: '시간 연장', price: 20, desc: '습격 제한 시간 +20초' }
  ];
  var RAID_TIPS = [
    '습격 문제는 직접 입력이에요. 용어는 철자까지 정확히 외워 두세요.',
    '금 간 건물은 습격 때 점거당할 수 있어요. 습격 전에 오답 노트로 취약점부터 패치하세요.',
    '피싱은 가짜 메시지나 링크로 사람을 속여요. 수상한 링크는 누르기 전에 주소부터 확인해요.',
    '랜섬웨어에 대비해 중요한 데이터는 따로 백업해 두는 습관을 들여요.',
    '코인을 모아 방어 방패를 사 두면 습격에서 한 번 실수해도 버틸 수 있어요.'
  ];

  function settings() { return Store.loadSettings(); }

  /* ---------- 공통 ---------- */
  function go(tab) {
    if (tab !== 'raid') state.raidResult = null;   // 다른 화면으로 가면 습격 결과는 닫는다
    state.showStages = false;                      // 단계 안내는 마을에 들어올 때마다 접힌 채로
    if (tab !== state.tab) state.bubble = null;    // 화면을 옮기면 지킴이가 새 말을 한다
    state.tab = tab;
    render();
    window.scrollTo(0, 0);
    document.querySelector('.app').scrollTop = 0;   // PC에서는 게임 창 안쪽이 스크롤된다
  }

  var NO_TABS = { title: 1, onboard: 1, about: 1, settings: 1, records: 1 };
  function render() {
    if (state.tab === 'title' || state.tab === 'town') {
      var visit = Store.recordVisit();
      if (visit && visit.coins) {
        setTimeout(function () { UI.toast('연속 접속 ' + visit.streak + '일 · 코인 +' + visit.coins); }, 0);
      }
    }
    hideTip(true);   // 화면이 바뀌면 열린 설명 말풍선은 닫는다
    clearInterval(timer);
    screen.textContent = '';
    // 실제로 습격 문제를 푸는 동안에만 어두운 숲색으로 바뀐다 (대기·결과 화면은 평소 색)
    document.body.classList.toggle('raid-mode', state.tab === 'raid' && !!state.raid);
    document.body.classList.toggle('raid-loss', state.tab === 'raid' && !!state.raidResult && !state.raidResult.win);
    document.body.classList.toggle('no-tabs', !!NO_TABS[state.tab]);
    document.body.classList.toggle('reduce-motion', !!settings().reduceMotion);
    applyTheme();
    applyTimeOfDay();
    var activeTab = state.tab === 'result' ? 'check' : (state.tab === 'rank' || state.tab === 'badges') ? 'town' : state.tab;
    tabs.forEach(function (t) {
      var on = t.dataset.tab === activeTab;
      t.classList.toggle('active', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    document.querySelector('.tab[data-tab="raid"]').classList.toggle('alert', raidStatus(Store.loadTown()).ready);
    var view = {
      title: renderTitle, onboard: renderOnboard, about: renderAbout, settings: renderSettings, records: renderRecords,
      town: renderTown, rank: renderRank, badges: renderBadges, note: renderNote, check: renderCheck, result: renderResult, raid: renderRaid
    }[state.tab];
    screen.appendChild(view());
    renderWorld();
    var pauseDialog = screen.querySelector('.pause-dialog');
    if (pauseDialog) { pauseDialog.showModal(); return; }
    var first = screen.querySelector('[data-autofocus]');
    if (first) {
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'nearest' });   // 하단 탭에 가려지지 않게 (scroll-padding으로 여백 확보)
    }
  }

  /* ---------- 넓은 화면: 살아 있는 마을 (배경 + 상태 막대) ---------- */
  var world = document.getElementById('world');
  /* ---------- 지킴이 말풍선 ----------
     초보(시골 마을·읍내)는 응원, 능력자(신도시 이상)는 '보안 지킴이가 되어 간다'는 멘트.
     습격·점거·취약점·연속 공부 같은 지금 상황이 있으면 그 멘트가 섞여 나온다.
     같은 화면 안에서는 멘트를 유지하고, 탭을 옮기거나 말풍선을 누르면 바뀐다. */
  var LINES = {
    rookie: [
      '오늘도 한 문제씩! 같이 해 보자 💪',
      '틀려도 괜찮아, 오답 노트가 있잖아',
      '벽돌 하나하나가 우리 마을이 돼!',
      '처음엔 다 어려워. 천천히 가 보자',
      '점검 한 판만 같이 할까?',
      '모르는 용어, 오늘 내 거로 만들자!'
    ],
    pro: [
      '이 마을, 이제 해커들이 피해 가는 것 같아',
      '보안 지킴이 다 됐네! 방패가 든든해 🛡️',
      '취약점 보이면 바로 패치! 역시 프로야',
      '이 정도면 보안 엔지니어 실력인데?',
      '우리 마을 방화벽, 오늘도 이상 없음 ✅',
      '해커들 사이에 소문났대. 여긴 못 뚫는다고'
    ],
    master: ['시큐어 시티 시장님, 오늘도 순찰 가요!', '끝까지 키운 마을이야. 정말 대단해!'],
    raid: ['막아 낸다! 🛡️', '침착하게, 아는 것부터!', '우리 마을은 우리가 지킨다!', '한 문제만 더 맞히면 돼!']
  };
  function situationLines(town) {
    var out = [];
    if (town.occupied) out.push('☠ 점거된 ' + Town.subjectInfo(town.occupied).building + ', 되찾으러 가자!');
    if (town.shakenOn === Store.today()) out.push('오늘 습격에 좀 흔들렸지만… 다시 쌓으면 돼!');
    var all = Quiz.allQuestions();
    if (Town.built(town).some(function (s) { return Town.vulnerableCards(s.name, all).length; })) out.push('금 간 건물부터 고치자. 오답 노트로 가 볼까?');
    if (town.streak >= 3) out.push('벌써 ' + town.streak + '일째! 꾸준함이 최고의 방패야');
    var sp = specialty(town);
    if (sp) out = out.concat(sp.lines);   // 마을 특색 멘트
    return out;
  }
  function pickLine(town, night, fresh) {
    var step = Town.stage(town).step;
    var ctx = night ? 'raid' : step <= 2 ? 'rookie' : 'pro';
    if (!fresh && state.bubble && state.bubble.ctx === ctx) return state.bubble.text;
    var pool = LINES[ctx].slice();
    if (ctx === 'pro' && step === 5) pool = pool.concat(LINES.master);
    if (!night) {
      var now = situationLines(town);
      if (now.length && Math.random() < 0.5) pool = now;   // 지금 상황 멘트는 절반 확률로
    }
    var prev = state.bubble && state.bubble.text;
    var choices = pool.filter(function (t) { return t !== prev; });
    var text = (choices.length ? choices : pool)[Math.floor(Math.random() * (choices.length || pool.length))];
    state.bubble = { ctx: ctx, text: text };
    return text;
  }
  /* ---------- 오늘의 미션: 날짜마다 3개, 하나에 15코인, 셋 다 하면 +30 ----------
     같은 날에는 언제 들어와도 같은 미션 (날짜로 섞는다) */
  var MISSION_COINS = 15, MISSION_ALL_COINS = 30;
  var MISSION_POOL = [
    { id: 'check1', group: 'checks', text: '점검 1판 하기', goal: 1, key: 'checks' },
    { id: 'check2', group: 'checks', text: '점검 2판 하기', goal: 2, key: 'checks' },
    { id: 'pass1', group: 'pass', text: '점검 통과하기 (5개 이상)', goal: 1, key: 'passes' },
    { id: 'correct15', group: 'correct', text: '정답 15개 맞히기', goal: 15, key: 'correct' },
    { id: 'combo3', group: 'combo', text: '한 판에 3연속 정답', goal: 3, key: 'combo' },
    { id: 'combo5', group: 'combo', text: '한 판에 5연속 정답', goal: 5, key: 'combo' },
    { id: 'fix2', group: 'fix', text: '오답 노트 2개 고치기', goal: 2, key: 'patches' },
    { id: 'fast3', group: 'fast', text: '보너스 시간 안에 3개 맞히기', goal: 3, key: 'fast' },
    { id: 'subject', group: 'subject', text: '', goal: 1, key: 'subject' }
  ];
  function seeded(str) {   // 날짜 문자열 → 0~1 사이 수를 차례로 내놓는 작은 난수
    var x = 0;
    for (var i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) % 2147483647;
    return function () { x = (x * 48271) % 2147483647; return x / 2147483647; };
  }
  function todayMissions(town) {
    var today = Store.today();
    if (town.missions && town.missions.date === today && Array.isArray(town.missions.list)) return town.missions;
    var rnd = seeded(today);
    var pool = MISSION_POOL.slice().sort(function () { return rnd() - 0.5; });
    var used = {}, list = [];
    var built = Town.built(town);
    pool.forEach(function (m) {
      if (list.length >= 3 || used[m.group]) return;
      if (m.id === 'fix2' && !Quiz.allQuestions().some(function (q) { return q.vulnerable; })) return;   // 고칠 문제가 없으면 빼기
      if (m.id === 'subject' && !built.length) return;
      used[m.group] = true;
      var item = { id: m.id, key: m.key, text: m.text, goal: m.goal, have: 0, done: false };
      if (m.id === 'subject') { item.subject = built[Math.floor(rnd() * built.length)].name; item.text = item.subject + ' 점검 1판 하기'; }
      list.push(item);
    });
    town.missions = { date: today, list: list, allDone: false };
    return town.missions;
  }
  // 한 판이 끝날 때 미션을 채운다. 새로 끝낸 미션 목록을 돌려준다 (코인은 여기서 바로 준다)
  function progressMissions(town, d) {
    var ms = todayMissions(town), done = [];
    ms.list.forEach(function (m) {
      if (m.done) return;
      if (m.key === 'combo') m.have = Math.max(m.have, d.combo || 0);
      else if (m.key === 'subject') m.have += d.subject === m.subject ? 1 : 0;
      else m.have += d[m.key] || 0;
      if (m.have >= m.goal) { m.have = m.goal; m.done = true; town.coins += MISSION_COINS; done.push({ text: m.text, coins: MISSION_COINS }); }
    });
    if (!ms.allDone && ms.list.length && ms.list.every(function (m) { return m.done; })) {
      ms.allDone = true; town.coins += MISSION_ALL_COINS;
      town.stats = town.stats || {}; town.stats.missionAll = (town.stats.missionAll || 0) + 1;
      done.push({ text: '오늘의 미션 모두 완료!', coins: MISSION_ALL_COINS, all: true });
    }
    return done;
  }

  /* ---------- 업적 도감: 조건을 채우면 배지를 얻고, 하나를 대표 칭호로 단다 ---------- */
  var BADGES = [
    { id: 'first_check', icon: '🔰', name: '새내기 점검원', hint: '점검 1판 끝내기', test: function (t) { return st(t).checks >= 1; } },
    { id: 'first_pass', icon: '✅', name: '첫 통과', hint: '점검 처음 통과하기', test: function (t) { return st(t).passes >= 1; } },
    { id: 'perfect', icon: '💯', name: '빈틈없는 점검', hint: '한 판 10문제 모두 맞히기', test: function (t) { return st(t).perfects >= 1; } },
    { id: 'combo5', icon: '🔥', name: '다섯 연속', hint: '한 판에 5연속 정답', test: function (t) { return st(t).bestCombo >= 5; } },
    { id: 'combo10', icon: '☄️', name: '멈출 수 없는 지킴이', hint: '한 판에 10연속 정답', test: function (t) { return st(t).bestCombo >= 10; } },
    { id: 'patch10', icon: '🩹', name: '패치 장인', hint: '오답 노트 문제 10번 고치기', test: function (t) { return st(t).patches >= 10; } },
    { id: 'streak3', icon: '📅', name: '사흘 연속', hint: '3일 연속 공부하기', test: function (t) { return (t.streak || 0) >= 3; } },
    { id: 'streak7', icon: '🗓️', name: '일주일 지킴이', hint: '7일 연속 공부하기', test: function (t) { return (t.streak || 0) >= 7; } },
    { id: 'streak30', icon: '🏆', name: '한 달 지킴이', hint: '30일 연속 공부하기', test: function (t) { return (t.streak || 0) >= 30; } },
    { id: 'raid1', icon: '🛡️', name: '첫 습격 방어', hint: '해커 습격 처음 막아 내기', test: function (t) { return (t.raidWins || 0) >= 1; } },
    { id: 'raid3', icon: '🏯', name: '철벽 수비대', hint: '해커 습격 3번 막아 내기', test: function (t) { return (t.raidWins || 0) >= 3; } },
    { id: 'lv5', icon: '⭐', name: '첫 Lv5 건물', hint: '건물 하나를 Lv5까지 키우기', test: function (t) { return Town.built(t).some(function (s) { return Town.building(t, s.name).level >= 5; }); } },
    { id: 'spec', icon: '🧭', name: '마을 특색 발견', hint: '한 분야 건물을 Lv2까지 키워 특색 만들기', test: function (t) { return !!specialty(t); } },
    { id: 'stage2', icon: '🏘️', name: '읍내 입성', hint: '마을을 읍내로 키우기', test: function (t) { return Town.stage(t).step >= 2; } },
    { id: 'stage3', icon: '🏢', name: '신도시 개발자', hint: '마을을 신도시로 키우기', test: function (t) { return Town.stage(t).step >= 3; } },
    { id: 'stage4', icon: '🌇', name: '스마트 시티 설계자', hint: '마을을 스마트 시티로 키우기', test: function (t) { return Town.stage(t).step >= 4; } },
    { id: 'stage5', icon: '🏰', name: '시큐어 시티 시장', hint: '마을을 시큐어 시티로 완성하기', test: function (t) { return Town.stage(t).step >= 5; } },
    { id: 'mission_all', icon: '🎯', name: '미션 올클리어', hint: '하루 미션 3개 모두 끝내기', test: function (t) { return st(t).missionAll >= 1; } },
    { id: 'rank1', icon: '👑', name: '이웃 마을 1등', hint: '이웃 마을 순위 1위 하기', test: function (t) { return neighborBoard(t).rank === 1; } }
  ];
  function st(town) {
    var s = town.stats || {};
    return { checks: s.checks || 0, passes: s.passes || 0, perfects: s.perfects || 0, bestCombo: s.bestCombo || 0, patches: s.patches || 0, missionAll: s.missionAll || 0 };
  }
  // 새로 얻은 배지를 town에 적고 목록을 돌려준다 (저장은 부르는 쪽에서)
  function checkBadges(town) {
    town.badges = town.badges || {};
    var got = [];
    BADGES.forEach(function (b) {
      if (town.badges[b.id]) return;
      var ok = false;
      try { ok = b.test(town); } catch (e) { ok = false; }
      if (ok) { town.badges[b.id] = Store.today(); got.push(b); }
    });
    if (got.length && !town.title) town.title = got[0].id;   // 첫 배지는 자동으로 대표 칭호
    return got;
  }
  function badgeById(id) { for (var i = 0; i < BADGES.length; i++) if (BADGES[i].id === id) return BADGES[i]; return null; }
  function announceBadges(got) {
    if (!got.length) return;
    setTimeout(function () {
      UI.toast('🏅 업적 달성! ' + got.map(function (b) { return b.icon + ' ' + b.name; }).join(', '));
      sfx('reward');
    }, 450);
  }

  function renderBadges() {
    var town = Store.loadTown();
    var have = BADGES.filter(function (b) { return town.badges && town.badges[b.id]; }).length;
    var frag = document.createDocumentFragment();
    frag.appendChild(backButton('마을', 'town'));
    frag.appendChild(header('업적 ' + have + ' / ' + BADGES.length, '업적 도감'));
    var cur = badgeById(town.title);
    frag.appendChild(h('section', { class: 'card title-card' },
      h('span', { class: 'title-badge', 'aria-hidden': 'true' }, cur ? cur.icon : '🏅'),
      h('div', null, h('span', { class: 'spec-label' }, '대표 칭호'),
        h('b', null, cur ? cur.name : '아직 없어요'),
        h('span', { class: 'muted' }, '얻은 배지를 누르면 대표 칭호로 달 수 있어요'))));
    var grid = h('div', { class: 'badge-grid' });
    BADGES.forEach(function (b) {
      var got = town.badges && town.badges[b.id];
      var on = town.title === b.id;
      grid.appendChild(h('button', {
        class: 'badge-sticker' + (got ? ' got' : ' locked') + (on ? ' on' : ''), type: 'button', disabled: !got,
        'aria-pressed': got ? String(on) : null,
        'aria-label': got ? b.name + ' · ' + got + ' 획득' + (on ? ' · 대표 칭호' : ' · 누르면 대표 칭호로') : '잠김 · ' + b.hint,
        onclick: function () { var t = Store.loadTown(); t.title = b.id; Store.saveTown(t); render(); UI.toast(b.icon + ' ' + b.name + ' 칭호를 달았어요'); }
      },
        h('span', { class: 'b-icon', 'aria-hidden': 'true' }, got ? b.icon : '🔒'),
        h('b', null, got ? b.name : '???'),
        h('span', null, got ? got.slice(5).replace('-', '/') + ' 획득' : b.hint)));
    });
    frag.appendChild(h('section', { class: 'card' }, grid));
    return frag;
  }

  /* ---------- 마을 특색: 가장 많이 키운 분야를 따라 마을이 분화한다 ----------
     가장 벽돌이 많은 건물이 Lv2 이상이고 2등보다 앞서면 그 분야 마을이 된다.
     1등이 둘 이상이면 '균형 잡힌 마을'. 건물 그림 종류(art)로 정해서 내가 추가한 분야도 특색을 얻는다. */
  var SPECIALTIES = {
    wall: { name: '성벽 요새 마을', emoji: '🏰', desc: '튼튼한 방화벽 성벽이 마을을 빙 둘러요',
      lines: ['성벽 위에서 보니 수상한 패킷이 다 보여!', '우리 마을 방화벽은 규칙대로만 열려요 🏰'] },
    port: { name: '구름 항구 마을', emoji: '☁️', desc: '구름 위로 컨테이너 배가 드나드는 항구 마을이에요',
      lines: ['오늘도 구름 항구에 배가 가득해!', '서버가 필요하면 구름에서 바로 빌려 와요 ☁️'] },
    server: { name: '데이터 도서관 마을', emoji: '📚', desc: '데이터가 책처럼 차곡차곡 정리된 마을이에요',
      lines: ['데이터 도서관은 오늘도 정리 정돈 완벽!', '인덱스 덕분에 뭐든 금방 찾아요 📚'] },
    tower: { name: '관제탑 마을', emoji: '📡', desc: '높은 관제탑이 밤낮으로 마을을 지켜봐요',
      lines: ['관제탑 레이더에 이상 신호 없음 📡', '수상한 로그는 관제탑이 먼저 알아채요!'] },
    terminal: { name: '터미널 마을', emoji: '🐧', desc: '검은 화면 속 명령어 한 줄로 마을이 움직여요',
      lines: ['ls 한 번이면 마을이 한눈에 보여!', 'sudo는 꼭 필요할 때만, 최소 권한이 원칙이야 🐧'] },
    lab: { name: '연구 마을', emoji: '🔬', desc: '새로운 기술을 실험하는 연구소 마을이에요',
      lines: ['연구소에서 새 기술을 실험 중이야 🔬', '오늘의 연구 주제는 뭐로 할까?'] },
    balanced: { name: '균형 잡힌 마을', emoji: '⚖️', desc: '여러 분야를 고르게 키우고 있어요',
      lines: ['골고루 공부하는 게 제일 단단해!', '어느 쪽으로 공격해 와도 끄떡없어 ⚖️'] }
  };
  function specialty(town) {
    var list = Town.built(town).map(function (s) { var b = Town.building(town, s.name); return { s: s, bricks: b.bricks, level: b.level }; })
      .sort(function (a, b) { return b.bricks - a.bricks; });
    if (!list.length || list[0].level < 2) return null;
    if (list[1] && list[1].bricks === list[0].bricks) return Object.assign({ key: 'balanced', art: 'shield' }, SPECIALTIES.balanced);
    var top = list[0].s;
    var sp = SPECIALTIES[top.art] || SPECIALTIES.lab;
    return Object.assign({ key: top.art, art: top.art, subject: top.name, level: list[0].level }, sp,
      top.auto ? { name: top.name + ' 연구 마을', emoji: top.art === 'books' ? '📚' : '💻' } : {});
  }

  /* ---------- 이웃 마을 순위 (게임 속 가상 마을, 서버 없이 동작) ----------
     마을 점수 = 건물 레벨 합계 × 10 + 방패 + 연속 공부일 × 5
     이웃 마을도 날마다 조금씩 자라서 순위가 바뀐다 (같은 날에는 항상 같은 값) */
  var NEIGHBORS = [
    { name: '보안왕 펭귄 마을', emoji: '🐧', spec: '🏰 성벽 요새', base: 560, perDay: 9 },
    { name: '새벽 부엉이 마을', emoji: '🦉', spec: '📡 관제탑', base: 450, perDay: 8 },
    { name: '데이터 곰 마을', emoji: '🐻', spec: '📚 데이터 도서관', base: 360, perDay: 7 },
    { name: '패치 여우 마을', emoji: '🦊', spec: '⚖️ 균형 잡힌', base: 290, perDay: 6 },
    { name: '구름 토끼 마을', emoji: '🐰', spec: '☁️ 구름 항구', base: 210, perDay: 6 },
    { name: '꼼꼼 다람쥐 마을', emoji: '🐿️', spec: '📚 데이터 도서관', base: 150, perDay: 5 },
    { name: '철벽 거북이 마을', emoji: '🐢', spec: '🏰 성벽 요새', base: 90, perDay: 4 },
    { name: '새싹 병아리 마을', emoji: '🐥', spec: '🌱 이제 막 시작', base: 40, perDay: 3 }
  ];
  function villageScore(town) {
    return Town.levelSum(town) * 10 + town.securityScore + (town.streak || 0) * 5;
  }
  function neighborBoard(town) {
    var days = Math.max(0, Math.min(120, Math.round((Date.parse(Store.today()) - Date.parse('2026-12-01')) / 864e5)));
    var sp = specialty(town);
    var rows = NEIGHBORS.map(function (n) { return { name: n.name, emoji: n.emoji, spec: n.spec, score: n.base + n.perDay * days }; });
    rows.push({ me: true, name: townTitle(town), emoji: null, spec: sp ? sp.emoji + ' ' + sp.name.replace(/ 마을$/, '') : '🌱 특색 만드는 중', score: villageScore(town) });
    rows.sort(function (a, b) { return b.score - a.score || (a.me ? -1 : b.me ? 1 : 0); });
    var rank = 0;
    rows.forEach(function (r, i) { r.rank = i + 1; if (r.me) rank = i + 1; });
    return { rows: rows, rank: rank, total: rows.length };
  }

  function renderRank() {
    var town = Store.loadTown();
    var board = neighborBoard(town);
    var me = board.rows[board.rank - 1];
    var above = board.rows[board.rank - 2];
    var buddy = UI.characterInfo(town.character);
    var frag = document.createDocumentFragment();
    frag.appendChild(backButton('마을', 'town'));
    frag.appendChild(header('이웃 마을 ' + board.total + '곳', '이웃 마을 순위'));
    frag.appendChild(h('section', { class: 'card rank-hero' },
      h('span', { class: 'rank-medal r' + Math.min(board.rank, 4) }, board.rank + '위'),
      h('div', null,
        h('b', null, board.rank === 1 ? '우리 마을이 1등이에요! 👑' : '다음 순위까지 ' + (above.score - me.score + 1) + '점'),
        h('span', { class: 'muted' }, board.rank === 1 ? '이웃 마을들이 우리 마을을 따라 배우고 있대요' : above.emoji + ' ' + josa(above.name, '을', '를') + ' 따라잡으면 ' + (board.rank - 1) + '위')),
      h('span', { class: 'rank-buddy', 'aria-hidden': 'true' }, UI.character(buddy.key, 'happy'))));
    var list = h('ol', { class: 'rank-list' });
    board.rows.forEach(function (r) {
      list.appendChild(h('li', { class: 'rank-row' + (r.me ? ' me' : '') + (r.rank <= 3 ? ' top' : '') },
        h('span', { class: 'rank-no' }, r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : String(r.rank)),
        h('span', { class: 'rank-face', 'aria-hidden': 'true' }, r.me ? UI.character(town.character, 'happy') : r.emoji),
        h('span', { class: 'rank-name' }, h('b', null, r.me ? r.name + ' (나)' : r.name), h('span', null, r.spec)),
        h('span', { class: 'rank-score' }, r.score.toLocaleString('ko-KR'), h('small', null, '점'))));
    });
    frag.appendChild(h('section', { class: 'card' }, list));
    frag.appendChild(h('section', { class: 'card beige' },
      h('h2', { class: 'card-title' }, '마을 점수는 이렇게 매겨요'),
      h('ul', { class: 'todo' },
        h('li', null, h('span', { class: 'dot good' }), '건물 레벨 합계 × 10 (지금 ' + Town.levelSum(town) * 10 + '점)'),
        h('li', null, h('span', { class: 'dot good' }), '방패(보안 점수) (지금 ' + town.securityScore + '점)'),
        h('li', null, h('span', { class: 'dot good' }), '연속 공부일 × 5 (지금 ' + (town.streak || 0) * 5 + '점)')),
      h('p', { class: 'muted', style: { margin: '10px 0 0' } }, '이웃 마을은 게임 속 가상 마을이에요. 온라인 순위가 아니라서 내 정보는 어디에도 보내지 않아요. 이웃 마을도 날마다 조금씩 자라요.')));
    frag.appendChild(h('button', { class: 'btn', type: 'button', 'data-autofocus': true, onclick: function () { startCheck({}); } }, '점검으로 점수 올리기'));
    return frag;
  }

  /* ---------- 접속 시간에 따라 낮 · 해 질 녘 · 밤 (테마 색은 그대로, 빛만 바뀜) ----------
     낮 6~17시 · 해 질 녘 17~20시 · 밤 20~6시. 습격 중에는 시간과 상관없이 따로 '완전히 어두운' 화면.
     확인용: 주소에 ?tod=evening 또는 ?tod=night 를 붙이면 그 시간으로 보인다. */
  function timeOfDay() {
    var forced = (window.location.search.match(/[?&]tod=(day|evening|night)\b/) || [])[1];
    if (forced) return forced;
    var hr = new Date().getHours();
    return hr >= 6 && hr < 17 ? 'day' : hr >= 17 && hr < 20 ? 'evening' : 'night';
  }
  function applyTimeOfDay() {
    var t = timeOfDay();
    ['day', 'evening', 'night'].forEach(function (k) { document.body.classList.toggle('tod-' + k, k === t); });
  }
  // 켜 둔 채로 시간이 지나면 10분마다 다시 맞춘다
  setInterval(function () { applyTimeOfDay(); var w = document.getElementById('world'); if (w && !document.body.classList.contains('raid-mode')) renderWorld(); }, 600000);

  /* ---------- 테마 배경 ---------- */
  var THEMES = [
    { key: 'sky', name: '맑은 하늘', colors: ['#D7ECF4', '#FFF9EE'] },
    { key: 'sunset', name: '노을', colors: ['#FFCDB2', '#FFF1E4'] },
    { key: 'blossom', name: '벚꽃', colors: ['#F8D2DF', '#FFF4F4'] },
    { key: 'mint', name: '민트 숲', colors: ['#C3EBDA', '#F0FAF2'] },
    { key: 'cyber', name: '사이버 블루', colors: ['#9FD3FF', '#E8F4FF'] }   // 보안 테마: 파란 회로·방패·자물쇠
  ];
  function applyTheme() {
    var key = settings().theme || 'sky';
    THEMES.forEach(function (t) { document.body.classList.toggle('theme-' + t.key, t.key === key); });
    var petals = document.getElementById('petals');
    if (key === 'blossom' && !petals) {
      petals = h('div', { id: 'petals', 'aria-hidden': 'true' });
      for (var i = 0; i < 14; i++) petals.appendChild(h('i', { style: { left: (i * 7.3 % 100) + '%', animationDelay: (i * 0.9 % 9) + 's', animationDuration: (9 + i % 5) + 's' } }));
      document.body.appendChild(petals);
    } else if (key !== 'blossom' && petals) petals.remove();
    // 사이버 블루: 0·1과 자물쇠·방패가 천천히 떠오른다
    var bits = document.getElementById('bits');
    if (key === 'cyber' && !bits) {
      bits = h('div', { id: 'bits', 'aria-hidden': 'true' });
      var glyph = ['0', '1', '1', '0', '🔒', '1', '0', '🛡', '0', '1', '1', '0', '🔑', '1', '0', '1'];
      for (var j = 0; j < glyph.length; j++) bits.appendChild(h('i', { style: { left: (j * 6.3 + 2) % 100 + '%', animationDelay: (j * 1.3 % 12) + 's', animationDuration: (12 + j % 6) + 's' } }, glyph[j]));
      document.body.appendChild(bits);
    } else if (key !== 'cyber' && bits) bits.remove();
  }

  /* ---------- 건물 성장 연출 ----------
     레벨이 오를수록 건물이 커지고 장식이 붙는다.
     Lv1 잔디 언덕 · Lv2 꽃 · Lv3 깃발 · Lv4 창문 불빛 · Lv5 반짝이와 금빛
     아래 벽돌 5칸은 다음 레벨까지 얼마나 남았는지 (최고 레벨이면 금색) */
  function growDecor(box, level) {
    box.classList.add('grow', 'lv-' + level);
    if (level < 1) return box;
    box.insertBefore(h('span', { class: 'g-mound', 'aria-hidden': 'true' }), box.firstChild);
    if (level >= 5) box.insertBefore(h('span', { class: 'g-glow', 'aria-hidden': 'true' }), box.firstChild);
    if (level >= 2) box.appendChild(h('span', { class: 'g-flower', 'aria-hidden': 'true' }, h('i'), h('i')));
    if (level >= 3) box.appendChild(h('span', { class: 'g-flag', 'aria-hidden': 'true' }));
    if (level >= 4) box.appendChild(h('span', { class: 'g-lights', 'aria-hidden': 'true' }));
    if (level >= 5) box.appendChild(h('span', { class: 'g-spark', 'aria-hidden': 'true' }, h('i', null, '✦'), h('i', null, '✦'), h('i', null, '✦')));
    return box;
  }
  function brickDots(town, subject) {
    var b = Town.building(town, subject);
    var p = Town.progress(town, subject);
    var lit;
    if (p.max) lit = 5;
    else if (b.level === 0) lit = 0;
    else {
      var from = b.level === 1 ? 1 : (b.level - 1) * Town.BRICKS_PER_LEVEL;
      lit = Math.max(0, Math.min(4, Math.floor((p.have - from) / (p.need - from) * 5)));
    }
    var row = h('span', { class: 'g-dots' + (p.max ? ' max' : ''), 'aria-hidden': 'true' });
    for (var i = 0; i < 5; i++) row.appendChild(h('i', i < lit ? { class: 'on' } : null));
    return row;
  }

  var bubbleShown = {};   // 말풍선 자리별로 마지막에 보인 멘트 (같은 멘트면 다시 튀지 않게)
  function speechBubble(town, night, cls) {
    var text = pickLine(town, night, false);
    var same = bubbleShown[cls] === text;
    bubbleShown[cls] = text;
    var el = h('button', { type: 'button', class: 'bubble ' + cls + (same ? ' still' : ''), 'aria-live': 'polite', title: '눌러서 다른 말 듣기',
      onclick: function () {
        el.textContent = bubbleShown[cls] = pickLine(town, night, true);
        el.classList.remove('still', 'pop'); void el.offsetWidth; el.classList.add('pop');
      } }, text);
    return el;
  }

  function renderWorld() {
    var stageTip = document.getElementById('stage-tooltip');
    if (stageTip) stageTip.remove();
    if (!world || !window.matchMedia('(min-width: 1000px)').matches) { if (world) world.textContent = ''; return; }
    var town = Store.loadTown();
    var started = !!town.character;
    var isHome = state.tab === 'title';
    var stage = started ? Town.stage(town) : { step: 1, name: '시골 마을' };
    var night = document.body.classList.contains('raid-mode');
    world.className = 'stage-' + stage.step + (night ? ' night' : '') + (town.shakenOn === Store.today() ? ' shaken' : '') + (night ? '' : ' tod-' + timeOfDay());
    var previousBuildings = world.querySelector('.w-buildings');
    var buildingsScroll = previousBuildings ? previousBuildings.scrollTop : 0;
    world.textContent = '';

    if (started) {
      var buddy = UI.characterInfo(town.character);
      world.appendChild(h('div', { class: 'w-hud' },
        h('span', { class: 'w-buddy' }, UI.character(buddy.key, 'happy')),
        h('b', { class: 'w-name' }, townTitle(town)),
        // 오른쪽 정렬: 단계 + 불·방패·코인
        h('span', { class: 'w-right' },
          stagePreview(stage),
          h('span', { class: 'w-stats' }, statPill('streak', town, 'right'), statPill('shield', town, 'right'), statPill('coin', town, 'right')))));
    }

    world.appendChild(h('div', { class: 'w-sky' }, h('span', { class: 'w-sun' }), h('span', { class: 'w-cloud c1' }), h('span', { class: 'w-cloud c2' })));
    world.appendChild(h('div', { class: 'w-ground' }));
    world.appendChild(h('div', { class: 'w-tod', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i'), h('i')));   // 해 질 녘·밤 빛 (별 6개)

    if (started) {
      var all = Quiz.allQuestions();
      var bump = state.bump;   // 방금 벽돌이 쌓인 건물 (한 번만 튄다)
      state.bump = null;
      var row = h('div', { class: 'w-buildings', role: 'group', 'aria-label': '내 마을 건물 · 누르면 그 분야 점검' });
      var subjects = Town.subjects();
      var built = subjects.slice(0, stage.slots);
      // 단계별 구분선: 시골 마을 줄은 점선만, 이후 단계는 이름과 아이콘을 표시한다
      var tierAt = function (i) { var prev = 0; for (var k = 0; k < Town.STAGES.length; k++) { var st = Town.STAGES[k]; if (st.slots > prev && i === prev) return st; prev = st.slots; } return null; };
      var tierLine = function (st) {
        if (st.step === 1) return h('div', { class: 'w-tier w-tier-divider', 'aria-hidden': 'true' });
        return h('div', { class: 'w-tier' + (st.step > stage.step ? ' next' : ''), 'aria-hidden': 'true' },
          stageIcon(st.step, 'w-tier-ic'), h('span', null, st.name));
      };
      built.forEach(function (s, idx) {
        var tier = tierAt(idx);
        if (tier) row.appendChild(tierLine(tier));
        var b = Town.building(town, s.name);
        var vuln = Town.vulnerableCards(s.name, all).length;
        var occupied = town.occupied === s.name;
        row.appendChild(h('button', { type: 'button', class: 'w-bld' + (b.level === 0 ? ' unbuilt' : '') + (vuln || occupied ? ' cracked' : '') + (bump === s.name ? ' bump' : ''),
          'aria-label': s.building + ', ' + s.name + (b.level === 0 ? ' 공사 전' : ' 레벨 ' + b.level) + (vuln ? ', 취약점 ' + vuln + '개' : '') + ' · ' + s.name + ' 점검 시작',
          onclick: function () { if (!state.raid) startCheck({ subject: s.name }); } },
          occupied ? h('span', { class: 'badge occupied' }, '☠') : vuln ? h('span', { class: 'badge warn' }, '!') : null,
          growDecor(h('div', { class: 'w-art' }, art(s.art), vuln ? art('crack', 'w-crack') : null), b.level),
          h('b', null, s.building),
          h('span', { class: 'w-meta' }, (b.level === 0 ? '공사 전' : 'Lv' + b.level) + ' · ' + s.name),
          brickDots(town, s.name)));
      });
      var waiting = subjects.slice(stage.slots);
      if (waiting.length) {
        row.appendChild(h('div', { class: 'w-tier' }, h('span', null, '추가 학습 분야')));
        waiting.forEach(function (s) {
          var hasQuestions = all.some(function (q) { return q.subject === s.name; });
          row.appendChild(h('button', { class: 'w-bld waiting-subject', type: 'button', disabled: !!state.raid,
            'aria-label': s.name + (hasQuestions ? ' 점검 시작' : ' 문제 추가'),
            onclick: function () {
              if (hasQuestions) { startCheck({ subject: s.name }); return; }
              state.noteSubject = s.name;
              state.addOpen = true;
              go('note');
              document.getElementById('term').focus();
            } },
            h('div', { class: 'w-art' }, art(s.art)),
            h('b', null, s.name),
            h('span', { class: 'w-meta' }, hasQuestions ? '점검 시작' : '문제 추가')));
        });
      }
      // 2열에서 홀수로 끝날 때만 옆에 다음 분야를 추가할 칸을 둔다.
      if (subjects.length % 2 === 1) {
        row.appendChild(h('button', { type: 'button', class: 'w-plot', onclick: function () { state.manageSubjects = true; go('note'); } },
          h('span', { class: 'plot-plus', 'aria-hidden': 'true' }, '+'), '분야 추가'));
      }
      world.appendChild(row);
      row.scrollTop = buildingsScroll;
      // 오른쪽: 지평선부터 지킴이 앞까지 듬성듬성 보안 마을 풍경 (멀수록 작게)
      var re = currentReaction();   // 점검에서 막 답했으면 지킴이가 반응한다
      // 마을 특색이 생기면 그 분야 건물이 풍경 곳곳에 들어서고, 언덕에 마을 팻말이 선다
      var sp = specialty(town);
      if (isHome && sp && sp.key === 'terminal') sp = null;
      var sa = sp && sp.key !== 'balanced' ? sp.art : null;
      world.appendChild(h('div', { class: 'w-townscape' + (sp ? ' spec spec-' + sp.key : ''), 'aria-hidden': 'true' },
        art('house', 't1'), art('tree', 't2'), art(sa || 'apartment', 't3'),
        art('house', 't4'), art(sa || 'tree', 't5'), art(sa === 'tower' ? 'apartment' : 'tower', 't6'), art(sa || 'apartment', 't7'),
        sp ? h('span', { class: 'spec-sign' }, h('b', null, sp.emoji + ' ' + sp.name)) : null));
      world.appendChild(h('div', { class: 'w-chars' },
        // 지킴이 뒤 기초 마을: 산으로 구분된 언덕 (배경용)
        h('div', { class: 'w-village', 'aria-hidden': 'true' }, art('mountains', 'v-mtn')),
        // 습격 중에는 지킴이가 방패를 들고 마을을 지킨다
        h('span', { class: 'w-guard' + (night ? ' armed' : '') + (re ? ' react-' + re.type : '') },
          re ? h('span', { class: 'bubble w-bubble react-line' }, re.text) : speechBubble(town, night, 'w-bubble'),
          h('span', { class: 'w-guard-estate estate-' + stage.step, role: 'img', 'aria-label': stage.name + ' 단계의 집', title: stage.name },
            art('estate' + stage.step)),
          UI.character(town.character, re ? re.mood : 'happy', 'w-char', night),
          re ? reactDeco(re.type) : null),
        night ? h('span', { class: 'w-hackers' }, art('hackers')) : null));
    } else {
      world.appendChild(h('div', { class: 'w-chars' }, UI.CHARACTERS.map(function (c) { return UI.character(c.key, 'happy', 'w-char'); })));
    }
  }
  window.addEventListener('resize', function () { renderWorld(); });

  function header(eyebrow, title, right) {
    return h('header', { class: 'head' },
      h('div', null, h('p', { class: 'eyebrow' }, eyebrow), h('h1', { class: 'title' }, title)),
      right || null);
  }

  function backButton(label, to) {
    return h('button', { class: 'back-btn', type: 'button', onclick: function () { go(to); } }, '← ' + label);
  }

  function starsEl(n) {
    var wrap = h('span', { class: 'stars', 'aria-label': '숙련도 별 ' + n + '개' });
    for (var i = 0; i < 3; i++) wrap.appendChild(h('span', { class: i < n ? '' : 'off' }, '★'));
    return wrap;
  }

  // 받침에 따라 조사를 고른다 (방범대원과 / 잠금이와, 방범대원이 / 잠금이가)
  function josa(word, withFinal, withoutFinal) {
    var code = word.charCodeAt(word.length - 1) - 0xAC00;
    var hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
    return word + (hasFinal ? withFinal : withoutFinal);
  }
  function withJosa(word) { return josa(word, '과', '와'); }

  function streakMessage(s) {
    return '연속 공부 ' + s.streak + '일! ' + (s.streak % 30 === 0 ? '한 달' : '일주일') + ' 개근 보너스 방패 +' + s.bonus;
  }

  // 단계 아이콘: 1~4단계는 이모티콘, 시큐어 시티는 방패와 성채를 합친 전용 그림
  function stagePreview(stage) {
    var buildings = ['작은 집', '읍내 회관', '신도시 청사', '스마트 관제센터', '시큐어 시티 성채'];
    var tooltip = h('span', { class: 'stage-tooltip', id: 'stage-tooltip', role: 'tooltip', hidden: true },
      h('span', { class: 'stage-tooltip-panel' },
        h('strong', null, '단계별 내 집'),
        h('span', { class: 'stage-tooltip-row', role: 'list' }, Town.STAGES.map(function (entry, index) {
          var active = entry.step === stage.step;
          return h('span', { class: 'stage-tooltip-item', role: 'listitem', 'aria-current': active ? 'step' : null },
            art('estate' + entry.step),
            h('b', null, entry.name),
            h('small', null, buildings[index]),
            active ? h('span', { class: 'stage-tooltip-current' }, '현재') : null);
        }))));
    var pinned = false;
    var toggle = h('button', { class: 'w-stage-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'stage-tooltip',
      onclick: function () {
        pinned = !pinned;
        if (pinned) show();
        else tooltip.hidden = true;
        toggle.setAttribute('aria-expanded', String(!tooltip.hidden));
      } }, '단계 보기');
    var anchor = h('span', { class: 'w-stage w-stage-preview' },
      stageIcon(stage.step, 'w-stage-icon'), stage.name, toggle);
    function show() {
      if (document.querySelector('dialog[open]')) return;
      var r = anchor.getBoundingClientRect();
      tooltip.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      tooltip.style.top = r.bottom + 'px';
      tooltip.style.left = Math.max(12, Math.min(r.right - tooltip.offsetWidth, innerWidth - tooltip.offsetWidth - 12)) + 'px';
    }
    function leave(event) {
      if (pinned || tooltip.contains(event.relatedTarget) || anchor.contains(event.relatedTarget)) return;
      tooltip.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
    anchor.addEventListener('mouseenter', show);
    anchor.addEventListener('mouseleave', leave);
    toggle.addEventListener('blur', function (event) {
      pinned = false;
      leave(event);
    });
    anchor.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        pinned = false;
        tooltip.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    tooltip.addEventListener('mouseleave', leave);
    document.body.appendChild(tooltip);
    return anchor;
  }

  function stageIcon(step, cls) {
    var emoji = STAGE_EMOJI[step - 1];
    return h('span', { class: cls, 'aria-hidden': 'true' }, emoji || art('fortress', 'fortress-icon'));
  }

  // 마을 이름은 '<이름>의 시큐어 타운'으로 고정한다. 사용자는 이름(닉네임)만 정한다.
  var TOWN_SUFFIX = '의 시큐어 타운';
  var OWNER_MAX = 10;
  function ownerOf(town) {
    if (town.owner) return town.owner;
    return (town.name || '').replace(/의?\s*시큐어\s*타운$/, '').trim().slice(0, OWNER_MAX);
  }
  function townTitle(town) {
    var owner = ownerOf(town);
    return owner ? owner + TOWN_SUFFIX : '나의 시큐어 타운';
  }

  /* ---------- 타이틀 (게임 메인 화면) ---------- */
  function renderTitle() {
    var town = Store.loadTown();
    var started = !!town.character;
    // 마을 입구 팻말: 그림이 화면 위쪽을 가득 채우고, 이름은 하늘에 매달린 나무 팻말에
    var sign = h('div', { class: 'hero-sign' },
        h('span', { class: 'sign-rope', 'aria-hidden': 'true' }, h('i'), h('i')),
        h('div', { class: 'sign-board' },
          h('p', { class: 'eyebrow' }, '보안·IT 공부 마을 키우기'),
          h('h1', { class: 'logo' }, '시큐어 타운')));
    var scene = h('div', { class: 'title-scene title-hero' }, art('scene', 'scene-bg'),
      h('div', { class: 'scene-chars' },
        UI.CHARACTERS.map(function (c) { return UI.character(c.key, 'happy', 'scene-char'); })));

    var name = h('input', { class: 'title-name-input', id: 'title-owner', maxlength: OWNER_MAX,
      autocomplete: 'nickname', placeholder: '예: 블루', value: state.onboardName,
      'aria-describedby': 'title-name-suffix' });
    var playButton = h('button', { class: 'btn big title-play', type: started ? 'button' : 'submit',
      onclick: started ? function () { go('town'); } : null },
      started ? '이어하기' : '시작하기', h('span', { 'aria-hidden': 'true' }, '▶'));
    var card = h('div', { class: 'title-start-card' },
      h('span', { class: 'title-pill' }, art('shieldSmall'), '보안 지킴이 되기'),
      h('p', { class: 'tagline' }, '문제를 풀수록 마을이 자라고, 틀린 문제를 고칠수록 단단해져요.'),
      started
        ? h('div', { class: 'title-actions' }, playButton)
        : h('form', { class: 'title-actions', onsubmit: function (event) {
            event.preventDefault();
            state.onboardName = name.value.trim();
            state.editing = false;
            go('onboard');
          } },
            h('label', { for: 'title-owner' }, '마을 이름 정하기'),
            h('div', { class: 'title-name-group' }, name, h('span', { id: 'title-name-suffix' }, TOWN_SUFFIX)),
            playButton));

    var frag = document.createDocumentFragment();
    frag.appendChild(h('section', { class: 'title-screen hero-style sign-preview' },
      h('div', { class: 'title-sign-band' }, sign),
      h('div', { class: 'title-scene-wrap' },
        h('button', { class: 'help-btn title-help', type: 'button', onclick: openAbout }, h('span', { 'aria-hidden': 'true' }, '?'), '게임 설명'),
        scene),
      card,
      started
        ? h('button', { class: 'title-link title-secondary', type: 'button', onclick: function () {
            confirmGameRestart('새 마을을 시작할까요?', '현재 마을과 오답 노트, 내가 추가한 문제가 지워져요. 플레이 기록과 설정은 남아요.', '새 마을 시작', function () {
              Store.resetGame();
              state.session = null; state.raid = null; state.result = null; state.editing = false;
              state.onboardChar = 'guard'; state.onboardName = '';
              go('onboard');
            });
          } }, '처음부터 새로 시작 (캐릭터·이름 다시 고르기)')
        : h('button', { class: 'title-link title-secondary', type: 'button', onclick: function () { state.focusSave = true; go('settings'); } }, '다른 기기 마을 불러오기 (옮기기 코드)'),
      h('p', { class: 'save-note' }, '이 브라우저에만 저장돼요. 로그인 없이 이용할 수 있고,', h('br'), '다른 기기로 옮기려면 설정의 옮기기 코드를 사용해 주세요.')));

    return frag;
  }

  // 마을 슬롯 3칸: 같은 기기를 같이 쓰는 사람끼리 마을이 섞이지 않게 (비밀번호는 없음 · 진짜 잠금이 아니므로)
  function slotPicker() {
    var row = h('div', { class: 'slot-row', role: 'radiogroup', 'aria-label': '마을 슬롯' });
    for (var n = 1; n <= Store.SLOT_COUNT; n++) (function (n) {
      var info = Store.peekSlot(n);
      var on = n === Store.SLOT;
      row.appendChild(h('button', {
        class: 'slot-btn' + (on ? ' on' : '') + (info ? '' : ' empty'), type: 'button', role: 'radio', 'aria-checked': String(on),
        'aria-label': n + '번 마을 · ' + (info ? (info.owner || '이름 없음') + ', 레벨 합계 ' + info.levelSum : '빈 마을') + (on ? ' · 지금 마을' : ' · 누르면 이 마을로 바꿔요'),
        onclick: function () {
          if (on) return;
          Store.switchSlot(n);
          window.location.reload();   // 저장 공간이 통째로 바뀌므로 새로 불러온다
        }
      },
        h('span', { class: 'slot-no' }, n),
        h('span', { class: 'slot-face', 'aria-hidden': 'true' }, info ? UI.character(info.character, 'happy') : '＋'),
        h('span', { class: 'slot-text' },
          h('b', null, info ? (info.owner || '이름 없음') : '빈 마을'),
          h('span', null, info ? 'Lv합 ' + info.levelSum + ' · 연속 ' + info.streak + '일' : '새로 시작'))));
    })(n);
    return h('div', { class: 'slot-box' }, h('p', { class: 'slot-head' }, '마을 칸 고르기 · 누르면 그 칸의 마을로 바뀌어요'), row);
  }

  // 만든 사람 표기 (이름은 여기 한 곳만 바꾸면 화면 전체에 반영)

  /* ---------- 게임 설명 (개발 계기 + 사용 설명서) ---------- */
  function openAbout() {
    state.aboutFrom = state.tab;
    go('about');
  }

  function renderAbout() {
    var frag = document.createDocumentFragment();
    frag.appendChild(backButton('돌아가기', state.aboutFrom || 'title'));
    frag.appendChild(header('게임 설명', '시큐어 타운 사용 설명서'));

    frag.appendChild(h('section', { class: 'card about' },
      h('h2', { class: 'about-head' }, h('span', { class: 'about-ic', 'aria-hidden': 'true' }, '💡'), '왜 만들었나요'),
      h('p', null, '보안·IT 실습 노트를 정리해도 다시 펴 보기는 쉽지 않았어요.', h('br'), '그래서 개념을 자주 꺼내 풀 수 있는 게임을 만들었어요.'),
      h('p', null, '문제를 맞히면 벽돌을 얻어 마을을 키워요.', h('br'), '틀린 문제는 오답 노트에 모이고, 다시 맞히면 마을의 취약점을 패치해요.')));

    // 첫 카드(왜 만들었나요)만 펼쳐 두고, 나머지는 제목을 눌러야 열린다
    var fold = function (title, cls) {
      var children = Array.prototype.slice.call(arguments, 2);
      var ICON = { '이렇게 놀아요': '🎮', '마을 규칙': '📜', '불과 방패 올리기': '🔥', '알아 두세요': '💡' };
      return h('details', { class: 'card about fold' + (cls ? ' ' + cls : '') },
        h('summary', null, h('span', { class: 'about-head' }, h('span', { class: 'about-ic', 'aria-hidden': 'true' }, ICON[title] || '📘'), title)), children);
    };
    function aboutLines(lines) {
      return h('span', { class: 'about-copy' }, lines.map(function (line) {
        return h('span', { class: 'about-line' }, line);
      }));
    }
    var steps = [
      ['점검하기', '원하는 분야를 골라 한 판에 10문제씩 풀어요.', 'SQLD를 포함한 기본 문제 ' + window.BANK.length + '개를 만날 수 있어요.'],
      ['마을 키우기', '문제를 맞히면 해당 분야 건물에 벽돌이 쌓여요.', '틀리면 건물에 금이 가고, 다시 맞히면 고쳐져요.'],
      ['오답 복습하기', '틀린 문제는 오답 노트에 자동으로 모여요.', '별표를 눌러 저장하거나 내 문제를 추가할 수 있어요.'],
      ['해커 막기', '건물이 4개 완공되면 첫 습격이 찾아와요.', '읍내부터는 최대 7일 안에 다시 습격이 와요.', '연습 습격은 언제든 해볼 수 있어요.']
    ];
    frag.appendChild(fold('이렇게 놀아요', null, h('ol', { class: 'steps' }, steps.map(function (item) {
      return h('li', null, h('b', null, item[0]), aboutLines(item.slice(1)));
    }))));

    var rules = [
      ['#D98E5B', '▤', '벽돌과 레벨', '첫 벽돌을 쌓으면 건물이 1레벨로 완공돼요.', '이후 벽돌 5장마다 1레벨씩, 최대 5레벨까지 올라요.'],
      ['#F2994A', '!', '취약점', '틀린 문제가 남아 있으면 건물의 레벨업이 멈춰요.', '다시 풀어 맞히면 취약점이 패치돼요.'],
      ['#6B4F3A', '★', '숙련도 별', '정답이면 별이 늘고, 오답이면 별이 0개가 돼요.', '별은 최대 3개이고, 별이 적은 문제가 먼저 나와요.'],
      ['#E07B39', '🔥', '콤보와 연속 공부', '3연속 정답은 코인 +2, 5연속 정답은 코인 +5예요.', '전부 맞히면 방패가 ' + PERFECT_SHIELD + ' 올라요.', '연속 공부 3일째부터 벽돌 2장, 7일째부터 3장이에요.'],
      ['#D9A93A', '●', '코인과 상점', '정답이면 2코인, 빠르게 맞히면 5코인을 얻어요.', '코인으로 습격용 방패와 시간 연장권을 살 수 있어요.'],
      ['#F2994A', '☠', '해커 습격', '제한 시간 안에 주관식 문제를 절반 이상 맞혀요.', '습격에서는 이전 오답과 어려운 문제가 자주 나와요.', '점거된 건물은 해당 분야 문제를 맞히면 되찾아요.'],
      ['#3D7A2C', '⌨', '키보드로 하기', '점검은 숫자키 1~4로 고르고 Enter로 넘어가요.', '습격은 답을 직접 쓰고 Enter로 제출해요.', '버튼 사이는 Tab으로 이동할 수 있어요.']
    ];
    frag.appendChild(fold('마을 규칙', null, h('ul', { class: 'rules' }, rules.map(function (item) {
      return h('li', null, h('span', { class: 'ic', style: { background: item[0] }, 'aria-hidden': 'true' }, item[1]),
        h('span', null, h('b', null, h('mark', { class: 'rule-highlight' }, item[2])), aboutLines(item.slice(3))));
    }))));

    // 불(연속 공부일)과 방패(보안 점수)가 오르내리는 방법
    var row = function (what, value, good) {
      return h('tr', null, h('td', null, what), h('td', { class: good ? 'up' : 'down' }, value));
    };
    frag.appendChild(fold('불과 방패 올리기', null,
      h('div', { class: 'stat-head' }, art('flame'), h('b', null, '불 · 연속 공부일')),
      h('table', { class: 'value-table' }, h('tbody', null,
        row('점검이나 습격을 한 판 이상 끝낸 날', '+1일', true),
        row('같은 날 또 공부 (하루에 한 번만 올라요)', '+0', true),
        row('하루를 건너뛰면', '1일부터 다시', false))),
      h('div', { class: 'stat-head' }, art('shield'), h('b', null, '방패 · 보안 점수 (0~100, 처음 50 = 기본 보안 상태)')),
      h('table', { class: 'value-table' }, h('tbody', null,
        row('점검에서 정답', '+' + SCORE.correct, true),
        row('연속 공부 7일마다 (일주일 개근)', '+' + Store.STREAK_BONUS.week, true),
        row('연속 공부 30일마다 (한 달 개근)', '+' + Store.STREAK_BONUS.month, true),
        row('오답 노트 문제를 다시 맞힘 (취약점 패치)', '+' + (SCORE.correct + SCORE.patchBonus), true),
        row('해커 습격 방어 성공 (+ 코인 50, 기념비)', '+' + RAID.winScore, true),
        row('해커 습격 방어 실패', '−' + Math.abs(RAID.loseScore), false),
        row('점검에서 오답', '−' + Math.abs(SCORE.wrong), false)))));

    frag.appendChild(fold('알아 두세요', 'beige',
      h('p', null, '기록은 지금 쓰는 기기의 브라우저에 저장돼서, 매일 같은 브라우저로 들어오면 그대로 이어져요. 다른 기기로 옮길 때는 설정의 \'백업 파일 저장 / 불러오기\'를 써요. 로그인은 필요 없어요.'),
      h('p', null, '저장값이 깨지면 마지막 정상 상태로 자동 복구해요. 처음부터 다시 하고 싶으면 설정의 \'새 게임 시작\'을 눌러요.')));

    return frag;
  }

  /* ---------- 첫 설정 / 이름·지킴이 바꾸기 ---------- */
  function openEditProfile() {
    var town = Store.loadTown();
    state.editing = true;
    state.onboardChar = town.character || 'guard';
    state.onboardName = ownerOf(town);
    go('onboard');
  }

  function renderOnboard() {
    var editing = !!state.editing;
    var frag = document.createDocumentFragment();
    if (editing) frag.appendChild(backButton('설정', 'settings'));
    frag.appendChild(header(editing ? '마을 설정' : '시작하기', editing ? '지킴이와 이름' : '함께할 지킴이를 골라요'));
    frag.appendChild(h('p', { class: 'lead' }, editing
      ? '바꾸고 저장하면 마을에 바로 반영돼요. 쌓은 건물과 기록은 그대로예요.'
      : '고른 친구가 점검 결과에 맞춰 같이 웃고 울어요. 나중에 바꿀 수 있어요.'));

    var group = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': '지킴이' });
    UI.CHARACTERS.forEach(function (c) {
      var on = c.key === state.onboardChar;
      group.appendChild(h('button', {
        class: 'choice', type: 'button', role: 'radio', 'aria-checked': String(on),
        onclick: function () { state.onboardChar = c.key; render(); document.getElementById('owner-name').focus(); }
      }, UI.character(c.key, 'happy', 'choice-art'),
        h('span', null, h('b', null, c.name), h('span', { class: 'muted' }, c.desc))));
    });
    frag.appendChild(group);

    var info = UI.characterInfo(state.onboardChar);
    var name = h('input', { class: 'name-input', id: 'owner-name', maxlength: OWNER_MAX, autocomplete: 'off', placeholder: '예: 블루',
      'aria-describedby': 'owner-suffix', value: state.onboardName,
      oninput: function () { state.onboardName = name.value; } });
    var error = h('p', { class: 'form-error on-dark', role: 'alert' });
    frag.appendChild(h('form', { class: 'onboard-form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var value = name.value.trim();
      if (!value) { error.textContent = '이름을 적어 주세요.'; name.focus(); return; }
      var town = Store.loadTown();
      town.owner = value.slice(0, OWNER_MAX);
      town.name = townTitle(town);
      town.character = state.onboardChar;
      Store.saveTown(town);
      state.editing = false;
      go(editing ? 'settings' : 'town');
      if (editing) UI.toast('저장했어요');
      else openWelcome(town);   // 처음 시작: 축하·응원 팝업
    } },
      h('label', { class: 'field', for: 'owner-name' }, h('span', { class: 'on-dark' }, '마을 이름표 (닉네임)'),
        h('span', { class: 'name-group' }, name, h('span', { class: 'name-suffix', id: 'owner-suffix' }, TOWN_SUFFIX))),
      h('p', { class: 'name-hint' }, '계정이 아니라 마을에 붙는 이름표예요 · 이 브라우저의 ' + Store.SLOT + '번 마을 칸에 저장돼요'),
      error,
      h('button', { class: 'btn lemon big', type: 'submit' }, editing ? '저장하기' : withJosa(info.name) + ' 마을 만들기')));
    return frag;
  }

  /* ---------- 설정 ---------- */
  function renderSettings() {
    var s = settings();
    var frag = document.createDocumentFragment();
    var hasTown = !!Store.loadTown().character;
    frag.appendChild(hasTown ? backButton('마을', 'town') : backButton('처음 화면', 'title'));
    frag.appendChild(header('설정', '마을 설정'));

    var choice = function (key, values, unit) {
      return h('div', { class: 'seg', role: 'radiogroup' }, values.map(function (v) {
        return h('button', { class: 'seg-btn', type: 'button', role: 'radio', 'aria-checked': String(s[key] === v),
          onclick: function () { s[key] = v; Store.saveSettings(s); render(); UI.toast('난이도를 바꿨어요 · 다음 판부터 적용'); } }, v + unit);
      }));
    };

    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '내 마을'),
      h('button', { class: 'btn outline', type: 'button', onclick: openEditProfile }, '이름 · 지킴이 바꾸기')));

    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '난이도'),
      h('p', { class: 'muted' }, '바꾼 값은 플레이 기록에 함께 남아서, 바꾸기 전후를 비교할 수 있어요.'),
      h('div', { class: 'setting-row' }, h('span', null, '습격 제한 시간'), choice('raidSeconds', [60, 30], '초')),
      h('div', { class: 'setting-row' }, h('span', null, '코인 보너스 시간'), choice('bonusSeconds', [5, 8], '초'))));

    // 출제 언어: 문제와 정답을 한글로 낼지 영어로 낼지 (화면 안내 글자는 그대로 한글)
    var curLang = s.quizLang === 'en' ? 'en' : 'ko';
    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '출제 언어'),
      h('p', { class: 'muted' }, '문제와 정답을 어떤 언어로 낼지 골라요.', h('br'), '영어로 풀면 자격증·실무 영어 용어에도 익숙해져요.'),
      h('div', { class: 'seg lang-seg', role: 'radiogroup', 'aria-label': '출제 언어' }, [['ko', '한글 출제'], ['en', 'English']].map(function (o) {
        return h('button', { class: 'seg-btn', type: 'button', role: 'radio', 'aria-checked': String(curLang === o[0]),
          onclick: function () { s.quizLang = o[0]; Store.saveSettings(s); render(); UI.toast(o[0] === 'en' ? '다음 판부터 영어로 출제해요 · 직접 입력은 한글 용어도 정답' : '다음 판부터 한글로 출제해요 · 직접 입력은 영어 용어도 정답'); } }, o[1]);
      })),
      h('p', { class: 'muted', style: { margin: '8px 0 0', fontSize: '12.5px' } }, '오답 기록·별은 언어와 상관없이 이어져요. 내가 추가한 문제는 쓴 그대로 나와요.')));

    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '마을 테마'),
      h('div', { class: 'theme-grid', role: 'radiogroup', 'aria-label': '마을 테마' }, THEMES.map(function (t) {
        return h('button', { class: 'theme-btn', type: 'button', role: 'radio', 'aria-checked': String((s.theme || 'sky') === t.key),
          onclick: function () { s.theme = t.key; Store.saveSettings(s); render(); UI.toast(t.name + ' 테마로 바꿨어요'); } },
          h('span', { class: 'theme-swatch', 'aria-hidden': 'true', style: { background: 'linear-gradient(180deg, ' + t.colors[0] + ', ' + t.colors[1] + ')' } }),
          t.name);
      }))));

    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '화면 효과'),
      h('label', { class: 'switch-row' },
        h('span', null, h('b', null, '효과 줄이기'), h('span', { class: 'muted' }, '흔들림·통통 튀는 캐릭터·알림 움직임을 꺼요')),
        h('input', { type: 'checkbox', class: 'switch', checked: !!s.reduceMotion, onchange: function (e) {
          s.reduceMotion = e.target.checked; Store.saveSettings(s); render();
        } })),
      h('label', { class: 'switch-row', style: { marginTop: '12px' } },
        h('span', null, h('b', null, '효과음'), h('span', { class: 'muted' }, '정답 띵동 · 오답 뿌웅 · 레벨업 · 도장 · 습격 경보 (처음엔 꺼져 있어요)')),
        h('input', { type: 'checkbox', class: 'switch', checked: !!s.sound, onchange: function (e) {
          s.sound = e.target.checked; Store.saveSettings(s);
          if (s.sound && window.Sound) Sound.play('test');
          UI.toast(s.sound ? '효과음을 켰어요 🔔' : '효과음을 껐어요');
        } }))));

    // 저장 방식 안내 + 마을 칸 + 기기 옮기기 코드
    var codeOut = h('textarea', { class: 'input code-box', readonly: true, rows: 3, 'aria-label': '내 옮기기 코드', hidden: true });
    var copyBtn = h('button', { class: 'btn slim outline', type: 'button', hidden: true, onclick: function () {
      codeOut.select();
      var done = function () { UI.toast('코드를 복사했어요 · 다른 기기에 붙여 넣어요'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(codeOut.value).then(done, function () { document.execCommand('copy'); done(); });
      else { document.execCommand('copy'); done(); }
    } }, '코드 복사');
    var codeIn = h('textarea', { class: 'input code-box', rows: 3, placeholder: 'ST1. 로 시작하는 코드를 붙여 넣어요', 'aria-label': '다른 기기에서 만든 옮기기 코드' });
    frag.appendChild(h('section', { class: 'card save-card' },
      h('h2', { class: 'card-title' }, '저장 · 기기 옮기기'),
      h('ul', { class: 'todo save-facts' },
        h('li', null, h('span', { class: 'dot good' }), '로그인 없이 이 브라우저에만 저장돼요 (서버로 보내지 않아요)'),
        h('li', null, h('span', { class: 'dot good' }), '지금 마을: ' + Store.SLOT + '번 칸 · 같은 기기를 같이 쓰면 아래에서 각자 다른 칸을 골라요'),
        h('li', null, h('span', { class: 'dot warn' }), '브라우저 기록을 지우거나 시크릿 창이면 사라질 수 있어요 · 옮기기 코드나 백업 파일로 챙겨요')),
      slotPicker(),
      h('div', { class: 'stack', style: { marginTop: '12px' } },
        h('button', { class: 'btn outline', type: 'button', onclick: function () {
          codeOut.value = Store.exportCode();
          codeOut.hidden = false; copyBtn.hidden = false;
          codeOut.focus(); codeOut.select();
        } }, '내 마을 옮기기 코드 만들기'),
        codeOut, copyBtn,
        h('p', { class: 'muted', style: { margin: '6px 0 0' } }, '다른 기기에서 만든 코드를 붙여 넣으면 이 칸의 마을이 그 마을로 바뀌어요 (플레이 기록은 그대로).'),
        codeIn,
        h('button', { class: 'btn', type: 'button', onclick: function () {
          if (!codeIn.value.trim()) { UI.toast('코드를 먼저 붙여 넣어 주세요'); codeIn.focus(); return; }
          if (!window.confirm('이 코드로 ' + Store.SLOT + '번 칸 마을을 바꿀까요?\n지금 이 칸의 마을·오답 노트·설정이 코드 내용으로 덮어써져요.')) return;
          var err = Store.importCode(codeIn.value);
          if (err) { UI.toast(err); return; }
          state.session = null; state.raid = null; state.result = null;
          go('town');
          UI.toast('옮기기 코드로 마을을 불러왔어요');
        } }, '이 코드로 불러오기'))));
    if (state.focusSave) {   // 타이틀의 '다른 기기 마을 불러오기'로 왔으면 붙여넣기 칸으로 바로
      state.focusSave = false;
      setTimeout(function () { codeIn.scrollIntoView({ block: 'center' }); codeIn.focus({ preventScroll: true }); }, 0);
    }

    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '기록과 데이터'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn outline', type: 'button', onclick: function () { go('records'); } }, '플레이 기록 보기 · CSV 내보내기'),
        h('p', { class: 'muted', style: { margin: '4px 0 0' } }, '같은 브라우저라면 매일 들어와도 자동으로 이어져요. 다른 기기로 옮길 때는 백업 파일을 써요.'),
        h('button', { class: 'btn outline', type: 'button', onclick: function () {
          var text = JSON.stringify(Store.exportAll());
          var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'secure-town-backup-' + Store.today() + '.json' });
          document.body.appendChild(a); a.click(); a.remove();
          UI.toast('백업 파일을 저장했어요');
        } }, '내 데이터 백업 파일 저장'),
        h('label', { class: 'btn outline file-btn' }, '백업 파일 불러오기',
          h('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', onchange: function (e) {
            var file = e.target.files[0];
            if (!file) return;
            if (file.size > 2 * 1024 * 1024) { UI.toast('파일이 너무 커요 (2MB까지)'); return; }
            var reader = new FileReader();
            reader.onload = function () {
              var obj;
              try { obj = JSON.parse(reader.result); } catch (err) { UI.toast('읽을 수 없는 파일이에요'); return; }
              if (!window.confirm('백업 파일로 지금 데이터를 바꿀까요? 지금 마을과 기록은 백업 파일 내용으로 덮어써져요.')) return;
              var errMsg = Store.importAll(obj);
              if (errMsg) { UI.toast(errMsg); return; }
              state.session = null; state.raid = null; state.result = null;
              go('town');
              UI.toast('백업 파일에서 불러왔어요');
            };
            reader.readAsText(file);
          } })),
        h('button', { class: 'btn outline', type: 'button', onclick: function () {
          if (!window.confirm('저장값이 깨졌을 때 복구되는지 확인해요.\n마을 저장값을 일부러 깨뜨린 뒤 새로 고칩니다. 계속할까요?')) return;
          Store.corruptTownForTest();
          window.location.reload();
        } }, '저장 복구 테스트'),
        h('button', { class: 'btn outline danger-btn', type: 'button', onclick: function () {
          if (!window.confirm('새 게임을 시작할까요?\n마을, 건물, 오답 노트, 내가 추가한 문제가 모두 지워지고 되돌릴 수 없어요.\n(플레이 기록과 설정은 남아요)')) return;
          Store.resetGame();
          state.session = null; state.raid = null; state.result = null; state.editing = false;
          state.onboardChar = 'guard'; state.onboardName = '';
          go('onboard');
          UI.toast('새 게임을 시작해요 · 캐릭터와 이름부터 골라요');
        } }, '새 게임 시작 (데이터 초기화)'))));

    frag.appendChild(h('div', { class: 'btn-row' },
      h('button', { class: 'btn outline on-dark-outline', type: 'button', onclick: openAbout }, '게임 설명'),
      h('button', { class: 'btn outline on-dark-outline', type: 'button', onclick: function () { go('title'); } }, '타이틀 화면')));
    return frag;
  }

  /* ---------- 플레이 기록 ---------- */
  var MODE_NAME = { check: '점검', raid: '습격', 'practice-raid': '연습 습격' };

  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  function renderRecords() {
    var log = Store.loadLog();
    var frag = document.createDocumentFragment();
    frag.appendChild(backButton('설정', 'settings'));
    frag.appendChild(header('플레이 기록', log.length + '판 기록됨'));

    // 난이도 값별로 묶어서 비교한다
    var groups = {};
    log.forEach(function (e) {
      var isRaid = e.mode !== 'check';
      var k = isRaid ? '습격 · 제한 ' + e.raidSeconds + '초' : '점검 · 보너스 ' + e.bonusSeconds + '초';
      var g = groups[k] || (groups[k] = { name: k, raid: isRaid, n: 0, wins: 0, scores: [], times: [], causes: {} });
      g.n++;
      g.scores.push(e.correct);
      g.times.push(e.seconds);
      if (e.result === '성공') g.wins++;
      else if (e.cause) { var c = e.cause.replace(/ \(.*\)$/, '').replace(/\d+개$/, 'N개'); g.causes[c] = (g.causes[c] || 0) + 1; }
    });
    var median = function (arr) {
      var a = arr.slice().sort(function (x, y) { return x - y; });
      var m = Math.floor(a.length / 2);
      return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    };
    var range = function (arr) { return Math.min.apply(null, arr) + '~' + Math.max.apply(null, arr); };
    var rows = Object.keys(groups).sort().map(function (k) { return groups[k]; });
    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '난이도별 비교'),
      h('p', { class: 'muted' }, '같은 설정으로 10판씩 모은 뒤, 값 하나만 바꿔 비교해요. 점수 = 한 판에 맞힌(막아낸) 문제 수'),
      rows.length ? h('table', { class: 'value-table compare' },
        h('thead', null, h('tr', null, h('th', null, '구분'), h('th', null, '판'), h('th', null, '성공률'), h('th', null, '점수 범위·중앙값'), h('th', null, '시간 중앙값'))),
        h('tbody', null, rows.map(function (g) {
          return h('tr', null, h('td', null, g.name), h('td', null, String(g.n)), h('td', null, pct(g.wins, g.n) + '%'),
            h('td', null, range(g.scores) + ' · ' + median(g.scores)), h('td', null, median(g.times) + '초'));
        }))) : h('p', { class: 'muted' }, '아직 기록이 없어요. 점검이나 습격을 한 판 끝내면 쌓여요.'),
      rows.some(function (g) { return Object.keys(g.causes).length; }) ? h('ul', { class: 'log-list' }, rows.filter(function (g) { return Object.keys(g.causes).length; }).map(function (g) {
        return h('li', null, h('b', null, g.name + ' 실패 원인'), h('span', null, Object.keys(g.causes).map(function (c) { return c + ' ' + g.causes[c] + '회'; }).join(' · ')));
      })) : null));

    var recent = log.slice(-20).reverse();
    if (recent.length) {
      frag.appendChild(h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, '최근 ' + recent.length + '판'),
        h('ul', { class: 'log-list' }, recent.map(function (e) {
          var d = new Date(e.at);
          return h('li', null,
            h('b', null, MODE_NAME[e.mode] + (e.subject && e.subject !== '전체' ? ' · ' + e.subject : '')),
            h('span', null, (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0') +
              ' · ' + e.correct + '/' + e.total + ' · ' + e.seconds + '초' + (e.result ? ' · ' + e.result : '') + (e.cause ? ' (' + e.cause + ')' : '') +
              ' · ' + (e.mode === 'check' ? '보너스 ' + e.bonusSeconds + '초' : '제한 ' + e.raidSeconds + '초')));
        }))));
    }

    frag.appendChild(h('div', { class: 'btn-row' },
      h('button', { class: 'btn lemon', type: 'button', disabled: !log.length, onclick: function () { downloadCSV(log); } }, 'CSV 내보내기'),
      h('button', { class: 'btn outline on-dark-outline', type: 'button', disabled: !log.length, onclick: function () {
        if (!window.confirm('플레이 기록 ' + log.length + '판을 모두 지울까요? 되돌릴 수 없어요.')) return;
        Store.clearLog(); render();
      } }, '기록 지우기')));
    return frag;
  }

  function downloadCSV(log) {
    var cols = ['at', 'mode', 'subject', 'total', 'correct', 'seconds', 'fast', 'bestCombo', 'result', 'cause', 'raidSeconds', 'bonusSeconds', 'items'];
    var esc = function (v) { v = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var text = [cols.join(',')].concat(Store.loadLog().map(function (e) { return cols.map(function (c) { return esc(e[c]); }).join(','); })).join('\n');
    var blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });   // BOM: 엑셀에서 한글이 깨지지 않게
    var a = h('a', { href: URL.createObjectURL(blob), download: 'secure-town-log.csv' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------- 마을 ---------- */
  function renderTown() {
    var town = Store.loadTown();
    var all = Quiz.allQuestions();
    var before = town.stageReached || 1;
    var stage = Town.stage(town);
    if (stage.step > before) {   // 방금 단계가 올랐다
      Store.saveTown(town);
      setTimeout(function () { UI.toast(stage.name + '(으)로 성장했어요! 건물 자리가 ' + stage.slots + '칸이 됐어요'); }, 0);
    } else if (stage.step < before) {   // 방패가 떨어져 단계가 내려갔다
      Store.saveTown(town);
      var lostTo = Town.STAGES[before - 1];
      setTimeout(function () { UI.toast('방패가 떨어져 ' + stage.name + '(으)로 내려왔어요 · 방패 ' + ((lostTo.need && lostTo.need.shield) || '') + ' 이상이면 다시 ' + lostTo.name + '!'); }, 0);
    }

    var frag = document.createDocumentFragment();
    // 단계 이름 옆 아이콘을 누르면 5단계 안내가 펼쳐진다
    var stageInfo = h('section', { class: 'card stage-info', id: 'stage-info', hidden: !state.showStages },
      h('p', { class: 'stage-lead' }, Town.STAGES.map(function (s) { return s.name; }).join(' → ') + ', ' + Town.STAGES.length + '단계로 자라요.'),
      h('ol', { class: 'stage-list' }, Town.STAGES.map(function (s) {
        var n = s.need;
        var cond = !n ? '시작' : ['레벨 합계 ' + n.level].concat(
          n.raidWins ? ['습격 방어 ' + n.raidWins + '회'] : [], n.streak ? ['연속 공부 ' + n.streak + '일'] : [], n.shield ? ['방패 ' + n.shield] : []).join(' + ');
        return h('li', { class: s.step === stage.step ? 'now' : s.step < stage.step ? 'past' : '' },
          stageIcon(s.step, 'stage-emoji'),
          h('span', null, h('b', null, s.step + '. ' + s.name + (s.step === stage.step ? ' · 지금' : '')), h('span', { class: 'muted' }, cond + ' · 건물 ' + s.slots + '칸')));
      })),
      h('p', { class: 'muted' }, '방패(보안 점수)가 기준보다 ' + Town.SHIELD_GRACE + ' 넘게 떨어지면 단계가 내려가요. 꾸준히 공부해서 마을을 지켜요!'));
    frag.appendChild(h('div', { class: 'topbar' },
      h('button', { class: 'stage-btn', type: 'button', 'aria-expanded': String(!!state.showStages), 'aria-controls': 'stage-info',
        onclick: function () { state.showStages = !state.showStages; stageInfo.hidden = !state.showStages; this.setAttribute('aria-expanded', String(state.showStages)); } },
        h('span', { class: 'eyebrow' }, stage.step + '단계 · ' + stage.name),
        stageIcon(stage.step, 'stage-emoji-btn'),
        h('span', { class: 'stage-more' }, '단계 보기')),
      h('button', { class: 'settings-btn', type: 'button', 'aria-label': '설정 (이름·지킴이, 난이도, 효과, 기록, 새 게임)', title: '설정', onclick: function () { go('settings'); } }, art('gear'))));
    frag.appendChild(stageInfo);

    var buddy = UI.characterInfo(town.character);
    frag.appendChild(h('header', { class: 'head town-head' },
      h('h1', { class: 'title town-title' },
        h('span', { class: 'buddy-badge', title: '내 지킴이 · ' + buddy.name }, UI.character(buddy.key, 'happy')),
        h('span', null, townTitle(town))),
      h('div', { class: 'pills' }, statPill('streak', town, 'left'), statPill('shield', town, 'left'), statPill('coin', town, 'left')),
      // 휴대폰: 넓은 배경이 없으니 마을 이름 아래 작은 말풍선으로
      speechBubble(town, false, 'm-bubble')));

    // 다음 단계까지: 레벨 합계 막대 + 그 밖의 조건 칩
    if (stage.next) {
      var lv = stage.checks[0];
      frag.appendChild(h('section', { class: 'card' },
        h('div', { class: 'row' },
          h('strong', null, stage.next + '까지'),
          h('span', { class: 'muted' }, '건물 레벨 합계 ' + lv.have + ' / ' + lv.goal)),
        h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': lv.goal, 'aria-valuenow': lv.have },
          h('span', { style: { width: Math.min(100, lv.have / lv.goal * 100) + '%' } })),
        stage.checks.length > 1 ? h('div', { class: 'goal-chips' }, stage.checks.slice(1).map(function (c) {
          return h('span', { class: 'goal-chip' + (c.done ? ' done' : '') }, (c.done ? '✓ ' : '') + c.label + ' ' + Math.min(c.have, c.goal) + (c.unit || '') + ' / ' + c.goal + (c.unit || ''));
        })) : null));
    } else {
      frag.appendChild(h('section', { class: 'card' },
        h('strong', null, '시큐어 시티 완성!'),
        h('div', { class: 'muted' }, '마을이 끝까지 자랐어요. 칭호 \'시큐어 시티 시장\'을 얻었어요.')));
    }

    frag.appendChild(h('section', { class: 'card visit-streak', 'aria-label': '연속 접속' },
      h('strong', null, '연속 접속 ' + town.visitStreak + '일'),
      town.lastVisitDate === Store.today() && town.visitStreak > 1
        ? h('p', { class: 'muted' }, '오늘 +' + Store.VISIT_REWARD + '코인 받았어요.')
        : h('p', { class: 'muted' }, '다음 날 다시 오면 ' + Store.VISIT_REWARD + '코인을 받아요.')));

    // 마을 특색: 가장 많이 키운 분야를 따라 분화
    var sp = specialty(town);
    frag.appendChild(h('section', { class: 'card spec-card' + (sp ? ' spec-' + sp.key : ' spec-none') },
      h('span', { class: 'spec-emoji', 'aria-hidden': 'true' }, sp ? sp.emoji : '🌱'),
      h('div', null,
        h('span', { class: 'spec-label' }, '마을 특색'),
        h('b', null, sp ? sp.name : '아직 특색을 찾는 중'),
        h('span', { class: 'muted' }, sp ? (sp.subject ? sp.subject + '(Lv' + sp.level + ')를 가장 많이 키웠어요 · ' : '') + sp.desc
          : '한 분야 건물을 Lv2까지 키우면 그 분야를 닮은 마을로 바뀌어요'))));

    // 마을 격자
    var shaken = town.shakenOn === Store.today();   // 오늘 습격에 뚫렸다 → 마을이 흔들리고 금이 간다
    var grid = h('section', { class: 'town stage-' + stage.step + (shaken ? ' shaken' : ''), 'aria-label': stage.name + (shaken ? ', 습격으로 흔들림' : '') });
    var vulnNames = [];
    var built = Town.built(town);
    built.forEach(function (s) {
      var b = Town.building(town, s.name);
      var vuln = Town.vulnerableCards(s.name, all).length;
      if (vuln) vulnNames.push(s.building);
      var artBox = growDecor(h('div', { class: 'art', style: { position: 'relative' } }, art(s.art)), b.level);
      if (vuln) {
        var crack = art('crack');
        crack.style.position = 'absolute';
        crack.style.inset = '0';
        artBox.appendChild(crack);
      }
      var badge = vuln
        ? h('span', { class: 'badge warn', 'aria-label': '취약점 ' + vuln + '개' }, '!')
        : (b.bricks > 0 ? h('span', { class: 'badge good', 'aria-label': '안전' }, art('check')) : null);
      var unbuilt = b.level === 0;
      var occupied = town.occupied === s.name;
      if (occupied) badge = h('span', { class: 'badge occupied', 'aria-label': '해커에게 점거됨' }, '☠');
      grid.appendChild(h('button', {
        class: 'tile' + (vuln || occupied ? ' cracked' : '') + (unbuilt ? ' unbuilt' : ''), type: 'button',
        'aria-label': s.building + ', ' + s.name + (unbuilt ? ' 공사 전' : ' 레벨 ' + b.level) + (vuln ? ', 취약점 있음' : '') + ' · 누르면 이 분야 점검',
        onclick: function () { startCheck({ subject: s.name }); }
      }, badge, artBox, h('span', { class: 'name' }, s.building),
        h('span', { class: 'meta' }, s.name + ' · ' + (occupied ? '점거됨' : unbuilt ? '공사 전' : 'Lv' + b.level)),
        brickDots(town, s.name)));
    });
    // 지금 단계 자리 중 빈 곳 → 분야를 추가하면 지어진다
    for (var e = built.length; e < stage.slots; e++) {
      grid.appendChild(h('button', { class: 'tile locked', type: 'button', onclick: function () { state.manageSubjects = true; go('note'); } },
        h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), h('span', null, '빈 땅'), h('span', null, '분야를 추가해요')));
    }
    // 다음 단계에서 열리는 자리
    var locked = stage.nextSlots - stage.slots;
    var waiting = Town.subjects().slice(stage.slots);
    for (var l = 0; l < locked; l++) {
      var next = waiting[l];
      grid.appendChild(h('div', { class: 'tile locked' }, art('lock'),
        next ? h('span', null, next.name) : null, h('span', null, stage.next + '에서 열림')));
    }
    frag.appendChild(grid);
    if (waiting.length > locked) {
      frag.appendChild(h('p', { class: 'grid-note' }, '건물 자리를 기다리는 분야도 분야별 점검에서 공부할 수 있어요.'));
    }

    // 오늘 할 일
    var vulnCount = all.filter(function (q) { return q.vulnerable; }).length;
    var todo = h('ul', { class: 'todo' });
    if (shaken) todo.appendChild(h('li', null, h('span', { class: 'dot warn' }), '해커 습격에 뚫려 마을이 흔들렸어요 · 오답 노트로 다시 다져요'));
    if (town.occupied) todo.appendChild(h('li', null, h('span', { class: 'dot warn' }),
      Town.subjectInfo(town.occupied).building + ' 점거됨 · ' + town.occupied + ' 점검에서 맞히면 되찾아요'));
    if (vulnCount) todo.appendChild(h('li', null, h('span', { class: 'dot warn' }), '오답 노트 ' + vulnCount + '개 · ' + vulnNames.join(', ')));
    var boost = brickBoost(town);
    todo.appendChild(h('li', null, h('span', { class: 'dot good' }), '한 판 ' + Quiz.ROUND + '문제 · 코인 ' + town.coins +
      ' · 정답 벽돌 ' + boost + '장' + (boost > 1 ? ' (연속 ' + activeStreak(town) + '일 가속 중)' : boost === 1 && activeStreak(town) < 3 ? ' (3일 연속이면 2장)' : '')));
    if ((town.decorations || []).length) todo.appendChild(h('li', null, h('span', { class: 'dot good' }),
      '방화벽 기념비 ' + town.decorations.length + '개 · 습격을 막아 낸 기록이에요'));
    frag.appendChild(h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, '오늘 할 일'),
      todo,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn outline', type: 'button', onclick: function () { go('note'); } }, '오답 노트'),
        h('button', { class: 'btn', type: 'button', 'data-autofocus': true, onclick: function () { startCheck({}); } }, '점검 시작'))));

    // 오늘의 미션
    var hadMissions = town.missions && town.missions.date === Store.today();
    var ms = todayMissions(town);
    var fresh = checkBadges(town);   // 단계·특색·순위처럼 마을 화면에서 확인되는 업적
    if (!hadMissions || fresh.length) Store.saveTown(town);
    announceBadges(fresh);
    var doneCount = ms.list.filter(function (m) { return m.done; }).length;
    frag.appendChild(h('section', { class: 'card mission-card' + (ms.allDone ? ' all-done' : '') },
      h('div', { class: 'row' }, h('h2', { class: 'card-title', style: { margin: 0 } }, '🎯 오늘의 미션'),
        h('span', { class: 'muted' }, doneCount + ' / ' + ms.list.length)),
      h('ul', { class: 'mission-list' }, ms.list.map(function (m) {
        return h('li', { class: m.done ? 'done' : '' },
          h('span', { class: 'm-check', 'aria-hidden': 'true' }, m.done ? '✓' : ''),
          h('span', { class: 'm-text' }, h('b', null, m.text),
            h('span', { class: 'm-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': m.goal, 'aria-valuenow': m.have, 'aria-label': m.text },
              h('i', { style: { width: Math.min(100, m.have / m.goal * 100) + '%' } }))),
          h('span', { class: 'm-count' }, m.done ? '+' + MISSION_COINS : m.have + '/' + m.goal));
      })),
      h('p', { class: 'muted mission-foot' }, ms.allDone ? '🎉 오늘 미션 올클리어! 보너스 +' + MISSION_ALL_COINS + '코인을 받았어요'
        : '하나에 코인 +' + MISSION_COINS + ' · 셋 다 하면 보너스 +' + MISSION_ALL_COINS + ' · 내일 새 미션이 와요')));

    // 업적 도감 미리보기
    var haveBadges = BADGES.filter(function (b) { return town.badges && town.badges[b.id]; }).length;
    var curTitle = badgeById(town.title);
    frag.appendChild(h('button', { class: 'card rank-peek badge-peek', type: 'button', onclick: function () { go('badges'); } },
      h('span', { class: 'title-badge small', 'aria-hidden': 'true' }, curTitle ? curTitle.icon : '🏅'),
      h('span', { class: 'rank-peek-text' }, h('b', null, '업적 도감 ' + haveBadges + ' / ' + BADGES.length),
        h('span', { class: 'muted' }, curTitle ? '대표 칭호 · ' + curTitle.name : '배지를 모아 대표 칭호를 달아요')),
      h('span', { class: 'rank-go', 'aria-hidden': 'true' }, '›')));

    // 이웃 마을 순위 미리보기
    var board = neighborBoard(town);
    frag.appendChild(h('button', { class: 'card rank-peek', type: 'button', onclick: function () { go('rank'); } },
      h('span', { class: 'rank-medal r' + Math.min(board.rank, 4) }, board.rank + '위'),
      h('span', { class: 'rank-peek-text' }, h('b', null, '이웃 마을 순위'), h('span', { class: 'muted' }, board.total + '개 마을 중 ' + board.rank + '위 · 마을 점수 ' + villageScore(town) + '점')),
      h('span', { class: 'rank-go', 'aria-hidden': 'true' }, '›')));
    return frag;
  }

  /* ---------- 오답 노트 (+ 내 문제 추가) ---------- */
  function renderNote() {
    var all = Quiz.allQuestions();
    var list = Town.subjects();
    if (state.noteSubject && !list.some(function (s) { return s.name === state.noteSubject; })) state.noteSubject = null;
    var inFilter = function (q) { return !state.noteSubject || q.subject === state.noteSubject; };
    var wrong = all.filter(function (q) { return q.vulnerable && inFilter(q); })
      .sort(function (a, b) { return (b.lastWrong || '').localeCompare(a.lastWrong || '') || b.wrong - a.wrong; });
    var fixed = all.filter(function (q) { return !q.vulnerable && q.wrong > 0 && inFilter(q); });
    var repeated = all.filter(function (q) { return q.wrong >= 2 && inFilter(q); })
      .sort(function (a, b) { return b.wrong - a.wrong || (b.lastWrong || '').localeCompare(a.lastWrong || ''); });
    var favorites = all.filter(function (q) { return q.favorite && inFilter(q); });
    var group = state.noteView === 'repeated' ? repeated : state.noteView === 'favorites' ? favorites : wrong;

    var frag = document.createDocumentFragment();
    frag.appendChild(header('고칠 문제 ' + all.filter(function (q) { return q.vulnerable; }).length + '개', '오답 노트'));

    var chips = h('div', { class: 'chips', role: 'group', 'aria-label': '분야' });
    [null].concat(list.map(function (s) { return s.name; })).forEach(function (name) {
      chips.appendChild(h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(state.noteSubject === name),
        onclick: function () { state.noteSubject = name; render(); }
      }, name || '전체'));
    });
    chips.appendChild(h('button', {
      class: 'chip chip-edit', type: 'button', 'aria-expanded': String(!!state.manageSubjects),
      onclick: function () { state.manageSubjects = !state.manageSubjects; render(); }
    }, state.manageSubjects ? '분야 편집 닫기' : '＋ 분야 추가 · 편집'));
    frag.appendChild(chips);
    if (state.manageSubjects) frag.appendChild(subjectManager(list, all));

    frag.appendChild(h('div', { class: 'chips note-views', role: 'group', 'aria-label': '오답 노트 보기' },
      [['wrong', '틀린 문제', wrong.length], ['repeated', '자주 틀린 문제', repeated.length], ['favorites', '즐겨찾기', favorites.length]].map(function (view) {
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(state.noteView === view[0]),
          onclick: function () { state.noteView = view[0]; render(); } }, view[1] + ' ' + view[2]);
      })));
    var hint = state.noteView === 'repeated' ? '누적 2회 이상 틀린 문제예요. 패치해도 복습할 수 있어요.'
      : state.noteView === 'favorites' ? '별표를 누른 문제가 여기에 모여요.'
      : '다시 맞히면 패치 완료 · 방패 +' + (SCORE.correct + SCORE.patchBonus);
    frag.appendChild(h('section', { class: 'card row', style: { gap: '12px' } },
      h('div', null, h('strong', null, group.length + '문제'), h('div', { class: 'muted' }, hint)),
      h('button', { class: 'btn', type: 'button', style: { width: 'auto', flexShrink: 0 }, disabled: !group.length,
        onclick: function () {
          startCheck({ onlyWrong: state.noteView === 'wrong', subject: state.noteSubject, review: state.noteView });
        } }, '다시 풀기')));

    if (!group.length && (state.noteView !== 'wrong' || !fixed.length)) frag.appendChild(h('p', { class: 'empty' }, '이 목록에 아직 문제가 없어요.'));
    group.forEach(function (q) { frag.appendChild(wrongItem(q)); });
    if (state.noteView === 'wrong' && fixed.length) {
      frag.appendChild(h('details', { class: 'fixed-list' },
        h('summary', null, '패치 완료한 문제 ' + fixed.length + '개'),
        fixed.map(function (q) { return wrongItem(q); })));
    }

    frag.appendChild(addQuestionForm(list, all));
    return frag;
  }

  function questionCode(card) {
    return card.code ? h('pre', { tabindex: 0, 'aria-label': card.codeLang + ' 코드',
      style: { overflowX: 'auto', margin: '10px 0', padding: '12px', borderRadius: '8px',
        background: 'var(--paper)', border: '1px solid var(--line)', color: 'var(--ink)',
        fontSize: '14px', lineHeight: '1.55' } }, h('code', null, card.code)) : null;
  }

  function wrongItem(q) {
    var tags = h('div', { class: 'tags' }, h('span', { class: 'tag' }, q.subject));
    if (q.wrong) tags.appendChild(h('span', { class: 'tag' + (q.vulnerable ? ' warn' : '') }, '틀린 횟수 ' + q.wrong + (q.lastWrong ? ' · ' + q.lastWrong.slice(5).replace('-', '/') : '')));
    if (!q.bank) tags.appendChild(h('span', { class: 'tag' }, '내 문제'));
    return h('article', { class: 'note-item' + (q.vulnerable ? '' : ' fixed') },
      h('div', { class: 'body' },
        h('div', { class: 'row' }, h('strong', null, q.term), h('span', { class: 'note-mastery' }, h('span', null, '숙련도 ' + q.stars + '/3'), h('span', { 'aria-hidden': 'true' }, starsEl(q.stars))),
          h('button', { class: 'mini note-favorite', type: 'button', 'aria-label': q.term + ' 즐겨찾기',
            'aria-pressed': String(q.favorite), 'data-favorite-id': q.id, onclick: function () {
              var saved = Quiz.toggleFavorite(q.id);
              render();
              var focus = Array.from(screen.querySelectorAll('.note-favorite')).find(function (button) {
                return button.dataset.favoriteId === q.id && button.getClientRects().length;
              });
              if (focus) focus.focus();
              else screen.querySelector('.note-views [aria-pressed="true"]').focus();
              UI.toast(saved ? '즐겨찾기에 추가했어요' : '즐겨찾기에서 뺐어요');
            } }, h('span', { 'aria-hidden': 'true' }, '★'))),
        h('div', null, q.desc),
        questionCode(q),
        q.explain ? h('p', { class: 'muted' }, q.explain) : null,
        tags));
  }

  // 내 문제 추가: 공부한 개념을 직접 문제로 만든다
  function addQuestionForm(list, all) {
    var mine = all.filter(function (q) { return !q.bank; });
    var subject = h('select', { class: 'input', id: 'q-subject', 'aria-label': '분야' },
      list.map(function (s) { return h('option', { value: s.name, selected: s.name === state.noteSubject }, s.name); }));
    var term = h('input', { class: 'input', id: 'term', maxlength: 60, autocomplete: 'off', placeholder: '예: 방화벽' });
    var desc = h('textarea', { class: 'input', id: 'desc', maxlength: 300, placeholder: '예: 정해진 규칙에 따라 트래픽을 허용하거나 차단하는 장치' });
    var error = h('p', { class: 'form-error', role: 'alert' });
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (!term.value.trim() || !desc.value.trim()) { error.textContent = '용어와 설명을 모두 적어 주세요.'; (term.value.trim() ? desc : term).focus(); return; }
      var dup = Quiz.allQuestions().some(function (q) {
        return q.subject === subject.value && q.term.trim().toLowerCase() === term.value.trim().toLowerCase();
      });
      if (dup) { error.textContent = '같은 분야에 이미 있는 용어예요.'; term.focus(); return; }
      Store.addCard({ term: term.value, desc: desc.value, subject: subject.value });
      var t = Store.loadTown();
      var up = Town.addBricks(t, subject.value, 1, Quiz.allQuestions());
      Store.saveTown(t);
      state.addOpen = true;
      render();
      UI.toast(up ? Town.subjectInfo(subject.value).building + (up.from === 0 ? ' 완공!' : ' Lv' + up.to + '!') : '문제를 추가했어요 · 벽돌 +1');
    } },
      h('label', { class: 'field', for: 'q-subject' }, h('span', null, '분야'), subject),
      h('label', { class: 'field', for: 'term' }, h('span', null, '용어'), term),
      h('label', { class: 'field', for: 'desc' }, h('span', null, '설명'), desc),
      error,
      h('button', { class: 'btn', type: 'submit' }, art('brick'), '문제로 추가 · 벽돌 +1'));
    return h('details', { class: 'card add-card', open: !!state.addOpen, ontoggle: function (e) { state.addOpen = e.target.open; } },
      h('summary', null, '내 문제 추가 (' + mine.length + '개)'),
      h('p', { class: 'muted' }, '오늘 공부한 개념을 문제로 만들면 점검과 습격에 함께 나와요.'),
      form,
      mine.slice().reverse().map(function (q) {
        return h('div', { class: 'mine-row' }, h('span', null, h('b', null, q.term), ' · ' + q.subject),
          h('button', { class: 'del', type: 'button', 'aria-label': q.term + ' 문제 삭제', onclick: function () {
            if (!window.confirm('"' + q.term + '" 문제를 지울까요? 쌓인 벽돌은 그대로 남아요.')) return;
            Store.deleteCard(q.id); state.addOpen = true; render();
          } }, '×'));
      }));
  }

  // 분야 추가 · 이름 바꾸기 · 지우기
  function subjectManager(list, all) {
    var msg = h('p', { class: 'form-error', role: 'alert' });
    var done = function (err, ok) {
      if (err) { msg.textContent = err; return; }
      render();
      UI.toast(ok);
    };
    var rows = list.map(function (s) {
      var count = all.filter(function (q) { return q.subject === s.name; }).length;
      var input = h('input', { class: 'input', value: s.name, maxlength: Town.NAME_MAX, 'aria-label': s.name + ' 분야 이름' });
      return h('form', { class: 'subject-row', onsubmit: function (e) {
        e.preventDefault();
        var from = s.name;
        var err = Town.renameSubject(from, input.value);
        if (!err && state.noteSubject === from) state.noteSubject = input.value.replace(/\s+/g, ' ').trim();
        done(err, '분야 이름을 바꿨어요');
      } },
        input,
        h('span', { class: 'muted count' }, count + '개'),
        h('button', { class: 'mini', type: 'submit' }, '저장'),
        h('button', { class: 'mini danger', type: 'button', 'aria-label': s.name + ' 분야 지우기', onclick: function () {
          if (!window.confirm('"' + s.name + '" 분야를 지울까요?')) return;
          done(Town.deleteSubject(s.name), '분야를 지웠어요');
        } }, '삭제'));
    });
    var add = h('input', { class: 'input', maxlength: Town.NAME_MAX, placeholder: '새 분야 (예: 웹 해킹)', 'aria-label': '새 분야 이름' });
    return h('section', { class: 'card subject-manager' },
      h('h2', { class: 'card-title' }, '내 공부 분야'),
      h('p', { class: 'muted' }, '새 분야에 문제를 넣으면 바로 점검할 수 있어요. 건물은 마을에 자리가 열리면 들어와요.'),
      rows,
      h('form', { class: 'subject-row add', onsubmit: function (e) {
        e.preventDefault();
        var name = add.value.replace(/\s+/g, ' ').trim();
        var err = Town.addSubject(add.value);
        if (!err) state.noteSubject = name;
        done(err, '"' + name + '" 분야를 추가했어요');
      } }, add, h('button', { class: 'mini add-btn', type: 'submit' }, '추가')),
      msg);
  }

  /* ---------- 점검 ---------- */
  // opts: { subject, onlyWrong }
  // 내가 고른 출제 범위 (지금 있는 분야만 남김). 비어 있으면 전체에서 무작위
  function quizRange() {
    var names = Town.subjects().map(function (s) { return s.name; });
    return (settings().quizSubjects || []).filter(function (n) { return names.indexOf(n) >= 0; });
  }
  function startCheck(opts) {
    opts = opts || {};
    // 분야 하나를 콕 집거나 오답만 푸는 게 아니면, 고른 출제 범위를 따른다
    if (!opts.subject && !opts.onlyWrong && !opts.subjects && !opts.review) {
      var range = quizRange();
      if (range.length) opts = Object.assign({}, opts, { subjects: range });
    }
    var questions = Quiz.buildSession(opts);
    if (!questions.length) { UI.toast(opts.onlyWrong ? '다시 풀 문제가 없어요' : '이 분야에는 아직 문제가 없어요. 오답 노트에서 문제를 추가해 주세요'); return; }
    state.session = { opts: opts, questions: questions, index: 0, correct: 0, fast: 0, coins: 0, score: 0, events: [],
      answered: null, startedAt: Date.now(), beganAt: Date.now(), bonusSeconds: settings().bonusSeconds };
    go('check');
  }

  function restartCheckButton() {
    return h('button', { class: 'restart-btn', type: 'button', onclick: function () {
      confirmGameRestart('점검 시작 화면으로 돌아갈까요?', ['진행 중인 판이 끝나요.', h('br'), '벽돌과 점수는 그대로 남아요.'], '점검 시작 화면으로', function () {
        state.session = null;
        go('check');
      });
    } }, '↺ 처음부터 다시');
  }

  function renderCheck() {
    var s = state.session;
    var frag = document.createDocumentFragment();
    if (!s) return renderCheckLobby(frag);

    var q = s.questions[s.index];
    var total = s.questions.length;
    var pill = h('span', { class: 'pill timer-pill' }, art('timer'), h('span', null, s.bonusSeconds + '초 보너스'));
    var label = s.opts.review === 'favorites' ? '즐겨찾기 복습' : s.opts.review === 'repeated' ? '자주 틀린 문제 복습' : s.opts.onlyWrong ? '오답 다시 풀기' : s.opts.subject ? s.opts.subject + ' 점검' : s.opts.subjects ? '고른 분야 ' + s.opts.subjects.length + '개 점검' : '마을 점검';
    frag.appendChild(header(label + ' 중', '점검 ' + (s.index + 1) + ' / ' + total, pill));
    if (s.pausedAt) { frag.appendChild(pausedDialog('check', true)); return frag; }
    frag.appendChild(h('div', { class: 'bar', style: { marginTop: '-6px', marginBottom: '6px' } },
      h('span', { style: { width: ((s.index + (s.answered ? 1 : 0)) / total * 100) + '%' } })));
    // 지금 상태: 맞힌 수와 통과 기준, 조작 방법
    var need = Math.ceil(total * CHECK_PASS);
    frag.appendChild(h('div', { class: 'row play-status' },
      h('span', null, '맞힌 문제 ', h('b', null, String(s.correct)), ' · 통과 기준 ' + need + '개',
        (s.combo || 0) >= 2 ? h('span', { class: 'combo' }, ' 🔥 ' + s.combo + '콤보') : null),
      h('span', null, '숫자키 1~4로 답 · Enter나 버튼으로 다음')));

    frag.appendChild(h('section', { class: 'card' },
      h('div', { class: 'qtags' }, h('span', { class: 'tag' }, q.card.subject), q.card.cert ? h('span', { class: 'tag cert' }, q.card.cert) : null, h('span', { class: 'tag' }, q.label)),
      h('p', { class: 'question', lang: q.lang === 'en' ? 'en' : 'ko' }, q.lang === 'en'
        ? (q.type === 'term' ? 'What does "' + q.prompt + '" mean?' : q.prompt + (q.type === 'meaning' ? ' — which term is this?' : ''))
        : (q.type === 'term' ? '"' + q.prompt + '"의 뜻은?' : q.prompt + (q.type === 'meaning' ? ' 이것은?' : ''))),
      questionCode(q.card)));

    var opts = h('div', { class: 'options' + (q.type === 'meaning' ? ' short' : ''), role: 'group', 'aria-label': '보기 (숫자키 1~4)' });
    q.options.forEach(function (o, i) {
      var cls = 'option';
      if (s.answered) {
        if (o.id === q.answerId) cls += ' correct';
        else if (o.id === s.answered.given) cls += ' wrong';
      }
      opts.appendChild(h('button', { class: cls, type: 'button', disabled: !!s.answered, 'data-key': String(i + 1), onclick: function () { answer(o.id); } },
        h('span', null, h('kbd', null, String(i + 1)), ' ', o.text),
        s.answered && o.id === q.answerId ? h('span', { 'aria-label': '정답' }, '✓') : null));
    });
    frag.appendChild(opts);

    if (s.answered) {
      var a = s.answered;
      var re = currentReaction();
      frag.appendChild(h('section', { class: 'card feedback' + (a.correct ? '' : ' bad'), role: 'status' },
        h('span', { class: 'react-buddy react-' + re.type, 'aria-hidden': 'true' },
          UI.character(Store.loadTown().character, re.mood), reactDeco(re.type)),
        h('div', null,
          h('h3', null, a.correct ? '정답! ' + a.seconds + '초 만에 맞혔어요'
            : q.type === 'term' ? '아쉬워요, 초록색 보기가 정답이에요' : '아쉬워요, 정답은 "' + q.card.term + '"'),
          h('p', null, a.correct
            ? (a.comboBonus ? '🔥 ' + a.combo + '연속 콤보 보너스! ' : '') + (a.patched ? '취약점 패치! ' : '') +
              Town.subjectInfo(q.card.subject).building + ' 벽돌 +' + a.bricks + (a.bricks > 1 ? ' (매일 공부 가속)' : '') + ' · 코인 +' + a.coins + ' · 방패 +' + a.delta
            : '오답 노트에 담았어요 · 방패 ' + a.delta))));
      if (q.card.explain) frag.appendChild(h('p', { class: 'card' }, q.card.explain));
      var last = s.index === total - 1;
      frag.appendChild(h('button', { class: 'btn next-btn', type: 'button', 'data-autofocus': true, onclick: last ? finishCheck : nextQuestion }, (last ? '결과 보기' : '다음 문제') + ' (Enter)'));
    } else {
      s.startedAt = s.startedAt || Date.now();
      timer = setInterval(function () {
        var left = s.bonusSeconds - Math.floor((Date.now() - s.startedAt) / 1000);
        pill.lastChild.textContent = left > 0 ? left + '초 보너스' : '보너스 끝';
        if (left <= 0) clearInterval(timer);
      }, 250);
    }
    frag.appendChild(h('div', { class: 'play-actions' },
      s.answered ? null : pauseButton(),
      restartCheckButton()));
    return frag;
  }

  function renderCheckLobby(frag) {
    var all = Quiz.allQuestions();
    var wrongCount = all.filter(function (q) { return q.vulnerable; }).length;
    frag.appendChild(header('마을 점검', '오늘의 점검'));

    var lobbySettings = settings();
    var ruleRows = [
      ['통과 기준', Math.ceil(Quiz.ROUND * CHECK_PASS) + '개 이상 맞히면 통과해요.'],
      ['정답 보상', '정답마다 벽돌과 2코인 · ' + lobbySettings.bonusSeconds + '초 안에 맞히면 5코인'],
      ['콤보', '3연속 +2코인, 5연속 +5코인 · 전부 맞히면 방패 +' + PERFECT_SHIELD],
      ['연속 공부', '3일부터 벽돌 2장, 7일부터 3장 · 지금 ' + brickBoost(Store.loadTown()) + '장'],
      ['조작', '숫자키 1~4 또는 클릭으로 답해요. Enter로 다음 문제로 넘어가요.']
    ];
    var language = h('div', { class: 'check-lobby-language' }, h('b', null, '출제 언어'),
      h('span', { class: 'seg lang-seg mini-seg', role: 'radiogroup', 'aria-label': '출제 언어' }, [['ko', '한글'], ['en', 'English']].map(function (o) {
        var cur = lobbySettings.quizLang === 'en' ? 'en' : 'ko';
        return h('button', { class: 'seg-btn', type: 'button', role: 'radio', 'aria-checked': String(cur === o[0]),
          onclick: function () { var next = settings(); next.quizLang = o[0]; Store.saveSettings(next); render(); } }, o[1]);
      })));
    frag.appendChild(h('section', { class: 'check-hero check-lobby-card' },
      h('div', { class: 'check-lobby-heading' }, h('h2', { class: 'illustrated-heading' }, h('span', { class: 'heading-icon', 'aria-hidden': 'true' }, '📋'), '한 판의 규칙'),
        h('span', { class: 'check-lobby-count' }, '한 판 ' + Quiz.ROUND + '문제')),
      h('ul', { class: 'rule-list check-lobby-rules' }, ruleRows.map(function (row) {
        return h('li', null, h('b', null, row[0]), h('span', null,
          row[0] === '통과 기준' ? h('mark', { class: 'rule-highlight' }, row[1]) :
          row[0] === '조작' ? [h('mark', { class: 'rule-highlight' }, '숫자키 1~4'), ' 또는 클릭으로 답해요. ', h('mark', { class: 'rule-highlight' }, 'Enter'), '로 다음 문제로 넘어가요.'] : row[1]));
      })),
      language,
      h('div', { class: 'btn-row check-lobby-actions' },
        h('button', { class: 'btn slim', type: 'button', 'data-autofocus': true, onclick: function () { startCheck({}); } }, '전체 점검 시작'),
        h('button', { class: 'btn slim outline', type: 'button', disabled: !wrongCount, onclick: function () { startCheck({ onlyWrong: true }); } }, '오답만 ' + wrongCount + '개'))));

    // 출제 범위: 여러 분야를 골라 점검 (안 고르면 전체에서 무작위)
    var range = quizRange();
    var toggle = function (name) {
      var st = settings();
      var cur = quizRange();
      st.quizSubjects = name === null ? [] : (cur.indexOf(name) >= 0 ? cur.filter(function (n) { return n !== name; }) : cur.concat([name]));
      Store.saveSettings(st);
      render();
    };
    frag.appendChild(h('section', { class: 'card range-card' },
      h('div', { class: 'row' }, h('h2', { class: 'card-title', style: { margin: 0 } }, '출제 범위'),
        h('span', { class: 'muted' }, range.length ? range.length + '개 분야에서 출제' : '전체에서 무작위')),
      h('div', { class: 'range-chips', role: 'group', 'aria-label': '출제 범위 (여러 개 고를 수 있어요)' },
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!range.length), onclick: function () { toggle(null); } }, '전체'),
        Town.subjects().map(function (sub) {
          return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(range.indexOf(sub.name) >= 0), onclick: function () { toggle(sub.name); } }, sub.name);
        })),
      h('p', { class: 'muted range-hint' }, '여러 개 고를 수 있어요 · 아무것도 안 고르면 전체에서 골고루 · 데이터베이스에는 SQLD 시험 범위 18문제가 들어 있어요')));

    // 추천 분야: 리눅스 명령어 (아직 없으면 한 번에 추가)
    var subjNames = Town.subjects().map(function (s) { return s.name; });
    if (subjNames.indexOf('리눅스') < 0) {
      frag.appendChild(h('section', { class: 'card suggest-card' },
        h('span', { class: 'suggest-ic', 'aria-hidden': 'true' }, '🐧'),
        h('div', null, h('b', null, '리눅스 명령어도 공부해 볼까요?'),
          h('span', { class: 'muted' }, '기본 명령어와 권한·로그를 연습해요 · 마을에 서버 농장이 생겨요')),
        h('button', { class: 'btn slim', type: 'button', onclick: function () {
          var err = Town.addSubject('리눅스');
          if (err) { UI.toast(err); return; }
          render();
          UI.toast('리눅스 분야를 추가했어요');
        } }, '추가')));
    }

    frag.appendChild(h('div', { class: 'section-head' }, h('h2', null, '분야별 점검')));
    var grid = h('div', { class: 'subject-grid' });
    var checkSubjects = Town.subjects();
    var openSubjectManager = function () { state.manageSubjects = true; go('note'); };
    checkSubjects.forEach(function (sub) {
      var qs = all.filter(function (q) { return q.subject === sub.name; });
      var vuln = qs.filter(function (q) { return q.vulnerable; }).length;
      grid.appendChild(h('button', {
        class: 'subject-btn', type: 'button', disabled: qs.length === 0,
        'aria-label': sub.name + ' 점검, 문제 ' + qs.length + '개',
        onclick: function () { startCheck({ subject: sub.name }); }
      },
        h('span', { class: 'art' }, art(sub.art)),
        h('span', { class: 'subject-text' },
          h('b', null, sub.name),
          h('span', null, qs.length ? '문제 ' + qs.length + '개' + (vuln ? ' · 오답 ' + vuln : '') : '문제를 추가해 주세요'))));
    });
    if (checkSubjects.length % 2) {
      grid.appendChild(h('button', { class: 'subject-btn add-subject', type: 'button', onclick: openSubjectManager },
        h('span', { class: 'plus-ic', 'aria-hidden': 'true' }, '+'),
        h('span', { class: 'subject-text' }, h('b', null, '분야 추가'), h('span', null, '공부할 분야를', h('br'), '더해요'))));
    }
    frag.appendChild(grid);
    if (checkSubjects.length % 2 === 0) {
      frag.appendChild(h('button', { class: 'btn outline subject-manage-link', type: 'button', onclick: openSubjectManager }, '+ 분야 추가'));
    }
    return frag;
  }

  function answer(given) {
    var s = state.session;
    if (!s || s.answered || s.pausedAt || state.tab !== 'check') return;   // 끝난 판·이미 답한 문제·멈춘 상태의 입력은 무시
    var q = s.questions[s.index];
    var seconds = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
    var correct = Quiz.isCorrect(q, given);
    var coins = 0;

    var ev = Quiz.applyResult(q.card, correct);
    if (ev) s.events.push(ev);
    var patched = !!(ev && ev.type === 'patch');
    // 보안 점수: 정답 +2, 취약점을 패치하면(복습 성공) +3 더, 오답 −1
    var delta = correct ? SCORE.correct + (patched ? SCORE.patchBonus : 0) : SCORE.wrong;
    var town = Store.loadTown();
    if (correct) {
      var fast = seconds <= s.bonusSeconds;
      coins = fast ? 5 : 2;
      // 연속 정답 콤보: 3연속 코인 +2, 5연속 코인 +5 (틀리면 0으로)
      s.combo = (s.combo || 0) + 1;
      s.bestCombo = Math.max(s.bestCombo || 0, s.combo);
      var comboBonus = COMBO_BONUS[s.combo] || 0;
      coins += comboBonus;
      s.correct++;
      if (fast) s.fast++;
      s.coins += coins;
      var bricks = brickBoost(town);
      var up = Town.addBricks(town, q.card.subject, bricks, Quiz.allQuestions());
      state.bump = q.card.subject;   // 넓은 화면 배경에서 그 건물이 한 번 튄다
      if (up) s.events.push(up);
      if (town.occupied === q.card.subject) {   // 습격으로 점거된 건물을 되찾는다
        town.occupied = null;
        s.events.push({ type: 'freed', subject: q.card.subject });
      }
    }
    if (!correct) s.combo = 0;
    s.score += delta;
    town.coins += coins;
    town.securityScore = Math.max(0, Math.min(100, town.securityScore + delta));
    Store.saveTown(town);

    if (correct) s.brickTotal = (s.brickTotal || 0) + bricks;   // 결과 화면 보상 카드용
    sfx(!correct ? 'wrong' : up ? 'levelup' : comboBonus ? 'combo' : 'correct');
    s.answered = { given: given, correct: correct, seconds: seconds, coins: coins, patched: patched, delta: delta,
      combo: correct ? s.combo : 0, comboBonus: correct ? comboBonus : 0, bricks: correct ? bricks : 0, at: Date.now() };
    render();
  }

  function nextQuestion() {
    var s = state.session;
    if (!s || !s.answered || s.index >= s.questions.length - 1) return;   // 답하기 전·끝난 판의 '다음'은 무시
    s.index++;
    s.answered = null;
    s.startedAt = Date.now();
    render();
    window.scrollTo(0, 0);
  }

  function finishCheck() {
    var s = state.session;
    if (!s || !s.answered) return;   // 같은 판이 두 번 끝나지 않게
    var town = Store.loadTown();
    var streak = Store.markStudied(town);
    var perfect = s.correct === s.questions.length && s.questions.length >= Quiz.ROUND;   // 한 판 전부 정답
    if (perfect) { town.securityScore = Math.min(100, town.securityScore + PERFECT_SHIELD); s.score += PERFECT_SHIELD; }
    var need = Math.ceil(s.questions.length * CHECK_PASS);
    var pass = s.correct >= need;
    // 누적 기록(업적용) · 오늘의 미션 · 업적
    var patches = s.events.filter(function (e) { return e.type === 'patch'; }).length;
    var stats = town.stats = town.stats || {};
    stats.checks = (stats.checks || 0) + 1;
    stats.passes = (stats.passes || 0) + (pass ? 1 : 0);
    stats.perfects = (stats.perfects || 0) + (perfect ? 1 : 0);
    stats.bestCombo = Math.max(stats.bestCombo || 0, s.bestCombo || 0);
    stats.patches = (stats.patches || 0) + patches;
    var missionDone = progressMissions(town, { checks: 1, passes: pass ? 1 : 0, correct: s.correct, combo: s.bestCombo || 0,
      patches: patches, fast: s.fast, subject: s.opts.subject || null });
    var newBadges = checkBadges(town);
    Store.saveTown(town);
    var set = settings();
    Store.addLog({ at: new Date().toISOString(), mode: 'check', subject: s.opts.onlyWrong ? '오답' : (s.opts.subject || (s.opts.subjects ? s.opts.subjects.join('+') : '전체')),
      total: s.questions.length, correct: s.correct, fast: s.fast, seconds: Math.round((Date.now() - s.beganAt) / 1000),
      result: pass ? '성공' : '실패', cause: pass ? '' : '오답 ' + (s.questions.length - s.correct) + '개',
      bestCombo: s.bestCombo || 0, raidSeconds: set.raidSeconds, bonusSeconds: s.bonusSeconds });
    var events = mergeEvents(s.events);
    if (streak) events.unshift({ type: 'streak', streak: streak.streak, bonus: streak.bonus });
    if ((s.bestCombo || 0) >= 3) events.unshift({ type: 'combo', best: s.bestCombo, perfect: perfect });
    missionDone.forEach(function (m) { events.unshift({ type: 'mission', text: m.text, coins: m.coins, all: !!m.all }); });
    newBadges.forEach(function (b) { events.unshift({ type: 'badge', badge: b.id }); });
    if (missionDone.length || newBadges.length) setTimeout(function () { sfx('reward'); }, 650);
    state.result = { opts: s.opts, pass: pass, need: need, total: s.questions.length, correct: s.correct, coins: s.coins, bricks: s.brickTotal || 0, bestCombo: s.bestCombo || 0, score: s.score + (streak ? streak.bonus : 0), events: events };
    sfx(pass ? 'pass' : 'fail');
    state.session = null;
    go('result');
  }

  // 같은 건물의 레벨업은 하나로 합친다 (Lv1 → Lv2, Lv2 → Lv3 ⇒ Lv1 → Lv3)
  function mergeEvents(events) {
    var out = [], ups = {};
    events.forEach(function (e) {
      if (e.type === 'levelup') {
        if (ups[e.subject]) { ups[e.subject].to = e.to; return; }
        ups[e.subject] = { type: 'levelup', subject: e.subject, from: e.from, to: e.to };
        out.push(ups[e.subject]);
      } else out.push(e);
    });
    return out;
  }

  /* ---------- 효과음 (설정에서 켰을 때만) ---------- */
  function sfx(name) { if (settings().sound && window.Sound) Sound.play(name); }

  /* ---------- 지킴이 리액션: 정답이면 폴짝, 오답이면 땀 삐질, 콤보면 눈이 반짝 ---------- */
  var REACT_LINES = {
    happy: ['좋아! 정답이야!', '벽돌 하나 더 쌓았어!', '역시 우리 마을 지킴이!', '완벽해, 이 기세로 가자!'],
    combo: ['연속 정답! 멈출 수 없어 🔥', '불붙었다! 계속 가자!', '해커들이 벌벌 떨고 있어!'],
    sad: ['괜찮아, 오답 노트에 적어 뒀어', '아깝다! 다음엔 꼭 맞히자', '틀린 만큼 단단해지는 거야', '이 문제는 다시 만나면 이겨!']
  };
  // 지금 점검에서 막 답한 문제가 있으면 그 반응을 알려 준다
  function currentReaction() {
    var s = state.session;
    if (state.tab !== 'check' || !s || !s.answered) return null;
    var a = s.answered;
    var type = !a.correct ? 'sad' : a.combo >= 3 ? 'combo' : 'happy';
    var lines = REACT_LINES[type];
    var text = (type === 'combo' ? a.combo + '연속! ' : '') + lines[s.index % lines.length];
    return { type: type, mood: a.correct ? 'happy' : 'sad', text: type === 'combo' ? text.replace(/^(\d+연속! )연속 정답! /, '$1') : text };
  }
  function reactDeco(type) {
    if (type === 'sad') return h('span', { class: 'r-sweat', 'aria-hidden': 'true' });
    if (type === 'combo') return h('span', { class: 'r-stars', 'aria-hidden': 'true' }, h('i', null, '✦'), h('i', null, '✦'), h('i', null, '🔥'));
    return h('span', { class: 'r-sparkle', 'aria-hidden': 'true' }, h('i', null, '✦'), h('i', null, '✦'));
  }

  /* ---------- 불·방패·코인 설명 말풍선: 마우스를 올리거나, 누르거나(휴대폰), 키보드로 가면 뜬다 ---------- */
  function statPill(kind, town, align) {
    var boost = brickBoost(town);
    var info = {
      streak: { icon: art('flame'), tipIcon: 'flame', value: town.streak + '일', title: '연속 공부 ' + town.streak + '일',
        lines: ['하루에 한 판 이상 풀면 하루씩 늘어요.',
          '3일부터 정답 벽돌 2장, 7일부터 3장 · 지금 ' + boost + '장',
          '7일마다 방패 +' + Store.STREAK_BONUS.week + ', 30일마다 +' + Store.STREAK_BONUS.month] },
      shield: { icon: art('shield'), tipIcon: 'shieldSmall', value: String(town.securityScore), title: '보안 점수(방패) ' + town.securityScore + ' / 100',
        lines: ['마을의 방어력이에요 · 정답 +' + SCORE.correct + ', 오답 노트 고치면 +' + SCORE.patchBonus + ' 더, 오답 ' + SCORE.wrong,
          '습격 방어 +' + RAID.winScore + ' · 습격에 뚫리면 ' + RAID.loseScore,
          '스마트 시티는 70, 시큐어 시티는 85 이상 필요 · 기준보다 ' + Town.SHIELD_GRACE + ' 넘게 떨어지면 단계가 내려가요'] },
      coin: { icon: h('span', { class: 'coin-dot', 'aria-hidden': 'true' }), value: String(town.coins), title: '코인 ' + town.coins,
        lines: ['정답 2개 (보너스 시간 안이면 5개), 콤보 보너스, 오늘의 미션, 습격 방어로 모아요',
          '습격 상점에서 방어 방패(30)·시간 연장(20)을 살 수 있어요'] }
    }[kind];
    var btn = h('button', { type: 'button', class: 'pill stat-pill', 'aria-label': info.title + '. ' + info.lines.join('. '), 'aria-expanded': 'false',
      onclick: function (e) { e.stopPropagation(); if (tipState.pinned === btn) hideTip(true); else showTip(btn, info, align, true); },
      onmouseenter: function () { if (!tipState.pinned) showTip(btn, info, align, false); },
      onmouseleave: function () { if (!tipState.pinned) hideTip(); },
      onfocus: function () { if (!tipState.pinned) showTip(btn, info, align, false); },
      onblur: function () { if (tipState.pinned !== btn) hideTip(); } },
      info.icon, h('span', null, info.value));
    return btn;
  }
  // 말풍선은 화면 맨 위(body)에 하나만 띄운다 (배경 안에 두면 게임 창 뒤로 가려지므로)
  var tipState = { el: null, pinned: null };
  function showTip(btn, info, align, pin) {
    hideTip(true);
    var el = h('div', { class: 'stat-tip ' + align, role: 'tooltip' },
      h('b', { class: 'stat-tip-title' + (info.tipIcon === 'flame' ? ' stat-tip-flame' : '') }, info.tipIcon ? art(info.tipIcon) : info.icon.cloneNode(true), info.title), info.lines.map(function (t) { return h('span', null, t); }));
    document.body.appendChild(el);
    var r = btn.getBoundingClientRect(), w = el.offsetWidth;
    var left = align === 'right' ? r.right - w : r.left;
    el.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, left)) + 'px';
    el.style.top = (r.bottom + 10) + 'px';
    el.style.setProperty('--arrow', Math.max(14, Math.min(w - 14, (r.left + r.width / 2) - parseFloat(el.style.left))) + 'px');
    tipState.el = el;
    if (pin) { tipState.pinned = btn; btn.setAttribute('aria-expanded', 'true'); }
  }
  function hideTip(force) {
    if (tipState.pinned && !force) return;
    if (tipState.el) tipState.el.remove();
    if (tipState.pinned) tipState.pinned.setAttribute('aria-expanded', 'false');
    tipState.el = null; tipState.pinned = null;
  }
  // 말풍선 바깥을 누르거나, Esc, 화면 크기 변경·스크롤이면 닫는다
  document.addEventListener('click', function () { hideTip(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideTip(true); });
  window.addEventListener('resize', function () { hideTip(true); });
  window.addEventListener('scroll', function () { hideTip(true); }, true);

  /* ---------- 처음 시작 환영 팝업: "○○아, 보안 지킴이가 되기로 한 걸 축하해!" ---------- */
  function callName(name) {   // 이름 뒤에 부르는 말: 받침이 있으면 '아', 없으면 '야' (영문 등은 그대로 '님')
    var code = name.charCodeAt(name.length - 1) - 0xAC00;
    if (code < 0 || code > 11171) return name + '님';
    return name + (code % 28 ? '아' : '야');
  }
  function openWelcome(town) {
    var buddy = UI.characterInfo(town.character);
    var name = ownerOf(town) || '지킴이';
    var cf = confetti();
    var card = h('div', { class: 'modal-card welcome-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'welcome-title' },
      h('div', { class: 'welcome-art', 'aria-hidden': 'true' }, UI.character(town.character, 'happy'), h('span', { class: 'shop-burst' }, h('i', null, '✦'), h('i', null, '✦'), h('i', null, '✦'))),
      h('p', { class: 'stamp-line' }, '환영해요!'),
      h('h2', { id: 'welcome-title' }, callName(name) + ', 보안 지킴이가 되기로', h('br'), '한 걸 축하해! 🎉'),
      h('p', { class: 'welcome-msg' }, '오늘부터 ' + josa(buddy.name, '이', '가') + ' 함께할게.', h('br'), '한 문제씩 풀 때마다 마을이 자라고,', h('br'), '틀린 문제를 고칠수록 단단해져.', h('br'), '늘 응원해! 💪'),
      h('ul', { class: 'welcome-steps' },
        h('li', null, h('b', null, '1'), '점검에서 10문제 풀기 (5개 맞히면 통과)'),
        h('li', null, h('b', null, '2'), '맞힌 분야 건물에 벽돌이 쌓여요'),
        h('li', null, h('b', null, '3'), '건물 4개를 지으면 해커가 처음 찾아와요')),
      h('button', { class: 'btn lemon', type: 'button', 'data-autofocus': true, onclick: function () { closeModal(); sfx('reward'); } }, '좋아, 시작하기!'));
    openModal(card);
    if (cf) document.querySelector('.modal-back').appendChild(cf);
    sfx('pass');
  }

  /* ---------- 상점 구매 팝업: ① 살까요? → ② 구매 완료 (코인이 줄고 아이템이 톡) ---------- */
  var SHOP_ART = { shield: 'shieldBig', time: 'timer' };
  function confirmGameRestart(title, message, label, action) {
    var paused = screen.querySelector('.pause-dialog[open]');
    if (paused) paused.close();
    var dialog = h('dialog', { class: 'modal-card restart-dialog restart-' + state.tab, 'aria-labelledby': 'restart-dialog-title', 'aria-describedby': 'restart-dialog-message' },
      h('span', { class: 'restart-dialog-icon', 'aria-hidden': 'true' }, '↺'),
      h('h2', { id: 'restart-dialog-title' }, title),
      h('p', { id: 'restart-dialog-message' }, message),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn outline', type: 'button', autofocus: true, onclick: function () { dialog.close(); } }, '취소'),
        h('button', { class: 'btn restart-accept', type: 'button', onclick: function () {
          dialog.close();
          action();
        } }, label)));
    dialog.addEventListener('close', function () {
      dialog.remove();
      if (paused && paused.isConnected) paused.showModal();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function closeModal() {
    var m = document.querySelector('.modal-back');
    if (m) m.remove();
    document.removeEventListener('keydown', modalKeys, true);
    var back = state.modalReturn; state.modalReturn = null;
    if (back && back.isConnected) back.focus();
  }
  function modalKeys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(); }
  }
  function openModal(card) {
    closeModal();
    state.modalReturn = document.activeElement;
    var back = h('div', { class: 'modal-back', onclick: function (e) { if (e.target === back) closeModal(); } }, card);
    document.body.appendChild(back);
    document.addEventListener('keydown', modalKeys, true);
    var f = card.querySelector('[data-autofocus]');
    if (f) f.focus();
  }
  function openShopModal(item) {
    var town = Store.loadTown();
    var have = town.items[item.key] || 0;
    var icon = h('div', { class: 'shop-item-art', 'aria-hidden': 'true' }, art(SHOP_ART[item.key] || 'shieldBig'));
    var card = h('div', { class: 'modal-card shop-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-title' },
      icon,
      h('h2', { id: 'shop-title' }, josa(item.name, '을', '를') + ' 구매할까요?'),
      h('p', { class: 'muted' }, item.desc),
      h('div', { class: 'shop-bill' },
        h('span', null, '가격'), h('b', null, item.price + ' 코인'),
        h('span', null, '내 코인'), h('b', null, town.coins + ' → ' + (town.coins - item.price)),
        h('span', null, '보유'), h('b', null, have + ' → ' + (have + 1) + '개')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn outline', type: 'button', onclick: closeModal }, '취소'),
        h('button', { class: 'btn lemon', type: 'button', 'data-autofocus': true, onclick: function () { buyItem(item); } }, '구매 (' + item.price + '코인)')));
    openModal(card);
  }
  function buyItem(item) {
    var t = Store.loadTown();
    if (t.coins < item.price) { closeModal(); UI.toast('코인이 모자라요'); return; }
    var before = t.coins;
    t.coins -= item.price;
    t.items[item.key] = (t.items[item.key] || 0) + 1;
    Store.saveTown(t);
    sfx('reward');
    var coinNum = h('b', { class: 'coin-left' }, String(before));
    var card = h('div', { class: 'modal-card shop-modal done', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-done' },
      h('div', { class: 'shop-item-art pop', 'aria-hidden': 'true' }, art(SHOP_ART[item.key] || 'shieldBig'),
        h('span', { class: 'shop-burst' }, h('i', null, '✦'), h('i', null, '✦'), h('i', null, '✦'))),
      h('p', { class: 'stamp-line' }, '구매 완료!'),
      h('h2', { id: 'shop-done' }, item.name + ' +1'),
      h('p', { class: 'muted' }, '보유 ' + t.items[item.key] + '개 · 습격 전에 "이번에 쓰기"를 체크하면 써요'),
      h('div', { class: 'shop-coins' }, h('span', { class: 'coin', 'aria-hidden': 'true' }), coinNum, h('span', null, '코인 남음'), h('span', { class: 'coin-minus' }, '−' + item.price)),
      h('button', { class: 'btn', type: 'button', 'data-autofocus': true, onclick: function () { closeModal(); render(); } }, '확인 (Enter)'));
    openModal(card);
    // 코인이 톡톡 줄어든다 (효과 줄이기면 바로 최종값)
    if (motionOff()) { coinNum.textContent = String(t.coins); return; }
    var start = null;
    requestAnimationFrame(function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / 650);
      coinNum.textContent = String(Math.round(before - item.price * (1 - Math.pow(1 - p, 3))));
      if (p < 1 && coinNum.isConnected) requestAnimationFrame(step);
    });
  }

  /* ---------- 결과 연출: 도장 · 별 · 색종이 · 숫자 올라가기 ---------- */
  function motionOff() { return !!settings().reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function stamp(text, win) {
    return h('div', { class: 'stamp ' + (win ? 'win' : 'lose'), 'aria-hidden': 'true' }, h('span', null, text));
  }
  function starRow(lit) {
    var row = h('div', { class: 'result-stars', role: 'img', 'aria-label': '별 ' + lit + '개' });
    for (var i = 0; i < 3; i++) row.appendChild(h('span', { class: i < lit ? 'on' : 'off', style: { animationDelay: (0.35 + i * 0.22) + 's' } }, '★'));
    return row;
  }
  function confetti() {
    if (motionOff()) return null;
    var box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    var colors = ['#F2907F', '#FFE48F', '#8CC084', '#DCD3F4', '#FFC3A0', '#A8D8EA'];
    for (var i = 0; i < 26; i++) {
      box.appendChild(h('i', { style: {
        left: (Math.random() * 100) + '%', background: colors[i % colors.length],
        animationDelay: (Math.random() * 1.2) + 's', animationDuration: (2.2 + Math.random() * 1.6) + 's',
        width: (6 + Math.random() * 5) + 'px', height: (9 + Math.random() * 6) + 'px'
      } }));
    }
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 4200);   // 한 번만 내리고 사라진다
    return box;
  }
  // 보상 숫자가 0부터 톡톡 올라간다 (효과 줄이기면 바로 최종값)
  function countUp(el, to, prefix) {
    el.textContent = prefix + to;
    if (motionOff() || !to) return el;
    var start = null, dur = 700;
    el.textContent = prefix + '0';
    requestAnimationFrame(function step(t) {
      if (!el.isConnected && start !== null) return;
      if (start === null) start = t;
      var p = Math.min(1, (t - start) / dur);
      el.textContent = prefix + Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    });
    return el;
  }
  function rewardCard(icon, value, label, cls) {
    var num = h('b');
    if (typeof value === 'number') countUp(num, Math.abs(value), value < 0 ? '−' : '+'); else num.textContent = value;
    return h('div', { class: 'stat reward ' + (cls || '') }, h('span', { class: 'r-ic', 'aria-hidden': 'true' }, icon), num, h('span', null, label));
  }
  function comboMeter(best, total) {
    var cells = h('div', { class: 'combo-meter', 'aria-hidden': 'true' });
    for (var i = 1; i <= total; i++) cells.appendChild(h('i', { class: (i <= best ? 'on' : '') + (i === 3 || i === 5 ? ' mark' : '') + (i === best && best >= 3 ? ' fire' : '') }));
    return cells;
  }

  /* ---------- 결과 ---------- */
  function renderResult() {
    var r = state.result;
    if (!r) { state.tab = 'check'; return renderCheck(); }
    var frag = document.createDocumentFragment();
    var town = Store.loadTown();
    var good = r.pass;   // 통과하면 지킴이가 웃는다
    var buddy = UI.characterInfo(town.character);
    // 별: 통과(5개 이상) 1개 · 8개 이상 2개 · 전부 3개
    var lit = !good ? 0 : r.correct === r.total ? 3 : r.correct >= r.total - 2 ? 2 : 1;
    if (good) { var cf = confetti(); if (cf) frag.appendChild(cf); }
    frag.appendChild(h('div', { class: 'result-hero' + (good ? ' win' : ' lose') },
      h('div', { class: 'hero-art' }, art(good ? 'shieldBig' : 'hackers', 'hero-shield'), UI.character(buddy.key, good ? 'happy' : 'sad', 'hero-char'),
        stamp(good ? (lit === 3 ? '완벽!' : '통과!') : '아쉬워요', good)),
      starRow(lit),
      h('h1', null, good ? '점검 통과!' : '점검 실패'),
      h('p', null, (good ? r.need + '개 이상 맞혀 통과했어요. ' : '통과 기준 ' + r.need + '개에 못 미쳤어요. ') +
        (r.correct === r.total ? '마을이 빈틈없이 단단해졌어요'
        : good ? '마을이 조금 더 단단해졌어요'
        : josa(buddy.name, '이', '가') + ' 걱정하고 있어요. 다시 도전해요'))));
    frag.appendChild(h('div', { class: 'stats rewards' },
      rewardCard('✔', r.correct + '/' + r.total, '맞힌 문제', 'r-check'),
      rewardCard(h('span', { class: 'coin' }), r.coins, '코인', 'r-coin'),
      rewardCard('🧱', r.bricks || 0, '벽돌', 'r-brick'),
      rewardCard(art('shield'), r.score, '보안 점수', r.score < 0 ? 'r-shield minus' : 'r-shield')));
    if (r.bestCombo >= 1) frag.appendChild(h('section', { class: 'card combo-card' },
      h('div', { class: 'row' }, h('b', { class: 'card-title', style: { margin: 0 } }, '최고 연속 정답 ' + r.bestCombo),
        h('span', { class: 'muted' }, r.bestCombo >= 5 ? '5연속 보너스 +5' : r.bestCombo >= 3 ? '3연속 보너스 +2' : '3연속부터 보너스')),
      comboMeter(r.bestCombo, r.total)));

    var list = h('ul', { class: 'changes' });
    var vulns = r.events.filter(function (e) { return e.type === 'vuln'; });
    r.events.forEach(function (e) {
      if (e.type === 'vuln') return;
      var name = e.subject ? Town.subjectInfo(e.subject).building : '';
      if (e.type === 'combo') list.appendChild(h('li', null, h('span', { class: 'ic up', 'aria-hidden': 'true' }, '🔥'),
        h('div', null, h('b', null, '최고 ' + e.best + '연속 콤보' + (e.perfect ? ' · 전부 정답!' : '')),
          h('span', null, e.perfect ? '한 판을 모두 맞혀 방패 +' + PERFECT_SHIELD : '연속으로 맞힐수록 보너스 코인이 붙어요'))));
      if (e.type === 'streak') list.appendChild(h('li', null, h('span', { class: 'ic up', 'aria-hidden': 'true' }, art('flame')),
        h('div', null, h('b', null, '연속 공부 ' + e.streak + '일 보너스'), h('span', null, '꾸준히 공부해서 방패 +' + e.bonus))));
      if (e.type === 'levelup') list.appendChild(h('li', null, h('span', { class: 'ic up', 'aria-hidden': 'true' }, '↑'),
        h('div', null, h('b', null, e.from === 0 ? name + ' 완공 · Lv' + e.to : name + ' Lv' + e.from + ' → Lv' + e.to), h('span', null, '벽돌을 채웠어요'))));
      if (e.type === 'patch') list.appendChild(h('li', null, h('span', { class: 'ic patch', 'aria-hidden': 'true' }, '✓'),
        h('div', null, h('b', null, '패치 완료 · ' + name), h('span', null, josa(e.term, '을', '를') + ' 다시 맞혔어요'))));
      if (e.type === 'freed') list.appendChild(h('li', null, h('span', { class: 'ic patch', 'aria-hidden': 'true' }, '⚑'),
        h('div', null, h('b', null, name + ' 되찾음'), h('span', null, '해커를 몰아냈어요'))));
      if (e.type === 'mission') list.appendChild(h('li', { class: 'ev-mission' }, h('span', { class: 'ic mission', 'aria-hidden': 'true' }, e.all ? '🎉' : '🎯'),
        h('div', null, h('b', null, e.all ? e.text : '미션 완료 · ' + e.text), h('span', null, '코인 +' + e.coins))));
      if (e.type === 'badge') {
        var bd = badgeById(e.badge);
        if (bd) list.appendChild(h('li', { class: 'ev-badge' }, h('span', { class: 'ic badge-ic', 'aria-hidden': 'true' }, bd.icon),
          h('div', null, h('b', null, '업적 달성 · ' + bd.name), h('span', null, bd.hint + ' · 업적 도감에 붙였어요'))));
      }
    });
    if (vulns.length) list.appendChild(h('li', null, h('span', { class: 'ic warn', 'aria-hidden': 'true' }, '!'),
      h('div', null, h('b', null, '새 취약점 ' + vulns.length + '개 · 오답 노트에 담았어요'), h('span', null, vulns.map(function (e) { return e.term; }).join(', ')))));
    if (!list.childNodes.length) list.appendChild(h('li', null, h('span', { class: 'muted' }, '벽돌이 쌓였어요. 조금만 더 모으면 레벨업!')));
    frag.appendChild(h('section', { class: 'card' }, h('h2', { class: 'card-title' }, '마을 변화'), list));
    frag.appendChild(h('button', { class: 'btn lemon', type: 'button', 'data-autofocus': true, onclick: function () { startCheck(r.opts); } }, (r.pass ? '다시 시작 · 한 판 더' : '다시 시작 · 재도전') + ' (Enter)'));
    frag.appendChild(h('div', { class: 'btn-row' },
      h('button', { class: 'btn outline on-dark-outline', type: 'button', onclick: function () { go('note'); } }, '오답 노트'),
      h('button', { class: 'btn', type: 'button', onclick: function () { go('town'); } }, '마을로 가기')));
    return frag;
  }

  /* ---------- 해커 습격 ---------- */
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }

  // 습격 시기
  //  · 시골 마을: 건물을 4개 지으면(Lv1 이상) 첫 습격이 한 번 찾아온다
  //  · 읍내부터: 지난 습격 뒤 최소 3일은 조용하고, 그다음부터는 날마다 35% 확률로 불쑥 (늦어도 7일째엔 반드시)
  //    같은 날에는 언제 들어와도 결과가 같다 (날짜로 정하는 확률)
  var RAID_FIRST_BUILDINGS = 4, RAID_MIN_GAP = 3, RAID_CHANCE = 0.35;
  function raidStatus(town) {
    var step = Town.stage(town).step;
    var builtCount = Town.built(town).filter(function (s) { return Town.building(town, s.name).level > 0; }).length;
    var today = Store.today();
    var since = town.lastRaidDate ? daysBetween(town.lastRaidDate, today) : RAID.cooldown;
    var gang = GANGS[Math.floor(Date.parse(today) / 864e5) % GANGS.length];
    if (step < 2) {
      var first = !town.lastRaidDate;
      return { unlocked: first && builtCount >= RAID_FIRST_BUILDINGS, ready: first && builtCount >= RAID_FIRST_BUILDINGS,
        firstWave: first, builtCount: builtCount, needBuildings: RAID_FIRST_BUILDINGS, daysLeft: null, gang: gang };
    }
    var roll = seeded(today + '|' + (town.lastRaidDate || 'none'))();
    var ready = since >= RAID.cooldown || (since >= RAID_MIN_GAP && roll < RAID_CHANCE);
    return { unlocked: true, ready: ready, quietDays: Math.max(0, RAID_MIN_GAP - since), maxDays: Math.max(0, RAID.cooldown - since), gang: gang };
  }

  function startRaid(practice) {
    var town = Store.loadTown();
    var status = raidStatus(town);
    var list = Quiz.pickHard(Quiz.allQuestions(), RAID.size);   // 습격은 틀린 적 있는·어려운 문제 위주
    var seconds = settings().raidSeconds;
    var used = [];
    // 고른 아이템을 쓴다
    var shield = 0;
    if (state.raidUse.shield && town.items.shield > 0) { town.items.shield--; shield = 1; used.push('방어 방패'); }
    if (state.raidUse.time && town.items.time > 0) { town.items.time--; seconds += 20; used.push('시간 연장'); }
    Store.saveTown(town);
    state.raidUse = { shield: false, time: false };
    state.raidResult = null;
    state.raid = {
      practice: practice, gang: status.gang, cards: list, index: 0, blocked: 0, shield: shield, used: used, missed: [],
      need: Math.ceil(list.length * RAID.pass), seconds: seconds, began: Date.now(), deadline: Date.now() + seconds * 1000, feedback: null
    };
    sfx('alarm');
    go('raid');
  }

  function renderRaid() {
    if (state.raid) return renderRaidPlay();
    if (state.raidResult) return renderRaidResult();
    var town = Store.loadTown();
    var st = raidStatus(town);
    var frag = document.createDocumentFragment();

    if (st.ready) {
      frag.appendChild(header('경고 · 마을 가장자리에 침입자', '해커 습격!'));
      frag.appendChild(h('section', { class: 'raid-lock alert' }, art('hackers'),
        h('h2', null, st.gang + '이 시작됐어요!'),
        h('p', null, settings().raidSeconds + '초 안에 직접 입력 문제를 ' + Math.round(RAID.pass * 100) + '% 이상 맞혀 마을을 지키세요.'),
        h('button', { class: 'btn warn', type: 'button', style: { marginTop: '14px' }, 'data-autofocus': true, onclick: function () { startRaid(false); } }, '방어 시작')));
    } else {
      var lv = Town.stage(town).checks[0];
      var lockTitle, lockText;
      if (!st.unlocked && st.firstWave) {
        lockTitle = '건물 ' + st.needBuildings + '개를 지으면 해커가 처음 찾아와요';
        lockText = '지금 지은 건물 ' + st.builtCount + ' / ' + st.needBuildings + '개 · 분야마다 첫 벽돌을 쌓으면 건물이 지어져요.';
      } else if (!st.unlocked) {
        lockTitle = '읍내가 되면 해커가 다시 찾아와요';
        lockText = (lv ? '건물 레벨 합계 ' + lv.have + ' / ' + lv.goal + ' · ' : '') + '그동안 오답 노트로 방어벽을 다져요.';
      } else if (st.quietDays > 0) {
        lockTitle = '앞으로 ' + st.quietDays + '일은 조용해요';
        lockText = '그 뒤로는 언제 올지 몰라요 · 늦어도 ' + st.maxDays + '일 안에는 찾아와요. 해커는 내가 틀렸던 문제와 어려운 문제를 노려요.';
      } else {
        lockTitle = '오늘은 조용해요… 하지만 언제든 올 수 있어요';
        lockText = '늦어도 ' + st.maxDays + '일 안에는 찾아와요 · 날마다 들어와서 확인해요. 해커는 내가 틀렸던 문제와 어려운 문제를 노려요.';
      }
      frag.appendChild(header('경고 · 아직은 조용해요', '해커 습격'));
      frag.appendChild(h('section', { class: 'raid-lock' }, art('hackers'),
        h('h2', null, lockTitle),
        h('p', null, lockText),
        h('button', { class: 'btn outline', type: 'button', style: { marginTop: '14px' }, 'data-autofocus': true, onclick: function () { startRaid(true); } }, '연습 습격 해 보기 (보상 없음)')));
    }

    // 상점 + 쓸 아이템 고르기
    var shop = h('section', { class: 'raid-shop' },
      h('div', { class: 'row' }, h('b', null, '습격 상점'), h('span', { class: 'coin' }, '코인 ' + town.coins)));
    SHOP.forEach(function (item) {
      var have = town.items[item.key] || 0;
      shop.appendChild(h('div', { class: 'shop-row' },
        h('div', { class: 'shop-item-info' }, h('span', { class: 'heading-icon', 'aria-hidden': 'true' }, art(item.key === 'shield' ? 'raidShield' : 'timer')),
          h('span', { class: 'shop-item-copy' }, h('b', null, item.name + ' · ' + item.price + '코인'), h('span', null, item.desc + ' · 보유 ' + have + '개'))),
        have ? h('label', { class: 'use' }, h('input', { type: 'checkbox', checked: !!state.raidUse[item.key], onchange: function (e) { state.raidUse[item.key] = e.target.checked; } }), '이번에 쓰기') : null,
        h('button', { class: 'mini', type: 'button', disabled: town.coins < item.price, onclick: function () { openShopModal(item); } }, '구매')));
    });
    frag.appendChild(shop);

    // 습격 팁: 열 때마다 하나를 무작위로, '다른 팁'으로 넘겨 볼 수 있다
    var tipText = h('p', null, RAID_TIPS[Math.floor(Math.random() * RAID_TIPS.length)]);
    frag.appendChild(h('section', { class: 'raid-tip' },
      h('div', { class: 'row' },
        h('b', null, '습격 대비 팁'),
        h('button', { class: 'tip-next', type: 'button', onclick: function () {
          var i = RAID_TIPS.indexOf(tipText.textContent);
          tipText.textContent = RAID_TIPS[(i + 1) % RAID_TIPS.length];
        } }, '다른 팁')),
      tipText));
    var securityTips = [
      ['로그인 기록 확인하기', '테스트 계정으로 로그인 성공과 실패를 한 번씩 만들어 보세요. 로그에 시각, 계정 식별자, 성공·실패가 남는지, 비밀번호나 토큰 원문이 찍히지 않는지 확인해요.'],
      ['필요한 권한만 주기', '실습 서비스에서 읽기 전용 계정으로 조회는 되는지, 설정 변경은 거부되는지 확인해 보세요. 역할별로 허용할 작업을 표에 적어 두면 다음 점검에도 쓸 수 있어요.'],
      ['백업을 실제로 복구해 보기', '테스트 백업을 별도 환경에 복구한 뒤 서비스가 실행되고 데이터가 열리는지 확인해 보세요. 복구에 걸린 시간과 빠진 파일을 기록해요.']
    ];
    var securityIndex = 0;
    var securityHeading = h('strong', null, securityTips[0][0]);
    var securityBody = h('p', null, securityTips[0][1]);
    frag.appendChild(h('section', { class: 'raid-tip security-tip', 'aria-label': '실무 보안 팁' },
      h('div', { class: 'row' },
        h('b', null, '실무 보안 팁'),
        h('button', { class: 'tip-next', type: 'button', onclick: function () {
          securityIndex = (securityIndex + 1) % securityTips.length;
          var tip = securityTips[securityIndex];
          securityHeading.textContent = tip[0];
          securityBody.textContent = tip[1];
        } }, '다른 보안 팁')),
      h('div', { class: 'security-tip-copy', 'aria-live': 'polite', 'aria-atomic': 'true' }, securityHeading, securityBody)));
    return frag;
  }

  function restartPracticeButton() {
    return h('button', { class: 'restart-btn on-raid', type: 'button', onclick: function () {
      confirmGameRestart('연습 습격 시작 화면으로 돌아갈까요?', ['진행 중인 연습이 끝나요.', h('br'), '시작 화면에서 다시 도전할 수 있어요.'], '습격 시작 화면으로', function () {
        state.raid = null;
        go('raid');
      });
    } }, '↺ 처음부터 다시');
  }

  function renderRaidPlay() {
    var r = state.raid;
    var total = r.cards.length;
    var card = r.cards[r.index];
    var misses = r.index + (r.feedback ? 1 : 0) - r.blocked;
    var wall = Math.round((1 - misses / total) * 100);
    var clock = h('span', { class: 'raid-clock' }, '');
    var frag = document.createDocumentFragment();

    frag.appendChild(header(r.practice ? '연습 습격 · 보상 없음' : '경고 · 마을 가장자리에 침입자', r.gang + '을 막아라!', clock));
    if (r.pausedAt) {   // 멈춘 시점의 남은 시간을 그대로 보여 준다
      var leftP = Math.max(0, Math.ceil((r.deadline - r.pausedAt) / 1000));
      clock.textContent = String(Math.floor(leftP / 60)).padStart(2, '0') + ':' + String(leftP % 60).padStart(2, '0');
      frag.appendChild(pausedDialog('raid', r.practice));
      return frag;
    }
    frag.appendChild(h('div', { class: 'row raid-meta' }, h('b', null, '방어벽 내구도'), h('span', null, wall + '%' + (r.shield ? ' · 🛡️ 방패 1' : ''))));
    frag.appendChild(h('div', { class: 'bar brown raid-bar' }, h('span', { style: { width: wall + '%' } })));
    frag.appendChild(h('div', { class: 'row raid-meta muted-dark' },
      h('span', null, '문제 ' + (r.index + 1) + ' / ' + total),
      h('span', null, '막아낸 공격 ' + r.blocked + ' · ' + r.need + '개 이상 성공')));
    var sceneState = r.feedback ? (r.feedback.ok ? ' is-blocked' : ' is-hit') : ' is-attacking';
    var threat = h('span', { class: 'raid-threat' }, r.feedback
      ? (r.feedback.ok ? '공격 차단' : '방어벽 피격 −' + Math.round(100 / total) + '%p') : '침입자 접근 중');
    var battlefield = h('div', { class: 'raid-scene' + sceneState },
      threat,
      h('div', { class: 'art raid-wall' }, art('wall')),
      h('div', { class: 'art raid-shield' }, art('raidShield')),
      art('raidLightning', 'raid-lightning'),
      h('div', { class: 'art hk' }, art('hackers')));
    frag.appendChild(battlefield);

    var input = h('input', { class: 'input', id: 'raid-answer', autocomplete: 'off', placeholder: card.scenario ? '정답을 입력하고 Enter' : '용어를 입력하고 Enter', disabled: !!r.feedback, 'data-autofocus': !r.feedback });
    var fb = r.feedback;
    frag.appendChild(h('section', { class: 'card raid-q' },
      h('div', { class: 'qtags' }, h('span', { class: 'tag' }, '직접 입력 · ' + card.subject)),
      h('p', { class: 'question', lang: card.lang === 'en' ? 'en' : 'ko' }, card.desc),
      questionCode(card),
      h('form', { onsubmit: function (e) { e.preventDefault(); if (!r.feedback) raidAnswer(input.value); } },
        h('label', { class: 'field', for: 'raid-answer', style: { margin: '10px 0' } }, h('span', null, '정답 입력'), input),
        fb ? h('p', { class: 'raid-fb ' + (fb.ok ? 'ok' : 'bad'), role: 'status' },
            fb.ok ? (fb.byShield ? '방어 방패가 막았어요! 정답은 "' + card.term + '"' : '방어 성공!') : '뚫렸어요 · 정답은 "' + card.term + '"')
          : h('button', { class: 'btn warn', type: 'submit' }, '방어! (Enter)'))));
    if (!r.practice) {
      frag.appendChild(h('p', { class: 'raid-note' }, '성공하면 방패 +' + RAID.winScore + ' · 코인 ' + RAID.winCoins + ' · 방화벽 기념비, 실패하면 방패 ' + RAID.loseScore + ' · 금 간 건물 1곳 점거'));
    }
    frag.appendChild(h('div', { class: 'play-actions' },
      r.feedback ? null : pauseButton(),
      r.practice && !r.feedback ? restartPracticeButton() : null));

    var tick = function () {
      var left = Math.max(0, Math.ceil((r.deadline - Date.now()) / 1000));
      clock.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
      var critical = left <= 15;
      clock.classList.toggle('urgent', critical);
      battlefield.classList.toggle('urgent', critical);
      if (!r.feedback) threat.textContent = critical ? '위험 · 시간 임박' : '침입자 접근 중';
      if (left <= 0) { clearInterval(timer); finishRaid(); }
    };
    tick();
    if (state.raid === r) timer = setInterval(tick, 250);
    return frag;
  }

  function raidAnswer(given) {
    var r = state.raid;
    // 습격이 이미 끝났거나, 답을 처리하는 중이거나, 멈춘 상태면 무시한다 (늦게 도착한 입력이 두 번 반영되지 않게)
    if (!r || r.feedback || r.pausedAt || state.tab !== 'raid') return;
    var card = r.cards[r.index];
    var ok = Quiz.isCorrect({ type: 'input', answer: card.term, alias: card.alias, exactOutput: !!card.distractors && /^-?\d+$/.test(card.term) }, given);
    var byShield = false;
    Quiz.applyResult(card, ok);   // 습격에서 틀린 문제도 오답 노트에 쌓인다
    if (!ok) r.missed.push(card);
    if (!ok && r.shield > 0) { r.shield--; byShield = true; }   // 방어 방패가 오답 1번을 막는다
    if (ok || byShield) r.blocked++;
    r.feedback = { ok: ok || byShield, byShield: byShield };
    sfx(ok || byShield ? 'block' : 'wrong');
    render();
    setTimeout(function () {
      if (state.raid !== r) return;
      r.feedback = null;
      r.index++;
      if (r.index >= r.cards.length) finishRaid(); else render();
    }, ok ? 700 : 1500);
  }

  function finishRaid() {
    var r = state.raid;
    if (!r) return;
    var confirmation = document.querySelector('.restart-dialog[open]');
    if (confirmation) confirmation.close();
    var win = r.blocked >= r.need;
    var timedOut = r.index < r.cards.length;   // 문제를 다 풀기 전에 시간이 끝났다
    var result = { practice: r.practice, gang: r.gang, win: win, blocked: r.blocked, total: r.cards.length, need: r.need, rewards: [], timedOut: timedOut, missed: r.missed };
    Store.addLog({ at: new Date().toISOString(), mode: r.practice ? 'practice-raid' : 'raid', subject: '전체',
      total: r.cards.length, correct: r.blocked, seconds: Math.round((Date.now() - r.began) / 1000), result: win ? '성공' : '실패',
      cause: win ? '' : timedOut ? '시간 초과 (' + r.index + '/' + r.cards.length + '문제에서 끝남)' : '오답 ' + (r.cards.length - r.blocked) + '개',
      raidSeconds: settings().raidSeconds, bonusSeconds: settings().bonusSeconds, items: r.used.join('+') });
    var town = Store.loadTown();
    var streak = Store.markStudied(town);
    if (streak) setTimeout(function () { UI.toast(streakMessage(streak)); }, 300);
    if (!r.practice) {
      town.lastRaidDate = Store.today();
      if (win) {
        town.securityScore = Math.min(100, town.securityScore + RAID.winScore);
        town.coins += RAID.winCoins;
        town.decorations = (town.decorations || []).concat('monument');
        town.raidWins = (town.raidWins || 0) + 1;   // 신도시 조건(습격 방어 1회)에 쓴다
        result.rewards = ['방패 +' + RAID.winScore, '코인 +' + RAID.winCoins, '방화벽 기념비 장식'];
      } else {
        town.securityScore = Math.max(0, town.securityScore + RAID.loseScore);
        var all = Quiz.allQuestions();
        var built = Town.built(town).filter(function (s) { return Town.building(town, s.name).level > 0; });
        var cracked = built.filter(function (s) { return Town.vulnerableCards(s.name, all).length; });
        var target = (cracked.length ? cracked : built)[0];
        if (target) town.occupied = target.name;
        town.shakenOn = Store.today();   // 오늘 하루 마을이 흔들리고 금이 간 모습으로 보인다
        result.rewards = ['방패 ' + RAID.loseScore + ' · 마을이 흔들려 성벽에 금이 갔어요'].concat(target ? [target.building + ' 점거됨 · 그 분야 점검에서 맞히면 되찾아요'] : []);
      }
    }
    announceBadges(checkBadges(town));   // 첫 방어·철벽 수비대 등
    Store.saveTown(town);
    state.raid = null;
    state.raidResult = result;
    sfx(win ? 'win' : 'fail');
    go('raid');
  }

  function renderRaidResult() {
    var r = state.raidResult;
    var buddy = UI.characterInfo(Store.loadTown().character);
    var frag = document.createDocumentFragment();
    if (r.win) { var cf = confetti(); if (cf) frag.appendChild(cf); }
    frag.appendChild(h('div', { class: 'result-hero' + (r.win ? ' win' : ' lose') },
      r.win
        ? h('div', { class: 'hero-art' }, art('shieldBig', 'hero-shield'), UI.character(buddy.key, 'happy', 'hero-char'), stamp('방어!', true))
        : h('div', { class: 'raid-loss-scene', 'aria-hidden': 'true' },
            h('div', { class: 'raid-loss-wall' }, art('wall'), art('crack')),
            art('hackers', 'raid-loss-intruders'), UI.character(buddy.key, 'crying', 'raid-loss-buddy')),
      h('h1', null, r.win ? '방어 성공!' : '방어 실패'),
      r.win
        ? h('p', null, josa(r.gang, '을', '를') + ' 막아 냈어요' + (r.practice ? ' · 연습이라 마을은 그대로예요' : ''))
        : h('p', null, r.gang + '으로 방어벽이 뚫렸어요.',
            r.timedOut ? [h('br'), '시간이 다 됐어요.'] : null,
            r.practice ? [h('br'), '연습 결과는 마을에 영향을 주지 않아요.'] : null)));
    frag.appendChild(h('div', { class: 'stats rewards' },
      h('div', { class: 'stat' }, h('b', null, r.blocked + '/' + r.total), h('span', null, '막아낸 공격')),
      h('div', { class: 'stat' }, h('b', null, String(r.need)), h('span', null, '성공 기준')),
      h('div', { class: 'stat' }, h('b', null, r.practice ? '연습' : r.win ? '+' + RAID.winScore : String(RAID.loseScore)), h('span', null, '방패'))));
    if (r.rewards.length) {
      frag.appendChild(h('section', { class: 'card' }, h('h2', { class: 'card-title' }, r.win ? '받은 보상' : '마을 피해'),
        h('ul', { class: 'todo' }, r.rewards.map(function (t) { return h('li', null, h('span', { class: 'dot ' + (r.win ? 'good' : 'warn') }), t); }))));
    }
    if (r.practice || !r.win) {
      frag.appendChild(h('button', { class: 'btn ' + (r.win ? 'lemon' : 'raid-loss-retry'), type: 'button', 'data-autofocus': true, onclick: function () { startRaid(true); } },
        r.practice ? '연습 한 번 더 (Enter)' : '연습 습격 해 보기 (Enter)'));
    }
    if (!r.win) {
      frag.appendChild(h('section', { class: 'card raid-mistakes' },
        h('h2', { class: 'card-title' }, '틀린 키워드' + (r.missed.length ? ' · ' + r.missed.length + '개' : '')),
        r.missed.length ? h('ul', null, r.missed.map(function (card) {
          return h('li', null, h('strong', null, card.code ? card.codeLang + ' 출력값 · ' + card.term : card.term),
            h('span', null, card.subject), h('p', null, card.desc),
            card.code ? h('details', null, h('summary', null, '코드 보기'), questionCode(card)) : null);
        })) : h('p', null, '틀린 답이 없어요. 시간 안에 제출한 답만 여기에 표시돼요.')));
    }
    frag.appendChild(h('div', { class: 'btn-row' },
      h('button', { class: 'btn outline on-dark-outline', type: 'button', onclick: function () { state.raidResult = null; render(); } }, '습격 화면'),
      h('button', { class: 'btn', type: 'button', 'data-autofocus': r.win && !r.practice, onclick: function () { state.raidResult = null; go('town'); } }, '마을로 가기')));
    return frag;
  }

  /* ---------- 일시정지 ---------- */
  // 점검·습격 중에만 동작. 멈춘 동안 흐른 시간만큼 기준 시각을 뒤로 미뤄서, 재개하면 멈춘 시점부터 이어진다.
  function playing() {
    if (state.tab === 'raid' && state.raid) return state.raid;
    if (state.tab === 'check' && state.session) return state.session;
    return null;
  }
  function pause() {
    var p = playing();
    if (!p || p.pausedAt) return;
    p.pausedAt = Date.now();
    clearInterval(timer);
    render();
  }
  function resume() {
    var p = playing();
    if (!p || !p.pausedAt) return;
    var gap = Date.now() - p.pausedAt;
    p.pausedAt = null;
    if (p.deadline) p.deadline += gap;      // 습격 제한 시간
    if (p.began) p.began += gap;            // 습격 걸린 시간
    if (p.startedAt) p.startedAt += gap;    // 점검 보너스 시간
    if (p.beganAt) p.beganAt += gap;        // 점검 걸린 시간
    render();
  }
  function pauseButton() {
    return h('button', { class: 'pause-btn', type: 'button', 'aria-label': '일시정지 (P)', onclick: pause }, '⏸ 일시정지');
  }
  function pausedDialog(mode, canRestart) {
    var raid = mode === 'raid';
    var name = raid ? '습격' : '점검';
    var title = canRestart ? (raid ? '연습 습격' : name) + ' 시작 화면으로 돌아갈까요?' : '일시정지 중';
    var message = !canRestart ? ['시간이 멈췄어요.', h('br'), '계속하면 이어서 방어할 수 있어요.']
      : raid ? ['진행 중인 연습이 끝나요.', h('br'), '시작 화면에서 다시 도전할 수 있어요.']
        : ['진행 중인 판이 끝나요.', h('br'), '벽돌과 점수는 그대로 남아요.'];
    var dialog = h('dialog', { class: 'modal-card restart-dialog restart-' + mode + ' pause-dialog pause-' + mode,
      'aria-labelledby': 'pause-title', 'aria-describedby': 'pause-message' },
      h('span', { class: 'restart-dialog-icon', 'aria-hidden': 'true' }, canRestart ? '↺' : 'Ⅱ'),
      h('h2', { id: 'pause-title' }, title),
      h('p', { id: 'pause-message' }, message),
      h('div', { class: 'btn-row' + (canRestart ? ' has-restart' : ' without-restart') },
        h('button', { class: 'btn outline pause-continue', type: 'button', autofocus: true, onclick: resume }, canRestart ? '취소' : '계속하기'),
        canRestart ? h('button', { class: 'btn restart-accept', type: 'button', onclick: function () {
          if (raid) state.raid = null;
          else state.session = null;
          go(mode);
        } }, name + ' 시작 화면으로') : null));
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); resume(); });
    return dialog;
  }
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause();
  });

  /* ---------- 키보드 ---------- */
  // 점검: 숫자키 1~4로 보기 고르기 (Enter는 포커스된 버튼·입력창이 처리한다)
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('.restart-dialog:not(.pause-dialog)[open]')) return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    var p = playing();
    if (p && (e.key === 'p' || e.key === 'P' || e.key === 'ㅔ')) { e.preventDefault(); if (p.pausedAt) resume(); else pause(); return; }
    if (p && p.pausedAt) return;   // 멈춘 동안에는 답을 받지 않는다
    if (state.tab === 'check' && state.session && !state.session.answered && /^[1-4]$/.test(e.key)) {
      var btn = screen.querySelector('.option[data-key="' + e.key + '"]');
      if (btn) {
        e.preventDefault();
        if (!e.repeat) btn.click();
      }
    }
  });

  /* ---------- 시작 ---------- */
  tabs.forEach(function (t) {
    // 점검 중에 다른 탭을 눌렀다 돌아와도 state.session이 남아 있어 이어서 풀 수 있다
    t.addEventListener('click', function () { go(t.dataset.tab); });
  });
  if (Store.TEST) document.body.appendChild(h('div', { class: 'test-badge' }, '테스트 모드 · 진짜 데이터와 분리됨'));
  render();
  // 저장값이 깨져 있었다면 알려 준다
  Store.takeNotices().forEach(function (n, i) {
    setTimeout(function () {
      UI.toast(n.type === 'recovered' ? '저장값이 손상되어 마지막 정상 상태로 복구했어요' : '저장값이 손상되어 처음 상태로 다시 시작해요');
    }, 400 + i * 2400);
  });
})();
