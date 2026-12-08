/* =========================================================
   뮤지컬 관람 보조 앱 — 화면 전환·인터랙션 (의존성 없음)
   라우트: #/home  #/qr  #/my  #/view/1  #/view/2
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const device = $('#device');
  const screens = $$('.screen');

  /* ---------------- 상태 (관람 설정은 localStorage에 저장) ---------------- */
  const STORAGE_KEY = 'ppallae-viewer-settings';
  const defaults = { caption: true, vibration: false, vibrationLevel: 70, brightness: 40, captionSize: 2, background: true };
  const settings = (() => {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; }
    catch { return { ...defaults }; }
  })();
  const saveSettings = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* 저장 불가 환경 무시 */ } };

  let previousRoute = null;
  let currentRoute = null;

  /* ---------------- 장면 데이터 (4_공연관람_1·2) ---------------- */
  const scenes = {
    1: {
      title: '1막 11장면 – 서울살이 몇 핸가요?',
      mood: '외로움 · 공허함',
      chip: '차분하고 쓸쓸한 분위기가 이어집니다.',
      chipWidth: '206px',
      infoLeft: 'calc(50% + 3px)',
      speaker: '(솔롱고)',
      line: '"서울에 온 지도 벌써 몇 년이 지났네요"',
      captionLeft: 'calc(50% + 3px)',
      captionBottom: '30px',
      vibrate: [60, 120, 60],
    },
    2: {
      title: '2막 16장면 – 슬플 땐 빨래를 해',
      mood: '희망 · 용기',
      chip: '힘든 하루를 보낸 나영에게 이웃들이 따뜻한 위로를 건넵니다.',
      chipWidth: 'auto',
      infoLeft: 'calc(56.25% - 41.75px)',
      speaker: '(나영)',
      line: '"난 지치지 않을 거야!"',
      captionLeft: 'calc(50% + 4.95px)',
      captionBottom: '29px',
      vibrate: [120, 60, 120, 60, 200],
    },
  };
  // 관람 순서: 2장면(희망·용기)으로 들어와서, 옆으로 넘기면 1장면(외로움·공허함)
  const sceneOrder = [2, 1];
  let currentScene = sceneOrder[0];

  /* ---------------- 디바이스 배율·회전 ---------------- */
  function fitDevice() {
    const landscape = device.dataset.orientation === 'landscape';
    const w = landscape ? 844 : 390;
    const h = landscape ? 390 : 844;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // 세로로 든 휴대폰에서 가로 화면(관람)을 열면 90도 돌려서 꽉 차게 보여 줌
    const rotate = landscape && vh > vw && vw < 700;
    const scale = rotate ? Math.min(vh / w, vw / h) : Math.min(vw / w, vh / h);
    const s = Math.min(scale, 1.2);
    device.style.transform = `${rotate ? 'rotate(90deg) ' : ''}scale(${s})`;
  }
  window.addEventListener('resize', fitDevice);

  /* ---------------- 라우터 ---------------- */
  function parseRoute() {
    const hash = location.hash.replace(/^#\/?/, '');
    const [name, arg] = hash.split('/');
    if (name === 'view') return { name: 'view', scene: arg === '1' ? 1 : 2, openSettings: hash.split('/')[2] === 'settings' };
    if (['home', 'qr', 'my', 'mypage'].includes(name)) return { name };
    return { name: 'home' };
  }

  function render() {
    const route = parseRoute();
    if (currentRoute && currentRoute.name !== route.name) previousRoute = currentRoute;
    currentRoute = route;

    device.dataset.orientation = route.name === 'view' ? 'landscape' : 'portrait';
    device.dataset.nav = ['home', 'my', 'mypage'].includes(route.name) ? 'on' : 'off';
    $('#app-nav').toggleAttribute('inert', device.dataset.nav !== 'on');
    screens.forEach((el) => {
      const active = el.dataset.route === route.name;
      el.classList.toggle('is-active', active);
      el.toggleAttribute('inert', !active);
      el.setAttribute('aria-hidden', String(!active));
    });
    $$('[data-nav]').forEach((nav) => {
      $$('[data-nav-item]', nav).forEach((item) => {
        if (item.dataset.navItem === route.name) item.setAttribute('aria-current', 'page');
        else item.removeAttribute('aria-current');
      });
    });

    if (route.name === 'qr') startScan();
    if (route.name === 'view') {
      closeSettings(true);
      setScene(route.scene, false);
      // 마이페이지 "관람 기본 설정" 항목에서 들어오면 설정 패널을 바로 엶
      if (route.openSettings) { history.replaceState(null, '', `#/view/${route.scene}`); openSettings(); }
    }
    if (route.name === 'my') $('#screen-my .screen__scroll').scrollTop = 0;
    if (route.name === 'mypage') { updatePrefs(); $('#screen-mypage .screen__scroll').scrollTop = 0; }

    const titles = { home: '홈', qr: 'QR코드 스캔', my: '나의 공연', mypage: '마이페이지', view: '공연 관람' };
    document.title = `${titles[route.name]} — 공연을 새로운 감각으로`;
    fitDevice();
  }
  window.addEventListener('hashchange', render);

  // 뒤로 가기: data-back="home"이면 항상 홈(QR스캔), 그 외에는 직전 화면 → 없으면 홈
  $$('[data-back]').forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.back === 'home') {
      clearTimeout(scanTimer);
      location.hash = '#/home';
    } else if (previousRoute && previousRoute.name !== currentRoute.name) {
      location.hash = previousRoute.name === 'view' ? `#/view/${previousRoute.scene}` : `#/${previousRoute.name}`;
    } else {
      location.hash = '#/home';
    }
  }));

  /* ---------------- 하단 내비 생성 ---------------- */
  const navTpl = $('#tpl-nav');
  $$('[data-nav]').forEach((nav) => nav.appendChild(navTpl.content.cloneNode(true)));

  /* ---------------- 1_홈: 포스터 캐러셀 + 페이지네이션 ---------------- */
  const carousel = $('#carousel');
  const posters = $$('.poster-card', carousel);
  const pagination = $('#pagination');
  const STEP = 122 + 14; // 카드 폭 + 간격
  posters.forEach((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'pagination__dot';
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-label', `${i + 1}번째 포스터`);
    dot.addEventListener('click', () => carousel.scrollTo({ left: i * STEP, behavior: 'smooth' }));
    pagination.appendChild(dot);
  });
  const dots = $$('.pagination__dot', pagination);
  function updateDots() {
    const idx = Math.max(0, Math.min(posters.length - 1, Math.round(carousel.scrollLeft / STEP)));
    dots.forEach((d, i) => { d.setAttribute('aria-current', String(i === idx)); d.setAttribute('aria-selected', String(i === idx)); });
  }
  carousel.addEventListener('scroll', () => requestAnimationFrame(updateDots), { passive: true });
  carousel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      carousel.scrollBy({ left: e.key === 'ArrowRight' ? STEP : -STEP, behavior: 'smooth' });
    }
  });
  // 가로 휠·트랙패드: 한 번의 동작(연속 입력이 300ms 멈출 때까지)에 한 장씩
  (() => {
    let locked = false; let unlockTimer = null;
    carousel.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // 세로 휠은 건드리지 않음
      e.preventDefault();
      clearTimeout(unlockTimer);
      unlockTimer = setTimeout(() => { locked = false; }, 300);
      if (locked || Math.abs(e.deltaX) < 4) return;
      locked = true;
      const idx = Math.max(0, Math.min(posters.length - 1, Math.round(carousel.scrollLeft / STEP) + Math.sign(e.deltaX)));
      carousel.scrollTo({ left: idx * STEP, behavior: 'smooth' });
    }, { passive: false });
  })();

  // 마우스 드래그로도 넘기기 (데스크톱) — 드래그 거리와 상관없이 한 장씩
  (() => {
    let startX = 0; let startLeft = 0; let startIdx = 0; let dragging = false; let moved = false;
    carousel.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      dragging = true; moved = false; startX = e.clientX; startLeft = carousel.scrollLeft;
      startIdx = Math.round(startLeft / STEP);
      carousel.setPointerCapture(e.pointerId);
    });
    carousel.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 3) { moved = true; carousel.classList.add('is-dragging'); }
      const min = Math.max(0, (startIdx - 1) * STEP);
      const max = Math.min((posters.length - 1) * STEP, (startIdx + 1) * STEP);
      carousel.scrollLeft = Math.max(min, Math.min(max, startLeft - dx / currentScale()));
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      carousel.classList.remove('is-dragging');
      if (moved) {
        const dx = carousel.scrollLeft - startLeft;
        const dir = Math.abs(dx) > 20 ? Math.sign(dx) : 0; // 20px 넘게 끌면 끈 방향으로 1장
        const idx = Math.max(0, Math.min(posters.length - 1, startIdx + dir));
        carousel.scrollTo({ left: idx * STEP, behavior: 'smooth' });
      }
    };
    carousel.addEventListener('pointerup', end);
    carousel.addEventListener('pointercancel', end);
  })();
  function currentScale() {
    const m = /scale\(([\d.]+)\)/.exec(device.style.transform || '');
    return m ? parseFloat(m[1]) : 1;
  }

  /* ---------------- 2_QR스캔: 인식 → 등록 완료 시트 ---------------- */
  const qrScreen = $('#screen-qr');
  let scanTimer = null;
  function startScan() {
    clearTimeout(scanTimer);
    qrScreen.classList.remove('is-registered');
    scanTimer = setTimeout(completeScan, 1600); // 데모: 카메라 대신 1.6초 후 인식 완료
  }
  function completeScan() {
    clearTimeout(scanTimer);
    qrScreen.classList.add('is-registered');
    if (settings.vibration && navigator.vibrate) navigator.vibrate(40);
  }
  $('#qr-box').addEventListener('click', completeScan);

  /* ---------------- 4_공연관람: 장면 전환 ---------------- */
  const viewScreen = $('#screen-view');
  const stage = $('#view-stage');
  function setScene(n, updateHash = true) {
    const scene = scenes[n];
    if (!scene) return;
    currentScene = n;
    $$('[data-scene-layer]').forEach((layer) => layer.classList.toggle('is-active', Number(layer.dataset.sceneLayer) === n));
    $('#scene-title').textContent = scene.title;
    $('#scene-mood').textContent = scene.mood;
    const chip = $('#scene-chip');
    chip.textContent = scene.chip;
    chip.style.width = scene.chipWidth;
    $('#scene-info').style.left = scene.infoLeft;
    $('#caption-speaker').textContent = scene.speaker;
    $('#caption-line').textContent = scene.line;
    const caption = $('#view-caption');
    caption.style.left = scene.captionLeft;
    caption.style.bottom = scene.captionBottom;
    if (updateHash && location.hash !== `#/view/${n}`) history.replaceState(null, '', `#/view/${n}`);
    pulse(scene.vibrate);
  }
  // dir = 1: 다음 장면(왼쪽으로 밀기·→ 키), -1: 이전 장면(오른쪽으로 밀기·← 키)
  const nextScene = (dir) => {
    const n = sceneOrder[sceneOrder.indexOf(currentScene) + dir];
    if (n) setScene(n);
  };

  // 진동: 진동 세기(%)에 비례해 패턴 길이를 조절. 지원하지 않는 기기(데스크톱·iOS)에서는 무시됨
  function pulse(pattern) {
    if (!settings.vibration || !navigator.vibrate) return;
    const k = 0.3 + (settings.vibrationLevel / 100) * 0.9;
    navigator.vibrate(pattern.map((v, i) => (i % 2 === 0 ? Math.round(v * k) : v)));
  }

  // 키보드 ← → / 스와이프로 장면 이동, Esc로 설정 닫기
  document.addEventListener('keydown', (e) => {
    if (currentRoute?.name !== 'view') return;
    if (e.key === 'Escape' && viewScreen.classList.contains('is-settings')) { closeSettings(); return; }
    if (viewScreen.classList.contains('is-settings')) return;
    if (e.key === 'ArrowRight') nextScene(1);
    if (e.key === 'ArrowLeft') nextScene(-1);
  });
  (() => {
    let sx = 0; let sy = 0; let tracking = false;
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      tracking = true; sx = e.clientX; sy = e.clientY;
    });
    stage.addEventListener('pointerup', (e) => {
      if (!tracking) return;
      tracking = false;
      // 회전 표시 중이면 축이 바뀜
      const rotated = /rotate\(90deg\)/.test(device.style.transform);
      const dx = rotated ? e.clientY - sy : e.clientX - sx;
      const dy = rotated ? sx - e.clientX : e.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) nextScene(dx < 0 ? 1 : -1);
    });
  })();

  /* ---------------- 자막·진동 버튼 + 빠른 토글 ---------------- */
  const btnCaption = $('#btn-caption');
  const btnVibration = $('#btn-vibration');
  const toggleCaption = $('#toggle-caption');
  const toggleVibration = $('#toggle-vibration');

  function applyToggles() {
    viewScreen.classList.toggle('is-caption-off', !settings.caption);
    viewScreen.classList.toggle('is-bg-off', !settings.background);
    const bg = $('#toggle-background');
    bg.setAttribute('aria-checked', String(settings.background));
    $('.toggle__label', bg).textContent = settings.background ? 'ON' : 'OFF';
    btnCaption.setAttribute('aria-pressed', String(settings.caption));
    btnVibration.setAttribute('aria-pressed', String(settings.vibration));
    [[toggleCaption, settings.caption], [toggleVibration, settings.vibration]].forEach(([el, on]) => {
      el.setAttribute('aria-checked', String(on));
      $('.toggle__label', el).textContent = on ? 'ON' : 'OFF';
    });
  }
  const setCaption = (on) => { settings.caption = on; applyToggles(); saveSettings(); };
  const setVibration = (on) => {
    settings.vibration = on; applyToggles(); saveSettings();
    if (on) pulse([80]);
  };
  $('#toggle-background').addEventListener('click', () => { settings.background = !settings.background; applyToggles(); saveSettings(); });
  btnCaption.addEventListener('click', () => setCaption(!settings.caption));
  toggleCaption.addEventListener('click', () => setCaption(!settings.caption));
  btnVibration.addEventListener('click', () => setVibration(!settings.vibration));
  toggleVibration.addEventListener('click', () => setVibration(!settings.vibration));

  /* ---------------- 5_상세 관람 설정 패널 ---------------- */
  const btnSettings = $('#btn-settings');
  function openSettings() {
    viewScreen.classList.add('is-settings');
    btnSettings.setAttribute('aria-expanded', 'true');
    stage.setAttribute('inert', '');
    setTimeout(() => toggleCaption.focus({ preventScroll: true }), 50);
  }
  function closeSettings(silent = false) {
    if (!viewScreen.classList.contains('is-settings')) return;
    viewScreen.classList.remove('is-settings');
    btnSettings.setAttribute('aria-expanded', 'false');
    stage.removeAttribute('inert');
    if (!silent) btnSettings.focus({ preventScroll: true });
  }
  btnSettings.addEventListener('click', openSettings);
  $$('[data-close-settings]').forEach((el) => el.addEventListener('click', () => closeSettings()));

  /* ---------------- 설정 막대 3개 (드래그·클릭·키보드) ---------------- */
  // 채움 폭은 시안 값(70%→218px, 40%→142px)을 지나도록 구간별 선형 보간
  const PERCENT_POINTS = [[0, 24], [40, 142], [70, 218], [100, 276]];
  const CAPTION_STEPS = [
    { label: '작게', fill: 76 },
    { label: '보통', fill: 134 },
    { label: '크게', fill: 192 },
  ];
  const lerpMap = (x, pts, from, to) => {
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1]; const b = pts[i];
      if (x <= b[from] || i === pts.length - 1) {
        const t = (x - a[from]) / (b[from] - a[from]);
        return a[to] + Math.max(0, Math.min(1, t)) * (b[to] - a[to]);
      }
    }
    return pts[pts.length - 1][to];
  };
  const percentToFill = (v) => lerpMap(v, PERCENT_POINTS, 0, 1);
  const fillToPercent = (px) => Math.round(lerpMap(px, PERCENT_POINTS, 1, 0));

  function renderSlider(el) {
    const key = el.dataset.slider;
    const fill = $('.setting-slider__fill', el);
    const valueEl = $('[data-value]', el);
    if (key === 'captionSize') {
      const step = CAPTION_STEPS[settings.captionSize];
      fill.style.width = `${step.fill}px`;
      valueEl.textContent = step.label;
      const prev = CAPTION_STEPS[settings.captionSize - 1];
      $('[data-step]', el).textContent = prev ? prev.label : '';
      el.setAttribute('aria-valuenow', String(settings.captionSize));
      el.setAttribute('aria-valuetext', step.label);
      viewScreen.dataset.captionSize = step.label;
    } else {
      const v = settings[key];
      fill.style.width = `${percentToFill(v)}px`;
      valueEl.textContent = `${v}%`;
      el.setAttribute('aria-valuenow', String(v));
      el.setAttribute('aria-valuetext', `${v}%`);
    }
    if (key === 'brightness') {
      // 40%(시안 기본값) = 원래 밝기. 0% → 0.6배, 100% → 1.6배
      stage.style.setProperty('--scene-brightness', String(0.6 + settings.brightness / 100));
      $$('[data-scene-layer]').forEach((l) => { l.style.filter = `brightness(${0.6 + settings.brightness / 100})`; });
    }
    updatePrefs();
  }

  // 마이페이지 "관람 기본 설정"에 현재 값 표시 (관람 화면 설정과 같은 값을 공유)
  function updatePrefs() {
    $$('[data-pref]').forEach((el) => {
      const key = el.dataset.pref;
      el.textContent = key === 'captionSize' ? CAPTION_STEPS[settings.captionSize].label : `${settings[key]}%`;
    });
  }

  function setFromPointer(el, clientX, clientY) {
    const rect = el.getBoundingClientRect();
    const rotated = /rotate\(90deg\)/.test(device.style.transform);
    const s = currentScale();
    // 화면 좌표 → 막대 안의 x(px, 디자인 단위)
    const x = rotated ? (clientY - rect.top) / s : (clientX - rect.left) / s;
    const key = el.dataset.slider;
    if (key === 'captionSize') {
      let best = 0;
      CAPTION_STEPS.forEach((st, i) => { if (Math.abs(st.fill - x) < Math.abs(CAPTION_STEPS[best].fill - x)) best = i; });
      settings.captionSize = best;
    } else {
      settings[key] = Math.max(0, Math.min(100, fillToPercent(Math.max(24, Math.min(276, x)))));
    }
    renderSlider(el);
  }

  $$('.setting-slider').forEach((el) => {
    renderSlider(el);
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      el.classList.add('is-dragging');
      setFromPointer(el, e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => {
      if (!el.classList.contains('is-dragging')) return;
      setFromPointer(el, e.clientX, e.clientY);
    });
    const end = () => {
      if (!el.classList.contains('is-dragging')) return;
      el.classList.remove('is-dragging');
      saveSettings();
      if (el.dataset.slider === 'vibrationLevel') pulse([120]);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => {
      const key = el.dataset.slider;
      const inc = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!inc && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      if (key === 'captionSize') {
        const max = CAPTION_STEPS.length - 1;
        settings.captionSize = e.key === 'Home' ? 0 : e.key === 'End' ? max : Math.max(0, Math.min(max, settings.captionSize + inc));
      } else {
        settings[key] = e.key === 'Home' ? 0 : e.key === 'End' ? 100 : Math.max(0, Math.min(100, settings[key] + inc * 5));
      }
      renderSlider(el);
      saveSettings();
    });
  });

  /* ---------------- 시작 ---------------- */
  applyToggles();
  if (!location.hash) history.replaceState(null, '', '#/home');
  render();
  carousel.scrollLeft = STEP; // 시안 초기 상태: 2번째 포스터
  updateDots();
})();
