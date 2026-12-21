'use strict';
/* ============================================================
   꼬마 킥보드 탐험대 — 보물섬 대모험
   - 화면 기준 절대 방향 이동 (↑ 앞으로 / ↓ 뒤로 / ← 왼쪽 / → 오른쪽)
   - 명령을 먼저 만들고(경로 미리보기) → 출발! → 순서대로 실행
   - 별·보물상자 자동 수집, 도착 성공, 막히면 친절한 '앗!' 실패
   ============================================================ */
(function () {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const CHAR = window.SCOOTER_ART_CHAR || {};
  const OBJ = window.SCOOTER_ART_OBJ || {};
  const WORLDS = window.SCOOTER_WORLDS || [];
  const WORLD = WORLDS[0];

  const MAX_QUEUE = 24;
  const KEYS = {
    prog: 'scooter_progress_v1',
    voice: 'scooter_voice_v1',
    bgm: 'scooter_bgm_v1',
  };

  const DIR_INFO = {
    up:    { dr: -1, dc: 0,  voice: 'dir_up',    cap: '앞으로!',  idle: 'back',  moving: 'move_up',    rot: -90, bump: 'bump-up',    qdeg: 0 },
    down:  { dr: 1,  dc: 0,  voice: 'dir_down',  cap: '뒤로!',    idle: 'front', moving: 'move_down',  rot: 90,  bump: 'bump-down',  qdeg: 180 },
    left:  { dr: 0,  dc: -1, voice: 'dir_left',  cap: '왼쪽!',    idle: 'left',  moving: 'move_left',  rot: 180, bump: 'bump-left',  qdeg: 270 },
    right: { dr: 0,  dc: 1,  voice: 'dir_right', cap: '오른쪽!',  idle: 'right', moving: 'move_right', rot: 0,   bump: 'bump-right', qdeg: 90 },
  };

  const VOICE_TEXT = {
    dir_up: '앞으로!', dir_down: '뒤로!', dir_left: '왼쪽!', dir_right: '오른쪽!',
    go: '출발!', star: '별이다!', treasure: '보물 발견!', arrive: '도착!', success: '성공!',
    retry: '다시 해볼까?', oops: '앗! 길이 막혔네. 다시 해볼까?',
    help: '화살표를 눌러서 순서대로 명령을 만들고, 초록색 출발 버튼을 누르면 킥보드가 움직여!',
    praise: '정말 잘했어!',
  };
  for (let i = 1; i <= 20; i++) {
    const k = 'mission_' + String(i).padStart(2, '0');
    const st = WORLD.stages[i - 1];
    VOICE_TEXT[k] = st ? (i + '단계, ' + st.title + '! ' + st.mission) : '';
  }

  // ---------------------------------------------------------- 상태
  const S = {
    stageNo: 1,
    stage: null,
    r: 0, c: 0,
    facing: 'front',
    queue: [],
    phase: 'plan',          // plan | running | success | fail
    running: false,
    collected: { stars: [], chests: [] },
    progress: { completed: {}, collected: {}, current: 1 },
    speed: 1,
    geom: { ts: 48, bw: 144 },
    runId: 0,
    missionTimer: 0,
    overlays: { help: false, home: false, success: false, fail: false },
    toastTimer: 0,
  };

  // ---------------------------------------------------------- 저장
  function loadProgress() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(KEYS.prog) || 'null'); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') p = {};
    const completed = {};
    if (p.completed && typeof p.completed === 'object') {
      for (let i = 1; i <= 20; i++) {
        const v = Number(p.completed[i] || p.completed[String(i)]);
        if (v >= 1 && v <= 3) completed[i] = Math.min(3, Math.round(v));
      }
    }
    const collected = {};
    if (p.collected && typeof p.collected === 'object') {
      for (let i = 1; i <= 20; i++) {
        const c = p.collected[i] || p.collected[String(i)];
        if (c && typeof c === 'object') {
          const st = WORLD.stages[i - 1];
          const stars = Array.isArray(c.stars) ? c.stars.filter(n => Number.isInteger(n) && n >= 0 && n < st.stars.length) : [];
          const chests = Array.isArray(c.chests) ? c.chests.filter(n => Number.isInteger(n) && n >= 0 && n < st.chests.length) : [];
          if (stars.length || chests.length) collected[i] = { stars: [...new Set(stars)], chests: [...new Set(chests)] };
        }
      }
    }
    let current = Math.round(Number(p.current || 1));
    if (!(current >= 1 && current <= 20)) current = 1;
    S.progress = { completed, collected, current };
  }
  function saveProgress() {
    try {
      localStorage.setItem(KEYS.prog, JSON.stringify({
        completed: S.progress.completed,
        collected: S.progress.collected,
        current: S.progress.current,
      }));
    } catch (e) { /* 저장 공간 없음 등은 조용히 무시 */ }
  }
  function isUnlocked(no) { return no === 1 || S.progress.completed[no - 1] != null; }
  function firstUnlockedAfter(maxDone) { return Math.min(20, maxDone + 1); }

  // ---------------------------------------------------------- 소리
  const Sound = {
    ctx: null, buffers: {}, bgmBuffer: null, ready: null, loaded: false,
    unlocked: false, voiceOn: true, bgmOn: true,
    voiceSrc: null, bgmSrc: null, bgmGain: null, bgmHtml: null, fallbackVoice: null,
    pending: null, pendingReady: null, log: [], sfxLog: [],
    init() {
      try {
        this.voiceOn = localStorage.getItem(KEYS.voice) !== '0';
        this.bgmOn = localStorage.getItem(KEYS.bgm) !== '0';
      } catch (e) { /* 기본 켜짐 */ }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
      }
      if (this.ctx) this.preload();
    },
    urlFor(key) {
      const banks = window.SCOOTER_AUDIO_BANKS || {};
      for (const id of Object.keys(banks)) {
        if (banks[id] && banks[id][key]) return banks[id][key];
      }
      return null;
    },
    dataUrlToArrayBuffer(dataUrl) {
      const i = dataUrl.indexOf(',');
      const b64 = dataUrl.slice(i + 1);
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let j = 0; j < len; j++) bytes[j] = bin.charCodeAt(j);
      return bytes.buffer;
    },
    preload() {
      const jobs = [];
      const clips = window.SCOOTER_AUDIO_CLIPS || {};
      Object.keys(clips).forEach(key => {
        const url = this.urlFor(key);
        if (!url) return;
        try {
          const buf = this.dataUrlToArrayBuffer(url);
          jobs.push(this.ctx.decodeAudioData(buf).then(ab => { this.buffers[key] = ab; }).catch(() => {}));
        } catch (e) { /* 무시 */ }
      });
      const bgm = window.SCOOTER_BGM;
      if (bgm && bgm.url) {
        try {
          const buf = this.dataUrlToArrayBuffer(bgm.url);
          jobs.push(this.ctx.decodeAudioData(buf).then(ab => { this.bgmBuffer = ab; }).catch(() => {}));
        } catch (e) { /* 무시 */ }
      }
      this.ready = Promise.all(jobs).then(() => {
        this.loaded = true;
        if (this.unlocked && this.bgmOn && this.ctx && this.bgmBuffer && !this.bgmSrc) this._startBgmBuffer();
      });
    },
    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) { /* 무시 */ }
      }
      if (this.bgmOn) this.startBgm();
      if (this.pending) {
        const p = this.pending; this.pending = null;
        this._play(p);
      }
    },
    _play(key) {
      if (!this.voiceOn) return;
      if (!this.unlocked) { this.pending = key; return; }
      if (this.ctx) {
        const buf = this.buffers[key];
        if (buf) {
          if (this.voiceSrc) { try { this.voiceSrc.stop(); } catch (e) { /* 무시 */ } this.voiceSrc = null; }
          try {
            const src = this.ctx.createBufferSource();
            src.buffer = buf;
            const g = this.ctx.createGain(); g.gain.value = 1.15;
            src.connect(g); g.connect(this.ctx.destination);
            src.start();
            this.voiceSrc = src;
            src.onended = () => { if (this.voiceSrc === src) this.voiceSrc = null; };
            return;
          } catch (e) { /* 아래 폴백 */ }
        } else if (this.loaded) {
          // 버퍼 없음 → HTMLAudio 폴백 시도
        } else {
          // 디코딩 중이면 완료 후 최신 요청만 재생
          this.pendingReady = key;
          if (this.ready) {
            this.ready.then(() => {
              if (this.pendingReady === key) { this.pendingReady = null; this._play(key); }
            });
          }
          return;
        }
      }
      // <audio> 폴백 (AudioContext 없는 기기)
      const url = this.urlFor(key);
      if (url && typeof Audio !== 'undefined') {
        try {
          if (this.fallbackVoice) { this.fallbackVoice.pause(); }
          const a = new Audio(url);
          a.play().catch(() => {});
          this.fallbackVoice = a;
        } catch (e) { /* 무시 */ }
      }
    },
    speak(key) {
      const text = VOICE_TEXT[key] || '';
      this.log.push({ key, t: Math.round(performance.now()), muted: !this.voiceOn });
      if (window.ScooterGame) window.ScooterGame.lastVoice = key;
      setCaption(text);
      if (!this.voiceOn) return false;
      this._play(key);
      return true;
    },
    stopVoice() {
      if (this.voiceSrc) { try { this.voiceSrc.stop(); } catch (e) { /* 무시 */ } this.voiceSrc = null; }
      if (this.fallbackVoice) { try { this.fallbackVoice.pause(); } catch (e) { /* 무시 */ } this.fallbackVoice = null; }
      this.pending = null; this.pendingReady = null;
    },
    startBgm() {
      if (!this.bgmOn) return;
      if (this.ctx) {
        if (this.bgmSrc) return;
        if (this.bgmBuffer) { this._startBgmBuffer(); return; }
        if (this.ready) this.ready.then(() => { if (this.unlocked && this.bgmOn && !this.bgmSrc && this.bgmBuffer) this._startBgmBuffer(); });
        return;
      }
      if (!this.bgmHtml && window.SCOOTER_BGM && window.SCOOTER_BGM.url) {
        try {
          this.bgmHtml = new Audio(window.SCOOTER_BGM.url);
          this.bgmHtml.loop = true; this.bgmHtml.volume = 0.32;
        } catch (e) { this.bgmHtml = null; }
      }
      if (this.bgmHtml) this.bgmHtml.play().catch(() => {});
    },
    _startBgmBuffer() {
      if (!this.ctx || !this.bgmBuffer || this.bgmSrc) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.bgmBuffer; src.loop = true;
        const g = this.ctx.createGain(); g.gain.value = 0.26;
        src.connect(g); g.connect(this.ctx.destination);
        src.start();
        this.bgmSrc = src; this.bgmGain = g;
      } catch (e) { /* 무시 */ }
    },
    stopBgm() {
      if (this.bgmSrc) { try { this.bgmSrc.stop(); } catch (e) { /* 무시 */ } try { this.bgmSrc.disconnect(); } catch (e) {} this.bgmSrc = null; }
      if (this.bgmHtml) { try { this.bgmHtml.pause(); } catch (e) {} }
    },
    toggleVoice() {
      this.voiceOn = !this.voiceOn;
      try { localStorage.setItem(KEYS.voice, this.voiceOn ? '1' : '0'); } catch (e) {}
      if (!this.voiceOn) this.stopVoice();
      updateSoundButtons();
    },
    toggleBgm() {
      this.bgmOn = !this.bgmOn;
      try { localStorage.setItem(KEYS.bgm, this.bgmOn ? '1' : '0'); } catch (e) {}
      if (this.bgmOn) { this.unlock(); this.startBgm(); } else this.stopBgm();
      updateSoundButtons();
    },
    // ---- 효과음 (Web Audio 합성) ----
    _tone(freq, delay, dur, type, vol, endFreq) {
      if (!this.ctx || this.ctx.state === 'suspended') {
        if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
        if (!this.ctx) return;
      }
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, t0);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.04);
    },
    sfx(name) {
      this.sfxLog.push({ name, t: Math.round(performance.now()) });
      if (!this.voiceOn || !this.ctx) return;
      const T = (f, d, du, ty, v, e) => this._tone(f, d, du, ty, v, e);
      if (name === 'tap') T(700, 0, 0.07, 'triangle', 0.08);
      else if (name === 'undo') { T(520, 0, 0.07, 'triangle', 0.07); T(390, 0.05, 0.08, 'triangle', 0.06); }
      else if (name === 'step') { T(430, 0, 0.09, 'triangle', 0.07, 520); }
      else if (name === 'star') { T(880, 0, 0.1, 'triangle', 0.11); T(1108, 0.08, 0.1, 'triangle', 0.11); T(1318, 0.16, 0.16, 'triangle', 0.12); }
      else if (name === 'chest') { T(523, 0, 0.11, 'triangle', 0.11); T(659, 0.09, 0.11, 'triangle', 0.11); T(784, 0.18, 0.11, 'triangle', 0.11); T(1046, 0.27, 0.22, 'triangle', 0.12); }
      else if (name === 'bump') { T(190, 0, 0.2, 'sawtooth', 0.07, 110); }
      else if (name === 'go') { T(523, 0, 0.1, 'triangle', 0.1); T(659, 0.09, 0.12, 'triangle', 0.1); }
      else if (name === 'arrive') { T(659, 0, 0.12, 'triangle', 0.1); T(784, 0.1, 0.14, 'triangle', 0.1); }
      else if (name === 'success') {
        [523, 659, 784, 1046, 1318].forEach((f, i) => T(f, i * 0.11, 0.2, 'triangle', 0.12));
      } else if (name === 'click') T(760, 0, 0.06, 'triangle', 0.07);
    },
  };

  // ---------------------------------------------------------- DOM 헬퍼
  function setCaption(text) {
    const el = $('#captionText');
    if (el) el.textContent = text || '';
  }
  function showToast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => { t.hidden = true; }, 1900);
  }
  function shakeEl(el) {
    if (!el) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }
  const wait = (ms) => new Promise(res => setTimeout(res, Math.max(0, ms * S.speed)));

  // ---------------------------------------------------------- 정적 이미지 세팅
  function setupStaticArt() {
    if (window.SCOOTER_BG) {
      document.documentElement.style.setProperty('--bg-img', 'url("' + window.SCOOTER_BG + '")');
      $('#sideThumbImg').src = window.SCOOTER_BG;
    }
    if (OBJ.tile) document.documentElement.style.setProperty('--tile-img', 'url("' + OBJ.tile + '")');
    if (OBJ.water) document.documentElement.style.setProperty('--water-img', 'url("' + OBJ.water + '")');
    $('#logoFace').src = CHAR.arrive || CHAR.front || '';
    $('#homeFace').src = CHAR.arrive || CHAR.front || '';
    $('#pillTreeL').src = OBJ.tree || '';
    $('#pillTreeR').src = OBJ.tree || '';
    $('#counterStarIcon').src = OBJ.star || '';
    $('#counterChestIcon').src = OBJ.chest_closed || '';
    $('#foxSide').src = OBJ.fox || '';
    $('#bearSide').src = OBJ.bear || '';
    $('#helpArrowImg').src = OBJ.arrow || '';
    $('#helpStarImg').src = OBJ.star || '';
    $('#helpChestImg').src = OBJ.chest_closed || '';
    $('#helpFlagImg').src = OBJ.flag || '';
    $$('#ratingStars .rate-star').forEach(im => { im.src = OBJ.star || ''; });
    $$('#successStars .big-rate-star').forEach(im => { im.src = OBJ.star || ''; });
    $('#successHero').src = CHAR.celebrate || '';
    $('#failHero').src = CHAR.surprised || '';
    updateSoundButtons();
  }

  function updateSoundButtons() {
    const v = $('#voiceBtn'), b = $('#bgmBtn');
    if (v) { v.classList.toggle('off', !Sound.voiceOn); v.classList.toggle('voice-on', Sound.voiceOn); v.setAttribute('aria-pressed', String(Sound.voiceOn)); }
    if (b) { b.classList.toggle('off', !Sound.bgmOn); b.classList.toggle('bgm-on', Sound.bgmOn); b.setAttribute('aria-pressed', String(Sound.bgmOn)); }
    const hv = $('#homeVoiceBtn'), hb = $('#homeBgmBtn');
    if (hv) { hv.textContent = Sound.voiceOn ? '음성 켜짐 🔊' : '음성 꺼짐 🔇'; hv.classList.toggle('off', !Sound.voiceOn); }
    if (hb) { hb.textContent = Sound.bgmOn ? '배경음악 켜짐 🎵' : '배경음악 꺼짐'; hb.classList.toggle('off', !Sound.bgmOn); }
  }

  // ---------------------------------------------------------- 사이드바
  function renderSidebar() {
    const list = $('#stageList');
    const cur = document.activeElement;
    let html = '';
    for (let no = 1; no <= 20; no++) {
      const done = S.progress.completed[no] != null;
      const unlocked = isUnlocked(no);
      const isCur = no === S.stageNo;
      const cls = ['stage-btn', isCur ? 'current' : '', done ? 'done' : '', !unlocked ? 'locked' : ''].filter(Boolean).join(' ');
      let state = '';
      if (isCur) {
        state = '<svg class="st-icon st-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.6v14.8L19.5 12z" fill="currentColor"/></svg>';
      } else if (!unlocked) {
        state = '<svg class="st-icon st-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="5" y="10.5" width="14" height="9.5" rx="2.4" fill="currentColor"/></svg>';
      } else if (done) {
        const rating = S.progress.completed[no] || 1;
        for (let k = 0; k < 3; k++) {
          state += '<img class="mini-star' + (k < rating ? '' : ' off') + '" src="' + (OBJ.star || '') + '" alt="">';
        }
      } else {
        state = '<svg class="st-icon st-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.6v14.8L19.5 12z" fill="currentColor"/></svg>';
      }
      const desc = unlocked ? (done ? '완료, 별 ' + (S.progress.completed[no] || 1) + '개' : '도전할 수 있어요') : '잠김';
      html += '<button type="button" class="' + cls + '" data-stage="' + no + '" role="listitem" aria-label="스테이지 ' + no + (isCur ? ', 지금 놀고 있어요' : '') + ', ' + desc + '">' +
        '<span class="st-num">' + no + '</span><span class="st-state">' + state + '</span></button>';
    }
    list.innerHTML = html;
    if (cur && cur.classList && cur.classList.contains('stage-btn')) {
      const again = list.querySelector('.stage-btn[data-stage="' + cur.dataset.stage + '"]');
      if (again) again.focus({ preventScroll: true });
    }
    const curBtn = list.querySelector('.stage-btn.current');
    if (curBtn) {
      const top = curBtn.offsetTop - list.clientHeight / 2 + curBtn.offsetHeight / 2;
      list.scrollTop = Math.max(0, Math.min(list.scrollHeight - list.clientHeight, top));
    }
    $$('.stage-btn', list).forEach(btn => {
      btn.disabled = S.running;
      btn.addEventListener('click', () => onStageClick(Number(btn.dataset.stage)));
    });
  }

  function onStageClick(no) {
    if (S.running) return;
    if (S.overlays.success) return;
    if (!isUnlocked(no)) {
      shakeEl($('#stageList').querySelector('.stage-btn[data-stage="' + no + '"]'));
      Sound.sfx('bump');
      showToast('앞 단계를 완료하면 열려요!');
      return;
    }
    Sound.unlock();
    Sound.sfx('click');
    loadStage(no, { announce: true });
  }

  // ---------------------------------------------------------- 스테이지 로드
  function loadStage(no, opts) {
    opts = opts || {};
    const st = WORLD.stages[no - 1];
    if (!st) return;
    S.runId++;
    clearTimeout(S.missionTimer);
    S.stageNo = no;
    S.stage = st;
    S.r = st.start[0]; S.c = st.start[1];
    S.facing = 'front';
    S.queue = [];
    S.phase = 'plan';
    S.running = false;
    const saved = S.progress.collected[no] || { stars: [], chests: [] };
    S.collected = { stars: [...saved.stars], chests: [...saved.chests] };
    S.progress.current = no;
    saveProgress();

    hideOverlays();
    setControlsLocked(false);
    setQueueTitle(false);
    renderSidebar();
    buildBoardDOM();
    renderMission();
    renderQueue();
    updateCounters();
    layoutBoard();
    renderPreview();
    setCaption('화살표를 눌러 명령을 만들고, 출발을 눌러요!');
    if (window.ScooterGame) window.ScooterGame.lastVoice = null;

    if (opts.announce !== false) {
      const key = 'mission_' + String(no).padStart(2, '0');
      S.missionTimer = setTimeout(() => {
        if (S.stageNo === no && !S.running && S.phase === 'plan') Sound.speak(key);
      }, 420);
    }
  }

  function renderMission() {
    const st = S.stage;
    $('#stagePill').textContent = '스테이지 ' + st.no;
    $('#missionText').innerHTML = '<b>' + st.no + '. ' + st.title + '</b><br>' + st.mission;
    $('#friendImg').src = OBJ[st.friend] || OBJ.rabbit || '';
    $('#failFriend').src = OBJ[st.friend] || OBJ.rabbit || '';
    $('#successFriend').src = OBJ[st.friend] || OBJ.rabbit || '';
    const others = ['rabbit', 'fox', 'bear', 'squirrel'].filter(f => f !== st.friend);
    $('#successFriend2').src = OBJ[others[(st.no - 1) % others.length]] || OBJ.fox || '';
    $$('#ratingStars .rate-star').forEach((im, i) => im.classList.toggle('earned', i < (S.progress.completed[st.no] || 0)));
  }

  // ---------------------------------------------------------- 보드 DOM
  function buildBoardDOM() {
    const st = S.stage;
    const n = st.size;
    const board = $('#board');
    board.style.setProperty('--n', n);
    const blocked = blockedSet();
    const obsMap = new Map(st.obstacles.map((o, i) => [o.r + ',' + o.c, { o, i }]));
    const terrMap = new Map(st.terrain.map((t, i) => [t.r + ',' + t.c, t]));
    const starMap = new Map(st.stars.map((p, i) => [p[0] + ',' + p[1], i]));
    const chestMap = new Map(st.chests.map((p, i) => [p[0] + ',' + p[1], i]));
    const gotStar = new Set(S.collected.stars);
    const gotChest = new Set(S.collected.chests);
    let html = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const key = r + ',' + c;
        const terr = terrMap.get(key);
        const isWater = terr && terr.type === 'water';
        const cls = ['tile'];
        if (isWater) cls.push('water');
        if (r === st.goal[0] && c === st.goal[1]) cls.push('goal');
        let inner = '';
        if (terr && (terr.type === 'bridge' || terr.type === 'tunnel')) {
          inner += '<img class="terrain-img" src="' + (OBJ[terr.type] || '') + '" alt="" draggable="false">';
        }
        if (r === st.goal[0] && c === st.goal[1]) {
          inner += '<img class="tile-obj flag" src="' + (OBJ.flag || '') + '" alt="목적지 깃발" draggable="false">';
        }
        if (obsMap.has(key)) {
          const ob = obsMap.get(key);
          inner += '<img class="tile-obj obs" data-obs="' + ob.i + '" data-type="' + ob.o.type + '" src="' + (OBJ[ob.o.type] || '') + '" alt="" draggable="false">';
        }
        if (starMap.has(key)) {
          const i = starMap.get(key);
          if (!gotStar.has(i)) inner += '<img class="tile-obj star" data-star="' + i + '" src="' + (OBJ.star || '') + '" alt="별" draggable="false">';
        }
        if (chestMap.has(key)) {
          const j = chestMap.get(key);
          const opened = gotChest.has(j);
          inner += '<img class="tile-obj chest' + (opened ? ' opened' : '') + '" data-chest="' + j + '" src="' + (opened ? (OBJ.chest_open || '') : (OBJ.chest_closed || '')) + '" alt="보물상자" draggable="false">';
        }
        html += '<div class="' + cls.join(' ') + '" data-r="' + r + '" data-c="' + c + '">' + inner + '</div>';
      }
    }
    html += '<div id="previewLayer"></div><div id="cursorRing"></div>' +
      '<img id="hero" alt="킥보드 소년" draggable="false" src="' + (CHAR.front || '') + '">';
    board.innerHTML = html;
    const hero = $('#hero');
    hero.dataset.sprite = 'front';
  }

  function blockedSet() {
    const b = new Set();
    const st = S.stage;
    st.obstacles.forEach(o => b.add(o.r + ',' + o.c));
    st.terrain.forEach(t => { if (t.type === 'water') b.add(t.r + ',' + t.c); });
    return b;
  }
  function isGoalCell(r, c) { return S.stage && r === S.stage.goal[0] && c === S.stage.goal[1]; }

  function setHeroSprite(name) {
    const hero = $('#hero');
    if (!hero) return;
    if (hero.dataset.sprite === name) return;
    if (CHAR[name]) hero.src = CHAR[name];
    hero.dataset.sprite = name;
    if (!S.spritesSeen) S.spritesSeen = [];
    if (!S.spritesSeen.includes(name)) S.spritesSeen.push(name);
  }

  // ---------------------------------------------------------- 배치/좌표
  function layoutBoard() {
    const area = $('#boardArea');
    const frame = $('#boardFrame');
    const cap = $('#captionBar');
    if (!area || !frame || !S.stage) return;
    const gap = 5;
    const availW = area.clientWidth;
    const availH = area.clientHeight - (cap ? cap.offsetHeight : 0) - gap;
    const size = Math.max(160, Math.floor(Math.min(availW, availH)));
    frame.style.width = size + 'px';
    frame.style.height = size + 'px';
    const board = $('#board');
    const bw = board.clientWidth;
    const ts = bw / S.stage.size;
    S.geom = { ts, bw };
    board.style.setProperty('--ts', ts + 'px');
    positionHero(false);
    positionCursor();
    renderPreview();
  }

  function positionHero(animate) {
    const hero = $('#hero');
    if (!hero || !S.stage) return;
    const ts = S.geom.ts;
    const size = ts * 1.24;
    const x = (S.c + 0.5) * ts - size / 2;
    const y = (S.r + 0.5) * ts - size / 2 - ts * 0.10;
    if (!animate) {
      hero.classList.add('no-anim');
      hero.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      void hero.offsetWidth;
      hero.classList.remove('no-anim');
    } else {
      hero.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
  }

  function positionCursor() {
    const ring = $('#cursorRing');
    if (!ring) return;
    const ts = S.geom.ts;
    ring.style.left = ((S.c + 0.5) * ts).toFixed(1) + 'px';
    ring.style.top = ((S.r + 0.5) * ts).toFixed(1) + 'px';
  }

  function cellCenterPx(r, c) {
    const ts = S.geom.ts;
    return { x: (c + 0.5) * ts, y: (r + 0.5) * ts };
  }

  // ---------------------------------------------------------- 경로 미리보기
  function renderPreview() {
    const layer = $('#previewLayer');
    if (!layer || !S.stage) return;
    layer.innerHTML = '';
    if (S.phase === 'running' || S.phase === 'success') return;
    const st = S.stage;
    const n = st.size;
    const blocked = blockedSet();
    let r = st.start[0], c = st.start[1];
    let html = '';
    for (let i = 0; i < S.queue.length; i++) {
      const d = S.queue[i];
      const info = DIR_INFO[d];
      const nr = r + info.dr, nc = c + info.dc;
      const out = nr < 0 || nr >= n || nc < 0 || nc >= n;
      const hit = !out && blocked.has(nr + ',' + nc);
      if (out || hit) {
        // 막히는 위치에 작은 표시 (보드 밖이면 가장자리 안쪽에)
        const rr = Math.max(0, Math.min(n - 1, nr));
        const cc = Math.max(0, Math.min(n - 1, nc));
        const p = cellCenterPx(rr, cc);
        html += '<div class="blocked-mark" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px">✕</div>';
        break;
      }
      const p = cellCenterPx(nr, nc);
      html += '<img class="path-arrow" src="' + (OBJ.arrow || '') + '" alt="" draggable="false" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px;--rot:' + info.rot + 'deg">';
      r = nr; c = nc;
      if (isGoalCell(r, c)) break;
    }
    layer.innerHTML = html;
  }

  // ---------------------------------------------------------- 명령 큐
  function queueArrowSvg(dir) {
    const deg = DIR_INFO[dir].qdeg;
    return '<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(' + deg + 'deg)"><path d="M12 3.4 5.2 11h4.1v6.7h5.4V11h4.1z" fill="currentColor"/></svg>';
  }

  function renderQueue(newest) {
    const slotsEl = $('#queueSlots');
    if (!slotsEl) return;
    const len = S.queue.length;
    const total = Math.min(MAX_QUEUE, Math.max(6, Math.ceil(Math.max(len, 1) / 6) * 6));
    let html = '';
    for (let i = 0; i < total; i++) {
      const d = S.queue[i];
      const cls = ['qslot'];
      if (d) cls.push('has');
      if (d && newest && i === len - 1) cls.push('newest');
      html += '<div class="' + cls.join(' ') + '" data-idx="' + i + '"><span class="qnum">' + (i + 1) + '</span>' +
        '<div class="qchip ' + (d ? 'filled' : 'empty') + '">' + (d ? queueArrowSvg(d) : '') + '</div></div>';
    }
    slotsEl.innerHTML = html;
    if (newest) {
      const act = slotsEl.querySelector('.qslot.newest');
      if (act) {
        const top = act.offsetTop - slotsEl.clientHeight / 2 + act.offsetHeight / 2;
        slotsEl.scrollTop = Math.max(0, Math.min(slotsEl.scrollHeight - slotsEl.clientHeight, top));
      }
    }
  }

  function setQueueTitle(running) {
    const el = $('#queueTitle');
    if (!el) return;
    if (running) el.innerHTML = '출발! 명령대로 움직여요';
    else el.innerHTML = '내가 만든 명령 <span>(순서대로 이동해요)</span>';
  }

  function setQueueMarks(activeIdx) {
    const slots = $$('#queueSlots .qslot');
    slots.forEach((el, i) => {
      el.classList.toggle('active', i === activeIdx);
      el.classList.toggle('done', activeIdx != null && i < activeIdx);
    });
  }

  function updateCounters() {
    const st = S.stage;
    if (!st) return;
    $('#starCounterText').textContent = '× ' + S.collected.stars.length + '/' + st.stars.length;
    $('#chestCounterText').textContent = '× ' + S.collected.chests.length + '/' + st.chests.length;
    const rating = S.progress.completed[st.no] || 0;
    $$('#ratingStars .rate-star').forEach((im, i) => im.classList.toggle('earned', i < rating));
  }

  // ---------------------------------------------------------- 명령 입력
  function onDir(dir) {
    if (S.running || S.phase === 'running' || S.phase === 'success') return;
    if (S.overlays.fail) closeFail(true);
    if (S.phase !== 'plan') S.phase = 'plan';
    Sound.unlock();
    if (S.queue.length >= MAX_QUEUE) {
      shakeEl($('#queueSlots'));
      Sound.sfx('bump');
      showToast('명령은 여기까지 만들 수 있어요!');
      return;
    }
    S.queue.push(dir);
    S.facing = DIR_INFO[dir].idle;
    setHeroSprite(DIR_INFO[dir].idle);
    Sound.sfx('tap');
    Sound.speak(DIR_INFO[dir].voice);
    renderQueue(true);
    renderPreview();
  }

  function onUndo() {
    if (S.running || S.phase === 'running' || S.phase === 'success') return;
    if (S.overlays.fail) closeFail(true);
    if (!S.queue.length) {
      shakeEl($('#queueSlots'));
      Sound.sfx('bump');
      showToast('취소할 명령이 없어요!');
      return;
    }
    Sound.unlock();
    S.queue.pop();
    const last = S.queue[S.queue.length - 1];
    S.facing = last ? DIR_INFO[last].idle : 'front';
    setHeroSprite(last ? DIR_INFO[last].idle : 'front');
    Sound.sfx('undo');
    setCaption('하나 취소했어요.');
    renderQueue();
    renderPreview();
  }

  function onClear() {
    if (S.running || S.phase === 'running' || S.phase === 'success') return;
    if (S.overlays.fail) closeFail(true);
    if (!S.queue.length) {
      shakeEl($('#queueSlots'));
      Sound.sfx('bump');
      return;
    }
    Sound.unlock();
    S.queue = [];
    S.facing = 'front';
    setHeroSprite('front');
    Sound.sfx('undo');
    setCaption('명령을 모두 지웠어요. 다시 만들어 봐요!');
    renderQueue();
    renderPreview();
  }

  // ---------------------------------------------------------- 실행
  async function onGo() {
    if (S.running || S.phase === 'running' || S.phase === 'success') return;
    if (S.overlays.fail) closeFail(true);
    Sound.unlock();
    if (!S.queue.length) {
      shakeEl($('#queueSlots'));
      Sound.sfx('bump');
      showToast('먼저 화살표를 눌러 명령을 만들어요!');
      return;
    }
    await runQueue();
  }

  function setControlsLocked(locked) {
    const ids = ['undoBtn', 'clearBtn', 'goBtn', 'btnUp', 'btnDown', 'btnLeft', 'btnRight', 'helpBtn', 'homeBtn'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.disabled = locked; });
    $$('#stageList .stage-btn').forEach(b => { b.disabled = locked; });
    document.body.classList.toggle('is-running', locked);
  }

  async function runQueue() {
    const myRun = ++S.runId;
    S.running = true;
    S.phase = 'running';
    setControlsLocked(true);
    $('#previewLayer').innerHTML = '';
    // 시작 위치로 되돌리기
    S.r = S.stage.start[0]; S.c = S.stage.start[1];
    positionHero(false); positionCursor();
    setQueueMarks(null);
    setHeroSprite('start');
    removeHeroAnims();
    setQueueTitle(true);
    const hero = $('#hero');
    hero.classList.add('start-pop');
    Sound.speak('go');
    Sound.sfx('go');
    await wait(420);
    hero.classList.remove('start-pop');
    if (myRun !== S.runId) return;

    for (let i = 0; i < S.queue.length; i++) {
      if (myRun !== S.runId) return;
      const dir = S.queue[i];
      const info = DIR_INFO[dir];
      const nr = S.r + info.dr, nc = S.c + info.dc;
      const n = S.stage.size;
      const out = nr < 0 || nr >= n || nc < 0 || nc >= n;
      const blocked = !out && blockedSet().has(nr + ',' + nc);
      setQueueMarks(i);
      removeHeroAnims();
      if (out || blocked) {
        // 부딪힘: 살짝 흔들리고 놀란 표정
        setHeroSprite('surprised');
        hero.classList.add(info.bump);
        Sound.sfx('bump');
        Sound.speak('dir_' + dir); // 방향 음성은 한 번만
        await wait(300);
        if (myRun !== S.runId) return;
        await fail('blocked');
        return;
      }
      // 이동 시작
      setHeroSprite(info.moving);
      hero.classList.add('moving');
      Sound.speak(info.voice);
      Sound.sfx('step');
      S.r = nr; S.c = nc;
      positionHero(true);
      positionCursor();
      await wait(430);
      if (myRun !== S.runId) return;
      hero.classList.remove('moving');
      setQueueMarks(i + 1);
      setHeroSprite(info.idle);
      // 수집 판정
      const key = nr + ',' + nc;
      const starIdx = S.stage.stars.findIndex(p => p[0] === nr && p[1] === nc);
      const chestIdx = S.stage.chests.findIndex(p => p[0] === nr && p[1] === nc);
      if (starIdx >= 0 && !S.collected.stars.includes(starIdx)) {
        collectStar(starIdx, nr, nc);
        await wait(420);
        if (myRun !== S.runId) return;
      }
      if (chestIdx >= 0 && !S.collected.chests.includes(chestIdx)) {
        collectChest(chestIdx, nr, nc);
        await wait(480);
        if (myRun !== S.runId) return;
      }
      // 목적지 도착
      if (isGoalCell(nr, nc)) {
        setQueueMarks(i + 1);
        setHeroSprite('arrive');
        removeHeroAnims();
        hero.classList.add('arrive-pop');
        Sound.sfx('arrive');
        Sound.speak('arrive');
        await wait(560);
        if (myRun !== S.runId) return;
        hero.classList.remove('arrive-pop');
        await success();
        return;
      }
    }
    if (myRun !== S.runId) return;
    // 명령을 다 썼는데 목적지에 도착하지 못함
    setQueueTitle(false);
    setHeroSprite('surprised');
    await wait(280);
    if (myRun !== S.runId) return;
    await fail('short');
  }

  function removeHeroAnims() {
    const hero = $('#hero');
    if (!hero) return;
    ['moving', 'bump-up', 'bump-down', 'bump-left', 'bump-right', 'start-pop', 'arrive-pop'].forEach(c => hero.classList.remove(c));
  }

  function persistCollected() {
    S.progress.collected[S.stageNo] = { stars: [...S.collected.stars], chests: [...S.collected.chests] };
    saveProgress();
  }

  function collectStar(idx, r, c) {
    if (!S.collected.stars.includes(idx)) {
      S.collected.stars.push(idx);
      persistCollected();
    }
    const img = $('#board .tile-obj.star[data-star="' + idx + '"]');
    if (img && !img.classList.contains('claimed')) {
      img.classList.add('claimed');
      setTimeout(() => { if (img.parentNode) img.parentNode.removeChild(img); }, 460 * S.speed + 60);
    }
    sparkleAt(r, c, false);
    updateCounters();
    Sound.sfx('star');
    Sound.speak('star');
  }

  function collectChest(idx, r, c) {
    if (!S.collected.chests.includes(idx)) {
      S.collected.chests.push(idx);
      persistCollected();
    }
    const img = $('#board .tile-obj.chest[data-chest="' + idx + '"]');
    if (img) {
      img.src = OBJ.chest_open || img.src;
      img.classList.add('opened');
    }
    sparkleAt(r, c, true);
    updateCounters();
    Sound.sfx('chest');
    Sound.speak('treasure');
  }

  function sparkleAt(r, c, isChest) {
    const board = $('#board');
    if (!board) return;
    const p = cellCenterPx(r, c);
    const burst = document.createElement('div');
    burst.className = 'sparkle-burst' + (isChest ? ' chest' : '');
    burst.style.left = p.x.toFixed(1) + 'px';
    burst.style.top = p.y.toFixed(1) + 'px';
    burst.innerHTML = '<img class="mini-float" src="' + (isChest ? (OBJ.star || '') : (OBJ.star || '')) + '" alt="">';
    board.appendChild(burst);
    setTimeout(() => { if (burst.parentNode) burst.parentNode.removeChild(burst); }, 850 * S.speed + 80);
  }

  // ---------------------------------------------------------- 성공
  async function success() {
    const st = S.stage;
    S.phase = 'success';
    S.running = false;
    setQueueTitle(false);
    setHeroSprite('celebrate');
    Sound.sfx('success');
    Sound.speak('success');
    await wait(520);

    const gotStars = S.collected.stars.length;
    const totalStars = st.stars.length;
    const allStars = gotStars >= totalStars;
    const rating = allStars ? 3 : (gotStars > 0 ? 2 : 1);
    const prev = S.progress.completed[st.no] || 0;
    const newRating = Math.max(prev, rating);
    S.progress.completed[st.no] = newRating;
    persistCollected();
    if (st.no < 20) S.progress.current = st.no + 1;
    saveProgress();

    renderSidebar();
    updateCounters();
    renderMission();

    const finale = st.no === 20;
    const modal = $('#successOverlay .success-modal');
    modal.classList.toggle('finale', finale);
    $('#successTitle').textContent = finale ? '숲속 대모험 완료!' : '성공!';
    $('#successSub').textContent = allStars
      ? (finale ? '별과 보물을 모두 모았어요! 정말 대단해요!' : '별을 모두 모았어요! 정말 멋져요!')
      : '깃발에 도착했어요! 별을 모두 모으면 별 3개를 받아요!';
    $$('#successStars .big-rate-star').forEach((im, i) => {
      im.classList.remove('earned');
      if (i < newRating) { void im.offsetWidth; im.classList.add('earned'); }
    });
    $('#successCounts').innerHTML =
      '<span class="sc-item"><img src="' + (OBJ.star || '') + '" alt="">별 ' + gotStars + '/' + totalStars + '</span>' +
      (st.chests.length ? '<span class="sc-item"><img src="' + (OBJ.chest_closed || '') + '" alt="">보물 ' + S.collected.chests.length + '/' + st.chests.length + '</span>' : '');
    const nextBtn = $('#nextStageBtn');
    if (finale) nextBtn.textContent = '처음부터 다시 ▶';
    else nextBtn.textContent = '다음 단계 ▶';
    $('#replayBtn').textContent = '다시 놀기';
    // 색종이
    spawnConfetti(finale ? 64 : 34);
    $('#successOverlay').hidden = false;
    S.overlays.success = true;
    setControlsLocked(true);
    setCaption(allStars ? '성공! 별을 모두 모았어요!' : '성공! 깃발에 도착했어요!');
    // 칭찬 한 번 더
    const myRun = S.runId;
    setTimeout(() => {
      if (myRun === S.runId && S.overlays.success) Sound.speak('praise');
    }, 1700);
    if (window.ScooterGame) window.ScooterGame.lastSuccess = { no: st.no, rating: newRating, stars: gotStars, chests: S.collected.chests.length };
  }

  function spawnConfetti(count) {
    const layer = $('#confettiLayer');
    if (!layer) return;
    const colors = ['#ffd23e', '#ff7a59', '#5cc8ff', '#7ee05a', '#ff9ad5', '#c39bff', '#fff06a'];
    let html = '';
    for (let i = 0; i < count; i++) {
      const left = (Math.random() * 100).toFixed(1);
      const delay = (Math.random() * 1.2).toFixed(2);
      const dur = (2.2 + Math.random() * 1.8).toFixed(2);
      const col = colors[i % colors.length];
      const w = 7 + Math.round(Math.random() * 7);
      const h = 10 + Math.round(Math.random() * 8);
      const radius = Math.random() < 0.35 ? '50%' : '2px';
      html += '<span class="confetti-piece" style="left:' + left + '%;width:' + w + 'px;height:' + h + 'px;border-radius:' + radius + ';background:' + col + ';animation-delay:' + delay + 's;animation-duration:' + dur + 's"></span>';
    }
    layer.innerHTML = html;
  }

  // ---------------------------------------------------------- 실패
  async function fail(kind) {
    S.phase = 'fail';
    S.running = false;
    setHeroSprite('surprised');
    removeHeroAnims();
    const blocked = kind === 'blocked';
    const title = blocked ? '앗! 길이 막혔네.' : '앗! 아직 도착하지 못했어.';
    $('#failTitle').textContent = title;
    $('#failText').textContent = '다시 해볼까?';
    Sound.speak(blocked ? 'oops' : 'retry');
    await wait(340);
    $('#failOverlay').hidden = false;
    S.overlays.fail = true;
    setControlsLocked(true);
    setCaption(title + ' 다시 해볼까?');
  }

  function closeFail(resetToStart) {
    $('#failOverlay').hidden = true;
    S.overlays.fail = false;
    setQueueTitle(false);
    if (resetToStart !== false) {
      S.phase = 'plan';
      S.r = S.stage.start[0]; S.c = S.stage.start[1];
      S.facing = 'front';
      removeHeroAnims();
      setHeroSprite('front');
      positionHero(false);
      positionCursor();
      setControlsLocked(false);
      setQueueMarks(null);
      renderQueue();
      renderPreview();
      setCaption('명령을 고쳐서 다시 출발해 봐요!');
    }
  }

  // ---------------------------------------------------------- 오버레이
  function hideOverlays() {
    ['help', 'home', 'success', 'fail'].forEach(k => {
      const id = k + 'Overlay';
      const el = document.getElementById(id);
      if (el) el.hidden = true;
      S.overlays[k] = false;
    });
    const c = $('#confettiLayer'); if (c) c.innerHTML = '';
  }

  function openHelp() {
    if (S.running) return;
    Sound.unlock();
    Sound.sfx('click');
    hideOverlays();
    setControlsLocked(false);
    $('#helpOverlay').hidden = false;
    S.overlays.help = true;
    Sound.speak('help');
  }
  function closeHelp() {
    $('#helpOverlay').hidden = true;
    S.overlays.help = false;
    Sound.stopVoice();
    setCaption('화살표를 눌러 명령을 만들고, 출발을 눌러요!');
  }

  function openHome() {
    if (S.running) return;
    Sound.unlock();
    Sound.sfx('click');
    hideOverlays();
    setControlsLocked(false);
    // 진행 현황
    const doneCount = Object.keys(S.progress.completed).length;
    let gotStars = 0, totalStars = 0;
    WORLD.stages.forEach((st, i) => {
      const c = S.progress.collected[i + 1];
      gotStars += c ? c.stars.length : 0;
      totalStars += st.stars.length;
    });
    $('#homeProgressText').textContent = '스테이지 ' + doneCount + ' / 20 완료 · 모은 별 ' + gotStars + '개 (모두 ' + totalStars + '개)';
    $('#homeProgressFill').style.width = Math.round(doneCount / 20 * 100) + '%';
    let html = '';
    WORLDS.forEach(w => {
      if (w.ready) {
        html += '<div class="world-card ready"><span class="wc-no">월드 ' + w.no + ' · ' + w.range[0] + '~' + w.range[1] + '단계</span><span class="wc-name">' + w.name + '</span><span class="wc-state">지금 모험 중!</span></div>';
      } else {
        html += '<div class="world-card locked"><svg class="wc-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="5" y="10.5" width="14" height="9.5" rx="2.4" fill="currentColor"/></svg><span class="wc-no">월드 ' + w.no + ' · ' + w.range[0] + '~' + w.range[1] + '단계</span><span class="wc-name">' + w.name + '</span><span class="wc-state">준비 중이에요</span></div>';
      }
    });
    $('#worldCards').innerHTML = html;
    updateSoundButtons();
    $('#homeOverlay').hidden = false;
    S.overlays.home = true;
  }
  function closeHome() {
    $('#homeOverlay').hidden = true;
    S.overlays.home = false;
  }

  function onNextStage() {
    const no = S.stageNo;
    hideSuccessAndGo(no >= 20 ? 1 : no + 1);
  }
  function onReplay() {
    hideSuccessAndGo(S.stageNo);
  }
  function hideSuccessAndGo(no) {
    $('#successOverlay').hidden = true;
    S.overlays.success = false;
    $('#confettiLayer').innerHTML = '';
    Sound.sfx('click');
    Sound.unlock();
    loadStage(no, { announce: true });
  }

  // ---------------------------------------------------------- 이벤트 연결
  function bindEvents() {
    ['btnUp', 'btnDown', 'btnLeft', 'btnRight'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('click', (e) => { e.preventDefault(); onDir(el.dataset.dir); });
    });
    $('#undoBtn').addEventListener('click', (e) => { e.preventDefault(); onUndo(); });
    $('#clearBtn').addEventListener('click', (e) => { e.preventDefault(); onClear(); });
    $('#goBtn').addEventListener('click', (e) => { e.preventDefault(); onGo(); });
    $('#helpBtn').addEventListener('click', (e) => { e.preventDefault(); openHelp(); });
    $('#homeBtn').addEventListener('click', (e) => { e.preventDefault(); openHome(); });
    $('#helpCloseBtn').addEventListener('click', (e) => { e.preventDefault(); closeHelp(); });
    $('#helpVoiceBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.unlock(); Sound.speak('help'); });
    $('#homeContinueBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.sfx('click'); closeHome(); });
    $('#voiceBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.unlock(); Sound.toggleVoice(); Sound.sfx('click'); });
    $('#bgmBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.unlock(); Sound.toggleBgm(); });
    $('#homeVoiceBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.unlock(); Sound.toggleVoice(); });
    $('#homeBgmBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.unlock(); Sound.toggleBgm(); });
    $('#nextStageBtn').addEventListener('click', (e) => { e.preventDefault(); onNextStage(); });
    $('#replayBtn').addEventListener('click', (e) => { e.preventDefault(); onReplay(); });
    $('#failRetryBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.sfx('click'); closeFail(true); });
    $('#helpOverlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeHelp(); });
    $('#homeOverlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeHome(); });

    // 첫 터치/키 입력에서 오디오 잠금 해제
    const unlockOnce = () => { Sound.unlock(); };
    window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
    window.addEventListener('keydown', (e) => {
      Sound.unlock();
      if (S.overlays.help || S.overlays.home) { if (e.key === 'Escape') { if (S.overlays.help) closeHelp(); else closeHome(); } return; }
      if (S.overlays.success || S.overlays.fail) return;
      if (e.repeat) return;
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (map[e.key]) { e.preventDefault(); onDir(map[e.key]); }
      else if (e.key === 'Backspace') { e.preventDefault(); onUndo(); }
      else if (e.key === 'Delete' || e.key === 'Escape') { e.preventDefault(); onClear(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onGo(); }
    }, { capture: true });

    // 리사이즈/회전
    let rz = 0;
    const relayout = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (S.stage) layoutBoard(); }); };
    window.addEventListener('resize', relayout);
    if (window.ResizeObserver) {
      try { new ResizeObserver(relayout).observe($('#boardArea')); } catch (e) { /* 무시 */ }
    }
    // queue 스크롤은 스크롤 자체만 (바깥 스크롤 없음)
  }

  // ---------------------------------------------------------- 시작
  function init() {
    Sound.init();
    loadProgress();
    let cur = S.progress.current;
    if (!isUnlocked(cur)) {
      let maxDone = 0;
      for (let i = 1; i <= 20; i++) if (S.progress.completed[i] != null) maxDone = i;
      cur = firstUnlockedAfter(maxDone);
    }
    S.stageNo = cur;
    setupStaticArt();
    bindEvents();
    loadStage(cur, { announce: true });

    // 공개 API (검증·디버그용)
    window.ScooterGame = {
      state: S,
      sound: Sound,
      getStage: () => ({ no: S.stageNo, title: S.stage.title, size: S.stage.size, start: S.stage.start, goal: S.stage.goal, stars: S.stage.stars, chests: S.stage.chests, obstacles: S.stage.obstacles, terrain: S.stage.terrain, solution: S.stage.solution }),
      getPos: () => ({ r: S.r, c: S.c }),
      getQueue: () => [...S.queue],
      getPhase: () => S.phase,
      getCollected: () => ({ stars: [...S.collected.stars], chests: [...S.collected.chests] }),
      getProgress: () => JSON.parse(JSON.stringify(S.progress)),
      getSprites: () => ({ hero: document.getElementById('hero') ? document.getElementById('hero').dataset.sprite : null, src: document.getElementById('hero') ? document.getElementById('hero').getAttribute('src') : null }),
      getSpritesSeen: () => [...(S.spritesSeen || [])],
      getVoiceLog: () => Sound.log.slice(),
      getSfxLog: () => Sound.sfxLog.slice(),
      getAudioInfo: () => ({ ctx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : null, buffers: Object.keys(Sound.buffers).length, bgmBuffer: !!Sound.bgmBuffer, loaded: Sound.loaded, voiceOn: Sound.voiceOn, bgmOn: Sound.bgmOn, bgmPlaying: !!Sound.bgmSrc, voiceSrc: !!Sound.voiceSrc }),
      setSpeed: (k) => {
        S.speed = Math.max(0.05, Math.min(2, Number(k) || 1));
        document.documentElement.style.setProperty('--move-dur', (0.40 * S.speed) + 's');
      },
      loadStage: (no, opts) => loadStage(no, opts),
      press: (dir) => onDir(dir),
      undo: onUndo,
      clear: onClear,
      go: onGo,
      next: onNextStage,
      replay: onReplay,
      retry: () => closeFail(true),
      openHelp, closeHelp, openHome, closeHome,
      lastVoice: null,
      lastSuccess: null,
      version: '2026-12-21-v1',
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
