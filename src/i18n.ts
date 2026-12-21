import type { Lang } from './platform';

let current: Lang = 'zh';

export const lang = (): Lang => current;

export function setLang(value: Lang): void {
  current = value;
  document.documentElement.lang = value === 'zh' ? 'zh-Hant' : 'en';
}

/** Picks the text for the current language. */
export const tx = (zh: string, en: string): string => (current === 'en' ? en : zh);

/** English for the game's proper nouns, keyed by their Chinese name in the data tables. */
const TERMS: Readonly<Record<string, string>> = {
  包柏: 'Baobo',
  達達: 'Dada',
  吉米: 'Jimmy',
  小白: 'Xiaobai',
  '速度型・雙短刃連擊': 'Speed · twin-dagger combos',
  '全能型・劍盾': 'All-rounder · sword and shield',
  '控制型・弩箭與陷阱': 'Control · crossbow and traps',
  '力量型・巨錘': 'Power · great hammer',
  '出手最快、閃避最遠。貼身三連斬，第三下破風斬擊退一圈。': 'Fastest hands, longest dodge. A close three-hit combo; the third cut knocks back everything around you.',
  '盾牌擋住正面來的攻擊（只受四成傷害）。兩劍之後盾擊，敵人暈眩。': 'The shield blocks hits from the front (only 40% damage gets through). Two sword cuts, then a stunning shield bash.',
  '遠遠放箭，第三下在前方丟絆索陷阱：踩到的怪被定住、預警取消。': 'Shoots from range. The third shot drops a snare ahead: a monster that steps in is rooted and its attack is cancelled.',
  '出手慢、一下最重。第二下震地，整圈的怪都被震退暈眩。': 'Slow but the heaviest hitter. The second swing quakes the ground, knocking back and stunning everything around.',
  疾風斬: 'Gale Cut',
  迴風斬: 'Whirl Cut',
  破風三連: 'Gale Rend',
  橫劍: 'Slash',
  回劍: 'Backslash',
  盾擊: 'Shield Bash',
  連弩: 'Bolt',
  絆索陷阱: 'Snare Trap',
  重錘: 'Heavy Smash',
  震地: 'Quake',
  棘背獸: 'Thornback',
  岩殼蟹: 'Rockshell Crab',
  霧菇巫: 'Mistcap Witch',
  沙鞭蠍: 'Whiptail Scorpion',
  霜鬃狼: 'Frostmane Wolf',
  苔角古獸: 'Mosshorn Ancient',
  赤鉗沙君: 'Redclaw Sand King',
  霜角雪靈: 'Rimehorn Spirit',
  草原之主: 'Lord of the Meadow',
  荒原之主: 'Lord of the Dunes',
  高地之主: 'Lord of the Highlands',
  精鐵刃: 'Iron Edge',
  苔紋刃: 'Moss Blade',
  赤鉗刃: 'Claw Blade',
  霜晶刃: 'Rime Blade',
  草籽護符: 'Seed Charm',
  岩心護符: 'Stone Charm',
  靜水: 'Still Water',
  青嵐草原: 'Bluewind Meadow',
  赤砂荒原: 'Red Dunes',
  霜脊高地: 'Frostridge Highlands',
  清泉: 'Spring',
  行商攤: 'Trader',
  記錄石: 'Save Stone',
};

/** A data-table name in the current language; unknown text (a player's name) is returned as is. */
export const term = (zh: string): string => (current === 'en' ? TERMS[zh] ?? zh : zh);

export const hasTerm = (zh: string): boolean => zh in TERMS;

interface StaticText {
  readonly sel: string;
  readonly text?: string;
  readonly label?: string;
}

/** English for the fixed texts in index.html. */
const STATIC_EN: readonly StaticText[] = [
  { sel: '#btn-mute', label: 'Sound on/off' },
  { sel: '#btn-pause', label: 'Pause' },
  { sel: '#keys-hint', text: 'WASD move · J / left click attack · K / Space dodge · E interact · Q potion · Esc pause' },
  { sel: '#btn-attack', text: 'Hit', label: 'Attack' },
  { sel: '#btn-dodge', text: 'Roll', label: 'Dodge' },
  { sel: '#btn-act', text: 'Trade' },
  { sel: '#btn-potion', label: 'Drink a potion' },
  { sel: '.death-title', text: 'You fell' },
  { sel: '#title h1', text: 'Boundless Atlas' },
  { sel: '#title .lede', text: 'An endless hand-drawn world. Pick a hero, cross the meadow, dunes and highlands, light campfires and defeat the three lords.' },
  { sel: 'label[for=seed-input]', text: 'World seed' },
  { sel: '#btn-reseed', text: 'New' },
  { sel: '#btn-continue', text: 'Continue' },
  { sel: '#btn-start', text: 'Play' },
  { sel: '#pause h2', text: 'Paused' },
  { sel: '#btn-resume', text: 'Resume' },
  { sel: '#btn-quit', text: 'Back to title' },
  { sel: '#shop h2', text: 'Trader' },
  { sel: '#shop h3:first-of-type', text: 'Buy' },
  { sel: '#shop h3:last-of-type', text: 'Your bag' },
  { sel: '#btn-shop-close', text: 'Leave' },
];

export function applyStaticText(): void {
  if (current !== 'en') return;
  document.title = 'Boundless Atlas';
  for (const item of STATIC_EN) {
    const el = document.querySelector(item.sel);
    if (!el) continue;
    if (item.text !== undefined) el.textContent = item.text;
    if (item.label !== undefined) el.setAttribute('aria-label', item.label);
  }
}
