// Game Data v2.0 — Ultra-clean visual icons, punchy short strings, zero text bloat

const NOODLES = {
  bian: { id: 'bian', name: '扁粉', short: '扁', color: '#ffe5a8', mushRate: 1.0, price: 14 },
  yuan: { id: 'yuan', name: '圆粉', short: '圆', color: '#fff8ec', mushRate: 0.72, price: 14 },
  yimian: { id: 'yimian', name: '伊面', short: '伊', color: '#ffd066', mushRate: 1.45, price: 16 },
};

const TOPPINGS = {
  suansun: { id: 'suansun', name: '酸笋', icon: '🎋', price: 2 },
  cong: { id: 'cong', name: '葱花', icon: '🌿', price: 0 },
  chili: { id: 'chili', name: '辣', icon: '🌶️', price: 1 },
  egg: { id: 'egg', name: '炸蛋', icon: '🍳', price: 4 },
  soy: { id: 'soy', name: '豆浆', icon: '🥛', price: 4 },
};

const CHARACTERS = {
  uncle: {
    id: 'uncle',
    name: '阿叔',
    img: 'assets/img/char_local_uncle.png',
    happyLines: ['粉Q弹，够味！', '酸笋正宗！'],
    angryLines: ['搞错咯阿琪…', '粉泡坨啦！'],
  },
  office: {
    id: 'office',
    name: '友女',
    img: 'assets/img/char_office_lady.png',
    happyLines: ['备注全对五星！', '炸蛋绝了！'],
    angryLines: ['配料不对呀…', '午休结束啦！'],
  },
  rider: {
    id: 'rider',
    name: '阿强',
    img: 'assets/img/char_rider.png',
    happyLines: ['一滴不漏，稳！', '准时起飞！'],
    angryLines: ['要超时扣钱啦！', '客人要投诉！'],
  },
  blogger: {
    id: 'blogger',
    name: '达人',
    img: 'assets/img/char_blogger.png',
    happyLines: ['出片！超香！', '老友粉yyds！'],
    angryLines: ['等太久啦…', '跟点的不一样！'],
  },
};

const LEVELS = [
  {
    id: 1,
    code: '第1关',
    name: '暴雨午高峰',
    targetOrders: 12,
    durationSec: 175,
    startMin: 11 * 60 + 50,
    endMin: 13 * 60 + 10,
    spawnInterval: [9.5, 6.8, 5.8],
    patienceBase: 48,
    rainLevel: [0.25, 0.85, 1.0],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: true,
    unlockStars: 0,
  },
  {
    id: 2,
    code: '第2关',
    name: '中山路夜市',
    targetOrders: 16,
    durationSec: 185,
    startMin: 21 * 60 + 0,
    endMin: 22 * 60 + 40,
    spawnInterval: [7.8, 5.6, 4.9],
    patienceBase: 43,
    rainLevel: [0.1, 0.35, 0.5],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: false,
    unlockStars: 1,
  },
  {
    id: 3,
    code: '第3关',
    name: '写字楼闪击',
    targetOrders: 20,
    durationSec: 195,
    startMin: 12 * 60 + 0,
    endMin: 13 * 60 + 20,
    spawnInterval: [6.8, 4.8, 4.2],
    patienceBase: 39,
    rainLevel: [0.5, 0.9, 1.0],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: false,
    unlockStars: 3,
  },
];

const UPGRADES = [
  { id: 'tray', name: '大托盘', icon: '🛍️', desc: '容量 3 → 4 袋', maxLevel: 1, costs: [120] },
  { id: 'lid', name: '防漏快盖', icon: '🔒', desc: '封盖提速 2 倍', maxLevel: 2, costs: [90, 180] },
  { id: 'suansun', name: '大酸笋坛', icon: '🏺', desc: '库存 6→10→15', maxLevel: 2, costs: [80, 150] },
  { id: 'egg', name: '酥蛋保温', icon: '🍳', desc: '容量 3→5→7', maxLevel: 2, costs: [85, 160] },
  { id: 'wok', name: '猛火默契', icon: '🔥', desc: '火叔炒得更快', maxLevel: 2, costs: [100, 200] },
];

const SAVE_KEY = 'laoyou_aqi_save_v1';
const TUT_CACHE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days tutorial skip cache

function loadSave() {
  const def = {
    coins: 60,
    levelStars: { 1: 0, 2: 0, 3: 0 },
    upgrades: { tray: 0, lid: 0, suansun: 0, egg: 0, wok: 0 },
    totalServed: 0,
    tutDoneAt: 0,
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : def.coins,
      levelStars: { ...def.levelStars, ...(parsed.levelStars || {}) },
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      totalServed: parsed.totalServed || 0,
      tutDoneAt: typeof parsed.tutDoneAt === 'number' ? parsed.tutDoneAt : 0,
    };
  } catch {
    return def;
  }
}

function shouldRunTutorial(save, levelId) {
  if (levelId !== 1) return false;
  if (save.tutDoneAt && Date.now() - save.tutDoneAt < TUT_CACHE_MS) return false;
  return true;
}

function writeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

function totalStars(save) {
  return Object.values(save.levelStars).reduce((a, b) => a + b, 0);
}
