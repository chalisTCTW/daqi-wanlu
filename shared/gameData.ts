
export interface MapNode {
  id: string;
  x: number;
  y: number;
  name: string;
  isCapital: boolean;
}

export type Road = [string, string];

export interface PassDef {
  from: string;
  to: string;
  name: string;
}

export interface FactionConfig {
  id: string;
  name: string;
  shortName: string;
  color: string;
  difficulty: number;
  initialFood: number;
  initialTroops: number;
  capital: string;
  cities: string[];
  ruler: string;
  rulerQuote: string;
  successorRuler?: string;
  successorYear?: number;
  population: string;
  armyCap: number;
  rulerAge: number;              // 開局君主年齡
  rulerGender: 'male' | 'female'; // 君主性別
  rulerDeathYear?: number;        // 固定逝世年份（安/大祁/殷有固定年份）
}

/** 人才六維能力。各項皆為 40–200，本版僅供介面呈現，尚未參與任何遊戲結算。 */
export interface TalentAbilities {
  farming: number;
  governance: number;
  military: number;
  stability: number;
  diplomacy: number;
  engineering: number;
}

/** 每個政權可同時持有的總人才數（朝臣、將領與禮賢館人才合計）。 */
export const TALENT_CAPACITY = 20;

type TalentAbilityKey = keyof TalentAbilities;

const TALENT_SPECIALTIES: Record<TalentAbilityKey, string[]> = {
  farming: ['儒'],
  governance: ['法', '儒'],
  military: ['兵'],
  stability: ['法', '兵'],
  diplomacy: ['法', '兵'],
  engineering: ['儒'],
};

/**
 * 依流派與智略星級產生穩定、可重建的六維能力。
 * 一般人才的非專長為 40–80；神級人才的非專長至少 80；專長依星級線性提高，
 * 且神級五星人才的專長可達 200。此函式不使用亂數，使舊存檔補正與歷史人才資料一致。
 */
export function generateTalentAbilities(attrs: string[] = [], strategy = 1): TalentAbilities {
  const stars = Math.max(1, Math.min(5, Math.round(strategy || 1)));
  const isDivine = attrs.includes('神');
  const abilityKeys: TalentAbilityKey[] = ['farming', 'governance', 'military', 'stability', 'diplomacy', 'engineering'];
  const baseOffsets: Record<TalentAbilityKey, number> = {
    farming: 0,
    governance: 6,
    military: 12,
    stability: 18,
    diplomacy: 24,
    engineering: 30,
  };

  return abilityKeys.reduce((abilities, key) => {
    const specialized = TALENT_SPECIALTIES[key].some((attribute) => attrs.includes(attribute));
    let value: number;
    if (specialized) {
      // 一般專長 100–172；神級專長 136–200，且五星神級可滿分。
      value = isDivine ? 120 + stars * 16 : 82 + stars * 18;
    } else if (isDivine) {
      // 神級非專長仍有穩定優勢，最低不低於 80。
      value = 80 + (stars - 1) * 3 + Math.floor(baseOffsets[key] / 10);
    } else {
      // 非專長維持 40–80 的基本水平，星級僅帶來少量通才成長。
      value = 40 + (stars - 1) * 4 + baseOffsets[key];
    }
    abilities[key] = Math.max(40, Math.min(200, value));
    return abilities;
  }, {} as TalentAbilities);
}

// 人才定義
export interface TalentDef {
  id: string;
  name: string;
  faction: string;
  attrs: string[]; // '兵' | '法' | '儒' | '神'
  unlockYear?: number; // 解鎖年份
  age?: number; // 開局年齡
  strategy?: number; // 智謀星級 1-5，每星+4%能力
  biography?: string; // 史傳註記
  abilities?: TalentAbilities; // 六維能力；缺少時由 generateTalentAbilities 安全補齊
}

/**
 * 人才資料中的 age 代表其出場／解鎖年份的年齡；只有標記 unlockYear 的固定人物
 * 會隨戰局年份成長。學府與宗府動態人才已在 reducer 中直接維護年齡，故保持原值。
 */
export function getTalentDisplayAge(talent: Pick<TalentDef, 'age' | 'unlockYear'> | undefined, gameYear: number): number | undefined {
  if (!talent?.age) return undefined;
  if (!talent.unlockYear) return talent.age;
  return Math.max(talent.age, talent.age + Math.max(0, gameYear - talent.unlockYear));
}

// 軍隊編制定義
export interface ArmyDef {
  id: string;
  name: string; // 文軍/武軍/東軍/西軍/南軍/北軍
  faction: string;
}

export const MAP_WIDTH = 2048;
export const MAP_HEIGHT = 1458;
export const MAP_IMAGE = `${import.meta.env.BASE_URL}media/map-bg_222a82a5.webp`;

// 所有城鎮節點（新版地圖 - 6首都 + 58城鎮 = 64節點）
// 根據新版_城鎮.webp 偵測座標
export const MAP_NODES: Record<string, MapNode> = {
  // A cluster (Red) - 安氏丹陽 - 1首都 + 13城鎮
  'A':   { id: 'A',   x: 395,  y: 247,  name: '丹陽府',   isCapital: true },
  'A-1': { id: 'A-1', x: 457,  y: 229,  name: '東道城',   isCapital: false },
  'A-2': { id: 'A-2', x: 483,  y: 314,  name: '太師城',   isCapital: false },
  'A-3': { id: 'A-3', x: 629,  y: 412,  name: '雨山城',   isCapital: false },
  'A-4': { id: 'A-4', x: 261,  y: 98,   name: '船崎城',   isCapital: false },
  'A-5': { id: 'A-5', x: 254,  y: 287,  name: '高井城',   isCapital: false },
  'A-6': { id: 'A-6', x: 372,  y: 317,  name: '大林城',   isCapital: false },
  'A-7': { id: 'A-7', x: 421,  y: 424,  name: '天武城',   isCapital: false },
  'A-8': { id: 'A-8', x: 535,  y: 469,  name: '臨湖城',   isCapital: false },
  'A-9': { id: 'A-9', x: 667,  y: 168,  name: '兆元城',   isCapital: false },
  'A-10': { id: 'A-10', x: 825,  y: 239,  name: '井野城',   isCapital: false },
  'A-11': { id: 'A-11', x: 996,  y: 101,  name: '溝井城',   isCapital: false },
  'A-12': { id: 'A-12', x: 1084, y: 326,  name: '翼州城',   isCapital: false },
  'A-13': { id: 'A-13', x: 1023, y: 213,  name: '北立野城', isCapital: false },
  'A-14': { id: 'A-14', x: 559,  y: 273,  name: '崗和城',   isCapital: false },
  'A-15': { id: 'A-15', x: 357,  y: 139,  name: '未林城',   isCapital: false },
  'A-16': { id: 'A-16', x: 1156, y: 263,  name: '外蘭城',   isCapital: false },
  'A-17': { id: 'A-17', x: 469,  y: 49,   name: '小濱台',   isCapital: false },
  'A-18': { id: 'A-18', x: 681,  y: 263,  name: '慕邑城',   isCapital: false },
  // B cluster (Blue) - 蕭氏大祁 - 1首都 + 8城鎮
  'B':   { id: 'B',   x: 353,  y: 955,  name: '倉見府',   isCapital: true },
  'B-1': { id: 'B-1', x: 436,  y: 807,  name: '日山城',   isCapital: false },
  'B-2': { id: 'B-2', x: 403,  y: 879,  name: '鹿井城',   isCapital: false },
  'B-3': { id: 'B-3', x: 442,  y: 939,  name: '樺山城',   isCapital: false },
  'B-4': { id: 'B-4', x: 470,  y: 1068, name: '十州台',   isCapital: false },
  'B-5': { id: 'B-5', x: 592,  y: 1087, name: '宇奈城',   isCapital: false },
  'B-6': { id: 'B-6', x: 233,  y: 1032, name: '天池城',   isCapital: false },
  'B-7': { id: 'B-7', x: 303,  y: 890,  name: '雷前城',   isCapital: false },
  'B-8': { id: 'B-8', x: 321,  y: 1145, name: '外河城',   isCapital: false },
  'B-9': { id: 'B-9', x: 341,  y: 814,  name: '彩野城',   isCapital: false },
  'B-10': { id: 'B-10', x: 130, y: 1120, name: '田南城',   isCapital: false },
  'B-11': { id: 'B-11', x: 560, y: 775,  name: '伊織城',   isCapital: false },
  // C cluster (Green) - 殷氏鶴島 - 1首都 + 11城鎮
  'C':   { id: 'C',   x: 962,  y: 757,  name: '鶴島府',   isCapital: true },
  'C-1': { id: 'C-1', x: 1062, y: 447,  name: '成東城',   isCapital: false },
  'C-2': { id: 'C-2', x: 1088, y: 594,  name: '中屋城',   isCapital: false },
  'C-3': { id: 'C-3', x: 1148, y: 729,  name: '夕木城',   isCapital: false },
  'C-4': { id: 'C-4', x: 1088, y: 874,  name: '古屯城',   isCapital: false },
  'C-5': { id: 'C-5', x: 762,  y: 613,  name: '西正城',   isCapital: false },
  'C-6': { id: 'C-6', x: 866,  y: 752,  name: '舟坂城',   isCapital: false },
  'C-7': { id: 'C-7', x: 827,  y: 449,  name: '明嶺城',   isCapital: false },
  'C-8': { id: 'C-8', x: 720,  y: 1123, name: '武山城',   isCapital: false },
  'C-9': { id: 'C-9', x: 919,  y: 1063, name: '笠湖城',   isCapital: false },
  'C-10': { id: 'C-10', x: 968, y: 895,  name: '清水城',   isCapital: false },
  'C-11': { id: 'C-11', x: 676, y: 813,  name: '和倉城',   isCapital: false },
  'C-12': { id: 'C-12', x: 793, y: 889,  name: '瞿邑城',   isCapital: false },
  'C-13': { id: 'C-13', x: 1030, y: 805, name: '磐川城',   isCapital: false },
  'C-14': { id: 'C-14', x: 820, y: 530,  name: '平山城',   isCapital: false },
  'C-15': { id: 'C-15', x: 820, y: 1090, name: '浦滇城',   isCapital: false },
  // D cluster (Dark Green) - 李氏宮蘭 - 1首都 + 6城鎮
  'D':   { id: 'D',   x: 1234, y: 962,  name: '禮宮府',   isCapital: true },
  'D-1': { id: 'D-1', x: 1388, y: 872,  name: '高砂城',   isCapital: false },
  'D-2': { id: 'D-2', x: 1237, y: 873,  name: '中川城',   isCapital: false },
  'D-3': { id: 'D-3', x: 1362, y: 1192, name: '物田城',   isCapital: false },
  'D-4': { id: 'D-4', x: 1144, y: 1033, name: '鹽洲城',   isCapital: false },
  'D-5': { id: 'D-5', x: 1023, y: 1288, name: '靜海城',   isCapital: false },
  'D-6': { id: 'D-6', x: 1051, y: 1068, name: '森崎城',   isCapital: false },
  'D-7': { id: 'D-7', x: 1260, y: 1110, name: '祁原城',   isCapital: false },
  'D-8': { id: 'D-8', x: 1110, y: 1170, name: '俱俐伽羅城', isCapital: false },
  // E cluster (Yellow) - 韓氏汐州 - 1首都 + 5城鎮
  'E':   { id: 'E',   x: 476,  y: 654,  name: '汐州府',   isCapital: true },
  'E-1': { id: 'E-1', x: 497,  y: 553,  name: '新井城',   isCapital: false },
  'E-2': { id: 'E-2', x: 627,  y: 554,  name: '大井川城', isCapital: false },
  'E-3': { id: 'E-3', x: 466,  y: 750,  name: '江似城',   isCapital: false },
  'E-4': { id: 'E-4', x: 345,  y: 575,  name: '汐口城',   isCapital: false },
  'E-5': { id: 'E-5', x: 321,  y: 444,  name: '沙田城',   isCapital: false },
  'E-6': { id: 'E-6', x: 376,  y: 642,  name: '八甲城',   isCapital: false },
  // F cluster (Black) - 蒼狼山越 - 1首都 + 0城鎮
  'F':   { id: 'F',   x: 1214, y: 160,  name: '蒼狼部王城', isCapital: true },
};

