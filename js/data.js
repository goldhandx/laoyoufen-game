// Game Data: Levels, Characters, Recipes, Crises, Upgrades & Save Persistence

const NOODLES = {
  bian: { id: 'bian', name: '扁粉', short: '扁', color: '#f5efe2', mushRate: 1.0, price: 14 },
  yuan: { id: 'yuan', name: '圆粉', short: '圆', color: '#fff8ec', mushRate: 0.72, price: 14 },
  yimian: { id: 'yimian', name: '伊面', short: '伊', color: '#f6d27a', mushRate: 1.45, price: 16 },
};

const TOPPINGS = {
  suansun: { id: 'suansun', name: '酸笋', icon: '🎋', price: 2 },
  cong: { id: 'cong', name: '葱花', icon: '🌿', price: 0 },
  chili: { id: 'chili', name: '小米辣', icon: '🌶️', price: 1 },
  egg: { id: 'egg', name: '大炸蛋', icon: '🍳', price: 4 },
  soy: { id: 'soy', name: '冰豆浆', icon: '🥛', price: 4 },
};

const CHARACTERS = {
  uncle: {
    id: 'uncle',
    name: '拖鞋阿叔',
    tag: '自提熟客',
    img: 'assets/img/char_local_uncle.png',
    lines: [
      '阿琪妹，老规矩！多放酸笋啊！',
      '二两够吃咯，汤粉分离别泡坨啦！',
      '火叔今天锅气足，快帮我打包！',
      '阿琪手脚利索，多勺酸笋更正宗！',
    ],
    happyLines: [
      '正！粉还Q弹，阿琪手艺绝咯！',
      '够酸够辣够爽，明天还来！',
      '提回家给阿姆吃，她肯定夸你！',
    ],
    angryLines: [
      '哎哟，怎么搞错了咧阿琪妹…',
      '粉都泡烂咯，下次快滴点啊！',
    ],
  },
  office: {
    id: 'office',
    name: '写字楼友女',
    tag: '自提白领',
    img: 'assets/img/char_office_lady.png',
    lines: [
      '阿琪！赶着回去午休，按备注装哈！',
      '千万别放错葱花呀，同事不吃葱！',
      '给我加个大炸蛋，吸满汤才爽！',
      '再带杯冰豆浆解解辣，谢啦！',
    ],
    happyLines: [
      '哇备注全对，封盖一点没漏！五星！',
      '炸蛋绝绝子，回办公室香晕同事！',
      '阿琪你这手速该涨工资了！',
    ],
    angryLines: [
      '救命，我说了免葱/要分离的呀…',
      '等太久午休都要结束啦！',
    ],
  },
  rider: {
    id: 'rider',
    name: '骑手阿强',
    tag: '外卖急单',
    img: 'assets/img/char_rider.png',
    lines: [
      '美女帮催一下！外面雨大要超时啦！',
      '这单客人特意备注汤粉分离，压紧盖哈！',
      '还有两分钟出餐倒计时，阿琪靠你了！',
      '电驴停门口呢，封牢实别漏汤咧！',
    ],
    happyLines: [
      '稳！压得死紧一滴不漏，谢啦阿琪！',
      '来得及来得及，小电驴起飞咯！',
      '老火记出餐就是快，五星好评！',
    ],
    angryLines: [
      '完了超时扣钱了，先走一单啦！',
      '哎呀这单配料不对，客人要投诉的喂！',
    ],
  },
  blogger: {
    id: 'blogger',
    name: '探店达人',
    tag: '打卡游客',
    img: 'assets/img/char_blogger.png',
    lines: [
      '家人们！南宁老友粉现炒的香气绝了！',
      '小姐姐帮我装漂亮点，我要拍特写！',
      '配个大炸蛋和冰豆浆，拍照巨出片！',
    ],
    happyLines: [
      '家人们快冲！这家打包小姐姐超飒！',
      '一口入魂！广西老友粉yyds！',
    ],
    angryLines: [
      '镜头都举酸了还没好，差评避雷…',
      '诶这跟我点的不太一样吧？',
    ],
  },
};

