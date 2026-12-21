// 《老友，别催了！》 v2.0 — Visual Icon-First 60fps Engine + Finger Tutorial + iPad/Phone Adapt

(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let save = loadSave();
  let selectedLevelId = 1;
  let game = null;
  let rafId = null;
  let lastTs = 0;

  // ==================== STAGE 16:9 AUTO-SCALE & iPAD / PHONE ADAPT ====================
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const ua = navigator.userAgent || '';
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const shortScreen = Math.min(window.screen.width || 9999, window.screen.height || 9999);
  const isPhone = isTouchDevice && !isIPad && shortScreen <= 540;
  const isTablet = isTouchDevice && (isIPad || shortScreen > 540);

  let autoRotatePortrait = isPhone;
  let stageRotated = false;

  function fitStage() {
    const vp = $('#viewport');
    const stage = $('#stage');
    const rect = vp.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = rect.width || (vv ? vv.width : window.innerWidth);
    const vh = rect.height || (vv ? vv.height : window.innerHeight);
    const pad = isPhone ? 0 : isTablet ? 8 : 12;

    stage.classList.toggle('is-touch', isTouchDevice);
    stage.classList.toggle('is-touch-full', isPhone);

    const rotBtn = $('#btn-rotate-toggle');
    if (rotBtn) rotBtn.classList.toggle('hidden', !isTouchDevice);

    if (isTouchDevice && vw < vh && autoRotatePortrait) {
      stageRotated = true;
      const scale = Math.min((vh - pad) / 1280, (vw - pad) / 720);
      stage.style.transform = `translate(-50%, -50%) rotate(90deg) scale(${Math.max(0.22, scale)})`;
    } else {
      stageRotated = false;
      const maxCap = isTouchDevice ? 1.5 : 1.35;
      const scale = Math.min((vw - pad) / 1280, (vh - pad) / 720, maxCap);
      stage.style.transform = `translate(-50%, -50%) scale(${Math.max(0.22, scale)})`;
    }
  }
  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', () => {
    setTimeout(fitStage, 80);
    setTimeout(fitStage, 300);
  });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fitStage).observe($('#viewport'));
  fitStage();

  // ==================== UPGRADE STATS ====================
  function getStats() {
    const u = save.upgrades;
    return {
      trayCap: u.tray >= 1 ? 4 : 3,
      sealDur: [0.58, 0.38, 0.22][u.lid] || 0.58,
      suansunMax: [6, 10, 15][u.suansun] || 6,
      suansunRefillDur: [1.5, 0.95, 0.6][u.suansun] || 1.5,
      eggMax: [3, 5, 7][u.egg] || 3,
      eggRefillDur: [2.0, 1.3, 0.85][u.egg] || 2.0,
      wokCookDur: [3.1, 2.4, 1.9][u.wok] || 3.1,
      huoAngerRate: [13, 9, 6][u.wok] || 13,
    };
  }

  // ==================== FX & MICRO-REACTIONS ====================
  function spawnFloatText(text, x, y, kind = '') {
    const el = document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    $('#fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 1050);
  }

  function showToast(text) {
    const el = document.createElement('div');
    el.className = 'toast-banner';
    el.textContent = text;
    $('#fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 1850);
  }

  let aqiTimer = null;
  function aqiPop(text, cheer = false) {
    const b = $('#aqi-bubble');
    const img = $('#aqi-dock-img');
    b.textContent = text;
    b.classList.remove('hidden');
    if (cheer) {
      img.classList.add('cheer');
      setTimeout(() => img.classList.remove('cheer'), 340);
    }
    clearTimeout(aqiTimer);
    aqiTimer = setTimeout(() => b.classList.add('hidden'), 1500);
  }

  let huoTimer = null;
  function huoPop(text, angry = false) {
    const el = $('#huo-speech');
    el.textContent = text;
    el.classList.remove('hidden');
    el.classList.toggle('anger', angry);
    clearTimeout(huoTimer);
    huoTimer = setTimeout(() => el.classList.add('hidden'), 1900);
  }

  // ==================== TITLE SCREEN & SHOP ====================
  function refreshTitleUI() {
    $('#title-coins').textContent = save.coins;
    $('#title-stars').textContent = totalStars(save);
    const sfxIco = AudioFX.isMuted() ? '🔇' : '🔊';
    const bgmIco = AudioFX.isBgmMuted() ? '🔕' : '🎵';
    $('#btn-title-mute').textContent = sfxIco;
    $('#btn-game-mute').textContent = sfxIco;
    $('#btn-title-bgm').textContent = bgmIco;
    $('#btn-game-bgm').textContent = bgmIco;
    $('#btn-title-bgm').style.opacity = AudioFX.isBgmMuted() ? '0.5' : '1';
    $('#btn-game-bgm').style.opacity = AudioFX.isBgmMuted() ? '0.5' : '1';

    const stars = totalStars(save);
    const wrap = $('#level-selector');
    wrap.innerHTML = '';
    LEVELS.forEach((lv) => {
      const unlocked = stars >= lv.unlockStars;
      const earned = save.levelStars[lv.id] || 0;
      const card = document.createElement('button');
      card.className = `level-card ${selectedLevelId === lv.id ? 'selected' : ''} ${unlocked ? '' : 'locked'}`;
      card.disabled = !unlocked;
      const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
      card.innerHTML = `
        <div class="lc-top">
          <span class="lc-code">${lv.code}</span>
          <span class="lc-stars">${unlocked ? starStr : `🔒${lv.unlockStars}★`}</span>
        </div>
        <div class="lc-name">${lv.name}</div>
      `;
      card.addEventListener('click', () => {
        AudioFX.unlock();
        AudioFX.click();
        selectedLevelId = lv.id;
        refreshTitleUI();
      });
      wrap.appendChild(card);
    });
  }

  function openShop() {
    AudioFX.unlock();
    AudioFX.click();
    renderShop();
    $('#modal-shop').classList.remove('hidden');
  }

  function renderShop() {
    $('#shop-coins').textContent = save.coins;
    const grid = $('#shop-grid');
    grid.innerHTML = '';
    UPGRADES.forEach((up) => {
      const lv = save.upgrades[up.id] || 0;
      const maxed = lv >= up.maxLevel;
      const cost = maxed ? 0 : up.costs[lv];
      const canBuy = !maxed && save.coins >= cost;
      const div = document.createElement('div');
      div.className = 'shop-item';
      div.innerHTML = `
        <div>
          <div class="si-head">
            <span class="si-title">${up.icon} ${up.name}</span>
            <span class="si-lv">${lv}/${up.maxLevel}</span>
          </div>
          <p class="si-desc">${up.desc}</p>
        </div>
        <button class="si-buy-btn ${maxed ? 'maxed' : ''}" ${maxed || !canBuy ? 'disabled' : ''}>
          ${maxed ? '✔ 满级' : `¥${cost}`}
        </button>
      `;
      div.querySelector('button').addEventListener('click', () => {
        if (maxed || save.coins < cost) return;
        save.coins -= cost;
        save.upgrades[up.id] = lv + 1;
        writeSave(save);
        AudioFX.deliverGood(2);
        renderShop();
        refreshTitleUI();
      });
      grid.appendChild(div);
    });
  }

  // ==================== INSTANT START (ZERO BLOCKING INTRO!) ====================
  function startLevel(levelId) {
    const lv = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    const stats = getStats();
    AudioFX.unlock();

    game = {
      level: lv,
      stats,
      running: true,
      paused: false,
      ended: false,
      view: 'kitchen',
      elapsed: 0,
      wave: 1,
      money: 0,
      tips: 0,
      ordersDone: 0,
      perfectCount: 0,
      combo: 0,
      maxCombo: 0,
      rating: 100,
      ticketSeq: 11,
      tutorialActive: shouldRunTutorial(save, lv.id),

      passSlots: [null, null, null, null],
      shoutQueue: [],
      wokNoodle: 'bian',
      wokTimer: 1.4,
      huoAnger: 0,
      huoStrikeTimer: 0,
      huoBoostTimer: 0,

      wb: null,
      sealing: false,
      sealProg: 0,
      spillHits: 0,

      suansunStock: stats.suansunMax,
      suansunRefilling: 0,
      eggStock: stats.eggMax,
      eggRefilling: 0,

      tray: [],
      selectedTrayIdx: -1,

      customers: [null, null, null, null],
      spawnTimer: shouldRunTutorial(save, lv.id) ? 7.0 : 2.2,
      dirtyBowls: [],
      radishCd: 0,
      groupTracker: { active: false, total: 3, done: 0, perfect: 0 },

      bloggerDone: false,
      crisisActive: false,
      crisisTimer: 0,
      chaseDone: false,
      chaseActive: false,
      chaseTimer: 0,
      groupSpawned: false,
      reviews: [],

      dirtyTickets: true,
      dirtyPass: true,
      dirtyWb: true,
      dirtyTray: true,
      dirtyHall: true,
      dirtyBowlsFlag: true,
    };

    $('#screen-title').classList.remove('active');
    $('#screen-game').classList.add('active');
    $('#modal-result').classList.add('hidden');
    $('#modal-finale').classList.add('hidden');
    $('#modal-pause').classList.add('hidden');
    $('#modal-crisis').classList.add('hidden');
    $('#global-urgent-banner').classList.add('hidden');
    $('#chase-event-layer').classList.add('hidden');
    $('#aqi-bubble').classList.add('hidden');

    $('#hud-target').textContent = lv.targetOrders;
    setView('kitchen', true);

    // Pre-populate 1 sizzling bowl + 1 first customer immediately!
    // If tutorial active: fixed easy starter bowl; otherwise freshly randomized!
    if (game.tutorialActive) {
      spawnCustomer(0, {
        charId: 'uncle',
        noodle: 'bian',
        split: true,
        want: { suansun: true, cong: false, chili: false, egg: false, soy: false },
        forbid: {},
      });
      game.passSlots[0] = { id: 1, noodle: 'bian', fresh: 100 };
    } else {
      const firstSpec = generateOrderSpec();
      spawnCustomer(0, firstSpec);
      game.passSlots[0] = { id: 1, noodle: firstSpec.noodle, fresh: 100 };
      game.wokNoodle = chooseNextWokNoodle();
    }

    AudioFX.setRainIntensity(lv.rainLevel[0]);
    AudioFX.setBgmMode('wave1');
    AudioFX.wokServe();

    renderAll();
    updateTutorialPointer();

    lastTs = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  // ==================== INTERACTIVE FIRST-ORDER FINGER GUIDE (EXACT BOX ANCHOR) ====================
  function clearTutGlow() {
    $$('.tut-glow').forEach((el) => el.classList.remove('tut-glow'));
  }

  function completeOrSkipTutorial(skipped = false) {
    save.tutDoneAt = Date.now();
    writeSave(save);
    if (game) {
      game.tutorialActive = false;
      game.spawnTimer = 1.2;
    }
    $('#tut-pointer').classList.add('hidden');
    $('#btn-skip-tut').classList.add('hidden');
    clearTutGlow();
    if (skipped) {
      AudioFX.click();
      showToast('🔥 已跳过教程（7天内免重复引导）');
    }
  }

  // Compute exact pre-transform coordinates of any DOM element inside 1280x720 #stage
  // Completely immune to CSS scale() and mobile 90deg rotate()!
  function getStageBox(el) {
    const stage = $('#stage');
    let x = 0;
    let y = 0;
    let cur = el;
    while (cur && cur !== stage) {
      x += cur.offsetLeft - cur.scrollLeft;
      y += cur.offsetTop - cur.scrollTop;
      cur = cur.offsetParent;
    }
    if (el.closest('#scene-slider') && game && game.view === 'hall') {
      x -= 1280;
    }
    return {
      x,
      y,
      w: el.offsetWidth,
      h: el.offsetHeight,
      cx: x + el.offsetWidth / 2,
      cy: y + el.offsetHeight / 2,
    };
  }

  function updateTutorialPointer() {
    const ptr = $('#tut-pointer');
    const skipBtn = $('#btn-skip-tut');
    clearTutGlow();
    if (!game || !game.running || !game.tutorialActive || game.ordersDone >= 1) {
      ptr.classList.add('hidden');
      skipBtn.classList.add('hidden');
      return;
    }
    skipBtn.classList.remove('hidden');

    let targetEl = null;
    let label = '';

    if (game.tray.length === 0) {
      if (game.view !== 'kitchen') {
        targetEl = $('#btn-goto-kitchen');
        label = '回打包台';
      } else if (!game.wb) {
        const idx = game.passSlots.findIndex((b) => b && b.noodle === 'bian');
        const slotIdx = idx >= 0 ? idx : 0;
        targetEl = $(`#pass-shelf .pass-slot[data-slot="${slotIdx}"]`);
        label = '① 点热粉';
      } else if (game.wb.box !== 'split') {
        targetEl = $('#btn-box-split');
        label = '② 选分离';
      } else if (!game.wb.toppings.suansun) {
        targetEl = $('#btn-top-suansun');
        label = '③ 加酸笋';
      } else {
        targetEl = $('#btn-seal');
        label = '④ 按住封盖!';
      }
    } else {
      if (game.view === 'kitchen') {
        targetEl = $('#btn-goto-hall');
        label = '⑤ 去前厅';
      } else {
        targetEl = $('.customer-slot[data-cslot="0"] .cust-bubble');
        label = '⑥ 点他递餐!';
      }
    }

    if (targetEl && targetEl.offsetWidth > 0) {
      targetEl.classList.add('tut-glow');
      const box = getStageBox(targetEl);
      const handEl = $('#tut-hand');
      $('#tut-pill').textContent = label;

      // Clamp X so pill never clips outside left/right stage edges
      const clampedX = Math.max(76, Math.min(1204, box.cx));
      ptr.style.left = `${clampedX}px`;

      // Prefer pointing DOWN (👇) directly onto the top of the target;
      // flip to pointing UP (👆) below target only if target is too close to the top HUD!
      if (box.y >= 150) {
        ptr.classList.remove('point-up');
        handEl.textContent = '👇';
        ptr.style.top = `${box.y - 4}px`;
      } else {
        ptr.classList.add('point-up');
        handEl.textContent = '👆';
        ptr.style.top = `${box.y + box.h + 4}px`;
      }
      ptr.classList.remove('hidden');
    } else {
      ptr.classList.add('hidden');
    }
  }

  // ==================== VIEW SWITCHING ====================
  function setView(v, instant = false) {
    if (!game) return;
    game.view = v;
    const slider = $('#scene-slider');
    if (instant) {
      slider.style.transition = 'none';
      slider.classList.toggle('in-hall', v === 'hall');
      void slider.offsetWidth;
      slider.style.transition = '';
    } else {
      slider.classList.toggle('in-hall', v === 'hall');
      AudioFX.swoosh();
    }

    const inHall = v === 'hall';
    $('#btn-goto-hall').classList.toggle('hidden', inHall);
    $('#btn-goto-kitchen').classList.toggle('hidden', !inHall);
    $('#dock-switch-text').textContent = inHall ? '⬅ 回打包台' : '前厅送餐 ➔';

    if (inHall) renderFrontHall();
    else renderTickets();
    updateTutorialPointer();
  }

  function toggleView() {
    if (!game || !game.running || game.paused || game.crisisActive) return;
    setView(game.view === 'kitchen' ? 'hall' : 'kitchen');
  }

  // ==================== ORDER GENERATION ====================
  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function generateOrderSpec(forceChar = null, isGroup = false) {
    const lvId = game.level.id;
    const w = game.wave;
    const charPool =
      lvId === 2 ? ['blogger', 'office', 'rider', 'uncle'] : lvId === 3 ? ['office', 'rider', 'office', 'uncle'] : w === 1 ? ['uncle', 'office', 'rider'] : ['rider', 'office', 'uncle', 'blogger'];
    const charId = forceChar || pickRandom(charPool);
    const noodlePool = lvId === 2 ? ['yimian', 'bian', 'yimian', 'yuan'] : w === 1 ? ['bian', 'yuan'] : ['bian', 'yuan', 'yimian'];
    const noodle = pickRandom(noodlePool);
    const isDelivery = charId === 'rider';
    const orderType = isGroup ? 'group' : isDelivery ? 'delivery' : Math.random() < 0.3 ? 'dinein' : 'takeout';
    const splitChance = lvId === 3 ? 0.72 : isDelivery ? 0.68 : w >= 2 ? 0.55 : 0.35;
    const split = orderType !== 'dinein' && Math.random() < splitChance;

    const want = {
      suansun: Math.random() < (charId === 'uncle' ? 0.9 : 0.65),
      cong: false,
      chili: false,
      egg: Math.random() < (lvId === 2 ? 0.65 : w >= 2 ? 0.5 : 0.3),
      soy: Math.random() < (w >= 2 ? 0.38 : 0.2),
    };
    const forbid = {};
    if (Math.random() < (lvId === 3 ? 0.55 : 0.36)) forbid.cong = true;
    else if (Math.random() < 0.45) want.cong = true;

    if (Math.random() < (w >= 2 ? 0.46 : 0.24)) want.chili = true;
    else if (lvId === 3 && Math.random() < 0.32) forbid.chili = true;

    if (!want.suansun && !want.cong && !want.chili && !want.egg) want.suansun = true;

    return { charId, noodle, split, orderType, want, forbid, isGroup };
  }

  function spawnCustomer(forcedSlot = -1, customSpec = null) {
    let slot = forcedSlot;
    if (slot < 0) {
      const free = [];
      for (let i = 0; i < 4; i++) if (!game.customers[i]) free.push(i);
      if (free.length === 0) return false;
      slot = pickRandom(free);
    }
    const spec = customSpec || generateOrderSpec();
    const char = CHARACTERS[spec.charId];
    const id = game.ticketSeq++;
    const maxPatience = game.level.patienceBase + (spec.charId === 'rider' ? -4 : 0) + (spec.isGroup ? 10 : 0) - (game.wave - 1) * 3;

    game.customers[slot] = {
      id,
      slot,
      charId: spec.charId,
      name: char.name,
      orderType: spec.orderType || (spec.charId === 'rider' ? 'delivery' : 'takeout'),
      isGroup: !!spec.isGroup,
      groupIndex: spec.groupIndex || 0,
      noodle: spec.noodle,
      split: spec.split,
      want: spec.want,
      forbid: spec.forbid || {},
      patience: maxPatience,
      maxPatience,
    };

    if (spec.charId === 'rider') AudioFX.scooterHorn();
    AudioFX.printer();
    game.dirtyTickets = true;
    game.dirtyHall = true;
    return true;
  }

  // ==================== UNCLE HUO WOK & PASS SHELF ====================
  function chooseNextWokNoodle() {
    if (game.shoutQueue.length > 0) return game.shoutQueue.shift();
    const demand = { bian: 0, yuan: 0, yimian: 0 };
    game.customers.forEach((c) => { if (c) demand[c.noodle]++; });
    game.passSlots.forEach((p) => { if (p) demand[p.noodle]--; });
    if (game.wb) demand[game.wb.noodle]--;
    game.tray.forEach((t) => { demand[t.noodle]--; });

    const needed = Object.entries(demand).filter(([, cnt]) => cnt > 0).sort((a, b) => b[1] - a[1]);
    if (needed.length > 0) return needed[0][0];
    const activeNoodles = game.customers.filter(Boolean).map((c) => c.noodle);
    return activeNoodles.length > 0 ? pickRandom(activeNoodles) : 'bian';
  }

  function updateWok(dt) {
    const huoWin = $('#huo-window');
    if (game.huoBoostTimer > 0) game.huoBoostTimer = Math.max(0, game.huoBoostTimer - dt);

    if (game.huoStrikeTimer > 0) {
      game.huoStrikeTimer -= dt;
      huoWin.classList.add('angry');
      huoWin.classList.remove('cooking');
      if (game.huoStrikeTimer <= 0) {
        game.huoAnger = 35;
        huoPop('继续开火！');
      }
      return;
    }

    const freeSlot = game.passSlots.findIndex((s) => s === null);
    if (freeSlot === -1) {
      huoWin.classList.remove('cooking');
      huoWin.classList.add('angry');
      game.huoAnger = Math.min(100, game.huoAnger + game.stats.huoAngerRate * dt);
      if (game.huoAnger >= 65 && Math.random() < dt * 0.5) huoPop('窗口满啦！', true);
      if (game.huoAnger >= 100) {
        game.huoStrikeTimer = 3.6;
        game.rating = Math.max(40, game.rating - 3);
        AudioFX.huoShout();
        huoPop('歇 4 秒！', true);
        showToast('🔥 窗口塞满！火叔暂停 4s');
      }
      return;
    }

    huoWin.classList.remove('angry');
    huoWin.classList.add('cooking');
    game.huoAnger = Math.max(0, game.huoAnger - 12 * dt);

    const cookSpeed = game.huoBoostTimer > 0 ? 1.45 : 1.0;
    const cookDur = game.stats.wokCookDur / cookSpeed;
    game.wokTimer += dt;
    $('#wok-prog-fill').style.width = `${Math.min(100, (game.wokTimer / cookDur) * 100)}%`;

    if (game.wokTimer >= cookDur) {
      game.wokTimer = 0;
      const cooked = game.wokNoodle;
      game.passSlots[freeSlot] = { id: Date.now() + Math.random(), noodle: cooked, fresh: 100 };
      AudioFX.wokServe();
      game.wokNoodle = chooseNextWokNoodle();
      $('#wok-current-label').textContent = NOODLES[game.wokNoodle].name;
      game.dirtyPass = true;
    }
  }

  function grabPassBowl(slotIdx) {
    if (!game || !game.running || game.paused) return;
    const bowl = game.passSlots[slotIdx];
    if (!bowl) return;
    if (game.wb) {
      AudioFX.deliverBad();
      aqiPop('先封这碗!');
      return;
    }
    game.passSlots[slotIdx] = null;
    game.wb = {
      noodle: bowl.noodle,
      box: 'normal',
      fresh: bowl.fresh,
      toppings: { suansun: false, cong: false, chili: false, egg: false, soy: false },
    };
    AudioFX.grabBowl();
    game.dirtyPass = true;
    game.dirtyWb = true;
    game.dirtyTickets = true;
    updateTutorialPointer();
  }

  // ==================== WORKBENCH & HOLD-TO-SEAL ====================
  function setWbBox(boxType) {
    if (!game || !game.running || !game.wb) return;
    game.wb.box = boxType;
    AudioFX.boxSelect(boxType === 'split');
    game.dirtyWb = true;
    game.dirtyTickets = true;
    updateTutorialPointer();
  }

  function toggleTopping(topId) {
    if (!game || !game.running || game.paused) return;
    // Allow instant click-to-refill on empty stock bins even without a bowl!
    if (topId === 'suansun' && game.suansunStock <= 0) {
      startRefillSuansun();
      return;
    }
    if (topId === 'egg' && game.eggStock <= 0) {
      startRefillEgg();
      return;
    }
    if (!game.wb) {
      AudioFX.click();
      return;
    }
    if (game.wb.toppings[topId]) {
      if (topId === 'soy') {
        game.wb.toppings.soy = false;
        AudioFX.click();
        game.dirtyWb = true;
        game.dirtyTickets = true;
      }
      return;
    }

    if (topId === 'suansun') game.suansunStock--;
    if (topId === 'egg') game.eggStock--;

    game.wb.toppings[topId] = true;
    if (topId === 'soy') AudioFX.pourDrink();
    else AudioFX.topping({ suansun: 0, cong: 1, chili: 2, egg: 3 }[topId] || 0);

    game.dirtyWb = true;
    game.dirtyTickets = true;
    updateTutorialPointer();
  }

  function startRefillSuansun() {
    if (!game || !game.running || game.suansunRefilling > 0 || game.suansunStock >= game.stats.suansunMax) return;
    game.suansunRefilling = game.stats.suansunRefillDur;
    AudioFX.click();
    aqiPop('补酸笋!');
  }

  function startRefillEgg() {
    if (!game || !game.running || game.eggRefilling > 0 || game.eggStock >= game.stats.eggMax) return;
    game.eggRefilling = game.stats.eggRefillDur;
    AudioFX.wokServe();
    aqiPop('现炸蛋!');
  }

  function scrubSpill() {
    if (!game || !game.running || game.spillHits <= 0) return;
    game.spillHits--;
    AudioFX.wipe();
    if (game.spillHits <= 0) {
      spawnFloatText('✨ 擦净!', 400, 460, 'good');
      aqiPop('干净!', true);
    }
    game.dirtyWb = true;
  }

  function discardWorkbench() {
    if (!game || !game.wb) return;
    game.wb = null;
    game.sealing = false;
    game.sealProg = 0;
    AudioFX.deliverBad();
    game.dirtyWb = true;
    game.dirtyTickets = true;
    updateTutorialPointer();
  }

  function beginSeal() {
    if (!game || !game.running || game.paused || !game.wb) return;
    if (game.tray.length >= game.stats.trayCap) {
      AudioFX.alert();
      aqiPop('托盘满啦!');
      return;
    }
    game.sealing = true;
    game.sealProg = 0;
    $('#btn-seal').classList.add('sealing');
    AudioFX.sealTick(0.1);
  }

  function endSeal(completed = false) {
    if (!game || !game.sealing) return;
    game.sealing = false;
    $('#btn-seal').classList.remove('sealing');
    const prog = game.sealProg;
    game.sealProg = 0;
    $('#seal-progress-fill').style.width = '0%';
    if (!game.wb) return;

    if (completed || prog >= 0.90) {
      AudioFX.sealSnap();
      commitWbToTray(true);
      spawnFloatText('🔒 +¥2', 390, 515, 'good');
      aqiPop('封严实!', true);
    } else if (prog >= 0.22) {
      AudioFX.spill();
      commitWbToTray(false);
      if (game.spillHits === 0) game.spillHits = 2;
      spawnFloatText('💥 漏汤!', 390, 500, 'bad');
      aqiPop('快擦油!');
    } else {
      spawnFloatText('按住不放!', 390, 515, '');
    }
    game.dirtyWb = true;
    updateTutorialPointer();
  }

  function commitWbToTray(sealedWell) {
    if (!game.wb) return;
    game.tray.push({
      id: Date.now() + Math.random(),
      noodle: game.wb.noodle,
      box: game.wb.box,
      fresh: game.wb.fresh,
      toppings: { ...game.wb.toppings },
      sealed: sealedWell,
      leaky: !sealedWell,
    });
    game.wb = null;
    game.dirtyTray = true;
    game.dirtyTickets = true;
    game.dirtyHall = true;
  }

  // ==================== DELIVERY ====================
  function evaluateBagForCustomer(bag, cust) {
    if (bag.noodle !== cust.noodle) return { ok: false, score: -1, reasons: ['粉错了'] };
    const reasons = [];
    let deductions = 0;
    if (cust.split && bag.box !== 'split') { deductions += 2; reasons.push('要分离'); }
    for (const [k, req] of Object.entries(cust.want)) {
      if (req && !bag.toppings[k]) { deductions += 1; reasons.push(`缺${TOPPINGS[k].icon}`); }
    }
    for (const [k, forb] of Object.entries(cust.forbid || {})) {
      if (forb && bag.toppings[k]) { deductions += 2; reasons.push(`免${TOPPINGS[k].icon}`); }
    }
    if (bag.leaky) { deductions += 2; reasons.push('漏汤'); }
    if (bag.fresh < 28 && bag.box !== 'split') { deductions += 2; reasons.push('泡坨'); }
    return { ok: true, perfect: deductions === 0, deductions, score: 100 - deductions * 20, reasons };
  }

  function findBestTrayIdxForCustomer(cust) {
    if (game.selectedTrayIdx >= 0 && game.tray[game.selectedTrayIdx]) return game.selectedTrayIdx;
    let bestIdx = -1;
    let bestScore = -999;
    game.tray.forEach((bag, idx) => {
      const ev = evaluateBagForCustomer(bag, cust);
      if (ev.ok && ev.score > bestScore) {
        bestScore = ev.score;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  function serveCustomer(slotIdx) {
    if (!game || !game.running || game.paused) return;
    const cust = game.customers[slotIdx];
    if (!cust) return;
    if (game.tray.length === 0) {
      AudioFX.alert();
      aqiPop('去打包台!');
      return;
    }
    const trayIdx = findBestTrayIdxForCustomer(cust);
    if (trayIdx < 0) {
      AudioFX.deliverBad();
      aqiPop(`缺${NOODLES[cust.noodle].name}!`);
      return;
    }

    const bag = game.tray[trayIdx];
    const ev = evaluateBagForCustomer(bag, cust);
    const slotX = 250 + slotIdx * 280;
    if (!ev.ok) {
      AudioFX.deliverBad();
      game.selectedTrayIdx = -1;
      game.dirtyTray = true;
      return;
    }

    game.tray.splice(trayIdx, 1);
    game.selectedTrayIdx = -1;

    let basePrice = NOODLES[cust.noodle].price;
    Object.keys(TOPPINGS).forEach((k) => { if (bag.toppings[k]) basePrice += TOPPINGS[k].price; });

    const char = CHARACTERS[cust.charId];
    if (ev.perfect) {
      game.combo++;
      game.maxCombo = Math.max(game.maxCombo, game.combo);
      game.perfectCount++;
      const tip = (cust.patience / cust.maxPatience > 0.55 ? 4 : 2) + (bag.sealed ? 2 : 0) + Math.min(8, Math.max(0, game.combo - 1) * 2);
      const earned = basePrice + tip;
      game.money += earned;
      game.tips += tip;
      game.rating = Math.min(100, game.rating + 1);

      AudioFX.deliverGood(game.combo);
      spawnFloatText(`+¥${earned} ✨`, slotX, 230, 'good');
      if (game.combo >= 2) spawnFloatText(`🔥 x${game.combo}`, slotX, 185, 'combo');
      aqiPop('完美!', true);

      if (game.reviews.length < 4) game.reviews.push({ img: char.img, text: pickRandom(char.happyLines), good: true });
      if (cust.isGroup && game.groupTracker.active) game.groupTracker.perfect++;
    } else {
      game.combo = 0;
      const earned = Math.max(6, basePrice - ev.deductions * 3);
      game.money += earned;
      game.rating = Math.max(30, game.rating - Math.min(12, ev.deductions * 4));
      AudioFX.deliverBad();
      const why = ev.reasons.slice(0, 2).join(' ');
      spawnFloatText(`+¥${earned} ${why}`, slotX, 230, 'bad');
      aqiPop(why);
      if (game.reviews.length < 4) game.reviews.push({ img: char.img, text: `${pickRandom(char.angryLines)}`, good: false });
    }

    if (cust.isGroup && game.groupTracker.active) {
      game.groupTracker.done++;
      if (game.groupTracker.done >= game.groupTracker.total) {
        game.groupTracker.active = false;
        if (game.groupTracker.perfect >= game.groupTracker.total) {
          game.money += 30;
          AudioFX.victory();
          showToast('🎉 团建全完美 +¥30!');
          spawnFloatText('+¥30!', 640, 210, 'combo');
        }
      }
    }

    if (cust.orderType === 'dinein' && game.dirtyBowls.length < 3) {
      game.dirtyBowls.push({ id: Date.now() + Math.random() });
      game.dirtyBowlsFlag = true;
    }

    game.ordersDone++;
    if (game.tutorialActive) {
      completeOrSkipTutorial(false);
    }
    game.customers[slotIdx] = null;
    game.dirtyTray = true;
    game.dirtyTickets = true;
    game.dirtyHall = true;
    updateTutorialPointer();

    if (game.ordersDone >= game.level.targetOrders) finishShift();
  }

  function useRadishSoothe() {
    if (!game || !game.running || game.radishCd > 0) return;
    let target = null;
    let lowest = 2;
    game.customers.forEach((c) => {
      if (c && c.patience / c.maxPatience < lowest) {
        lowest = c.patience / c.maxPatience;
        target = c;
      }
    });
    if (!target) return;
    target.patience = Math.min(target.maxPatience, target.patience + target.maxPatience * 0.36);
    game.radishCd = 8.0;
    AudioFX.deliverGood(1);
    spawnFloatText('🥕 +35%', 250 + target.slot * 280, 240, 'good');
    game.dirtyHall = true;
    game.dirtyTickets = true;
  }

  // ==================== COMPACT VISUAL CRISES ====================
  function triggerBloggerCrisis() {
    game.bloggerDone = true;
    game.crisisActive = true;
    game.crisisTimer = 10.0;
    AudioFX.setBgmMode('crisis');
    AudioFX.alert();
    AudioFX.huoShout();

    const choices = $('#crisis-choices');
    choices.innerHTML = '';

    const optA = document.createElement('button');
    optA.className = 'choice-btn';
    optA.innerHTML = `<span class="cb-big-ico">🥛</span><b>送杯冰豆浆</b><span class="choice-effect">+¥25 · 好评 +8%</span>`;
    optA.addEventListener('click', () => resolveBloggerCrisis('smooth'));

    const optB = document.createElement('button');
    optB.className = 'choice-btn';
    optB.innerHTML = `<span class="cb-big-ico">🔥</span><b>硬核怼回去</b><span class="choice-effect">火叔加速 20s</span>`;
    optB.addEventListener('click', () => resolveBloggerCrisis('roast'));

    choices.appendChild(optA);
    choices.appendChild(optB);
    $('#modal-crisis').classList.remove('hidden');
  }

  function resolveBloggerCrisis(choice) {
    if (!game || !game.crisisActive) return;
    game.crisisActive = false;
    $('#modal-crisis').classList.add('hidden');
    AudioFX.setBgmMode(`wave${game.wave}`);

    if (choice === 'smooth') {
      game.money += 25;
      game.rating = Math.min(100, game.rating + 8);
      AudioFX.deliverGood(3);
      showToast('✨ 救场成功 +¥25 · 好评 +8%');
    } else if (choice === 'roast') {
      game.huoAnger = 0;
      game.huoStrikeTimer = 0;
      game.huoBoostTimer = 20;
      game.rating = Math.max(40, game.rating - 2);
      AudioFX.wokServe();
      showToast('🔥 火叔狂喜！爆炒加速 20s');
    } else {
      game.rating = Math.max(40, game.rating - 5);
      AudioFX.deliverBad();
    }
  }

  function triggerRiderChaseCrisis() {
    game.chaseDone = true;
    game.chaseActive = true;
    game.chaseTimer = 8.5;
    AudioFX.scooterHorn();
    AudioFX.alert();
    $('#global-urgent-banner').classList.remove('hidden');
    $('#chase-event-layer').classList.remove('hidden');
  }

  function interceptWrongRider() {
    if (!game || !game.chaseActive) return;
    game.chaseActive = false;
    $('#global-urgent-banner').classList.add('hidden');
    $('#chase-event-layer').classList.add('hidden');
    game.money += 20;
    game.rating = Math.min(100, game.rating + 6);
    AudioFX.deliverGood(4);
    spawnFloatText('🛵 拦截成功 +¥20!', 640, 150, 'combo');
    aqiPop('拦住啦!', true);
  }

  function triggerGroupOrderWave() {
    game.groupSpawned = true;
    game.groupTracker = { active: true, total: 3, done: 0, perfect: 0 };
    showToast('📋 3 连团建单！全对 +¥30');
    AudioFX.printer();

    const presets = [
      { charId: 'office', noodle: 'bian', split: true, orderType: 'group', isGroup: true, groupIndex: 1, want: { suansun: true, cong: false, chili: false, egg: true, soy: false }, forbid: { cong: true } },
      { charId: 'office', noodle: 'yuan', split: false, orderType: 'group', isGroup: true, groupIndex: 2, want: { suansun: true, cong: true, chili: false, egg: false, soy: true }, forbid: { chili: true } },
      { charId: 'office', noodle: 'yimian', split: true, orderType: 'group', isGroup: true, groupIndex: 3, want: { suansun: true, cong: false, chili: true, egg: true, soy: false }, forbid: {} },
    ];

    let spawned = 0;
    for (let i = 0; i < 4 && spawned < presets.length; i++) {
      if (!game.customers[i]) {
        spawnCustomer(i, presets[spawned]);
        spawned++;
      }
    }
    game.groupTracker.total = Math.max(1, spawned);
    if (spawned === 0) game.groupTracker.active = false;
  }

  // ==================== 60FPS MAIN LOOP ====================
  function loop(ts) {
    if (!game || !game.running) return;
    const dt = Math.min(0.08, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (!game.paused) {
      if (game.crisisActive) {
        game.crisisTimer -= dt;
        $('#crisis-timer').textContent = Math.max(0, Math.ceil(game.crisisTimer));
        if (game.crisisTimer <= 0) resolveBloggerCrisis('timeout');
      } else {
        tickSimulation(dt);
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  function tickSimulation(dt) {
    const lv = game.level;
    // Pause pressure clock gently during the 1st guided tutorial bowl!
    if (!game.tutorialActive) {
      game.elapsed += dt;
    }

    const progress = Math.max(game.elapsed / lv.durationSec, game.ordersDone / lv.targetOrders);
    const newWave = progress < 0.28 ? 1 : progress < 0.62 ? 2 : 3;
    if (newWave !== game.wave) {
      game.wave = newWave;
      AudioFX.setRainIntensity(lv.rainLevel[newWave - 1]);
      AudioFX.setBgmMode(`wave${newWave}`);
      if (newWave === 2) {
        AudioFX.printer();
        showToast('🌧️ Wave 2 · 暴雨爆单!');
      } else if (newWave === 3) {
        AudioFX.scooterHorn();
        showToast('🔥 Wave 3 · 修罗场加速!');
      }
    }

    if (lv.hasBloggerCrisis && !game.bloggerDone && progress >= 0.36) {
      triggerBloggerCrisis();
      return;
    }
    if (lv.hasGroupOrder && !game.groupSpawned && progress >= 0.52) {
      if (game.customers.filter((c) => !c).length >= 2) triggerGroupOrderWave();
    }
    if (lv.hasChaseCrisis && !game.chaseDone && progress >= 0.66) {
      triggerRiderChaseCrisis();
    }

    if (game.chaseActive) {
      game.chaseTimer -= dt;
      const secStr = Math.max(0, game.chaseTimer).toFixed(1);
      $('#urgent-banner-timer').textContent = `${secStr}s`;
      $('#chase-sec').textContent = secStr;
      if (game.chaseTimer <= 0) {
        game.chaseActive = false;
        $('#global-urgent-banner').classList.add('hidden');
        $('#chase-event-layer').classList.add('hidden');
        game.money = Math.max(0, game.money - 15);
        game.rating = Math.max(30, game.rating - 8);
        AudioFX.deliverBad();
        showToast('💥 没拦住 #38 (-¥15)');
      }
    }

    // Spawn customers (wait until tutorial 1st bowl finishes so player isn't overwhelmed!)
    if (!game.tutorialActive) {
      game.spawnTimer -= dt;
      const activeCusts = game.customers.filter(Boolean).length;
      const maxConcurrent = game.wave === 1 ? 2 : game.wave === 2 ? 3 : 4;
      if (game.spawnTimer <= 0 && activeCusts < maxConcurrent && game.ordersDone + activeCusts < lv.targetOrders + 3) {
        spawnCustomer();
        game.spawnTimer = lv.spawnInterval[game.wave - 1] * (0.85 + Math.random() * 0.3);
      }
    }

    updateWok(dt);
    let passChanged = false;
    game.passSlots.forEach((b) => {
      if (b && !game.tutorialActive) {
        b.fresh = Math.max(5, b.fresh - NOODLES[b.noodle].mushRate * 2.1 * dt);
        passChanged = true;
      }
    });

    if (game.wb && game.wb.box !== 'split' && !game.tutorialActive) {
      game.wb.fresh = Math.max(5, game.wb.fresh - NOODLES[game.wb.noodle].mushRate * 2.2 * dt);
    }

    if (game.sealing && game.wb) {
      const slowFactor = game.spillHits > 0 ? 0.58 : 1.0;
      game.sealProg += (dt * slowFactor) / game.stats.sealDur;
      $('#seal-progress-fill').style.width = `${Math.min(100, game.sealProg * 100)}%`;
      if (game.sealProg >= 1.0) endSeal(true);
    }

    if (game.suansunRefilling > 0) {
      game.suansunRefilling -= dt;
      $('#refill-suansun-bar').style.width = `${Math.min(100, (1 - game.suansunRefilling / game.stats.suansunRefillDur) * 100)}%`;
      if (game.suansunRefilling <= 0) {
        game.suansunRefilling = 0;
        game.suansunStock = game.stats.suansunMax;
        $('#refill-suansun-bar').style.width = '0%';
        AudioFX.deliverGood(1);
        game.dirtyWb = true;
      }
    }
    if (game.eggRefilling > 0) {
      game.eggRefilling -= dt;
      $('#refill-egg-bar').style.width = `${Math.min(100, (1 - game.eggRefilling / game.stats.eggRefillDur) * 100)}%`;
      if (game.eggRefilling <= 0) {
        game.eggRefilling = 0;
        game.eggStock = game.stats.eggMax;
        $('#refill-egg-bar').style.width = '0%';
        AudioFX.deliverGood(1);
        game.dirtyWb = true;
      }
    }

    game.tray.forEach((bag) => {
      if (bag.box !== 'split' && !game.tutorialActive) {
        bag.fresh = Math.max(5, bag.fresh - NOODLES[bag.noodle].mushRate * 2.4 * dt);
      }
    });

    if (game.radishCd > 0) game.radishCd = Math.max(0, game.radishCd - dt);

    let custTimedOut = false;
    game.customers.forEach((c, idx) => {
      if (!c || game.tutorialActive) return;
      c.patience -= dt;
      if (c.patience <= 0) {
        custTimedOut = true;
        game.customers[idx] = null;
        game.combo = 0;
        game.rating = Math.max(25, game.rating - 10);
        AudioFX.deliverBad();
        showToast(`😡 ${c.name} 气走啦! (-10%)`);
      }
    });
    if (custTimedOut) {
      game.dirtyHall = true;
      game.dirtyTickets = true;
    }

    if (game.elapsed >= lv.durationSec) {
      finishShift();
      return;
    }

    updateLiveMeters();
    if (passChanged) updatePassMushBars();
    if (game.dirtyTickets) renderTickets();
    if (game.dirtyPass) renderPassShelf();
    if (game.dirtyWb) renderWorkbench();
    if (game.dirtyTray) renderTray();
    if (game.dirtyHall) renderFrontHall();
    if (game.dirtyBowlsFlag) renderDirtyBowls();
  }

  // ==================== FINISH & SETTLEMENT ====================
  function finishShift() {
    if (!game || game.ended) return;
    game.ended = true;
    game.running = false;
    $('#tut-pointer').classList.add('hidden');
    $('#btn-skip-tut').classList.add('hidden');
    clearTutGlow();
    AudioFX.setRainIntensity(0);
    AudioFX.setBgmMode('title');
    $('#global-urgent-banner').classList.add('hidden');
    $('#chase-event-layer').classList.add('hidden');

    if (game.level.hasWarmFinale) {
      AudioFX.victory();
      $('#modal-finale').classList.remove('hidden');
    } else {
      showSettlement();
    }
  }

  function showSettlement() {
    $('#modal-finale').classList.add('hidden');
    const lv = game.level;
    const ratio = game.ordersDone / lv.targetOrders;
    let stars = 0;
    if (ratio >= 0.65 && game.rating >= 60) stars = 1;
    if (ratio >= 0.85 && game.rating >= 75) stars = 2;
    if (ratio >= 1.0 && game.rating >= 85) stars = 3;

    save.coins += game.money;
    save.totalServed += game.ordersDone;
    save.levelStars[lv.id] = Math.max(save.levelStars[lv.id] || 0, stars);
    writeSave(save);

    AudioFX.victory();
    $('#result-level-label').textContent = `${lv.code} · ${lv.name}`;
    $('#result-headline').textContent = stars === 3 ? '🏆 完美收官！' : stars >= 2 ? '✨ 干得漂亮！' : stars === 1 ? '👍 顺利过关！' : '😅 再来一局！';
    $('#result-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('#res-orders').textContent = `${game.ordersDone}/${lv.targetOrders}`;
    $('#res-money').textContent = `¥${game.money}`;
    $('#res-combo').textContent = `x${game.maxCombo}`;
    $('#res-rating').textContent = `${Math.round(game.rating)}%`;

    const revWrap = $('#res-reviews-list');
    revWrap.innerHTML = '';
    const revs =
      game.reviews.length > 0
        ? game.reviews.slice(0, 2)
        : [{ img: 'assets/img/char_local_uncle.png', text: '阿琪手速越来越快咯！', good: true }];
    revs.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'review-item';
      div.innerHTML = `<img src="${r.img}" alt="评价" /><span>${r.good ? '👍' : '😅'} “${r.text}”</span>`;
      revWrap.appendChild(div);
    });

    const nextLv = LEVELS.find((l) => l.id === lv.id + 1);
    const nextUnlocked = nextLv && totalStars(save) >= nextLv.unlockStars;
    $('#btn-res-next').textContent = nextUnlocked ? `▶ ${nextLv.code}` : '🏠 首页';
    $('#modal-result').classList.remove('hidden');
  }

  // ==================== VISUAL RENDERING ====================
  function renderAll() {
    renderTickets();
    renderPassShelf();
    renderWorkbench();
    renderTray();
    renderFrontHall();
    renderDirtyBowls();
    updateLiveMeters();
  }

  // Pure Visual Order Icons (with optional live workbench green-checkmark sync!)
  function formatOrderIcons(order, big = false, syncWb = false) {
    const wb = syncWb && game.wb && game.wb.noodle === order.noodle ? game.wb : null;
    const parts = [];
    parts.push(`<span class="oi-noodle ${order.noodle} ${wb ? 'done' : ''}">${NOODLES[order.noodle].short}</span>`);
    if (order.split) {
      parts.push(`<span class="oi-ico split ${wb && wb.box === 'split' ? 'done' : ''}">🍱</span>`);
    }
    Object.entries(order.want).forEach(([k, v]) => {
      if (v) {
        const cls = k === 'soy' ? 'soy' : '';
        const isDone = wb && wb.toppings[k] ? 'done' : '';
        parts.push(`<span class="oi-ico ${cls} ${isDone}">${TOPPINGS[k].icon}</span>`);
      }
    });
    Object.entries(order.forbid || {}).forEach(([k, v]) => {
      if (v) parts.push(`<span class="oi-ico forbid">${TOPPINGS[k].icon}</span>`);
    });
    return `<div class="order-icons ${big ? 'big' : ''}">${parts.join('')}</div>`;
  }

  function hasMatchingBagInTray(cust) {
    return game.tray.some((bag) => evaluateBagForCustomer(bag, cust).perfect);
  }

  function hasAnyNoodleBagInTray(cust) {
    return game.tray.some((bag) => bag.noodle === cust.noodle);
  }

  function renderTickets() {
    game.dirtyTickets = false;
    const list = $('#ticket-list');
    const active = game.customers.filter(Boolean).sort((a, b) => a.patience / a.maxPatience - b.patience / b.maxPatience);
    $('#ticket-count-badge').textContent = active.length;

    if (active.length === 0) {
      list.innerHTML = `<div class="ticket-empty">待接单…</div>`;
      return;
    }

    list.innerHTML = active
      .map((c) => {
        const ready = hasMatchingBagInTray(c);
        const pct = Math.max(0, Math.min(100, (c.patience / c.maxPatience) * 100));
        const char = CHARACTERS[c.charId];
        const tagCls = c.isGroup ? 'group' : c.orderType === 'delivery' ? 'delivery' : '';
        const tagTxt = c.isGroup ? `团${c.groupIndex}` : c.orderType === 'delivery' ? `🛵` : `#${c.id}`;
        return `
        <div class="ticket-item ${ready ? 'matched-ready' : ''} ${pct < 32 ? 'urgent' : ''}" data-tid="${c.id}">
          <div class="tk-main">
            <div class="tk-ava-wrap">
              <img class="tk-ava" src="${char.img}" alt="${char.name}" />
              <span class="tk-mini-tag ${tagCls}">${tagTxt}</span>
            </div>
            ${formatOrderIcons(c, false, !ready)}
            ${ready ? `<span class="tk-ready-stamp">✅</span>` : ''}
          </div>
          <div class="tk-patience-bar">
            <div class="tk-patience-fill" style="width:${pct}%;background:${pct < 32 ? '#e23c32' : pct < 60 ? '#f5b82e' : '#2bb673'}"></div>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderPassShelf() {
    game.dirtyPass = false;
    const neededNoodles = new Set(game.customers.filter(Boolean).map((c) => c.noodle));

    $$('#pass-shelf .pass-slot').forEach((el, idx) => {
      const bowl = game.passSlots[idx];
      if (!bowl) {
        el.className = 'pass-slot';
        el.innerHTML = '';
      } else {
        el.className = `pass-slot filled ${neededNoodles.has(bowl.noodle) ? 'needed' : ''}`;
        el.innerHTML = `
          <div class="pass-bowl-top">
            <img src="assets/img/dish_laoyoufen.png" alt="热粉" class="pass-bowl-img" />
            <span class="pass-noodle-name">${NOODLES[bowl.noodle].name}</span>
          </div>
          <div class="pass-mush-bar"><div class="pass-mush-fill" style="width:${bowl.fresh}%"></div></div>
        `;
      }
    });
    if (game.tutorialActive) updateTutorialPointer();
  }

  function updatePassMushBars() {
    $$('#pass-shelf .pass-slot').forEach((el, idx) => {
      const bowl = game.passSlots[idx];
      if (!bowl) return;
      const bar = el.querySelector('.pass-mush-fill');
      if (bar) {
        bar.style.width = `${bowl.fresh}%`;
        bar.style.background = bowl.fresh < 35 ? '#e23c32' : bowl.fresh < 65 ? '#f5b82e' : '#2bb673';
      }
    });
  }

  function renderWorkbench() {
    game.dirtyWb = false;
    const wb = game.wb;

    $('#btn-box-normal').classList.toggle('active', !!wb && wb.box === 'normal');
    $('#btn-box-split').classList.toggle('active', !!wb && wb.box === 'split');

    $('#wb-empty-hint').classList.toggle('hidden', !!wb);
    $('#wb-active-bowl').classList.toggle('hidden', !wb);
    $('#btn-seal').disabled = !wb;
    $('#btn-wb-clear').disabled = !wb;

    if (wb) {
      $('#wb-noodle-pill').textContent = NOODLES[wb.noodle].short;
      const boxPill = $('#wb-box-pill');
      boxPill.textContent = wb.box === 'split' ? '🍱' : '🥡';
      boxPill.classList.toggle('split', wb.box === 'split');

      const added = Object.entries(wb.toppings)
        .filter(([, v]) => v)
        .map(([k]) => `<span class="wb-added-ico">${TOPPINGS[k].icon}</span>`);
      $('#wb-toppings-chips').innerHTML = added.length > 0 ? added.join('') : `<span class="wb-empty-toppings">👉 点右侧加料</span>`;
    }

    $$('.top-bin').forEach((btn) => {
      const k = btn.dataset.top;
      btn.classList.toggle('added', !!wb && !!wb.toppings[k]);
    });
    $('#stock-suansun').textContent = game.suansunStock > 0 ? game.suansunStock : '补';
    $('#stock-egg').textContent = game.eggStock > 0 ? game.eggStock : '补';
    $('#btn-top-suansun').classList.toggle('empty-stock', game.suansunStock === 0);
    $('#btn-top-egg').classList.toggle('empty-stock', game.eggStock === 0);
    $('#btn-refill-suansun').classList.toggle('alert-glow', game.suansunStock === 0 && game.suansunRefilling === 0);
    $('#btn-refill-egg').classList.toggle('alert-glow', game.eggStock === 0 && game.eggRefilling === 0);

    const hasSpill = game.spillHits > 0;
    $('#spill-overlay').classList.toggle('hidden', !hasSpill);
    $('#spill-hits').textContent = game.spillHits;
    $('#btn-mop').classList.toggle('alert-glow', hasSpill);
  }

  function renderTray() {
    game.dirtyTray = false;
    const cap = game.stats.trayCap;
    const wrap = $('#tray-slots');
    wrap.innerHTML = '';

    for (let i = 0; i < 4; i++) {
      const div = document.createElement('div');
      if (i >= cap) {
        div.className = 'tray-slot locked-slot';
        div.textContent = '🔒 升级解锁';
        wrap.appendChild(div);
        continue;
      }
      const bag = game.tray[i];
      if (!bag) {
        div.className = 'tray-slot';
        div.textContent = '🛍️';
        wrap.appendChild(div);
        continue;
      }
      const sel = game.selectedTrayIdx === i;
      div.className = `tray-slot filled ${sel ? 'selected' : ''} ${bag.leaky ? 'leaky' : ''}`;
      const icons = Object.entries(bag.toppings).filter(([, v]) => v).map(([k]) => TOPPINGS[k].icon).join('');
      div.innerHTML = `
        <div class="ts-top">
          <span>${bag.box === 'split' ? '🍱' : '🥡'}${NOODLES[bag.noodle].short} ${bag.leaky ? '⚠️' : '✅'}</span>
          <button class="ts-del">×</button>
        </div>
        <div class="ts-icons">${icons || '🍜'}</div>
        <div class="ts-bar"><div class="ts-bar-fill" data-traybar="${i}" style="width:${bag.box === 'split' ? 100 : bag.fresh}%"></div></div>
      `;
      div.addEventListener('click', (e) => {
        if (e.target.classList.contains('ts-del')) {
          game.tray.splice(i, 1);
          if (game.selectedTrayIdx === i) game.selectedTrayIdx = -1;
          AudioFX.click();
          game.dirtyTray = true;
          game.dirtyTickets = true;
          game.dirtyHall = true;
          return;
        }
        AudioFX.click();
        game.selectedTrayIdx = game.selectedTrayIdx === i ? -1 : i;
        game.dirtyTray = true;
        game.dirtyHall = true;
      });
      wrap.appendChild(div);
    }
  }

  function renderFrontHall() {
    game.dirtyHall = false;
    $$('#hall-customers .customer-slot').forEach((slotEl, idx) => {
      const cust = game.customers[idx];
      if (!cust) {
        slotEl.innerHTML = '';
        return;
      }
      const char = CHARACTERS[cust.charId];
      const pct = Math.max(0, Math.min(100, (cust.patience / cust.maxPatience) * 100));
      const perfectReady = hasMatchingBagInTray(cust);
      const canServe = perfectReady || (game.selectedTrayIdx >= 0 && game.tray[game.selectedTrayIdx]?.noodle === cust.noodle) || hasAnyNoodleBagInTray(cust);
      const badgeCls = cust.isGroup ? 'group' : cust.orderType === 'delivery' ? 'delivery' : '';
      const badgeText = cust.isGroup ? `团 ${cust.groupIndex}/3` : cust.orderType === 'delivery' ? `🛵 #${cust.id}` : cust.orderType === 'dinein' ? `堂食` : `自提`;

      slotEl.innerHTML = `
        <div class="customer-card ${canServe ? 'can-serve' : ''} ${pct < 30 ? 'impatient' : ''}" data-cidx="${idx}">
          <div class="cust-bubble">
            <div class="cb-head">
              <span class="cb-badge ${badgeCls}">${badgeText}</span>
              ${perfectReady ? `<span class="cb-serve-pill">✅ 点我递餐</span>` : canServe ? `<span class="cb-serve-pill" style="background:#d97b22">🛍️ 递餐</span>` : ''}
            </div>
            ${formatOrderIcons(cust, true, false)}
            <div class="cb-patience-track">
              <div class="cb-patience-fill" data-cp="${idx}" style="width:${pct}%;background:${pct < 30 ? '#e23c32' : pct < 60 ? '#f5b82e' : '#2bb673'}"></div>
            </div>
          </div>
          <div class="cust-sprite-wrap">
            <img src="${char.img}" alt="${cust.name}" class="cust-sprite" />
          </div>
        </div>
      `;
      slotEl.querySelector('.customer-card').addEventListener('click', () => serveCustomer(idx));
    });
    updateTutorialPointer();
  }

  function renderDirtyBowls() {
    game.dirtyBowlsFlag = false;
    const zone = $('#hall-dirty-bowls');
    zone.innerHTML = '';
    game.dirtyBowls.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.className = 'dirty-bowl-btn';
      btn.innerHTML = `🍜 +¥3`;
      btn.addEventListener('click', () => {
        game.dirtyBowls.splice(idx, 1);
        game.money += 3;
        game.tips += 3;
        AudioFX.deliverGood(1);
        spawnFloatText('+¥3', 240 + idx * 95, 520, 'good');
        game.dirtyBowlsFlag = true;
      });
      zone.appendChild(btn);
    });
  }

  function updateLiveMeters() {
    const lv = game.level;
    const frac = Math.min(1, game.elapsed / lv.durationSec);
    const totalMins = Math.floor(lv.startMin + (lv.endMin - lv.startMin) * frac);
    $('#hud-clock').textContent = `${String(Math.floor(totalMins / 60) % 24).padStart(2, '0')}:${String(totalMins % 60).padStart(2, '0')}`;

    const wp = $('#hud-wave-pill');
    wp.textContent = game.wave === 1 ? 'Wave 1' : game.wave === 2 ? '🌧️ Wave 2' : '🔥 Wave 3';
    wp.classList.toggle('hot', game.wave >= 2);
    $('#hall-rain').style.opacity = String(lv.rainLevel[game.wave - 1] * 0.72);

    $('#hud-orders').textContent = game.ordersDone;
    $('#hud-money').textContent = game.money;
    $('#hud-rating').textContent = Math.round(game.rating);

    const comboEl = $('#hud-combo');
    comboEl.classList.toggle('hidden', game.combo < 2);
    if (game.combo >= 2) comboEl.textContent = `🔥 x${game.combo}`;

    $('#huo-anger-fill').style.width = `${game.huoAnger}%`;

    if (game.wb) {
      const mBar = $('#wb-mush-fill');
      const val = game.wb.box === 'split' ? 100 : game.wb.fresh;
      mBar.style.width = `${val}%`;
      mBar.style.background = game.wb.box === 'split' ? '#2c7c66' : val < 35 ? '#e23c32' : val < 65 ? '#f5b82e' : '#2bb673';
    }

    game.tray.forEach((bag, i) => {
      const bar = $(`[data-traybar="${i}"]`);
      if (bar) {
        const val = bag.box === 'split' ? 100 : bag.fresh;
        bar.style.width = `${val}%`;
        bar.style.background = bag.box === 'split' ? '#2c7c66' : val < 35 ? '#e23c32' : val < 65 ? '#f5b82e' : '#2bb673';
      }
    });

    let urgentHall = 0;
    let totalHall = 0;
    game.customers.forEach((c, idx) => {
      if (!c) return;
      totalHall++;
      const pct = Math.max(0, Math.min(100, (c.patience / c.maxPatience) * 100));
      if (pct < 38) urgentHall++;
      const bar = $(`[data-cp="${idx}"]`);
      if (bar) {
        bar.style.width = `${pct}%`;
        bar.style.background = pct < 30 ? '#e23c32' : pct < 60 ? '#f5b82e' : '#2bb673';
      }
      const tkBar = $(`.ticket-item[data-tid="${c.id}"] .tk-patience-fill`);
      if (tkBar) {
        tkBar.style.width = `${pct}%`;
        tkBar.style.background = pct < 32 ? '#e23c32' : pct < 60 ? '#f5b82e' : '#2bb673';
      }
    });

    const radBtn = $('#btn-radish');
    radBtn.disabled = game.radishCd > 0;
    $('#radish-cd-text').textContent = game.radishCd > 0 ? `${game.radishCd.toFixed(1)}s` : '耐心 +35%';

    const passCount = game.passSlots.filter(Boolean).length;
    $('#hud-kitchen-alert').classList.toggle('hidden', game.view === 'kitchen' || (passCount < 3 && game.huoAnger < 45));
    $('#hud-kitchen-count').textContent = `${passCount}/4`;

    const hallNeed = game.view === 'kitchen' && (urgentHall > 0 || game.chaseActive || (game.tray.length > 0 && totalHall > 0));
    $('#hud-hall-alert').classList.toggle('hidden', !hallNeed);
    $('#hud-hall-count').textContent = game.chaseActive ? '!' : totalHall;

    const edgeHall = $('#edge-hall-badge');
    edgeHall.classList.toggle('hidden', totalHall === 0 && !game.chaseActive);
    edgeHall.textContent = game.chaseActive ? '!' : totalHall;

    const edgeKitchen = $('#edge-kitchen-badge');
    edgeKitchen.classList.toggle('hidden', passCount === 0);
    edgeKitchen.textContent = passCount;
  }

  // ==================== EVENTS ====================
  function bindEvents() {
    $('#btn-start-game').addEventListener('click', () => startLevel(selectedLevelId));
    $('#btn-open-shop').addEventListener('click', openShop);
    $('#btn-close-shop').addEventListener('click', () => {
      AudioFX.click();
      $('#modal-shop').classList.add('hidden');
      refreshTitleUI();
    });
    $('#btn-open-guide').addEventListener('click', () => {
      AudioFX.unlock();
      AudioFX.click();
      $('#modal-guide').classList.remove('hidden');
    });
    $('#btn-close-guide').addEventListener('click', () => {
      AudioFX.click();
      $('#modal-guide').classList.add('hidden');
    });

    const toggleMute = () => {
      AudioFX.unlock();
      AudioFX.setMuted(!AudioFX.isMuted());
      refreshTitleUI();
    };
    const toggleBgm = () => {
      AudioFX.unlock();
      AudioFX.setBgmMuted(!AudioFX.isBgmMuted());
      if (!AudioFX.isBgmMuted()) {
        AudioFX.setBgmMode(game && game.running && !game.paused ? (game.crisisActive ? 'crisis' : `wave${game.wave}`) : 'title');
      }
      refreshTitleUI();
    };
    $('#btn-title-mute').addEventListener('click', toggleMute);
    $('#btn-game-mute').addEventListener('click', toggleMute);
    $('#btn-title-bgm').addEventListener('click', toggleBgm);
    $('#btn-game-bgm').addEventListener('click', toggleBgm);

    const autoStartBgm = () => {
      AudioFX.unlock();
      if (!game || !game.running) AudioFX.setBgmMode('title');
      ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) => window.removeEventListener(ev, autoStartBgm));
    };
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, autoStartBgm, { passive: true }));
    document.addEventListener('WeixinJSBridgeReady', () => {
      AudioFX.unlock();
      if (!game || !game.running) AudioFX.setBgmMode('title');
    });

    const rotBtn = $('#btn-rotate-toggle');
    if (rotBtn) {
      rotBtn.addEventListener('click', () => {
        AudioFX.unlock();
        AudioFX.click();
        autoRotatePortrait = !autoRotatePortrait;
        fitStage();
      });
    }

    $('#stage').addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game && game.running && !game.paused && !game.ended) {
        endSeal(false);
        game.paused = true;
        AudioFX.setBgmMode('off');
        $('#modal-pause').classList.remove('hidden');
      }
    });

    $('#btn-finale-next').addEventListener('click', showSettlement);

    $('#btn-pause').addEventListener('click', () => {
      if (!game || !game.running) return;
      AudioFX.click();
      game.paused = true;
      AudioFX.setBgmMode('off');
      $('#modal-pause').classList.remove('hidden');
    });
    $('#btn-resume').addEventListener('click', () => {
      AudioFX.click();
      if (game) {
        game.paused = false;
        AudioFX.setBgmMode(game.crisisActive ? 'crisis' : `wave${game.wave}`);
      }
      $('#modal-pause').classList.add('hidden');
      lastTs = performance.now();
    });
    $('#btn-restart').addEventListener('click', () => {
      AudioFX.click();
      if (game) startLevel(game.level.id);
    });
    $('#btn-back-title').addEventListener('click', () => {
      AudioFX.click();
      AudioFX.setRainIntensity(0);
      AudioFX.setBgmMode('title');
      if (game) game.running = false;
      $('#tut-pointer').classList.add('hidden');
      $('#btn-skip-tut').classList.add('hidden');
      clearTutGlow();
      $('#modal-pause').classList.add('hidden');
      $('#screen-game').classList.remove('active');
      $('#screen-title').classList.add('active');
      refreshTitleUI();
    });

    $('#btn-res-shop').addEventListener('click', openShop);
    $('#btn-res-retry').addEventListener('click', () => { if (game) startLevel(game.level.id); });
    $('#btn-res-next').addEventListener('click', () => {
      AudioFX.click();
      const nextLv = game && LEVELS.find((l) => l.id === game.level.id + 1);
      if (nextLv && totalStars(save) >= nextLv.unlockStars) {
        selectedLevelId = nextLv.id;
        startLevel(nextLv.id);
      } else {
        $('#modal-result').classList.add('hidden');
        $('#screen-game').classList.remove('active');
        $('#screen-title').classList.add('active');
        refreshTitleUI();
      }
    });

    $('#btn-goto-hall').addEventListener('click', () => setView('hall'));
    $('#btn-goto-kitchen').addEventListener('click', () => setView('kitchen'));
    $('#btn-switch-dock').addEventListener('click', toggleView);
    $('#hud-kitchen-alert').addEventListener('click', () => setView('kitchen'));
    $('#hud-hall-alert').addEventListener('click', () => setView('hall'));
    $('#btn-urgent-jump').addEventListener('click', () => setView('hall'));

    $$('#pass-shelf .pass-slot').forEach((el, idx) => el.addEventListener('click', () => grabPassBowl(idx)));

    $$('.shout-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!game || !game.running) return;
        const n = btn.dataset.noodle;
        if (game.shoutQueue.length < 3) {
          game.shoutQueue.push(n);
          AudioFX.click();
          huoPop(`炒${NOODLES[n].name}!`);
          btn.classList.add('queued');
          setTimeout(() => btn.classList.remove('queued'), 400);
        }
      });
    });

    $('#btn-box-normal').addEventListener('click', () => setWbBox('normal'));
    $('#btn-box-split').addEventListener('click', () => setWbBox('split'));
    $$('.top-bin').forEach((btn) => btn.addEventListener('click', () => toggleTopping(btn.dataset.top)));

    const sealBtn = $('#btn-seal');
    sealBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!game || !game.sealing) beginSeal();
    });
    sealBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      AudioFX.unlock();
      if (!game || !game.sealing) beginSeal();
    }, { passive: false });
    window.addEventListener('pointerup', () => endSeal(false));
    window.addEventListener('pointercancel', () => endSeal(false));
    window.addEventListener('touchend', () => endSeal(false));
    window.addEventListener('touchcancel', () => endSeal(false));
    window.addEventListener('blur', () => endSeal(false));

    let swipeStart = null;
    const sv = $('#scene-viewport');
    sv.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      if (e.target.closest('#btn-seal') || e.target.closest('.ticket-list')) return;
      swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    sv.addEventListener('touchend', (e) => {
      if (!swipeStart || !game || !game.running || game.paused || game.crisisActive) {
        swipeStart = null;
        return;
      }
      const t = e.changedTouches[0];
      const dx = t.clientX - swipeStart.x;
      const dy = t.clientY - swipeStart.y;
      swipeStart = null;
      const ldx = stageRotated ? dy : dx;
      const ldy = stageRotated ? -dx : dy;
      if (Math.abs(ldx) > 58 && Math.abs(ldx) > Math.abs(ldy) * 1.35) {
        if (ldx < 0 && game.view === 'kitchen') setView('hall');
        else if (ldx > 0 && game.view === 'hall') setView('kitchen');
      }
    }, { passive: true });

    $('#btn-wb-clear').addEventListener('click', discardWorkbench);
    $('#btn-refill-suansun').addEventListener('click', startRefillSuansun);
    $('#btn-refill-egg').addEventListener('click', startRefillEgg);
    $('#btn-mop').addEventListener('click', scrubSpill);
    $('#spill-overlay').addEventListener('click', scrubSpill);

    $('#btn-radish').addEventListener('click', useRadishSoothe);
    $('#btn-intercept-rider').addEventListener('click', interceptWrongRider);
    $('#btn-skip-tut').addEventListener('click', () => completeOrSkipTutorial(true));

    window.addEventListener('keydown', (e) => {
      if (!game || !game.running || game.paused || game.crisisActive) return;
      if (e.code === 'Space' || e.code === 'Tab') {
        e.preventDefault();
        toggleView();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        setView('hall');
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        setView('kitchen');
      }
    });
  }

  bindEvents();
  refreshTitleUI();
})();