/**
 * 城池規模：決定開局人口在政權內的分配權重（首都固定 30%）。
 * 依嘉禮納地理資料的現代人口與設定判定；汐州、翼州、禮宮府等歷史設定優先。
 */
export const CITY_SIZE: Record<string, 'small' | 'ordinary' | 'medium' | 'large'> = {
  'A': 'large', 'A-1': 'large', 'A-2': 'large', 'A-3': 'large', 'A-4': 'medium', 'A-5': 'ordinary',
  'A-6': 'medium', 'A-7': 'large', 'A-8': 'medium', 'A-9': 'ordinary', 'A-10': 'ordinary', 'A-11': 'medium',
  'A-12': 'large', 'A-13': 'ordinary', 'A-14': 'medium', 'A-15': 'medium', 'A-16': 'medium', 'A-17': 'ordinary', 'A-18': 'ordinary',
  'B': 'large', 'B-1': 'large', 'B-2': 'ordinary', 'B-3': 'medium', 'B-4': 'medium', 'B-5': 'medium', 'B-6': 'medium',
  'B-7': 'medium', 'B-8': 'ordinary', 'B-9': 'ordinary', 'B-10': 'small', 'B-11': 'ordinary',
  'C': 'large', 'C-1': 'medium', 'C-2': 'medium', 'C-3': 'small', 'C-4': 'ordinary', 'C-5': 'ordinary', 'C-6': 'ordinary',
  'C-7': 'medium', 'C-8': 'small', 'C-9': 'medium', 'C-10': 'ordinary', 'C-11': 'small', 'C-12': 'ordinary', 'C-13': 'ordinary',
  'C-14': 'ordinary', 'C-15': 'ordinary',
  'D': 'large', 'D-1': 'ordinary', 'D-2': 'medium', 'D-3': 'ordinary', 'D-4': 'large', 'D-5': 'medium', 'D-6': 'ordinary',
  'D-7': 'medium', 'D-8': 'ordinary',
  'E': 'large', 'E-1': 'ordinary', 'E-2': 'ordinary', 'E-3': 'medium', 'E-4': 'ordinary', 'E-5': 'ordinary', 'E-6': 'ordinary',
  'F': 'large',
};

/** 新城池可距離既有己方城池的最大基準單位：丹陽府至東道城的直線地圖距離。 */
export const CITY_BUILD_DISTANCE_UNIT = Math.hypot(
  MAP_NODES['A'].x - MAP_NODES['A-1'].x,
  MAP_NODES['A'].y - MAP_NODES['A-1'].y,
);

// 道路自定義 waypoints - 新版地圖暫時清空，待使用者確認城市位置後再重新定義
export const ROAD_WAYPOINTS: Record<string, [number, number][]> = {};

// 取得道路的 waypoints（如果存在）
export function getRoadWaypoints(a: string, b: string): [number, number][] {
  const key1 = `${a}-${b}`;
  const key2 = `${b}-${a}`;
  return ROAD_WAYPOINTS[key1] || ROAD_WAYPOINTS[key2] || [];
}

