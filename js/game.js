// 《老友，别催了！》 — Core 60fps Simulation Engine & UI Controller

(() => {
  'use strict';

  // ==================== DOM HELPERS ====================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ==================== STATE ====================
  let save = loadSave();
  let selectedLevelId = 1;
  let game = null;
  let rafId = null;
  let lastTs = 0;

  // ==================== STAGE 16:9 AUTO-SCALE & iPAD / PHONE / WECHAT ADAPT ====================
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const ua = navigator.userAgent || '';
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const shortScreen = Math.min(window.screen.width || 9999, window.screen.height || 9999);
  // Only phones (short edge <= 540px and not iPad) auto-rotate in portrait; iPad/tablets stay upright!
  const isPhone = isTouchDevice && !isIPad && shortScreen <= 540;
  const isTablet = isTouchDevice && (isIPad || shortScreen > 540);
  const isWeChat = /MicroMessenger/i.test(ua);

  let autoRotatePortrait = isPhone; // Phones auto-rotate for Portrait Lock; iPad never force-rotates by default
  let stageRotated = false;

  function fitStage() {
    const vp = $('#viewport');
    const stage = $('#stage');
    // Measure actual #viewport container (100% accurate inside iPad HTML Viewer apps, toolbars & Split View!)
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
      // Optional 90deg CSS rotation (default ON for phones with Portrait Lock, opt-in on iPad via 📱 button)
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
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitStage);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(fitStage).observe($('#viewport'));
  }
  fitStage();

  // Show helpful WeChat hint on WeChat WebView
  if (isWeChat && isTouchDevice) {
    const wxTip = $('#wechat-tip');
    if (wxTip) wxTip.classList.remove('hidden');
  }

  // ==================== UPGRADE STAT CALCULATORS ====================
  function getStats() {
    const u = save.upgrades;
    return {
      trayCap: u.tray >= 1 ? 4 : 3,
      sealDur: [0.62, 0.40, 0.24][u.lid] || 0.62,
      suansunMax: [6, 10, 15][u.suansun] || 6,
      suansunRefillDur: [1.6, 1.0, 0.65][u.suansun] || 1.6,
      eggMax: [3, 5, 7][u.egg] || 3,
      eggRefillDur: [2.2, 1.4, 0.9][u.egg] || 2.2,
      wokCookDur: [3.2, 2.5, 1.95][u.wok] || 3.2,
      huoAngerRate: [13, 9, 6][u.wok] || 13,
    };
  }

  // ==================== FX & TOASTS ====================
  function spawnFloatText(text, x, y, kind = '') {
    const el = document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    $('#fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  function showToast(text) {
    const el = document.createElement('div');
    el.className = 'toast-banner';
    el.textContent = text;
    $('#fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  let aqiBubbleTimer = null;
  function aqiSay(text, cheer = false) {
    const b = $('#aqi-bubble');
    const img = $('#aqi-dock-img');
    b.textContent = text;
    if (cheer) {
      img.classList.add('cheer');
      setTimeout(() => img.classList.remove('cheer'), 380);
    }
    clearTimeout(aqiBubbleTimer);
    aqiBubbleTimer = setTimeout(() => {
      if (game && game.running) {
        b.textContent = game.view === 'kitchen' ? '看小票压紧盖子！' : '点亮绿框客人就递餐！';
      }
    }, 3200);
  }

  let huoSpeechTimer = null;
  function huoSay(text, angry = false) {
    const el = $('#huo-speech');
    el.textContent = text;
    el.classList.remove('hidden');
    el.classList.toggle('anger', angry);
    clearTimeout(huoSpeechTimer);
    huoSpeechTimer = setTimeout(() => el.classList.add('hidden'), 2800);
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
          <span class="lc-stars">${unlocked ? starStr : `🔒需${lv.unlockStars}★`}</span>
        </div>
        <div class="lc-name">${lv.name}</div>
        <div class="lc-desc">${lv.subtitle}</div>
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
            <span class="si-lv">Lv.${lv}/${up.maxLevel}</span>
          </div>
          <p class="si-desc">${up.desc}</p>
        </div>
        <button class="si-buy-btn ${maxed ? 'maxed' : ''}" ${maxed || !canBuy ? 'disabled' : ''}>
          ${maxed ? '✔ 已满级' : `升级 ¥${cost}`}
        </button>
      `;
      const btn = div.querySelector('button');
      btn.addEventListener('click', () => {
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

  // ==================== START LEVEL & INITIAL STATE ====================
  function startLevel(levelId) {
    const lv = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    const stats = getStats();
    AudioFX.unlock();

    game = {
      level: lv,
      stats,
      running: false,
      paused: false,
      ended: false,
      view: 'kitchen', // 'kitchen' | 'hall'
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

      // Kitchen state
      passSlots: [null, null, null, null], // { noodle, fresh (100->0), id }
      shoutQueue: [],
      wokNoodle: 'bian',
      wokTimer: 1.4,
      huoAnger: 0,
      huoStrikeTimer: 0,
      huoBoostTimer: 0,

      // Workbench state
      wb: null, // { noodle, box: 'normal'|'split', fresh, toppings: {suansun,cong,chili,egg,soy} }
      sealing: false,
      sealProg: 0,
      spillHits: 0,

      // Stock & Refills
      suansunStock: stats.suansunMax,
      suansunRefilling: 0,
      eggStock: stats.eggMax,
      eggRefilling: 0,

      // Bottom Tray
      tray: [], // items: { id, noodle, box, fresh, toppings, sealed, leaky }
      selectedTrayIdx: -1,

      // Front Hall
      customers: [null, null, null, null],
      spawnTimer: 1.2,
      dirtyBowls: [], // { id }
      radishCd: 0,
      groupTracker: { active: false, total: 3, done: 0, perfect: 0 },

      // Crises & Reviews
      bloggerDone: false,
      crisisActive: false,
      crisisTimer: 0,
      chaseDone: false,
      chaseActive: false,
      chaseTimer: 0,
      groupSpawned: false,
      reviews: [],

      // Dirty UI flags to avoid rebuilding DOM every frame
      dirtyTickets: true,
      dirtyPass: true,
      dirtyWb: true,
      dirtyTray: true,
      dirtyHall: true,
      dirtyBowlsFlag: true,
    };

    // Switch screen
    $('#screen-title').classList.remove('active');
    $('#screen-game').classList.add('active');
    $('#modal-result').classList.add('hidden');
    $('#modal-finale').classList.add('hidden');
    $('#modal-pause').classList.add('hidden');
    $('#modal-crisis').classList.add('hidden');
    $('#global-urgent-banner').classList.add('hidden');
    $('#chase-event-layer').classList.add('hidden');

    $('#hud-level-name').textContent = lv.name;
    $('#hud-target').textContent = lv.targetOrders;
    setView('kitchen', true);

    // Pre-populate 1 sizzling bowl + 1 eager regular so action starts immediately!
    spawnCustomer(0, { charId: 'uncle', noodle: 'bian', split: true, want: { suansun: true, cong: false, chili: false, egg: false, soy: false }, forbid: {} });
    game.passSlots[0] = { id: 1, noodle: 'bian', fresh: 100 };
    game.dirtyPass = true;
    game.dirtyTickets = true;
    game.dirtyHall = true;

    renderAll();
    showIntroModal(lv);
  }

  function showIntroModal(lv) {
    $('#intro-title').textContent = lv.introTitle;
    const box = $('#intro-dialogue-box');
    box.innerHTML = lv.introLines
      .map(
        (l) => `
      <div class="intro-line ${l.speaker}">
        <b>${l.name}：</b>${l.text}
      </div>`
      )
      .join('');
    $('#modal-intro').classList.remove('hidden');
  }

  function beginShift() {
    $('#modal-intro').classList.add('hidden');
    if (!game) return;
    game.running = true;
    AudioFX.setRainIntensity(game.level.rainLevel[0]);
    AudioFX.setBgmMode('wave1');
    AudioFX.wokServe();
    aqiSay('第一单拖鞋阿叔来咯！先点窗口的扁粉！', true);
    huoSay('阿琪，扁粉出锅咯，快接碗！');
    lastTs = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  // ==================== VIEW SWITCHING (《飞机大厨》双场景切屏) ====================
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
    $('#dock-switch-text').textContent = inHall ? '⬅ 回打包台装粉' : '去前厅送餐 ➔';

    if (inHall) {
      game.dirtyHall = true;
    } else {
      game.dirtyTickets = true;
    }
  }

  function toggleView() {
    if (!game || !game.running || game.paused || game.crisisActive) return;
    setView(game.view === 'kitchen' ? 'hall' : 'kitchen');
  }

  // ==================== CUSTOMER ORDER GENERATION ====================
  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function generateOrderSpec(forceChar = null, isGroup = false) {
    const lvId = game.level.id;
    const w = game.wave;

    const charPool =
      lvId === 2
        ? ['blogger', 'office', 'rider', 'uncle']
        : lvId === 3
        ? ['office', 'rider', 'office', 'uncle']
        : w === 1
        ? ['uncle', 'office', 'rider']
        : ['rider', 'office', 'uncle', 'blogger'];
    const charId = forceChar || pickRandom(charPool);

    const noodlePool =
      lvId === 2
        ? ['yimian', 'bian', 'yimian', 'yuan']
        : w === 1
        ? ['bian', 'yuan']
        : ['bian', 'yuan', 'yimian'];
    const noodle = pickRandom(noodlePool);

    const isDelivery = charId === 'rider';
    const orderType = isGroup ? 'group' : isDelivery ? 'delivery' : Math.random() < 0.3 ? 'dinein' : 'takeout';

    // Split soup-noodle requirement
    const splitChance = lvId === 3 ? 0.72 : isDelivery ? 0.7 : w >= 2 ? 0.55 : 0.35;
    const split = orderType !== 'dinein' && Math.random() < splitChance;

    const want = {
      suansun: Math.random() < (charId === 'uncle' ? 0.9 : 0.65),
      cong: false,
      chili: false,
      egg: Math.random() < (lvId === 2 ? 0.65 : w >= 2 ? 0.5 : 0.3),
      soy: Math.random() < (w >= 2 ? 0.38 : 0.2),
    };
    const forbid = {};

    // Cong / Chili preferences & prohibitions
    if (Math.random() < (lvId === 3 ? 0.55 : 0.38)) {
      forbid.cong = true; // 🚫免葱
    } else if (Math.random() < 0.45) {
      want.cong = true;
    }

    if (Math.random() < (w >= 2 ? 0.48 : 0.25)) {
      want.chili = true;
    } else if (lvId === 3 && Math.random() < 0.35) {
      forbid.chili = true; // 🚫免辣
    }

    // Ensure at least one topping requested so packing feels engaging
    if (!want.suansun && !want.cong && !want.chili && !want.egg) {
      want.suansun = true;
    }

    return { charId, noodle, split, orderType, want, forbid, isGroup };
  }

  function spawnCustomer(forcedSlot = -1, customSpec = null) {
    let slot = forcedSlot;
    if (slot < 0) {
      const free = [];
      for (let i = 0; i < 4; i++) {
        if (!game.customers[i]) free.push(i);
      }
      if (free.length === 0) return false;
      slot = pickRandom(free);
    }
    const spec = customSpec || generateOrderSpec();
    const char = CHARACTERS[spec.charId];
    const id = game.ticketSeq++;
    const maxPatience =
      game.level.patienceBase +
      (spec.charId === 'rider' ? -4 : 0) +
      (spec.isGroup ? 10 : 0) -
      (game.wave - 1) * 3;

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
      line: spec.customLine || pickRandom(char.lines),
      patience: maxPatience,
      maxPatience,
    };

    if (spec.charId === 'rider') {
      AudioFX.printer();
      AudioFX.scooterHorn();
    } else {
      AudioFX.printer();
    }

    game.dirtyTickets = true;
    game.dirtyHall = true;
    return true;
  }

  // ==================== KITCHEN: UNCLE HUO & PASS SHELF ====================
  function chooseNextWokNoodle() {
    if (game.shoutQueue.length > 0) {
      return game.shoutQueue.shift();
    }
    // Count needed noodles from active customers minus existing bowls on pass/workbench/tray
    const demand = { bian: 0, yuan: 0, yimian: 0 };
    game.customers.forEach((c) => {
      if (c) demand[c.noodle]++;
    });
    game.passSlots.forEach((p) => {
      if (p) demand[p.noodle]--;
    });
    if (game.wb) demand[game.wb.noodle]--;
    game.tray.forEach((t) => {
      demand[t.noodle]--;
    });

    const needed = Object.entries(demand)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);
    if (needed.length > 0) return needed[0][0];

    // Fallback: pick any active customer noodle or default
    const activeNoodles = game.customers.filter(Boolean).map((c) => c.noodle);
    return activeNoodles.length > 0 ? pickRandom(activeNoodles) : 'bian';
  }

  function updateWok(dt) {
    const huoWin = $('#huo-window');

    if (game.huoBoostTimer > 0) {
      game.huoBoostTimer = Math.max(0, game.huoBoostTimer - dt);
    }

    if (game.huoStrikeTimer > 0) {
      game.huoStrikeTimer -= dt;
      huoWin.classList.add('angry');
      huoWin.classList.remove('cooking');
      if (game.huoStrikeTimer <= 0) {
        game.huoAnger = 35;
        huoSay('好咯继续炒！阿琪你收快点啊！');
      }
      return;
    }

    const freeSlot = game.passSlots.findIndex((s) => s === null);
    if (freeSlot === -1) {
      // Shelf is FULL — Uncle Huo gets angry!
      huoWin.classList.remove('cooking');
      huoWin.classList.add('angry');
      game.huoAnger = Math.min(100, game.huoAnger + game.stats.huoAngerRate * dt);
      if (game.huoAnger >= 65 && Math.random() < dt * 0.5) {
        huoSay('阿琪！窗口4碗全满啦，快打包端走！', true);
      }
      if (game.huoAnger >= 100) {
        game.huoStrikeTimer = 3.8;
        game.rating = Math.max(40, game.rating - 3);
        AudioFX.huoShout();
        huoSay('摆都摆不下，表舅歇口气先！', true);
        showToast('🔥 出餐口塞满！火叔暂停出锅 4 秒！');
      }
      return;
    }

    // Shelf has room -> cool down anger & cook!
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
      game.passSlots[freeSlot] = {
        id: Date.now() + Math.random(),
        noodle: cooked,
        fresh: 100,
      };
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
      aqiSay('打包台还有碗粉没装完呢！先封盖装袋！');
      return;
    }
    game.passSlots[slotIdx] = null;
    game.wb = {
      noodle: bowl.noodle,
      box: 'normal', // Default to single bowl for crisp speed, 1-click toggles split
      fresh: bowl.fresh,
      toppings: { suansun: false, cong: false, chili: false, egg: false, soy: false },
    };
    AudioFX.grabBowl();
    game.dirtyPass = true;
    game.dirtyWb = true;
  }

  // ==================== WORKBENCH: BOX, TOPPINGS, HOLD-TO-SEAL ====================
  function setWbBox(boxType) {
    if (!game || !game.running || !game.wb) return;
    game.wb.box = boxType;
    AudioFX.boxSelect(boxType === 'split');
    game.dirtyWb = true;
  }

  function toggleTopping(topId) {
    if (!game || !game.running || game.paused) return;
    if (!game.wb) {
      aqiSay('先点上方出餐口的热粉放到打包台哦！');
      return;
    }
    const already = game.wb.toppings[topId];
    if (already) {
      // Allow removing soy milk if toggled by mistake, but toppings once dropped in soup stay (except soy milk!)
      if (topId === 'soy') {
        game.wb.toppings.soy = false;
        AudioFX.click();
        game.dirtyWb = true;
      } else {
        aqiSay(`碗里已经放了${TOPPINGS[topId].name}啦！`);
      }
      return;
    }

    if (topId === 'suansun') {
      if (game.suansunStock <= 0) {
        AudioFX.alert();
        aqiSay('酸笋罐见底了！快点右边“扛桶补酸笋”！');
        startRefillSuansun();
        return;
      }
      game.suansunStock--;
    }
    if (topId === 'egg') {
      if (game.eggStock <= 0) {
        AudioFX.alert();
        aqiSay('炸蛋卖空了！点右边“现炸大酥蛋”！');
        startRefillEgg();
        return;
      }
      game.eggStock--;
    }

    game.wb.toppings[topId] = true;
    if (topId === 'soy') {
      AudioFX.pourDrink();
    } else {
      const pitchMap = { suansun: 0, cong: 1, chili: 2, egg: 3 };
      AudioFX.topping(pitchMap[topId] || 0);
    }
    game.dirtyWb = true;
  }

  function startRefillSuansun() {
    if (!game || !game.running || game.suansunRefilling > 0 || game.suansunStock >= game.stats.suansunMax) return;
    game.suansunRefilling = game.stats.suansunRefillDur;
    AudioFX.click();
    aqiSay('扛一桶新鲜酸笋补满！');
  }

  function startRefillEgg() {
    if (!game || !game.running || game.eggRefilling > 0 || game.eggStock >= game.stats.eggMax) return;
    game.eggRefilling = game.stats.eggRefillDur;
    AudioFX.wokServe();
    aqiSay('滋啦！现炸金黄大泡蛋！');
  }

  function scrubSpill() {
    if (!game || !game.running || game.spillHits <= 0) return;
    game.spillHits--;
    AudioFX.wipe();
    if (game.spillHits <= 0) {
      aqiSay('擦得亮晶晶！速度恢复满血！', true);
      spawnFloatText('台面擦净！', 410, 470, 'good');
    }
    game.dirtyWb = true;
  }

  function discardWorkbench() {
    if (!game || !game.wb) return;
    game.wb = null;
    game.sealing = false;
    game.sealProg = 0;
    AudioFX.deliverBad();
    aqiSay('倒掉重装一碗，下次看清备注呀！');
    game.dirtyWb = true;
  }

  function beginSeal() {
    if (!game || !game.running || game.paused || !game.wb) return;
    if (game.tray.length >= game.stats.trayCap) {
      AudioFX.alert();
      aqiSay('托盘装满啦！先去前厅把粉送掉吧！');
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

    if (completed || prog >= 0.92) {
      // Perfect crisp snap seal!
      AudioFX.sealSnap();
      commitWbToTray(true);
      spawnFloatText('咔哒！完美封口 +¥2', 420, 520, 'good');
      aqiSay('封得严严实实，一滴不漏！', true);
    } else if (prog >= 0.22) {
      // Released too early -> Leaky bag + soup spill hazard!
      AudioFX.spill();
      commitWbToTray(false);
      if (game.spillHits === 0) {
        game.spillHits = 2;
      }
      spawnFloatText('⚠️ 盖子松了！漏汤洒台面！', 420, 500, 'bad');
      aqiSay('哎呀手滑松太早！汤漏台面啦快拿抹布擦！');
    } else {
      // Brief accidental tap -> remind gently without punishing
      aqiSay('按住封盖按钮别松手，等进度条压满哦！');
    }
    game.dirtyWb = true;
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

  // ==================== MATCHING & DELIVERY IN FRONT HALL ====================
  function evaluateBagForCustomer(bag, cust) {
    if (bag.noodle !== cust.noodle) {
      return { ok: false, score: -1, reasons: ['粉类错了'] };
    }
    const reasons = [];
    let deductions = 0;

    if (cust.split && bag.box !== 'split') {
      deductions += 2;
      reasons.push('没做汤粉分离');
    }
    for (const [k, req] of Object.entries(cust.want)) {
      if (req && !bag.toppings[k]) {
        deductions += 1;
        reasons.push(`漏放${TOPPINGS[k].name}`);
      }
    }
    for (const [k, forb] of Object.entries(cust.forbid || {})) {
      if (forb && bag.toppings[k]) {
        deductions += 2;
        reasons.push(`说了免${TOPPINGS[k].name}`);
      }
    }
    if (bag.leaky) {
      deductions += 2;
      reasons.push('盖子没压紧漏汤');
    }
    if (bag.fresh < 28 && bag.box !== 'split') {
      deductions += 2;
      reasons.push('粉都泡坨了');
    }

    return {
      ok: true,
      perfect: deductions === 0,
      deductions,
      score: 100 - deductions * 20,
      reasons,
    };
  }

  function findBestTrayIdxForCustomer(cust) {
    if (game.selectedTrayIdx >= 0 && game.tray[game.selectedTrayIdx]) {
      return game.selectedTrayIdx;
    }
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
      aqiSay('托盘是空的呢！快回打包台装粉！');
      return;
    }

    const trayIdx = findBestTrayIdxForCustomer(cust);
    if (trayIdx < 0) {
      AudioFX.deliverBad();
      aqiSay(`托盘里没有${NOODLES[cust.noodle].name}哦！先回打包台装！`);
      return;
    }

    const bag = game.tray[trayIdx];
    const ev = evaluateBagForCustomer(bag, cust);
    const slotX = 250 + slotIdx * 280;

    if (!ev.ok) {
      AudioFX.deliverBad();
      aqiSay(`哎呀点错了，这位要的是${NOODLES[cust.noodle].name}！`);
      game.selectedTrayIdx = -1;
      game.dirtyTray = true;
      return;
    }

    // Consume bag
    game.tray.splice(trayIdx, 1);
    game.selectedTrayIdx = -1;

    // Calculate pay
    let basePrice = NOODLES[cust.noodle].price;
    Object.keys(TOPPINGS).forEach((k) => {
      if (bag.toppings[k]) basePrice += TOPPINGS[k].price;
    });

    const char = CHARACTERS[cust.charId];
    if (ev.perfect) {
      game.combo++;
      game.maxCombo = Math.max(game.maxCombo, game.combo);
      game.perfectCount++;
      const speedTip = cust.patience / cust.maxPatience > 0.55 ? 4 : 2;
      const sealTip = bag.sealed ? 2 : 0;
      const comboTip = Math.min(8, Math.max(0, game.combo - 1) * 2);
      const earned = basePrice + speedTip + sealTip + comboTip;
      game.money += earned;
      game.tips += speedTip + sealTip + comboTip;
      game.rating = Math.min(100, game.rating + 1);

      AudioFX.deliverGood(game.combo);
      spawnFloatText(`+¥${earned} 完美！`, slotX, 230, 'good');
      if (game.combo >= 2) {
        spawnFloatText(`🔥 老友连击 x${game.combo}`, slotX, 185, 'combo');
      }
      aqiSay(pickRandom(['稳稳当当！下一个！', '谢谢惠顾，趁热嗦粉哦！', '手速在线，五星预定！']), true);

      if (game.reviews.length < 6) {
        game.reviews.push({
          img: char.img,
          who: char.name,
          text: pickRandom(char.happyLines),
          good: true,
        });
      }

      if (cust.isGroup && game.groupTracker.active) {
        game.groupTracker.perfect++;
      }
    } else {
      game.combo = 0;
      const earned = Math.max(6, basePrice - ev.deductions * 3);
      game.money += earned;
      game.rating = Math.max(30, game.rating - Math.min(12, ev.deductions * 4));
      AudioFX.deliverBad();
      const why = ev.reasons.slice(0, 2).join('、');
      spawnFloatText(`+¥${earned} (${why})`, slotX, 230, 'bad');
      aqiSay(`糟了：${why}…下次一定看清小票！`);

      if (game.reviews.length < 6) {
        game.reviews.push({
          img: char.img,
          who: char.name,
          text: `${pickRandom(char.angryLines)}（${why}）`,
          good: false,
        });
      }
    }

    // Track group order bonus
    if (cust.isGroup && game.groupTracker.active) {
      game.groupTracker.done++;
      if (game.groupTracker.done >= game.groupTracker.total) {
        game.groupTracker.active = false;
        if (game.groupTracker.perfect >= game.groupTracker.total) {
          game.money += 30;
          AudioFX.victory();
          showToast('🎉 写字楼团建 3 连单全完美！老友打包王奖励 +¥30！');
          spawnFloatText('团建全完美 +¥30!', 640, 210, 'combo');
        }
      }
    }

    // Spawn empty dine-in bowl occasionally for +¥3 cleanup bonus!
    if (cust.orderType === 'dinein' && game.dirtyBowls.length < 3) {
      game.dirtyBowls.push({ id: Date.now() + Math.random() });
      game.dirtyBowlsFlag = true;
    }

    game.ordersDone++;
    game.customers[slotIdx] = null;
    game.dirtyTray = true;
    game.dirtyTickets = true;
    game.dirtyHall = true;

    // Check target completion!
    if (game.ordersDone >= game.level.targetOrders) {
      finishShift();
    }
  }

  function useRadishSoothe() {
    if (!game || !game.running || game.radishCd > 0) return;
    // Find most impatient customer
    let target = null;
    let lowestRatio = 2;
    game.customers.forEach((c) => {
      if (c) {
        const r = c.patience / c.maxPatience;
        if (r < lowestRatio) {
          lowestRatio = r;
          target = c;
        }
      }
    });
    if (!target) {
      aqiSay('前厅暂时没人等餐哦，酸萝卜先留着！');
      return;
    }
    target.patience = Math.min(target.maxPatience, target.patience + target.maxPatience * 0.36);
    game.radishCd = 8.0;
    AudioFX.deliverGood(1);
    const slotX = 250 + target.slot * 280;
    spawnFloatText('🥕 酸萝卜续命 +35%耐心！', slotX, 240, 'good');
    aqiSay(`阿叔/小哥先吃碟免费酸萝卜，马上出餐！`, true);
    game.dirtyHall = true;
    game.dirtyTickets = true;
  }

  // ==================== SCRIPTED PEAK-HOUR CRISES ====================
  function triggerBloggerCrisis() {
    game.bloggerDone = true;
    game.crisisActive = true;
    game.crisisTimer = 10.0;
    AudioFX.setBgmMode('crisis');
    AudioFX.alert();
    AudioFX.huoShout();

    $('#crisis-title').textContent = '直播网红堵窗口：“免酸笋免豆豉免蒜免辣！”';
    $('#crisis-left-img').src = 'assets/img/char_blogger.png';
    $('#crisis-left-line').textContent =
      '“家人们谁懂啊！打卡南宁老字号！小姐姐给我来份老友粉——但我吃不了臭和辣，帮我免酸笋、免豆豉、免蒜、免辣椒，多拍点锅气哈！”';
    $('#crisis-right-img').src = 'assets/img/char_uncle_huo.png';
    $('#crisis-right-line').textContent =
      '“咩话？！免酸笋免豆豉免蒜免辣？！你让他去隔壁点碗白粥算了咧！拿走你的补光灯别晃我眼睛！”';

    const choices = $('#crisis-choices');
    choices.innerHTML = '';

    const optA = document.createElement('button');
    optA.className = 'choice-btn';
    optA.innerHTML = `
      <b>🥤 方案 A：阿琪甜妹高情商救场</b>
      <span>递杯招牌冰豆浆 + 推荐鲜甜“清汤猪杂伊面”，顺手把他请到门口打卡位不挡通道！</span>
      <span class="choice-effect">效果：好评 +8% · 网红打赏 +¥25 · 瞬间疏通</span>
    `;
    optA.addEventListener('click', () => resolveBloggerCrisis('smooth'));

    const optB = document.createElement('button');
    optB.className = 'choice-btn';
    optB.innerHTML = `
      <b>🔥 方案 B：力挺表舅硬核科普怼回</b>
      <span>“靓仔，没酸笋豆豉那不叫老友粉，叫骨头汤煮河粉咧！要吃正宗老友味请看菜单！”</span>
      <span class="choice-effect">效果：火叔狂喜！怒气清零 + 爆炒加速 20 秒（好评微降 2%）</span>
    `;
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
      showToast('✨ 阿琪高情商救场成功！博主狂夸 +¥25，好评率 +8%！');
      aqiSay('一杯冰豆浆搞定直播大哥，表舅消消气~', true);
      game.reviews.unshift({
        img: 'assets/img/char_blogger.png',
        who: '探店达人',
        text: '打包妹子阿琪情商绝了！冰豆浆好喝，清汤猪杂面鲜掉眉毛！',
        good: true,
      });
    } else if (choice === 'roast') {
      game.huoAnger = 0;
      game.huoStrikeTimer = 0;
      game.huoBoostTimer = 20;
      game.rating = Math.max(40, game.rating - 2);
      AudioFX.wokServe();
      showToast('🔥 表舅大呼解气！火叔进入【猛火狂飙】出锅加速 20 秒！');
      huoSay('还是阿琪懂老友粉的灵魂！表舅给你加速爆炒！');
      aqiSay('哈哈表舅火力全开了，趁机猛冲一波！', true);
    } else {
      // Timeout
      game.rating = Math.max(40, game.rating - 5);
      game.huoAnger = Math.min(100, game.huoAnger + 25);
      AudioFX.deliverBad();
      showToast('💥 犹豫太久堵了窗口！好评 -5%');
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
    aqiSay('糟了！实习骑手拎错 #38 特辣单了！快切前厅拦住他！');
  }

  function interceptWrongRider() {
    if (!game || !game.chaseActive) return;
    game.chaseActive = false;
    $('#global-urgent-banner').classList.add('hidden');
    $('#chase-event-layer').classList.add('hidden');
    game.money += 20;
    game.rating = Math.min(100, game.rating + 6);
    AudioFX.deliverGood(4);
    spawnFloatText('🛵 拦截成功换回#38！+¥20', 640, 150, 'combo');
    showToast('👏 阿琪百米冲刺截停实习骑手！换回 #38/#83，应急奖金 +¥20！');
    aqiSay('呼…差点把特辣猪杂送给宝宝餐，吓死我咯！', true);
  }

  function triggerGroupOrderWave() {
    game.groupSpawned = true;
    game.groupTracker = { active: true, total: 3, done: 0, perfect: 0 };
    showToast('📋 写字楼行政一口气下了 3 份团建单！全完美奖励 +¥30！');
    AudioFX.printer();

    const presets = [
      { charId: 'office', noodle: 'bian', split: true, orderType: 'group', isGroup: true, groupIndex: 1, want: { suansun: true, cong: false, chili: false, egg: true, soy: false }, forbid: { cong: true }, customLine: '团建单1/3：扁粉分离加炸蛋，千万免葱！' },
      { charId: 'office', noodle: 'yuan', split: false, orderType: 'group', isGroup: true, groupIndex: 2, want: { suansun: true, cong: true, chili: false, egg: false, soy: true }, forbid: { chili: true }, customLine: '团建单2/3：圆粉多酸笋加葱配豆浆，免辣！' },
      { charId: 'office', noodle: 'yimian', split: true, orderType: 'group', isGroup: true, groupIndex: 3, want: { suansun: true, cong: false, chili: true, egg: true, soy: false }, forbid: {}, customLine: '团建单3/3：老友伊面分离加炸蛋小米辣！' },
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

  // ==================== MAIN 60FPS LOOP ====================
  function loop(ts) {
    if (!game || !game.running) return;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = Math.min(0.08, Math.max(0, rawDt));

    if (!game.paused) {
      if (game.crisisActive) {
        // Count down crisis choice timer while pausing shift stress
        game.crisisTimer -= dt;
        $('#crisis-timer').textContent = Math.max(0, Math.ceil(game.crisisTimer));
        if (game.crisisTimer <= 0) {
          resolveBloggerCrisis('timeout');
        }
      } else {
        tickSimulation(dt);
      }
    }

    rafId = requestAnimationFrame(loop);
  }

  function tickSimulation(dt) {
    const lv = game.level;
    game.elapsed += dt;

    // 1. Wave progression & Rain intensity
    const progress = Math.max(game.elapsed / lv.durationSec, game.ordersDone / lv.targetOrders);
    const newWave = progress < 0.28 ? 1 : progress < 0.62 ? 2 : 3;
    if (newWave !== game.wave) {
      game.wave = newWave;
      AudioFX.setRainIntensity(lv.rainLevel[newWave - 1]);
      AudioFX.setBgmMode(`wave${newWave}`);
      if (newWave === 2) {
        AudioFX.printer();
        showToast('🌧️ Wave 2 暴雨突袭！外卖打印机暴走，骑手大军来袭！');
        aqiSay('暴雨下来咯，外卖单响爆了！稳住手速！');
      } else if (newWave === 3) {
        AudioFX.scooterHorn();
        showToast('🔥 Wave 3 终极午高峰修罗场！全员加速冲刺！');
        huoSay('顶住最后半小时！火叔开猛火啦！');
      }
    }

    // 2. Trigger scripted events cleanly
    if (lv.hasBloggerCrisis && !game.bloggerDone && progress >= 0.36) {
      triggerBloggerCrisis();
      return;
    }
    if (lv.hasGroupOrder && !game.groupSpawned && progress >= 0.52) {
      const freeCount = game.customers.filter((c) => !c).length;
      if (freeCount >= 2) {
        triggerGroupOrderWave();
      }
    }
    if (lv.hasChaseCrisis && !game.chaseDone && progress >= 0.66) {
      triggerRiderChaseCrisis();
    }

    // 3. Chase crisis timer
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
        showToast('💥 没拦住骑手！赔单 -¥15，好评率 -8%！');
      }
    }

    // 4. Spawn new customers
    game.spawnTimer -= dt;
    const activeCusts = game.customers.filter(Boolean).length;
    const maxConcurrent = game.wave === 1 ? 2 : game.wave === 2 ? 3 : 4;
    if (game.spawnTimer <= 0 && activeCusts < maxConcurrent && game.ordersDone + activeCusts < lv.targetOrders + 3) {
      spawnCustomer();
      game.spawnTimer = lv.spawnInterval[game.wave - 1] * (0.85 + Math.random() * 0.3);
    }

    // 5. Update Uncle Huo wok & pass shelf mushiness
    updateWok(dt);
    let passChanged = false;
    game.passSlots.forEach((b) => {
      if (b) {
        const rate = NOODLES[b.noodle].mushRate * 2.1;
        b.fresh = Math.max(5, b.fresh - rate * dt);
        passChanged = true;
      }
    });

    // 6. Workbench mushiness & Hold-to-Seal
    if (game.wb && game.wb.box !== 'split') {
      game.wb.fresh = Math.max(5, game.wb.fresh - NOODLES[game.wb.noodle].mushRate * 2.2 * dt);
    }
    if (game.sealing && game.wb) {
      const slowFactor = game.spillHits > 0 ? 0.58 : 1.0;
      game.sealProg += (dt * slowFactor) / game.stats.sealDur;
      $('#seal-progress-fill').style.width = `${Math.min(100, game.sealProg * 100)}%`;
      if (game.sealProg >= 1.0) {
        endSeal(true);
      }
    }

    // 7. Refill timers
    if (game.suansunRefilling > 0) {
      game.suansunRefilling -= dt;
      const pct = Math.min(100, (1 - game.suansunRefilling / game.stats.suansunRefillDur) * 100);
      $('#refill-suansun-bar').style.width = `${pct}%`;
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
      const pct = Math.min(100, (1 - game.eggRefilling / game.stats.eggRefillDur) * 100);
      $('#refill-egg-bar').style.width = `${pct}%`;
      if (game.eggRefilling <= 0) {
        game.eggRefilling = 0;
        game.eggStock = game.stats.eggMax;
        $('#refill-egg-bar').style.width = '0%';
        AudioFX.deliverGood(1);
        game.dirtyWb = true;
      }
    }

    // 8. Tray mushiness (only non-split bags lose freshness!)
    game.tray.forEach((bag) => {
      if (bag.box !== 'split') {
        bag.fresh = Math.max(5, bag.fresh - NOODLES[bag.noodle].mushRate * 2.4 * dt);
      }
    });

    // 9. Front hall customer patience & radish cooldown
    if (game.radishCd > 0) {
      game.radishCd = Math.max(0, game.radishCd - dt);
    }
    let custTimedOut = false;
    game.customers.forEach((c, idx) => {
      if (!c) return;
      c.patience -= dt;
      if (c.patience <= 0) {
        custTimedOut = true;
        game.customers[idx] = null;
        game.combo = 0;
        game.rating = Math.max(25, game.rating - 10);
        AudioFX.deliverBad();
        showToast(`😡 ${c.name} 等太久气走啦！好评 -10%`);
        if (game.reviews.length < 6) {
          game.reviews.push({
            img: CHARACTERS[c.charId].img,
            who: c.name,
            text: '高峰期等太久饿扁了，先走一步！',
            good: false,
          });
        }
      }
    });
    if (custTimedOut) {
      game.dirtyHall = true;
      game.dirtyTickets = true;
    }

    // 10. Shift end by timer
    if (game.elapsed >= lv.durationSec) {
      finishShift();
      return;
    }

    // 11. Smooth UI updates
    updateLiveMeters();
    if (passChanged) updatePassMushBars();
    if (game.dirtyTickets) renderTickets();
    if (game.dirtyPass) renderPassShelf();
    if (game.dirtyWb) renderWorkbench();
    if (game.dirtyTray) renderTray();
    if (game.dirtyHall) renderFrontHall();
    if (game.dirtyBowlsFlag) renderDirtyBowls();
  }

  // ==================== FINISH SHIFT & SETTLEMENT ====================
  function finishShift() {
    if (!game || game.ended) return;
    game.ended = true;
    game.running = false;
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

    // Save progress!
    save.coins += game.money;
    save.totalServed += game.ordersDone;
    save.levelStars[lv.id] = Math.max(save.levelStars[lv.id] || 0, stars);
    writeSave(save);

    AudioFX.victory();
    $('#result-level-label').textContent = lv.name;
    $('#result-headline').textContent =
      stars === 3 ? '🏆 午高峰完美封神！阿琪无敌！' : stars === 2 ? '✨ 爆单稳稳接住！干得漂亮！' : stars === 1 ? '👍 勉强扛过高峰，升级装备会更爽！' : '😅 高峰期太猛啦，升级再来战！';
    $('#result-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('#res-orders').textContent = `${game.ordersDone} / ${lv.targetOrders} 单`;
    $('#res-money').textContent = `¥${game.money} (含小费 ¥${game.tips})`;
    $('#res-combo').textContent = `x${game.maxCombo}`;
    $('#res-rating').textContent = `${Math.round(game.rating)}%`;
    $('#res-earned').textContent = `+¥${game.money}`;

    // Build reviews wall
    const revWrap = $('#res-reviews-list');
    revWrap.innerHTML = '';
    const revs =
      game.reviews.length > 0
        ? game.reviews.slice(0, 3)
        : [{ img: 'assets/img/char_local_uncle.png', who: '拖鞋阿叔', text: '阿琪妹加油，多练两把就是打包战神咯！', good: true }];
    revs.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'review-item';
      div.innerHTML = `
        <img src="${r.img}" alt="${r.who}" />
        <div>
          <b>${r.good ? '👍' : '😅'} ${r.who}：</b>“${r.text}”
        </div>
      `;
      revWrap.appendChild(div);
    });

    const nextLv = LEVELS.find((l) => l.id === lv.id + 1);
    const nextUnlocked = nextLv && totalStars(save) >= nextLv.unlockStars;
    $('#btn-res-next').textContent = nextUnlocked ? `▶ 挑战${nextLv.code}` : '🏠 返回主菜单';

    $('#modal-result').classList.remove('hidden');
  }

  // ==================== RENDERING FUNCTIONS ====================
  function renderAll() {
    renderTickets();
    renderPassShelf();
    renderWorkbench();
    renderTray();
    renderFrontHall();
    renderDirtyBowls();
    updateLiveMeters();
  }

  function formatOrderChips(order) {
    const chips = [];
    chips.push(`<span class="chip noodle">${NOODLES[order.noodle].name}</span>`);
    if (order.split) chips.push(`<span class="chip split">🍱汤粉分离</span>`);
    Object.entries(order.want).forEach(([k, v]) => {
      if (v) {
        const cls = k === 'soy' ? 'soy' : '';
        chips.push(`<span class="chip ${cls}">${TOPPINGS[k].icon}${TOPPINGS[k].name}</span>`);
      }
    });
    Object.entries(order.forbid || {}).forEach(([k, v]) => {
      if (v) chips.push(`<span class="chip no">🚫免${TOPPINGS[k].name}</span>`);
    });
    return chips.join('');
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
    $('#ticket-count-badge').textContent = `${active.length}单`;

    if (active.length === 0) {
      list.innerHTML = `<div class="ticket-empty">打印机歇息中…马上来单！</div>`;
      return;
    }

    list.innerHTML = active
      .map((c) => {
        const ready = hasMatchingBagInTray(c);
        const pct = Math.max(0, Math.min(100, (c.patience / c.maxPatience) * 100));
        const tagCls = c.isGroup ? 'group' : c.orderType === 'delivery' ? 'delivery' : '';
        const tagLabel = c.isGroup ? `团建${c.groupIndex}` : c.orderType === 'delivery' ? `外卖 #${c.id}` : c.orderType === 'dinein' ? `堂食 #${c.id}` : `自提 #${c.id}`;
        const urgent = pct < 32;
        return `
        <div class="ticket-item ${ready ? 'matched-ready' : ''} ${urgent ? 'urgent' : ''}" data-tid="${c.id}">
          <div class="tk-top">
            <span class="tk-tag ${tagCls}">${tagLabel} · ${c.name}</span>
            ${ready ? `<span class="tk-status-ok">✔ 托盘已备好</span>` : ''}
          </div>
          <div class="tk-chips">${formatOrderChips(c)}</div>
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
        el.innerHTML = `<span class="pass-empty-label">出餐位 ${idx + 1}</span>`;
      } else {
        const isNeeded = neededNoodles.has(bowl.noodle);
        el.className = `pass-slot filled ${isNeeded ? 'needed' : ''}`;
        el.innerHTML = `
          <div class="pass-bowl-top">
            <img src="assets/img/dish_laoyoufen.png" alt="热粉" class="pass-bowl-img" />
            <div>
              <div class="pass-noodle-name">${NOODLES[bowl.noodle].name}</div>
              <div class="pass-sub">点我装盒</div>
            </div>
          </div>
          <div class="pass-mush-bar"><div class="pass-mush-fill" style="width:${bowl.fresh}%"></div></div>
        `;
      }
    });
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

    // Container active state
    $('#btn-box-normal').classList.toggle('active', !!wb && wb.box === 'normal');
    $('#btn-box-split').classList.toggle('active', !!wb && wb.box === 'split');

    // Workbench visual
    $('#wb-empty-hint').classList.toggle('hidden', !!wb);
    $('#wb-active-bowl').classList.toggle('hidden', !wb);
    $('#btn-seal').disabled = !wb;
    $('#btn-wb-clear').disabled = !wb;

    if (wb) {
      $('#wb-noodle-pill').textContent = NOODLES[wb.noodle].name;
      const boxPill = $('#wb-box-pill');
      boxPill.textContent = wb.box === 'split' ? '🍱 汤粉分离' : '🥡 普通碗';
      boxPill.classList.toggle('split', wb.box === 'split');

      const added = Object.entries(wb.toppings)
        .filter(([, v]) => v)
        .map(([k]) => `<span class="chip ${k === 'soy' ? 'soy' : ''}">${TOPPINGS[k].icon}${TOPPINGS[k].name}</span>`);
      $('#wb-toppings-chips').innerHTML = added.length > 0 ? added.join('') : `<span class="wb-chip-empty">原味底汤 · 点右侧加配料</span>`;
    }

    // Toppings buttons active & stocks
    $$('.top-bin').forEach((btn) => {
      const k = btn.dataset.top;
      btn.classList.toggle('added', !!wb && !!wb.toppings[k]);
    });
    $('#stock-suansun').textContent = game.suansunStock;
    $('#stock-egg').textContent = game.eggStock;
    $('#btn-top-suansun').classList.toggle('empty-stock', game.suansunStock === 0);
    $('#btn-top-egg').classList.toggle('empty-stock', game.eggStock === 0);
    $('#btn-refill-suansun').classList.toggle('alert-glow', game.suansunStock === 0 && game.suansunRefilling === 0);
    $('#btn-refill-egg').classList.toggle('alert-glow', game.eggStock === 0 && game.eggRefilling === 0);

    // Spill overlay & mop
    const hasSpill = game.spillHits > 0;
    $('#spill-overlay').classList.toggle('hidden', !hasSpill);
    $('#spill-hits').textContent = game.spillHits;
    $('#btn-mop').classList.toggle('alert-glow', hasSpill);
  }

  function renderTray() {
    game.dirtyTray = false;
    const cap = game.stats.trayCap;
    $('#tray-capacity-label').textContent = `${game.tray.length} / ${cap} 袋`;
    const wrap = $('#tray-slots');
    wrap.innerHTML = '';

    for (let i = 0; i < 4; i++) {
      const div = document.createElement('div');
      if (i >= cap) {
        div.className = 'tray-slot locked-slot';
        div.textContent = '🔒 升级大托盘解锁';
        wrap.appendChild(div);
        continue;
      }
      const bag = game.tray[i];
      if (!bag) {
        div.className = 'tray-slot';
        div.textContent = `空托盘位 ${i + 1}`;
        wrap.appendChild(div);
        continue;
      }
      const sel = game.selectedTrayIdx === i;
      div.className = `tray-slot filled ${sel ? 'selected' : ''} ${bag.leaky ? 'leaky' : ''}`;
      const icons = Object.entries(bag.toppings)
        .filter(([, v]) => v)
        .map(([k]) => TOPPINGS[k].icon)
        .join(' ');
      div.innerHTML = `
        <div class="ts-top">
          <span>${bag.box === 'split' ? '🍱' : '🥡'} ${NOODLES[bag.noodle].name} ${bag.leaky ? '⚠️松盖' : '✅'}</span>
          <button class="ts-del" title="丢弃">×</button>
        </div>
        <div class="ts-icons">${icons || '原味无加料'}</div>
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
      const canServe = hasMatchingBagInTray(cust) || (game.selectedTrayIdx >= 0 && game.tray[game.selectedTrayIdx]?.noodle === cust.noodle) || hasAnyNoodleBagInTray(cust);
      const perfectReady = hasMatchingBagInTray(cust);
      const badgeCls = cust.isGroup ? 'group' : cust.orderType === 'delivery' ? 'delivery' : '';
      const badgeText = cust.isGroup ? `团建 ${cust.groupIndex}/3` : cust.orderType === 'delivery' ? `外卖 #${cust.id}` : cust.orderType === 'dinein' ? `堂食 #${cust.id}` : `自提 #${cust.id}`;

      slotEl.innerHTML = `
        <div class="customer-card ${canServe ? 'can-serve' : ''} ${pct < 30 ? 'impatient' : ''}" data-cidx="${idx}">
          <div class="cust-bubble">
            <div class="cb-head">
              <span class="cb-who">${cust.name}</span>
              <span class="cb-badge ${badgeCls}">${badgeText}</span>
            </div>
            <div class="cb-line">“${cust.line}”</div>
            <div class="cb-reqs">${formatOrderChips(cust)}</div>
            ${perfectReady ? `<div class="cb-serve-hint">✨ 点我立刻递餐！</div>` : canServe ? `<div class="cb-serve-hint" style="background:#d97b22">🛍️ 点我递餐（核对配料）</div>` : ''}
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
  }

  function renderDirtyBowls() {
    game.dirtyBowlsFlag = false;
    const zone = $('#hall-dirty-bowls');
    zone.innerHTML = '';
    game.dirtyBowls.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.className = 'dirty-bowl-btn';
      btn.innerHTML = `🍜 收空碗 <span style="color:#b34022">+¥3</span>`;
      btn.addEventListener('click', () => {
        game.dirtyBowls.splice(idx, 1);
        game.money += 3;
        game.tips += 3;
        AudioFX.deliverGood(1);
        spawnFloatText('收碗整洁 +¥3', 260 + idx * 110, 520, 'good');
        game.dirtyBowlsFlag = true;
      });
      zone.appendChild(btn);
    });
  }

  function updateLiveMeters() {
    const lv = game.level;
    // Clock
    const frac = Math.min(1, game.elapsed / lv.durationSec);
    const totalMins = Math.floor(lv.startMin + (lv.endMin - lv.startMin) * frac);
    const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    $('#hud-clock').textContent = `${hh}:${mm}`;

    // Wave pill
    const wp = $('#hud-wave-pill');
    const waveText = game.wave === 1 ? 'Wave 1 · 预热' : game.wave === 2 ? 'Wave 2 · 暴雨爆单' : 'Wave 3 · 修罗场';
    wp.textContent = waveText;
    wp.classList.toggle('hot', game.wave >= 2);

    // Rain visual opacity
    $('#hall-rain').style.opacity = String(lv.rainLevel[game.wave - 1] * 0.72);

    // Metrics
    $('#hud-orders').textContent = game.ordersDone;
    $('#hud-money').textContent = game.money;
    $('#hud-rating').textContent = Math.round(game.rating);

    const comboEl = $('#hud-combo');
    comboEl.classList.toggle('hidden', game.combo < 2);
    if (game.combo >= 2) comboEl.textContent = `🔥 连击 x${game.combo}`;

    // Uncle Huo anger bar
    $('#huo-anger-fill').style.width = `${game.huoAnger}%`;

    // Workbench mushiness bar
    if (game.wb) {
      const mBar = $('#wb-mush-fill');
      const val = game.wb.box === 'split' ? 100 : game.wb.fresh;
      mBar.style.width = `${val}%`;
      mBar.style.background = game.wb.box === 'split' ? '#2c7c66' : val < 35 ? '#e23c32' : val < 65 ? '#f5b82e' : '#2bb673';
    }

    // Tray freshness bars
    game.tray.forEach((bag, i) => {
      const bar = $(`[data-traybar="${i}"]`);
      if (bar) {
        const val = bag.box === 'split' ? 100 : bag.fresh;
        bar.style.width = `${val}%`;
        bar.style.background = bag.box === 'split' ? '#2c7c66' : val < 35 ? '#e23c32' : val < 65 ? '#f5b82e' : '#2bb673';
      }
    });

    // Front hall live patience bars (smooth without rebuilding cards!)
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
      // Also update ticket patience bar smoothly
      const tkBar = $(`.ticket-item[data-tid="${c.id}"] .tk-patience-fill`);
      if (tkBar) {
        tkBar.style.width = `${pct}%`;
        tkBar.style.background = pct < 32 ? '#e23c32' : pct < 60 ? '#f5b82e' : '#2bb673';
      }
    });

    // Radish cooldown button
    const radBtn = $('#btn-radish');
    radBtn.disabled = game.radishCd > 0;
    $('#radish-cd-text').textContent =
      game.radishCd > 0 ? `冷却中 ${game.radishCd.toFixed(1)}s` : '就绪 · 恢复最急客人 +35% 耐心';

    // Cross-scene alert badges
    const passCount = game.passSlots.filter(Boolean).length;
    const kitchenUrgent = passCount >= 3 || game.huoAnger >= 45;
    $('#hud-kitchen-alert').classList.toggle('hidden', game.view === 'kitchen' || !kitchenUrgent);
    $('#hud-kitchen-count').textContent = `${passCount}/4`;

    const hallNeedAttention = game.view === 'kitchen' && (urgentHall > 0 || game.chaseActive || (game.tray.length > 0 && totalHall > 0));
    $('#hud-hall-alert').classList.toggle('hidden', !hallNeedAttention);
    $('#hud-hall-count').textContent = game.chaseActive ? '拦人!' : `${totalHall}人`;

    // Edge switch badges
    const edgeHall = $('#edge-hall-badge');
    edgeHall.classList.toggle('hidden', totalHall === 0 && !game.chaseActive);
    edgeHall.textContent = game.chaseActive ? '!' : totalHall;

    const edgeKitchen = $('#edge-kitchen-badge');
    edgeKitchen.classList.toggle('hidden', passCount === 0);
    edgeKitchen.textContent = passCount;
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    // Title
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

    // Unlock and start cheerful title BGM on very first user gesture anywhere (iOS/WeChat safe)
    const autoStartBgm = () => {
      AudioFX.unlock();
      if (!game || !game.running) {
        AudioFX.setBgmMode('title');
      }
      ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) =>
        window.removeEventListener(ev, autoStartBgm)
      );
    };
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) =>
      window.addEventListener(ev, autoStartBgm, { passive: true })
    );
    document.addEventListener('WeixinJSBridgeReady', () => {
      AudioFX.unlock();
      if (!game || !game.running) AudioFX.setBgmMode('title');
    });

    // Mobile rotation toggle & WeChat tip close
    const rotBtn = $('#btn-rotate-toggle');
    if (rotBtn) {
      rotBtn.addEventListener('click', () => {
        AudioFX.unlock();
        AudioFX.click();
        autoRotatePortrait = !autoRotatePortrait;
        fitStage();
        showToast(autoRotatePortrait ? '📱 已开启自动横屏满屏（支持竖屏锁定）' : '📱 已切换为跟随系统方向');
      });
    }
    const wxClose = $('#btn-close-wx-tip');
    if (wxClose) {
      wxClose.addEventListener('click', () => {
        AudioFX.unlock();
        AudioFX.click();
        $('#wechat-tip').classList.add('hidden');
      });
    }

    // Prevent long-press browser context menu on touch devices (keeps Hold-to-Seal rock solid)
    $('#stage').addEventListener('contextmenu', (e) => e.preventDefault());

    // Auto-pause gracefully when switching away to reply to a WeChat message
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game && game.running && !game.paused && !game.ended) {
        endSeal(false);
        game.paused = true;
        AudioFX.setBgmMode('off');
        $('#modal-pause').classList.remove('hidden');
      }
    });

    // Intro & Finale
    $('#btn-intro-go').addEventListener('click', beginShift);
    $('#btn-finale-next').addEventListener('click', showSettlement);

    // Pause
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
      $('#modal-pause').classList.add('hidden');
      $('#screen-game').classList.remove('active');
      $('#screen-title').classList.add('active');
      refreshTitleUI();
    });

    // Result actions
    $('#btn-res-shop').addEventListener('click', openShop);
    $('#btn-res-retry').addEventListener('click', () => {
      if (game) startLevel(game.level.id);
    });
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

    // Scene switching
    $('#btn-goto-hall').addEventListener('click', () => setView('hall'));
    $('#btn-goto-kitchen').addEventListener('click', () => setView('kitchen'));
    $('#btn-switch-dock').addEventListener('click', toggleView);
    $('#hud-kitchen-alert').addEventListener('click', () => setView('kitchen'));
    $('#hud-hall-alert').addEventListener('click', () => setView('hall'));
    $('#btn-urgent-jump').addEventListener('click', () => setView('hall'));

    // Kitchen Pass Shelf slots
    $$('#pass-shelf .pass-slot').forEach((el, idx) => {
      el.addEventListener('click', () => grabPassBowl(idx));
    });

    // Shout to Uncle Huo buttons
    $$('.shout-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!game || !game.running) return;
        const n = btn.dataset.noodle;
        if (game.shoutQueue.length < 3) {
          game.shoutQueue.push(n);
          AudioFX.click();
          huoSay(`收到！下一锅马上炒${NOODLES[n].name}！`);
          btn.classList.add('queued');
          setTimeout(() => btn.classList.remove('queued'), 420);
        }
      });
    });

    // Container buttons
    $('#btn-box-normal').addEventListener('click', () => setWbBox('normal'));
    $('#btn-box-split').addEventListener('click', () => setWbBox('split'));

    // Toppings buttons
    $$('.top-bin').forEach((btn) => {
      btn.addEventListener('click', () => toggleTopping(btn.dataset.top));
    });

    // Hold-to-Seal (Pointer + iOS/Android WeChat Touch bulletproof)
    const sealBtn = $('#btn-seal');
    sealBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!game || !game.sealing) beginSeal();
    });
    sealBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        AudioFX.unlock();
        if (!game || !game.sealing) beginSeal();
      },
      { passive: false }
    );
    window.addEventListener('pointerup', () => endSeal(false));
    window.addEventListener('pointercancel', () => endSeal(false));
    window.addEventListener('touchend', () => endSeal(false));
    window.addEventListener('touchcancel', () => endSeal(false));
    window.addEventListener('blur', () => endSeal(false));

    // Mobile Horizontal Swipe to switch Kitchen <-> Front Hall (respects 90deg CSS rotation!)
    let swipeStart = null;
    const sv = $('#scene-viewport');
    sv.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        if (e.target.closest('#btn-seal') || e.target.closest('.ticket-list')) return;
        swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      },
      { passive: true }
    );
    sv.addEventListener(
      'touchend',
      (e) => {
        if (!swipeStart || !game || !game.running || game.paused || game.crisisActive) {
          swipeStart = null;
          return;
        }
        const t = e.changedTouches[0];
        const dx = t.clientX - swipeStart.x;
        const dy = t.clientY - swipeStart.y;
        swipeStart = null;
        // Convert screen swipe delta into logical stage horizontal delta
        const ldx = stageRotated ? dy : dx;
        const ldy = stageRotated ? -dx : dy;
        if (Math.abs(ldx) > 58 && Math.abs(ldx) > Math.abs(ldy) * 1.35) {
          if (ldx < 0 && game.view === 'kitchen') setView('hall');
          else if (ldx > 0 && game.view === 'hall') setView('kitchen');
        }
      },
      { passive: true }
    );

    $('#btn-wb-clear').addEventListener('click', discardWorkbench);
    $('#btn-refill-suansun').addEventListener('click', startRefillSuansun);
    $('#btn-refill-egg').addEventListener('click', startRefillEgg);
    $('#btn-mop').addEventListener('click', scrubSpill);
    $('#spill-overlay').addEventListener('click', scrubSpill);

    // Front hall interactions
    $('#btn-radish').addEventListener('click', useRadishSoothe);
    $('#btn-intercept-rider').addEventListener('click', interceptWrongRider);

    // Keyboard shortcuts (Space / Tab to switch rooms, 1-4 grab pass slots)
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

  // ==================== BOOT ====================
  bindEvents();
  refreshTitleUI();
})();
