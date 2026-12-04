/* 점검(퀴즈): 기본 문제 + 내가 추가한 문제에서 한 판(10문제)을 고르고, 채점 결과를 기록한다. */
(function () {
  'use strict';

  var ROUND = 10;   // 한 판 문제 수

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 모든 문제: 기본 문제(진행 상황을 합쳐서) + 내가 추가한 문제
  // 출제 언어: 'ko'(기본) | 'en'. 영어면 기본 문제의 용어·설명을 영어로 내고, 직접 입력은 한글 용어도 정답으로 인정한다.
  // 한글이어도 직접 입력에서 영어 용어(Firewall 등)를 정답으로 인정한다. 내가 추가한 문제는 쓴 그대로 낸다.
  function lang() { return Store.loadSettings().quizLang === 'en' ? 'en' : 'ko'; }

  function allQuestions() {
    var renames = Store.loadRenames();
    var prog = Store.loadProgress();
    var L = lang();
    // 선택 분야(리눅스 등)의 기본 문제는 그 분야를 추가했을 때만 낸다
    var names = {};
    (window.Town ? Town.subjects() : []).forEach(function (s) { names[s.name] = true; });
    var bank = window.BANK.filter(function (b) { return !b.optional || names[renames[b.subject] || b.subject]; }).map(function (b) {
      var p = prog[b.id] || {};
      var en = b.en;
      var useEn = L === 'en' && en;
      return {
        id: b.id, bank: true, lang: useEn ? 'en' : 'ko', cert: b.cert || null, optional: !!b.optional,
        favorite: !!p.favorite, scenario: !!b.scenario, distractors: b.distractors || null, code: b.code || '', codeLang: b.codeLang || '',
        explain: (useEn && en.explain) || b.explain || '',
        term: useEn ? en.term : b.term,
        desc: useEn ? en.desc : b.desc,
        alias: useEn ? en.alias.concat([b.term], b.alias) : b.alias.concat(en ? [en.term].concat(en.alias) : []),
        subject: renames[b.subject] || b.subject,
        stars: p.stars || 0, vulnerable: !!p.vulnerable, wrong: p.wrong || 0, lastWrong: p.lastWrong || null
      };
    });
    var mine = Store.loadCards().map(function (c) {
      return { id: c.id, bank: false, favorite: !!(prog[c.id] && prog[c.id].favorite), lang: 'ko', term: c.term, desc: c.desc, alias: [], subject: c.subject, certTag: c.certTag,
        stars: c.stars || 0, vulnerable: !!c.vulnerable, wrong: c.wrong || 0, lastWrong: c.lastWrong || null, createdAt: c.createdAt };
    });
    return bank.concat(mine);
  }

  // 한 판에 낼 문제: 틀렸던(취약점) 문제를 먼저, 그다음 별이 적은 문제를 무작위로
  function pick(pool, n) {
    var wrong = shuffle(pool.filter(function (q) { return q.vulnerable; }));
    var rest = shuffle(pool.filter(function (q) { return !q.vulnerable; }))
      .sort(function (a, b) { return a.stars - b.stars; });
    return wrong.concat(rest).slice(0, n);
  }

  // 습격용: 틀린 적 있는 문제와 어려운 문제 위주로 (조금은 섞어서 매번 똑같지 않게)
  // 점수 = 지금 오답 +6 · 틀린 횟수×2(최대 8) · 별이 적을수록 +(3-별) · 자격증(SQLD 등) +1 · 무작위 0~2.5
  function pickHard(pool, n) {
    return pool.map(function (q) {
      var score = (q.vulnerable ? 6 : 0) + Math.min(8, (q.wrong || 0) * 2) + (3 - (q.stars || 0)) + (q.cert ? 1 : 0) + Math.random() * 2.5;
      return { q: q, score: score };
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, n).map(function (x) { return x.q; });
  }

  function normalize(s) { return String(s).toLowerCase().replace(/[\s\-_·]+/g, ''); }

  // 작성한 오답 보기가 없으면 같은 분야를 우선 사용하고, 부족한 보기만 다른 분야에서 가져온다.
  function otherCards(card, all) {
    var terms = new Set([card.term].concat(card.alias || []).map(normalize));
    var descriptions = new Set([card.desc]);
    var eligible = all.filter(function (c) { return c.id !== card.id && !c.code && !c.distractors; });
    var candidates = shuffle(eligible.filter(function (c) { return c.subject === card.subject; }))
      .concat(shuffle(eligible.filter(function (c) { return c.subject !== card.subject; })));
    return candidates.filter(function (c) {
      var key = normalize(c.term);
      if (terms.has(key) || descriptions.has(c.desc)) return false;
      terms.add(key);
      descriptions.add(c.desc);
      return true;
    }).slice(0, 3);
  }

  function makeQuestion(card, all) {
    if (card.scenario) {
      var label = card.code ? card.codeLang : (card.lang === 'en' ? 'Scenario' : '상황형');
      var distractors = card.distractors || otherCards(card, all).map(function (c) { return c.term; });
      var choices = [{ id: card.id, text: card.term }].concat(distractors.map(function (value, i) {
        return { id: card.id + '-distractor-' + i, text: value };
      }));
      return { card: card, type: 'scenario', label: label, prompt: card.desc, lang: card.lang,
        options: shuffle(choices), answerId: card.id };
    }
    var picks = [card].concat(otherCards(card, all));
    if (Math.random() < 0.5) {
      return { card: card, type: 'meaning', label: card.lang === 'en' ? 'Pick the term' : '뜻 맞히기', prompt: card.desc, lang: card.lang,
        options: shuffle(picks.map(function (c) { return { id: c.id, text: c.term }; })), answerId: card.id };
    }
    return { card: card, type: 'term', label: card.lang === 'en' ? 'Pick the meaning' : '용어 맞히기', prompt: card.term, lang: card.lang,
      options: shuffle(picks.map(function (c) { return { id: c.id, text: c.desc }; })), answerId: card.id };
  }

  // opts: { subject, subjects(여러 분야, 비면 전체), onlyWrong, size }
  function buildSession(opts) {
    opts = opts || {};
    var all = allQuestions();
    var pool = all.filter(function (q) {
      var inRange = opts.subject ? q.subject === opts.subject : (opts.subjects && opts.subjects.length ? opts.subjects.indexOf(q.subject) >= 0 : true);
      return inRange && (!opts.onlyWrong || q.vulnerable) &&
        (opts.review !== 'repeated' || q.wrong >= 2) && (opts.review !== 'favorites' || q.favorite);
    });
    return pick(pool, opts.size || ROUND).map(function (c) { return makeQuestion(c, all); });
  }

  function isCorrect(q, answer) {
    if (q.type !== 'input') return answer === q.answerId;
    if (q.exactOutput) return String(answer).trim() === q.answer;
    var a = normalize(answer);
    if (!a) return false;
    return [q.answer].concat(q.alias || []).some(function (t) { return normalize(t) === a; });
  }

  // 별·취약점·틀린 횟수를 갱신하고, 마을에 보여줄 변화를 돌려준다
  function applyResult(card, correct) {
    var wasVulnerable = card.vulnerable;
    if (correct) {
      card.stars = Math.min(3, card.stars + 1);
      card.vulnerable = false;
    } else {
      card.stars = 0;
      card.vulnerable = true;
      card.wrong = (card.wrong || 0) + 1;
      card.lastWrong = Store.today();
    }
    save(card);
    if (correct) return wasVulnerable ? { type: 'patch', subject: card.subject, term: card.term } : null;
    return wasVulnerable ? null : { type: 'vuln', subject: card.subject, term: card.term };
  }

  function save(card) {
    if (card.bank) {
      var prog = Store.loadProgress();
      prog[card.id] = Object.assign({}, prog[card.id], { stars: card.stars, vulnerable: card.vulnerable, wrong: card.wrong, lastWrong: card.lastWrong });
      Store.saveProgress(prog);
      return;
    }
    var cards = Store.loadCards();
    cards.forEach(function (c) {
      if (c.id !== card.id) return;
      c.stars = card.stars; c.vulnerable = card.vulnerable; c.wrong = card.wrong; c.lastWrong = card.lastWrong;
    });
    Store.updateCard(cards.filter(function (c) { return c.id === card.id; })[0] || card);
  }

  function toggleFavorite(id) {
    var progress = Store.loadProgress();
    var record = progress[id] || {};
    record.favorite = !record.favorite;
    progress[id] = record;
    Store.saveProgress(progress);
    return record.favorite;
  }

  window.Quiz = {
    toggleFavorite: toggleFavorite,
    ROUND: ROUND,
    allQuestions: allQuestions,
    lang: lang,
    pick: pick,
    pickHard: pickHard,
    buildSession: buildSession,
    isCorrect: isCorrect,
    applyResult: applyResult
  };
})();
