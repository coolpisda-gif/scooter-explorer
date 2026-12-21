'use strict';
/* ============================================================
   꼬마 킥보드 탐험대 — 보물섬 대모험 (v2: 유도선·경로검증·실행제어·도감)
   - 화면 기준 절대 방향 이동 (↑ 앞으로 / ↓ 뒤로 / ← 왼쪽 / → 오른쪽)
   - 명령을 먼저 만들고(경로 미리보기) → 출발! → 순서대로 실행
   - 점선 유도선(1~10 ON · 11~20 OFF · 수동 토글 · 3단계 도움 수준)
   - 초록 점선 경로 / 빨간 충돌 / 노란 지도밖 경고 / 별 아이콘 미리보기
   - 완료·현재·대기 명령 표시, 느리게/보통/빠르게, 일시정지/이어서/다시 시작
   - 별·보물상자 자동 수집, 기본 성공 vs 완벽한 탐험, 동물 친구 힌트, 탐험 도감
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
    settings: 'scooter_settings_v2',
  };

  const SPEED_PRESETS = {
    slow: { mult: 1.5, label: '느리게' },
    normal: { mult: 1.0, label: '보통' },
    fast: { mult: 0.6, label: '빠르게' },
  };
  const GUIDE_LEVELS = [
    { id: 'full', label: '전체', aria: '전체 경로 안내' },
    { id: 'next3', label: '2~3칸', aria: '다음 두세 칸 안내' },
    { id: 'next1', label: '한 칸', aria: '다음 이동 방향만 안내' },
  ];
  const FRIEND_NAME = { rabbit: '토끼', fox: '여우', bear: '곰', squirrel: '다람쥐' };
  const FRIEND_PARTICLE = { rabbit: '를', fox: '를', bear: '을', squirrel: '를' };
  const DIR_KO = { up: '위쪽', down: '아래쪽', left: '왼쪽', right: '오른쪽' };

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
    phase: 'plan',          // plan | running | paused | success | fail
    running: false,
    paused: false,
    activeIdx: null,
    failIdx: null,
    collected: { stars: [], chests: [] },
    progress: { completed: {}, collected: {}, current: 1 },
    speed: 1.0,
    speedKey: 'normal',
    guideOn: true,
    guideLevel: 'full',
    guideOverrides: {},
    guideInfo: null,
    geom: { ts: 48, bw: 144 },
    runId: 0,
    missionTimer: 0,
    turnTimer: 0,
    hintIdx: 0,
    lastHint: null,
    overlays: { help: false, home: false, success: false, fail: false, fieldGuide: false },
    toastTimer: 0,
    spritesSeen: [],
    lastSuccess: null,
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

  function loadSettings() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEYS.settings) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    const speedKey = SPEED_PRESETS[s.speed] ? s.speed : 'normal';
    const guideLevel = GUIDE_LEVELS.some(g => g.id === s.guideLevel) ? s.guideLevel : 'full';
    const guideOverrides = {};
    if (s.guideOverrides && typeof s.guideOverrides === 'object') {
      for (let i = 1; i <= 20; i++) {
        const v = s.guideOverrides[i];
        if (typeof v === 'boolean') guideOverrides[i] = v;
      }
    }
    S.speedKey = speedKey;
    S.speed = SPEED_PRESETS[speedKey].mult;
    S.guideLevel = guideLevel;
    S.guideOverrides = guideOverrides;
    applySpeedCss();
  }
  function saveSettings() {
    try {
      localStorage.setItem(KEYS.settings, JSON.stringify({
        speed: S.speedKey,
        guideLevel: S.guideLevel,
        guideOverrides: S.guideOverrides,
      }));
    } catch (e) { /* 무시 */ }
  }
  function applySpeedCss() {
    try { document.documentElement.style.setProperty('--move-dur', (0.40 * S.speed).toFixed(3) + 's'); } catch (e) { /* 무시 */ }
  }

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
  const rawWait = (ms) => new Promise(res => setTimeout(res, Math.max(0, ms)));
  async function wait(ms) {
    const myRun = S.runId;
    let remaining = Math.max(0, ms * S.speed);
    while (remaining > 0) {
      if (myRun !== S.runId) return;
      if (S.paused) { await rawWait(40); continue; }
      const slice = Math.min(remaining, 30);
      const t0 = performance.now();
      await rawWait(slice);
      if (myRun !== S.runId) return;
      if (S.paused) continue;
      remaining -= Math.min(remaining, performance.now() - t0);
    }
  }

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

  function isBusy() { return S.running || S.phase === 'running' || S.phase === 'paused'; }

  function onStageClick(no) {
    if (isBusy()) return;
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
    S.paused = false;
    S.activeIdx = null; S.failIdx = null;
    S.hintIdx = 0; S.lastHint = null;
    S.guideInfo = null;
    // 유도선 기본값: 1~10 ON, 11~20 OFF (수동 토글 기록이 있으면 그 값 사용)
    if (typeof S.guideOverrides[no] === 'boolean') S.guideOn = S.guideOverrides[no];
    else S.guideOn = no <= 10;
    const saved = S.progress.collected[no] || { stars: [], chests: [] };
    S.collected = { stars: [...saved.stars], chests: [...saved.chests] };
    S.progress.current = no;
    saveProgress();

    hideOverlays();
    setControlsLocked(false);
    document.body.classList.remove('is-playing', 'is-paused');
    refreshPlaybackUI();
    updateGuideButtons();
    updateSpeedButtons();
    renderSidebar();
    buildBoardDOM();
    renderMission();
    renderQueue();
    updateCounters();
    layoutBoard();
    setCaption('화살표를 눌러 명령을 만들고, 출발을 눌러요!');
    if (window.ScooterGame) window.ScooterGame.lastVoice = null;

    if (opts.announce !== false) {
      const key = 'mission_' + String(no).padStart(2, '0');
      S.missionTimer = setTimeout(() => {
        if (S.stageNo === no && !isBusy() && S.phase === 'plan') Sound.speak(key);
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
    const fname = FRIEND_NAME[st.friend] || '동물 친구';
    const part = FRIEND_PARTICLE[st.friend] || '를';
    const hintBtn = $('#friendHintBtn');
    if (hintBtn) hintBtn.setAttribute('aria-label', fname + '에게 힌트 듣기');
    const ht = $('#hintText');
    if (ht) ht.textContent = fname + part + ' 눌러 힌트를 들어요!';
    const fh = $('#failHint');
    if (fh) fh.textContent = '';
    $$('#ratingStars .rate-star').forEach((im, i) => im.classList.toggle('earned', i < (S.progress.completed[st.no] || 0)));
  }

  // ---------------------------------------------------------- 보드 DOM
  function buildBoardDOM() {
    const st = S.stage;
    const n = st.size;
    const board = $('#board');
    board.style.setProperty('--n', n);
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
    html += '<div id="guideLayer" data-on="0" data-level="full" data-visible="0"></div>' +
      '<div id="previewLayer"></div><div id="cursorRing"></div>' +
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
    if (!S.spritesSeen.includes(name)) S.spritesSeen.push(name);
  }

  function flashTurn(dir) {
    const hero = $('#hero');
    if (!hero) return;
    if (dir !== 'left' && dir !== 'right') return;
    hero.classList.remove('turn-left', 'turn-right');
    void hero.offsetWidth;
    hero.classList.add(dir === 'left' ? 'turn-left' : 'turn-right');
    clearTimeout(S.turnTimer);
    S.turnTimer = setTimeout(() => {
      const h = $('#hero');
      if (h) h.classList.remove('turn-left', 'turn-right');
    }, 260);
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
    renderGuide();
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

  // ---------------------------------------------------------- 경로 시뮬레이션 / 유도선 계산
  function solutionPath() {
    const st = S.stage;
    const out = [];
    if (!st) return out;
    let r = st.start[0], c = st.start[1];
    out.push({ r, c, dir: null, idx: 0 });
    (st.solution || []).forEach((d, i) => {
      const info = DIR_INFO[d];
      if (!info) return;
      r += info.dr; c += info.dc;
      out.push({ r, c, dir: d, idx: i + 1 });
    });
    return out;
  }

  function simulateQueue() {
    const st = S.stage;
    const result = { cells: [], end: { r: st.start[0], c: st.start[1] }, status: 'ok', hitStep: -1, hitR: null, hitC: null };
    const n = st.size;
    const blocked = blockedSet();
    let r = st.start[0], c = st.start[1];
    for (let i = 0; i < S.queue.length; i++) {
      const d = S.queue[i];
      const info = DIR_INFO[d];
      if (!info) continue;
      const nr = r + info.dr, nc = c + info.dc;
      const out = nr < 0 || nr >= n || nc < 0 || nc >= n;
      if (out) { result.status = 'oob'; result.hitStep = i; result.hitR = nr; result.hitC = nc; break; }
      if (blocked.has(nr + ',' + nc)) { result.status = 'hit'; result.hitStep = i; result.hitR = nr; result.hitC = nc; break; }
      r = nr; c = nc;
      result.cells.push({ r, c, dir: d, step: i });
      result.end = { r, c };
      if (isGoalCell(r, c)) break;
    }
    return result;
  }

  function nearestSolutionIndex(sol, pos) {
    let best = 0, bestScore = Infinity;
    for (let i = 0; i < sol.length; i++) {
      const dist = Math.abs(sol[i].r - pos.r) + Math.abs(sol[i].c - pos.c);
      const score = dist * 1000 + (i === 0 ? 0 : 100) * 0 + i * 0.5;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  function computeGuide() {
    if (!S.stage) return { on: false, level: S.guideLevel, from: null, cells: [], arrows: [], solutionIndex: 0 };
    const sol = solutionPath();
    const sim = simulateQueue();
    const k = nearestSolutionIndex(sol, sim.end);
    let from = sol[k] || sol[0];
    let cells = [];
    let arrows = [];
    if (S.guideLevel === 'full') {
      from = sol[0];
      cells = sol.slice(1).map(c => ({ r: c.r, c: c.c, dir: c.dir, pathIdx: c.idx }));
      for (let i = 1; i < sol.length; i++) {
        const prevDir = i === 1 ? null : sol[i - 1].dir;
        if (i === 1 || sol[i].dir !== prevDir) {
          arrows.push({ r: sol[i].r, c: sol[i].c, dir: sol[i].dir, pathIdx: i, corner: i > 1 });
        }
      }
    } else if (S.guideLevel === 'next3') {
      const upto = Math.min(sol.length - 1, k + 3);
      for (let i = k + 1; i <= upto; i++) cells.push({ r: sol[i].r, c: sol[i].c, dir: sol[i].dir, pathIdx: i });
      for (let i = k + 1; i <= upto; i++) {
        const prevDir = i - 1 >= 1 ? sol[i - 1].dir : null;
        if (i === k + 1 || (i > 1 && sol[i].dir !== prevDir)) {
          arrows.push({ r: sol[i].r, c: sol[i].c, dir: sol[i].dir, pathIdx: i, corner: i > k + 1 });
        }
      }
    } else {
      const i = k + 1;
      if (i < sol.length) {
        cells.push({ r: sol[i].r, c: sol[i].c, dir: sol[i].dir, pathIdx: i });
        arrows.push({ r: sol[i].r, c: sol[i].c, dir: sol[i].dir, pathIdx: i, corner: false });
      }
    }
    return { on: S.guideOn, level: S.guideLevel, from: { r: from.r, c: from.c }, cells, arrows, solutionIndex: k };
  }

  function arrowSvg(dir, outlined) {
    const deg = { up: 0, right: 90, down: 180, left: 270 }[dir] || 0;
    const stroke = outlined ? ' stroke="#fff" stroke-width="1.3" stroke-linejoin="round" paint-order="stroke"' : '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(' + deg + 'deg)"><path d="M12 3.2 4.9 11.3h4.4v7h5.4v-7h4.4z" fill="currentColor"' + stroke + '/></svg>';
  }

  function renderGuide() {
    const layer = $('#guideLayer');
    if (!layer || !S.stage) return;
    layer.dataset.on = S.guideOn ? '1' : '0';
    layer.dataset.level = S.guideLevel;
    const visible = S.guideOn && (S.phase === 'plan' || S.phase === 'fail');
    layer.dataset.visible = visible ? '1' : '0';
    if (!visible) {
      layer.innerHTML = '';
      S.guideInfo = null;
      return;
    }
    const g = computeGuide();
    S.guideInfo = g;
    const ts = S.geom.ts, bw = S.geom.bw;
    let html = '';
    if (g.cells.length && ts > 0) {
      const pts = [g.from, ...g.cells];
      let dots = '';
      for (let i = 0; i < pts.length - 1; i++) {
        const a = cellCenterPx(pts[i].r, pts[i].c), b = cellCenterPx(pts[i + 1].r, pts[i + 1].c);
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        const spacing = ts * 0.30;
        const cnt = Math.max(1, Math.round(len / spacing));
        for (let j = 1; j <= cnt; j++) {
          const t = j / cnt;
          const cx = a.x + dx * t, cy = a.y + dy * t;
          dots += '<circle class="guide-dot" data-r="' + pts[i + 1].r + '" data-c="' + pts[i + 1].c + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + Math.max(2.2, ts * 0.062).toFixed(1) + '"/>';
        }
      }
      html += '<svg class="guide-svg" viewBox="0 0 ' + bw + ' ' + bw + '" width="' + bw + '" height="' + bw + '" aria-hidden="true">' + dots + '</svg>';
    }
    g.arrows.forEach(a => {
      const p = cellCenterPx(a.r, a.c);
      const sz = Math.min(ts * 0.48, 64);
      html += '<div class="guide-arrow' + (a.corner ? ' corner' : '') + '" data-dir="' + a.dir + '" data-path-idx="' + a.pathIdx + '" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px;width:' + sz.toFixed(1) + 'px;height:' + sz.toFixed(1) + 'px">' + arrowSvg(a.dir) + '</div>';
    });
    layer.innerHTML = html;
    layer.dataset.cells = String(g.cells.length);
    layer.dataset.arrows = String(g.arrows.length);
  }

  // ---------------------------------------------------------- 경로 미리보기 (초록 점선/빨강/경고/별)
  function renderPreview() {
    const layer = $('#previewLayer');
    if (!layer || !S.stage) return;
    layer.innerHTML = '';
    layer.dataset.hasHit = '0';
    layer.dataset.hasOob = '0';
    layer.dataset.steps = '0';
    layer.dataset.starHits = '0';
    if (S.phase === 'running' || S.phase === 'paused' || S.phase === 'success') return;
    const st = S.stage;
    const n = st.size;
    const ts = S.geom.ts;
    const bw = S.geom.bw;
    if (!(ts > 0)) return;
    const blocked = blockedSet();
    const gotStars = new Set(S.collected.stars);
    let r = st.start[0], c = st.start[1];
    const steps = [];
    let hit = null, oob = null;
    for (let i = 0; i < S.queue.length; i++) {
      const dir = S.queue[i];
      const info = DIR_INFO[dir];
      const nr = r + info.dr, nc = c + info.dc;
      const out = nr < 0 || nr >= n || nc < 0 || nc >= n;
      if (out) { oob = { step: i, dir, r, c }; break; }
      if (blocked.has(nr + ',' + nc)) { hit = { step: i, dir, r, c, tr: nr, tc: nc }; break; }
      r = nr; c = nc;
      steps.push({ step: i, dir, r, c });
      if (isGoalCell(r, c)) break;
    }
    let html = '';
    let starHits = 0;
    if (steps.length) {
      let dots = '';
      let prev = { r: st.start[0], c: st.start[1] };
      steps.forEach(s => {
        const a = cellCenterPx(prev.r, prev.c), b = cellCenterPx(s.r, s.c);
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        const spacing = ts * 0.28;
        const cnt = Math.max(1, Math.round(len / spacing));
        for (let j = 1; j <= cnt; j++) {
          const t = j / cnt;
          dots += '<circle class="prev-dot" cx="' + (a.x + dx * t).toFixed(1) + '" cy="' + (a.y + dy * t).toFixed(1) + '" r="' + Math.max(2, ts * 0.045).toFixed(1) + '"/>';
        }
        prev = s;
      });
      html += '<svg class="prev-svg" viewBox="0 0 ' + bw + ' ' + bw + '" width="' + bw + '" height="' + bw + '" aria-hidden="true">' + dots + '</svg>';
    }
    steps.forEach(s => {
      const p = cellCenterPx(s.r, s.c);
      html += '<div class="prev-step" data-step="' + s.step + '" data-dir="' + s.dir + '" data-r="' + s.r + '" data-c="' + s.c + '" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px;width:' + (ts * .82).toFixed(1) + 'px;height:' + (ts * .82).toFixed(1) + 'px">' +
        arrowSvg(s.dir, true) + '</div>';
      const starIdx = st.stars.findIndex(pp => pp[0] === s.r && pp[1] === s.c);
      if (starIdx >= 0 && !gotStars.has(starIdx)) {
        starHits++;
        html += '<div class="prev-star" data-step="' + s.step + '" data-star="' + starIdx + '" style="left:' + (p.x + ts * 0.30).toFixed(1) + 'px;top:' + (p.y - ts * 0.30).toFixed(1) + 'px;width:' + (ts * .46).toFixed(1) + 'px;height:' + (ts * .46).toFixed(1) + 'px"><img src="' + (OBJ.star || '') + '" alt="별" draggable="false"></div>';
      }
    });
    if (hit) {
      const p = cellCenterPx(hit.tr, hit.tc);
      html += '<div class="prev-hit" data-step="' + hit.step + '" data-dir="' + hit.dir + '" data-r="' + hit.tr + '" data-c="' + hit.tc + '" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px;width:' + (ts * .9).toFixed(1) + 'px;height:' + (ts * .9).toFixed(1) + 'px">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg></div>';
      layer.dataset.hasHit = '1';
    }
    if (oob) {
      const p = cellCenterPx(oob.r, oob.c);
      const info = DIR_INFO[oob.dir];
      html += '<div class="prev-warn" data-step="' + oob.step + '" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px;width:' + (ts * .88).toFixed(1) + 'px;height:' + (ts * .88).toFixed(1) + 'px"></div>';
      const ex = p.x + info.dc * ts * 0.30, ey = p.y + info.dr * ts * 0.30;
      html += '<div class="prev-oob" data-step="' + oob.step + '" data-dir="' + oob.dir + '" data-r="' + oob.r + '" data-c="' + oob.c + '" style="left:' + ex.toFixed(1) + 'px;top:' + ey.toFixed(1) + 'px;width:' + (ts * .58).toFixed(1) + 'px;height:' + (ts * .58).toFixed(1) + 'px">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 22 20.4H2z" fill="#ffc531" stroke="#8a4b00" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8.4v6.2" stroke="#6b3a00" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.3" r="1.35" fill="#6b3a00"/></svg></div>';
      layer.dataset.hasOob = '1';
    }
    layer.innerHTML = html;
    layer.dataset.steps = String(steps.length);
    layer.dataset.starHits = String(starHits);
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
      html += '<div class="' + cls.join(' ') + '" data-idx="' + i + '" data-state="' + (d ? 'planned' : '') + '"><span class="qnum">' + (i + 1) + '</span>' +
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

  function setQueueMarks(activeIdx, failed) {
    const slots = $$('#queueSlots .qslot');
    slots.forEach((el, i) => {
      const filled = i < S.queue.length;
      let state = '';
      if (filled && activeIdx != null) {
        if (i < activeIdx) state = 'done';
        else if (i === activeIdx) state = failed ? 'failed' : 'active';
        else state = 'pending';
      } else if (filled) {
        state = 'planned';
      }
      el.dataset.state = state;
      el.classList.toggle('done', state === 'done');
      el.classList.toggle('active', state === 'active' || state === 'failed');
      el.classList.toggle('failed', state === 'failed');
      el.classList.toggle('pending', state === 'pending');
      el.classList.toggle('planned', state === 'planned');
    });
  }

  function refreshPlaybackUI() {
    const active = S.phase === 'running' || S.phase === 'paused';
    const paused = S.phase === 'paused';
    const row = $('#playbackRow');
    if (row) row.hidden = !active;
    document.body.classList.toggle('is-playing', active);
    document.body.classList.toggle('is-paused', paused);
    const pb = $('#pauseBtn'), pl = $('#pauseLabel');
    if (pb && pl) {
      pl.textContent = paused ? '이어서 실행' : '일시정지';
      pb.dataset.mode = paused ? 'resume' : 'pause';
      pb.classList.toggle('resume', paused);
      pb.setAttribute('aria-label', paused ? '이어서 실행' : '일시정지');
    }
    const qt = $('#queueTitle');
    if (qt) {
      if (paused) qt.innerHTML = '<span class="qt-paused">일시정지!</span> 이어서 실행을 눌러요';
      else if (active) qt.innerHTML = '출발! 명령대로 움직여요';
      else qt.innerHTML = '내가 만든 명령 <span>(순서대로 이동해요)</span>';
    }
  }

  function updateCounters() {
    const st = S.stage;
    if (!st) return;
    $('#starCounterText').textContent = '× ' + S.collected.stars.length + '/' + st.stars.length;
    $('#chestCounterText').textContent = '× ' + S.collected.chests.length + '/' + st.chests.length;
    const rating = S.progress.completed[st.no] || 0;
    $$('#ratingStars .rate-star').forEach((im, i) => im.classList.toggle('earned', i < rating));
  }

  // ---------------------------------------------------------- 유도선 · 속도 버튼
  function updateGuideButtons() {
    const tg = $('#guideToggle');
    if (tg) {
      tg.classList.toggle('on', S.guideOn);
      tg.classList.toggle('off', !S.guideOn);
      tg.setAttribute('aria-pressed', String(S.guideOn));
      const gt = $('#guideOnText');
      if (gt) gt.textContent = S.guideOn ? 'ON' : 'OFF';
    }
    $$('#guideLevels .seg-btn').forEach(b => {
      const sel = b.dataset.guideLevel === S.guideLevel;
      b.classList.toggle('selected', sel);
      b.setAttribute('aria-pressed', String(sel));
    });
  }
  function updateSpeedButtons() {
    $$('#speedBtns .speed-btn').forEach(b => {
      const sel = b.dataset.speed === S.speedKey;
      b.classList.toggle('selected', sel);
      b.setAttribute('aria-pressed', String(sel));
    });
  }
  function setGuideOn(on) {
    S.guideOn = !!on;
    if (S.stageNo) S.guideOverrides[S.stageNo] = S.guideOn;
    saveSettings();
    updateGuideButtons();
    renderGuide();
    Sound.sfx('click');
    setCaption(S.guideOn ? '점선 안내를 켰어요!' : '점선 안내를 껐어요!');
  }
  function onGuideToggle() {
    if (!S.stage) return;
    setGuideOn(!S.guideOn);
  }
  function setGuideLevel(level) {
    if (!GUIDE_LEVELS.some(g => g.id === level)) return;
    S.guideLevel = level;
    saveSettings();
    updateGuideButtons();
    renderGuide();
    Sound.sfx('click');
    const lab = GUIDE_LEVELS.find(g => g.id === level).aria;
    setCaption(S.guideOn ? ('유도선 도움: ' + lab) : (lab + ' — 점선 안내가 꺼져 있어요'));
  }
  function setSpeedPreset(key) {
    if (!SPEED_PRESETS[key]) return;
    S.speedKey = key;
    S.speed = SPEED_PRESETS[key].mult;
    applySpeedCss();
    saveSettings();
    updateSpeedButtons();
    Sound.sfx('click');
    setCaption('실행 속도: ' + SPEED_PRESETS[key].label);
  }

  // ---------------------------------------------------------- 동물 친구 힌트
  function buildHints(kind) {
    const st = S.stage;
    if (!st) return ['한 번 더 해볼까?'];
    const sim = simulateQueue();
    const sol = solutionPath();
    const k = nearestSolutionIndex(sol, sim.end);
    const nextDir = sol[k + 1] ? sol[k + 1].dir : null;
    const remainingStars = st.stars.length - S.collected.stars.length;
    const remainingChests = st.chests.length - S.collected.chests.length;
    const list = [];
    if (kind === 'fail') {
      list.push('길을 다시 찾아보자!');
      list.push('한 번 더 해볼까?');
      if (remainingStars > 0) list.push('별이 저쪽에 있어!');
      if (nextDir) list.push('다음에는 ' + DIR_KO[nextDir] + '으로 가볼까?');
      if (remainingChests > 0) list.push('보물상자가 숨어 있어!');
      return list;
    }
    if (sim.status === 'hit') list.push('앞이 막혀 있어! 다른 길을 찾아보자!');
    if (sim.status === 'oob') list.push('지도 밖으로는 갈 수 없어!');
    if (remainingChests > 0 && S.collected.chests.length === 0) list.push('보물상자가 숨어 있어!');
    if (remainingStars > 0 && (S.collected.stars.length > 0 || st.stars.length >= 2)) list.push('별이 저쪽에 있어!');
    if (nextDir) list.push('다음에는 ' + DIR_KO[nextDir] + '으로 가볼까?');
    if (S.guideOn) list.push('점선을 따라가 봐!');
    if (S.queue.length > 0 && st.solution && S.queue.length >= st.solution.length) list.push('명령을 다 만들었어!');
    list.push('한 번 더 해볼까?');
    return list;
  }

  function showFriendHint(kind, opts) {
    opts = opts || {};
    const st = S.stage;
    if (!st) return null;
    const friend = st.friend || 'rabbit';
    const name = FRIEND_NAME[friend] || '친구';
    const list = buildHints(kind || 'tap');
    let text;
    if (kind === 'fail') text = list[0];
    else { text = list[S.hintIdx % list.length]; S.hintIdx++; }
    const display = name + ': "' + text + '"';
    S.lastHint = { friend, name, text, display, kind: kind || 'tap' };
    const ht = $('#hintText');
    if (ht) ht.textContent = text;
    const hl = $('#hintLine');
    if (hl) { hl.classList.remove('pulse'); void hl.offsetWidth; hl.classList.add('pulse'); }
    if (kind === 'fail') { const fh = $('#failHint'); if (fh) fh.textContent = display; }
    if (!opts.silentCaption) setCaption(display);
    return S.lastHint;
  }

  function onFriendTap() {
    if (isBusy() || !S.stage) return;
    if (S.overlays.success) return;
    Sound.unlock();
    Sound.sfx('tap');
    showFriendHint('tap');
  }

  // ---------------------------------------------------------- 명령 입력
  function onDir(dir) {
    if (isBusy() || S.phase === 'success') return;
    if (S.overlays.fail) closeFail(true);
    if (S.phase !== 'plan') S.phase = 'plan';
    Sound.unlock();
    if (S.queue.length >= MAX_QUEUE) {
      shakeEl($('#queueSlots'));
      Sound.sfx('bump');
      showToast('명령은 여기까지 만들 수 있어요!');
      return;
    }
    const prevFacing = S.facing;
    S.queue.push(dir);
    S.facing = DIR_INFO[dir].idle;
    setHeroSprite(DIR_INFO[dir].idle);
    if (DIR_INFO[dir].idle !== prevFacing) flashTurn(dir);
    Sound.sfx('tap');
    Sound.speak(DIR_INFO[dir].voice);
    renderQueue(true);
    renderPreview();
    renderGuide();
  }

  function onUndo() {
    if (isBusy() || S.phase === 'success') return;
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
    renderGuide();
  }

  function onClear() {
    if (isBusy() || S.phase === 'success') return;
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
    renderGuide();
  }

  // ---------------------------------------------------------- 실행
  async function onGo() {
    if (isBusy() || S.phase === 'success') return;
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
    const ids = ['undoBtn', 'clearBtn', 'goBtn', 'btnUp', 'btnDown', 'btnLeft', 'btnRight', 'helpBtn', 'homeBtn', 'fieldGuideBtn'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.disabled = locked; });
    $$('#stageList .stage-btn').forEach(b => { b.disabled = locked; });
    document.body.classList.toggle('is-running', locked);
  }

  function pauseRun() {
    if (S.phase !== 'running') return;
    S.phase = 'paused';
    S.paused = true;
    Sound.stopVoice();
    Sound.sfx('click');
    refreshPlaybackUI();
    renderGuide();
    setCaption('일시정지! 이어서 실행을 누르면 계속해요.');
  }
  function resumeRun() {
    if (S.phase !== 'paused') return;
    S.paused = false;
    S.phase = 'running';
    Sound.sfx('click');
    refreshPlaybackUI();
    setCaption('이어서 출발!');
  }
  function restartRun() {
    if (!(S.phase === 'running' || S.phase === 'paused')) return;
    S.paused = false;
    Sound.sfx('click');
    runQueue();
  }

  async function runQueue() {
    const myRun = ++S.runId;
    S.running = true;
    S.paused = false;
    S.phase = 'running';
    S.activeIdx = 0;
    S.failIdx = null;
    setControlsLocked(true);
    refreshPlaybackUI();
    document.body.classList.remove('is-paused');
    $('#previewLayer').innerHTML = '';
    renderGuide();
    // 시작 위치로 되돌리기
    S.r = S.stage.start[0]; S.c = S.stage.start[1];
    positionHero(false); positionCursor();
    setQueueMarks(0);
    setHeroSprite('start');
    removeHeroAnims();
    const hero = $('#hero');
    hero.classList.add('start-pop');
    Sound.speak('go');
    Sound.sfx('go');
    await wait(420);
    hero.classList.remove('start-pop');
    if (myRun !== S.runId) return;

    for (let i = 0; i < S.queue.length; i++) {
      if (myRun !== S.runId) return;
      S.activeIdx = i;
      const dir = S.queue[i];
      const info = DIR_INFO[dir];
      const nr = S.r + info.dr, nc = S.c + info.dc;
      const n = S.stage.size;
      const out = nr < 0 || nr >= n || nc < 0 || nc >= n;
      const blocked = !out && blockedSet().has(nr + ',' + nc);
      setQueueMarks(i);
      removeHeroAnims();
      if (out || blocked) {
        S.failIdx = i;
        setQueueMarks(i, true);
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
      if (dir === 'left' || dir === 'right') flashTurn(dir);
      Sound.speak(info.voice);
      Sound.sfx('step');
      S.r = nr; S.c = nc;
      positionHero(true);
      positionCursor();
      await wait(430);
      if (myRun !== S.runId) return;
      hero.classList.remove('moving');
      S.activeIdx = i + 1;
      setQueueMarks(i + 1);
      setHeroSprite(info.idle);
      // 수집 판정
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
    setHeroSprite('surprised');
    await wait(280);
    if (myRun !== S.runId) return;
    await fail('short');
  }

  function removeHeroAnims() {
    const hero = $('#hero');
    if (!hero) return;
    ['moving', 'bump-up', 'bump-down', 'bump-left', 'bump-right', 'start-pop', 'arrive-pop', 'turn-left', 'turn-right'].forEach(c => hero.classList.remove(c));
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
    burst.innerHTML = '<img class="mini-float" src="' + (OBJ.star || '') + '" alt="">';
    board.appendChild(burst);
    setTimeout(() => { if (burst.parentNode) burst.parentNode.removeChild(burst); }, 850 * S.speed + 80);
  }

  // ---------------------------------------------------------- 성공
  async function success() {
    const st = S.stage;
    S.phase = 'success';
    S.running = false;
    S.paused = false;
    S.activeIdx = S.queue.length;
    setQueueMarks(S.queue.length);
    refreshPlaybackUI();
    setHeroSprite('celebrate');
    Sound.sfx('success');
    Sound.speak('success');
    await wait(520);

    const gotStars = S.collected.stars.length;
    const totalStars = st.stars.length;
    const allStars = totalStars > 0 && gotStars >= totalStars;
    const kind = allStars ? 'perfect' : 'basic';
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
    if (st.friend) renderSidebar();

    const finale = st.no === 20;
    const modal = $('#successOverlay .success-modal');
    modal.classList.toggle('finale', finale);
    modal.dataset.successKind = kind;
    $('#successTitle').textContent = finale ? '숲속 대모험 완료!' : (allStars ? '완벽한 탐험!' : '기본 성공!');
    const kindEl = $('#successKind');
    kindEl.dataset.kind = kind;
    kindEl.textContent = allStars ? '완벽한 탐험 · 별 모두 수집' : '기본 성공 · 깃발 도착';
    $('#successSub').textContent = allStars
      ? (finale ? '별과 보물을 모두 모았어요! 정말 대단해요!' : '도착하고 별도 모두 모았어요! 정말 멋져요!')
      : '깃발에 도착했어요! 별을 모두 모으면 완벽한 탐험이 돼요!';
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
    setCaption(allStars ? '완벽한 탐험! 별을 모두 모았어요!' : '기본 성공! 깃발에 도착했어요!');
    // 칭찬 한 번 더
    const myRun = S.runId;
    setTimeout(() => {
      if (myRun === S.runId && S.overlays.success) Sound.speak('praise');
    }, 1700);
    S.lastSuccess = { no: st.no, rating: newRating, stars: gotStars, chests: S.collected.chests.length, perfect: allStars, kind };
    if (window.ScooterGame) window.ScooterGame.lastSuccess = S.lastSuccess;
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
    S.paused = false;
    setHeroSprite('surprised');
    removeHeroAnims();
    refreshPlaybackUI();
    renderGuide();
    const blocked = kind === 'blocked';
    const title = blocked ? '앗! 길이 막혔네.' : '앗! 아직 도착하지 못했어.';
    $('#failTitle').textContent = title;
    $('#failText').textContent = '다시 해볼까?';
    const hint = showFriendHint('fail', { silentCaption: true });
    Sound.speak(blocked ? 'oops' : 'retry');
    await wait(340);
    $('#failOverlay').hidden = false;
    S.overlays.fail = true;
    setControlsLocked(true);
    setCaption(title + (hint ? ' ' + hint.display : ' 다시 해볼까?'));
  }

  function closeFail(resetToStart) {
    $('#failOverlay').hidden = true;
    S.overlays.fail = false;
    if (resetToStart !== false) {
      S.phase = 'plan';
      S.paused = false;
      S.r = S.stage.start[0]; S.c = S.stage.start[1];
      S.facing = 'front';
      S.activeIdx = null; S.failIdx = null;
      removeHeroAnims();
      setHeroSprite('front');
      positionHero(false);
      positionCursor();
      setControlsLocked(false);
      setQueueMarks(null);
      refreshPlaybackUI();
      renderQueue();
      renderGuide();
      renderPreview();
      setCaption('명령을 고쳐서 다시 출발해 봐요!');
    }
  }

  // ---------------------------------------------------------- 오버레이
  function hideOverlays() {
    ['help', 'home', 'success', 'fail', 'fieldGuide'].forEach(k => {
      const id = k + 'Overlay';
      const el = document.getElementById(id);
      if (el) el.hidden = true;
      S.overlays[k] = false;
    });
    const c = $('#confettiLayer'); if (c) c.innerHTML = '';
  }

  function openHelp() {
    if (isBusy()) return;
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
    if (isBusy()) return;
    Sound.unlock();
    Sound.sfx('click');
    hideOverlays();
    setControlsLocked(false);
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

  // ---------------------------------------------------------- 탐험 도감
  function computeFieldGuide() {
    const stages = WORLD.stages || [];
    let gotStars = 0, totalStars = 0, gotChests = 0, totalChests = 0, doneCount = 0;
    const perStage = stages.map(st => {
      const col = S.progress.collected[st.no] || { stars: [], chests: [] };
      const rating = S.progress.completed[st.no] || 0;
      gotStars += col.stars.length; totalStars += st.stars.length;
      gotChests += col.chests.length; totalChests += st.chests.length;
      if (rating > 0) doneCount++;
      return {
        no: st.no, title: st.title, friend: st.friend, rating, done: rating > 0, current: st.no === S.stageNo,
        stars: col.stars.length, totalStars: st.stars.length, chests: col.chests.length, totalChests: st.chests.length,
      };
    });
    const friends = ['rabbit', 'fox', 'bear', 'squirrel'].map(id => {
      const fs = stages.filter(s => s.friend === id);
      const met = fs.filter(s => (S.progress.completed[s.no] || 0) > 0);
      return { id, name: FRIEND_NAME[id], met: met.length > 0, metCount: met.length, total: fs.length, stages: met.map(s => s.no) };
    });
    const treasures = [];
    stages.forEach(st => (st.chests || []).forEach((pos, j) => {
      const col = S.progress.collected[st.no] || { chests: [] };
      treasures.push({ stage: st.no, idx: j, got: col.chests.includes(j) });
    }));
    const worlds = (WORLDS || []).map(w => {
      const ws = w.stages || [];
      const done = ws.filter(s => (S.progress.completed[s.no] || 0) > 0).length;
      return { no: w.no, name: w.name, short: w.short || w.name, ready: !!w.ready, range: w.range, done, total: ws.length };
    });
    return {
      stars: { got: gotStars, total: totalStars },
      chests: { got: gotChests, total: totalChests },
      completed: { done: doneCount, total: stages.length },
      stages: perStage,
      friends,
      friendsMet: friends.filter(f => f.met).length,
      treasures,
      worlds,
    };
  }

  function renderFieldGuide() {
    const fg = computeFieldGuide();
    const sum = $('#fgSummary');
    if (sum) {
      sum.innerHTML =
        '<span class="fg-chip"><img src="' + (OBJ.star || '') + '" alt="">모은 별 <b>' + fg.stars.got + '/' + fg.stars.total + '</b></span>' +
        '<span class="fg-chip"><img src="' + (OBJ.chest_closed || '') + '" alt="">발견한 보물 <b>' + fg.chests.got + '/' + fg.chests.total + '</b></span>' +
        '<span class="fg-chip"><span class="fg-flag-ic">🚩</span>완료한 단계 <b>' + fg.completed.done + '/' + fg.completed.total + '</b></span>' +
        '<span class="fg-chip"><img src="' + (OBJ.rabbit || '') + '" alt="">만난 친구 <b>' + fg.friendsMet + '/' + fg.friends.length + '</b></span>';
    }
    const fr = $('#fgFriends');
    if (fr) {
      fr.innerHTML = fg.friends.map(f =>
        '<div class="fg-friend ' + (f.met ? 'met' : 'unmet') + '" data-friend="' + f.id + '" data-met="' + (f.met ? '1' : '0') + '">' +
          '<div class="fg-friend-face"><img src="' + (OBJ[f.id] || '') + '" alt=""></div>' +
          '<b>' + f.name + '</b>' +
          '<span>' + (f.met ? ('만났어요! ' + f.metCount + '단계') : '아직 못 만났어요') + '</span>' +
        '</div>').join('');
    }
    const tr = $('#fgTreasures');
    if (tr) {
      const gotCount = fg.treasures.filter(t => t.got).length;
      tr.innerHTML =
        '<div class="fg-treasure-summary">보물상자 <b>' + gotCount + '/' + fg.treasures.length + '개</b> 발견</div>' +
        '<div class="fg-treasure-list">' + fg.treasures.map(t =>
          '<div class="fg-treasure ' + (t.got ? 'got' : 'miss') + '" data-stage="' + t.stage + '">' +
            '<img src="' + (t.got ? (OBJ.chest_open || '') : (OBJ.chest_closed || '')) + '" alt="">' +
            '<span>스테이지 ' + t.stage + '</span><b>' + (t.got ? '발견!' : '아직') + '</b>' +
          '</div>').join('') + '</div>';
    }
    const wo = $('#fgWorlds');
    if (wo) {
      wo.innerHTML = fg.worlds.map(w => {
        const pct = w.total ? Math.round(w.done / w.total * 100) : 0;
        return '<div class="fg-world ' + (w.ready ? 'ready' : 'locked') + '">' +
          '<div class="fg-world-top"><span>월드 ' + w.no + ' · ' + w.short + '</span><b>' + (w.ready ? (w.done + '/' + w.total + ' 완료') : '준비 중') + '</b></div>' +
          '<div class="fg-world-bar"><div style="width:' + pct + '%"></div></div>' +
        '</div>';
      }).join('');
    }
    const stg = $('#fgStages');
    if (stg) {
      stg.innerHTML = fg.stages.map(s => {
        let stars = '';
        for (let k = 0; k < 3; k++) stars += '<img class="fg-star' + (k < s.rating ? '' : ' off') + '" src="' + (OBJ.star || '') + '" alt="">';
        return '<div class="fg-stage ' + (s.done ? 'done' : 'todo') + (s.current ? ' current' : '') + '" data-stage="' + s.no + '" data-done="' + (s.done ? '1' : '0') + '">' +
          '<span class="fg-stage-no">' + s.no + '</span>' +
          '<span class="fg-stage-stars">' + stars + '</span>' +
          '<span class="fg-stage-count"><img src="' + (OBJ.star || '') + '" alt="별">' + s.stars + '/' + s.totalStars +
            (s.totalChests ? ' <img src="' + (OBJ.chest_closed || '') + '" alt="보물">' + s.chests + '/' + s.totalChests : '') + '</span>' +
        '</div>';
      }).join('');
    }
  }

  function openFieldGuide() {
    if (isBusy()) return;
    Sound.unlock();
    Sound.sfx('click');
    hideOverlays();
    setControlsLocked(false);
    renderFieldGuide();
    $('#fieldGuideOverlay').hidden = false;
    S.overlays.fieldGuide = true;
    setCaption('탐험 도감을 펼쳤어요!');
  }
  function closeFieldGuide() {
    $('#fieldGuideOverlay').hidden = true;
    S.overlays.fieldGuide = false;
    setCaption('탐험을 계속해 볼까?');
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
    $('#pauseBtn').addEventListener('click', (e) => {
      e.preventDefault();
      if (S.phase === 'paused') resumeRun(); else pauseRun();
    });
    $('#restartBtn').addEventListener('click', (e) => { e.preventDefault(); restartRun(); });
    $('#guideToggle').addEventListener('click', (e) => { e.preventDefault(); onGuideToggle(); });
    $$('#guideLevels .seg-btn').forEach(b => b.addEventListener('click', (e) => { e.preventDefault(); setGuideLevel(b.dataset.guideLevel); }));
    $$('#speedBtns .speed-btn').forEach(b => b.addEventListener('click', (e) => { e.preventDefault(); setSpeedPreset(b.dataset.speed); }));
    $('#friendHintBtn').addEventListener('click', (e) => { e.preventDefault(); onFriendTap(); });
    $('#fieldGuideBtn').addEventListener('click', (e) => { e.preventDefault(); openFieldGuide(); });
    $('#fieldGuideCloseBtn').addEventListener('click', (e) => { e.preventDefault(); Sound.sfx('click'); closeFieldGuide(); });
    $('#fieldGuideOverlay').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeFieldGuide(); });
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
      if (S.overlays.help || S.overlays.home || S.overlays.fieldGuide) {
        if (e.key === 'Escape') {
          if (S.overlays.help) closeHelp(); else if (S.overlays.home) closeHome(); else if (S.overlays.fieldGuide) closeFieldGuide();
        }
        return;
      }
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
  }

  // ---------------------------------------------------------- 시작
  function init() {
    Sound.init();
    loadProgress();
    loadSettings();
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
      getSpritesSeen: () => [...S.spritesSeen],
      getVoiceLog: () => Sound.log.slice(),
      getSfxLog: () => Sound.sfxLog.slice(),
      getAudioInfo: () => ({ ctx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : null, buffers: Object.keys(Sound.buffers).length, bgmBuffer: !!Sound.bgmBuffer, loaded: Sound.loaded, voiceOn: Sound.voiceOn, bgmOn: Sound.bgmOn, bgmPlaying: !!Sound.bgmSrc, voiceSrc: !!Sound.voiceSrc }),
      setSpeed: (k) => {
        S.speed = Math.max(0.05, Math.min(2, Number(k) || 1));
        applySpeedCss();
      },
      setSpeedPreset,
      getSpeed: () => ({ key: S.speedKey, mult: S.speed, label: (SPEED_PRESETS[S.speedKey] || {}).label || '' }),
      setGuideOn,
      setGuideLevel,
      getGuide: () => ({ on: S.guideOn, level: S.guideLevel, levelLabel: (GUIDE_LEVELS.find(g => g.id === S.guideLevel) || {}).aria || '', visible: !!(S.guideOn && (S.phase === 'plan' || S.phase === 'fail')), info: S.guideInfo ? JSON.parse(JSON.stringify(S.guideInfo)) : null }),
      getPreviewInfo: () => {
        const layer = document.getElementById('previewLayer');
        return layer ? {
          steps: Number(layer.dataset.steps || 0), hasHit: layer.dataset.hasHit === '1', hasOob: layer.dataset.hasOob === '1',
          starHits: Number(layer.dataset.starHits || 0),
          stepEls: layer.querySelectorAll('.prev-step').length, hitEls: layer.querySelectorAll('.prev-hit').length,
          oobEls: layer.querySelectorAll('.prev-oob').length, warnEls: layer.querySelectorAll('.prev-warn').length, starEls: layer.querySelectorAll('.prev-star').length,
        } : null;
      },
      getQueueStates: () => Array.from(document.querySelectorAll('#queueSlots .qslot')).map(el => el.dataset.state || ''),
      getHint: () => (S.lastHint ? Object.assign({}, S.lastHint) : null),
      tapFriend: () => { onFriendTap(); return S.lastHint ? Object.assign({}, S.lastHint) : null; },
      getFieldGuide: () => computeFieldGuide(),
      openFieldGuide, closeFieldGuide,
      pause: pauseRun, resume: resumeRun, restart: restartRun,
      loadSettings: () => JSON.parse(localStorage.getItem(KEYS.settings) || 'null'),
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
      version: '2026-12-21-v2-guide-controls',
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
