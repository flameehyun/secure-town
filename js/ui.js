/* 화면 도우미: 안전한 DOM 만들기, 그림, 토스트.
 * 사용자 입력(용어·설명·태그)은 반드시 h()의 문자열 자식으로 넣는다.
 * h()는 문자열을 textContent(텍스트 노드)로만 넣기 때문에 XSS가 생기지 않는다. */
(function () {
  'use strict';

  // h('div', { class: 'card', onclick: fn }, '텍스트', childNode, [더 많은 자식])
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'value') el.value = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    if (child instanceof Node) { el.appendChild(child); return; }
    el.appendChild(document.createTextNode(String(child)));   // 문자열은 항상 텍스트로
  }

  /* ---------- 그림 (코드에 고정된 SVG만 사용, 사용자 입력은 들어가지 않음) ---------- */
  var ART = {
    wall:
      '<svg viewBox="0 0 64 56"><g fill="#D98E5B" stroke="#9C5A33" stroke-width="2">' +
      '<path d="M6 12h10v6h8v-6h10v6h8v-6h10v6h6v34H6z"/></g>' +
      '<g stroke="#9C5A33" stroke-width="2"><path d="M6 27h52M6 37h52M6 47h52M22 18v9M40 18v9M14 27v10M31 27v10M48 27v10M22 37v10M40 37v10"/></g></svg>',
    crack:
      '<svg viewBox="0 0 64 56"><path d="M33 14l-5 10 7 6-6 9 5 9" fill="none" stroke="#F2994A" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    port:
      '<svg viewBox="0 0 64 56"><rect x="22" y="8" width="20" height="16" rx="1" fill="#5BA845" stroke="#3D7A2C" stroke-width="2"/>' +
      '<rect x="6" y="24" width="24" height="18" rx="1" fill="#4A7BD0" stroke="#2F5698" stroke-width="2"/>' +
      '<rect x="32" y="24" width="24" height="18" rx="1" fill="#F2994A" stroke="#B9692A" stroke-width="2"/>' +
      '<path d="M28 12v8M32 12v8M36 12v8M12 28v10M18 28v10M24 28v10M38 28v10M44 28v10M50 28v10" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>' +
      '<rect x="4" y="44" width="56" height="4" rx="2" fill="#7FB3E6"/></svg>',
    server:
      '<svg viewBox="0 0 64 56"><rect x="16" y="2" width="32" height="52" rx="5" fill="#3E4A3D" stroke="#2A3329" stroke-width="2"/>' +
      '<g fill="#2A3329"><rect x="21" y="9" width="22" height="10" rx="2"/><rect x="21" y="23" width="22" height="10" rx="2"/><rect x="21" y="37" width="22" height="10" rx="2"/></g>' +
      '<g fill="#8BD36E"><circle cx="38" cy="14" r="2"/><circle cx="38" cy="28" r="2"/><circle cx="38" cy="42" r="2"/></g>' +
      '<g stroke="#6C7A6A" stroke-width="2"><path d="M25 14h8M25 28h8M25 42h8"/></g></svg>',
    tower:
      '<svg viewBox="0 0 64 56"><path d="M24 54 27 18h10l3 36z" fill="#E9E1D0" stroke="#8C8270" stroke-width="2"/>' +
      '<rect x="20" y="8" width="24" height="12" rx="2" fill="#4A7BD0" stroke="#2F5698" stroke-width="2"/>' +
      '<path d="M26 12h12" stroke="#BFE0FF" stroke-width="2"/><path d="M32 8V2" stroke="#8C8270" stroke-width="2"/><circle cx="32" cy="2" r="2" fill="#F2994A"/>' +
      '<path d="M32 28l-6 2.5v4c0 3 2.6 5.4 6 6.5 3.4-1.1 6-3.5 6-6.5v-4z" fill="#5BA845"/><path d="m29 34 2 2 4-4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lab:
      '<svg viewBox="0 0 64 56"><path d="M8 24 32 8l24 16" fill="#C96F4A" stroke="#8E4A2E" stroke-width="2" stroke-linejoin="round"/>' +
      '<rect x="12" y="24" width="40" height="28" fill="#F3E3C3" stroke="#B49A6E" stroke-width="2"/>' +
      '<rect x="18" y="30" width="10" height="9" fill="#9FD3F0" stroke="#5E8FB0" stroke-width="1.5"/><rect x="36" y="30" width="10" height="9" fill="#9FD3F0" stroke="#5E8FB0" stroke-width="1.5"/>' +
      '<rect x="27" y="41" width="10" height="11" fill="#8A5A3B"/><circle cx="32" cy="18" r="3" fill="#F6E27A"/></svg>',
    // 리눅스(서버 농장): 검은 터미널 화면 + 펭귄
    terminal:
      '<svg viewBox="0 0 64 56"><rect x="5" y="5" width="50" height="38" rx="5" fill="#2F3B52" stroke="#1E2738" stroke-width="2"/>' +
      '<path d="M7 13V9.5A3.5 3.5 0 0 1 10.5 6h39A3.5 3.5 0 0 1 53 9.5V13z" fill="#46546F"/>' +
      '<circle cx="11" cy="9.6" r="1.6" fill="#F2907F"/><circle cx="16" cy="9.6" r="1.6" fill="#FFE48F"/><circle cx="21" cy="9.6" r="1.6" fill="#8CC084"/>' +
      '<path d="M12 20l6 4-6 4" fill="none" stroke="#8BE07F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M21 29h8" stroke="#8BE07F" stroke-width="2.6" stroke-linecap="round"/><path d="M12 35h18" stroke="#6C7F9C" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="22" y="43" width="14" height="5" fill="#8C96A8"/><rect x="16" y="48" width="26" height="4" rx="2" fill="#6C7A90"/>' +
      '<g transform="translate(40 25)"><ellipse cx="9" cy="13" rx="8.5" ry="11" fill="#2A2F3A"/><ellipse cx="9" cy="15.5" rx="5.6" ry="7.5" fill="#fff"/>' +
      '<circle cx="6.6" cy="7.2" r="1.7" fill="#fff"/><circle cx="11.4" cy="7.2" r="1.7" fill="#fff"/><circle cx="6.9" cy="7.4" r=".8" fill="#2A2F3A"/><circle cx="11.1" cy="7.4" r=".8" fill="#2A2F3A"/>' +
      '<path d="M7.4 9.6h3.2L9 12z" fill="#F5A623"/><path d="M3.5 23.5h4M10.5 23.5h4" stroke="#F5A623" stroke-width="2.4" stroke-linecap="round"/></g></svg>',
    // 내가 추가한 분야(1): 펼쳐 놓은 노트북
    laptop:
      '<svg viewBox="0 0 64 56"><path d="M12 9h40a3 3 0 0 1 3 3v28H9V12a3 3 0 0 1 3-3z" fill="#5A6B86" stroke="#3E4C63" stroke-width="2"/>' +
      '<rect x="13" y="13" width="38" height="23" rx="1.5" fill="#DCEFFB"/>' +
      '<path d="M17 19h13M17 24h19M21 29h11" stroke="#5DA9E9" stroke-width="2.4" stroke-linecap="round"/><path d="M17 29h1" stroke="#F2907F" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M44 17l-3 1.3v2c0 1.6 1.3 2.8 3 3.3 1.7-.5 3-1.7 3-3.3v-2z" fill="#7DBB73"/>' +
      '<path d="M3 40h58l-4.5 8H7.5z" fill="#C9D2DE" stroke="#8C99AB" stroke-width="2" stroke-linejoin="round"/><path d="M26 40h12v2.4H26z" fill="#8C99AB"/></svg>',
    // 내가 추가한 분야(2): 쌓아 둔 책과 노트
    books:
      '<svg viewBox="0 0 64 56"><rect x="7" y="41" width="48" height="9" rx="2" fill="#5B8FD6" stroke="#3E6EB0" stroke-width="2"/><path d="M11 45.5h36" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>' +
      '<rect x="11" y="32" width="43" height="9" rx="2" fill="#F2907F" stroke="#C8685A" stroke-width="2"/><path d="M15 36.5h32" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>' +
      '<rect x="8" y="23" width="41" height="9" rx="2" fill="#7DBB73" stroke="#5E9A57" stroke-width="2"/><path d="M12 27.5h30" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>' +
      '<g transform="rotate(-7 34 14)"><rect x="16" y="8" width="33" height="13" rx="2" fill="#FFF3C9" stroke="#C9A64A" stroke-width="2"/>' +
      '<path d="M21 13h18M21 17h12" stroke="#C9A64A" stroke-width="1.4" stroke-linecap="round"/>' +
      '<g fill="#8C7A50"><circle cx="20" cy="8" r="1.3"/><circle cx="25" cy="8" r="1.3"/><circle cx="30" cy="8" r="1.3"/><circle cx="35" cy="8" r="1.3"/><circle cx="40" cy="8" r="1.3"/><circle cx="45" cy="8" r="1.3"/></g></g>' +
      '<path d="M50 20l7-7 2.6 2.6-7 7-3.5.9z" fill="#FFB84D" stroke="#C98A2E" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    // 오른쪽 마을 풍경용: 작은 집, 도시 건물
    house:
      '<svg viewBox="0 0 64 56"><path d="M6 28 32 8l26 20" fill="#C96F4A" stroke="#8E4A2E" stroke-width="2" stroke-linejoin="round"/>' +
      '<rect x="12" y="27" width="40" height="26" fill="#FFF3DF" stroke="#B49A6E" stroke-width="2"/>' +
      '<rect x="18" y="33" width="9" height="8" fill="#9FD3F0"/><rect x="37" y="36" width="9" height="17" fill="#8A5A3B"/>' +
      '<rect x="42" y="12" width="6" height="10" fill="#8E4A2E"/></svg>',
    apartment:
      '<svg viewBox="0 0 48 72"><rect x="6" y="6" width="36" height="64" rx="2" fill="#A9B8C8" stroke="#6F7F90" stroke-width="2"/>' +
      '<g fill="#FFF3B0"><rect x="12" y="13" width="8" height="7"/><rect x="28" y="13" width="8" height="7"/><rect x="12" y="27" width="8" height="7"/>' +
      '<rect x="28" y="27" width="8" height="7"/><rect x="12" y="41" width="8" height="7"/><rect x="28" y="41" width="8" height="7"/></g>' +
      '<rect x="19" y="56" width="10" height="14" fill="#5E6B7A"/></svg>',
    // 지킴이 뒤 기초 마을: 겹친 산 + 언덕 + 밭 고랑
    mountains:
      '<svg viewBox="0 0 360 170" preserveAspectRatio="xMidYMax meet">' +
      '<path d="M0 150 70 52l46 54 44-70 70 96 40-46 90 64v20H0z" fill="#7FA88F"/>' +
      '<path d="M160 36l-14 20 10-4 8 8 6-10 8 6z" fill="#E8F0EA"/>' +
      '<path d="M0 160c40-34 90-44 140-30s90 4 130-14 70-6 90 10v44H0z" fill="#8DC36E"/>' +
      '<path d="M0 170c60-26 120-30 180-18s130 4 180-6v24H0z" fill="#79B65C"/>' +
      '<g stroke="#6AA44F" stroke-width="3" stroke-linecap="round" opacity=".7"><path d="M40 160l60-12M60 166l64-12M250 160l60-10M270 166l58-10"/></g>' +
      '</svg>',
    // 시큐어 시티: 돌 성벽 + 탑 + 앞쪽의 큰 방패
    fortress:
      '<svg viewBox="0 0 48 48"><path d="M4 44V22h5v-4h5v4h5v-4h4v26zM25 44V18h4v-4h5v4h4v-4h5v30z" fill="#8E97A3" stroke="#4C5562" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M18 44V10l6-6 6 6v34z" fill="#A9B2BD" stroke="#4C5562" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M24 1v4" stroke="#4C5562" stroke-width="2"/><path d="M24 1h6l-2 2 2 2h-6" fill="#F2994A"/>' +
      '<path d="M24 22l-11 4v8c0 7 5 11 11 13 6-2 11-6 11-13v-8z" fill="#5BA845" stroke="#2F6B22" stroke-width="2"/>' +
      '<path d="m18.5 33.5 4 4 7.5-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    tree:
      '<svg viewBox="0 0 44 56"><rect x="19" y="32" width="6" height="20" fill="#8A5A3B"/><circle cx="22" cy="22" r="16" fill="#4E9A3A"/><circle cx="16" cy="16" r="6" fill="#62B04B"/></svg>',
    lock:
      '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    flame:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#E07B39" stroke-width="2" stroke-linejoin="round"><path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-3 1-6 1-9z"/></svg>',
    shield:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#5BA845" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12 4 4 8-8"/></svg>',
    timer:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#3D7A2C" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
    brick:
      '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="8" width="18" height="9" rx="2" fill="#E9A77B" stroke="#fff" stroke-width="1.5"/></svg>',
    shieldBig:
      '<svg viewBox="0 0 120 120"><path d="M60 14 22 28v28c0 26 17 42 38 50 21-8 38-24 38-50V28z" fill="#5BA845"/>' +
      '<path d="M60 26 32 36v20c0 19 12 31 28 38 16-7 28-19 28-38V36z" fill="#7CC35F"/>' +
      '<path d="m44 60 11 11 22-22" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g fill="#F6E27A"><path d="m16 26 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="m100 22 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="m96 88 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>',
    shieldSmall:
      '<svg viewBox="0 0 48 52"><path d="M24 2 4 9v14c0 13 9 22 20 27 11-5 20-14 20-27V9z" fill="#5BA845"/>' +
      '<path d="m14 26 7 7 13-13" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warnSmall:
      '<svg viewBox="0 0 48 52"><circle cx="24" cy="26" r="22" fill="#F2994A"/><path d="M24 14v15" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="37" r="3" fill="#fff"/></svg>',
    gear:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/>' +
      '<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    scene:
      // 타이틀 풍경: 하늘 → 먼 산 → 보안 방패 돔 아래 마을(성벽·관제탑·데이터 센터·구름 항구) → 울타리·꽃 언덕 (마을은 캐릭터 머리 위로 보이게 올려 둠)
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">' +
      '<defs>' +
      '<linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9DCF2"/><stop offset=".55" stop-color="#D9EFF7"/><stop offset="1" stop-color="#FFF3DE"/></linearGradient>' +
      '<radialGradient id="sc-sun"><stop offset="0" stop-color="#FFF3B8" stop-opacity=".95"/><stop offset=".45" stop-color="#FFE48F" stop-opacity=".45"/><stop offset="1" stop-color="#FFE48F" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="sc-hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6E6B4"/><stop offset="1" stop-color="#A8D596"/></linearGradient>' +
      '<linearGradient id="sc-hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ACDA97"/><stop offset="1" stop-color="#8FC97D"/></linearGradient>' +
      '<linearGradient id="sc-hill3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#97CE83"/><stop offset="1" stop-color="#76B865"/></linearGradient>' +
      '<linearGradient id="sc-dome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6FF" stop-opacity=".38"/><stop offset="1" stop-color="#BFE6FF" stop-opacity=".04"/></linearGradient>' +
      '</defs>' +
      '<rect width="320" height="180" fill="url(#sc-sky)"/>' +
      // 해와 빛
      '<circle cx="262" cy="38" r="48" fill="url(#sc-sun)"/>' +
      '<circle cx="262" cy="38" r="15" fill="#FFE48F" stroke="#FFF6C8" stroke-width="3"/>' +
      // 구름 (천천히 흐름)
      '<g class="sc-cloud c1"><ellipse cx="62" cy="34" rx="24" ry="8" fill="#fff"/><ellipse cx="78" cy="28" rx="15" ry="10" fill="#fff"/><ellipse cx="50" cy="30" rx="11" ry="7" fill="#fff"/><path d="M40 37h46" stroke="#DCEEF7" stroke-width="2.4" stroke-linecap="round"/></g>' +
      '<g class="sc-cloud c2"><ellipse cx="178" cy="22" rx="18" ry="6" fill="#fff"/><ellipse cx="189" cy="18" rx="10" ry="7" fill="#fff"/><path d="M164 25h30" stroke="#DCEEF7" stroke-width="2" stroke-linecap="round"/></g>' +
      // 새
      '<g fill="none" stroke="#6F8796" stroke-width="1.1" stroke-linecap="round"><path d="M118 30q3-3 6 0q3-3 6 0"/><path d="M134 38q2-2 4 0q2-2 4 0"/></g>' +
      '<g transform="translate(0 -22)">' +
      // 먼 산
      '<path d="M0 104L26 88L48 97L80 72L108 92L132 82L160 96L192 70L222 92L250 80L280 95L304 78L320 86V128H0Z" fill="#C7D6EC"/>' +
      '<path d="M80 72L72 80L86 78ZM192 70L184 79L199 77ZM304 78L298 85L310 84Z" fill="#F4F8FD"/>' +
      // 뒤 언덕
      '<path d="M0 112Q60 92 130 104T260 97T320 101V180H0Z" fill="url(#sc-hill1)"/>' +
      // 보안 방패 돔
      '<path class="sc-dome" d="M66 110A94 60 0 0 1 254 110Z" fill="url(#sc-dome)" stroke="#8FCBF0" stroke-width="1.2" stroke-opacity=".7"/>' +
      '<path d="M84 110A76 46 0 0 1 236 110" fill="none" stroke="#BFE6FF" stroke-width=".9" stroke-dasharray="3 4" stroke-opacity=".8"/>' +
      '<g class="sc-spark" fill="#fff"><path d="M118 66l1.4 3.2 3.2 1.4-3.2 1.4-1.4 3.2-1.4-3.2-3.2-1.4 3.2-1.4z"/><path d="M204 60l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z"/></g>' +
      // 성벽과 문 + 깃발
      '<g><path d="M86 110V93h5v-4h5v4h5v-4h5v4h5v-4h5v4h5v-4h5v4h4v17z" fill="#E2A170" stroke="#A8673E" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M86 100h44M86 105h44M97 93v7M108 93v7M119 93v7M92 100v5M103 100v5M114 100v5M125 100v5" stroke="#B9774A" stroke-width=".8"/>' +
      '<path d="M103 110v-7a5 5 0 0 1 10 0v7z" fill="#6E4A33"/>' +
      '<path d="M96 89V78" stroke="#7B5A41" stroke-width="1.2"/><path class="sc-flag" d="M96 78h9l-2.5 2.8 2.5 2.8h-9z" fill="#F2907F"/></g>' +
      // 집들
      '<g><path d="M134 110v-9h12v9z" fill="#FFF3E0" stroke="#B99A7A" stroke-width="1"/><path d="M132 102l8-7 8 7z" fill="#E3786A"/><rect x="138" y="104" width="3.5" height="6" fill="#8B6A4F"/></g>' +
      '<g><path d="M236 110v-8h11v8z" fill="#FFF3E0" stroke="#B99A7A" stroke-width="1"/><path d="M234 103l7.5-6.5 7.5 6.5z" fill="#7FA7D9"/><rect x="241" y="105" width="3" height="5" fill="#8B6A4F"/></g>' +
      // 관제탑 + 깜빡이는 등
      '<g><path d="M158 110l3-30h8l3 30z" fill="#F4F1EA" stroke="#9AA3AE" stroke-width="1.2"/><path d="M159.6 96h10.8M160.6 88h8.8" stroke="#B5BDC7" stroke-width=".9"/>' +
      '<rect x="156" y="72" width="18" height="9" rx="2" fill="#5D7FA8" stroke="#3F5F86" stroke-width="1"/><rect x="158.5" y="74" width="13" height="4" rx="1" fill="#BFE6FF"/>' +
      '<path d="M165 72v-6" stroke="#7B8794" stroke-width="1.2"/><circle class="sc-beacon" cx="165" cy="65" r="2.4" fill="#FF7A6B"/></g>' +
      // 데이터 센터 (불빛 창)
      '<g><rect x="180" y="88" width="20" height="22" rx="2" fill="#3F4B5C" stroke="#2A3340" stroke-width="1.2"/>' +
      '<g fill="#9BE07F"><rect x="183" y="92" width="3" height="2"/><rect x="189" y="92" width="3" height="2"/><rect x="183" y="98" width="3" height="2"/><rect x="195" y="98" width="3" height="2"/><rect x="189" y="104" width="3" height="2"/></g>' +
      '<g fill="#FFE48F"><rect x="195" y="92" width="3" height="2"/><rect x="189" y="98" width="3" height="2"/><rect x="183" y="104" width="3" height="2"/></g></g>' +
      // 구름 항구: 컨테이너 + 크레인
      '<g><path d="M216 110V84" stroke="#E8A23A" stroke-width="2"/><path d="M216 84h16" stroke="#E8A23A" stroke-width="2"/><path d="M230 84v8" stroke="#7B8794" stroke-width=".8"/>' +
      '<rect x="206" y="101" width="10" height="9" fill="#5B8FD6" stroke="#3E6EB0" stroke-width=".8"/><rect x="217" y="101" width="10" height="9" fill="#F2994A" stroke="#C8762F" stroke-width=".8"/><rect x="212" y="93" width="10" height="8" fill="#7DBB73" stroke="#5E9A57" stroke-width=".8"/></g>' +
      '</g>' +
      // 가운데 언덕
      '<path d="M0 124Q70 106 150 119T320 114V180H0Z" fill="url(#sc-hill2)"/>' +
      // 나무들
      '<g><rect x="22" y="112" width="3" height="12" fill="#8A5A3B"/><circle cx="23.5" cy="108" r="9" fill="#6FB25A"/><circle cx="20" cy="105" r="4.5" fill="#86C670"/>' +
      '<rect x="38" y="118" width="3" height="10" fill="#8A5A3B"/><circle cx="39.5" cy="114" r="7" fill="#5FA34C"/>' +
      '<path d="M284 124l7-22 7 22z" fill="#4E9A5A"/><path d="M286 114l5-14 5 14z" fill="#62B06C"/><rect x="290" y="124" width="2.4" height="5" fill="#8A5A3B"/>' +
      '<rect x="302" y="116" width="3" height="11" fill="#8A5A3B"/><circle cx="303.5" cy="111" r="8" fill="#6FB25A"/><circle cx="300" cy="108" r="3.6" fill="#86C670"/></g>' +
      // 앞 언덕 + 울타리 + 꽃
      '<path d="M0 146Q80 130 160 141T320 136V180H0Z" fill="url(#sc-hill3)"/>' +
      '<g stroke="#C8A47A" stroke-width="1.6" stroke-linecap="round"><path d="M18 150v-10M32 147v-10M46 145v-10M60 144v-10M14 143l50-5M14 148l50-5"/>' +
      '<path d="M262 142v-10M276 143v-10M290 145v-10M304 147v-10M258 136l50 4M258 141l50 4"/></g>' +
      '<g><circle cx="84" cy="150" r="2" fill="#F8B7C0"/><circle cx="92" cy="154" r="1.8" fill="#fff"/><circle cx="76" cy="157" r="1.8" fill="#FFE48F"/><circle cx="232" cy="151" r="2" fill="#C9B8F0"/><circle cx="242" cy="156" r="1.8" fill="#F8B7C0"/><circle cx="224" cy="158" r="1.7" fill="#fff"/><circle cx="30" cy="164" r="1.8" fill="#FFE48F"/><circle cx="296" cy="164" r="1.8" fill="#F8B7C0"/></g>' +
      '<g fill="#5FA34C"><path d="M70 166q2-6 4 0zM250 168q2-6 4 0zM120 172q2-5 4 0zM200 172q2-5 4 0z"/></g>' +
      '</svg>',
    hackers:
      '<svg viewBox="0 0 140 110"><g fill="#0D1117" stroke="#5D6B7A" stroke-width="2">' +
      '<path d="M20 108V60a22 22 0 0 1 44 0v48z"/><path d="M70 108V48a26 26 0 0 1 52 0v60z"/></g>' +
      '<g fill="#2B3644"><ellipse cx="42" cy="64" rx="12" ry="8"/><ellipse cx="96" cy="56" rx="14" ry="9"/></g>' +
      '<g fill="#F2994A"><circle cx="38" cy="64" r="2.5"/><circle cx="46" cy="64" r="2.5"/><circle cx="91" cy="56" r="3"/><circle cx="101" cy="56" r="3"/></g></svg>'
  };

  // 방패 면과 손을 같은 SVG에 그려 지킴이가 움직일 때 함께 움직이게 한다.
  var RAID_SHIELD = '<path d="M24 3 5 10v13c0 12 8 21 19 27 11-6 19-15 19-27V10z" fill="#607D90" stroke="#D7E5ED" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M24 8 10 13v10c0 9 5 17 14 22 9-5 14-13 14-22V13z" fill="#526B7E" stroke="#354C5F" stroke-width="1.3"/>' +
    '<path d="M24 9 11 14v9c0 9 5 16 13 21z" fill="#7190A3" opacity=".48"/>' +
    '<path d="m16 25 5 5 11-11" fill="none" stroke="#FFF4DB" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>';

  ART.raidShield = '<svg viewBox="0 0 48 52">' + RAID_SHIELD + '</svg>';

  ART.raidLightning = '<svg viewBox="0 0 300 80" preserveAspectRatio="none">' +
    '<polyline class="bolt-main bolt-warning" points="253,40 226,26 229,42 207,35 209,49 191,44"/>' +
    '<g class="bolt-deflect"><polyline class="bolt-main" points="252,39 225,24 227,43 199,36 203,50 173,39 176,48 149,40"/>' +
    '<path class="bolt-fork" d="M149 40l8-16-10 3 2-15m0 28 4 17-11-3-7 17m14-31-11-7-6-13"/>' +
    '<path class="bolt-sparks" d="m143 44-12 4m28-1 13 8m-20-23 6-9m-22 14-8-5"/></g>' +
    '<g class="bolt-breach"><polyline class="bolt-main" points="254,39 229,22 226,42 201,34 204,49 170,37 174,47 142,40 130,52 107,40 87,48 68,38 61,50 42,43"/>' +
    '<path class="bolt-fork" d="M107 40l-9-17-12 7-7-12M68 38 53 24l-11 3-9-13m9 29-14 12 4 6-13 8"/>' +
    '<path class="bolt-sparks" d="M42 43l-19-3m18 8-12 9m14-19-7-15m13 24 10 11"/></g></svg>';

  // 홈과 게임 화면에 쓰는 성장 단계별 집. 크기 이외에 외관도 단계마다 달라진다.
  var ESTATE_MARK = '<path d="M0-5-4-3v4q0 3 4 5 4-2 4-5v-4z" fill="#607D90" stroke="#E8F3F7" stroke-width="1"/>' +
    '<path d="m-1.8 0 1.3 1.3 2.4-2.4" fill="none" stroke="#fff" stroke-width=".8" stroke-linecap="round"/>';
  function estate(body) {
    return '<svg viewBox="0 0 164 145">' +
      '<ellipse cx="82" cy="135" rx="75" ry="7" fill="#54775B" opacity=".25"/>' +
      '<g stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>';
  }

  ART.estate1 = estate(
    '<path d="M31 77h99v56H31z" fill="#FFF0D3" stroke="#BB946D" stroke-width="2"/>' +
    '<path d="M23 80 80 39l58 41z" fill="#CF835B" stroke="#985C43" stroke-width="2.5"/>' +
    '<path d="M42 93h22v21H42z" fill="#A4D4EC" stroke="#688FA7" stroke-width="2"/><path d="M53 93v21M42 104h22" stroke="#EAF8FF"/>' +
    '<path d="M87 133v-31a7 7 0 0 1 7-7h13a7 7 0 0 1 7 7v31z" fill="#A66B47" stroke="#815234" stroke-width="2"/>' +
    '<g transform="translate(100 106) scale(1.25)">' + ESTATE_MARK + '</g>');

  ART.estate2 = estate(
    '<path d="M17 94h130v40H17zM39 67h86v67H39z" fill="#FFF0D5" stroke="#C29772" stroke-width="2"/>' +
    '<path d="M11 94l24-19h94l24 19zM31 68l51-40 51 40z" fill="#C97D59" stroke="#9B6048" stroke-width="2.5"/>' +
    '<path d="M28 104h13v16H28zM122 104h13v16h-13zM72 61a10 10 0 0 1 20 0v15H72z" fill="#A6D8EF" stroke="#6D9CB3" stroke-width="2"/>' +
    '<path d="M67 133v-27h30v27z" fill="#9C684B" stroke="#7E5137" stroke-width="2"/>' +
    '<path d="M58 105 82 89l24 16z" fill="#DD9A70" stroke="#A76B4B" stroke-width="2"/>' +
    '<path d="M82 105v6" stroke="#6F5343" stroke-width="2"/><circle cx="82" cy="114" r="3" fill="#FFE697"/>');

  ART.estate3 = estate(
    '<path d="M23 54h118v79H23z" fill="#FAE9CB" stroke="#C59F79" stroke-width="2"/>' +
    '<path d="M16 54h132l-14-17H30zM50 54l32-27 32 27z" fill="#CB805B" stroke="#9C6148" stroke-width="2"/>' +
    '<path d="M119 37V15m-5 2h10" stroke="#607E87" stroke-width="2"/><circle cx="119" cy="14" r="2.5" fill="#88C6DB"/>' +
    '<path d="M38 63h15v14H38zM62 63h15v14H62zM87 63h15v14H87zM111 63h15v14h-15zM38 86h15v14H38zM111 86h15v14h-15z" fill="#9ED0E9" stroke="#6E99AE" stroke-width="1.7"/>' +
    '<path d="M64 132v-27h36v27z" fill="#9A674A"/><path d="M54 107l28-19 28 19z" fill="#FFF1D6" stroke="#B6805C" stroke-width="2"/>' +
    '<path d="M57 134v-17h50v17M65 117v17M73 117v17M82 117v17M91 117v17M99 117v17M57 128h50" fill="none" stroke="#526674" stroke-width="2"/>');

  ART.estate4 = estate(
    '<path d="M15 77h134v56H15zM35 51h94v82H35z" fill="#D6EDDE" stroke="#729A8B" stroke-width="2"/>' +
    '<path d="M30 54 82 25l52 29z" fill="#94C7B2" stroke="#5A9180" stroke-width="2.5"/>' +
    '<path d="M52 55 82 36l30 19v60H52zM23 86h19v26H23zM122 86h19v26h-19z" fill="#8BCDE6" stroke="#548FA8" stroke-width="2"/>' +
    '<path d="M82 39v75M52 68h60M52 85h60M52 101h60" stroke="#BFE8F3" stroke-width="1.3"/>' +
    '<path d="M19 57h29l7-12H26zM117 57h29l-7-12h-29z" fill="#517C9C" stroke="#E3F2F7" stroke-width="1.5"/>' +
    '<path d="M25 51h26m-15-5-6 10m15-10-6 10m75-5h28m-22-5 6 10m4-10 6 10" stroke="#A9D6EA"/>' +
    '<path d="M54 133v-19h56v19z" fill="#5B9BB5" stroke="#456D86" stroke-width="2"/><path d="M45 114 82 97l37 17z" fill="#E7F2D9" stroke="#71998A" stroke-width="2"/>' +
    '<circle cx="76" cy="109" r="2" fill="#68AD7B"/><circle cx="82" cy="109" r="2" fill="#E6BC5F"/><circle cx="88" cy="109" r="2" fill="#729FCC"/>');

  ART.estate5 = estate(
    '<path d="M14 65h29v68H14zM121 65h29v68h-29zM40 38h84v95H40z" fill="#FFF0D2" stroke="#BF9D74" stroke-width="2"/>' +
    '<path d="M9 66l20-24 20 24zM115 66l20-24 20 24z" fill="#6EA3A5" stroke="#477E80" stroke-width="2.5"/>' +
    '<path d="M34 41 82 10l48 31z" fill="#76A990" stroke="#4F806C" stroke-width="2.5"/>' +
    '<path d="M82 12V5" stroke="#B58A4D" stroke-width="2"/><circle cx="82" cy="4" r="2.5" fill="#FFD887"/>' +
    '<path d="M22 75h12v36H22zM130 75h12v36h-12zM51 49h14v17H51zM75 49h14v17H75zM99 49h14v17H99zM51 74h14v15H51zM99 74h14v15H99z" fill="#98CEEA" stroke="#648DA6" stroke-width="1.7"/>' +
    '<path d="M42 93h80M15 115h28m78 0h29" stroke="#D2AF83" stroke-width="2"/>' +
    '<path d="M60 133v-17a22 22 0 0 1 44 0v17z" fill="#75B1CB" stroke="#527E99" stroke-width="2.5"/><path d="M49 107 82 89l33 18z" fill="#D68D66" stroke="#9D6C52" stroke-width="2"/>' +
    '<g transform="translate(82 100) scale(1.4)">' + ESTATE_MARK + '</g>');

  function heldShield(key) {
    var grip = key === 'cat' ? ['#F5B774', '#FFF3DF', 76] : key === 'lock' ? ['#AE9AE6', '#D6C8FF', 80] : ['#6AB54C', '#A8DC8B', 78];
    return '<g data-gear="raid-shield" transform="translate(37 ' + grip[2] + ') scale(.94 .77)">' + RAID_SHIELD +
      '<ellipse cx="5" cy="26" rx="6" ry="8" fill="' + grip[0] + '"/><ellipse cx="43" cy="26" rx="6" ry="8" fill="' + grip[0] + '"/>' +
      '<ellipse cx="6" cy="25" rx="3.5" ry="5" fill="' + grip[1] + '"/><ellipse cx="42" cy="25" rx="3.5" ry="5" fill="' + grip[1] + '"/></g>';
  }

  function art(name, cls) {
    var tpl = document.createElement('template');
    tpl.innerHTML = ART[name];   // 고정 문자열만 들어간다
    var node = tpl.content.firstChild;
    if (cls) node.setAttribute('class', cls);
    node.setAttribute('aria-hidden', 'true');
    node.setAttribute('data-art', name);   // 그림별로 크기·여백을 맞추기 위한 표시
    return node;
  }

  /* ---------- 지킴이 캐릭터 (기분: happy | sad) ---------- */
  var CHARACTERS = [
    { key: 'guard', name: '동글 방범대원', desc: '방패 배지 모자를 쓴 동네 지킴이' },
    { key: 'cat', name: '고양이 보안관', desc: '수상한 낌새를 먼저 알아채요' },
    { key: 'lock', name: '자물쇠 잠금이', desc: '마을 문단속 담당' }
  ];

  function face(cx, cy, mood) {
    var mouth = mood === 'sad'
      ? '<path d="M' + (cx - 7) + ' ' + (cy + 12) + 'q7 -6 14 0" fill="none" stroke="#2F3B2A" stroke-width="3" stroke-linecap="round"/>'
      : '<path d="M' + (cx - 7) + ' ' + (cy + 8) + 'q7 7 14 0" fill="none" stroke="#2F3B2A" stroke-width="3" stroke-linecap="round"/>';
    var tear = mood === 'sad' ? '<path d="M' + (cx + 18) + ' ' + (cy + 4) + 'q-4 7 0 9q4 -2 0 -9z" fill="#7FB3E6"/>' : '';
    return '<circle cx="' + (cx - 11) + '" cy="' + cy + '" r="5.5" fill="#2F3B2A"/><circle cx="' + (cx + 11) + '" cy="' + cy + '" r="5.5" fill="#2F3B2A"/>' +
      '<circle cx="' + (cx - 9.5) + '" cy="' + (cy - 2) + '" r="2" fill="#fff"/><circle cx="' + (cx + 12.5) + '" cy="' + (cy - 2) + '" r="2" fill="#fff"/>' +
      '<ellipse cx="' + (cx - 20) + '" cy="' + (cy + 8) + '" rx="6" ry="3.5" fill="#E8A58A"/><ellipse cx="' + (cx + 20) + '" cy="' + (cy + 8) + '" rx="6" ry="3.5" fill="#E8A58A"/>' +
      mouth + tear;
  }

  function characterSvg(key, mood) {
    var shadow = '<ellipse cx="60" cy="112" rx="34" ry="5" fill="#000" fill-opacity=".12"/>';
    if (key === 'cat') {
      // 고양이 보안관: 동그란 큰 머리 · 반짝이는 큰 눈 · ω 입 · 민트 방울 목걸이
      var catEyes = mood === 'sad'
        ? '<path d="M38 52q7 5 14 0M68 52q7 5 14 0" fill="none" stroke="#3A2C24" stroke-width="3.2" stroke-linecap="round"/><path d="M86 56q-3 6 0 8q3-2 0-8z" fill="#7FB3E6"/>'
        : '<ellipse cx="45" cy="51" rx="7" ry="8" fill="#3A2C24"/><ellipse cx="75" cy="51" rx="7" ry="8" fill="#3A2C24"/>' +
          '<circle cx="47.5" cy="47.5" r="2.8" fill="#fff"/><circle cx="77.5" cy="47.5" r="2.8" fill="#fff"/><circle cx="43" cy="54.5" r="1.3" fill="#fff"/><circle cx="73" cy="54.5" r="1.3" fill="#fff"/>';
      var catMouth = mood === 'sad'
        ? '<path d="M54 68q6-4 12 0" fill="none" stroke="#3A2C24" stroke-width="2.6" stroke-linecap="round"/>'
        : '<path d="M53 63q3.5 4 7 0q3.5 4 7 0" fill="none" stroke="#3A2C24" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
      return '<svg viewBox="0 0 120 120">' + shadow +
        '<path d="M92 100q20-2 14-22q-2-6-7-4" fill="none" stroke="#F2B06B" stroke-width="9" stroke-linecap="round"/><path d="M101 86l5-2M103 94l5 0" stroke="#E39554" stroke-width="2.4" stroke-linecap="round"/>' +
        '<ellipse cx="60" cy="94" rx="26" ry="18" fill="#F5B774"/><ellipse cx="60" cy="98" rx="14" ry="11" fill="#FFF3DF"/>' +
        '<path d="M22 46Q18 14 30 10q8-1 22 22zM98 46q4-32-8-36q-8-1-22 22z" fill="#F5B774"/><path d="M28 36q-2-16 4-19q5 0 12 12zM92 36q2-16-4-19q-5 0-12 12z" fill="#F7A9B4"/>' +
        '<ellipse cx="60" cy="52" rx="40" ry="34" fill="#F5B774"/>' +
        '<path d="M52 22q1 6 0 9M60 20v10M68 22q-1 6 0 9" fill="none" stroke="#E39554" stroke-width="3" stroke-linecap="round"/>' +
        '<ellipse cx="60" cy="64" rx="13" ry="9" fill="#FFF3DF"/>' +
        '<path d="M57.5 60.5h5q-.5 3-2.5 3.6q-2-.6-2.5-3.6z" fill="#F58C9B"/>' +
        catEyes + catMouth +
        '<ellipse cx="33" cy="63" rx="7" ry="4" fill="#F7A0A8" fill-opacity=".75"/><ellipse cx="87" cy="63" rx="7" ry="4" fill="#F7A0A8" fill-opacity=".75"/>' +
        '<path d="M20 60l11 1M21 67l10-2M100 60l-11 1M99 67l-10-2" stroke="#E39554" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M38 80q22 9 44 0" fill="none" stroke="#8FD3C1" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="60" cy="86" r="5" fill="#F5C64C" stroke="#D9A93A" stroke-width="1.5"/><path d="M57.5 86.5h5" stroke="#B5852A" stroke-width="1.2"/>' +
        '<path d="M60 92l-8 3v5c0 4 3.6 7 8 9 4.4-2 8-5 8-9v-5z" fill="#5BA845"/><path d="m56 100 3 3 5-5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<ellipse cx="47" cy="110" rx="9" ry="5" fill="#FFF3DF"/><ellipse cx="73" cy="110" rx="9" ry="5" fill="#FFF3DF"/>' +
        '<path d="M44 109v3M47 108.5v3.5M50 109v3M70 109v3M73 108.5v3.5M76 109v3" stroke="#E8CFAE" stroke-width="1.2" stroke-linecap="round"/></svg>';
    }
    if (key === 'lock') {
      // 자물쇠 잠금이: 두 톤 라벤더 몸 · 진주빛 고리 · 금색 하트 열쇠 구멍 · 별 스티커
      return '<svg viewBox="0 0 120 120">' + shadow +
        '<path d="M36 52V37a24 24 0 0 1 48 0v15" fill="none" stroke="#CFCBE3" stroke-width="12"/>' +
        '<path d="M41 33a19 19 0 0 1 13-12" fill="none" stroke="#F4F2FB" stroke-width="4" stroke-linecap="round"/>' +
        '<ellipse cx="44" cy="108" rx="11" ry="6" fill="#9C88DB"/><ellipse cx="76" cy="108" rx="11" ry="6" fill="#9C88DB"/>' +
        '<rect x="19" y="47" width="82" height="61" rx="20" fill="#C4B2F2"/>' +
        '<path d="M19 84h82v4a20 20 0 0 1-20 20H39a20 20 0 0 1-20-20z" fill="#AE9AE6"/>' +
        '<path d="M28 56q8-5 18-4" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M88 55l1.6 3.4 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#FFF3B8" stroke="#E8C25A" stroke-width=".8"/>' +
        face(60, 68, mood) +
        '<path d="M60 99c-1.2-1-6-4-6-7.4a3.3 3.3 0 0 1 6-1.9a3.3 3.3 0 0 1 6 1.9c0 3.4-4.8 6.4-6 7.4z" fill="#F5C64C" stroke="#D9A93A" stroke-width="1.2"/>' +
        '<path d="M60 92.5v3.5" stroke="#B5852A" stroke-width="1.6" stroke-linecap="round"/></svg>';
    }
    // guard: 동글 방범대원
    return '<svg viewBox="0 0 120 120">' + shadow +
      '<ellipse cx="18" cy="72" rx="8" ry="12" fill="#6AB54C"/><ellipse cx="102" cy="72" rx="8" ry="12" fill="#6AB54C"/>' +
      '<ellipse cx="44" cy="108" rx="12" ry="6" fill="#4E9A3A"/><ellipse cx="76" cy="108" rx="12" ry="6" fill="#4E9A3A"/>' +
      '<circle cx="60" cy="68" r="42" fill="#7BC35A"/><ellipse cx="60" cy="84" rx="26" ry="22" fill="#B8E39E"/>' +
      '<path d="M22 40q38-38 76 0z" fill="#2E4A6E"/><path d="M14 42h92q-2 7-10 7H24q-8 0-10-7z" fill="#22385A"/>' +
      '<path d="M60 12l-9 4v7c0 5 4 9 9 11 5-2 9-6 9-11v-7z" fill="#F2C14E"/>' +
      face(60, 62, mood) + '</svg>';
  }

  function character(key, mood, cls, armed) {
    var tpl = document.createElement('template');
    var crying = mood === 'crying';
    var svg = characterSvg(key, crying ? 'sad' : mood || 'happy');
    if (crying) {
      var eyesY = key === 'cat' ? 52 : key === 'lock' ? 68 : 62;
      var tears = '<g class="guardian-tears" fill="#B7E8FF" stroke="#71B5E1" stroke-width="1.2" transform="translate(0 ' + eyesY + ')">' +
        '<path d="M42 5q-2 7-6 11c-3 5 0 10 5 10s8-4 6-9c-2-5-4-8-5-12z"/>' +
        '<path d="M78 7q2 7 6 11c3 5 0 10-5 10s-8-4-6-9c2-5 4-8 5-12z"/></g>';
      svg = svg.replace('</svg>', tears + '</svg>');
    }
    tpl.innerHTML = armed ? svg.replace('</svg>', heldShield(key) + '</svg>') : svg;
    var node = tpl.content.firstChild;
    if (cls) node.setAttribute('class', cls);
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function characterInfo(key) {
    for (var i = 0; i < CHARACTERS.length; i++) if (CHARACTERS[i].key === key) return CHARACTERS[i];
    return CHARACTERS[0];
  }

  var toastTimer = null;
  function toast(message) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var t = h('div', { class: 'toast', role: 'status' }, message);
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 2200);
  }

  window.UI = { h: h, art: art, toast: toast, CHARACTERS: CHARACTERS, character: character, characterInfo: characterInfo };
})();