// 道路連接（根據使用者提供的完整連線列表）
export const ROADS: Road[] = [
  // === A cluster (安氏) ===
  // 1 東道城: 兆元、船崎、丹陽府
  ['A-1', 'A-9'],   // 東道城 ↔ 兆元城
  ['A-1', 'A-15'],  // 東道城 ↔ 未林城
  ['A-15', 'A-4'],  // 未林城 ↔ 船崎城
  ['A-15', 'A'],    // 未林城 ↔ 丹陽府
  ['A-1', 'A'],     // 東道城 ↔ 丹陽府
  // 2 太師城: 雨山、丹陽府、大林、東道
  ['A-2', 'A-3'],   // 太師城 ↔ 雨山城
  ['A-2', 'A'],     // 太師城 ↔ 丹陽府
  ['A-2', 'A-6'],   // 太師城 ↔ 大林城
  ['A-2', 'A-1'],   // 太師城 ↔ 東道城
  // 3 雨山城: 太師、明嶺、臨湖
  ['A-3', 'C-7'],   // 雨山城 ↔ 明嶺城
  ['A-3', 'A-8'],   // 雨山城 ↔ 臨湖城
  // 4 船崎城: 東道、高井、丹陽府
  ['A-4', 'A-5'],   // 船崎城 ↔ 高井城
  ['A-4', 'A'],     // 船崎城 ↔ 丹陽府
  // 5 高井城: 大林、船崎
  ['A-5', 'A-6'],   // 高井城 ↔ 大林城
  // 6 大林城: 高井、丹陽府、太師、天武
  ['A-6', 'A'],     // 大林城 ↔ 丹陽府
  ['A-6', 'A-7'],   // 大林城 ↔ 天武城
  // 7 天武城: 沙田、臨湖、大林
  ['A-7', 'E-5'],   // 天武城 ↔ 沙田城
  ['A-7', 'A-8'],   // 天武城 ↔ 臨湖城
  // 8 臨湖城: 雨山、新井、天武
  ['A-8', 'E-1'],   // 臨湖城 ↔ 新井城
  // 9 兆元城: 東道、井野
  ['A-9', 'A-10'],  // 兆元城 ↔ 井野城
  // 10 井野城: 兆元、溝井、北立野
  ['A-10', 'A-11'], // 井野城 ↔ 溝井城
  ['A-10', 'A-13'], // 井野城 ↔ 北立野城
  ['A-14', 'A-1'],  // 崗和城 ↔ 東道城
  ['A-17', 'A-4'],  // 小濱台 ↔ 船崎城
  ['A-17', 'A-9'],  // 小濱台 ↔ 兆元城
  ['A-18', 'A-10'], // 慕邑城 ↔ 井野城
  ['A-18', 'A-9'],  // 慕邑城 ↔ 兆元城
  // 11 溝井城: 北立野、蒼狼部王城、井野
  ['A-11', 'A-13'], // 溝井城 ↔ 北立野城
  ['A-11', 'F'],    // 溝井城 ↔ 蒼狼部王城
  // 12 翼州城: 蒼狼部王城、明嶺、成東、北立野
  ['A-12', 'A-16'], // 翼州城 ↔ 外蘭城
  ['A-16', 'F'],    // 外蘭城 ↔ 蒼狼部王城
  ['A-16', 'A-13'], // 外蘭城 ↔ 北立野城
  ['A-12', 'C-7'],   // 翼州城 ↔ 明嶺城
  ['A-12', 'C-1'],   // 翼州城 ↔ 成東城
  ['A-12', 'A-13'],  // 翼州城 ↔ 北立野城
  // 13 北立野城: 溝井、井野、翼州
  // (以上已定義)

  // === B cluster (大祁) ===
  // 1 日山城: 江似、鹿井
  ['B-1', 'E-3'],   // 日山城 ↔ 江似城
  ['B-1', 'B-2'],   // 日山城 ↔ 鹿井城
  // 2 鹿井城: 日山、樺山、倉見府
  ['B-2', 'B-3'],   // 鹿井城 ↔ 樺山城
  ['B-2', 'B'],     // 鹿井城 ↔ 倉見府
  // 3 樺山城: 倉見府、鹿井
  ['B-3', 'B'],     // 樺山城 ↔ 倉見府
  // 4 十州台: 倉見府、宇奈、外河
  ['B-4', 'B'],     // 十州台 ↔ 倉見府
  ['B-4', 'B-5'],   // 十州台 ↔ 宇奈城
  ['B-4', 'B-8'],   // 十州台 ↔ 外河城
  // 5 宇奈城: 和倉、十州台、武山
  ['B-5', 'C-11'],  // 宇奈城 ↔ 和倉城
  ['B-5', 'C-8'],   // 宇奈城 ↔ 武山城
  // 6 外河城: 十州台
  // (已定義)
  // 7 天池城: 倉見府
  ['B-6', 'B'],     // 天池城 ↔ 倉見府
  // 8 雷前城: 倉見府、汐州府
  ['B-7', 'B'],     // 雷前城 ↔ 倉見府
  ['B-7', 'B-9'],   // 雷前城 ↔ 彩野城
  ['B-9', 'E'],     // 彩野城 ↔ 汐州府
  ['B-10', 'B-6'],  // 田南城 ↔ 天池城

  // === C cluster (殷氏) ===
  // 1 成東城: 翼州、中屋
  ['C-1', 'C-2'],   // 成東城 ↔ 中屋城
  // 2 中屋城: 成東、夕木
  ['C-2', 'C-3'],   // 中屋城 ↔ 夕木城
  // 3 夕木城: 鶴島府、古屯
  ['C-3', 'C'],     // 夕木城 ↔ 鶴島府
  ['C-3', 'C-4'],   // 夕木城 ↔ 古屯城
  // 4 古屯城: 夕木、清水
  ['C-4', 'C-10'],  // 古屯城 ↔ 清水城
  // 5 舟坂城: 鶴島府、和倉、西正
  ['C-6', 'C'],     // 舟坂城 ↔ 鶴島府
  ['C-6', 'C-11'],  // 舟坂城 ↔ 和倉城
  ['C-6', 'C-5'],   // 舟坂城 ↔ 西正城
  // 6 西正城: 舟坂、明嶺
  ['C-5', 'C-7'],   // 西正城 ↔ 明嶺城
  // 7 明嶺城: 雨山、西正、翼州
  // (雨山↔明嶺 已定義, 西正↔明嶺 已定義, 翼州↔明嶺 已定義)
  // 8 武山城: 宇奈、笠湖
  ['C-8', 'C-15'],  // 武山城 ↔ 浦滇城
  ['C-15', 'C-9'],  // 浦滇城 ↔ 笠湖城
  // 9 笠湖城: 武山、清水
  ['C-9', 'C-10'],  // 笠湖城 ↔ 清水城
  // 10 清水城: 笠湖、古屯、鶴島府、森崎
  ['C-10', 'C'],    // 清水城 ↔ 鶴島府
  ['C-10', 'D-6'],  // 清水城 ↔ 森崎城
  // 11 和倉城: 江似、舟坂、宇奈
  ['C-11', 'B-11'], // 和倉城 ↔ 伊織城
  ['B-11', 'E-3'],  // 伊織城 ↔ 江似城
  ['B-11', 'B-1'],  // 伊織城 ↔ 日山城
  ['C-12', 'C-6'],  // 瞿邑城 ↔ 舟坂城
  ['C-13', 'C'],    // 磐川城 ↔ 鶴島府
  ['C-13', 'C-4'],  // 磐川城 ↔ 古屯城
  ['C-14', 'C-7'],  // 平山城 ↔ 明嶺城
  ['C-14', 'C-5'],  // 平山城 ↔ 西正城
  // (舟坂↔和倉 已定義, 宇奈↔和倉 已定義)

  // === D cluster (李氏) ===
  // 1 高砂城: 禮宮府、中川
  ['D-1', 'D'],     // 高砂城 ↔ 禮宮府
  ['D-1', 'D-2'],   // 高砂城 ↔ 中川城
  // 2 中川城: 禮宮府
  ['D-2', 'D'],     // 中川城 ↔ 禮宮府
  // 3 物田城: 鹽洲
  ['D-3', 'D-7'],   // 物田城 ↔ 祁原城
  ['D-7', 'D-4'],   // 祁原城 ↔ 鹽洲城
  ['D-7', 'D'],     // 祁原城 ↔ 禮宮府
  // 4 鹽洲城: 禮宮府、物田、森崎
  ['D-4', 'D'],     // 鹽洲城 ↔ 禮宮府
  ['D-4', 'D-6'],   // 鹽洲城 ↔ 森崎城
  // 5 靜海城: 森崎
  ['D-5', 'D-6'],   // 靜海城 ↔ 森崎城
  ['D-8', 'D-4'],   // 俱俐伽羅城 ↔ 鹽洲城
  // 6 森崎城: 靜海、清水、鹽洲
  // (靜海↔森崎 已定義, 清水↔森崎 已定義, 鹽洲↔森崎 已定義)

  // === E cluster (韓氏) ===
  // 1 新井城: 臨湖、汐州府、汐口
  ['E-1', 'E'],     // 新井城 ↔ 汐州府
  ['E-1', 'E-4'],   // 新井城 ↔ 汐口城
  // 2 大井川城: 新井、汐州府
  ['E-2', 'E-1'],   // 大井川城 ↔ 新井城
  ['E-2', 'E'],     // 大井川城 ↔ 汐州府
  ['E', 'E-6'],     // 汐州府 ↔ 八甲城
  ['E-6', 'E-4'],   // 八甲城 ↔ 汐口城
  // 3 江似城: 和倉、日山
  // (和倉↔江似 已定義, 日山↔江似 已定義)
  // 4 汐口城: 新井
  // (新井↔汐口 已定義)
  // 5 沙田城: 天武
  // (天武↔沙田 已定義)
];

// 關隘定義（根據使用者指定的9個關隘）
export const PASSES: PassDef[] = [
  { from: 'B-4', to: 'B',   name: '高月關' },   // (祁) 十州台 ↔ 倉見府
  { from: 'A-8', to: 'E-1', name: '臨湖關' },   // (安) 臨湖城 ↔ 新井城
  { from: 'A-1', to: 'A-9', name: '崗和關' },   // (安) 東道城 ↔ 兆元城
  { from: 'C-7', to: 'A-12', name: '崔奧關' },  // (殷) 明嶺城 ↔ 翼州城
  { from: 'A-12', to: 'C-1', name: '宿野關' },  // (殷) 翼州城 ↔ 成東城
  { from: 'A-3', to: 'C-7', name: '北斗關' },   // (安) 雨山城 ↔ 明嶺城
  { from: 'C-6', to: 'C-5', name: '入間關' },   // (殷) 舟坂城 ↔ 西正城
  { from: 'C-11', to: 'B-5', name: '天谷川關' }, // (殷) 和倉城 ↔ 宇奈城
  { from: 'B-5', to: 'C-8', name: '武山關' },   // (祁) 宇奈城 ↔ 武山城
];