const LEVELS = [
  {
    id: 1,
    code: '第一关',
    name: '建政路老店 · 暴雨午高峰',
    subtitle: '剧本经典关：暴雨爆单 + 网红堵窗 + #38拿错单追杀 + 暖心收尾',
    targetOrders: 12,
    durationSec: 175,
    startMin: 11 * 60 + 50,
    endMin: 13 * 60 + 10,
    spawnInterval: [9.5, 6.8, 5.8], // wave 1, 2, 3
    patienceBase: 46,
    rainLevel: [0.25, 0.85, 1.0],
    introTitle: '建政路老火记 · 11:50 开工前',
    introLines: [
      { speaker: 'huo', name: '火叔（表舅）', text: '阿琪！看外头天都黑透了，等下十二点下大暴雨，外卖单肯定爆！双层汤粉分离盒摆齐，手脚麻利点，别让我出餐窗口堆满碗啊！' },
      { speaker: 'aqi', name: '阿琪（你）', text: '安啦表舅！今天全交给我这个“南宁无影手”，保证不泡坨、不漏汤，把这波午高峰稳稳拿下！' },
    ],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: true,
    unlockStars: 0,
  },
  {
    id: 2,
    code: '第二关',
    name: '中山路夜市 · 宵夜炸场',
    subtitle: '伊面高频泡坨 + 重辣大炸蛋连击 + 游客扎堆打卡',
    targetOrders: 16,
    durationSec: 185,
    startMin: 21 * 60 + 0,
    endMin: 22 * 60 + 40,
    spawnInterval: [7.8, 5.6, 4.9],
    patienceBase: 42,
    rainLevel: [0.1, 0.35, 0.5],
    introTitle: '中山路夜市档 · 21:00 夜宵开火',
    introLines: [
      { speaker: 'huo', name: '火叔（表舅）', text: '夜市全是点老友伊面加炸蛋的年轻人，伊面泡一会就坨！阿琪你可得看紧点，炸蛋别断货啊！' },
      { speaker: 'aqi', name: '阿琪（你）', text: '没问题！多炸两盘金黄大泡蛋，冰豆浆备足，放马过来吧！' },
    ],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: false,
    unlockStars: 1,
  },
  {
    id: 3,
    code: '第三关',
    name: '东盟商务区 · 白领闪电战',
    subtitle: '全员精密备注地狱（汤粉分离+免葱/免辣）+ 极速外卖潮',
    targetOrders: 20,
    durationSec: 195,
    startMin: 12 * 60 + 0,
    endMin: 13 * 60 + 20,
    spawnInterval: [6.8, 4.8, 4.2],
    patienceBase: 38,
    rainLevel: [0.5, 0.9, 1.0],
    introTitle: '东盟写字楼快餐口 · 12:00 极限午休',
    introLines: [
      { speaker: 'huo', name: '火叔（表舅）', text: '这帮写字楼白领备注一个比一个刁钻，又要汤粉分离又要免葱免辣，阿琪你眼睛睁大点别抓错料！' },
      { speaker: 'aqi', name: '阿琪（你）', text: '放心吧表舅！盯紧小票夹、压死防漏盖，今天冲个满分好评给你看！' },
    ],
    hasBloggerCrisis: true,
    hasChaseCrisis: true,
    hasGroupOrder: true,
    hasWarmFinale: false,
    unlockStars: 3,
  },
];

const UPGRADES = [
  {
    id: 'tray',
    name: '双钩大托盘',
    icon: '🛍️',
    desc: '阿琪一次可多拎 1 袋老友粉（3格 → 4格），减少来回跑动！',
    maxLevel: 1,
    costs: [120],
  },
  {
    id: 'lid',
    name: '升级卡扣防漏盖',
    icon: '🔒',
    desc: '压紧封盖更快（0.65s → 0.42s → 0.25s），再也不怕漏汤！',
    maxLevel: 2,
    costs: [90, 180],
  },
  {
    id: 'suansun',
    name: '加大号酸笋坛',
    icon: '🏺',
    desc: '酸笋库存翻倍（6次 → 10次 → 15次），补料时间减半！',
    maxLevel: 2,
    costs: [80, 150],
  },
  {
    id: 'egg',
    name: '酥蛋现炸保温灯',
    icon: '🍳',
    desc: '保温盘容量增加（3个 → 5个 → 7个），现炸速度翻倍！',
    maxLevel: 2,
    costs: [85, 160],
  },
  {
    id: 'wok',
    name: '表舅猛火默契',
    icon: '🔥',
    desc: '火叔爆炒出锅更快，且出餐口堆满时更不容易暴走！',
    maxLevel: 2,
    costs: [100, 200],
  },
];

const SAVE_KEY = 'laoyou_aqi_save_v1';

function loadSave() {
  const def = {
    coins: 60, // small starter pocket money so shop feels approachable
    levelStars: { 1: 0, 2: 0, 3: 0 },
    upgrades: { tray: 0, lid: 0, suansun: 0, egg: 0, wok: 0 },
    totalServed: 0,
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
    };
  } catch {
    return def;
  }
}

function writeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

function totalStars(save) {
  return Object.values(save.levelStars).reduce((a, b) => a + b, 0);
}