export const TERRITORY_POLYGONS: Record<string, { polygon: number[][]; faction: string }> = {
  'A': { polygon: [[306, 195], [330, 171], [360, 144], [387, 120], [393, 126], [396, 135], [417, 207], [435, 270], [435, 285], [426, 294], [423, 294], [411, 291], [330, 264], [324, 261], [318, 243], [306, 201]], faction: 'an' },
  'A-1': { polygon: [[471, 0], [513, 30], [573, 237], [543, 249], [444, 279], [411, 186], [396, 132], [396, 111], [465, 6]], faction: 'an' },
  'A-2': { polygon: [[429, 354], [438, 282], [534, 252], [576, 243], [606, 282], [600, 297], [549, 372], [504, 393], [468, 378], [432, 357]], faction: 'an' },
  'A-3': { polygon: [[549, 375], [615, 285], [690, 297], [705, 303], [741, 342], [735, 393], [720, 471], [633, 483], [552, 390]], faction: 'an' },
  'A-4': { polygon: [[0, 0], [468, 0], [396, 108], [363, 141], [333, 168], [306, 192], [246, 192], [3, 183], [0, 180]], faction: 'an' },
  'A-5': { polygon: [[0, 486], [0, 183], [243, 192], [303, 195], [309, 213], [321, 255], [321, 270], [315, 294], [300, 351], [297, 360], [279, 369], [216, 396], [12, 483], [3, 486]], faction: 'an' },
  'A-6': { polygon: [[300, 354], [312, 306], [321, 273], [324, 264], [327, 264], [420, 294], [426, 297], [426, 354], [423, 357], [393, 372], [366, 384], [357, 384], [348, 381], [303, 363], [300, 360]], faction: 'an' },
  'A-7': { polygon: [[426, 357], [429, 357], [441, 363], [489, 390], [495, 396], [495, 402], [492, 411], [462, 486], [453, 492], [417, 513], [411, 513], [387, 501], [384, 498], [363, 393], [363, 387], [387, 375]], faction: 'an' },
  'A-8': { polygon: [[465, 480], [498, 396], [534, 384], [546, 384], [549, 387], [555, 396], [600, 471], [606, 483], [585, 507], [561, 531], [534, 519], [474, 492], [468, 489], [465, 486]], faction: 'an' },
  'A-9': { polygon: [[507, 0], [813, 45], [801, 81], [702, 297], [636, 288], [609, 282], [579, 246], [570, 225], [507, 9]], faction: 'an' },
  'A-10': { polygon: [[930, 342], [741, 339], [705, 300], [711, 282], [789, 108], [813, 57], [819, 57], [906, 165], [918, 183], [927, 249], [936, 336]], faction: 'an' },
  'A-11': { polygon: [[807, 0], [1140, 0], [1137, 12], [1110, 111], [1104, 132], [1086, 138], [1026, 153], [951, 171], [924, 177], [918, 177], [909, 168], [846, 90], [822, 60], [816, 51], [813, 42], [807, 12]], faction: 'an' },
  'A-12': { polygon: [[1407, 447], [945, 363], [936, 345], [936, 339], [939, 333], [942, 330], [975, 312], [1086, 252], [1125, 231], [1131, 231], [1137, 234], [1149, 243], [1398, 438]], faction: 'an' },
  'A-13': { polygon: [[936, 315], [918, 180], [927, 177], [939, 174], [1089, 138], [1104, 135], [1125, 210], [1128, 222], [1128, 228], [1119, 234], [1047, 273], [969, 315], [939, 330]], faction: 'an' },
  'B': { polygon: [[330, 921], [360, 906], [393, 927], [405, 990], [408, 1014], [357, 1053], [327, 1044], [312, 1023], [276, 966], [291, 951]], faction: 'xiao' },
  'B-1': { polygon: [[348, 810], [342, 804], [297, 732], [297, 729], [309, 723], [327, 717], [333, 717], [351, 726], [522, 816], [555, 834], [555, 849], [552, 867], [504, 870], [480, 870], [459, 861], [387, 828]], faction: 'xiao' },
  'B-2': { polygon: [[345, 810], [354, 813], [426, 846], [465, 864], [477, 870], [477, 873], [450, 891], [399, 924], [390, 924], [375, 915], [357, 903], [354, 891]], faction: 'xiao' },
  'B-3': { polygon: [[591, 936], [531, 987], [435, 1008], [411, 1011], [402, 972], [396, 927], [474, 876], [507, 870], [567, 891]], faction: 'xiao' },
  'B-4': { polygon: [[372, 1053], [411, 1014], [423, 1011], [477, 999], [519, 990], [537, 987], [543, 987], [543, 999], [525, 1116], [501, 1269], [498, 1287], [495, 1299], [402, 1119], [372, 1059]], faction: 'xiao' },
  'B-5': { polygon: [[498, 1293], [540, 1020], [591, 939], [627, 948], [693, 969], [690, 984], [558, 1452], [534, 1455], [522, 1422], [498, 1308]], faction: 'xiao' },
  'B-6': { polygon: [[0, 828], [0, 690], [3, 690], [27, 693], [252, 723], [294, 729], [306, 747], [336, 795], [345, 813], [354, 894], [354, 900], [345, 909], [318, 930], [279, 960], [273, 963], [126, 891]], faction: 'xiao' },
  'B-7': { polygon: [[0, 1302], [0, 831], [3, 831], [132, 894], [270, 963], [276, 969], [306, 1014], [321, 1038], [324, 1047], [324, 1050], [318, 1056], [303, 1068], [207, 1143], [18, 1290], [6, 1299]], faction: 'xiao' },
  'B-8': { polygon: [[0, 1455], [0, 1305], [3, 1302], [234, 1122], [315, 1059], [327, 1050], [330, 1050], [351, 1053], [369, 1056], [405, 1125], [450, 1212], [495, 1302], [501, 1326], [513, 1380], [528, 1452], [528, 1455]], faction: 'xiao' },
  'C': { polygon: [[921, 621], [930, 603], [1032, 681], [1050, 711], [1059, 771], [1044, 795], [987, 825], [912, 828], [918, 678]], faction: 'yin' },
  'C-1': { polygon: [[945, 504], [945, 366], [960, 366], [1389, 444], [1404, 447], [1413, 450], [1425, 456], [1422, 459], [1287, 483], [981, 537], [963, 540], [948, 540]], faction: 'yin' },
  'C-2': { polygon: [[927, 579], [945, 546], [1338, 474], [1425, 459], [1443, 462], [1473, 471], [1464, 489], [1425, 525], [1053, 690], [1005, 660], [927, 597]], faction: 'yin' },
  'C-3': { polygon: [[1431, 525], [1332, 693], [1308, 729], [1275, 750], [1161, 819], [1074, 783], [1059, 768], [1050, 705], [1068, 684], [1428, 525]], faction: 'yin' },
  'C-4': { polygon: [[1161, 822], [1146, 942], [1089, 963], [1062, 969], [1041, 957], [1026, 873], [1020, 822], [1059, 780], [1095, 792], [1152, 816]], faction: 'yin' },
  'C-5': { polygon: [[915, 579], [924, 597], [816, 681], [753, 726], [666, 690], [654, 678], [669, 642], [723, 519], [732, 507], [855, 555]], faction: 'yin' },
  'C-6': { polygon: [[756, 726], [804, 690], [921, 603], [921, 615], [915, 735], [912, 792], [909, 828], [906, 831], [822, 891], [813, 897], [810, 897], [807, 894], [804, 885], [777, 801], [756, 735]], faction: 'yin' },
  'C-7': { polygon: [[747, 345], [936, 348], [945, 510], [942, 549], [924, 579], [909, 576], [735, 507], [720, 486], [738, 378]], faction: 'yin' },
  'C-8': { polygon: [[735, 1455], [558, 1455], [561, 1443], [669, 1059], [693, 975], [696, 969], [714, 966], [777, 957], [780, 963], [783, 972], [840, 1161], [858, 1221], [858, 1230], [783, 1368], [747, 1434]], faction: 'yin' },
  'C-9': { polygon: [[987, 996], [981, 1170], [879, 1218], [861, 1224], [852, 1200], [786, 981], [780, 957], [804, 939], [837, 948]], faction: 'yin' },
  'C-10': { polygon: [[990, 825], [1020, 840], [1041, 960], [1023, 975], [987, 990], [972, 987], [858, 954], [801, 936], [807, 909], [894, 840], [909, 831]], faction: 'yin' },
  'C-11': { polygon: [[753, 729], [807, 897], [798, 936], [711, 966], [657, 957], [591, 933], [558, 873], [558, 831], [585, 735], [606, 696], [633, 687]], faction: 'yin' },
  'D': { polygon: [[1149, 945], [1152, 933], [1164, 918], [1311, 921], [1320, 933], [1350, 984], [1377, 1032], [1287, 1083], [1266, 1092], [1221, 1038]], faction: 'li' },
  'D-1': { polygon: [[2046, 336], [2040, 1086], [1449, 1038], [1380, 1032], [1359, 999], [1314, 921], [1320, 714], [1431, 528], [1467, 486], [1488, 471], [2013, 342]], faction: 'li' },
  'D-2': { polygon: [[1164, 915], [1164, 819], [1212, 789], [1290, 741], [1305, 732], [1311, 729], [1311, 918], [1251, 918]], faction: 'li' },
  'D-3': { polygon: [[2046, 1089], [1254, 1455], [1233, 1383], [1188, 1206], [1209, 1173], [1266, 1095], [1377, 1035], [1485, 1041], [1965, 1080]], faction: 'li' },
  'D-4': { polygon: [[1143, 945], [1152, 951], [1254, 1080], [1263, 1098], [1224, 1152], [1182, 1206], [1155, 1194], [1146, 1179], [1068, 972], [1098, 960]], faction: 'li' },
  'D-5': { polygon: [[1251, 1449], [738, 1455], [744, 1440], [855, 1236], [867, 1224], [957, 1182], [996, 1173], [1137, 1191], [1173, 1203], [1182, 1209], [1227, 1362]], faction: 'li' },
  'D-6': { polygon: [[984, 1170], [987, 1014], [993, 990], [1038, 969], [1065, 972], [1071, 981], [1149, 1188], [1140, 1191], [999, 1173]], faction: 'li' },
  'E': { polygon: [[423, 594], [426, 591], [498, 606], [555, 618], [561, 621], [564, 624], [606, 687], [606, 693], [603, 699], [591, 711], [558, 711], [471, 702], [414, 696], [387, 693], [366, 690], [369, 684]], faction: 'han' },
  'E-1': { polygon: [[561, 534], [558, 618], [441, 594], [426, 588], [417, 534], [423, 510], [459, 489], [480, 495], [540, 522]], faction: 'han' },
  'E-2': { polygon: [[564, 621], [564, 531], [588, 504], [609, 483], [627, 483], [717, 486], [720, 489], [726, 501], [726, 510], [720, 525], [657, 669], [651, 681], [648, 684], [615, 690], [609, 690], [567, 627]], faction: 'han' },
  'E-3': { polygon: [[363, 693], [384, 693], [528, 708], [585, 714], [588, 717], [588, 723], [582, 744], [564, 804], [558, 822], [555, 828], [552, 831], [528, 819], [357, 729], [336, 717], [333, 714], [336, 711]], faction: 'han' },
  'E-4': { polygon: [[0, 687], [3, 570], [381, 501], [414, 516], [423, 591], [372, 678], [357, 696], [324, 717], [279, 726], [6, 690]], faction: 'han' },
  'E-5': { polygon: [[0, 570], [6, 486], [294, 363], [309, 366], [360, 387], [378, 471], [381, 498], [363, 504], [18, 567]], faction: 'han' },
  'F': { polygon: [[2046, 0], [2037, 336], [1485, 471], [1434, 459], [1356, 405], [1134, 231], [1128, 219], [1107, 144], [1110, 114], [1125, 57], [1140, 3]], faction: 'canglang' },
};
// 政權配置（加入君主、人口、軍隊上限）
export const FACTIONS: Record<string, FactionConfig> = {
  an: {
    id: 'an',
    name: '安氏丹陽',
    shortName: '安',
    color: '#DC143C',
    difficulty: 1,
    initialFood: 125000,
    initialTroops: 28000,
    capital: 'A',
    cities: ['A', 'A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'A-7', 'A-8', 'A-9', 'A-10', 'A-11', 'A-12', 'A-13', 'A-14', 'A-15', 'A-16', 'A-17', 'A-18'],
    ruler: '安士德',
    rulerQuote: '鐵騎踏平天下的那日，僭越算不得什麼',
    successorRuler: '安士信',
    successorYear: 1436,
    population: '128.8萬',
    armyCap: 520000,
    rulerAge: 21,
    rulerGender: 'male',
    rulerDeathYear: 1436,
  },
  xiao: {
    id: 'xiao',
    name: '蕭氏大祁',
    shortName: '祁',
    color: '#1a237e',
    difficulty: 5,
    initialFood: 25000,
    initialTroops: 14000,
    capital: 'B',
    cities: ['B', 'B-1', 'B-2', 'B-3', 'B-4', 'B-5', 'B-6', 'B-7', 'B-8', 'B-9', 'B-10', 'B-11'],
    ruler: '蕭芸霽',
    rulerQuote: '青龍既得天命，天命若絕，寡人不悔',
    successorRuler: '蕭恩開',
    successorYear: 1435,
    population: '87.1萬',
    armyCap: 450000,
    rulerAge: 19,
    rulerGender: 'female',
    rulerDeathYear: 1435,
  },
  yin: {
    id: 'yin',
    name: '殷氏鶴島',
    shortName: '殷',
    color: '#2e7d32',
    difficulty: 2,
    initialFood: 75000,
    initialTroops: 16800,
    capital: 'C',
    cities: ['C', 'C-1', 'C-2', 'C-3', 'C-4', 'C-5', 'C-6', 'C-7', 'C-8', 'C-9', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-15'],
    ruler: '殷禎',
    rulerQuote: '做不得治世能臣，不妨做個亂世奸雄',
    population: '103.4萬',
    armyCap: 450000,
    rulerAge: 38,
    rulerGender: 'male',
    rulerDeathYear: 1444,
  },
  li: {
    id: 'li',
    name: '李氏宮蘭',
    shortName: '羽',
    color: '#1b5e20',
    difficulty: 2,
    initialFood: 50000,
    initialTroops: 16800,
    capital: 'D',
    cities: ['D', 'D-1', 'D-2', 'D-3', 'D-4', 'D-5', 'D-6', 'D-7', 'D-8'],
    ruler: '李維',
    rulerQuote: '羽島寺下藏著的，是野心...還是忠誠?',
    population: '55.7萬',
    armyCap: 280000,
    rulerAge: 35,
    rulerGender: 'male',
  },
  han: {
    id: 'han',
    name: '韓氏汐州',
    shortName: '韓',
    color: '#f9a825',
    difficulty: 4,
    initialFood: 50000,
    initialTroops: 14000,
    capital: 'E',
    cities: ['E', 'E-1', 'E-2', 'E-3', 'E-4', 'E-5', 'E-6'],
    ruler: '韓福',
    rulerQuote: '天下烽火連天...我自閒亭信步',
    population: '82.3萬',
    armyCap: 450000,
    rulerAge: 42,
    rulerGender: 'male',
  },
  canglang: {
    id: 'canglang',
    name: '蒼狼山越',
    shortName: '蒼',
    color: '#1a1a1a',
    difficulty: 5,
    initialFood: 50000,
    initialTroops: 14000,
    capital: 'F',
    cities: ['F'],
    ruler: '於淳越',
    rulerQuote: '你說，這山嶺外的世界...到底是什麼樣子...',
    population: '21萬',
    armyCap: 100000,
    rulerAge: 28,
    rulerGender: 'male',
  },
};

// 人才定義
export const TALENTS: TalentDef[] = [
  // 安氏丹陽（自帶五位 + 1429年後解鎖兩位）
  { id: 't-wei-ying', name: '魏英', faction: 'an', attrs: ['神', '法', '兵'], age: 52, strategy: 5,
    biography: '魏英，出生於翼州，曾任尹朝邊軍上將，後選擇與故交丹陽太守安顯和共同起兵，是丹陽安氏的核心骨幹人物，期間利用與蒼狼部的戰爭經驗訓練了重裝騎兵，使丹陽安氏得以維持長達五十年的霸權' },
  { id: 't-bai-rong', name: '白榮典', faction: 'an', attrs: ['法', '兵'], age: 27, strategy: 4,
    biography: '白榮典，丹陽白氏，將門之後，是安氏上將軍魏英的門生，亦是白靜伊之父，其足智多謀，驍勇善戰，內政與軍事接有所建樹，曾在成東大破殷氏，又為安氏取得明嶺，無不令諸侯膽寒' },
  { id: 't-mu-chen', name: '慕辰', faction: 'an', attrs: ['兵'], age: 28, strategy: 4,
    biography: '慕辰，丹陽慕氏，祁史計載其是安氏上將軍魏英的門生，此後作為將領征戰四方，善用迂迴包抄之術，曾在兆元大破蒼狼部，獲封為昭武君' },
  { id: 't-an-shi-xin', name: '安士信', faction: 'an', attrs: ['法', '兵'], age: 17, strategy: 3,
    biography: '安士信，丹陽安氏，安士德的同母弟，亦是先國主安顯和的第五子，人稱五爺；其胸懷大志且機敏，但行事詭譎大膽，於1434年接任國主位後和大祁決裂，最終於1445年歸降' },
  { id: 't-wei-jun', name: '魏均', faction: 'an', attrs: ['儒'], age: 21, strategy: 3,
    biography: '魏均，丹陽安氏文臣、農官' },
  { id: 't-bai-jing-yi', name: '白靜伊', faction: 'an', attrs: ['神', '法', '兵'], unlockYear: 1429, age: 14, strategy: 5,
    biography: '白靜伊，丹陽女官，出身將門白氏之後，自幼隨父親白榮典爭戰；其聰穎且果斷，主導了騎兵與步卒的混和作戰，在接替父親將位後多次率軍擊潰大祁與殷氏，獲封昭夜君；然歷史詭譎，在面臨猜忌與大祁發起的統一戰爭後，白靜伊遭受猜疑，選擇歸降於大祁' },
  { id: 't-an-bai-xi', name: '安柏熙', faction: 'an', attrs: ['儒', '法'], unlockYear: 1429, age: 14, strategy: 3,
    biography: '安柏熙，丹陽安氏，安士德的親子，被立為安氏太子，然而安士德突發重病，考量到國家安定，後主動將位讓給叔父安士信，此後下落不明...' },
  // 蕭氏大祁（自帶六位 + 1429年後解鎖三位）
  { id: 't-jiang-yi', name: '江逸', faction: 'xiao', attrs: ['神', '法', '兵'], age: 19, strategy: 5,
    biography: '江逸，大祁首任相國，是大祁歷史上最具代表性的文臣人物之一，與蕭芸霽同樣出身流民，然而在祁地搖搖欲墜之時，江逸不僅在軍事上展現出驚人的天賦，亦又在朝堂上主導了大祁的改革與發展，奠定將來一統天下的基礎，同時，江逸亦是君主蕭芸霽的伴侶，兩人感情深厚也成為歷史上的佳話' },
  { id: 't-xu-ke-liang', name: '徐克亮', faction: 'xiao', attrs: ['神', '儒'], age: 23, strategy: 5,
    biography: '徐克亮，倉見徐氏，雖身為氏族後裔，�不甘迂腐保守；其任職賦糧司掌管祁地財富錢糧，又與江逸、李重葛共同主導的大祁範圍內的土地與稅制改革，此後大祁國力越發增長，足併諸侯' },
  { id: 't-li-zhong-ge', name: '李重葛', faction: 'xiao', attrs: ['神', '法', '儒'], age: 17, strategy: 5,
    biography: '李重葛，世族公子出身，原為丹陽安氏上將軍魏英之門生，然而李重葛無力於安氏朝堂日漸迂腐，被蕭芸霽的意紙求賢令驅使，決意奔赴祁國；期間，李重葛訂立了祁法三十六章，以法家之術使大祁國力劇增，此後人常說「祁之商君，後人亦往之」' },
  { id: 't-zhong-xin', name: '重信', faction: 'xiao', attrs: ['儒'], age: 48, strategy: 3,
    biography: '重信，倉見重氏，氏族老臣，掌管工府、水利，曾在祁地治水而解決了長年水患，然而其人迂腐保守，對改革觸及的氏族利益保持一定的抵制；其任職傜工司掌管祁地工程與人事管理，最終因復辟舊制失敗抑鬱而終' },
  { id: 't-ling-mu', name: '鈴木', faction: 'xiao', attrs: ['兵'], age: 21, strategy: 4,
    biography: '鈴木潤，大祁武將，雖說出身於汐州，然而汐州韓福並無進取之心，後因認可蕭芸霽的能力與人格投靠大祁；此後於大井川之役和江逸一同重創安氏，是大祁初年主要的武將集團領導者' },
  { id: 't-zhou-zheng', name: '周正', faction: 'xiao', attrs: ['兵'], age: 26, strategy: 3,
    biography: '周正，大祁武將，與前倉見太守蕭建文是刎頸之交，此後受到託付選擇追隨蕭芸霽' },
  { id: 't-xiao-en-kai', name: '蕭恩開', faction: 'xiao', attrs: ['神', '法', '儒'], unlockYear: 1429, age: 14, strategy: 5,
    biography: '祁宣宗蕭恩開，大祁首位稱帝君主，亦是蕭芸霽與江逸獨子，自幼聰穎；然而在母親的突然離世下，蕭恩開在歷史上一直想達成青出於藍，完成母親遺願的理想，爾後登基致力於國力與兵力，大祁得以富強' },
  { id: 't-li-rui-er', name: '李芮兒', faction: 'xiao', attrs: ['儒'], unlockYear: 1429, age: 14, strategy: 3,
    biography: '李重葛之女，祁宣宗蕭恩開之皇后，同時亦是才女，其自幼飽讀經書，卻無世家貴族那般高傲，執政時期深得民心' },
  { id: 't-tian-pan', name: '田盼', faction: 'xiao', attrs: ['儒', '兵'], unlockYear: 1429, age: 14, strategy: 4,
    biography: '田盼，大祁武將，原為男侍，後因才華受到江逸賞識，其善於用兵，此後參與了大祁統一天下的重要戰役' },
  // 殷氏鶴島（自帶四位）
  { id: 't-yin-zhen', name: '殷禎', faction: 'yin', attrs: ['神', '法', '兵'], age: 38, strategy: 5,
    biography: '殷王禎，曾為鶴島太守，後因尹朝衰弱與個人野心決定自立，並聯合東滇各地諸侯開始南征北戰，稱雄一方；惟後因安氏、大祁崛起，以及十州河谷戰敗，晚期難有作為' },
  { id: 't-yin-ping', name: '殷平', faction: 'yin', attrs: ['兵'], age: 17, strategy: 3 },
  { id: 't-qu-jie', name: '瞿杰', faction: 'yin', attrs: ['法', '儒'], age: 31, strategy: 3 },
  { id: 't-qu-ang', name: '瞿卬', faction: 'yin', attrs: ['法', '兵'], age: 36, strategy: 5 },
  // 李氏宮蘭（隨機生成，無神級，無史傳）
  { id: 't-li-1', name: '陳安道', faction: 'li', attrs: ['法', '儒'], age: 25, strategy: 3 },
  { id: 't-li-2', name: '周廷威', faction: 'li', attrs: ['兵', '法'], age: 30, strategy: 3 },
  { id: 't-li-3', name: '林伯安', faction: 'li', attrs: ['儒', '兵'], age: 22, strategy: 2 },
  { id: 't-li-4', name: '趙守義', faction: 'li', attrs: ['法', '兵'], age: 35, strategy: 3 },
  // 韓氏汐州（隨機生成，無神級，無史傳）
  { id: 't-han-1', name: '錢伯通', faction: 'han', attrs: ['儒', '法'], age: 28, strategy: 3 },
  { id: 't-han-2', name: '孫明遠', faction: 'han', attrs: ['兵', '儒'], age: 24, strategy: 2 },
  { id: 't-han-3', name: '吳子安', faction: 'han', attrs: ['法', '兵'], age: 32, strategy: 3 },
  { id: 't-han-4', name: '鄭文清', faction: 'han', attrs: ['儒', '法'], age: 26, strategy: 2 },
  // 蒼狼山越（隨機生成，無神級，無史傳）
  { id: 't-canglang-1', name: '拓跋烈', faction: 'canglang', attrs: ['兵', '法'], age: 29, strategy: 3 },
  { id: 't-canglang-2', name: '呼延蒼', faction: 'canglang', attrs: ['兵', '儒'], age: 31, strategy: 2 },
  { id: 't-canglang-3', name: '赫連勇', faction: 'canglang', attrs: ['法', '兵'], age: 27, strategy: 3 },
  { id: 't-canglang-4', name: '尉遲風', faction: 'canglang', attrs: ['儒', '兵'], age: 33, strategy: 2 },
];

// 朝堂官職定義（各國不同）
export interface OfficeDef {
  id: string;
  name: string;
  count: number;  // 名額數量
}

export const FACTION_OFFICES: Record<string, OfficeDef[]> = {
  an: [
    { id: 'shangqing', name: '上卿', count: 1 },
    { id: 'zhongshu', name: '中書', count: 1 },
    { id: 'shangshu', name: '尚書', count: 3 },
    { id: 'zhubu', name: '主簿', count: 6 },
  ],
  xiao: [
    { id: 'chengxiang', name: '丞相', count: 1 },
    { id: 'sicheng', name: '司丞', count: 6 },
    { id: 'zhongcheng', name: '中丞', count: 6 },
  ],
  yin: [
    { id: 'shangqing', name: '上卿', count: 1 },
    { id: 'zhongshu', name: '中書', count: 1 },
    { id: 'shangshu', name: '尚書', count: 3 },
    { id: 'zhubu', name: '主簿', count: 6 },
  ],
  li: [
    { id: 'shangqing', name: '上卿', count: 1 },
    { id: 'zhongshu', name: '中書', count: 1 },
    { id: 'shangshu', name: '尚書', count: 3 },
    { id: 'zhubu', name: '主簿', count: 6 },
  ],
  han: [
    { id: 'shangqing', name: '上卿', count: 1 },
    { id: 'zhongshu', name: '中書', count: 1 },
    { id: 'shangshu', name: '尚書', count: 3 },
    { id: 'zhubu', name: '主簿', count: 6 },
  ],
  canglang: [
    { id: 'wujunzuo', name: '武軍佐', count: 1 },
    { id: 'wenguanzuo', name: '文官佐', count: 1 },
  ],
  qu: [
    { id: 'shangqing', name: '上卿', count: 1 },
    { id: 'zhongshu', name: '中書', count: 1 },
    { id: 'shangshu', name: '尚書', count: 3 },
    { id: 'zhubu', name: '主簿', count: 6 },
  ],
};

// 學府系統 - 隨機人才生成用的姓氏和名字
export const RANDOM_SURNAMES = ['張', '王', '李', '趙', '劉', '陳', '楊', '黃', '周', '吳', '徐', '孫', '胡', '朱', '高', '林', '何', '郭', '馬', '羅', '梁', '宋', '鄭', '謝', '韓', '唐', '馮', '于', '董', '蕭', '程', '曹', '袁', '鄧', '許', '傅', '沈', '曾', '彭', '呂'];
export const RANDOM_GIVEN_NAMES = ['伯安', '子明', '文清', '武略', '德威', '彥章', '克讓', '叔達', '元甫', '仲華', '國華', '士元', '公瑾', '子義', '承彥', '奉孝', '公台', '元皓', '文若', '奉先', '伯約', '子初', '德昂', '彥威', '克明', '叔夜', '元凱', '仲翔', '國讓', '士元', '公琰', '子遠', '承宗', '奉天', '伯宗', '彥弘', '克己', '叔安', '元輔'];
export const RANDOM_ATTRS = [['兵'], ['法'], ['儒'], ['兵', '法'], ['法', '儒'], ['儒', '兵'], ['兵', '儒'], ['法', '兵']];

// 軍隊名稱
export const ARMY_NAMES = ['文軍', '武軍', '東軍', '西軍', '南軍', '北軍'];

// 軍隊階級與人數
export const ARMY_TIERS = [
  { tier: 1, soldiers: 10000 },
  { tier: 2, soldiers: 30000 },
  { tier: 3, soldiers: 75000 },
];

// 兵種配置
export const UNIT_TYPES = ['車兵', '步兵', '火兵', '弓弩兵', '水兵', '騎兵', '重裝鐵騎'] as const;
// 兵種特殊效果說明
export const UNIT_EFFECTS: Record<string, string> = {
  '車兵': '攻城時對城池耐久額外造成20%傷害',
  '步兵': '基礎兵種，無特殊效果，性價比高',
  '火兵': '野外相遇時可使用火攻計謀，對敵方造成額外10%傷亡',
  '弓弩兵': '守城時對攻方造成額外15%傷亡',
  '水兵': '水域地形戰鬥時戰力+20',
  '騎兵': '行軍速度+50%，野外相遇時先手攻擊',
  '重裝鐵騎': '野外相遇時戰力+15，攻城時戰力-10',
};
// 各國可用兵種�
export const FACTION_UNITS: Record<string, string[]> = {
  an: ['車兵', '步兵', '弓弩兵', '騎兵', '重裝鐵騎'],
  xiao: ['車兵', '步兵', '火兵', '弓弩兵', '騎兵'],
  yin: ['車兵', '步兵', '弓弩兵', '水兵'],
  li: ['車兵', '步兵', '弓弩兵', '水兵'],
  han: ['車兵', '步兵', '弓弩兵'],
  canglang: ['步兵', '弓弩兵'],
  qu: ['車兵', '步兵', '弓弩兵', '水兵'],
};

/**
 * 時代會改變政權、城池與人物起始狀態；道路與地圖節點則為全時代共用的世界資料。
 * 此層讓舊時代仍可繼續使用既有 FACTIONS 與 TALENTS，避免新時代覆寫歷史開局。
 */
export interface EraConfig {
  id: string;
  name: string;
  description: string;
  available: boolean;
  startYear: number;
  factions: Record<string, FactionConfig>;
  /** 各政權首都採時代設定，而非固定沿用地圖節點的原始標記。 */
  capitalNodeIds: Record<string, string>;
  /** 僅於該時代可供朝堂、學府與初始化使用的人才名冊。 */
  talents: TalentDef[];
  /** 城池人口的時代校正；天命青龍沿用既有 15% 開局基準，決戰丹江直接採指定總人口。 */
  cityPopulationMultiplier?: number;
  /** 預設為所有軍隊一級空編；此欄僅記錄需覆寫的精銳中央軍。 */
  armyOverrides?: Record<string, {
    armyNames: string[];
    tier: number;
    troops: number;
    composition: Record<string, number>;
  }>;
}

const DANJIANG_FACTIONS: Record<string, FactionConfig> = {
  xiao: {
    ...FACTIONS.xiao,
    initialFood: 1_213_800,
    initialTroops: 36_000,
    capital: 'B',
    cities: ['B', 'B-1', 'B-2', 'B-3', 'B-4', 'B-5', 'B-6', 'B-7', 'B-8', 'B-9', 'B-10', 'B-11', 'E', 'E-2', 'E-4', 'E-3', 'E-5', 'A-7', 'A-8', 'C-11', 'C-8'],
    ruler: '蕭恩開',
    rulerQuote: '丹江烽煙既起，大祁絕不退讓。',
    successorRuler: undefined,
    successorYear: undefined,
    population: '239.7萬',
    rulerAge: 14,
    rulerGender: 'male',
    rulerDeathYear: undefined,
  },
  an: {
    ...FACTIONS.an,
    initialFood: 1_613_800,
    initialTroops: 42_000,
    capital: 'A',
    cities: ['A', 'A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'A-9', 'A-10', 'A-11', 'A-12', 'A-13', 'A-14', 'A-15', 'A-16', 'A-17', 'A-18', 'C-7', 'C-14', 'C-1'],
    ruler: '安士信',
    rulerQuote: '鐵騎踏平天下的那日，僭越算不得什麼。',
    successorRuler: undefined,
    successorYear: undefined,
    population: '212.1萬',
    rulerAge: 37,
    rulerDeathYear: undefined,
  },
  yin: {
    ...FACTIONS.yin,
    initialFood: 401_100,
    initialTroops: 29_000,
    capital: 'C',
    cities: ['C', 'C-2', 'C-3', 'C-4', 'C-5', 'C-6', 'C-10', 'C-12', 'C-13', 'D', 'D-4', 'D-5', 'D-6', 'D-8'],
    ruler: '殷平',
    rulerQuote: '亂世未定，鶴島尚有一戰之力。',
    population: '101萬',
    rulerAge: 37,
    rulerDeathYear: undefined,
  },
  canglang: {
    ...FACTIONS.canglang,
    initialFood: 107_000,
    initialTroops: 39_000,
    capital: 'F',
    cities: ['F'],
    ruler: '於淳幽',
    rulerQuote: '山嶺之外的烽火，終究也會越過蒼狼。',
    population: '33.8萬',
    rulerAge: 18,
    rulerDeathYear: undefined,
  },
  qu: {
    id: 'qu',
    name: '瞿氏滇南',
    shortName: '瞿',
    color: '#e67e22',
    difficulty: 3,
    initialFood: 128_000,
    initialTroops: 13_000,
    capital: 'D-7',
    cities: ['C-9', 'C-15', 'D-2', 'D-1', 'D-7', 'D-3'],
    ruler: '瞿杰',
    rulerQuote: '滇南雖遠，亦有逐鹿天下之志。',
    population: '45.9萬',
    armyCap: 280_000,
    rulerAge: 31,
    rulerGender: 'male',
  },
};

/** 決戰丹江於 1436 年的既有人才，年齡已依其首次出場年計算至此時。 */
const DANJIANG_TALENTS: TalentDef[] = [
  { ...TALENTS.find((talent) => talent.id === 't-jiang-yi')!, age: 39 },
  { ...TALENTS.find((talent) => talent.id === 't-xu-ke-liang')!, age: 43 },
  { ...TALENTS.find((talent) => talent.id === 't-li-rui-er')!, age: 21, unlockYear: undefined },
  { ...TALENTS.find((talent) => talent.id === 't-tian-pan')!, age: 21, unlockYear: undefined },
  { ...TALENTS.find((talent) => talent.id === 't-zhou-zheng')!, age: 46 },
  {
    id: 't-xu-xuan-ting', name: '徐玄廷', faction: 'xiao', attrs: ['神', '法', '儒'], age: 21, strategy: 5,
    biography: '大祁開國重臣、貞宗（蕭芸霽）時期六司要員徐克亮之子，是大祁開國後快速崛起的「開國功臣世族」，其家族在開國初期即掌握極大的政務與朝堂實權',
  },
  {
    id: 't-xiao-wu-ling', name: '蕭午鈴', faction: 'xiao', attrs: ['神', '法', '儒', '兵'], unlockYear: 1460, age: 14, strategy: 5,
    biography: '大祁第四任君主，經歷徐氏政變後，實施溫和的「仁治」方針，為了讓經過戰亂與政變的民間休養生息，曾一度推行「全免田租」的極端惠民政策，大幅減輕百姓負擔，開創了大祁全盛期之一的「重熙盛世」',
  },
  { ...TALENTS.find((talent) => talent.id === 't-bai-jing-yi')!, age: 21, unlockYear: undefined },
  { ...TALENTS.find((talent) => talent.id === 't-an-bai-xi')!, age: 21, unlockYear: undefined },
  {
    id: 't-wei-ru', name: '魏儒', faction: 'an', attrs: ['儒'], age: 41, strategy: 3,
    biography: '魏儒，丹陽安氏文臣、農官',
  },
  { ...TALENTS.find((talent) => talent.id === 't-mu-chen')!, age: 48 },
];

export const ERA_CONFIGS: Record<string, EraConfig> = {
  tianming: {
    id: 'tianming',
    name: '天命青龍',
    description: '當鐵騎踏遍天下的時候，僭越便算不得什麼',
    available: true,
    startYear: 1416,
    factions: FACTIONS,
    capitalNodeIds: Object.fromEntries(Object.entries(FACTIONS).map(([id, faction]) => [id, faction.capital])),
    talents: TALENTS,
  },
  danjiang: {
    id: 'danjiang',
    name: '決戰丹江',
    description: '「青龍既得天命，天命若絕……你……會後悔嗎？」\n不。\n從草莽到盛世，大祁君臣攜手走了十五年，在蕭恩開的決心之下，大祁終於成為了天下當中一股不可忽視的勢力。\n然而，當祁地的火軍在丹江碰上了馳騁風雲的安氏鐵騎，鹿死誰手，還未可知……',
    available: true,
    startYear: 1436,
    factions: DANJIANG_FACTIONS,
    capitalNodeIds: { xiao: 'B', an: 'A', yin: 'C', canglang: 'F', qu: 'D-7' },
    talents: DANJIANG_TALENTS,
    cityPopulationMultiplier: 1,
    armyOverrides: {
      xiao: { armyNames: ['文軍', '武軍'], tier: 3, troops: 75_000, composition: { 火兵: 15_000, 騎兵: 20_000, 步兵: 40_000 } },
      an: { armyNames: ['文軍', '武軍'], tier: 3, troops: 75_000, composition: { 重裝鐵騎: 20_000, 騎兵: 20_000, 步兵: 35_000 } },
    },
  },
};

/** 將早期畫面及舊存檔內的中文時代名稱安全映射至時代設定。 */
export function getEraConfig(era: string | null | undefined): EraConfig {
  if (era === 'danjiang' || era === '決戰丹江') return ERA_CONFIGS.danjiang;
  return ERA_CONFIGS.tianming;
}

export function getEraTalents(era: string | null | undefined): TalentDef[] {
  return getEraConfig(era).talents.map((talent) => ({
    ...talent,
    abilities: talent.abilities || generateTalentAbilities(talent.attrs, talent.strategy),
  }));
}

// 時代定義
export const ERAS = [
  { id: 'tianming', name: '天命青龍', description: '當鐵騎踏遍天下的時候，僭越便算不得什麼', available: true, startYear: 1416 },
  { id: 'danjiang', name: '決戰丹江', description: ERA_CONFIGS.danjiang.description, available: true, startYear: 1436 },
  { id: 'guoben', name: '國本之變', description: '儲位之爭，動搖國本', available: false, startYear: 1450 },
  { id: 'xuanwu', name: '宣武中興', description: '中興之主，重整河山', available: false, startYear: 1480 },
  { id: 'lixian', name: '立憲戰爭', description: '立憲之爭，新舊交替', available: false, startYear: 1510 },
] as const;

// 遊戲常數
export const GAME_CONSTANTS = {
  TIME_PER_MONTH: 30, // 30秒 = 1個月
  START_YEAR: 1416,
  // 農田 - 改為每年產出（降為原先一半）、提高10%
  FARM_BASE_PRODUCTION: 804.38,  // 既有農田每年產出（536.25 × 1.5 = 804.38）
  FARM_NEW_PRODUCTION: 201.09, // 新增農田每年產出（134.06 × 1.5 = 201.09）
  FARM_NEW_COST: 200,         // 新增農田消耗
  FARM_UPGRADE_COST: 200,     // 升級農田消耗
  // 城鎮 - 改為每年產出（降為原先一半）、提高10%
  CITY_BASE_TROOP_PRODUCTION: 1100, // 城鎮每年產出士兵（原2000/月 → 1000/年 → 1100/年 +10%）
  CITY_BASE_FOOD_PRODUCTION: 402.19,   // 城鎮每年產出糧草（268.13 × 1.5 = 402.19）
  CITY_NEW_COST_FOOD: 1000,          // 新增城鎮消耗糧草
  CITY_NEW_COST_TROOPS: 1000,        // 新增城鎮消耗士兵
  CITY_UPGRADE_COST_FOOD: 500,       // 升級城鎮消耗糧草
  CITY_UPGRADE_COST_TROOPS: 500,     // 升級城鎮消耗士兵
  CITY_BASE_DURABILITY: 40000,       // 新城鎮耐久度（提高1倍）
  CITY_DURABILITY_PER_LEVEL: 0.1,    // 每等級增加10%耐久度
  CAPITAL_DEFAULT_LEVEL: 5,          // 首都自帶5級
  MAX_CITY_LEVEL: 12,                  // 城池最高等級
  MAX_FARM_LEVEL: 5,                   // 農田最高等級
  FARMS_PER_LEVEL: 2,                  // 每級城池可擁有的農田數（基礎2個，每升一級+2）
  CITY_BUILD_TIME: 15,                 // 城池建造/升級時間(秒)
  FARM_BUILD_TIME: 10,                 // 農田建造/升級時間(秒)
  VILLAGE_UPGRADE_TIME: 60,            // 野村升級時間(秒) = 2個月
  // 道路
  ROAD_BUILD_TIME: 20,       // 建造時間(秒)
  ROAD_COST_FOOD: 100,       // 消耗糧草
  ROAD_COST_TROOPS: 100,     // 消耗士兵
  // 關隘
  PASS_BASE_DURABILITY: 10000,  // 關隘耐久度
  PASS_REPAIR_COST_TROOPS: 500, // 修復消耗士兵
  PASS_REPAIR_COST_FOOD: 1500,   // 修復消耗糧草
  PASS_UPGRADE_COST_TROOPS: 500, // 升級消耗士兵
  PASS_UPGRADE_COST_FOOD: 2000,    // 升級消耗糧草
  MAX_PASS_LEVEL: 5,
  PASS_NEW_COST_TROOPS: 1000,     // 新增關隘消耗士兵
  PASS_NEW_COST_FOOD: 3000,      // 新增關隘消耗糧草
  // 外交
  ALLIANCE_COST: 5000,        // 結盟消耗糧草
  BREAK_COST: 5000,           // 斷交消耗糧草
  DIPLOMACY_DURATION: 30,    // 外交程序時間(秒)
  // 軍隊維護
  ARMY_MAINT_FOOD_PER_100K: 2750, // 每10萬人每年消耗2750糧草（不變，維護費不增加）
  // 攻擊消耗
  ATTACK_FOOD_PER_1000: 1000,     // 每1000士兵攻擊消耗1000糧草
} as const;

// 拓荒系統：野村位置（非山地、非海洋的空地）
export const VILLAGE_POSITIONS: { id: string; x: number; y: number; name: string }[] = [
  { id: 'V0', x: 165, y: 150, name: '北野村' },
  { id: 'V1', x: 545, y: 105, name: '上原村' },
  { id: 'V2', x: 750, y: 200, name: '荒田村' },
  { id: 'V3', x: 900, y: 350, name: '中野村' },
  { id: 'V4', x: 650, y: 700, name: '南野村' },
  { id: 'V5', x: 850, y: 650, name: '西原村' },
  { id: 'V6', x: 260, y: 750, name: '海濱村' },
  { id: 'V7', x: 550, y: 845, name: '谷間村' },
  { id: 'V8', x: 750, y: 950, name: '東野村' },
  { id: 'V9', x: 1050, y: 950, name: '川原村' },
  { id: 'V10', x: 350, y: 1055, name: '下野村' },
  { id: 'V11', x: 950, y: 1150, name: '島野村' },
  { id: 'V12', x: 1250, y: 1150, name: '遠野村' },
  { id: 'V13', x: 1320, y: 770, name: '東原村' },
  { id: 'V14', x: 1450, y: 1000, name: '南原村' },
];

// ============ 政策律令系統 ============
export interface PolicyDef {
  id: string;
  tree: 'confucian' | 'legalist' | 'military';
  level: number;
  name: string;
  description: string;
  requiredAttr: string;  // 需要的屬性：儒/法/兵
  prerequisite?: string;  // 前置政策ID
  cost: number;          // 糧食消耗
  duration: number;      // 執行時間（秒）= 半年 = 180秒
  effects: {
    popGrowthBonus?: number;    // 人口增加率加成（百分比）
    foodGrowthBonus?: number;   // 糧草增加率加成（百分比）
    stabilityBonus?: number;    // 每年穩定度增加
    stabilityPenalty?: number;  // 每年穩定度下降
    diplomacyBonus?: number;    // 外交成功率提高
    survivalRateBonus?: number; // 軍隊生還率提高
    combatPowerBonus?: number;  // 兵馬戰鬥力提高（百分比）
    combatPowerPenalty?: number; // 兵馬戰鬥力下降（百分比）
    tacticBonus?: number;       // 謀略效果提高（百分比）
    ministerPowerBonus?: number;// 朝臣能力提高（百分比）
    policySpeedBonus?: number;  // 政策與任務進行速度提高（百分比）
    marchSpeedBonus?: number;   // 行軍速度提高（百分比）
    cityDurabilityBonus?: number; // 城池耐久度提高（百分比）
    popGrowthPenalty?: number;  // 人口增加率下降（百分比）
    foodGrowthPenalty?: number; // 糧食增加率下降（百分比）
  };
}

export const POLICY_TREES: PolicyDef[] = [
  // ===== 儒家政策樹 =====
  { id: 'confucian-1', tree: 'confucian', level: 1, name: '禮治德化', description: '朝臣能力+5%、國家穩定度+5%', requiredAttr: '儒', cost: 5000, duration: 180,
    effects: { ministerPowerBonus: 5, stabilityBonus: 5, combatPowerPenalty: 5 } },
  { id: 'confucian-1-1', tree: 'confucian', level: 2, name: '興辦太學', description: '人口增加率+0.3%、朝臣能力+6%', requiredAttr: '儒', prerequisite: 'confucian-1', cost: 10000, duration: 180,
    effects: { popGrowthBonus: 0.3, ministerPowerBonus: 6, combatPowerPenalty: 5 } },
  { id: 'confucian-1-1-1', tree: 'confucian', level: 3, name: '萬邦來朝', description: '外交成功率+8%、朝臣能力+8%', requiredAttr: '儒', prerequisite: 'confucian-1-1', cost: 15000, duration: 180,
    effects: { diplomacyBonus: 8, ministerPowerBonus: 8, combatPowerPenalty: 7 } },
  { id: 'confucian-1-1-2', tree: 'confucian', level: 3, name: '教化鄉閭', description: '人口增加率+0.5%、國家穩定度+8%', requiredAttr: '儒', prerequisite: 'confucian-1-1', cost: 15000, duration: 180,
    effects: { popGrowthBonus: 0.5, stabilityBonus: 8, combatPowerPenalty: 5 } },
  { id: 'confucian-1-2', tree: 'confucian', level: 2, name: '輕徭薄賦', description: '糧食增加率+0.4%、國家穩定度+6%', requiredAttr: '儒', prerequisite: 'confucian-1', cost: 10000, duration: 180,
    effects: { foodGrowthBonus: 0.4, stabilityBonus: 6, combatPowerPenalty: 6 } },
  { id: 'confucian-1-2-1', tree: 'confucian', level: 3, name: '勸農興谷', description: '糧食增加率+0.6%、人口增加率+0.4%', requiredAttr: '儒', prerequisite: 'confucian-1-2', cost: 15000, duration: 180,
    effects: { foodGrowthBonus: 0.6, popGrowthBonus: 0.4, combatPowerPenalty: 6 } },
  // ===== 法家政策樹 =====
  { id: 'legalist-1', tree: 'legalist', level: 1, name: '嚴刑峻法', description: '政策與任務進行速度+6%', requiredAttr: '法', cost: 5000, duration: 180,
    effects: { policySpeedBonus: 6, stabilityPenalty: 5, popGrowthPenalty: 0.2 } },
  { id: 'legalist-1-1', tree: 'legalist', level: 2, name: '耕戰令', description: '糧食增加率+0.5%、政策進行速度+7%', requiredAttr: '法', prerequisite: 'legalist-1', cost: 10000, duration: 180,
    effects: { foodGrowthBonus: 0.5, policySpeedBonus: 7, popGrowthPenalty: 0.3 } },
  { id: 'legalist-1-1-1', tree: 'legalist', level: 3, name: '度量衡一', description: '糧食增加率+0.7%、政策與任務進行速度+8%', requiredAttr: '法', prerequisite: 'legalist-1-1', cost: 15000, duration: 180,
    effects: { foodGrowthBonus: 0.7, policySpeedBonus: 8, stabilityPenalty: 5 } },
  { id: 'legalist-1-1-2', tree: 'legalist', level: 3, name: '什伍連坐', description: '政策與任務進行速度+10%', requiredAttr: '法', prerequisite: 'legalist-1-1', cost: 15000, duration: 180,
    effects: { policySpeedBonus: 10, popGrowthPenalty: 0.4, stabilityPenalty: 7 } },
  { id: 'legalist-1-2', tree: 'legalist', level: 2, name: '軍功爵制', description: '軍隊戰力+7%、政策進行速度+6%', requiredAttr: '法', prerequisite: 'legalist-1', cost: 10000, duration: 180,
    effects: { combatPowerBonus: 7, policySpeedBonus: 6, stabilityPenalty: 6 } },
  { id: 'legalist-1-2-1', tree: 'legalist', level: 3, name: '鐵血律法', description: '軍隊戰力+9%、政策與任務進行速度+7%', requiredAttr: '法', prerequisite: 'legalist-1-2', cost: 15000, duration: 180,
    effects: { combatPowerBonus: 9, policySpeedBonus: 7, stabilityPenalty: 8 } },
  // ===== 兵家政策樹 =====
  { id: 'military-1', tree: 'military', level: 1, name: '全民皆兵', description: '軍隊戰力+6%', requiredAttr: '兵', cost: 5000, duration: 180,
    effects: { combatPowerBonus: 6, foodGrowthPenalty: 0.3, stabilityPenalty: 5 } },
  { id: 'military-1-1', tree: 'military', level: 2, name: '修築堡壘', description: '城池耐久度+8%、軍隊生還率+6%', requiredAttr: '兵', prerequisite: 'military-1', cost: 10000, duration: 180,
    effects: { cityDurabilityBonus: 8, survivalRateBonus: 6, foodGrowthPenalty: 0.4 } },
  { id: 'military-1-1-1', tree: 'military', level: 3, name: '深溝高壘', description: '城池耐久度+12%、軍隊生還率+10%', requiredAttr: '兵', prerequisite: 'military-1-1', cost: 15000, duration: 180,
    effects: { cityDurabilityBonus: 12, survivalRateBonus: 10, foodGrowthPenalty: 0.5 } },
  { id: 'military-1-2', tree: 'military', level: 2, name: '陣法演武', description: '軍隊戰力+8%、行軍速度+3%', requiredAttr: '兵', prerequisite: 'military-1', cost: 10000, duration: 180,
    effects: { combatPowerBonus: 8, marchSpeedBonus: 3, stabilityPenalty: 6 } },
  { id: 'military-1-2-1', tree: 'military', level: 3, name: '百戰精銳', description: '軍隊戰力+10%、軍隊生還率+8%', requiredAttr: '兵', prerequisite: 'military-1-2', cost: 15000, duration: 180,
    effects: { combatPowerBonus: 10, survivalRateBonus: 8, stabilityPenalty: 7 } },
  { id: 'military-1-2-2', tree: 'military', level: 3, name: '急行千里', description: '行軍速度+5%、軍隊戰力+7%', requiredAttr: '兵', prerequisite: 'military-1-2', cost: 15000, duration: 180,
    effects: { marchSpeedBonus: 5, combatPowerBonus: 7, foodGrowthPenalty: 0.4 } },
];

export const POLICY_COST = 5000;
export const POLICY_DURATION = 180; // 半年 = 180秒
export const STABILITY_RECOVERY_PER_YEAR = 20; // 每年自然回復20%
export const STABILITY_RECOVERY_PER_HALF_YEAR = 10; // 每半年自然恢復10%（新征服城池）
export const STABILITY_CONQUERED_DEFAULT = 40; // 新征服城池預設穩定度
export const STABILITY_PACIFY_FOOD_COST = 3000; // 安撫消耗糧草
export const STABILITY_SUPPRESS_TROOP_COST = 500; // 鎮撫消耗兵馬
export const STABILITY_PACIFY_GAIN = 10; // 安撫/鎮撫提高10%穩定度
