import React, { createContext, useContext, useReducer, useRef, useEffect, useCallback } from 'react';
import { MAP_NODES, ROADS, PASSES, GAME_CONSTANTS, ARMY_NAMES, ARMY_TIERS, FACTION_UNITS, FACTION_OFFICES, RANDOM_SURNAMES, RANDOM_GIVEN_NAMES, RANDOM_ATTRS, VILLAGE_POSITIONS, POLICY_TREES, getEraConfig, getEraTalents, generateTalentAbilities, TALENT_CAPACITY, CITY_BUILD_DISTANCE_UNIT, CITY_SIZE, type FactionConfig, type PolicyDef, type TalentAbilities } from '../../../shared/gameData';
import { getAIActions } from '../game/aiLogic';
import { getPassOnEdge, passRuleFor, type PassRule } from '../lib/passes';
import { SIEGE, SIEGE_TACTIC_INFO, aiPreferredMode, attackTacticPoints, cityLevelBonus, cityStores, cityStoresMax, defenseTacticPoints, initialAttackMorale, initialDefenseMorale, moraleFactor, supplyFoodCost, surrenderConditionsMet, type SiegeMode } from '../lib/siege';
export { getPassOnEdge, passRuleFor, type PassRule } from '../lib/passes';
import { ECONOMY, STABILITY, WEARINESS, cityUpgradeCost, cityUpgradeSeconds, corveeStabilityPerMonth, distributePopulation, farmUpgradeCost, foodStabilityFactor, levelForPopulation, mobilizationCap, monthlyGrowth, monthlyRecruitLimit, planInitialFarms, populationCapacity, stabilityFactor, troopUpkeepPerYear } from '../lib/economy';
import { gameClockMs, migrateLegacyDeadline, migrateLegacyTimestamp } from '../lib/gameClock';
import { getCodexEntry } from '../lib/characterCodex';
import { getOfflineProfile, saveOfflineProfile } from '../lib/offlineStorage';

export const PEACE_TRUCE_MONTHS = 12;
export const PEACE_TRUCE_DURATION_MS = PEACE_TRUCE_MONTHS * GAME_CONSTANTS.TIME_PER_MONTH * 1000;
export const CITY_POPULATION_GROWTH_CAP = 200_000;

/** 宗府姓名依性別分流，避免配偶與子嗣沿用中性人才姓名時產生辨識歧義。 */
const ROYAL_MALE_GIVEN_NAMES = ['承安', '景行', '文曜', '子衡', '靖遠', '昭遠', '懷瑾', '元策', '長川', '慎行'];
const ROYAL_FEMALE_GIVEN_NAMES = ['昭華', '婉清', '明瑤', '靜姝', '令儀', '蘭芷', '雲舒', '清嘉', '玉衡', '懷柔'];

function getRoyalGivenName(gender: 'male' | 'female'): string {
  const names = gender === 'male' ? ROYAL_MALE_GIVEN_NAMES : ROYAL_FEMALE_GIVEN_NAMES;
  return names[Math.floor(Math.random() * names.length)];
}

/**
 * 城池死亡率不對玩家額外顯示。正常為成長率的一半；城池等級愈高，人口老化
 * 使死亡率逐級增加 5 個百分點，最高為成長率的 75%。
 */
export function getCityDeathRate(growthRate: number, cityLevel: number): number {
  const levelAdjustedRate = 0.5 + Math.max(0, cityLevel - 1) * 0.05;
  return Math.min(growthRate * 0.75, growthRate * levelAdjustedRate);
}

function getEraFactionPopulations(eraConfig: ReturnType<typeof getEraConfig>, factionId: string): Record<string, number> {
  const faction = eraConfig.factions[factionId];
  if (!faction) return {};
  const total = parseFloat(faction.population.replace('萬', '')) * 10000 * (eraConfig.cityPopulationMultiplier ?? 1.15);
  const capitalId = eraConfig.capitalNodeIds[factionId] || faction.capital;
  return distributePopulation(total, faction.cities.filter((id) => MAP_NODES[id]), capitalId, (id) => CITY_SIZE[id] || 'ordinary');
}

function getEraCityPopulationBaseline(era: string, cityId: string): number | undefined {
  const eraConfig = getEraConfig(era);
  for (const factionId of Object.keys(eraConfig.factions)) {
    if (!eraConfig.factions[factionId].cities.includes(cityId)) continue;
    return getEraFactionPopulations(eraConfig, factionId)[cityId];
  }
  return undefined;
}

/** 以任務指定人選優先，否則取該國現任朝臣；舊存檔缺欄位時仍提供可讀名稱。 */
export function getDiplomaticEnvoyName(state: GameState, factionId: string, ministerId?: string): string {
  const resolvedId = ministerId || (state.courtTalents?.[factionId] || []).find((assignment) => assignment.role === 'minister')?.talentId;
  const name = resolvedId
    ? getEraTalents(state.era).find((talent) => talent.id === resolvedId)?.name || state.recruitedTalents?.[resolvedId]?.name
    : undefined;
  return name || `${state.factions[factionId]?.name || '他國'}使臣`;
}

// ============ Types ============
export interface CityState {
  id: string;
  nodeId: string;
  factionId: string;
  name: string;
  level: number;
  durability: number;
  maxDurability: number;
  isCapital: boolean;
  buildProgress?: number; // 建造/升級進度 0-100
  isUpgrading?: boolean;   // 是否正在升級
  x?: number;              // 地圖座標x（動態城市用）
  y?: number;              // 地圖座標y（動態城市用）
  garrisonTroops: number;  // 城池守軍（每級500，戰力60）
  population: number;      // 城池人口
  /** 開局／建城時人口，用於限制額外人口成長至最多 20 萬。 */
  populationBaseline?: number;
  corveeRate: number;      // 傜役率 0-20，預設15（百分比）
  stability: number;       // 城池穩定度 0-100，預設100
  /** 鎮撫或安撫後的下次可操作月份序號（gameYear * 12 + gameMonth），每次共用半年冷卻。 */
  stabilityActionCooldownUntil?: number;
  /** 城內存糧（可守月數）；未圍城時每月回補。 */
  siegeStores?: number;
  isConquered?: boolean;    // 是否為新征服的城池（用於半年恢復邏輯）
  isNewCity?: boolean;      // 是否為新建城池（區分新建與升級）
  /** 工程類型；用於讓自訂新城在跨版本載入後仍可正確落成。 */
  constructionType?: 'new-city' | 'upgrade';
}

export interface FarmState {
  id: string;
  nodeId: string;     // associated city node
  factionId: string;
  level: number;
  production: number;  // per second
  x: number;
  y: number;
  buildProgress?: number; // 建造/升級進度 0-100
  isUpgrading?: boolean;   // 是否正在升級
  /** 區分新建工程與既有農田升級，避免一級新農田日後升級被誤判為建造完成。 */
  isNewFarm?: boolean;
}

export interface PassState {
  id: string;
  from: string;  // node id
  to: string;    // node id
  factionId: string;  // who currently controls the pass
  name: string;
  garrison: number;  // troops stationed at this pass
  /** 可駐守關隘的中央軍；關隘易主時將自動撤離至相鄰己方城池。 */
  stationedArmyId?: string;
  level: number;
  durability: number;
  maxDurability: number;
}

export interface RoadState {
  id: string;
  from: string;
  to: string;
  factionId: string;
  isBuilt: boolean;  // true = existing road, false = planned/under construction
  buildProgress: number; // 0-100
  /** 玩家在個人存檔中闢建的額外道路；讀檔同步權威道路時必須保留。 */
  isPlayerBuilt?: boolean;
}

export interface Consort {
  id: string;
  name: string;
  gender: 'male' | 'female';
  role: 'empress' | 'consort';  // 皇后或妃嬪
  age: number;
}

export interface RoyalChild {
  id: string;
  name: string;
  gender: 'male' | 'female';
  age: number;
  attrs: string[];  // 屬性：兵/儒/法
  isHeir: boolean;
  talentId?: string;  // 14歲後可任用為朝臣
}

export interface RoyalFamilyState {
  consorts: Consort[];  // 最多3個（1皇后+2妃嬪）
  children: RoyalChild[];
  heir?: string;  // 儲君ID（RoyalChild.id）
  monthsSinceLastSearch: number;  // 上次尋訪距今月數
  pendingConsort?: Consort;  // 尋訪找到的佳人（等待迎娶）
  lastSearchResult?: { success: boolean; message: string; time: number };  // 最近一次尋訪結果，供宗府面板明確回報
}

export interface FactionState {
  id: string;
  name: string;
  color: string;
  food: number;
  troops: number;
  capital: string;
  cities: string[];
  isPlayer: boolean;
  isAI: boolean;
  allies: string[];      // faction ids
  atWarWith: string[];  // faction ids
  difficulty: number;
  ruler: string;        // 當前君主名稱
  relations: Record<string, number>;  // 好感度（初始20）
  rulerAge: number;              // 當前君主年齡
  rulerGender: 'male' | 'female'; // 君主性別
  rulerDeathYear?: number;        // 固定逝世年份
  /** 無固定史實逝世年份的君主，首次入局時固定抽取 65–70 歲壽命。 */
  rulerDeathAge?: number;
  royalFamily: RoyalFamilyState;  // 宗府狀態
  // 戰爭評分追蹤
  warStats?: Record<string, WarStats>;  // key: 敵對factionId, 每次宣戰重置
  /** 與各政權已正式開始的戰爭次數；用於區分首次與後續首都攻破結算。 */
  warHistory?: Record<string, number>;
  peaceCooldownUntil?: Record<string, number>;  // key: 敵對factionId, 戰爭結束後12個月的雙向休戰截止時間戳
  /** 由城池、人口、糧草、中央軍與政策完成度按月重算的相對國力分數（0–100）。 */
  nationalPower?: number;
  /** 所屬霸主的政權 ID；未設定表示獨立。 */
  vassalOf?: string;
  /** 以 vassalOf 為準同步生成的附庸政權 ID 清單。 */
  vassals?: string[];
  /** AI 本局實際完成的內政投資；舊存檔缺少時安全視為尚未完成。 */
  /** 厭戰 0–100：長期或過度用兵累積，和平時消退。 */
  warWeariness?: number;
  /** 已計入厭戰的累計戰損（各場戰爭 totalTroopsLost 總和）。 */
  warLossesCounted?: number;
  aiDevelopment?: {
    cityUpgradesCompleted: number;
    farmInvestmentsCompleted: number;
    upgradedCityIds: string[];
  };
}

export interface WarStats {
  consecutiveAttackFailures: number;  // 連續進攻失敗次數
  citiesLostInWar: number;  // 本次戰爭中被佔領的城池數
  initialTroops: number;  // 開戰時的總兵馬數
  totalTroopsLost: number;  // 本次戰爭中累計消耗的兵馬數
  /** 是否為主動宣戰方。 */
  aggressor?: boolean;
  /** 開戰時的月序（elapsedSeconds / 30）。 */
  startedMonth?: number;
}

// 人才任用狀態
export interface TalentAssignment {
  talentId: string;
  role: 'minister' | 'general' | 'idle';  // 在職朝臣、將領或尚未指派的禮賢館人才
  officeId?: string;  // 官職ID（朝堂用）
  armyId?: string;  // 若為將領，對應的軍隊ID
  yearAppointed?: number;  // 任用年份（用於年齡死亡計算）
}

/** 風雲史錄進度屬於戰局見聞；角色內容仍維持於共用靜態資料。 */
export interface CharacterCodexProgress {
  unlockedAt: number;
  stories: Record<string, { unlockedAt: number }>;
  /** 人物篇需跨多個完成事件判定時，保存不影響既有規則的圖鑑見聞進度。 */
  conditions?: Record<string, boolean>;
  /** 角色所有人物篇完成後取得的帳號級靈蘊獎勵時間；用於防止跨存檔重複通知。 */
  spiritUnlockedAt?: number;
}

export type AccountCodexProgress = Record<string, CharacterCodexProgress>;

/** 以聯集方式合併帳號與戰局圖鑑，永久保留任一方已解鎖的角色、故事與完成條件。 */
export function mergeCharacterCodexProgress(base: AccountCodexProgress = {}, incoming: AccountCodexProgress = {}): AccountCodexProgress {
  const merged: AccountCodexProgress = { ...base };
  for (const [entryId, incomingProgress] of Object.entries(incoming)) {
    const current = merged[entryId];
    if (!current) {
      merged[entryId] = {
        unlockedAt: incomingProgress.unlockedAt,
        stories: { ...incomingProgress.stories },
        ...(incomingProgress.conditions ? { conditions: { ...incomingProgress.conditions } } : {}),
        ...(incomingProgress.spiritUnlockedAt ? { spiritUnlockedAt: incomingProgress.spiritUnlockedAt } : {}),
      };
      continue;
    }
    const stories = { ...current.stories };
    for (const [storyId, incomingStory] of Object.entries(incomingProgress.stories || {})) {
      const currentStory = stories[storyId];
      stories[storyId] = currentStory
        ? { unlockedAt: Math.min(currentStory.unlockedAt, incomingStory.unlockedAt) }
        : { ...incomingStory };
    }
    const conditions = { ...(current.conditions || {}) };
    for (const [conditionId, completed] of Object.entries(incomingProgress.conditions || {})) {
      if (completed) conditions[conditionId] = true;
    }
    merged[entryId] = {
      unlockedAt: Math.min(current.unlockedAt, incomingProgress.unlockedAt),
      stories,
      ...(Object.keys(conditions).length ? { conditions } : {}),
      ...(current.spiritUnlockedAt || incomingProgress.spiritUnlockedAt
        ? { spiritUnlockedAt: Math.min(current.spiritUnlockedAt || Infinity, incomingProgress.spiritUnlockedAt || Infinity) }
        : {}),
    };
  }
  return merged;
}

type CodexNotification = { entryId: string; storyId?: string; title: string; message: string };

/** 客卿不改變既有朝堂結構，而是以獨立的額外朝臣席位承接人才。 */
export const GUEST_OFFICER_ID = 'guest-officer';
export const MAX_GUEST_OFFICER_SLOTS = 6;

// 學府來訪人才
export interface AcademyVisitor {
  id: string;
  name: string;
  attrs: string[];
  faction: string;
  arrivedYear: number;
  arrivedMonth: number;
  age?: number;
  strategy?: number;
  biography?: string;
  abilities?: TalentAbilities;
}

/** 學府接納後保存在本局狀態中的動態人才。 */
export interface RecruitedTalent {
  id: string;
  name: string;
  faction: string;
  attrs: string[];
  age: number;
  strategy: number;
  biography?: string;
  abilities: TalentAbilities;
  /** 宗府成年子嗣與靈蘊可任用但不佔一般人才容量，亦不可被禮賢館驅逐。 */
  source?: 'royal' | 'spirit';
}

// 軍隊編制狀態
export interface ArmyState {
  id: string;
  name: string;       // 文軍/武軍/東軍/西軍/南軍/北軍
  factionId: string;
  tier: number;        // 1/2/3
  troops: number;      // 當前士兵數
  generalTalentId?: string;  // 任命的將領
  unitComposition: Record<string, number>;  // 兵種配置
  targetTroops?: number;  // 玩家設定的常備軍編制總數；戰損後補員以此為上限
  targetComposition?: Record<string, number>;  // 玩家設定的兵種目標編制；不隨戰損縮小
  targetNodeId?: string;  // 指派的進攻目標
  power: number;       // 戰力（初始60，訓練+20，上限100，神人+20%）
  stationedAt?: string; // 駐守城市ID
  isMoving: boolean;    // 是否正在行軍
  marchPath: string[];  // 行軍路徑（城市ID列表）
  marchStep: number;    // 當前路徑段
  marchProgress: number; // 行軍進度（0-1）
  marchTotalTime: number; // 當前段總行軍時間（秒）
  trainingProgress: number; // 訓練進度（0-90秒；固定三個遊戲月）
  isTraining: boolean;  // 是否正在訓練
  trainingTarget?: number;  // 訓練目標戰力值
  cooldownUntil?: number;  // AI軍隊冷卻時間戳（戰敗撤回後30秒內不能再行動）
  /** 合兵出征時由主軍記錄：本軍出兵數、原戰力、各配屬軍出兵數。 */
  attachment?: { own: number; power: number; from: Record<string, number> };
  /** 配屬於某主軍出征中。 */
  attachedTo?: string;
}

export interface DiplomacyAction {
  id: string;
  type: 'alliance' | 'war' | 'peace' | 'breakAlliance' | 'befriend' | 'passage' | 'withdrawPassage' | 'break' | 'vassalRequest' | 'dominate' | 'borrowFood' | 'borrowTroops' | 'callToArms';
  fromFaction: string;
  toFaction: string;
  progress: number;  // 0-100
  duration: number;  // seconds
  foodOffer?: number;
  troopsOffer?: number;
  ministerId?: string;  // 派出的朝臣ID
  envoyName?: string; // 派出的使臣姓名；使舊存檔與隨機 AI 人才皆可穩定顯示
  totalMonths?: number;  // 需要的遊戲月數
  elapsedMonths?: number;  // 已經過的月數
}

/** 政權失去所有城池後保留的短期復國資料；超過六個月即由月度結算淘汰。 */
export interface DefeatedFactionRecord {
  factionId: string;
  originalCapitalId: string;
  defeatedAtMonthIndex: number;
  defeatedByFactionId: string;
}

export interface BattleState {
  id: string;
  attackerFaction: string;
  defenderFaction: string;
  targetNodeId: string;
  targetPassId?: string;
  armyId: string;       // 出戰的軍隊ID
  troops: number;
  progress: number;
  path: string[];
  currentStep: number;
  tactics: string[];    // 本次攻城已選用／已使用的攻城計謀
  appliedSiegeTactics?: string[]; // 已實際結算傷害的攻城計謀；舊檔缺少時自動補正
  defenseTactics: string[]; // 守方使用的戰術（壘石/募兵/水淹/離間）
  status: 'marching' | 'arrived' | 'attacking' | 'encounter' | 'retreating' | 'ambush-ready';
  encounterBattleId?: string;  // 路上遭遇戰ID
  isReinforcement?: boolean;   // 是否為援軍
  isDeployment?: boolean;      // 是否為部署（非攻城，只是行軍到目標城池）
  isGarrisonInterception?: boolean; // 城內中央軍攔截所建立的暫時遭遇戰資料
  retreatTargetStep?: number;  // 撤退目標步驟索引
  isAmbush?: boolean;          // 和談後由玩家確認的單次突襲；攻陷後立即停止行動
  /** 圍城（斷糧耗守）或強攻（破牆接戰）。 */
  siegeMode?: 'blockade' | 'storm';
  /** 攻方隨軍糧草（月）。 */
  attackerSupply?: number;
  attackerMorale?: number;
  defenderMorale?: number;
}

export const SIEGE_TACTICS = ['火攻', '搶糧', '離間', '納叛', '鼓舞', '衝城', '水淹', '勸降'] as const;
export const DEFENSE_TACTICS = ['夜襲', '劫糧', '配給', '民兵', '壘石', '火油', '人和'] as const;
export const DIVINE_SIEGE_TACTICS = new Set<string>(['離間', '勸降']);

// 兩軍相遇遭遇戰資料
export interface EncounterData {
  id: string;
  battle1Id: string;
  battle2Id: string;
  army1Id: string;
  army2Id: string;
  faction1Id: string;
  faction2Id: string;
  troops1: number;
  troops2: number;
  power1: number;
  power2: number;
  general1Id?: string;
  general2Id?: string;
  playerSide: 1 | 2 | 0; // 0 = AI vs AI
  chosenTactics: string[];  // 玩家選擇的謀略
  resolved: boolean;
}

// 拓荒系統：野村狀態
export interface VillageState {
  id: string;
  x: number;
  y: number;
  name: string;
  level: number;  // 1-3級
  ownerFactionId: string | null;  // 所屬政權（null = 野村未歸屬）
  connectedCityId: string | null;  // 連接的城池ID
  isUpgrading?: boolean;  // 是否正在升級
  upgradeProgress?: number;  // 升級進度 0-100
}

export interface GameState {
  phase: 'menu' | 'playing' | 'paused';
  playerFactionId: string | null;
  playerNickname: string | null;
  era: string;
  /** 單一戰局時間線的單調遞增版本；僅由唯一公開 reducer 遞增。 */
  timelineRevision?: number;
  /** 阻塞事件的連續序號，用來建立可追溯事件檢查點。 */
  timelineEventSequence?: number;
  /** 已成功確認的阻塞事件 ID，防止重複確認後再次結算。 */
  processedEventIds?: string[];
  /** 最近一次阻塞型事件產生時的完整戰局檢查點。 */
  pendingEventCheckpoint?: {
    id: string;
    revision: number;
    sequence: number;
    year: number;
    month: number;
    notificationKey: string;
  } | null;
  factions: Record<string, FactionState>;
  cities: Record<string, CityState>;
  farms: Record<string, FarmState>;
  passes: Record<string, PassState>;
  roads: Record<string, RoadState>;
  diplomacyActions: Record<string, DiplomacyAction>;
  /** 尚處於六個月復國暴動窗口的已滅政權。 */
  defeatedFactions?: Record<string, DefeatedFactionRecord>;
  battles: Record<string, BattleState>;
  gameYear: number;
  gameMonth: number;
  elapsedSeconds: number;
  /** 經濟規則版本；2 為按月結算的人口、兵源、穩定度與厭戰。 */
  economyVersion?: number;
  selectedNodeId: string | null;
  selectedFarmId: string | null;
  selectedPassId: string | null;
  selectedFactionCapital: string | null;
  // 朝廷系統
  courtTalents: Record<string, TalentAssignment[]>;  // factionId -> 人才任用列表
  armies: Record<string, ArmyState>;  // armyId -> 軍隊狀態
  showCourtPanel: boolean;  // 是否顯示朝廷面板
  academyVisitors: AcademyVisitor[];  // 學府來訪人才列表
  recruitedTalents: Record<string, RecruitedTalent>;  // 學府接納後的動態人才
  /** 已解鎖的客卿席位；舊存檔缺少時視為 0，最多 6 席。 */
  guestOfficerSlots?: number;
  showCapitalPanel: boolean;  // 是否顯示都城面板
  capitalPanelTab: 'court' | 'army' | 'academy' | 'bureau' | 'policy' | 'royal' | 'jifu';  // 都城面板分頁（含計府、稷府、政策律令、宗府）
  selectedArmyId: string | null;  // 選中的軍隊ID（用於查看行軍中的軍隊）
  encounterData: EncounterData | null;  // 兩軍相遇遭遇戰資料
  villages: Record<string, VillageState>;  // 拓荒系統：野村列表
  // 新手教學系統
  tutorialEnabled: boolean;  // 是否啟用新手教學
  tutorialStep: number;  // 教學步驟
  tutorialVisible: boolean;  // 教學面板是否可見
  tutorialMode: 'menu' | 'guided';  // 'menu' = 選單模式, 'guided' = 引導模式
  passiveTutorialTriggered: Record<string, boolean>;  // 被動觸發記錄
  /** 可中斷、可續接的五項教學進度；舊存檔缺少時由載入補正為空進度。 */
  activeTutorial?: TutorialId | null;
  tutorialProgress?: Partial<Record<TutorialId, number>>;
  tutorialCompleted?: TutorialId[];
  tutorialContextPrompt?: 'war' | 'hegemony';
  // 攻城/守城通知
  pendingSiegeNotification?: { armyId: string; armyName: string; targetNodeId: string; targetName: string; factionId: string; battleId: string };
  pendingDefenseNotification?: { armyId: string; attackerFactionId: string; attackerArmyName: string; targetNodeId: string; targetName: string; battleId: string };
  /** 和談後抵達原攻城目標時，玩家可選擇單次突襲或撤回。 */
  pendingAmbushNotification?: { armyId: string; armyName: string; targetNodeId: string; targetName: string; factionId: string; battleId: string };
  /** 野外交戰結算後的獨立結果通知。 */
  pendingEncounterResultNotification?: { outcome: 'victory' | 'defeat'; armyId: string; armyName: string; losses: number; destinationName: string; destinationKind: 'continue' | 'retreat' };
  /** 玩家參與的攻城或關隘攻防完成後，顯示的暫停式戰果通知。 */
  pendingSiegeResultNotification?: { outcome: 'victory' | 'defeat'; attackerFactionId: string; defenderFactionId: string; targetName: string; targetKind: 'city' | 'pass'; attackerArmyName: string };
  /** 玩家部隊正常行軍、調派或撤退完成時的抵達通知。 */
  pendingArmyArrivalNotification?: { armyId: string; armyName: string; cityName: string; kind: 'march' | 'deployment' | 'retreat' };
  // 被動外交通知（他國對我國的外交行動）
  pendingDiplomacyNotification?: { fromFactionId: string; fromFactionName: string; toFactionId: string; diploType: 'war' | 'alliance' | 'peace' | 'befriend' | 'break'; message: string; envoyName?: string };
  pendingMinisterDeathNotification?: { talentName: string; officeName: string; factionId: string };
  /** 玩家宗府誕下子嗣時的確認通知；顯示期間遊戲暫停。 */
  pendingRoyalBirthNotification?: { factionId: string; childId: string; childName: string; gender: 'male' | 'female' };
  /** 已滅政權於原都城與相鄰城市爆發復國暴動時的暫停式戰報。 */
  pendingRestorationRebellionNotification?: { factionId: string; factionName: string; capitalName: string; adjacentCityName: string };
  /** 玩家達成霸道或皇道時的終局結算戰報。 */
  pendingVictoryNotification?: { path: 'ba' | 'huang'; title: string; message: string };
  pendingAllianceWarNotification?: { allyFactionId: string; enemyFactionId: string };
  /** 當月國力評比與正式霸主；玩家必須主動詔告天下或僭越才會由排名第一轉為正式霸主。 */
  hegemonyState?: { hegemonId: string | null; rankLeaderId?: string | null; playerEligible?: boolean; eligibilityNotified?: boolean };
  pendingHegemonChangeNotification?: { newHegemonId: string; oldHegemonId: string | null; forcedWarFactionIds?: string[] };
  /** AI 取代玩家霸主時，讓玩家獨立決定是否立即向新霸主開戰。 */
  pendingHegemonTakeoverNotification?: { newHegemonId: string; oldHegemonId: string };
  pendingHegemonyProclamationNotification?: { candidateFactionId: string; currentHegemonId: string | null };
  pendingMediationNotification?: { hegemonId: string; attackerFactionId: string; defenderFactionId: string; mode: 'vassalConflict' | 'protectVassal' | 'retaliate' };
  pendingVassalBreakawayNotification?: { factionId: string; formerHegemonId: string; reason: 'outgrew' | 'hegemonLost' };
  pendingVassalCallToArmsNotification?: { hegemonId: string; attackerFactionId: string };
  // 僅記錄玩家於同盟遭宣戰通知中即時接受的防衛戰；其他宣戰一律獨立結算。
  allianceDefenseCommitments?: Record<string, string[]>; // key: enemyFactionId, value: allies defended alongside player
  // 借道外交
  passagePermissions: Record<string, string[]>;  // factionId -> 允許借道的陣營ID列表
  /** key 為「借道方:被借道方」；用於執行撤回借道的六個月資格門檻。 */
  passageEstablishedAt?: Record<string, number>;
  passageResults: { id: string; targetFactionId: string; success: boolean; message: string; time: number }[];
  logs: { id: string; text: string; time: number; type: 'info' | 'war' | 'diplo' | 'build' }[];
  gameSpeed: number;  // 遊戲倍速 1 或 3
  // 政策律令系統
  activePolicies: Record<string, { policyId: string; factionId: string; ministerId: string; progress: number; duration: number }>;  // 正在執行的政策
  completedPolicies: Record<string, string[]>;  // factionId -> 已完成的政策ID列表
  // 朝臣任務衝突系統：追蹤每位人才的忙碌狀態
  talentAssignments: Record<string, { type: 'policy' | 'diplomacy' | 'training'; policyKey?: string; diplomacyId?: string; armyId?: string }>;
  // 叛軍系統
  rebelFactions: Record<string, { id: string; name: string; color: string; cities: string[]; capital: string; food: number; troops: number; isAI: boolean; isPlayer: boolean; allies: string[]; atWarWith: string[]; difficulty: number; ruler: string; relations: Record<string, number> }>;  // 叛軍國家
  /** 本局遇見與行動所解鎖的風雲史錄角色及人物篇。 */
  characterCodex?: Record<string, CharacterCodexProgress>;
  /** 每份存檔對每個風雲史錄角色的靈蘊只能召喚一次，召喚後即使卸任亦不可重複。 */
  summonedSpirits?: Record<string, { summonedAt: number; talentId: string }>;
  /** 圖鑑解鎖提示；與既有阻塞事件檢查點一起持久化。 */
  pendingCodexNotification?: CodexNotification;
  /** 多位人物同時收錄或連續解鎖時，依序呈現後續圖鑑提示。 */
  pendingCodexNotifications?: CodexNotification[];
}

/**
 * 以唯一人才 ID 計算政權實際持有人才數。朝臣、將領與禮賢館中的同一人只計一次，
 * 並兼容舊存檔中曾因版本異常而未保留任用紀錄的動態人才。
 */
export function getFactionTalentCount(state: Pick<GameState, 'courtTalents' | 'recruitedTalents'>, factionId: string): number {
  const talentIds = new Set<string>();
  for (const assignment of state.courtTalents?.[factionId] || []) {
    if (!['royal', 'spirit'].includes(state.recruitedTalents?.[assignment.talentId]?.source || '')) talentIds.add(assignment.talentId);
  }
  for (const talent of Object.values(state.recruitedTalents || {})) {
    if (talent.faction === factionId && !['royal', 'spirit'].includes(talent.source || '')) talentIds.add(talent.id);
  }
  return talentIds.size;
}

export const TUTORIAL_IDS = ['development', 'minister', 'army', 'policy', 'diplomacy'] as const;
export type TutorialId = typeof TUTORIAL_IDS[number];

export const TUTORIAL_STEP_TOTALS: Record<TutorialId, number> = {
  development: 4,
  minister: 2,
  army: 6,
  policy: 2,
  diplomacy: 2,
};

/** 僅在玩家完成對應的真實遊戲操作後推進教學；完成時重新開啟選單以提示尚未完成的項目。 */
function advanceTutorialProgress(state: GameState, tutorialType: TutorialId, nextStep: number): GameState {
  if (!state.tutorialEnabled || state.activeTutorial !== tutorialType) return state;
  const total = TUTORIAL_STEP_TOTALS[tutorialType];
  const currentStep = state.tutorialProgress?.[tutorialType] || 0;
  // 必須依任務指定順序完成，避免先執行後段功能就跳過前置說明與操作。
  if (nextStep !== currentStep + 1) return state;
  const step = Math.min(total, nextStep);
  const tutorialProgress = { ...(state.tutorialProgress || {}), [tutorialType]: step };
  if (step < total) {
    return { ...state, tutorialProgress, tutorialStep: step };
  }
  const tutorialCompleted = Array.from(new Set([...(state.tutorialCompleted || []), tutorialType]));
  return {
    ...state,
    tutorialProgress,
    tutorialStep: step,
    tutorialCompleted,
    activeTutorial: null,
    tutorialMode: 'menu',
    tutorialVisible: true,
  };
}

function getTutorialForCapitalTab(tab?: 'court' | 'army' | 'academy' | 'bureau' | 'policy' | 'royal' | 'jifu'): TutorialId | undefined {
  if (tab === 'bureau') return 'development';
  if (tab === 'court') return 'minister';
  if (tab === 'army') return 'army';
  if (tab === 'policy') return 'policy';
  if (tab === 'jifu') return 'diplomacy';
  return undefined;
}

// ============ Initial State ============
function createInitialState(): GameState {
  return {
    phase: 'menu',
    playerFactionId: null,
    playerNickname: null,
    era: '天命青龍',
    timelineRevision: 0,
    timelineEventSequence: 0,
    processedEventIds: [],
    pendingEventCheckpoint: null,
    factions: {},
    cities: {},
    farms: {},
    passes: {},
    roads: {},
    diplomacyActions: {},
    defeatedFactions: {},
    battles: {},
    gameYear: GAME_CONSTANTS.START_YEAR,
    gameMonth: 1,
    elapsedSeconds: 0,
    selectedNodeId: null,
    selectedFarmId: null,
    selectedPassId: null,
    selectedFactionCapital: null,
    courtTalents: {},
    armies: {},
    showCourtPanel: false,
    academyVisitors: [],
    recruitedTalents: {},
    guestOfficerSlots: 0,
    showCapitalPanel: false,
    capitalPanelTab: 'court',
    selectedArmyId: null,
    encounterData: null,
    villages: {},
    tutorialEnabled: false,
    tutorialStep: 0,
    tutorialVisible: false,
    tutorialMode: 'menu',
    passiveTutorialTriggered: {},
    activeTutorial: null,
    tutorialProgress: {},
    tutorialCompleted: [],
    passagePermissions: {},
    passageEstablishedAt: {},
    passageResults: [],
    logs: [],
    gameSpeed: 1,
    activePolicies: {},
    completedPolicies: {},
    talentAssignments: {},
    rebelFactions: {},
    characterCodex: {},
    summonedSpirits: {},
    hegemonyState: { hegemonId: null },
  };
}

export function initGameForFaction(factionId: string, era: string = 'tianming'): GameState {
  const eraConfig = getEraConfig(era);
  const eraFactions = eraConfig.factions;
  const eraTalents = eraConfig.talents;
  const state = createInitialState();
  state.phase = 'playing';
  state.playerFactionId = factionId;
  state.era = eraConfig.id;
  state.gameYear = eraConfig.startYear;
  state.economyVersion = 2;

  // Initialize factions
  for (const [id, config] of Object.entries(eraFactions)) {
    // 初始化好感度：對所有其他陣營初始20
    const relations: Record<string, number> = {};
    for (const otherId of Object.keys(eraFactions)) {
      if (otherId !== id) relations[otherId] = 20;
    }
    // 初始化宗府
    const royalFamily: RoyalFamilyState = {
      consorts: [],
      children: [],
      heir: undefined,
      monthsSinceLastSearch: 0,
      pendingConsort: undefined,
    };
    // 例外設定：安氏已有長子安柏熙
    if (eraConfig.id === 'tianming' && id === 'an') {
      royalFamily.children.push({
        id: `royal-${id}-baixi`,
        name: '安柏熙',
        gender: 'male',
        age: 5,
        attrs: ['兵'],
        isHeir: false,
      });
    }
    // 例外設定：大祁蕭芸霽夫君是江逸（朝臣），迎娶為皇后
    if (eraConfig.id === 'tianming' && id === 'xiao') {
      royalFamily.consorts.push({
        id: `consort-${id}-jiangyi`,
        name: '江逸',
        gender: 'male',
        role: 'empress',
        age: 22,
      });
    }
    state.factions[id] = {
      id,
      name: config.name,
      color: config.color,
      food: config.initialFood,
      troops: config.initialTroops,
      capital: eraConfig.capitalNodeIds[id] || config.capital,
      cities: [...config.cities],
      isPlayer: id === factionId,
      isAI: id !== factionId,
      allies: [],
      atWarWith: [],
      difficulty: config.difficulty,
      ruler: config.ruler,
      relations,
      rulerAge: config.rulerAge,
      rulerGender: config.rulerGender,
      rulerDeathYear: config.rulerDeathYear,
      rulerDeathAge: config.rulerDeathYear ? undefined : 65 + Math.floor(Math.random() * 6),
      royalFamily,
      nationalPower: 0,
      vassals: [],
    };
    // 歷史設定：僅天命青龍的殷氏與李氏初始同盟；決戰丹江已無李氏宮蘭。
    if (eraConfig.id === 'tianming' && id === 'yin') state.factions[id].allies = ['li'];
    if (eraConfig.id === 'tianming' && id === 'li') state.factions[id].allies = ['yin'];
    // 同盟關係好感度設為80
    if (eraConfig.id === 'tianming' && id === 'yin') state.factions[id].relations['li'] = 80;
    if (eraConfig.id === 'tianming' && id === 'li') state.factions[id].relations['yin'] = 80;
    // 初始化朝廷人才列表
    state.courtTalents[id] = [];
    // 將自帶人才加入朝臣列表
    const factionTalents = eraTalents
      .filter(t => t.faction === id && (!t.unlockYear || t.unlockYear <= state.gameYear))
      .slice(0, TALENT_CAPACITY);
    for (const talent of factionTalents) {
      state.courtTalents[id].push({ talentId: talent.id, role: 'idle', yearAppointed: state.gameYear });
    }
    // 隨機生成額外人才以確保每國至少12位
    const currentCount = factionTalents.length;
    const needed = Math.max(0, Math.min(12, TALENT_CAPACITY) - currentCount);
    for (let i = 0; i < needed; i++) {
      const surname = RANDOM_SURNAMES[Math.floor(Math.random() * RANDOM_SURNAMES.length)];
      const given = RANDOM_GIVEN_NAMES[Math.floor(Math.random() * RANDOM_GIVEN_NAMES.length)];
      const attrs = RANDOM_ATTRS[Math.floor(Math.random() * RANDOM_ATTRS.length)];
      const strategy = 1 + Math.floor(Math.random() * 3);
      const dynId = `init-${id}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      state.recruitedTalents[dynId] = {
        id: dynId,
        name: surname + given,
        faction: id,
        attrs,
        age: 16 + Math.floor(Math.random() * 40),
        strategy,
        abilities: generateTalentAbilities(attrs, strategy),
      };
      state.courtTalents[id].push({ talentId: dynId, role: 'idle', yearAppointed: state.gameYear });
    }
    // 初始化軍隊（每國六支，預設一階1萬人）
    for (let ai = 0; ai < ARMY_NAMES.length; ai++) {
      const armyId = `army-${id}-${ai}`;
      state.armies[armyId] = {
        id: armyId,
        name: ARMY_NAMES[ai],
        factionId: id,
        tier: 1,
        troops: 0,
        unitComposition: {},
        targetTroops: 0,
        targetComposition: {},
        power: 60,
        stationedAt: eraConfig.capitalNodeIds[id] || config.capital,
        isMoving: false,
        marchPath: [],
        marchStep: 0,
        marchProgress: 0,
        marchTotalTime: 0,
        trainingProgress: 0,
        isTraining: false,
        trainingTarget: undefined,
      };
    }
  }

  // 決戰丹江的精銳中央軍僅套用於指定兩國的文軍、武軍；其餘軍隊維持一級空編。
  for (const [overrideFactionId, override] of Object.entries(eraConfig.armyOverrides || {})) {
    for (const armyName of override.armyNames) {
      const army = Object.values(state.armies).find((candidate) => candidate.factionId === overrideFactionId && candidate.name === armyName);
      if (!army) continue;
      army.tier = override.tier;
      army.troops = override.troops;
      army.unitComposition = { ...override.composition };
      army.targetTroops = override.troops;
      army.targetComposition = { ...override.composition };
      army.power = 60;
    }
  }

  // Initialize cities
  for (const [id, config] of Object.entries(eraFactions)) {
    const capitalId = eraConfig.capitalNodeIds[id] || config.capital;
    const populations = getEraFactionPopulations(eraConfig, id);
    for (const cityId of config.cities) {
      const node = MAP_NODES[cityId];
      if (!node) continue;
      const isCapital = cityId === capitalId;
      const cityInitialPop = populations[cityId] ?? 1000;
      const level = Math.max(isCapital ? GAME_CONSTANTS.CAPITAL_DEFAULT_LEVEL : 1, levelForPopulation(cityInitialPop));
      const maxDurability = GAME_CONSTANTS.CITY_BASE_DURABILITY * (1 + (level - 1) * GAME_CONSTANTS.CITY_DURABILITY_PER_LEVEL);
      state.cities[cityId] = {
        id: cityId,
        nodeId: cityId,
        factionId: id,
        name: node.name,
        level,
        durability: maxDurability,
        maxDurability,
        isCapital,
        garrisonTroops: level * 500,
        population: cityInitialPop,
        populationBaseline: cityInitialPop,
        corveeRate: 15,
        stability: isCapital ? STABILITY.CAPITAL_TARGET : STABILITY.TARGET,
      };
    }
  }
  // Initialize roads
  for (let i = 0; i < ROADS.length; i++) {
    const [from, to] = ROADS[i];
    const roadId = `road-${i}`;
    // Determine which faction owns this road
    let factionId = '';
    const fromCity = state.cities[from];
    const toCity = state.cities[to];
    if (fromCity && toCity && fromCity.factionId === toCity.factionId) {
      factionId = fromCity.factionId;
    } else {
      // Cross-faction road - assign to the "from" faction
      factionId = fromCity?.factionId || toCity?.factionId || '';
    }
    state.roads[roadId] = {
      id: roadId,
      from,
      to,
      factionId,
      isBuilt: true,
      buildProgress: 100,
    };
  }

  // Initialize passes (on designated roads)
  for (let i = 0; i < PASSES.length; i++) {
    const passDef = PASSES[i];
    const passId = `pass-${i}`;
    // Determine which faction owns this pass - the faction that controls the "from" side
    const fromCity = state.cities[passDef.from];
    const toCity = state.cities[passDef.to];
    const factionId = fromCity?.factionId || toCity?.factionId || '';
    state.passes[passId] = {
      id: passId,
      from: passDef.from,
      to: passDef.to,
      factionId,
      name: passDef.name,
      garrison: 0,
      level: 1,
      durability: GAME_CONSTANTS.PASS_BASE_DURABILITY,
      maxDurability: GAME_CONSTANTS.PASS_BASE_DURABILITY,
    };
  }

  // 開局農田：依人口配置到足以承載開局人口
  for (const [cityId, city] of Object.entries(state.cities)) {
    const node = MAP_NODES[cityId];
    if (!node) continue;
    planInitialFarms(city.population, city.level).forEach((farmLevel, index) => {
      const farmId = index === 0 ? `farm-${cityId}` : `farm-${cityId}-f${index}`;
      const angle = (-90 + index * 90) * (Math.PI / 180);
      state.farms[farmId] = {
        id: farmId,
        nodeId: cityId,
        factionId: city.factionId,
        level: farmLevel,
        production: GAME_CONSTANTS.FARM_BASE_PRODUCTION * 2 ** (farmLevel - 1),
        x: index === 0 ? node.x : node.x + Math.cos(angle) * 22,
        y: index === 0 ? node.y : node.y + Math.sin(angle) * 22,
      };
    });
  }

  // 初始化野村（拓荒系統）
  for (const vp of VILLAGE_POSITIONS) {
    state.villages[vp.id] = {
      id: vp.id,
      x: vp.x,
      y: vp.y,
      name: vp.name,
      level: 1,
      ownerFactionId: null,
      connectedCityId: null,
    };
  }

  state.logs.push({
    id: `log-${Date.now()}`,
    text: `${state.gameYear}年 ${state.gameMonth}月 — 天下大勢，風起倉見。`,
    time: Date.now(),
    type: 'info',
  });

  // 風雲史錄：玩家本局持有固定人物時，即解鎖其基礎人物卡與史傳。
  const codexBaseEntries: Array<{ talentId: string; name: string }> = [
    { talentId: 't-jiang-yi', name: '江逸' },
    { talentId: 't-wei-ying', name: '魏英' },
    { talentId: 't-li-zhong-ge', name: '李重葛' },
    { talentId: 't-bai-jing-yi', name: '白靜伊' },
  ];
  for (const codexEntry of codexBaseEntries) {
    if (!state.courtTalents[factionId]?.some((talent) => talent.talentId === codexEntry.talentId)) continue;
    state.characterCodex![codexEntry.talentId] = { unlockedAt: Date.now(), stories: {} };
    const notification: CodexNotification = {
      entryId: codexEntry.talentId,
      title: `風雲史錄・${codexEntry.name}`,
      message: `已收錄${codexEntry.name}的基本生平、卡牌與人物篇解鎖條件。`,
    };
    if (!state.pendingCodexNotification) state.pendingCodexNotification = notification;
    else state.pendingCodexNotifications = [...(state.pendingCodexNotifications || []), notification];
  }

  // 初始盤面即建立國力與霸主，但不以通知打斷開局流程。
  return recalculateHegemonyState(state, false);
}

// ============ Actions ============
export type GameAction =
  | { type: 'START_GAME'; factionId: string; era?: string }
  | { type: 'TICK'; deltaSeconds: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'SELECT_NODE'; nodeId: string | null }
  | { type: 'SELECT_FARM'; farmId: string | null }
  | { type: 'SELECT_PASS'; passId: string | null }
  | { type: 'SELECT_FACTION_CAPITAL'; nodeId: string | null }
  | { type: 'UPGRADE_CITY'; cityId: string }
  | { type: 'BUILD_CITY'; nodeId: string; name: string; x?: number; y?: number; connectTo?: string }
  | { type: 'UPGRADE_FARM'; farmId: string }
  | { type: 'BUILD_FARM'; nodeId: string; x?: number; y?: number }
  | { type: 'BUILD_ROAD'; from: string; to: string }
  | { type: 'REPAIR_PASS'; passId: string }
  | { type: 'UPGRADE_PASS'; passId: string }
  | { type: 'BUILD_PASS'; from: string; to: string }
  | { type: 'GARRISON_PASS'; passId: string; troops: number; factionId?: string }
  | { type: 'WITHDRAW_PASS_GARRISON'; passId: string; troops: number }
  | { type: 'STATION_ARMY_AT_PASS'; passId: string; armyId: string }
  | { type: 'DECLARE_WAR'; fromFaction: string; toFaction: string; ministerId?: string }
  | { type: 'START_WAR_DIPLOMACY'; fromFaction: string; toFaction: string; ministerId?: string }
  | { type: 'RESPOND_ALLIANCE_WAR'; participate: boolean }
  | { type: 'FORM_ALLIANCE'; fromFaction: string; toFaction: string; ministerId?: string }
  | { type: 'REQUEST_PEACE'; fromFaction: string; toFaction: string; foodOffer: number; troopsOffer: number; ministerId?: string }
  | { type: 'BREAK_ALLIANCE'; fromFaction: string; toFaction: string }
  | { type: 'BEFRIEND'; fromFaction: string; toFaction: string; ministerId?: string }
  | { type: 'BREAK_RELATIONS'; fromFaction: string; toFaction: string; ministerId?: string }
  | { type: 'REQUEST_VASSAL'; targetFactionId: string; ministerId: string }
  | { type: 'DOMINATE'; targetFactionId: string; ministerId: string }
  | { type: 'BORROW_FOOD'; amount: number; ministerId: string }
  | { type: 'BORROW_TROOPS'; amount: number; ministerId: string }
  | { type: 'GRANT_RESOURCES'; vassalFactionId: string; food: number; troops: number }
  | { type: 'RESPOND_MEDIATION'; accept: boolean }
  | { type: 'RESPOND_CALL_TO_ARMS'; participate: boolean }
  | { type: 'PROCLAIM_HEGEMONY' }
  | { type: 'DISMISS_HEGEMONY_PROCLAMATION' }
  | { type: 'DISMISS_HEGEMON_CHANGE_NOTIFICATION' }
  | { type: 'DISMISS_HEGEMON_TAKEOVER_NOTIFICATION'; declareWar: boolean }
  | { type: 'DISMISS_MEDIATION_NOTIFICATION' }
  | { type: 'DISMISS_VASSAL_BREAKAWAY_NOTIFICATION' }
  | { type: 'ATTACK'; targetNodeId: string; troops: number; path: string[]; armyId?: string; tactics?: string[]; supplyMonths?: number; supportArmyIds?: string[] }
  | { type: 'AI_ACTION'; factionId: string; action: any }
  | { type: 'ADD_LOG'; text: string; logType: 'info' | 'war' | 'diplo' | 'build' }
  // 朝廷系統
  | { type: 'TOGGLE_COURT_PANEL' }
  | { type: 'ASSIGN_TALENT'; factionId: string; talentId: string; role: 'minister' | 'general'; officeId?: string; armyId?: string }
  | { type: 'UNASSIGN_TALENT'; factionId: string; talentId: string; role?: 'minister' | 'general' }
  | { type: 'UNLOCK_GUEST_OFFICER'; factionId: string }
  // 軍隊系統
  | { type: 'UPGRADE_ARMY'; armyId: string }
  | { type: 'ASSIGN_TROOPS'; armyId: string; troops: number }
  | { type: 'SET_ARMY_TARGET'; armyId: string; targetNodeId: string | null }
  | { type: 'SET_UNIT_COMPOSITION'; armyId: string; composition: Record<string, number> }
  | { type: 'SELECT_ARMY'; armyId: string | null }
  | { type: 'START_TRAINING'; armyId: string }
  | { type: 'RESOLVE_ENCOUNTER'; tactics: string[] }
  | { type: 'RETREAT_FROM_ENCOUNTER' }
  | { type: 'SEND_REINFORCEMENT'; targetCityId: string; armyId: string; path: string[] }
  // 都城系統
  | { type: 'OPEN_CAPITAL_PANEL'; tab?: 'court' | 'army' | 'academy' | 'bureau' | 'policy' | 'royal' | 'jifu' }
  | { type: 'CLOSE_CAPITAL_PANEL' }
  | { type: 'SET_CAPITAL_TAB'; tab: 'court' | 'army' | 'academy' | 'bureau' | 'policy' | 'royal' | 'jifu' }
  // 宗府系統
  | { type: 'SEARCH_CONSORT'; factionId: string }
  | { type: 'MARRY_CONSORT'; factionId: string }
  | { type: 'DISMISS_CONSORT'; factionId: string; consortId: string }
  | { type: 'SET_HEIR'; factionId: string; childId: string }
  | { type: 'SET_CORVEE_RATE'; cityId: string; rate: number }
  // 學府系統
  | { type: 'RECRUIT_VISITOR'; visitorId: string }
  | { type: 'DISMISS_VISITOR'; visitorId: string }
  | { type: 'EXPEL_IDLE_TALENT'; factionId: string; talentId: string }
  | { type: 'GENERATE_VISITORS' }
  // 拓荒系統
  | { type: 'CONNECT_VILLAGE'; villageId: string; cityId: string }
  | { type: 'UPGRADE_VILLAGE'; villageId: string }
  // 新手教學系統
  | { type: 'SET_TUTORIAL_ENABLED'; enabled: boolean }
  | { type: 'SET_TUTORIAL_STEP'; step: number }
  | { type: 'TOGGLE_TUTORIAL_VISIBLE' }
  | { type: 'TRIGGER_PASSIVE_TUTORIAL'; triggerType: string }
  | { type: 'SET_TUTORIAL_MODE'; mode: 'menu' | 'guided' }
  | { type: 'START_GUIDED_TUTORIAL'; tutorialType: TutorialId }
  | { type: 'ADVANCE_TUTORIAL'; tutorialType: TutorialId; step: number }
  | { type: 'DISMISS_TUTORIAL_CONTEXT' }
  // 攻城/守城通知
  | { type: 'CONFIRM_SIEGE'; battleId: string; mode?: 'blockade' | 'storm' }
  | { type: 'SET_SIEGE_MODE'; battleId: string; mode: 'blockade' | 'storm' }
  | { type: 'DISMISS_SIEGE_NOTIFICATION' }
  | { type: 'CONFIRM_AMBUSH'; battleId: string }
  | { type: 'DISMISS_AMBUSH_NOTIFICATION' }
  | { type: 'DISMISS_DEFENSE_NOTIFICATION' }
  | { type: 'DISMISS_ENCOUNTER_RESULT_NOTIFICATION' }
  | { type: 'DISMISS_SIEGE_RESULT_NOTIFICATION' }
  | { type: 'DISMISS_ARMY_ARRIVAL_NOTIFICATION' }
  | { type: 'DISMISS_DIPLOMACY_NOTIFICATION' }
  | { type: 'DISMISS_MINISTER_DEATH_NOTIFICATION' }
  | { type: 'DISMISS_ROYAL_BIRTH_NOTIFICATION' }
  | { type: 'DISMISS_RESTORATION_REBELLION_NOTIFICATION' }
  | { type: 'DISMISS_VICTORY_NOTIFICATION' }
  | { type: 'DISMISS_CODEX_NOTIFICATION' }
  | { type: 'USE_SIEGE_TACTIC'; battleId: string; tactic: string }
  | { type: 'USE_DEFENSE_TACTIC'; battleId: string; tactic: string }
  | { type: 'DEPLOY_ARMY'; armyId: string; cityId: string }
  | { type: 'CANCEL_MARCH'; armyId: string }
  // 借道外交
  | { type: 'REQUEST_PASSAGE'; targetFactionId: string; food: number; ministerId?: string }
  | { type: 'WITHDRAW_PASSAGE'; targetFactionId: string; ministerId?: string; factionId?: string }
  // 存檔/讀檔
  | { type: 'SET_PLAYER'; nickname: string }
  | { type: 'MERGE_ACCOUNT_CODEX'; progress: AccountCodexProgress }
  | { type: 'SUMMON_CODEX_SPIRIT'; entryId: string }
  | { type: 'SET_ERA'; era: string }
  | { type: 'LOAD_GAME'; savedState: GameState }
  | { type: 'RETURN_TO_MENU' }
  | { type: 'SET_GAME_SPEED'; speed: number }
  // 城池穩定度系統
  | { type: 'PACIFY_CITY'; cityId: string }  // 安安撫（消耗3000糧草+10%穩定度）
  | { type: 'SUPPRESS_CITY'; cityId: string; armyId: string }  // 鎮撫（消耗500兵馬+10%穩定度）
  // 政策律令系統
  | { type: 'START_POLICY'; policyId: string; ministerId: string; factionId?: string }

export function normalizeLoadedGame(savedState: GameState): GameState {
  const loadedClockMs = gameClockMs(savedState);
  const eraConfig = getEraConfig(savedState.era);
  const eraFactions = eraConfig.factions;
  const cities = { ...savedState.cities };
  // 於補入地圖擴充城池前保留原存檔節點，遷都中的政權應優先沿用這些實際持有城市。
  const legacyCityIds = new Set(Object.keys(cities));
  const factions = { ...savedState.factions };
  const savedRoads = { ...(savedState.roads || {}) };
  const farms = Object.fromEntries(Object.entries(savedState.farms || {}).map(([farmId, farm]) => [farmId, {
    ...farm,
    // 舊存檔沒有明確工程種類時，僅將低產出、尚未完成的一級農田視為新建工程。
    isNewFarm: farm.isNewFarm ?? Boolean(
      farm.isUpgrading
      && (farm.buildProgress ?? 0) < 100
      && farm.level === 1
      && farm.production === GAME_CONSTANTS.FARM_NEW_PRODUCTION,
    ),
  }]));

  // 地圖擴充後，舊存檔不會自帶新節點。僅補入缺失的原始歸屬城池，
  // 不覆寫玩家既有城市、人口、建設或佔領成果。
  for (const [factionId, config] of Object.entries(eraFactions)) {
    if (!factions[factionId]) continue;
    const totalPopulation = parseFloat(config.population.replace('萬', '')) * 10000;
    const nonCapitalCount = Math.max(1, config.cities.length - 1);
    for (const cityId of config.cities) {
      if (cities[cityId]) continue;
      const node = MAP_NODES[cityId];
      if (!node) continue;
      const isCapital = cityId === (eraConfig.capitalNodeIds[factionId] || config.capital);
      const level = isCapital ? GAME_CONSTANTS.CAPITAL_DEFAULT_LEVEL : 1;
      const maxDurability = GAME_CONSTANTS.CITY_BASE_DURABILITY * (1 + (level - 1) * GAME_CONSTANTS.CITY_DURABILITY_PER_LEVEL);
      const basePopulation = isCapital ? totalPopulation * 0.4 : totalPopulation * 0.6 / nonCapitalCount;
      cities[cityId] = {
        id: cityId,
        nodeId: cityId,
        factionId,
        name: node.name,
        level,
        durability: maxDurability,
        maxDurability,
        isCapital,
        garrisonTroops: level * 500,
        population: Math.floor(basePopulation * (eraConfig.cityPopulationMultiplier ?? 1.15)),
        populationBaseline: Math.floor(basePopulation * (eraConfig.cityPopulationMultiplier ?? 1.15)),
        corveeRate: 15,
        stability: 100,
      };
    }
  }
  for (const city of Object.values(cities)) {
    const populationBaseline = city.populationBaseline
      ?? getEraCityPopulationBaseline(eraConfig.id, city.id)
      ?? Math.max(1000, Math.min(Math.floor(city.population), 200000));
    // 舊版在部分存檔中只留下 isUpgrading，卻沒有工程進度或新城標記，導致
    // 月度結算的 `buildProgress !== undefined` 條件永遠跳過該工程。自訂城 ID
    // 是唯一可靠的歷史辨識線索，於載入時安全還原為可續算的新城工程。
    const isLegacyCustomCityConstruction = Boolean(
      city.isUpgrading
      && !city.isNewCity
      && !city.constructionType
      && city.id.startsWith('city-custom-'),
    );
    const isNewCityConstruction = Boolean(city.isNewCity || city.constructionType === 'new-city' || isLegacyCustomCityConstruction);
    const isConstructionInProgress = Boolean(city.isUpgrading || city.buildProgress !== undefined);
    cities[city.id] = {
      ...city,
      populationBaseline,
      population: Math.min(Math.floor(city.population), populationBaseline + CITY_POPULATION_GROWTH_CAP),
      isNewCity: isNewCityConstruction ? true : city.isNewCity,
      constructionType: isNewCityConstruction ? 'new-city' : city.constructionType,
      buildProgress: isConstructionInProgress
        ? Math.max(0, Math.min(100, city.buildProgress ?? 0))
        : city.buildProgress,
    };
  }
  // 預設地圖道路必須由 shared/gameData.ts 的 ROADS 作為唯一權威來源。
  // 舊版的「只補新路」策略會保留已被插入城池取代的直連道路，並與補入的
  // 新道路重複。每次讀檔均重建預設道路網，保留相同連線的建設進度；玩家額外
  // 闢建、且不是預設道路的連線則維持不動。
  const pairKey = (from: string, to: string) => [from, to].sort().join('::');
  const canonicalPairs = new Set(ROADS.map(([from, to]) => pairKey(from, to)));
  const roads: Record<string, RoadState> = {};
  for (const [roadId, road] of Object.entries(savedRoads)) {
    const isLegacyBaseRoad = /^road-\d+$/.test(roadId) || roadId.startsWith('road-expansion-');
    const replacesCanonicalRoad = canonicalPairs.has(pairKey(road.from, road.to));
    if (!isLegacyBaseRoad && !replacesCanonicalRoad) {
      roads[roadId] = { ...road, isPlayerBuilt: road.isPlayerBuilt ?? true };
    }
  }
  for (let index = 0; index < ROADS.length; index += 1) {
    const [from, to] = ROADS[index];
    const legacyRoad = Object.values(savedRoads).find((road) => pairKey(road.from, road.to) === pairKey(from, to));
    const fromCity = cities[from];
    const toCity = cities[to];
    const roadId = `road-${index}`;
    roads[roadId] = {
      id: roadId,
      from,
      to,
      factionId: fromCity?.factionId === toCity?.factionId
        ? (fromCity?.factionId || '')
        : (fromCity?.factionId || toCity?.factionId || ''),
      isBuilt: legacyRoad?.isBuilt ?? true,
      buildProgress: legacyRoad?.buildProgress ?? 100,
    };
  }
  const armies = Object.fromEntries(Object.entries(savedState.armies || {}).map(([armyId, army]) => {
    const composition = { ...(army.unitComposition || {}) };
    const compositionTotal = Object.values(composition).reduce((sum, value) => sum + Math.max(0, value || 0), 0);
    // 舊檔可能在戰後保留了原編制，但目前兵力已降低；以原編制總數做為回補目標。
    const targetTroops = Math.max(army.troops || 0, army.targetTroops || 0, compositionTotal);
    const targetComposition = Object.keys(army.targetComposition || {}).length > 0
      ? { ...army.targetComposition }
      : composition;
    const cooldownUntil = migrateLegacyDeadline(army.cooldownUntil, loadedClockMs);
    return [armyId, { ...army, unitComposition: composition, targetTroops, targetComposition, cooldownUntil }];
  }));
  // 舊檔的無職位 minister 保留原角色，朝堂 UI 會將其視為禮賢館人才，避免改寫既有存檔語意。
  const courtTalents = Object.fromEntries(Object.entries(savedState.courtTalents || {}).map(([factionId, assignments]) => [
    factionId,
    assignments || [],
  ]));

  for (const [factionId, faction] of Object.entries(factions)) {
    const ownedCities = Object.values(cities).filter((city) => city.factionId === factionId);
    const legacyOwnedCities = ownedCities.filter((city) => legacyCityIds.has(city.id));
    const validCapital = cities[faction.capital]?.factionId === factionId
      ? faction.capital
      : (
        legacyOwnedCities.find((city) => city.isCapital)?.id
        || legacyOwnedCities[0]?.id
        || ownedCities.find((city) => city.isCapital)?.id
        || ownedCities[0]?.id
        || ''
      );
    const warStats = { ...(faction.warStats || {}) };
    const warHistory = { ...(faction.warHistory || {}) };
    // 宗府機制更新前的存檔可能沒有 royalFamily；以完整安全預設補齊，保留既有妃嬪、子嗣與待迎娶佳人。
    const royalFamily = faction.royalFamily || { consorts: [], children: [], monthsSinceLastSearch: 1 };
    // 蕭恩開在天命青龍為既定男性子嗣、在決戰丹江亦為男性君主。
    // 修補較早版本錯置的性別資料，並移除由該錯置產生的同性妃嬪／待迎娶候選。
    const isXiaoEnKai = factionId === 'xiao' && faction.ruler === '蕭恩開';
    const rulerGender = isXiaoEnKai
      ? 'male'
      : (faction.rulerGender ?? eraConfig.factions[factionId]?.rulerGender ?? 'male');
    const expectedConsortGender = rulerGender === 'male' ? 'female' : 'male';
    const compatibleConsorts = (royalFamily.consorts || []).filter((consort) => consort?.gender === expectedConsortGender);
    const pendingConsort = royalFamily.pendingConsort?.gender === expectedConsortGender
      ? royalFamily.pendingConsort
      : undefined;
    for (const opponentId of faction.atWarWith || []) {
      const current = warStats[opponentId] || {};
      warStats[opponentId] = {
        consecutiveAttackFailures: current.consecutiveAttackFailures || 0,
        citiesLostInWar: current.citiesLostInWar || 0,
        totalTroopsLost: current.totalTroopsLost || 0,
        initialTroops: current.initialTroops || faction.troops || 0,
      };
      // 更新前已在進行中的戰事視為第一場，避免載入舊存檔後錯用後續戰爭規則。
      warHistory[opponentId] = Math.max(1, warHistory[opponentId] || 0);
    }
    for (const city of ownedCities) {
      if (city.isCapital !== (city.id === validCapital)) cities[city.id] = { ...city, isCapital: city.id === validCapital };
    }
    factions[factionId] = {
      ...faction,
      rulerGender,
      cities: ownedCities.map((city) => city.id),
      capital: validCapital,
      allies: faction.allies || [],
      atWarWith: faction.atWarWith || [],
      relations: faction.relations || {},
      warStats,
      warHistory,
      peaceCooldownUntil: Object.fromEntries(Object.entries(faction.peaceCooldownUntil || {}).map(([id, until]) => [id, migrateLegacyDeadline(until, loadedClockMs) ?? 0])),
      nationalPower: faction.nationalPower || 0,
      vassalOf: faction.vassalOf && factions[faction.vassalOf] ? faction.vassalOf : undefined,
      vassals: [],
      aiDevelopment: {
        cityUpgradesCompleted: faction.aiDevelopment?.cityUpgradesCompleted || 0,
        farmInvestmentsCompleted: faction.aiDevelopment?.farmInvestmentsCompleted || 0,
        upgradedCityIds: Array.from(new Set(faction.aiDevelopment?.upgradedCityIds || [])),
      },
      royalFamily: {
        ...royalFamily,
        consorts: compatibleConsorts,
        children: royalFamily.children || [],
        monthsSinceLastSearch: royalFamily.monthsSinceLastSearch ?? 1,
        pendingConsort,
      },
    };
  }

  const recruitedTalents = Object.fromEntries(Object.entries(savedState.recruitedTalents || {}).map(([talentId, talent]) => [talentId, {
    ...talent,
    abilities: talent.abilities || generateTalentAbilities(talent.attrs || [], talent.strategy || 1),
  }])) as Record<string, RecruitedTalent>;
  const battles = Object.fromEntries(Object.entries(savedState.battles || {}).map(([battleId, battle]) => [battleId, {
    ...battle,
    tactics: Array.from(new Set((battle.tactics || []).map((tactic) => ({ 沖城: '衝城', 斷糧: '搶糧' } as Record<string, string>)[tactic] || tactic))),
    appliedSiegeTactics: Array.from(new Set((battle.tactics || []).map((tactic) => ({ 沖城: '衝城', 斷糧: '搶糧' } as Record<string, string>)[tactic] || tactic))),
    defenseTactics: Array.from(new Set((battle.defenseTactics || []).map((tactic) => ({ 衝城: '壘石', 勸降: '民兵', 火攻: '人和', 募兵: '民兵', 水淹: '火油', 離間: '人和' } as Record<string, string>)[tactic] || tactic))),
  }]));
  const characterCodex = { ...(savedState.characterCodex || {}) };
  const playerTalentIds = new Set((savedState.playerFactionId ? courtTalents[savedState.playerFactionId] : [])?.map((talent) => talent.talentId) || []);
  for (const talentId of ['t-jiang-yi', 't-wei-ying', 't-li-zhong-ge', 't-bai-jing-yi']) {
    if (playerTalentIds.has(talentId) && !characterCodex[talentId]) characterCodex[talentId] = { unlockedAt: Date.now(), stories: {} };
  }
  return migrateEconomy(recalculateHegemonyState({
    ...savedState,
    era: eraConfig.id,
    timelineRevision: Math.max(0, Math.floor((savedState as any).timelineRevision || 0)),
    timelineEventSequence: Math.max(0, Math.floor((savedState as any).timelineEventSequence || 0)),
    guestOfficerSlots: Math.max(0, Math.min(MAX_GUEST_OFFICER_SLOTS, Math.floor((savedState as any).guestOfficerSlots || 0))),
    processedEventIds: Array.from(new Set(((savedState as any).processedEventIds || []).filter(Boolean))).slice(-100) as string[],
    pendingEventCheckpoint: (savedState as any).pendingEventCheckpoint ?? null,
    cities,
    roads,
    farms,
    factions,
    armies,
    battles,
    defeatedFactions: savedState.defeatedFactions || {},
    courtTalents,
    recruitedTalents,
    talentAssignments: savedState.talentAssignments || {},
    passagePermissions: savedState.passagePermissions || {},
    passageEstablishedAt: Object.fromEntries(Object.entries(savedState.passageEstablishedAt || {}).map(([key, at]) => [key, migrateLegacyTimestamp(at, loadedClockMs) ?? 0])),
    pendingMinisterDeathNotification: savedState.pendingMinisterDeathNotification,
    pendingRoyalBirthNotification: savedState.pendingRoyalBirthNotification,
    pendingRestorationRebellionNotification: savedState.pendingRestorationRebellionNotification,
    pendingVictoryNotification: savedState.pendingVictoryNotification,
    characterCodex,
    summonedSpirits: savedState.summonedSpirits || {},
    pendingCodexNotification: savedState.pendingCodexNotification,
    pendingCodexNotifications: savedState.pendingCodexNotifications || [],
    pendingAllianceWarNotification: savedState.pendingAllianceWarNotification,
    allianceDefenseCommitments: savedState.allianceDefenseCommitments || {},
    hegemonyState: savedState.hegemonyState || { hegemonId: null, rankLeaderId: null, playerEligible: false, eligibilityNotified: false },
    pendingHegemonChangeNotification: savedState.pendingHegemonChangeNotification,
    pendingHegemonTakeoverNotification: savedState.pendingHegemonTakeoverNotification,
    pendingHegemonyProclamationNotification: savedState.pendingHegemonyProclamationNotification,
    pendingMediationNotification: savedState.pendingMediationNotification,
    pendingVassalBreakawayNotification: savedState.pendingVassalBreakawayNotification,
    pendingVassalCallToArmsNotification: savedState.pendingVassalCallToArmsNotification,
    capitalPanelTab: savedState.capitalPanelTab || 'court',
    tutorialEnabled: savedState.tutorialEnabled || false,
    tutorialStep: savedState.tutorialStep || 0,
    tutorialVisible: savedState.tutorialVisible || false,
    tutorialMode: savedState.tutorialMode || 'menu',
    passiveTutorialTriggered: savedState.passiveTutorialTriggered || {},
    activeTutorial: savedState.activeTutorial || null,
    tutorialProgress: savedState.tutorialProgress || {},
    tutorialCompleted: Array.from(new Set(savedState.tutorialCompleted || [])),
    tutorialContextPrompt: savedState.tutorialContextPrompt,
  }, false));
}

/** 舊存檔升級至按月經濟：城級與農田補足到能承載現有人口，其餘數值不變。 */
function migrateEconomy(state: GameState): GameState {
  if ((state.economyVersion || 0) >= 2) return state;
  const cities = { ...state.cities };
  const farms = { ...state.farms };
  for (const city of Object.values(cities)) {
    if (!Number.isFinite(city.level) || !Number.isFinite(city.population)) continue;
    const level = Math.max(city.level, Math.min(GAME_CONSTANTS.MAX_CITY_LEVEL, levelForPopulation(city.population)));
    const maxDurability = GAME_CONSTANTS.CITY_BASE_DURABILITY * (1 + (level - 1) * GAME_CONSTANTS.CITY_DURABILITY_PER_LEVEL);
    cities[city.id] = level === city.level ? city : { ...city, level, maxDurability, durability: Math.min(maxDurability, city.durability + (maxDurability - city.maxDurability)) };
    const cityFarms = Object.values(farms).filter((farm) => farm.nodeId === city.nodeId);
    const have = cityFarms.reduce((sum, farm) => sum + farm.production, 0);
    const need = city.population / ECONOMY.START_FILL / ECONOMY.PEOPLE_PER_FOOD - GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION;
    if (have >= need) continue;
    const node = MAP_NODES[city.nodeId];
    const cx = city.x ?? node?.x ?? 0;
    const cy = city.y ?? node?.y ?? 0;
    planInitialFarms((need - have + GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION) * ECONOMY.PEOPLE_PER_FOOD * ECONOMY.START_FILL, level).forEach((farmLevel, index) => {
      const farmId = `farm-${city.nodeId}-migrated-${index}`;
      const angle = (-45 + (cityFarms.length + index) * 60) * (Math.PI / 180);
      farms[farmId] = {
        id: farmId,
        nodeId: city.nodeId,
        factionId: city.factionId,
        level: farmLevel,
        production: GAME_CONSTANTS.FARM_BASE_PRODUCTION * 2 ** (farmLevel - 1),
        x: cx + Math.cos(angle) * 22,
        y: cy + Math.sin(angle) * 22,
      };
    });
  }
  return { ...state, cities, farms, economyVersion: 2 };
}

/**
 * 依照當前盤面重算國力與唯一霸主。各項原始數字先以全體最高值標準化，
 * 再以有效城池數量 35%、總人口 25%、剩餘糧食 20%、中央軍兵馬 10%、政策完整度 10% 合成 0–100 分數。
 * AI 國力第一即自動成立霸主；玩家國力第一僅取得稱霸資格，必須主動詔告天下或於稷府僭越。
 */
function removeDefeatedFactionReferences(state: GameState, defeatedFactionId: string, originalCapitalId: string, defeatedByFactionId: string): GameState {
  const cities = state.cities;
  const cleanRelationMap = (relations: Record<string, number>) => Object.fromEntries(
    Object.entries(relations || {}).filter(([factionId]) => factionId !== defeatedFactionId),
  );
  const factions = Object.fromEntries(Object.entries(state.factions).map(([factionId, faction]) => {
    if (factionId === defeatedFactionId) {
      return [factionId, {
        ...faction,
        cities: [], capital: '', food: 0, troops: 0, allies: [], atWarWith: [], relations: {},
        vassalOf: undefined, vassals: [], nationalPower: 0, warStats: {}, warHistory: {}, peaceCooldownUntil: {},
      }];
    }
    return [factionId, {
      ...faction,
      allies: faction.allies.filter((id) => id !== defeatedFactionId),
      atWarWith: faction.atWarWith.filter((id) => id !== defeatedFactionId),
      relations: cleanRelationMap(faction.relations),
      vassalOf: faction.vassalOf === defeatedFactionId ? undefined : faction.vassalOf,
      vassals: (faction.vassals || []).filter((id) => id !== defeatedFactionId),
      warStats: Object.fromEntries(Object.entries(faction.warStats || {}).filter(([id]) => id !== defeatedFactionId)),
      warHistory: Object.fromEntries(Object.entries(faction.warHistory || {}).filter(([id]) => id !== defeatedFactionId)),
      peaceCooldownUntil: Object.fromEntries(Object.entries(faction.peaceCooldownUntil || {}).filter(([id]) => id !== defeatedFactionId)),
    }];
  })) as Record<string, FactionState>;
  const nextOwner = (nodeId: string) => cities[nodeId]?.factionId || defeatedByFactionId;
  const monthIndex = state.gameYear * 12 + state.gameMonth;
  const defeatedFactions = {
    ...(state.defeatedFactions || {}),
    [defeatedFactionId]: { factionId: defeatedFactionId, originalCapitalId, defeatedAtMonthIndex: monthIndex, defeatedByFactionId },
  };
  return {
    ...state,
    factions,
    defeatedFactions,
    diplomacyActions: Object.fromEntries(Object.entries(state.diplomacyActions).filter(([, action]) => action.fromFaction !== defeatedFactionId && action.toFaction !== defeatedFactionId)),
    battles: Object.fromEntries(Object.entries(state.battles).filter(([, battle]) => battle.attackerFaction !== defeatedFactionId && battle.defenderFaction !== defeatedFactionId)),
    armies: Object.fromEntries(Object.entries(state.armies).filter(([, army]) => army.factionId !== defeatedFactionId)),
    courtTalents: { ...state.courtTalents, [defeatedFactionId]: [] },
    recruitedTalents: Object.fromEntries(Object.entries(state.recruitedTalents).filter(([, talent]) => talent.faction !== defeatedFactionId)),
    academyVisitors: state.academyVisitors.filter((talent) => talent.faction !== defeatedFactionId),
    activePolicies: Object.fromEntries(Object.entries(state.activePolicies).filter(([, policy]) => policy.factionId !== defeatedFactionId)),
    completedPolicies: { ...state.completedPolicies, [defeatedFactionId]: [] },
    passes: Object.fromEntries(Object.entries(state.passes).map(([passId, pass]) => [passId, pass.factionId === defeatedFactionId ? { ...pass, factionId: nextOwner(pass.from), stationedArmyId: undefined, garrison: 0 } : pass])),
    roads: Object.fromEntries(Object.entries(state.roads).map(([roadId, road]) => [roadId, road.factionId === defeatedFactionId ? { ...road, factionId: nextOwner(road.from) } : road])),
    farms: Object.fromEntries(Object.entries(state.farms).map(([farmId, farm]) => [farmId, farm.factionId === defeatedFactionId ? { ...farm, factionId: nextOwner(farm.nodeId) } : farm])),
    passagePermissions: Object.fromEntries(Object.entries(state.passagePermissions).filter(([factionId]) => factionId !== defeatedFactionId).map(([factionId, permissions]) => [factionId, permissions.filter((id) => id !== defeatedFactionId)])),
    passageEstablishedAt: Object.fromEntries(Object.entries(state.passageEstablishedAt || {}).filter(([key]) => !key.split(':').includes(defeatedFactionId))),
    allianceDefenseCommitments: Object.fromEntries(Object.entries(state.allianceDefenseCommitments || {}).filter(([factionId]) => factionId !== defeatedFactionId).map(([factionId, allies]) => [factionId, allies.filter((id) => id !== defeatedFactionId)])),
    selectedFactionCapital: state.selectedFactionCapital === originalCapitalId ? null : state.selectedFactionCapital,
  };
}

function processRestorationRebellions(state: GameState): GameState {
  const playerFactionId = state.playerFactionId;
  if (!playerFactionId || !state.defeatedFactions || Object.keys(state.defeatedFactions).length === 0) return state;
  const monthIndex = state.gameYear * 12 + state.gameMonth;
  let nextState = state;

  for (const record of Object.values(state.defeatedFactions)) {
    const elapsedMonths = monthIndex - record.defeatedAtMonthIndex;
    if (elapsedMonths > 6) {
      const { [record.factionId]: _expired, ...remainingRecords } = nextState.defeatedFactions || {};
      nextState = { ...nextState, defeatedFactions: remainingRecords };
      continue;
    }
    if (elapsedMonths < 1 || record.defeatedByFactionId !== playerFactionId) continue;
    const chance = elapsedMonths <= 3 ? 0.15 + Math.random() * 0.10 : 0.10 + Math.random() * 0.05;
    if (Math.random() >= chance) continue;

    const capitalCity = nextState.cities[record.originalCapitalId];
    if (!capitalCity || capitalCity.factionId !== playerFactionId) continue;
    const adjacentCity = Object.values(nextState.roads)
      .filter((road) => road.from === capitalCity.id || road.to === capitalCity.id)
      .map((road) => nextState.cities[road.from === capitalCity.id ? road.to : road.from])
      .find((city) => city && city.factionId === playerFactionId && city.id !== capitalCity.id);
    const defeatedFaction = nextState.factions[record.factionId];
    const playerFaction = nextState.factions[playerFactionId];
    if (!adjacentCity || !defeatedFaction || !playerFaction) continue;

    const restoredCapital = {
      ...capitalCity,
      factionId: record.factionId,
      isCapital: true,
      durability: capitalCity.maxDurability,
      garrisonTroops: Math.max(500, capitalCity.level * 500),
      stability: 35,
      isConquered: true,
    };
    const restoredAdjacentCity = {
      ...adjacentCity,
      factionId: record.factionId,
      isCapital: false,
      durability: adjacentCity.maxDurability,
      garrisonTroops: Math.max(500, adjacentCity.level * 500),
      stability: 35,
      isConquered: true,
    };
    const restoredTroops = restoredCapital.garrisonTroops + restoredAdjacentCity.garrisonTroops;
    const { [record.factionId]: _restored, ...remainingRecords } = nextState.defeatedFactions || {};
    nextState = {
      ...nextState,
      defeatedFactions: remainingRecords,
      cities: {
        ...nextState.cities,
        [restoredCapital.id]: restoredCapital,
        [restoredAdjacentCity.id]: restoredAdjacentCity,
      },
      factions: {
        ...nextState.factions,
        [record.factionId]: {
          ...defeatedFaction,
          capital: restoredCapital.id,
          cities: [restoredCapital.id, restoredAdjacentCity.id],
          food: 5000,
          troops: restoredTroops,
          allies: [],
          atWarWith: [playerFactionId],
          relations: { ...defeatedFaction.relations, [playerFactionId]: -100 },
          vassalOf: undefined,
          vassals: [],
          warStats: {},
          warHistory: { [playerFactionId]: 1 },
          peaceCooldownUntil: {},
        },
        [playerFactionId]: {
          ...playerFaction,
          allies: playerFaction.allies.filter((id) => id !== record.factionId),
          atWarWith: Array.from(new Set([...playerFaction.atWarWith, record.factionId])),
          relations: { ...playerFaction.relations, [record.factionId]: -100 },
          warStats: { ...playerFaction.warStats, [record.factionId]: { consecutiveAttackFailures: 0, citiesLostInWar: 2, initialTroops: playerFaction.troops, totalTroopsLost: 0 } },
          warHistory: { ...playerFaction.warHistory, [record.factionId]: Math.max(1, (playerFaction.warHistory?.[record.factionId] || 0) + 1) },
        },
      },
      phase: 'paused',
      pendingRestorationRebellionNotification: {
        factionId: record.factionId,
        factionName: defeatedFaction.name,
        capitalName: restoredCapital.name,
        adjacentCityName: restoredAdjacentCity.name,
      },
      logs: [...nextState.logs.slice(-50), {
        id: `restoration-${record.factionId}-${monthIndex}`,
        text: `${defeatedFaction.name}於${restoredCapital.name}發起復國暴動，並奪回${restoredAdjacentCity.name}，已向我國宣戰！`,
        time: Date.now(),
        type: 'war',
      }],
    };
  }
  return nextState;
}

/**
 * 終局條件只計算尚有城市且未被標記滅亡的在場政權。皇道（全圖統一）優先於
 * 霸道（玩家為正式霸主且所有其餘在場政權為附庸），避免最後一國消滅時誤報霸道。
 */
export function evaluatePlayerVictory(state: GameState): GameState {
  const playerFactionId = state.playerFactionId;
  if (!playerFactionId || state.pendingVictoryNotification) return state;
  const activeFactions = Object.values(state.factions).filter((faction) => faction.cities.length > 0 && !state.defeatedFactions?.[faction.id]);
  if (!activeFactions.some((faction) => faction.id === playerFactionId)) return state;
  const otherFactions = activeFactions.filter((faction) => faction.id !== playerFactionId);
  const victory = otherFactions.length === 0
    ? { path: 'huang' as const, title: '皇道大成', message: '天下諸國盡歸一統，四海已無可與我國分庭抗禮之政權。' }
    : state.hegemonyState?.hegemonId === playerFactionId && otherFactions.every((faction) => faction.vassalOf === playerFactionId)
      ? { path: 'ba' as const, title: '霸道稱雄', message: '我國已為天下霸主，所有在場政權皆已臣服為附庸。' }
      : undefined;
  if (!victory) return state;
  return {
    ...state,
    phase: 'paused',
    pendingVictoryNotification: victory,
    pendingHegemonyProclamationNotification: undefined,
    pendingHegemonChangeNotification: undefined,
    pendingHegemonTakeoverNotification: undefined,
    pendingVassalBreakawayNotification: undefined,
    pendingVassalCallToArmsNotification: undefined,
    logs: [...state.logs.slice(-50), { id: `victory-${victory.path}-${Date.now()}`, text: `【${victory.title}】${victory.message}`, time: Date.now(), type: 'info' }],
  };
}

export function recalculateHegemonyState(state: GameState, notifyOnChange = true): GameState {
  const factionList = Object.values(state.factions).filter((faction) => {
    const isExplicitlyDefeated = Boolean(state.defeatedFactions?.[faction.id]);
    const isExplicitlyZeroCity = Array.isArray(faction.cities) && faction.cities.length === 0 && !faction.capital;
    return !isExplicitlyDefeated && !isExplicitlyZeroCity;
  });
  if (factionList.length === 0) return state;

  const policyCount = Math.max(1, Object.values(POLICY_TREES).flat().length);
  const rawMetrics = factionList.map((faction) => {
    const centralTroops = Object.values(state.armies || {})
      .filter((army) => army.factionId === faction.id)
      .reduce((sum, army) => sum + Math.max(0, army.troops || 0), 0);
    const population = Object.values(state.cities || {})
      .filter((city) => city.factionId === faction.id)
      .reduce((sum, city) => sum + Math.max(0, city.population || 0), 0);
    const cityCount = Object.values(state.cities || {})
      .filter((city) => city.factionId === faction.id)
      .length;
    const policyProgress = Math.min(policyCount, (state.completedPolicies?.[faction.id] || []).length);
    return { id: faction.id, cityCount, centralTroops, population, food: Math.max(0, faction.food || 0), policyProgress };
  });

  const maxCities = Math.max(1, ...rawMetrics.map((metric) => metric.cityCount));
  const maxTroops = Math.max(1, ...rawMetrics.map((metric) => metric.centralTroops));
  const maxPopulation = Math.max(1, ...rawMetrics.map((metric) => metric.population));
  const maxFood = Math.max(1, ...rawMetrics.map((metric) => metric.food));
  const scoreByFaction = Object.fromEntries(rawMetrics.map((metric) => [metric.id,
    Number((
      (metric.cityCount / maxCities) * 35
      + (metric.population / maxPopulation) * 25
      + (metric.food / maxFood) * 20
      + (metric.centralTroops / maxTroops) * 10
      + (metric.policyProgress / policyCount) * 10
    ).toFixed(2)),
  ])) as Record<string, number>;

  const previousHegemonId = state.hegemonyState?.hegemonId && factionList.some((faction) => faction.id === state.hegemonyState!.hegemonId)
    ? state.hegemonyState.hegemonId
    : null;
  let rankLeaderId = factionList[0].id;
  for (const faction of factionList) {
    if ((scoreByFaction[faction.id] || 0) > (scoreByFaction[rankLeaderId] || 0)) rankLeaderId = faction.id;
  }
  // 同分時現任霸主或既有排名第一保留，避免月度結算無意義地跳換排名。
  if (previousHegemonId && (scoreByFaction[previousHegemonId] || 0) === (scoreByFaction[rankLeaderId] || 0)) rankLeaderId = previousHegemonId;

  const playerEligible = Boolean(state.playerFactionId && rankLeaderId === state.playerFactionId);
  const playerIsFormalHegemon = previousHegemonId === state.playerFactionId;
  // AI 的國力第一即自動成立；玩家第一時，若尚未詔告，只維持現任AI霸主或無霸主狀態。
  const hegemonId = rankLeaderId !== state.playerFactionId
    ? rankLeaderId
    : (playerIsFormalHegemon ? state.playerFactionId : previousHegemonId);

  const hegemonChanged = Boolean(previousHegemonId && previousHegemonId !== hegemonId);
  const breakaways: { factionId: string; formerHegemonId: string; reason: 'outgrew' | 'hegemonLost' }[] = [];
  const factions = Object.fromEntries(Object.values(state.factions).map((faction) => {
    if (!factionList.some((activeFaction) => activeFaction.id === faction.id)) {
      return [faction.id, { ...faction, nationalPower: 0, vassalOf: undefined, vassals: [] }];
    }
    let vassalOf = faction.vassalOf && state.factions[faction.vassalOf] ? faction.vassalOf : undefined;
    if (vassalOf && !factionList.some((activeFaction) => activeFaction.id === vassalOf)) vassalOf = undefined;
    if (vassalOf && (vassalOf === faction.id || (hegemonChanged && vassalOf === previousHegemonId))) {
      breakaways.push({ factionId: faction.id, formerHegemonId: vassalOf, reason: 'hegemonLost' });
      vassalOf = undefined;
    } else if (vassalOf && (scoreByFaction[faction.id] || 0) > (scoreByFaction[vassalOf] || 0)) {
      breakaways.push({ factionId: faction.id, formerHegemonId: vassalOf, reason: 'outgrew' });
      vassalOf = undefined;
    }
    return [faction.id, { ...faction, nationalPower: scoreByFaction[faction.id], vassalOf, vassals: [] }];
  })) as Record<string, FactionState>;
  for (const faction of Object.values(factions)) {
    if (faction.vassalOf && factions[faction.vassalOf]) factions[faction.vassalOf].vassals!.push(faction.id);
  }

  const playerBreakaway = breakaways.find((event) => event.factionId === state.playerFactionId);
  const baseState: GameState = {
    ...state,
    factions,
    hegemonyState: {
      hegemonId,
      rankLeaderId,
      playerEligible,
      eligibilityNotified: playerEligible ? (state.hegemonyState?.eligibilityNotified || false) : false,
    },
  };
  // 首次出現正式霸主時補充邦屬功能講解；僅在會對玩家呈現國力變動的月度重算中觸發，
  // 避免玩家點選「僭越」前的資格檢核就提前彈出。
  const shouldShowHegemonyTutorial = Boolean(
    notifyOnChange
    && state.tutorialEnabled
    && !state.passiveTutorialTriggered?.hegemony
    && hegemonId
    && previousHegemonId !== hegemonId,
  );
  const withHegemonyTutorialPrompt = (nextState: GameState): GameState => {
    if (!shouldShowHegemonyTutorial) return nextState;
    return {
      ...nextState,
      tutorialContextPrompt: 'hegemony',
      tutorialVisible: true,
      passiveTutorialTriggered: { ...nextState.passiveTutorialTriggered, hegemony: true },
    };
  };
  if (!notifyOnChange) return baseState;

  // 玩家首次躍居國力第一時，暫停並請其決定是否立即詔告天下；拒絕後可在稷府僭越。
  if (playerEligible && !playerIsFormalHegemon && !state.hegemonyState?.eligibilityNotified) {
    return withHegemonyTutorialPrompt({
      ...baseState,
      phase: 'paused',
      hegemonyState: { ...baseState.hegemonyState!, eligibilityNotified: true },
      pendingHegemonyProclamationNotification: { candidateFactionId: state.playerFactionId!, currentHegemonId: previousHegemonId },
      logs: [...state.logs, {
        id: `hegemon-eligible-${Date.now()}`,
        text: `我國國力躍居天下第一，可詔告天下、僭越為霸。`,
        time: Date.now(),
        type: 'diplo',
      }],
    });
  }

  const playerMustDecideHegemonWar = Boolean(
    hegemonChanged
    && hegemonId
    && previousHegemonId
    && previousHegemonId === state.playerFactionId
    && hegemonId !== state.playerFactionId
    && !state.factions[previousHegemonId]?.atWarWith.includes(hegemonId)
    && Math.max(
      state.factions[previousHegemonId]?.peaceCooldownUntil?.[hegemonId] || 0,
      state.factions[hegemonId]?.peaceCooldownUntil?.[previousHegemonId] || 0,
    ) <= gameClockMs(state),
  );
  if (hegemonChanged && hegemonId) {
    return withHegemonyTutorialPrompt({
      ...baseState,
      phase: 'paused',
      pendingHegemonChangeNotification: playerMustDecideHegemonWar
        ? undefined
        : { newHegemonId: hegemonId, oldHegemonId: previousHegemonId },
      pendingHegemonTakeoverNotification: playerMustDecideHegemonWar && previousHegemonId
        ? { newHegemonId: hegemonId, oldHegemonId: previousHegemonId }
        : undefined,
      pendingVassalBreakawayNotification: playerBreakaway,
      logs: [...state.logs, {
        id: `hegemon-${Date.now()}`,
        text: playerMustDecideHegemonWar
          ? `天下國力變動，${factions[hegemonId].name} 取代我國成為新任霸主；是否立即宣戰由陛下裁決。`
          : `天下國力變動，${factions[hegemonId].name} 成為新任霸主。`,
        time: Date.now(),
        type: 'diplo',
      }],
    });
  }
  if (playerBreakaway) {
    return withHegemonyTutorialPrompt({
      ...baseState,
      phase: 'paused',
      pendingVassalBreakawayNotification: playerBreakaway,
      logs: [...state.logs, {
        id: `vassal-breakaway-${Date.now()}`,
        text: `${factions[playerBreakaway.factionId].name} 國力已足以自立，脫離 ${factions[playerBreakaway.formerHegemonId].name}。`,
        time: Date.now(),
        type: 'diplo',
      }],
    });
  }
  return evaluatePlayerVictory(withHegemonyTutorialPrompt(baseState));
}

/** 玩家只有在國力排名第一時才可將資格轉化為正式霸主；舊霸主的附庸不會自動歸屬新霸主。 */
function proclaimPlayerHegemony(state: GameState): GameState {
  const playerFactionId = state.playerFactionId;
  if (!playerFactionId || !state.factions[playerFactionId]) return state;

  const evaluated = recalculateHegemonyState(state, false);
  if (evaluated.hegemonyState?.rankLeaderId !== playerFactionId) return state;
  const oldHegemonId = evaluated.hegemonyState?.hegemonId || null;
  if (oldHegemonId === playerFactionId) {
    return { ...evaluated, phase: 'playing', pendingHegemonyProclamationNotification: undefined };
  }

  // 先在解除邦屬前取得交接當下的原附庸名單；唯有這些政權與舊霸主會被強制帶入戰爭。
  const oldHegemonVassals = oldHegemonId
    ? Object.values(evaluated.factions)
      .filter((faction) => faction.vassalOf === oldHegemonId)
      .map((faction) => faction.id)
    : [];
  const forcedWarFactionIds = [oldHegemonId, ...oldHegemonVassals]
    .filter((factionId): factionId is string => Boolean(factionId && factionId !== playerFactionId));
  const factions = Object.fromEntries(Object.values(evaluated.factions).map((faction) => [faction.id, {
    ...faction,
    vassalOf: oldHegemonId && faction.vassalOf === oldHegemonId ? undefined : faction.vassalOf,
    vassals: [],
  }])) as Record<string, FactionState>;
  for (const faction of Object.values(factions)) {
    if (faction.vassalOf && factions[faction.vassalOf]) factions[faction.vassalOf].vassals!.push(faction.id);
  }

  const shouldShowHegemonyTutorial = state.tutorialEnabled && !state.passiveTutorialTriggered?.hegemony;
  const proclaimedState: GameState = {
    ...evaluated,
    factions,
    phase: 'paused',
    hegemonyState: {
      ...evaluated.hegemonyState!,
      hegemonId: playerFactionId,
      rankLeaderId: playerFactionId,
      playerEligible: true,
      eligibilityNotified: true,
    },
    pendingHegemonyProclamationNotification: undefined,
    pendingHegemonChangeNotification: { newHegemonId: playerFactionId, oldHegemonId, forcedWarFactionIds },
    tutorialContextPrompt: shouldShowHegemonyTutorial ? 'hegemony' : evaluated.tutorialContextPrompt,
    tutorialVisible: shouldShowHegemonyTutorial ? true : evaluated.tutorialVisible,
    passiveTutorialTriggered: shouldShowHegemonyTutorial
      ? { ...evaluated.passiveTutorialTriggered, hegemony: true }
      : evaluated.passiveTutorialTriggered,
    logs: [...evaluated.logs, {
      id: `hegemon-proclaim-${Date.now()}`,
      text: `${factions[playerFactionId].name} 詔告天下，正式僭越為霸。`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
  // 僭越屬政權更替事件：舊霸主與其原附庸即刻向玩家開戰，忽略既有同盟與休戰期；
  // 已在戰爭中的政權由宣戰函式維持冪等，不會重複建立戰爭關係。
  return forcedWarFactionIds.reduce(
    (nextState, aggressorFactionId) => declareWar(nextState, aggressorFactionId, playerFactionId, undefined, {
      bypassPeaceCooldown: true,
      bypassAllianceRequirement: true,
      suppressPlayerNotification: true,
    }),
    proclaimedState,
  );
}

function reduceGameStateRules(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_GAME': {
      const newState = initGameForFaction(action.factionId, action.era || state.era);
      newState.characterCodex = mergeCharacterCodexProgress(newState.characterCodex, state.characterCodex);
      // 開啟教學的新局自動顯示任務選單；進度一律自本局重新開始。
      newState.tutorialEnabled = state.tutorialEnabled;
      newState.tutorialVisible = state.tutorialEnabled;
      newState.tutorialStep = 0;
      newState.tutorialMode = 'menu';
      newState.passiveTutorialTriggered = {};
      newState.activeTutorial = null;
      newState.tutorialProgress = {};
      newState.tutorialCompleted = [];
      newState.tutorialContextPrompt = undefined;
      return maybeUnlockAllCodexSpirits(newState);
    }
    case 'SET_PLAYER': {
      return { ...state, playerNickname: action.nickname };
    }
    case 'MERGE_ACCOUNT_CODEX': {
      return maybeUnlockAllCodexSpirits({ ...state, characterCodex: mergeCharacterCodexProgress(state.characterCodex, action.progress) });
    }
    case 'SUMMON_CODEX_SPIRIT': {
      return summonCodexSpirit(state, action.entryId);
    }
    case 'SET_ERA': {
      return { ...state, era: action.era };
    }
    case 'LOAD_GAME': {
      const loaded = normalizeLoadedGame(action.savedState);
      return maybeUnlockAllCodexSpirits({ ...loaded, characterCodex: mergeCharacterCodexProgress(loaded.characterCodex, state.characterCodex) });
    }
    case 'RETURN_TO_MENU': {
      return { ...createInitialState(), playerNickname: state.playerNickname, characterCodex: state.characterCodex };
    }
    case 'TICK': {
      if (state.phase !== 'playing') return state;
      const ticked = tickGame(state, action.deltaSeconds);
      const tianwuChangedFromXiaoToAn = state.cities['A-7']?.factionId === 'xiao' && ticked.cities['A-7']?.factionId === 'an';
      return tianwuChangedFromXiaoToAn
        ? maybeUnlockBaiJingyiTianwu(ticked, 'an', 'xiao', 'A-7')
        : ticked;
    }
    case 'PAUSE': {
      return { ...state, phase: 'paused' };
    }
    case 'RESUME': {
      return { ...state, phase: 'playing' };
    }
    case 'SET_GAME_SPEED': {
      return { ...state, gameSpeed: action.speed };
    }
    // 城池穩定度系統
    case 'PACIFY_CITY': {
      const city = state.cities[action.cityId];
      if (!city) return state;
      const faction = state.factions[city.factionId];
      const currentMonthIndex = state.gameYear * 12 + state.gameMonth;
      const cooldownUntil = city.stabilityActionCooldownUntil;
      if (typeof cooldownUntil === 'number' && currentMonthIndex < cooldownUntil) {
        return appendGameLog(state, `${city.name}尚在鎮撫／安撫冷卻中，還需${cooldownUntil - currentMonthIndex}個月方可再次施行。`);
      }
      if (!faction || faction.food < 3000) {
        return appendGameLog(state, `${city.name}安撫失敗：糧草不足3,000。`);
      }
      return appendGameLog({
        ...state,
        factions: {
          ...state.factions,
          [city.factionId]: { ...faction, food: faction.food - 3000 },
        },
        cities: {
          ...state.cities,
          [action.cityId]: {
            ...city,
            stability: Math.min(100, (city.stability ?? 100) + 10),
            stabilityActionCooldownUntil: currentMonthIndex + 6,
          },
        },
      }, `${city.name}已施行安撫，穩定度提升10%，六個月內不可再行鎮撫或安撫。`);
    }
    case 'SUPPRESS_CITY': {
      const city = state.cities[action.cityId];
      if (!city) return state;
      const faction = state.factions[city.factionId];
      const currentMonthIndex = state.gameYear * 12 + state.gameMonth;
      const cooldownUntil = city.stabilityActionCooldownUntil;
      if (typeof cooldownUntil === 'number' && currentMonthIndex < cooldownUntil) {
        return appendGameLog(state, `${city.name}尚在鎮撫／安撫冷卻中，還需${cooldownUntil - currentMonthIndex}個月方可再次施行。`);
      }
      if (!faction || faction.troops < 500) {
        return appendGameLog(state, `${city.name}鎮撫失敗：可用兵馬不足500。`);
      }
      return appendGameLog({
        ...state,
        factions: {
          ...state.factions,
          [city.factionId]: { ...faction, troops: faction.troops - 500 },
        },
        cities: {
          ...state.cities,
          [action.cityId]: {
            ...city,
            stability: Math.min(100, (city.stability ?? 100) + 10),
            stabilityActionCooldownUntil: currentMonthIndex + 6,
          },
        },
      }, `${city.name}已施行鎮撫，穩定度提升10%，六個月內不可再行鎮撫或安撫。`);
    }
    // 政策律令系統
    case 'START_POLICY': {
      const policyFactionId = action.factionId || state.playerFactionId;
      if (!policyFactionId) return state;
      const faction = state.factions[policyFactionId];
      // 查找政策定義
      const policyDef = POLICY_TREES.find(p => p.id === action.policyId);
      if (!policyDef) return state;
      // 檢查糧食是否足夠
      if (!faction || faction.food < policyDef.cost) return state;
      // 前置政策檢查
      if (policyDef.prerequisite) {
        const completedList = state.completedPolicies[policyFactionId] || [];
        if (!completedList.includes(policyDef.prerequisite)) return state;
      }
      // 朝臣忙碌檢查
      if (state.talentAssignments[action.ministerId]) return state;
      // 禮賢館人才尚未取得官職，不能直接主持政策；AI 與玩家皆必須先任官。
      const isAppointedMinister = (state.courtTalents[policyFactionId] || []).some(
        (assignment) => assignment.talentId === action.ministerId && assignment.role === 'minister',
      );
      if (!isAppointedMinister) return state;
      const policyId = `policy-${Date.now()}`;
      // 鎖定朝臣：政策執行期間不能執行其他任務
      const newTalentAssignments = { ...state.talentAssignments };
      newTalentAssignments[action.ministerId] = { type: 'policy', policyKey: policyId };
      const nextState: GameState = {
        ...state,
        factions: {
          ...state.factions,
          [policyFactionId]: { ...faction, food: faction.food - policyDef.cost },
        },
        activePolicies: {
          ...state.activePolicies,
          [policyId]: { policyId: action.policyId, factionId: policyFactionId, ministerId: action.ministerId, progress: 0, duration: policyDef.duration },
        },
        talentAssignments: newTalentAssignments,
      };
      const tutorialAdvanced = policyFactionId === state.playerFactionId
        ? advanceTutorialProgress(nextState, 'policy', 2)
        : nextState;
      const isJiangYiAsChancellor = action.ministerId === 't-jiang-yi'
        && (state.courtTalents[policyFactionId] || []).some((assignment) => (
          assignment.talentId === 't-jiang-yi'
          && assignment.role === 'minister'
          && assignment.officeId === 'chengxiang'
        ));
      const withJiangYiStory = isJiangYiAsChancellor
        ? unlockJiangYiCodexStory(tutorialAdvanced, 'jiang-yi-policy')
        : tutorialAdvanced;
      const isWeiYingAsMinister = policyFactionId === state.playerFactionId
        && action.ministerId === 't-wei-ying'
        && (state.courtTalents[policyFactionId] || []).some((assignment) => (
          assignment.talentId === 't-wei-ying' && assignment.role === 'minister'
        ));
      return isWeiYingAsMinister
        ? unlockWeiYingCodexStory(withJiangYiStory, 'wei-ying-court-record')
        : withJiangYiStory;
    }
    case 'SELECT_NODE': {
      const nextState = { ...state, selectedNodeId: action.nodeId, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null };
      if (!action.nodeId) return nextState;
      const city = state.cities[action.nodeId];
      return city?.factionId === state.playerFactionId && city.isCapital
        ? advanceTutorialProgress(nextState, 'development', 2)
        : nextState;
    }
    case 'SELECT_FARM': {
      return { ...state, selectedFarmId: action.farmId, selectedNodeId: null, selectedPassId: null, selectedFactionCapital: null };
    }
    case 'SELECT_PASS': {
      return { ...state, selectedPassId: action.passId, selectedNodeId: null, selectedFarmId: null, selectedFactionCapital: null };
    }
    case 'SELECT_FACTION_CAPITAL': {
      return { ...state, selectedFactionCapital: action.nodeId, selectedNodeId: null, selectedFarmId: null, selectedPassId: null };
    }
    case 'UPGRADE_CITY': {
      const city = state.cities[action.cityId];
      const nextState = upgradeCity(state, action.cityId);
      return city?.factionId === state.playerFactionId && nextState !== state
        ? advanceTutorialProgress(nextState, 'development', 4)
        : nextState;
    }
    case 'BUILD_CITY': {
      const cityState = buildCity(state, action.nodeId, action.name, action.x, action.y);
      if (cityState === state || !action.connectTo) return cityState;
      // 建城與連外道路是同一筆建設承諾。若道路因資源、端點或既有連線條件
      // 無法建立，必須完整回復而非留下無道路的新城或誤報工程已啟動。
      const cityAndRoadState = buildRoad(cityState, action.nodeId, action.connectTo);
      return cityAndRoadState === cityState ? state : cityAndRoadState;
    }
    case 'UPGRADE_FARM': {
      return upgradeFarm(state, action.farmId);
    }
    case 'BUILD_FARM': {
      const city = state.cities[action.nodeId];
      const nextState = buildFarm(state, action.nodeId, action.x, action.y);
      return city?.factionId === state.playerFactionId && nextState !== state
        ? advanceTutorialProgress(nextState, 'development', 3)
        : nextState;
    }
    case 'BUILD_ROAD': {
      return buildRoad(state, action.from, action.to);
    }
    case 'REPAIR_PASS': {
      return repairPass(state, action.passId);
    }
    case 'UPGRADE_PASS': {
      return upgradePass(state, action.passId);
    }
    case 'BUILD_PASS': {
      return buildPass(state, action.from, action.to);
    }
    case 'GARRISON_PASS': {
      return garrisonPass(state, action.passId, action.troops, action.factionId);
    }
    case 'WITHDRAW_PASS_GARRISON': {
      const pass = state.passes[action.passId];
      const faction = pass ? state.factions[pass.factionId] : undefined;
      if (!pass || !faction || pass.factionId !== state.playerFactionId) return state;
      if (Object.values(state.battles).some((battle) => battle.targetPassId === pass.id)) return state;
      const amount = Math.min(Math.floor(action.troops), Math.floor(pass.garrison || 0));
      if (amount <= 0) return state;
      return {
        ...state,
        factions: { ...state.factions, [faction.id]: { ...faction, troops: faction.troops + amount } },
        passes: { ...state.passes, [pass.id]: { ...pass, garrison: (pass.garrison || 0) - amount } },
        logs: [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `自${pass.name}撤回 ${amount} 兵馬`, time: Date.now(), type: 'build' }],
      };
    }
    case 'STATION_ARMY_AT_PASS': {
      const pass = state.passes[action.passId];
      const army = state.armies[action.armyId];
      if (!pass || !army || pass.factionId !== army.factionId || army.isMoving || army.isTraining || army.troops <= 0) return state;
      if (Object.values(state.battles).some(battle => battle.armyId === army.id && battle.status !== 'retreating')) return state;
      if (army.stationedAt !== pass.from && army.stationedAt !== pass.to) return state;
      if (pass.stationedArmyId && pass.stationedArmyId !== army.id && state.armies[pass.stationedArmyId]?.stationedAt === pass.id) return state;
      return {
        ...state,
        passes: { ...state.passes, [pass.id]: { ...pass, stationedArmyId: army.id } },
        armies: { ...state.armies, [army.id]: { ...army, stationedAt: pass.id, isMoving: false, marchPath: [], targetNodeId: undefined } },
        logs: [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `${army.name}已駐守${pass.name}關隘。`, time: Date.now(), type: 'war' }],
      };
    }
    case 'DECLARE_WAR': {
      return declareWar(state, action.fromFaction, action.toFaction, action.ministerId);
    }
    case 'START_WAR_DIPLOMACY': {
      return startTimedWarDiplomacy(state, action.fromFaction, action.toFaction, action.ministerId);
    }
    case 'RESPOND_ALLIANCE_WAR': {
      const notification = state.pendingAllianceWarNotification;
      const playerFactionId = state.playerFactionId;
      if (!notification || !playerFactionId) return state;
      const clearedState: GameState = {
        ...state,
        pendingAllianceWarNotification: undefined,
        phase: 'playing',
      };
      if (!action.participate) {
        return {
          ...clearedState,
          logs: [...state.logs.slice(-50), {
            id: `alliance-war-declined-${Date.now()}`,
            text: `我國暫不介入${state.factions[notification.allyFactionId]?.name || '同盟'}與${state.factions[notification.enemyFactionId]?.name || '敵國'}之戰事。`,
            time: Date.now(), type: 'diplo',
          }],
        };
      }
      const existingDefenders = clearedState.allianceDefenseCommitments?.[notification.enemyFactionId] || [];
      const withDefenseCommitment: GameState = {
        ...clearedState,
        allianceDefenseCommitments: {
          ...(clearedState.allianceDefenseCommitments || {}),
          [notification.enemyFactionId]: Array.from(new Set([...existingDefenders, notification.allyFactionId])),
        },
      };
      return declareWar(withDefenseCommitment, playerFactionId, notification.enemyFactionId);
    }
    case 'FORM_ALLIANCE': {
      return formAlliance(state, action.fromFaction, action.toFaction, action.ministerId);
    }
    case 'REQUEST_PEACE': {
      return requestPeace(state, action.fromFaction, action.toFaction, action.foodOffer, action.troopsOffer, action.ministerId);
    }
    case 'BREAK_ALLIANCE': {
      return breakAlliance(state, action.fromFaction, action.toFaction);
    }
    case 'BEFRIEND': {
      const nextState = befriend(state, action.fromFaction, action.toFaction, action.ministerId);
      const tutorialTargetFactionId = state.playerFactionId === 'xiao' ? 'an' : 'xiao';
      return action.fromFaction === state.playerFactionId
        && action.toFaction === tutorialTargetFactionId
        && nextState !== state
        ? advanceTutorialProgress(nextState, 'diplomacy', 2)
        : nextState;
    }
    case 'BREAK_RELATIONS': {
      return breakRelations(state, action.fromFaction, action.toFaction, action.ministerId);
    }
    case 'REQUEST_VASSAL': {
      return startHegemonyDiplomacy(state, 'vassalRequest', action.targetFactionId, action.ministerId, 2);
    }
    case 'DOMINATE': {
      return startHegemonyDiplomacy(state, 'dominate', action.targetFactionId, action.ministerId, 6);
    }
    case 'BORROW_FOOD': {
      return startHegemonyDiplomacy(state, 'borrowFood', state.factions[state.playerFactionId || '']?.vassalOf || '', action.ministerId, 2, action.amount);
    }
    case 'BORROW_TROOPS': {
      return startHegemonyDiplomacy(state, 'borrowTroops', state.factions[state.playerFactionId || '']?.vassalOf || '', action.ministerId, 2, action.amount);
    }
    case 'GRANT_RESOURCES': {
      return grantVassalResources(state, action.vassalFactionId, action.food, action.troops);
    }
    case 'RESPOND_MEDIATION': {
      return respondToMediation(state, action.accept);
    }
    case 'RESPOND_CALL_TO_ARMS': {
      return respondToVassalCallToArms(state, action.participate);
    }
    case 'PROCLAIM_HEGEMONY': {
      return proclaimPlayerHegemony(state);
    }
    case 'DISMISS_HEGEMONY_PROCLAMATION': {
      return { ...state, phase: 'playing', pendingHegemonyProclamationNotification: undefined };
    }
    case 'DISMISS_HEGEMON_CHANGE_NOTIFICATION': {
      return { ...state, pendingHegemonChangeNotification: undefined };
    }
    case 'DISMISS_HEGEMON_TAKEOVER_NOTIFICATION': {
      const notification = state.pendingHegemonTakeoverNotification;
      if (!notification) return state;
      const clearedState: GameState = {
        ...state,
        phase: 'playing',
        pendingHegemonTakeoverNotification: undefined,
      };
      if (!action.declareWar) {
        return {
          ...clearedState,
          logs: [...state.logs.slice(-50), {
            id: `hegemon-takeover-peace-${Date.now()}`,
            text: `我國暫不向新任霸主${state.factions[notification.newHegemonId]?.name || '該國'}宣戰。`,
            time: Date.now(),
            type: 'diplo',
          }],
        };
      }
      return declareWar(clearedState, notification.oldHegemonId, notification.newHegemonId, undefined, {
        bypassAllianceRequirement: true,
      });
    }
    case 'DISMISS_MEDIATION_NOTIFICATION': {
      return { ...state, pendingMediationNotification: undefined };
    }
    case 'DISMISS_VASSAL_BREAKAWAY_NOTIFICATION': {
      return { ...state, pendingVassalBreakawayNotification: undefined };
    }
    case 'ATTACK': {
      return startAttack(state, action.targetNodeId, action.troops, action.path, action.armyId, action.tactics, action.supplyMonths, action.supportArmyIds);
    }
    case 'ADD_LOG': {
      const newLog = { id: `log-${Date.now()}-${Math.random()}`, text: action.text, time: Date.now(), type: action.logType };
      return { ...state, logs: [...state.logs.slice(-50), newLog] };
    }
    case 'TOGGLE_COURT_PANEL': {
      return { ...state, showCourtPanel: !state.showCourtPanel };
    }
    case 'OPEN_CAPITAL_PANEL': {
      const nextState = { ...state, showCapitalPanel: true, capitalPanelTab: action.tab || 'court', showCourtPanel: false };
      const tutorialType = getTutorialForCapitalTab(action.tab);
      return tutorialType ? advanceTutorialProgress(nextState, tutorialType, 1) : nextState;
    }
    case 'CLOSE_CAPITAL_PANEL': {
      return { ...state, showCapitalPanel: false };
    }
    case 'SET_CAPITAL_TAB': {
      const nextState = { ...state, capitalPanelTab: action.tab };
      const tutorialType = getTutorialForCapitalTab(action.tab);
      return tutorialType ? advanceTutorialProgress(nextState, tutorialType, 1) : nextState;
    }
    // === 宗府系統 ===
    case 'SEARCH_CONSORT': {
      const faction = state.factions[action.factionId];
      if (!faction) return state;
      const rf = faction.royalFamily;
      if (!rf) return state;
      // 每月只能尋訪一次
      if (rf.monthsSinceLastSearch < 1) return state;
      // 最多3個妃嬪
      if (rf.consorts.length >= 3) return state;
      // 已有 pendingConsort 則不能再尋訪
      if (rf.pendingConsort) return state;
      // 尋訪有明確結果回報；提高成功率以符合每月一次的等待成本。
      if (Math.random() < 0.40) {
        const consortGender = faction.rulerGender === 'male' ? 'female' : 'male';
        const surname = RANDOM_SURNAMES[Math.floor(Math.random() * RANDOM_SURNAMES.length)];
        const given = getRoyalGivenName(consortGender);
        const consortId = `consort-${action.factionId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const newConsort: Consort = {
          id: consortId,
          name: surname + given,
          gender: consortGender,
          role: rf.consorts.length === 0 ? 'empress' : 'consort',
          age: 16 + Math.floor(Math.random() * 15),
        };
        return {
          ...state,
          factions: {
            ...state.factions,
            [action.factionId]: {
              ...faction,
              royalFamily: {
                ...rf,
                monthsSinceLastSearch: 0,
                pendingConsort: newConsort,
                lastSearchResult: { success: true, message: `尋得佳人「${newConsort.name}」，正候陛下決斷。`, time: Date.now() },
              },
            },
          },
        };
      }
      // 未找到佳人，也保留可見結果，避免玩家誤以為點擊沒有生效。
      return {
        ...state,
        factions: {
          ...state.factions,
          [action.factionId]: {
            ...faction,
              royalFamily: {
                ...rf,
                monthsSinceLastSearch: 0,
                lastSearchResult: { success: false, message: '本次尋訪未遇合適佳人，請待下月再遣人探訪。', time: Date.now() },
              },
          },
        },
      };
    }
    case 'MARRY_CONSORT': {
      const faction = state.factions[action.factionId];
      if (!faction || !faction.royalFamily || !faction.royalFamily.pendingConsort) return state;
      const rf = faction.royalFamily;
      if (rf.consorts.length >= 3) return state;
      // 迎娶時重新依現有宗室決定身分，避免舊存檔的待迎娶佳人帶有過期角色，
      // 造成第一位佳人未成為皇后或按鈕點擊後看似沒有正確套用職位。
      const pendingConsort = rf.pendingConsort!;
      const expectedConsortGender = faction.rulerGender === 'male' ? 'female' : 'male';
      // 防止尚未重新讀檔的舊記憶狀態，將與現任君主不相容的候選直接迎娶。
      if (pendingConsort.gender && pendingConsort.gender !== expectedConsortGender) {
        return {
          ...state,
          factions: {
            ...state.factions,
            [action.factionId]: {
              ...faction,
              royalFamily: {
                ...rf,
                pendingConsort: undefined,
                lastSearchResult: { success: false, message: '該佳人資料與現任君主身分不相容，已撤回宗府名冊。', time: Date.now() },
              },
            },
          },
        };
      }
      const consort: Consort = {
        ...pendingConsort,
        role: rf.consorts.some((existing) => existing.role === 'empress') ? 'consort' : 'empress',
      };
      return {
        ...state,
        factions: {
          ...state.factions,
          [action.factionId]: {
            ...faction,
            royalFamily: {
              ...rf,
              consorts: [...rf.consorts, consort],
              pendingConsort: undefined,
            },
          },
        },
        logs: [...state.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${faction.name}君主迎娶${consort.name}為${consort.role === 'empress' ? '皇后' : '妃嬪'}`,
          time: Date.now(),
          type: 'info',
        }],
      };
    }
    case 'DISMISS_CONSORT': {
      const faction = state.factions[action.factionId];
      if (!faction || !faction.royalFamily) return state;
      const rf = faction.royalFamily;
      const newConsorts = rf.consorts.filter(c => c.id !== action.consortId);
      // 若踢出的是皇后，且還有妃嬪，則第一位妃嬪升為皇后
      if (newConsorts.length > 0 && newConsorts[0].role !== 'empress') {
        newConsorts[0] = { ...newConsorts[0], role: 'empress' };
      }
      return {
        ...state,
        factions: {
          ...state.factions,
          [action.factionId]: {
            ...faction,
            royalFamily: { ...rf, consorts: newConsorts },
          },
        },
      };
    }
    case 'SET_HEIR': {
      const faction = state.factions[action.factionId];
      if (!faction || !faction.royalFamily) return state;
      const rf = faction.royalFamily;
      const child = rf.children.find(c => c.id === action.childId);
      if (!child || child.age < 14) return state;
      return {
        ...state,
        factions: {
          ...state.factions,
          [action.factionId]: {
            ...faction,
            royalFamily: {
              ...rf,
              heir: action.childId,
              children: rf.children.map(c => ({ ...c, isHeir: c.id === action.childId })),
            },
          },
        },
      };
    }
    case 'SET_CORVEE_RATE': {
      const city = state.cities[action.cityId];
      if (!city) return state;
      const rate = Math.max(0, Math.min(20, action.rate));
      return {
        ...state,
        cities: {
          ...state.cities,
          [action.cityId]: { ...city, corveeRate: rate },
        },
      };
    }
    case 'GENERATE_VISITORS': {
      return generateVisitors(state);
    }
    case 'RECRUIT_VISITOR': {
      return recruitVisitor(state, action.visitorId);
    }
    case 'DISMISS_VISITOR': {
      return dismissVisitor(state, action.visitorId);
    }
    case 'EXPEL_IDLE_TALENT': {
      return expelIdleTalent(state, action.factionId, action.talentId);
    }
    case 'ASSIGN_TALENT': {
      const nextState = assignTalent(state, action.factionId, action.talentId, action.role, action.officeId, action.armyId);
      if (action.factionId !== state.playerFactionId || nextState === state) return nextState;
      const tutorialAdvanced = action.role === 'minister'
        ? advanceTutorialProgress(nextState, 'minister', 2)
        : advanceTutorialProgress(nextState, 'army', 4);
      const withLiZhonggeStories = action.talentId === 't-li-zhong-ge' && action.role === 'minister' && action.officeId === 'sicheng'
        ? maybeUnlockLiZhonggeLegalistStories(tutorialAdvanced, action.factionId)
        : tutorialAdvanced;
      return action.talentId === 't-bai-jing-yi'
        ? maybeUnlockBaiJingyiColdRain(withLiZhonggeStories, action.factionId)
        : withLiZhonggeStories;
    }
    case 'UNASSIGN_TALENT': {
      return unassignTalent(state, action.factionId, action.talentId, action.role);
    }
    case 'UNLOCK_GUEST_OFFICER': {
      return unlockGuestOfficer(state, action.factionId);
    }
    case 'UPGRADE_ARMY': {
      return upgradeArmy(state, action.armyId);
    }
    case 'ASSIGN_TROOPS': {
      const army = state.armies[action.armyId];
      const nextState = assignTroops(state, action.armyId, action.troops);
      return army?.factionId === state.playerFactionId && action.troops > 0 && nextState !== state
        ? advanceTutorialProgress(nextState, 'army', 2)
        : nextState;
    }
    case 'SET_ARMY_TARGET': {
      return setArmyTarget(state, action.armyId, action.targetNodeId);
    }
    case 'SET_UNIT_COMPOSITION': {
      const army = state.armies[action.armyId];
      const nextState = setUnitComposition(state, action.armyId, action.composition);
      const hasConfiguredUnits = Object.values(nextState.armies[action.armyId]?.unitComposition || {}).some(count => count > 0);
      return army?.factionId === state.playerFactionId && hasConfiguredUnits
        ? advanceTutorialProgress(nextState, 'army', 3)
        : nextState;
    }
    case 'SELECT_ARMY': {
      return { ...state, selectedArmyId: action.armyId };
    }
    case 'START_TRAINING': {
      const army = state.armies[action.armyId];
      const nextState = startTraining(state, action.armyId);
      return army?.factionId === state.playerFactionId && nextState !== state
        ? advanceTutorialProgress(nextState, 'army', 5)
        : nextState;
    }
    case 'RESOLVE_ENCOUNTER': {
      return resolveEncounter(state, action.tactics);
    }
    case 'RETREAT_FROM_ENCOUNTER': {
      return retreatFromEncounter(state);
    }
    case 'SEND_REINFORCEMENT': {
      return sendReinforcement(state, action.targetCityId, action.armyId, action.path);
    }
    // 拓荒系統
    case 'CONNECT_VILLAGE': {
      return connectVillage(state, action.villageId, action.cityId);
    }
    case 'UPGRADE_VILLAGE': {
      return upgradeVillage(state, action.villageId);
    }
    // 新手教學系統
    case 'SET_TUTORIAL_ENABLED': {
      return {
        ...state,
        tutorialEnabled: action.enabled,
        tutorialVisible: action.enabled,
        tutorialStep: action.enabled ? 0 : 0,
        tutorialMode: 'menu',
        activeTutorial: action.enabled ? null : null,
        tutorialProgress: state.tutorialProgress || {},
        tutorialCompleted: state.tutorialCompleted || [],
      };
    }
    case 'SET_TUTORIAL_STEP': {
      return { ...state, tutorialStep: action.step };
    }
    case 'TOGGLE_TUTORIAL_VISIBLE': {
      const tutorialVisible = !state.tutorialVisible;
      return {
        ...state,
        tutorialVisible,
        tutorialMode: tutorialVisible && !state.activeTutorial ? 'menu' : state.tutorialMode,
      };
    }
    case 'TRIGGER_PASSIVE_TUTORIAL': {
      if (state.passiveTutorialTriggered[action.triggerType]) return state;
      return {
        ...state,
        passiveTutorialTriggered: { ...state.passiveTutorialTriggered, [action.triggerType]: true },
        tutorialVisible: true,
        tutorialStep: -1, // -1 = 被動觸發
      };
    }
    case 'SET_TUTORIAL_MODE': {
      return { ...state, tutorialMode: action.mode };
    }
    case 'START_GUIDED_TUTORIAL': {
      if ((state.tutorialCompleted || []).includes(action.tutorialType)) return state;
      const currentStep = state.tutorialProgress?.[action.tutorialType] || 0;
      return {
        ...state,
        activeTutorial: action.tutorialType,
        tutorialMode: 'guided',
        tutorialVisible: true,
        tutorialStep: currentStep,
        tutorialProgress: { ...(state.tutorialProgress || {}), [action.tutorialType]: currentStep },
      };
    }
    case 'ADVANCE_TUTORIAL': {
      return advanceTutorialProgress(state, action.tutorialType, action.step);
    }
    case 'DISMISS_TUTORIAL_CONTEXT': {
      return { ...state, tutorialContextPrompt: undefined, tutorialVisible: Boolean(state.activeTutorial) };
    }
    // 攻城/守城通知
    case 'CONFIRM_SIEGE': {
      const battle = state.battles[action.battleId];
      if (!battle || battle.status !== 'arrived') return state;
      const siegeCity = state.cities[battle.targetNodeId];
      return {
        ...state,
        battles: {
          ...state.battles,
          [action.battleId]: { ...battle, status: 'attacking' as const, siegeMode: action.mode || 'storm', defenderMorale: battle.defenderMorale ?? initialDefenseMorale(siegeCity?.stability) },
        },
        pendingSiegeNotification: undefined,
        phase: 'playing',
      };
    }
    case 'DISMISS_SIEGE_NOTIFICATION': {
      // 取消攻城，軍隊返回
      const notif = state.pendingSiegeNotification;
      if (!notif) return state;
      const battle = state.battles[notif.battleId];
      const newBattles = { ...state.battles };
      const newArmies = { ...state.armies };
      if (battle) {
        if (battle.armyId && newArmies[battle.armyId]) {
          newArmies[battle.armyId] = {
            ...newArmies[battle.armyId],
            troops: newArmies[battle.armyId].troops + battle.troops,
            isMoving: false,
            marchPath: [],
          };
        }
        delete newBattles[notif.battleId];
      }
      return { ...state, battles: newBattles, armies: newArmies, pendingSiegeNotification: undefined, phase: 'playing' };
    }
    case 'CONFIRM_AMBUSH': {
      const battle = state.battles[action.battleId];
      if (!battle || battle.status !== 'ambush-ready') return state;
      return {
        ...state,
        battles: { ...state.battles, [action.battleId]: { ...battle, status: 'attacking', isAmbush: true } },
        pendingAmbushNotification: undefined,
        phase: 'playing',
      };
    }
    case 'DISMISS_AMBUSH_NOTIFICATION': {
      const notif = state.pendingAmbushNotification;
      const battle = notif ? state.battles[notif.battleId] : undefined;
      const armies = { ...state.armies };
      const battles = { ...state.battles };
      if (battle?.armyId && armies[battle.armyId]) {
        armies[battle.armyId] = { ...armies[battle.armyId], isMoving: false, marchPath: [], stationedAt: battle.path[Math.max(0, battle.currentStep - 1)] || armies[battle.armyId].stationedAt };
        delete battles[battle.id];
      }
      return { ...state, armies, battles, pendingAmbushNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_DEFENSE_NOTIFICATION': {
      // 關閉守城通知時，將battle狀態改為attacking，避免通知無限重複觸發
      const defNotif = state.pendingDefenseNotification;
      const defBattles = { ...state.battles };
      if (defNotif && defBattles[defNotif.battleId]) {
        defBattles[defNotif.battleId] = { ...defBattles[defNotif.battleId], status: 'attacking' as const };
      }
      return { ...state, battles: defBattles, pendingDefenseNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_ENCOUNTER_RESULT_NOTIFICATION': {
      return { ...state, pendingEncounterResultNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_SIEGE_RESULT_NOTIFICATION': {
      return { ...state, pendingSiegeResultNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_ARMY_ARRIVAL_NOTIFICATION': {
      return { ...state, pendingArmyArrivalNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_DIPLOMACY_NOTIFICATION': {
      return { ...state, pendingDiplomacyNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_MINISTER_DEATH_NOTIFICATION': {
      return { ...state, pendingMinisterDeathNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_ROYAL_BIRTH_NOTIFICATION': {
      return { ...state, pendingRoyalBirthNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_RESTORATION_REBELLION_NOTIFICATION': {
      return { ...state, pendingRestorationRebellionNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_VICTORY_NOTIFICATION': {
      return { ...state, pendingVictoryNotification: undefined, phase: 'playing' };
    }
    case 'DISMISS_CODEX_NOTIFICATION': {
      const hadPendingNotification = Boolean(state.pendingCodexNotification);
      const spiritCheckedState = maybeUnlockAllCodexSpirits(state);
      if (!hadPendingNotification) return spiritCheckedState;
      const [nextNotification, ...remainingNotifications] = spiritCheckedState.pendingCodexNotifications || [];
      return {
        ...spiritCheckedState,
        pendingCodexNotification: nextNotification,
        pendingCodexNotifications: remainingNotifications,
      };
    }
    case 'SET_SIEGE_MODE': {
      const battle = state.battles[action.battleId];
      if (!battle || battle.status !== 'attacking' || battle.targetPassId) return state;
      if (battle.attackerFaction !== state.playerFactionId) return state;
      return { ...state, battles: { ...state.battles, [battle.id]: { ...battle, siegeMode: action.mode } } };
    }
    case 'USE_SIEGE_TACTIC': {
      return applySiegeTactic(state, action.battleId, action.tactic, 'attack');
    }
    case 'USE_DEFENSE_TACTIC': {
      return applySiegeTactic(state, action.battleId, action.tactic, 'defense');
    }
    case 'DEPLOY_ARMY': {
      const army = state.armies[action.armyId];
      if (!army || army.isTraining) return state;
      // 軍隊正在攻城或援軍任務中，不可部署
      const hasActiveBattle = Object.values(state.battles).some(b => b.armyId === action.armyId && b.status !== 'retreating' && !b.isDeployment);
      if (hasActiveBattle) return state;
      // 將領忙碌檢查（訓練中不能部署）
      if (army.generalTalentId && state.talentAssignments[army.generalTalentId]?.type === 'training') return state;
      const finishDeployment = (nextState: GameState) => (
        army.factionId === state.playerFactionId && state.cities[action.cityId]?.factionId === state.playerFactionId
          ? advanceTutorialProgress(nextState, 'army', 6)
          : nextState
      );
      // 若軍隊正在行軍（部署中），先取消舊的部署/行軍
      let workingState = state;
      if (army.isMoving) {
        // 移除舊的部署/行軍 battle
        const oldBattles = { ...state.battles };
        for (const [bid, b] of Object.entries(oldBattles)) {
          if (b.armyId === action.armyId && (b.isDeployment || b.status === 'marching')) {
            delete oldBattles[bid];
          }
        }
        workingState = {
          ...state,
          battles: oldBattles,
          armies: {
            ...state.armies,
            [action.armyId]: { ...army, isMoving: false, marchPath: [], marchStep: 0, marchProgress: 0 },
          },
        };
      }
      const army2 = workingState.armies[action.armyId];
      const city = state.cities[action.cityId];
      const armyFaction = workingState.factions[army2.factionId];
      const canGarrisonAlliedCity = Boolean(city && armyFaction?.allies.includes(city.factionId));
      if (!city || (city.factionId !== army2.factionId && !canGarrisonAlliedCity)) return workingState;
      const releasedPasses = releaseArmyFromPass(workingState, action.armyId);
      if (releasedPasses !== workingState.passes) workingState = { ...workingState, passes: releasedPasses };
      const deployPath = shortestFromStarts(workingState, army2, action.cityId, 'deploy');
      const fromNode = deployPath?.[0] || army2.stationedAt || state.factions[army2.factionId]?.capital;
      if (!fromNode || fromNode === action.cityId) {
        return finishDeployment({
          ...workingState,
          armies: {
            ...workingState.armies,
            [action.armyId]: { ...army2, stationedAt: action.cityId },
          },
        });
      }
      const faction = workingState.factions[army2.factionId];
      if (!faction) return workingState;
      const path = deployPath;
      if (!path) {
        return {
          ...state,
          logs: [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `${army2.name}無路可達${city.name}：沿途關隘未開放通行。`, time: Date.now(), type: 'war' }],
        };
      }
      if (path.length < 2) {
        return finishDeployment({
          ...workingState,
          armies: {
            ...workingState.armies,
            [action.armyId]: { ...army2, stationedAt: action.cityId },
          },
        });
      }
      // 建立部署用的 BattleState（非攻城，只是行軍）
      const deployBattleId = `deploy-${Date.now()}`;
      const deployBattle: BattleState = {
        id: deployBattleId,
        attackerFaction: army2.factionId,
        defenderFaction: city.factionId,
        targetNodeId: action.cityId,
        armyId: action.armyId,
        troops: army2.troops,
        progress: 0,
        path,
        currentStep: 0,
        tactics: [],
        defenseTactics: [],
        status: 'marching',
        isDeployment: true,
      };
      return finishDeployment({
        ...workingState,
        armies: {
          ...workingState.armies,
          [action.armyId]: {
            ...army2,
            isMoving: true,
            marchPath: path,
            marchStep: 0,
            marchProgress: 0,
            marchTotalTime: 4,
            targetNodeId: action.cityId,
          },
        },
        battles: {
          ...workingState.battles,
          [deployBattleId]: deployBattle,
        },
      });
    }
    case 'CANCEL_MARCH': {
      const army = state.armies[action.armyId];
      if (!army || !army.isMoving || army.attachedTo) return state;
      // 移除與此軍隊相關的行軍/部署 battle
      const newBattles = { ...state.battles };
      let returnedTroops = 0;
      for (const [bid, b] of Object.entries(newBattles)) {
        if (b.armyId === action.armyId && (b.isDeployment || b.status === 'marching' || b.status === 'retreating')) {
          if (!b.isDeployment) returnedTroops += b.troops;
          delete newBattles[bid];
        }
      }
      // 軍隊回到當前駐守位置或出發點
      const stationAt = army.marchPath[army.marchStep] || army.stationedAt || state.factions[army.factionId]?.capital;
      return {
        ...state,
        armies: {
          ...state.armies,
          [action.armyId]: {
            ...army,
            troops: army.troops + returnedTroops,
            isMoving: false,
            marchPath: [],
            marchStep: 0,
            marchProgress: 0,
            stationedAt: stationAt,
          },
        },
        battles: newBattles,
      };
    }
    // 借道外交
    case 'REQUEST_PASSAGE': {
      const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
      if (!playerFaction) return state;
      const targetFaction = state.factions[action.targetFactionId];
      if (!targetFaction) return state;
      if (playerFaction.atWarWith.includes(targetFaction.id) || targetFaction.atWarWith.includes(playerFaction.id)) return state;
      const foodOffer = Math.max(0, Math.floor(action.food));
      if (playerFaction.food < foodOffer || (action.ministerId && state.talentAssignments[action.ministerId])) return state;
      if (Object.values(state.diplomacyActions).some((diplomacy) => diplomacy.type === 'passage' && diplomacy.fromFaction === playerFaction.id && diplomacy.toFaction === targetFaction.id)) return state;
      const actionId = `passage-${Date.now()}`;
      const totalMonths = 3;
      return {
        ...state,
        factions: {
          ...state.factions,
          [playerFaction.id]: { ...playerFaction, food: playerFaction.food - foodOffer },
        },
        diplomacyActions: {
          ...state.diplomacyActions,
          [actionId]: {
            id: actionId, type: 'passage', fromFaction: playerFaction.id, toFaction: targetFaction.id,
            progress: 0, duration: totalMonths * GAME_CONSTANTS.TIME_PER_MONTH, foodOffer,
            ministerId: action.ministerId, totalMonths, elapsedMonths: 0,
          },
        },
        talentAssignments: action.ministerId
          ? { ...state.talentAssignments, [action.ministerId]: { type: 'diplomacy', diplomacyId: actionId } }
          : state.talentAssignments,
        logs: [...state.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${playerFaction.name}派遣使臣向${targetFaction.name}請求借道（預計${totalMonths}個月，送糧${foodOffer}）。`,
          time: Date.now(),
          type: 'diplo' as const,
        }],
      };
    }
    case 'WITHDRAW_PASSAGE': {
      const playerFaction = state.factions[action.factionId || state.playerFactionId || ''];
      if (!playerFaction) return state;
      const targetFaction = state.factions[action.targetFactionId];
      if (!targetFaction) return state;
      const hasPassage = (state.passagePermissions[playerFaction.id] || []).includes(targetFaction.id);
      const relation = playerFaction.relations[targetFaction.id] ?? 20;
      const establishedAt = state.passageEstablishedAt?.[`${playerFaction.id}:${targetFaction.id}`] ?? 0;
      const isAlliance = playerFaction.allies.includes(targetFaction.id);
      const isVassal = Boolean(playerFaction.vassalOf);
      const isMature = establishedAt > 0 && gameClockMs(state) - establishedAt >= 6 * GAME_CONSTANTS.TIME_PER_MONTH * 1000;
      const hasPendingAction = Object.values(state.diplomacyActions).some((diplomacy) =>
        diplomacy.type === 'withdrawPassage' && diplomacy.fromFaction === playerFaction.id && diplomacy.toFaction === targetFaction.id,
      );
      if (!hasPassage || relation >= 30 || isAlliance || isVassal || !isMature || hasPendingAction) return state;
      if (action.ministerId && state.talentAssignments[action.ministerId]) return state;
      const actionId = `withdraw-passage-${Date.now()}`;
      const totalMonths = 3;
      return {
        ...state,
        diplomacyActions: {
          ...state.diplomacyActions,
          [actionId]: {
            id: actionId, type: 'withdrawPassage', fromFaction: playerFaction.id, toFaction: targetFaction.id,
            progress: 0, duration: totalMonths * GAME_CONSTANTS.TIME_PER_MONTH,
            ministerId: action.ministerId, totalMonths, elapsedMonths: 0,
          },
        },
        talentAssignments: action.ministerId
          ? { ...state.talentAssignments, [action.ministerId]: { type: 'diplomacy', diplomacyId: actionId } }
          : state.talentAssignments,
        logs: [...state.logs.slice(-50), {
          id: `withdraw-passage-log-${Date.now()}-${Math.random()}`,
          text: `${playerFaction.name}派遣使臣向${targetFaction.name}辦理撤回借道（預計${totalMonths}個月）。`,
          time: Date.now(), type: 'diplo' as const,
        }],
      };
    }
    default:
      return state;
  }
}

// ============ Game Logic Functions ============
// BFS 最短路徑尋路：只允許經過己方城市或有借道許可的城市

/** 軍隊出發點：駐守關隘的軍隊從關隘兩端擇一出發。 */
function movementStarts(state: GameState, army: ArmyState): string[] {
  const at = army.stationedAt;
  const pass = at ? state.passes[at] : undefined;
  if (pass) return [pass.from, pass.to].filter((nodeId) => state.cities[nodeId]);
  return [at || army.marchPath[army.marchStep] || state.factions[army.factionId]?.capital].filter(Boolean) as string[];
}

function shortestFromStarts(state: GameState, army: ArmyState, to: string, mode: 'attack' | 'deploy'): string[] | null {
  const faction = state.factions[army.factionId];
  if (!faction) return null;
  let best: string[] | null = null;
  for (const start of movementStarts(state, army)) {
    const path = findShortestPath(start, to, Object.values(state.roads), state.cities, army.factionId, state.passagePermissions, faction.atWarWith || [], (pass) => passRuleFor(state, army.factionId, pass, mode), state.passes);
    if (path && (!best || path.length < best.length)) best = path;
  }
  return best;
}

function releaseArmyFromPass(state: GameState, armyId: string): Record<string, PassState> {
  let changed = false;
  const passes = Object.fromEntries(Object.entries(state.passes).map(([id, pass]) => {
    if (pass.stationedArmyId !== armyId) return [id, pass];
    changed = true;
    return [id, { ...pass, stationedArmyId: undefined }];
  }));
  return changed ? passes : state.passes;
}

export const PASS_COMBAT = {
  ATTACK_DURABILITY_PER_TROOP: 0.02,
  DEFENDER_WEIGHT: 3,
  DEFENDER_KILL_RATE: 0.01,
  ATTACKER_KILL_RATE: 0.002,
  LEVEL_BONUS: 0.25,
} as const;

export function findShortestPath(
  from: string,
  to: string,
  roads: RoadState[],
  cities: Record<string, CityState>,
  playerFactionId: string,
  passagePermissions: Record<string, string[]>,
  atWarWith: string[],
  passRule?: (pass: PassState) => PassRule,
  passes?: Record<string, PassState>
): string[] | null {
  if (from === to) return [from];
  // 建立鄰接表
  const adj: Record<string, string[]> = {};
  for (const road of Object.values(roads)) {
    if (!road.isBuilt) continue;
    if (!adj[road.from]) adj[road.from] = [];
    if (!adj[road.to]) adj[road.to] = [];
    adj[road.from].push(road.to);
    adj[road.to].push(road.from);
  }
  // BFS
  const queue: string[] = [from];
  const visited: Set<string> = new Set([from]);
  const parent: Record<string, string> = {};
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === to) {
      // 重建路徑
      const path: string[] = [to];
      let node = to;
      while (parent[node]) {
        path.unshift(parent[node]);
        node = parent[node];
      }
      return path;
    }
    const neighbors = adj[current] || [];
    for (const next of neighbors) {
      if (visited.has(next)) continue;
      const edgePass = passRule ? getPassOnEdge(passes, current, next) : undefined;
      if (edgePass && passRule!(edgePass) === 'blocked') continue;
      // 檢查是否可以經過此城市
      const city = cities[next];
      if (next !== to && city) {
        const ownerFaction = city.factionId;
        if (ownerFaction !== playerFactionId) {
          // 非己方城市：只有交戰中的敵方城市可以途徑（作為進攻目標的中間站）
          // 非交戰方且非借道許可的城市不能途徑
          if (!atWarWith.includes(ownerFaction)) {
            const permissions = passagePermissions[playerFactionId] || [];
            if (!permissions.includes(ownerFaction)) continue;
          } else {
            // 交戰中的敵方城市也不能途徑（只能作為最終目標）
            continue;
          }
        }
      }
      visited.add(next);
      parent[next] = current;
      queue.push(next);
    }
  }
  return null; // 無法到達
}
function getMilitaryByFaction(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, faction] of Object.entries(state.factions)) out[id] = Math.max(0, faction.troops);
  for (const army of Object.values(state.armies)) out[army.factionId] = (out[army.factionId] || 0) + Math.max(0, army.troops);
  for (const pass of Object.values(state.passes || {})) out[pass.factionId] = (out[pass.factionId] || 0) + Math.max(0, pass.garrison || 0);
  return out;
}

function getFarmProductionByCity(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const farm of Object.values(state.farms)) {
    if (farm.isNewFarm) continue;
    out[farm.nodeId] = (out[farm.nodeId] || 0) + farm.production;
  }
  return out;
}

function createCityRebellion(state: GameState, factionId: string, cityId: string): void {
  const rebelCity = state.cities[cityId];
  const faction = state.factions[factionId];
  if (!rebelCity || !faction) return;
  const rebelFactionId = `rebel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  state.rebelFactions = {
    ...state.rebelFactions,
    [rebelFactionId]: {
      id: rebelFactionId,
      name: `${rebelCity.name}叛軍`,
      color: '#8B0000',
      cities: [rebelCity.id],
      capital: rebelCity.id,
      food: 5000,
      troops: rebelCity.garrisonTroops,
      isAI: true,
      isPlayer: false,
      allies: [],
      atWarWith: [factionId],
      difficulty: 1,
      ruler: '叛將',
      relations: {},
    },
  };
  state.cities[rebelCity.id] = { ...rebelCity, factionId: rebelFactionId, stability: 80, isConquered: false };
  state.factions[factionId] = {
    ...faction,
    cities: faction.cities.filter((c) => c !== rebelCity.id),
    atWarWith: [...faction.atWarWith, rebelFactionId],
  };
  state.logs = [...state.logs.slice(-50), {
    id: `log-${Date.now()}-${Math.random()}`,
    text: `${rebelCity.name}民心離散，爆發叛亂！叛軍占據該城！`,
    time: Date.now(),
    type: 'war',
  }];
}

/** 每月經濟結算：厭戰、穩定度、人口、徵兵、逃兵與民變。 */
function siegeGeneralStars(state: GameState, battle: BattleState): { stars: number; divine: boolean } {
  const army = state.armies[battle.armyId];
  const general = army?.generalTalentId ? (getEraTalents(state.era).find((t) => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId]) : null;
  return { stars: general?.strategy || 1, divine: Boolean(general?.attrs?.includes('神')) };
}

function recordSiegeLoss(state: GameState, factionId: string, enemyId: string, amount: number): void {
  const stats = state.factions[factionId]?.warStats?.[enemyId];
  if (stats && amount > 0) stats.totalTroopsLost += amount;
}

/** 施放攻守城計謀：效果即時生效，每種每場限用一次，總次數受將領智略或城級限制。 */
function applySiegeTactic(state: GameState, battleId: string, tactic: string, side: 'attack' | 'defense'): GameState {
  const battle = state.battles[battleId];
  const info = SIEGE_TACTIC_INFO[tactic];
  if (!battle || !info || info.side !== side || battle.status !== 'attacking' || battle.targetPassId) return state;
  const city = state.cities[battle.targetNodeId];
  if (!city) return state;
  const mode: SiegeMode = battle.siegeMode || 'storm';
  if (info.mode !== mode) return state;
  const used = side === 'attack' ? (battle.tactics || []) : (battle.defenseTactics || []);
  const { stars, divine } = siegeGeneralStars(state, battle);
  const points = side === 'attack' ? attackTacticPoints(stars, divine) : defenseTacticPoints(city.level);
  if (used.includes(tactic) || used.length >= points) return state;

  const next: GameState = structuredClone(state);
  const b = next.battles[battleId];
  const c = next.cities[battle.targetNodeId];
  const attackerName = next.factions[b.attackerFaction]?.name || '攻方';
  const defenderName = next.factions[c.factionId]?.name || '守方';
  let note = info.text;
  switch (tactic) {
    case '火攻': c.siegeStores = Math.max(0, cityStores(c) - 1); break;
    case '搶糧': b.attackerSupply = (b.attackerSupply ?? 0) + 1; c.siegeStores = Math.max(0, cityStores(c) - 0.5); break;
    case '離間': b.defenderMorale = Math.max(0, (b.defenderMorale ?? SIEGE.BASE_DEFENSE_MORALE) - 20); break;
    case '納叛': {
      const turned = Math.floor((c.garrisonTroops || 0) * 0.2);
      c.garrisonTroops = (c.garrisonTroops || 0) - turned;
      b.troops += turned;
      break;
    }
    case '鼓舞': b.attackerMorale = Math.min(100, (b.attackerMorale ?? 70) + 15); break;
    case '衝城': c.durability = Math.max(0, c.durability - c.maxDurability * 0.15 * Math.max(0.2, stars * 0.2)); break;
    case '水淹': {
      const drowned = Math.floor((c.garrisonTroops || 0) * 0.2);
      c.garrisonTroops = (c.garrisonTroops || 0) - drowned;
      recordSiegeLoss(next, c.factionId, b.attackerFaction, drowned);
      break;
    }
    case '勸降': {
      const met = surrenderConditionsMet(c, b);
      const success = met >= 2 || Math.random() < 0.1 * stars;
      if (success) {
        c.garrisonTroops = 0;
        c.durability = 0;
        note = `${c.name}開城請降`;
      } else {
        b.attackerMorale = Math.max(0, (b.attackerMorale ?? 70) + SIEGE.SURRENDER_FAIL_MORALE);
        note = `${c.name}拒降，我軍士氣受挫`;
      }
      break;
    }
    case '夜襲': {
      const lost = Math.floor(b.troops * 0.05);
      b.troops -= lost;
      b.attackerMorale = Math.max(0, (b.attackerMorale ?? 70) - 10);
      recordSiegeLoss(next, b.attackerFaction, c.factionId, lost);
      break;
    }
    case '劫糧': b.attackerSupply = Math.max(0, (b.attackerSupply ?? 0) - 1); break;
    case '配給': c.siegeStores = cityStores(c) + 1; break;
    case '民兵': {
      const levy = Math.floor(c.population * 0.01);
      c.population -= levy;
      c.garrisonTroops = (c.garrisonTroops || 0) + levy;
      break;
    }
    case '壘石': c.durability = Math.min(c.maxDurability, c.durability + c.maxDurability * 0.15); break;
    case '火油': {
      const lost = Math.floor(b.troops * 0.08);
      b.troops -= lost;
      recordSiegeLoss(next, b.attackerFaction, c.factionId, lost);
      break;
    }
    case '人和': b.defenderMorale = Math.min(100, (b.defenderMorale ?? SIEGE.BASE_DEFENSE_MORALE) + 15); break;
  }
  if (side === 'attack') {
    b.tactics = [...used, tactic];
    b.appliedSiegeTactics = [...(b.appliedSiegeTactics || []), tactic];
  } else {
    b.defenseTactics = [...used, tactic];
  }
  next.logs = [...next.logs.slice(-50), {
    id: `log-${Date.now()}-${Math.random()}`,
    text: `${side === 'attack' ? attackerName : defenderName}於${c.name}施「${tactic}」：${note}`,
    time: Date.now(),
    type: 'war',
  }];
  return next;
}

/** 每月圍城結算：軍糧、城內存糧、士氣、斷糧逃散；未受圍城池回補存糧。 */
function settleSiegesMonth(state: GameState): void {
  const besieged = new Set<string>();
  for (const battle of Object.values(state.battles)) {
    if (battle.status !== 'attacking' || battle.targetPassId || battle.isDeployment || battle.isReinforcement) continue;
    const city = state.cities[battle.targetNodeId];
    if (!city) continue;
    besieged.add(city.id);
    const b = { ...battle };
    const c = { ...city };
    const attackerAI = state.factions[b.attackerFaction]?.isAI;
    if (!b.siegeMode) b.siegeMode = attackerAI ? aiPreferredMode(b.troops, c.garrisonTroops || 0, c.level, b.attackerSupply ?? SIEGE.DEFAULT_SUPPLY_MONTHS, cityStores(c)) : 'storm';
    if (attackerAI && b.siegeMode === 'blockade' && (b.attackerSupply ?? 0) < cityStores(c) + 2) b.siegeMode = 'storm';
    b.defenderMorale = b.defenderMorale ?? initialDefenseMorale(c.stability);
    b.attackerMorale = b.attackerMorale ?? initialAttackMorale(state.factions[b.attackerFaction]?.warWeariness);

    c.siegeStores = Math.max(0, cityStores(c) - (b.siegeMode === 'blockade' ? SIEGE.BLOCKADE_STORES_PER_MONTH : SIEGE.STORM_STORES_PER_MONTH));
    if (c.siegeStores <= 0) {
      b.defenderMorale = Math.max(0, b.defenderMorale + SIEGE.STARVING_MORALE);
      const starved = Math.floor((c.garrisonTroops || 0) * SIEGE.STARVING_GARRISON_LOSS);
      c.garrisonTroops = (c.garrisonTroops || 0) - starved;
      recordSiegeLoss(state, c.factionId, b.attackerFaction, starved);
    }

    b.attackerSupply = Math.max(0, (b.attackerSupply ?? SIEGE.DEFAULT_SUPPLY_MONTHS) - 1);
    b.attackerMorale = Math.max(0, b.attackerMorale + SIEGE.FATIGUE_MORALE);
    if (b.attackerSupply <= 0) {
      b.attackerMorale = Math.max(0, b.attackerMorale + SIEGE.NO_SUPPLY_MORALE);
      const deserted = Math.floor(b.troops * SIEGE.NO_SUPPLY_DESERT);
      b.troops -= deserted;
      recordSiegeLoss(state, b.attackerFaction, c.factionId, deserted);
    }

    if (b.siegeMode === 'blockade' && (b.defenderMorale <= 0 || (c.siegeStores <= 0 && (c.garrisonTroops || 0) <= 0))) {
      c.garrisonTroops = 0;
      c.durability = 0;
      state.logs = [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `${c.name}糧盡援絕，開城投降。`, time: Date.now(), type: 'war' }];
    } else if (b.attackerMorale <= 0 || b.troops < 1) {
      b.status = 'retreating';
      b.progress = 0;
      b.retreatTargetStep = Math.max(0, b.currentStep - 1);
      state.logs = [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `${state.factions[b.attackerFaction]?.name || '攻方'}圍攻${c.name}士氣崩潰，被迫撤軍。`, time: Date.now(), type: 'war' }];
      const stats = state.factions[b.attackerFaction]?.warStats?.[c.factionId];
      if (stats) stats.consecutiveAttackFailures += 1;
    }
    state.battles[battle.id] = b;
    state.cities[city.id] = c;
  }
  for (const city of Object.values(state.cities)) {
    if (besieged.has(city.id)) continue;
    const max = cityStoresMax(city.level);
    const stores = cityStores(city);
    if (stores < max) state.cities[city.id] = { ...city, siegeStores: Math.min(max, stores + SIEGE.STORES_REFILL_PER_MONTH) };
  }
}

function settlePassOwnership(state: GameState): void {
  const contested = new Set(Object.values(state.battles).map((battle) => battle.targetPassId).filter(Boolean));
  for (const pass of Object.values(state.passes || {})) {
    let next = pass;
    const stationed = pass.stationedArmyId ? state.armies[pass.stationedArmyId] : undefined;
    if (pass.stationedArmyId && (!stationed || stationed.stationedAt !== pass.id || stationed.factionId !== pass.factionId)) {
      next = { ...next, stationedArmyId: undefined };
    }
    const fromOwner = state.cities[pass.from]?.factionId;
    const toOwner = state.cities[pass.to]?.factionId;
    if (fromOwner && fromOwner === toOwner && fromOwner !== pass.factionId && state.factions[fromOwner] && !contested.has(pass.id)) {
      const oldOwner = state.factions[pass.factionId];
      if (oldOwner && pass.garrison > 0) state.factions[pass.factionId] = { ...oldOwner, troops: oldOwner.troops + Math.floor(pass.garrison) };
      const leaving = next.stationedArmyId ? state.armies[next.stationedArmyId] : undefined;
      if (leaving) state.armies[leaving.id] = { ...leaving, stationedAt: oldOwner?.capital || leaving.stationedAt };
      next = { ...next, factionId: fromOwner, garrison: 0, stationedArmyId: undefined };
      state.logs = [...state.logs.slice(-50), { id: `log-${Date.now()}-${Math.random()}`, text: `${pass.name}兩側皆歸${state.factions[fromOwner].name}，關隘隨之易手。`, time: Date.now(), type: 'war' }];
    }
    if (next !== pass) state.passes[pass.id] = next;
  }
}

export function settleEconomyMonth(state: GameState): GameState {
  const monthIndex = Math.floor(state.elapsedSeconds / GAME_CONSTANTS.TIME_PER_MONTH);
  settlePassOwnership(state);
  settleSiegesMonth(state);
  const farmProductionByCity = getFarmProductionByCity(state);
  const besieged = new Set(
    Object.values(state.battles)
      .filter((battle) => (battle.status === 'arrived' || battle.status === 'attacking') && !battle.isDeployment && !battle.isReinforcement && !battle.targetPassId)
      .map((battle) => battle.targetNodeId),
  );
  const revolts: [string, string][] = [];
  for (const [factionId, original] of Object.entries(state.factions)) {
    const faction = { ...original };
    const ownArmies = Object.values(state.armies).filter((army) => army.factionId === factionId);
    const passGarrison = Object.values(state.passes || {}).filter((pass) => pass.factionId === factionId).reduce((sum, pass) => sum + Math.max(0, pass.garrison || 0), 0);
    const military = Math.max(0, faction.troops) + passGarrison + ownArmies.reduce((sum, army) => sum + Math.max(0, army.troops), 0);

    let weariness = faction.warWeariness || 0;
    const enemies = (faction.atWarWith || []).filter((id) => state.factions[id]);
    if (enemies.length === 0) {
      weariness += WEARINESS.PEACE_DECAY;
    } else {
      for (const enemyId of enemies) {
        const stats = faction.warStats?.[enemyId];
        let pressure = stats?.aggressor ? WEARINESS.AGGRESSOR_PER_WAR : WEARINESS.DEFENDER_PER_WAR;
        if (stats?.startedMonth !== undefined && monthIndex - stats.startedMonth > WEARINESS.LONG_WAR_MONTHS) pressure *= 2;
        weariness += pressure;
      }
    }
    weariness += (faction.cities || []).filter((cityId) => besieged.has(cityId)).length * WEARINESS.BESIEGED_CITY;
    const totalLost = Object.values(faction.warStats || {}).reduce((sum, stats) => sum + (stats?.totalTroopsLost || 0), 0);
    const lostDelta = Math.max(0, totalLost - (faction.warLossesCounted || 0));
    if (military + lostDelta > 0) weariness += Math.min(WEARINESS.LOSS_CAP_PER_MONTH, (lostDelta / (military + lostDelta)) * 100 * WEARINESS.PER_PERCENT_LOST);
    faction.warLossesCounted = totalLost;
    weariness = Math.max(0, Math.min(100, weariness));
    faction.warWeariness = weariness;

    const policies = state.completedPolicies[factionId] || [];
    const legalist = policies.some((id) => id.startsWith('legalist-'));
    const confucian = policies.some((id) => id.startsWith('confucian-'));
    const famine = faction.food <= 0;
    const reserve = faction.food >= troopUpkeepPerYear(military);
    const growthFactor = weariness >= WEARINESS.HEAVY_AT ? WEARINESS.HEAVY_GROWTH_FACTOR : 1;

    let mobilizable = 0;
    const recruitLimits: Record<string, number> = {};
    for (const cityId of faction.cities || []) {
      const city = state.cities[cityId];
      if (!city) continue;
      const capacity = populationCapacity(city.level, farmProductionByCity[city.nodeId] || 0);
      const target = city.isCapital ? STABILITY.CAPITAL_TARGET : STABILITY.TARGET;
      let stability = city.stability ?? 100;
      stability += Math.sign(target - stability) * Math.min(STABILITY.DRIFT_PER_MONTH, Math.abs(target - stability));
      if (famine) stability += STABILITY.FAMINE;
      stability += corveeStabilityPerMonth(city.corveeRate);
      if (legalist) stability += STABILITY.LEGALIST;
      if (confucian) stability += STABILITY.CONFUCIAN;
      if (besieged.has(cityId)) stability += STABILITY.BESIEGED;
      if (city.population > capacity) stability += STABILITY.OVERCAP;
      if (weariness >= WEARINESS.HEAVY_AT) stability += STABILITY.WEARY;
      if (reserve) stability += STABILITY.FOOD_RESERVE;
      stability = Math.max(0, Math.min(100, stability));

      let population = city.population + monthlyGrowth(city.population, capacity, growthFactor * stabilityFactor(stability));
      if (stability < STABILITY.OUTFLOW_BELOW) population -= population * STABILITY.OUTFLOW_PER_MONTH;
      if (weariness >= WEARINESS.COLLAPSE_AT) population -= population * WEARINESS.COLLAPSE_POP_DECLINE;
      population = Math.max(100, population);

      state.cities[cityId] = {
        ...city,
        stability: Math.round(stability * 10) / 10,
        population: Math.round(population),
        isConquered: city.isConquered && stability < target ? true : false,
      };
      const corvee = city.corveeRate ?? ECONOMY.DEFAULT_CORVEE;
      mobilizable += mobilizationCap(population, corvee);
      recruitLimits[cityId] = monthlyRecruitLimit(population, corvee, stability);
      if (!city.isCapital && stability < STABILITY.REVOLT_BELOW) {
        const chance = STABILITY.REVOLT_CHANCE_PER_MONTH * (weariness >= WEARINESS.COLLAPSE_AT ? 2 : 1);
        if (Math.random() < chance) revolts.push([factionId, cityId]);
      }
    }

    const limitSum = Object.values(recruitLimits).reduce((a, b) => a + b, 0);
    const recruit = Math.floor(Math.max(0, Math.min(mobilizable - military, limitSum)));
    if (recruit > 0 && limitSum > 0) {
      for (const [cityId, limit] of Object.entries(recruitLimits)) {
        const city = state.cities[cityId];
        state.cities[cityId] = { ...city, population: Math.max(100, Math.round(city.population - recruit * (limit / limitSum))) };
      }
      const armyCap = getEraConfig(state.era).factions[factionId]?.armyCap ?? Infinity;
      faction.troops = Math.min(armyCap, faction.troops + recruit);
    }

    if (weariness >= WEARINESS.DESERT_AT) {
      const rate = weariness >= WEARINESS.HEAVY_AT ? WEARINESS.HEAVY_DESERT_RATE : WEARINESS.DESERT_RATE;
      let deserted = Math.floor(Math.max(0, faction.troops) * rate);
      faction.troops = Math.max(0, faction.troops - deserted);
      for (const army of ownArmies) {
        const loss = Math.floor(army.troops * rate);
        if (loss <= 0) continue;
        const troops = army.troops - loss;
        state.armies[army.id] = { ...state.armies[army.id], troops, unitComposition: getScaledComposition(state.armies[army.id], troops) };
        deserted += loss;
      }
      const home = state.cities[faction.capital];
      if (home && deserted > 0) state.cities[home.id] = { ...home, population: home.population + deserted };
    }
    state.factions[factionId] = faction;
  }
  for (const [factionId, cityId] of revolts) createCityRebellion(state, factionId, cityId);
  return state;
}

function tickGame(state: GameState, deltaSeconds: number): GameState {
  // 月度結算會修改城池、軍隊、朝臣、外交與通知等多層集合。僅複製第一層
  // Record 會讓舊 state 與新 state 共用巢狀參照，後續確認通知或外交操作便可能
  // 將畫面覆寫回較早的快照。每次 tick 必須自成一份完整且可變的工作快照。
  let newState: GameState = structuredClone(state);

  // Update elapsed time
  newState.elapsedSeconds = state.elapsedSeconds + deltaSeconds;

  // Update game date (30 seconds = 1 month)
  const totalMonths = Math.floor(newState.elapsedSeconds / GAME_CONSTANTS.TIME_PER_MONTH);
  const monthsElapsed = totalMonths - Math.floor(state.elapsedSeconds / GAME_CONSTANTS.TIME_PER_MONTH);
  if (monthsElapsed > 0) {
    let newMonth = state.gameMonth + monthsElapsed;
    let newYear = state.gameYear;
    while (newMonth > 12) {
      newMonth -= 12;
      newYear++;
    }
    newState.gameMonth = newMonth;
    newState.gameYear = newYear;

    // === 君主壽命+宗府系統 ===
    const yearChanged = newYear !== state.gameYear;
    for (const [factionId, faction] of Object.entries(newState.factions)) {
      const factionConfig = getEraConfig(newState.era).factions[factionId];
      if (!factionConfig) continue;
      let updatedFaction = { ...faction };
      let rulerDied = false;
      // 舊存檔的無固定逝世年份君主補入一次性的 65–70 歲壽命，之後不再重新抽取。
      if (!updatedFaction.rulerDeathYear && !updatedFaction.rulerDeathAge) {
        updatedFaction.rulerDeathAge = 65 + Math.floor(Math.random() * 6);
      }
      // 每年君主年齡+1
      if (yearChanged) {
        updatedFaction.rulerAge = faction.rulerAge + 1;
      }
      // 宗府子嗣年齡+1
      if (yearChanged && updatedFaction.royalFamily) {
        updatedFaction.royalFamily = {
          ...updatedFaction.royalFamily,
          children: updatedFaction.royalFamily.children.map(c => ({ ...c, age: c.age + 1 })),
          consorts: updatedFaction.royalFamily.consorts.map(c => ({ ...c, age: c.age + 1 })),
        };
      }
      // 年滿十四歲的宗府子嗣可直接作為皇家人才進入閒置名單；不佔一般禮賢館／學府容量，且不可驅逐。
      if (updatedFaction.royalFamily) {
        const children = updatedFaction.royalFamily.children.map((child) => {
          if (child.age < 14) return child;
          const talentId = child.talentId || `royal-child-${factionId}-${child.id}`;
          const attrs = child.attrs.length > 0 ? child.attrs : ['儒'];
          const existing = newState.recruitedTalents[talentId];
          newState.recruitedTalents[talentId] = existing
            ? { ...existing, name: child.name, faction: factionId, attrs, age: child.age, source: 'royal' }
            : {
              id: talentId,
              name: child.name,
              faction: factionId,
              attrs,
              age: child.age,
              strategy: 3,
              abilities: generateTalentAbilities(attrs, 3),
              source: 'royal',
            };
          const currentAssignments = newState.courtTalents[factionId] || [];
          if (!currentAssignments.some((assignment) => assignment.talentId === talentId)) {
            newState.courtTalents[factionId] = [...currentAssignments, { talentId, role: 'idle', yearAppointed: newState.gameYear }];
          }
          return { ...child, talentId };
        });
        updatedFaction.royalFamily = { ...updatedFaction.royalFamily, children };
      }
      // 君主逝世檢查
      // 1. 固定逝世年份（安/大祁/殷）
      if (factionConfig.rulerDeathYear && newYear >= factionConfig.rulerDeathYear) {
        if (faction.ruler === factionConfig.ruler) {
          rulerDied = true;
        }
      }
      // 2. 無固定史實逝世年份的君主依本局固定壽命於 65–70 歲逝世。
      if (!factionConfig.rulerDeathYear && yearChanged && updatedFaction.rulerAge >= (updatedFaction.rulerDeathAge || 70)) {
        rulerDied = true;
      }
      if (rulerDied) {
        // 確定繼承人
        let successorName = factionConfig.successorRuler;
        const royalFamily = updatedFaction.royalFamily;
        let successorChild: RoyalChild | undefined;
        // 如果有儲君，使用儲君
        if (royalFamily.heir) {
          const heirChild = royalFamily.children.find(c => c.id === royalFamily.heir);
          if (heirChild && heirChild.age >= 14) {
            successorName = heirChild.name;
            successorChild = heirChild;
          }
        }
        // 如果沒有指定儲君或儲君未�14歲，找最年長的公子
        if (!successorName || (royalFamily.heir && royalFamily.children.find(c => c.id === royalFamily.heir)?.age && royalFamily.children.find(c => c.id === royalFamily.heir)!.age < 14)) {
          const eligibleChildren = royalFamily.children
            .filter(c => c.age >= 14)
            .sort((a, b) => b.age - a.age);
          if (eligibleChildren.length > 0) {
            successorName = eligibleChildren[0].name;
            successorChild = eligibleChildren[0];
          }
        }
        if (successorName && successorName !== faction.ruler) {
          updatedFaction.ruler = successorName;
          updatedFaction.rulerAge = updatedFaction.rulerAge - faction.rulerAge + (factionConfig.rulerAge || 0); // 重置年齡為新君主年齡
          // 新君主年齡：如果是宗府子嗣繼承，用子嗣年齡；否則用預設
          if (successorChild) {
            updatedFaction.rulerAge = successorChild.age;
            // 儲君或最年長子嗣即位時必須完整沿用既有性別，女性繼承人同樣合法。
            updatedFaction.rulerGender = successorChild.gender;
            const successorTalentId = successorChild.talentId || `royal-child-${factionId}-${successorChild.id}`;
            const successorTalentIds = new Set([
              successorTalentId,
              ...getEraConfig(newState.era).talents
                .filter((talent) => talent.faction === factionId && talent.name === successorName)
                .map((talent) => talent.id),
              ...Object.values(newState.recruitedTalents)
                .filter((talent) => talent.faction === factionId && talent.name === successorName)
                .map((talent) => talent.id),
            ]);
            newState.courtTalents[factionId] = (newState.courtTalents[factionId] || []).filter((assignment) => !successorTalentIds.has(assignment.talentId));
            newState.recruitedTalents = Object.fromEntries(
              Object.entries(newState.recruitedTalents).filter(([talentId]) => !successorTalentIds.has(talentId)),
            );
            newState.armies = Object.fromEntries(Object.entries(newState.armies).map(([armyId, army]) => [
              armyId,
              army.generalTalentId && successorTalentIds.has(army.generalTalentId) ? { ...army, generalTalentId: undefined } : army,
            ]));
          }
          // 大祁例外：蕭恩開即位後前兩個孩子是蕭午鎮與蕭午鈴
          if (factionId === 'xiao' && successorName === '蕭恩開') {
            updatedFaction.rulerGender = 'male';
            updatedFaction.rulerDeathYear = undefined;
            // 清空宗府（新君主有自己的宗府）
            updatedFaction.royalFamily = {
              consorts: [],
              children: [
                { id: `royal-${factionId}-wuzhen`, name: '蕭午鎮', gender: 'male', age: 0, attrs: ['兵'], isHeir: false },
                { id: `royal-${factionId}-wuling`, name: '蕭午鈴', gender: 'female', age: 0, attrs: ['儒'], isHeir: false },
              ],
              heir: undefined,
              monthsSinceLastSearch: 0,
              pendingConsort: undefined,
            };
          } else {
            // 新君主清空宗府
            updatedFaction.royalFamily = {
              consorts: [],
              children: [],
              heir: undefined,
              monthsSinceLastSearch: 0,
              pendingConsort: undefined,
            };
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${faction.name}君主${factionConfig.ruler}逝世，${successorName}繼位`,
            time: Date.now(),
            type: 'info',
          }];
        }
      }
      // 宗府生子：四十歲後機率減半、五十歲後固定為 5%，每位君主至多十二名子嗣。
      if (yearChanged && updatedFaction.royalFamily && updatedFaction.royalFamily.consorts.length > 0 && updatedFaction.royalFamily.children.length < 12) {
        const birthChance = updatedFaction.rulerAge > 50 ? 0.05 : updatedFaction.rulerAge > 40 ? 0.15 : 0.30;
        if (Math.random() < birthChance) {
          const rulerSurname = updatedFaction.ruler.charAt(0);
          const childGender = Math.random() < 0.5 ? 'male' : 'female';
          const childGiven = getRoyalGivenName(childGender);
          const childName = rulerSurname + childGiven;
          const childAttrs = [['兵'], ['儒'], ['法']][Math.floor(Math.random() * 3)];
          const childId = `royal-${factionId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          updatedFaction.royalFamily = {
            ...updatedFaction.royalFamily,
            children: [...updatedFaction.royalFamily.children, {
              id: childId,
              name: childName,
              gender: childGender,
              age: 0,
              attrs: childAttrs,
              isHeir: false,
            }],
          };
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${faction.name}宗府誕下${childGender === 'male' ? '公子' : '公主'}${childName}`,
            time: Date.now(),
            type: 'info',
          }];
          if (factionId === newState.playerFactionId) {
            newState.pendingRoyalBirthNotification = { factionId, childId, childName, gender: childGender };
            newState.phase = 'paused';
          }
        }
      }
      // 宗府每月尋訪冷卻計數
      if (updatedFaction.royalFamily) {
        updatedFaction.royalFamily = {
          ...updatedFaction.royalFamily,
          monthsSinceLastSearch: updatedFaction.royalFamily.monthsSinceLastSearch + monthsElapsed,
        };
      }
      newState.factions[factionId] = updatedFaction;
    }

    newState = processRestorationRebellions(newState);

    // 歷史人才在指定年份出現；新局略過的延後人物不可永久遺失。
    if (yearChanged) {
      for (const talent of getEraTalents(newState.era)) {
        if (!talent.unlockYear || talent.unlockYear > newYear || !newState.factions[talent.faction]) continue;
        // 同名宗府儲君已即位時，固定人物資料不能在同一輪年度結算中重新寫回朝臣名冊。
        if (newState.factions[talent.faction].ruler === talent.name) continue;
        const assignments = newState.courtTalents[talent.faction] || [];
        if (assignments.some((assignment) => assignment.talentId === talent.id)) continue;
        if (getFactionTalentCount(newState, talent.faction) >= TALENT_CAPACITY) {
          // 滿員時不刪除既有人才，也不將歷史人物永久標記為已取得；日後若有空位，仍可入仕。
          if (newYear === talent.unlockYear) {
            const factionName = newState.factions[talent.faction]?.name || talent.faction;
            newState.logs = [...newState.logs.slice(-50), {
              id: `historical-talent-capacity-${talent.id}-${newYear}`,
              text: `${factionName}禮賢館已滿（${TALENT_CAPACITY}/${TALENT_CAPACITY}），${talent.name}暫未入仕。`,
              time: Date.now(),
              type: 'info',
            }];
          }
          continue;
        }
        newState.courtTalents[talent.faction] = [
          ...assignments,
          { talentId: talent.id, role: 'idle', yearAppointed: newYear },
        ];
        const factionName = newState.factions[talent.faction]?.name || talent.faction;
        newState.logs = [...newState.logs.slice(-50), {
          id: `historical-talent-${talent.id}-${newYear}`,
          text: `${factionName}人才${talent.name}入仕，現可於朝堂任用。`,
          time: Date.now(),
          type: 'info',
        }];
      }
    }

    // 人才年齡死亡系統
    for (const [factionId, assignments] of Object.entries(newState.courtTalents)) {
      const surviving: TalentAssignment[] = [];
      for (const assignment of assignments) {
      const talent = getEraTalents(newState.era).find(t => t.id === assignment.talentId) || newState.recruitedTalents[assignment.talentId];
        if (!talent || !(talent as any).age || !assignment.yearAppointed) {
          surviving.push(assignment);
          continue;
        }
        const yearsSinceAppointment = newYear - assignment.yearAppointed;
        const currentAge = (talent as any).age + yearsSinceAppointment;
        let deathChance = 0;
        if (currentAge >= 60) {
          // 60歲以上：上任後5-20年隨機逝世
          if (yearsSinceAppointment >= 5) {
 deathChance = 0.02; // 每月2%機率
          }
        } else if (currentAge >= 40) {
          // 40歲以上：上任後10-20年隨機逝世
          if (yearsSinceAppointment >= 10) {
            deathChance = 0.015; // 每月1.5%機率
          }
        }
        if (deathChance > 0 && Math.random() < deathChance) {
          // 人才逝世
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${(talent as any).name}逝世，享年${currentAge}歲`,
            time: Date.now(),
            type: 'info',
          }];
          // 若為將領，清除軍隊的將領任命
          if (assignment.role === 'general' && assignment.armyId) {
            const army = newState.armies[assignment.armyId];
            if (army) {
              newState.armies[assignment.armyId] = { ...army, generalTalentId: undefined };
            }
          }
          // 僅在我國具正式職位的朝臣逝世時中止時間，保留玩家補任空缺的決策權。
          if (factionId === newState.playerFactionId && assignment.role === 'minister' && assignment.officeId) {
            const officeName = (FACTION_OFFICES[factionId] || []).find((office: any) => office.id === assignment.officeId)?.name || '朝臣';
            newState.pendingMinisterDeathNotification = {
              talentName: (talent as any).name || assignment.talentId,
              officeName,
              factionId,
            };
            newState.phase = 'paused';
          }
        } else {
          surviving.push(assignment);
        }
      }
      newState.courtTalents[factionId] = surviving;
    }

    // 學府系統：每月生成新來訪人才（只為玩家政權）
    if (newState.playerFactionId) {
      const surnames = RANDOM_SURNAMES;
      const givenNames = RANDOM_GIVEN_NAMES;
      const attrsPool = RANDOM_ATTRS;
      const count = 2 + Math.floor(Math.random() * 2);
      const newVisitors: AcademyVisitor[] = [];
      for (let i = 0; i < count; i++) {
        const surname = surnames[Math.floor(Math.random() * surnames.length)];
        const given = givenNames[Math.floor(Math.random() * givenNames.length)];
        const attrs = attrsPool[Math.floor(Math.random() * attrsPool.length)];
        newVisitors.push({
          id: `visitor-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: surname + given,
          attrs,
          faction: newState.playerFactionId,
          arrivedYear: newYear,
          arrivedMonth: newMonth,
        });
      }
      newState.academyVisitors = [...newState.academyVisitors, ...newVisitors];
    }

    for (let month = 0; month < monthsElapsed; month += 1) {
      newState = settleEconomyMonth(newState);
    }
  }

  // 糧草按秒線性入帳；人口、兵源、穩定度與厭戰於每月結算。
  const secondsPerYear = GAME_CONSTANTS.TIME_PER_MONTH * 12;
  const militaryByFaction = getMilitaryByFaction(newState);
  const farmProductionByCity = getFarmProductionByCity(newState);
  for (const [factionId, faction] of Object.entries(newState.factions)) {
    let foodPerYear = 0;
    for (const cityId of faction.cities || []) {
      const city = newState.cities[cityId];
      if (!city) continue;
      foodPerYear += ((farmProductionByCity[city.nodeId] || 0) + GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION) * foodStabilityFactor(city.stability);
    }
    foodPerYear -= troopUpkeepPerYear(militaryByFaction[factionId] || 0);
    newState.factions[factionId] = {
      ...faction,
      food: Math.max(0, faction.food + (foodPerYear / secondsPerYear) * deltaSeconds),
    };
  }

  // Update road construction
  for (const [roadId, road] of Object.entries(newState.roads)) {
    if (!road.isBuilt) {
      const newProgress = road.buildProgress + (100 / GAME_CONSTANTS.ROAD_BUILD_TIME) * deltaSeconds;
      if (newProgress >= 100) {
        newState.roads[roadId] = { ...road, isBuilt: true, buildProgress: 100 };
      } else {
        newState.roads[roadId] = { ...road, buildProgress: newProgress };
      }
    }
  }

  // Update city construction/upgrade
  const BUILD_TIME = GAME_CONSTANTS.CITY_BUILD_TIME; // 城池建造/升級時間
  for (const [cityId, city] of Object.entries(newState.cities)) {
    if (city.isUpgrading) {
      // 早期存檔可能缺少 buildProgress；未提供時一律從 0% 續算，不能讓工程
      // 永久卡在施工中。並將工程類型與舊旗標一起判定，避免新城誤套升級規則。
      const currentProgress = Math.max(0, Math.min(100, city.buildProgress ?? 0));
      const cityBuildSeconds = city.isNewCity || city.constructionType === 'new-city' ? BUILD_TIME : cityUpgradeSeconds(city.level);
      const newProgress = currentProgress + (100 / cityBuildSeconds) * deltaSeconds;
      if (newProgress >= 100) {
        // 完成建造/升級
        if (city.isNewCity || city.constructionType === 'new-city') {
          // 新建城池完成
          newState.cities[cityId] = {
            ...city,
            isUpgrading: false,
            isNewCity: false,
            constructionType: undefined,
            buildProgress: 100,
          };
          newState.logs = [...newState.logs.slice(-50), {
            id: `city-complete-${cityId}-${Date.now()}`,
            text: `${city.name}落成，已納入我國城池與道路網。`,
            time: Date.now(),
            type: 'build',
          }];
        } else {
          // 升級完成
          const newLevel = city.level + 1;
          const newMaxDurability = GAME_CONSTANTS.CITY_BASE_DURABILITY * (1 + (newLevel - 1) * GAME_CONSTANTS.CITY_DURABILITY_PER_LEVEL);
          newState.cities[cityId] = {
            ...city,
            level: newLevel,
            maxDurability: newMaxDurability,
            durability: Math.min(city.durability + (newMaxDurability - city.maxDurability), newMaxDurability),
            isUpgrading: false,
            buildProgress: 100,
            garrisonTroops: (city.garrisonTroops || 0) + 500,  // 每升一級+500守軍
          };
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${city.name}升級至${newLevel}級`,
            time: Date.now(),
            type: 'build',
          }];
          const cityFaction = newState.factions[city.factionId];
          if (cityFaction?.isAI) {
            const progress = cityFaction.aiDevelopment || { cityUpgradesCompleted: 0, farmInvestmentsCompleted: 0, upgradedCityIds: [] };
            newState.factions[city.factionId] = {
              ...cityFaction,
              aiDevelopment: {
                ...progress,
                cityUpgradesCompleted: progress.cityUpgradesCompleted + 1,
                upgradedCityIds: Array.from(new Set([...progress.upgradedCityIds, cityId])),
              },
            };
          }
        }
      } else {
        newState.cities[cityId] = { ...city, buildProgress: newProgress };
      }
    }
  }

  // Update farm construction/upgrade
  const FARM_BUILD_TIME = GAME_CONSTANTS.FARM_BUILD_TIME; // 農田建造/升級時間
  for (const [farmId, farm] of Object.entries(newState.farms)) {
    if (farm.isUpgrading && farm.buildProgress !== undefined) {
      const newProgress = farm.buildProgress + (100 / FARM_BUILD_TIME) * deltaSeconds;
      if (newProgress >= 100) {
        if (farm.isNewFarm) {
          // 新建農田完成
          newState.farms[farmId] = { ...farm, isNewFarm: false, isUpgrading: false, buildProgress: 100 };
        } else {
          // 升級完成
          newState.farms[farmId] = { ...farm, level: farm.level + 1, production: farm.production * 2, isUpgrading: false, buildProgress: 100 };
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `農田升級，產出翻倍`,
            time: Date.now(),
            type: 'build',
          }];
        }
        const farmFaction = newState.factions[farm.factionId];
        if (farmFaction?.isAI) {
          const progress = farmFaction.aiDevelopment || { cityUpgradesCompleted: 0, farmInvestmentsCompleted: 0, upgradedCityIds: [] };
          newState.factions[farm.factionId] = {
            ...farmFaction,
            aiDevelopment: { ...progress, farmInvestmentsCompleted: progress.farmInvestmentsCompleted + 1 },
          };
        }
      } else {
        newState.farms[farmId] = { ...farm, buildProgress: newProgress };
      }
    }
  }

  // Update village upgrade progress
  const VILLAGE_UPGRADE_TIME = GAME_CONSTANTS.VILLAGE_UPGRADE_TIME; // 60秒 = 2個月
  for (const [villageId, village] of Object.entries(newState.villages)) {
    if (village.isUpgrading && village.upgradeProgress !== undefined) {
      const newProgress = village.upgradeProgress + (100 / VILLAGE_UPGRADE_TIME) * deltaSeconds;
      if (newProgress >= 100) {
        // 升級完成
        if (village.level >= 3) {
          // 三級後變成一級城鎮
          const faction = newState.factions[village.ownerFactionId!];
          if (faction) {
            const newCityId = `city-${villageId}`;
            const maxDurability = GAME_CONSTANTS.CITY_BASE_DURABILITY;
            const newCity: CityState = {
              id: newCityId,
              nodeId: newCityId,
              factionId: village.ownerFactionId!,
              name: village.name,
              level: 1,
              durability: maxDurability,
              maxDurability,
              isCapital: false,
              x: village.x,
              y: village.y,
              buildProgress: 100,
              isUpgrading: false,
              garrisonTroops: 500,  // 一級城池500守軍
              population: 1000,  // 一級城池1000人口
              populationBaseline: 1000,
              corveeRate: 15,  // 預設傜役率15%
              stability: 100,  // 初始穩定度100%
            };
            // 確保新城鎮有道路連接到原連接的城鎮
            if (village.connectedCityId) {
              const roadId = `road-${village.connectedCityId}-${newCityId}`;
              const existingRoad = Object.values(newState.roads).find(r =>
                (r.from === village.connectedCityId && r.to === newCityId) ||
                (r.from === newCityId && r.to === village.connectedCityId)
              );
              if (!existingRoad) {
                newState.roads = {
                  ...newState.roads,
                  [roadId]: { id: roadId, from: village.connectedCityId!, to: newCityId, buildProgress: 100, factionId: village.ownerFactionId!, isBuilt: true },
                };
              }
            }
            // 從野村列表移除，加入城池
            const newVillages = { ...newState.villages };
            delete newVillages[villageId];
            newState.villages = newVillages;
            newState.cities = {
              ...newState.cities,
              [newCityId]: newCity,
            };
            newState.factions = {
              ...newState.factions,
              [village.ownerFactionId!]: { ...faction, cities: [...faction.cities, newCityId] },
            };
            newState.logs = [...newState.logs.slice(-50), {
              id: `log-${Date.now()}-${Math.random()}`,
              text: `${village.name}已發展為城鎮！`,
              time: Date.now(),
              type: 'build',
            }];
          }
        } else {
          // 1→2 或 2→3 升級
          newState.villages = {
            ...newState.villages,
            [villageId]: { ...village, level: village.level + 1, isUpgrading: false, upgradeProgress: 100 },
          };
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${village.name}升級至${village.level + 1}級`,
            time: Date.now(),
            type: 'build',
          }];
        }
      } else {
        newState.villages = { ...newState.villages, [villageId]: { ...village, upgradeProgress: newProgress } };
      }
    }
  }

  // Update diplomacy actions
  const diplomacyToRemove: string[] = [];
  for (const [actionId, diplomacy] of Object.entries(newState.diplomacyActions)) {
    const envoyName = diplomacy.envoyName || getDiplomaticEnvoyName(newState, diplomacy.fromFaction, diplomacy.ministerId);
    // 舊存檔及舊版已建立任務於下一次更新後補齊使臣姓名。
    if (!diplomacy.envoyName) newState.diplomacyActions[actionId] = { ...diplomacy, envoyName };
    const newProgress = diplomacy.progress + (100 / diplomacy.duration) * deltaSeconds;
    if (newProgress >= 100) {
      // Complete diplomacy action
      if (diplomacy.type === 'breakAlliance') {
        if (newState.factions[diplomacy.fromFaction]) {
          newState.factions[diplomacy.fromFaction] = {
          ...newState.factions[diplomacy.fromFaction]!,
          allies: newState.factions[diplomacy.fromFaction]!.allies.filter(a => a !== diplomacy.toFaction),
        };}
        if (newState.factions[diplomacy.toFaction]) {
          newState.factions[diplomacy.toFaction] = {
          ...newState.factions[diplomacy.toFaction]!,
          allies: newState.factions[diplomacy.toFaction]!.allies.filter(a => a !== diplomacy.fromFaction),
        };}
      } else if (diplomacy.type === 'peace') {
        // Probabilistic peace: 60% chance of success
        const peaceSuccess = Math.random() > 0.4;
        if (peaceSuccess) {
          if (newState.factions[diplomacy.fromFaction]) {
            newState.factions[diplomacy.fromFaction] = {
              ...newState.factions[diplomacy.fromFaction]!,
              atWarWith: newState.factions[diplomacy.fromFaction]!.atWarWith.filter(w => w !== diplomacy.toFaction),
              food: newState.factions[diplomacy.fromFaction]!.food + (diplomacy.foodOffer || 0),
              troops: newState.factions[diplomacy.fromFaction]!.troops + (diplomacy.troopsOffer || 0),
            };
          }
          if (newState.factions[diplomacy.toFaction]) {
            newState.factions[diplomacy.toFaction] = {
              ...newState.factions[diplomacy.toFaction]!,
              atWarWith: newState.factions[diplomacy.toFaction]!.atWarWith.filter(w => w !== diplomacy.fromFaction),
              food: newState.factions[diplomacy.toFaction]!.food - (diplomacy.foodOffer || 0),
              troops: newState.factions[diplomacy.toFaction]!.troops - (diplomacy.troopsOffer || 0),
            };
          }
          // 求和成功後好感度+10
          if (newState.factions[diplomacy.fromFaction] && newState.factions[diplomacy.toFaction]) {
            const fromRel = newState.factions[diplomacy.fromFaction]!.relations[diplomacy.toFaction] ?? 20;
            const toRel = newState.factions[diplomacy.toFaction]!.relations[diplomacy.fromFaction] ?? 20;
            // 戰爭結束後，雙方進入12個月休戰期。
            const cooldownTime = gameClockMs(newState) + PEACE_TRUCE_DURATION_MS;
            // 清除戰爭評分追蹤
            const fromWS = { ...(newState.factions[diplomacy.fromFaction]!.warStats || {}) };
            delete fromWS[diplomacy.toFaction];
            const toWS = { ...(newState.factions[diplomacy.toFaction]!.warStats || {}) };
            delete toWS[diplomacy.fromFaction];
            // 設置冷卻
            const fromCooldown = { ...(newState.factions[diplomacy.fromFaction]!.peaceCooldownUntil || {}) };
            fromCooldown[diplomacy.toFaction] = cooldownTime;
            const toCooldown = { ...(newState.factions[diplomacy.toFaction]!.peaceCooldownUntil || {}) };
            toCooldown[diplomacy.fromFaction] = cooldownTime;
            newState.factions[diplomacy.fromFaction] = {
              ...newState.factions[diplomacy.fromFaction]!,
              relations: { ...newState.factions[diplomacy.fromFaction]!.relations, [diplomacy.toFaction]: Math.min(100, fromRel + 10) },
              warStats: fromWS,
              peaceCooldownUntil: fromCooldown,
            };
            newState.factions[diplomacy.toFaction] = {
              ...newState.factions[diplomacy.toFaction]!,
              relations: { ...newState.factions[diplomacy.toFaction]!.relations, [diplomacy.fromFaction]: Math.min(100, toRel + 10) },
              warStats: toWS,
              peaceCooldownUntil: toCooldown,
            };
          }
          stopArmiesAfterPeace(newState, diplomacy.fromFaction, diplomacy.toFaction);
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${newState.factions[diplomacy.fromFaction]?.name || ''}與${newState.factions[diplomacy.toFaction]?.name || ''}議和成功`,
            time: Date.now(),
            type: 'diplo',
          }];
          // 如果 AI 對玩家求和成功，暫停並通知
          if (diplomacy.toFaction === newState.playerFactionId && !newState.factions[diplomacy.fromFaction]?.isPlayer) {
            newState.pendingDiplomacyNotification = {
              fromFactionId: diplomacy.fromFaction,
              fromFactionName: newState.factions[diplomacy.fromFaction]?.name || '',
              toFactionId: diplomacy.toFaction,
              diploType: 'peace',
              envoyName,
              message: `${newState.factions[diplomacy.fromFaction]?.name || ''}使臣${envoyName}向我國求和成功！`,
            };
            newState.phase = 'paused';
          }
        } else {
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${newState.factions[diplomacy.fromFaction]?.name || ''}的求和被拒絕`,
            time: Date.now(),
            type: 'diplo',
          }];
        }
      } else if (diplomacy.type === 'alliance') {
        // 結盟完成
        if (newState.factions[diplomacy.fromFaction] && newState.factions[diplomacy.toFaction]) {
          newState.factions[diplomacy.fromFaction] = {
            ...newState.factions[diplomacy.fromFaction]!,
            allies: [...newState.factions[diplomacy.fromFaction]!.allies, diplomacy.toFaction],
          };
          newState.factions[diplomacy.toFaction] = {
            ...newState.factions[diplomacy.toFaction]!,
            allies: [...newState.factions[diplomacy.toFaction]!.allies, diplomacy.fromFaction],
          };
          newState.passagePermissions = setMutualPassagePermissions(
            newState.passagePermissions,
            diplomacy.fromFaction,
            diplomacy.toFaction,
            true,
          );
        }
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[diplomacy.fromFaction]?.name || ''}與${newState.factions[diplomacy.toFaction]?.name || ''}正式結盟`,
          time: Date.now(),
          type: 'diplo',
        }];
        // 如果 AI 與玩家結盟，暫停並通知
          if (diplomacy.toFaction === newState.playerFactionId && !newState.factions[diplomacy.fromFaction]?.isPlayer) {
            newState.pendingDiplomacyNotification = {
              fromFactionId: diplomacy.fromFaction,
              fromFactionName: newState.factions[diplomacy.fromFaction]?.name || '',
              toFactionId: diplomacy.toFaction,
              diploType: 'alliance',
              envoyName,
              message: `${newState.factions[diplomacy.fromFaction]?.name || ''}使臣${envoyName}到訪，與我國正式結盟！`,
            };
          newState.phase = 'paused';
        }
      } else if (diplomacy.type === 'befriend') {
        // 示好完成：隨機提高20-80好感度
        const relationGain = 20 + Math.floor(Math.random() * 61); // 20-80
        if (newState.factions[diplomacy.fromFaction] && newState.factions[diplomacy.toFaction]) {
          const fromRel = newState.factions[diplomacy.fromFaction]!.relations[diplomacy.toFaction] ?? 20;
          const toRel = newState.factions[diplomacy.toFaction]!.relations[diplomacy.fromFaction] ?? 20;
          newState.factions[diplomacy.fromFaction] = {
            ...newState.factions[diplomacy.fromFaction]!,
            relations: { ...newState.factions[diplomacy.fromFaction]!.relations, [diplomacy.toFaction]: Math.min(100, fromRel + relationGain) },
          };
          newState.factions[diplomacy.toFaction] = {
            ...newState.factions[diplomacy.toFaction]!,
            relations: { ...newState.factions[diplomacy.toFaction]!.relations, [diplomacy.fromFaction]: Math.min(100, toRel + relationGain) },
          };
        }
        // 如果 AI 向玩家示好成功，暫停並通知
          if (diplomacy.toFaction === newState.playerFactionId && !newState.factions[diplomacy.fromFaction]?.isPlayer) {
            newState.pendingDiplomacyNotification = {
              fromFactionId: diplomacy.fromFaction,
              fromFactionName: newState.factions[diplomacy.fromFaction]?.name || '',
              toFactionId: diplomacy.toFaction,
              diploType: 'befriend',
              envoyName,
              message: `${newState.factions[diplomacy.fromFaction]?.name || ''}使臣${envoyName}到訪示好，好感度+${relationGain}！`,
            };
          newState.phase = 'paused';
        }
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[diplomacy.fromFaction]?.name || ''}向${newState.factions[diplomacy.toFaction]?.name || ''}示好成功，好感度+${relationGain}`,
          time: Date.now(),
          type: 'diplo',
        }];
        newState = recordBaiJingyiColdRainEnvoy(newState, diplomacy.fromFaction, diplomacy.toFaction);
      } else if (diplomacy.type === 'break') {
        // 斷交完成：解除同盟關係
        if (newState.factions[diplomacy.fromFaction] && newState.factions[diplomacy.toFaction]) {
          newState.factions[diplomacy.fromFaction] = {
            ...newState.factions[diplomacy.fromFaction]!,
            allies: newState.factions[diplomacy.fromFaction]!.allies.filter(a => a !== diplomacy.toFaction),
          };
          newState.factions[diplomacy.toFaction] = {
            ...newState.factions[diplomacy.toFaction]!,
            allies: newState.factions[diplomacy.toFaction]!.allies.filter(a => a !== diplomacy.fromFaction),
          };
          newState.passagePermissions = setMutualPassagePermissions(
            newState.passagePermissions,
            diplomacy.fromFaction,
            diplomacy.toFaction,
            false,
          );
          newState = returnArmiesFromFormerAlly(newState, diplomacy.fromFaction, diplomacy.toFaction);
          newState = returnArmiesFromFormerAlly(newState, diplomacy.toFaction, diplomacy.fromFaction);
        }
        // 如果 AI 對玩家對玩家斷交，暫停並通知
          if (diplomacy.toFaction === newState.playerFactionId && !newState.factions[diplomacy.fromFaction]?.isPlayer) {
            newState.pendingDiplomacyNotification = {
              fromFactionId: diplomacy.fromFaction,
              fromFactionName: newState.factions[diplomacy.fromFaction]?.name || '',
              toFactionId: diplomacy.toFaction,
              diploType: 'break',
              envoyName,
              message: `${newState.factions[diplomacy.fromFaction]?.name || ''}使臣${envoyName}告知我國正式斷交，解除同盟關係！`,
            };
          newState.phase = 'paused';
        }
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[diplomacy.fromFaction]?.name || ''}與${newState.factions[diplomacy.toFaction]?.name || ''}正式斷交，解除同盟關係`,
          time: Date.now(),
          type: 'diplo',
        }];
      } else if (diplomacy.type === 'war') {
        const beforeDeclaration = newState;
        newState = declareWar(newState, diplomacy.fromFaction, diplomacy.toFaction, diplomacy.ministerId);
        if (newState === beforeDeclaration) {
          newState.logs = [...newState.logs.slice(-50), {
            id: `war-diplo-cancel-${Date.now()}-${Math.random()}`,
            text: `${beforeDeclaration.factions[diplomacy.fromFaction]?.name || ''}對${beforeDeclaration.factions[diplomacy.toFaction]?.name || ''}的宣戰程序未能生效。`,
            time: Date.now(),
            type: 'diplo',
          }];
        }
      } else if (diplomacy.type === 'passage') {
        const from = newState.factions[diplomacy.fromFaction];
        const to = newState.factions[diplomacy.toFaction];
        const canResolve = !!from && !!to && !from.atWarWith.includes(to.id) && !to.atWarWith.includes(from.id);
        // 借道的唯一限制是雙方交戰。完成三個月外交程序後，同盟、附庸與中立政權
        // 均必定提供通行權，避免同類關係因隨機拒絕而產生不可預期的尋路差異。
        const success = canResolve;
        if (success && from && to) {
          const current = newState.passagePermissions[from.id] || [];
          if (!current.includes(to.id)) {
            newState.passagePermissions = { ...newState.passagePermissions, [from.id]: [...current, to.id] };
          }
          newState.passageEstablishedAt = {
            ...(newState.passageEstablishedAt || {}),
            [`${from.id}:${to.id}`]: Math.max(1, gameClockMs(newState)),
          };
        }
        const message = success
          ? `${to?.name || ''}同意${from?.name || ''}借道。`
          : `${to?.name || ''}${canResolve ? '拒絕' : '因交戰而無法回應'}${from?.name || ''}的借道請求。`;
        newState.passageResults = [...newState.passageResults.slice(-10), {
          id: `passage-result-${Date.now()}`,
          targetFactionId: diplomacy.toFaction,
          success,
          message,
          time: Date.now(),
        }];
        newState.logs = [...newState.logs.slice(-50), {
          id: `passage-complete-${Date.now()}-${Math.random()}`,
          text: message,
          time: Date.now(),
          type: 'diplo',
        }];
      } else if (diplomacy.type === 'withdrawPassage') {
        const from = newState.factions[diplomacy.fromFaction];
        const to = newState.factions[diplomacy.toFaction];
        if (from && to) {
          const key = `${from.id}:${to.id}`;
          const nextPermissions = (newState.passagePermissions[from.id] || []).filter((factionId) => factionId !== to.id);
          newState.passagePermissions = { ...newState.passagePermissions, [from.id]: nextPermissions };
          const { [key]: _, ...remainingEstablishedAt } = newState.passageEstablishedAt || {};
          newState.passageEstablishedAt = remainingEstablishedAt;
          newState.logs = [...newState.logs.slice(-50), {
            id: `withdraw-passage-complete-${Date.now()}-${Math.random()}`,
            text: `${from.name}已正式撤回對${to.name}的借道權。`,
            time: Date.now(), type: 'diplo',
          }];
        }
      } else if (diplomacy.type === 'vassalRequest' || diplomacy.type === 'dominate') {
        const from = newState.factions[diplomacy.fromFaction];
        const to = newState.factions[diplomacy.toFaction];
        if (from && to) {
          const fromPower = Math.max(1, from.nationalPower || 0);
          const toPower = Math.max(1, to.nationalPower || 0);
          const relation = to.relations[from.id] ?? 20;
          const powerGap = Math.max(0, 1 - (diplomacy.type === 'vassalRequest' ? fromPower / toPower : toPower / fromPower));
          const chance = diplomacy.type === 'vassalRequest'
            ? Math.min(0.40, 0.10 + powerGap * 0.30)
            : Math.min(0.20, 0.02 + relation / 100 * 0.09 + powerGap * 0.09);
          const success = Math.random() < chance;
          const vassalId = diplomacy.type === 'vassalRequest' ? from.id : to.id;
          const hegemonId = diplomacy.type === 'vassalRequest' ? to.id : from.id;
          if (success && !newState.factions[vassalId].vassalOf && hegemonId === newState.hegemonyState?.hegemonId) {
            newState.factions[vassalId] = { ...newState.factions[vassalId], vassalOf: hegemonId };
            newState.factions[hegemonId] = {
              ...newState.factions[hegemonId],
              vassals: Array.from(new Set([...(newState.factions[hegemonId].vassals || []), vassalId])),
            };
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `hegemon-diplo-${Date.now()}-${Math.random()}`,
            text: success
              ? `${newState.factions[vassalId].name}正式成為${newState.factions[hegemonId].name}的附庸。`
              : `${from.name}對${to.name}的${diplomacy.type === 'vassalRequest' ? '自請入朝' : '威服'}未獲允准。`,
            time: Date.now(), type: 'diplo',
          }];
        }
      } else if (diplomacy.type === 'borrowFood' || diplomacy.type === 'borrowTroops') {
        const vassal = newState.factions[diplomacy.fromFaction];
        const hegemon = newState.factions[diplomacy.toFaction];
        if (vassal && hegemon && vassal.vassalOf === hegemon.id) {
          const relation = hegemon.relations[vassal.id] ?? 20;
          const success = Math.random() < Math.min(0.20, 0.02 + relation / 100 * 0.18);
          const isFood = diplomacy.type === 'borrowFood';
          const available = Math.max(0, isFood ? hegemon.food : hegemon.troops);
          const naturalGrant = Math.floor(available * (0.05 + Math.random() * 0.10));
          const grant = success ? Math.max(0, Math.min(naturalGrant, diplomacy.foodOffer || naturalGrant)) : 0;
          if (grant > 0) {
            newState.factions[hegemon.id] = { ...hegemon, [isFood ? 'food' : 'troops']: Math.max(0, available - grant) };
            newState.factions[vassal.id] = { ...vassal, [isFood ? 'food' : 'troops']: (isFood ? vassal.food : vassal.troops) + grant };
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `vassal-support-${Date.now()}-${Math.random()}`,
            text: grant > 0
              ? `${hegemon.name}向${vassal.name}撥付${grant.toLocaleString()}${isFood ? '糧草' : '預備兵'}。`
              : `${hegemon.name}婉拒了${vassal.name}的${isFood ? '借糧' : '借兵'}請求。`,
            time: Date.now(), type: 'diplo',
          }];
        }
      }
      diplomacyToRemove.push(actionId);
      // 解除朝臣鎖定
      if (diplomacy.ministerId && newState.talentAssignments[diplomacy.ministerId]?.type === 'diplomacy' && newState.talentAssignments[diplomacy.ministerId]?.diplomacyId === actionId) {
        const { [diplomacy.ministerId]: _, ...restAssignments } = newState.talentAssignments;
        newState.talentAssignments = restAssignments;
      }
    } else {
      newState.diplomacyActions[actionId] = { ...diplomacy, progress: newProgress };
    }
  }
  for (const id of diplomacyToRemove) {
    delete newState.diplomacyActions[id];
  }

  // 檢測敵方軍隊到達我方城市 - 設置守城通知
  if (!newState.pendingDefenseNotification) {
    for (const [battleId, battle] of Object.entries(newState.battles)) {
      if (battle.status === 'arrived' && !battle.isReinforcement) {
        const targetCity = newState.cities[battle.targetNodeId];
        if (targetCity && targetCity.factionId === newState.playerFactionId) {
          const attackerFaction = newState.factions[battle.attackerFaction];
          const attackArmy = battle.armyId ? newState.armies[battle.armyId] : null;
          newState.pendingDefenseNotification = {
            armyId: battle.armyId,
            attackerFactionId: battle.attackerFaction,
            attackerArmyName: attackArmy?.name || '敵方軍隊',
            targetNodeId: battle.targetNodeId,
            targetName: targetCity.name,
            battleId,
          };
          newState.phase = 'paused';
          break;
        }
      }
    }
  }

  // Update battles
  const battlesToRemove: string[] = [];
  // ===== Detect army encounters on the road =====
  // Check if two opposing armies are on the same road segment
  const marchingBattles = Object.values(newState.battles).filter(b => b.status === 'marching');
  if (marchingBattles.length >= 2 && !newState.encounterData) {
    for (let i = 0; i < marchingBattles.length; i++) {
      for (let j = i + 1; j < marchingBattles.length; j++) {
        const b1 = marchingBattles[i];
        const b2 = marchingBattles[j];
        // Must be from opposing factions at war
        const f1 = newState.factions[b1.attackerFaction];
        const f2 = newState.factions[b2.attackerFaction];
        if (!f1 || !f2) continue;
        if (!f1.atWarWith.includes(b2.attackerFaction)) continue;
        // Check if they're on the same road segment (same from-to pair in reverse)
        const p1 = b1.path;
        const p2 = b2.path;
        const s1From = p1[b1.currentStep];
        const s1To = p1[Math.min(b1.currentStep + 1, p1.length - 1)];
        const s2From = p2[b2.currentStep];
        const s2To = p2[Math.min(b2.currentStep + 1, p2.length - 1)];
        // Same segment (either direction)
        if ((s1From === s2To && s1To === s2From) || (s1From === s2From && s1To === s2To)) {
          // Encounter detected!
          const army1 = newState.armies[b1.armyId];
          const army2 = newState.armies[b2.armyId];
          if (!army1 || !army2) continue;
          const playerFactionId = newState.playerFactionId;
          let playerSide: 0 | 1 | 2 = 0;
          if (b1.attackerFaction === playerFactionId) playerSide = 1;
          else if (b2.attackerFaction === playerFactionId) playerSide = 2;
          newState.encounterData = {
            id: `encounter-${Date.now()}`,
            battle1Id: b1.id,
            battle2Id: b2.id,
            army1Id: b1.armyId,
            army2Id: b2.armyId,
            faction1Id: b1.attackerFaction,
            faction2Id: b2.attackerFaction,
            troops1: b1.troops,
            troops2: b2.troops,
            power1: army1.power,
            power2: army2.power,
            general1Id: army1.generalTalentId,
            general2Id: army2.generalTalentId,
            playerSide,
            chosenTactics: [],
            resolved: false,
          };
          // Set both battles to encounter status
          newState.battles[b1.id] = { ...b1, status: 'encounter' };
          newState.battles[b2.id] = { ...b2, status: 'encounter' };
          // Auto-pause game if player is involved
          if (playerSide !== 0) {
            newState.phase = 'paused';
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `兩軍在路徑上相遇！${f1.name}與${f2.name}發生遭遇戰`,
            time: Date.now(),
            type: 'war',
          }];
          break;
        }
      }
      if (newState.encounterData) break;
    }
  }

  // If encounter is active, skip normal battle processing for encounter battles
  if (newState.encounterData) {
    // Process non-encounter battles normally
    const encounterBattleIds = [newState.encounterData.battle1Id, newState.encounterData.battle2Id];
    for (const [battleId, battle] of Object.entries(newState.battles)) {
      if (encounterBattleIds.includes(battleId)) continue; // Skip encounter battles
      if (battle.status === 'encounter') continue;
      processBattleTick(newState, battleId, battle, deltaSeconds, battlesToRemove);
    }
  } else {
    for (const [battleId, battle] of Object.entries(newState.battles)) {
      processBattleTick(newState, battleId, battle, deltaSeconds, battlesToRemove);
    }
  }

  for (const id of battlesToRemove) {
    delete newState.battles[id];
  }
  settleArmyAttachments(newState);

  // Update army training - 每次訓練固定三個遊戲月（90秒），完成後提升10戰力。
  for (const [armyId, army] of Object.entries(newState.armies)) {
    if (army.isTraining && army.power < 100) {
      const newProgress = army.trainingProgress + deltaSeconds;
      if (newProgress >= GAME_CONSTANTS.TIME_PER_MONTH * 3) {
        const generalAssignment = newState.courtTalents[army.factionId]?.find(t =>
          t.talentId === army.generalTalentId && t.role === 'general'
        );
        const generalTalent = generalAssignment ? (getEraTalents(newState.era).find(t => t.id === generalAssignment.talentId) || newState.recruitedTalents[generalAssignment.talentId]) : null;
        const isLedByGod = generalTalent?.attrs?.includes('神');
        const strategyStars = generalTalent?.strategy || 0;
        // 智謀加成：每星+4%，五星=20%
        const strategyBonus = 1 + (strategyStars * 0.04);
        // 神人加成：無視上限+20%
        const godBonus = isLedByGod ? 1.2 : 1.0;
        const totalBonus = godBonus * strategyBonus;
        // 每次訓練+10戰力（基礎）
        const basePower = army.power + 10;
        const newPower = isLedByGod
          ? Math.floor(basePower * totalBonus) // 神人無視上限
          : Math.min(100, Math.floor(basePower * strategyBonus));
        const target = army.trainingTarget || 100;
        if (newPower >= target) {
          // 達到訓練目標，停止訓練
          newState.armies[armyId] = {
            ...army,
            power: newPower,
            trainingProgress: 0,
            isTraining: false,
            trainingTarget: undefined,
          };
          // 解除將領鎖定
          if (army.generalTalentId && newState.talentAssignments[army.generalTalentId]?.type === 'training' && newState.talentAssignments[army.generalTalentId]?.armyId === armyId) {
            const { [army.generalTalentId]: _, ...restAssignments } = newState.talentAssignments;
            newState.talentAssignments = restAssignments;
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${army.name}訓練完成，戰力提升至${newState.armies[armyId].power}`,
            time: Date.now(),
            type: 'info',
          }];
          if (army.factionId === newState.playerFactionId && army.generalTalentId === 't-wei-ying') {
            newState = recordWeiYingWindSicknessCondition(newState, 'training-completed');
          }
        } else {
          // 正常情況下訓練目標即為本次三個月可達數值；保留相容分支。
          newState.armies[armyId] = { ...army, power: newPower, trainingProgress: 0 };
        }
      } else {
        newState.armies[armyId] = { ...army, trainingProgress: newProgress };
      }
    }
  }

  // Update active policies
  const policiesToRemove: string[] = [];
  for (const [policyKey, policy] of Object.entries(newState.activePolicies)) {
    const newProgress = policy.progress + (100 / policy.duration) * deltaSeconds;
    if (newProgress >= 100) {
      // Policy completed
      const completedList = newState.completedPolicies[policy.factionId] || [];
      newState.completedPolicies = {
        ...newState.completedPolicies,
        [policy.factionId]: [...completedList, policy.policyId],
      };
      const policyDef: PolicyDef | undefined = POLICY_TREES.find((p: PolicyDef) => p.id === policy.policyId);
      if (policyDef) {
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[policy.factionId]?.name || ''}完成政策：${policyDef.name}`,
          time: Date.now(),
          type: 'info',
        }];
      }
      if (policy.factionId === newState.playerFactionId && policy.ministerId === 't-wei-ying') {
        newState = recordWeiYingWindSicknessCondition(newState, 'policy-completed');
      }
      newState = maybeUnlockLiZhonggeLegalistStories(newState, policy.factionId);
      policiesToRemove.push(policyKey);
      // 解除朝臣鎖定
      if (newState.talentAssignments[policy.ministerId]?.type === 'policy' && newState.talentAssignments[policy.ministerId]?.policyKey === policyKey) {
        const { [policy.ministerId]: _, ...restAssignments } = newState.talentAssignments;
        newState.talentAssignments = restAssignments;
      }
    } else {
      newState.activePolicies = {
        ...newState.activePolicies,
        [policyKey]: { ...policy, progress: newProgress },
      };
    }
  }
  for (const key of policiesToRemove) {
    const { [key]: _, ...rest } = newState.activePolicies;
    newState.activePolicies = rest;
  }

  settleDefeatedAIWars(newState);
  return monthsElapsed > 0 ? recalculateHegemonyState(newState, true) : newState;
}

export function settleDefeatedAIWars(state: GameState): void {
  const playerFactionId = state.playerFactionId;
  const playerFaction = playerFactionId ? state.factions[playerFactionId] : null;
  if (!playerFactionId || !playerFaction) return;

  for (const aiFaction of Object.values(state.factions)) {
    if (aiFaction.id === playerFactionId) continue;
    const committedDefenders = state.allianceDefenseCommitments?.[aiFaction.id] || [];
    const coalitionIds = [playerFactionId, ...committedDefenders.filter(allyId =>
      playerFaction.allies.includes(allyId) && aiFaction.atWarWith.includes(allyId) && state.factions[allyId]?.atWarWith.includes(aiFaction.id)
    )].filter(memberId => aiFaction.atWarWith.includes(memberId));
    if (coalitionIds.length === 0) continue;
    const coalitionStats = coalitionIds.map(memberId => aiFaction.warStats?.[memberId]).filter(Boolean) as WarStats[];
    if (coalitionStats.length === 0) continue;
    const coalitionCityLosses = coalitionStats.reduce((sum, stats) => sum + stats.citiesLostInWar, 0);
    const coalitionAttackFailures = coalitionStats.reduce((sum, stats) => sum + stats.consecutiveAttackFailures, 0);
    const coalitionTroopsLost = coalitionStats.reduce((sum, stats) => sum + stats.totalTroopsLost, 0);
    const originalTroops = Math.max(...coalitionStats.map(stats => stats.initialTroops), 0);
    const cityThreshold = coalitionIds.length > 1 ? 3 : 4;
    const conqueredRequiredCities = coalitionCityLosses >= cityThreshold;
    const failedFourAttacks = coalitionAttackFailures >= 4;
    const lostMoreThanHalf = originalTroops > 0 && coalitionTroopsLost > originalTroops * 0.5;
    if (!conqueredRequiredCities && !failedFourAttacks && !lostMoreThanHalf) continue;

    const cooldownTime = gameClockMs(state) + PEACE_TRUCE_DURATION_MS;
    const aiWarStats = { ...(aiFaction.warStats || {}) };
    const aiRelations = { ...aiFaction.relations };
    const aiCooldowns = { ...(aiFaction.peaceCooldownUntil || {}) };
    for (const memberId of coalitionIds) {
      delete aiWarStats[memberId];
      aiRelations[memberId] = Math.min(100, (aiRelations[memberId] ?? 20) + 10);
      aiCooldowns[memberId] = cooldownTime;
      const member = state.factions[memberId];
      if (!member) continue;
      const memberWarStats = { ...(member.warStats || {}) };
      delete memberWarStats[aiFaction.id];
      state.factions[memberId] = {
        ...member,
        atWarWith: member.atWarWith.filter((id) => id !== aiFaction.id),
        relations: { ...member.relations, [aiFaction.id]: Math.min(100, (member.relations[aiFaction.id] ?? 20) + 10) },
        warStats: memberWarStats,
        peaceCooldownUntil: { ...(member.peaceCooldownUntil || {}), [aiFaction.id]: cooldownTime },
      };
    }

    state.factions[aiFaction.id] = {
      ...aiFaction,
      atWarWith: aiFaction.atWarWith.filter((id) => !coalitionIds.includes(id)),
      relations: aiRelations,
      warStats: aiWarStats,
      peaceCooldownUntil: aiCooldowns,
    };
    const { [aiFaction.id]: _settledDefenseCommitment, ...remainingDefenseCommitments } = state.allianceDefenseCommitments || {};
    state.allianceDefenseCommitments = remainingDefenseCommitments;
    for (const memberId of coalitionIds) stopArmiesAfterPeace(state, aiFaction.id, memberId);
    const coalitionLabel = coalitionIds.length > 1 ? '我方與同盟' : '我軍';
    const reason = conqueredRequiredCities ? `${coalitionLabel}已攻佔${cityThreshold}座城池` : failedFourAttacks ? '四次攻城皆告失敗' : '兵力損失已逾半數';
    state.logs = [...state.logs.slice(-50), {
      id: `forced-peace-${Date.now()}-${aiFaction.id}`,
      text: `${aiFaction.name}因${reason}，向我方陣營求和並結束戰爭。`,
      time: Date.now(),
      type: 'diplo',
    }];
    state.pendingDiplomacyNotification = {
      fromFactionId: aiFaction.id,
      fromFactionName: aiFaction.name,
      toFactionId: playerFactionId,
      diploType: 'peace',
      message: `${aiFaction.name}戰敗求和：${reason}。`,
    };
    state.phase = 'paused';
  }
}

const BASE_MARCH_TIME_PER_STEP = 20; // 一倍速下，每條道路區段約為遊戲內二十日（丹陽府至大林城基準）

/** beta.0.11 兵種規格：傷害基準為步兵對步兵 100，傷害加成只對指定目標套用一次。 */
export const UNIT_COMBAT_RULES: Record<string, { baseDamage: number; bonuses: Record<string, number>; speedPercent?: number; firstStrikeDamage?: number; siegeDurabilityBonus?: number }> = {
  '步兵': { baseDamage: 100, bonuses: {} },
  '車兵': { baseDamage: 110, bonuses: {}, siegeDurabilityBonus: 10 },
  '水兵': { baseDamage: 100, bonuses: { '火兵': 20 }, speedPercent: 10 },
  '火兵': { baseDamage: 100, bonuses: { '步兵': 20, '騎兵': 20, '重裝鐵騎': 30 } },
  '騎兵': { baseDamage: 100, bonuses: { '步兵': 20, '車兵': 20 }, speedPercent: 20 },
  '重裝鐵騎': { baseDamage: 100, bonuses: { '步兵': 30, '騎兵': 30, '水兵': 30 }, speedPercent: -10 },
  '弓弩兵': { baseDamage: 100, bonuses: { '步兵': 20, '車兵': 20, '水兵': 20, '騎兵': 20 }, firstStrikeDamage: 30 },
};

function getScaledComposition(army: ArmyState | undefined, totalTroops: number): Record<string, number> {
  const source = army?.unitComposition || {};
  const sourceTotal = Object.values(source).reduce((sum, count) => sum + Math.max(0, count || 0), 0);
  if (sourceTotal <= 0 || totalTroops <= 0) return { '步兵': Math.max(0, totalTroops) };
  const scaled: Record<string, number> = {};
  let assigned = 0;
  const entries = Object.entries(source).filter(([, count]) => count > 0);
  entries.forEach(([unit, count], index) => {
    const amount = index === entries.length - 1
      ? Math.max(0, totalTroops - assigned)
      : Math.floor((count / sourceTotal) * totalTroops);
    scaled[unit] = amount;
    assigned += amount;
  });
  return scaled;
}

/** 對敵方混編的平均傷害倍率；未定義兵種一律作步兵處理以維持舊存檔相容。 */
function getCompositionDamageScore(attacker: ArmyState | undefined, attackerTroops: number, defender: ArmyState | undefined, defenderTroops: number): { score: number; firstStrike: number } {
  const attackComposition = getScaledComposition(attacker, attackerTroops);
  const defenseComposition = getScaledComposition(defender, defenderTroops);
  const defenseTotal = Math.max(1, Object.values(defenseComposition).reduce((sum, count) => sum + count, 0));
  let score = 0;
  let firstStrike = 0;
  for (const [attackerUnit, amount] of Object.entries(attackComposition)) {
    const rule = UNIT_COMBAT_RULES[attackerUnit] || UNIT_COMBAT_RULES['步兵'];
    const weightedMultiplier = Object.entries(defenseComposition).reduce((sum, [defenderUnit, defenderCount]) => {
      const multiplier = 1 + ((rule.bonuses[defenderUnit] || 0) / 100);
      return sum + defenderCount * multiplier;
    }, 0) / defenseTotal;
    score += amount * rule.baseDamage * weightedMultiplier;
    if (rule.firstStrikeDamage) firstStrike += amount * rule.firstStrikeDamage;
  }
  return { score, firstStrike };
}

function getArmySiegeMultiplier(army: ArmyState | undefined): number {
  const composition = army?.unitComposition || {};
  const total = Object.values(composition).reduce((sum, count) => sum + Math.max(0, count || 0), 0);
  if (total <= 0) return 1;
  const chariotShare = (composition['車兵'] || 0) / total;
  return 1 + chariotShare * 0.1;
}

function getSafeRetreatTarget(state: GameState, factionId: string, path: string[], fromStep: number): { cityId: string; pathStep: number; onOriginalPath: boolean } | null {
  for (let step = Math.min(fromStep, path.length - 1); step >= 0; step--) {
    const city = state.cities[path[step]];
    if (city?.factionId === factionId) return { cityId: city.id, pathStep: step, onOriginalPath: true };
  }
  const currentNode = path[Math.max(0, Math.min(fromStep, path.length - 1))];
  const friendlyCities = Object.values(state.cities).filter(city => city.factionId === factionId);
  if (friendlyCities.length === 0) return null;
  const mapNodes = Object.values(MAP_NODES);
  const startNode = mapNodes.find((node) => node.id === currentNode);
  const nearest = friendlyCities.reduce((best, city) => {
    const node = mapNodes.find((candidate) => candidate.id === city.id);
    const distance = startNode && node ? Math.hypot(startNode.x - node.x, startNode.y - node.y) : Number.MAX_SAFE_INTEGER;
    return distance < best.distance ? { city, distance } : best;
  }, { city: friendlyCities[0], distance: Number.MAX_SAFE_INTEGER });
  return { cityId: nearest.city.id, pathStep: 0, onOriginalPath: false };
}

/** 結盟時建立互惠借道；斷交時移除互惠借道。 */
function setMutualPassagePermissions(
  permissions: Record<string, string[]>,
  factionA: string,
  factionB: string,
  enabled: boolean,
): Record<string, string[]> {
  const next = { ...permissions };
  for (const [from, to] of [[factionA, factionB], [factionB, factionA]] as const) {
    const current = next[from] || [];
    next[from] = enabled
      ? Array.from(new Set([...current, to]))
      : current.filter((factionId) => factionId !== to);
  }
  return next;
}

/** 斷交後，將仍駐留於對方國境內的軍隊安全返回最近的本國城市。 */
function returnArmiesFromFormerAlly(state: GameState, ownerFactionId: string, formerAllyId: string): GameState {
  const armies = { ...state.armies };
  const battles = { ...state.battles };
  let changed = false;
  let arrivalNotification = state.pendingArmyArrivalNotification;
  for (const army of Object.values(armies)) {
    if (army.factionId !== ownerFactionId) continue;
    const locationId = army.stationedAt || army.marchPath[army.marchStep] || state.factions[ownerFactionId]?.capital;
    if (!locationId || state.cities[locationId]?.factionId !== formerAllyId) continue;
    const nearest = getSafeRetreatTarget(state, ownerFactionId, [locationId], 0);
    if (!nearest) continue;
    for (const [battleId, battle] of Object.entries(battles)) {
      if (battle.armyId === army.id) delete battles[battleId];
    }
    armies[army.id] = {
      ...army,
      isMoving: false,
      marchPath: [],
      marchStep: 0,
      marchProgress: 0,
      targetNodeId: undefined,
      stationedAt: nearest.cityId,
    };
    if (!arrivalNotification && ownerFactionId === state.playerFactionId) {
      arrivalNotification = {
        armyId: army.id,
        armyName: army.name,
        cityName: state.cities[nearest.cityId]?.name || nearest.cityId,
        kind: 'retreat',
      };
    }
    changed = true;
  }
  return changed
    ? { ...state, armies, battles, pendingArmyArrivalNotification: arrivalNotification, phase: arrivalNotification ? 'paused' : state.phase }
    : state;
}

/**
 * 求和生效後，雙方不得保留任何敵境攻城、圍城或行軍命令。
 * 受影響軍隊立即撤至目前位置最近的己方城池並駐守，避免過期任務在停戰後繼續攻城。
 */
function stopArmiesAfterPeace(state: GameState, factionAId: string, factionBId: string): void {
  const armies = { ...state.armies };
  const battles = { ...state.battles };
  const nodeFactionId = (nodeId: string | undefined): string | undefined =>
    nodeId ? state.cities[nodeId]?.factionId || state.passes[nodeId]?.factionId : undefined;
  const cancelledArmyIds = new Set<string>();
  let playerRetreatNotification = state.pendingArmyArrivalNotification;

  for (const army of Object.values(armies)) {
    if (army.factionId !== factionAId && army.factionId !== factionBId) continue;
    const enemyFactionId = army.factionId === factionAId ? factionBId : factionAId;
    const battleEntry = Object.entries(battles).find(([, battle]) => battle.armyId === army.id);
    const battle = battleEntry?.[1];
    const currentNodeId = battle?.path[battle.currentStep] || army.marchPath[army.marchStep] || army.stationedAt || state.factions[army.factionId]?.capital;
    const targetsEnemyTerritory = nodeFactionId(battle?.targetNodeId || army.targetNodeId) === enemyFactionId;
    const occupiesEnemyTerritory = nodeFactionId(currentNodeId) === enemyFactionId;
    const battlesEnemyTerritory = Boolean(battle && (
      nodeFactionId(battle.targetNodeId) === enemyFactionId ||
      nodeFactionId(battle.path[battle.currentStep]) === enemyFactionId
    ));
    if (!targetsEnemyTerritory && !occupiesEnemyTerritory && !battlesEnemyTerritory) continue;

    const retreat = getSafeRetreatTarget(state, army.factionId, [currentNodeId || state.factions[army.factionId]?.capital || ''], 0);
    if (!retreat) continue;
    if (battleEntry) delete battles[battleEntry[0]];
    cancelledArmyIds.add(army.id);
    armies[army.id] = {
      ...army,
      isMoving: false,
      marchPath: [],
      marchStep: 0,
      marchProgress: 0,
      targetNodeId: undefined,
      stationedAt: retreat.cityId,
    };
    if (!playerRetreatNotification && army.factionId === state.playerFactionId) {
      playerRetreatNotification = {
        armyId: army.id,
        armyName: army.name,
        cityName: state.cities[retreat.cityId]?.name || retreat.cityId,
        kind: 'retreat',
      };
    }
  }

  if (cancelledArmyIds.size === 0) return;
  state.armies = armies;
  state.battles = battles;
  if (state.encounterData && (cancelledArmyIds.has(state.encounterData.army1Id) || cancelledArmyIds.has(state.encounterData.army2Id))) {
    state.encounterData = null;
  }
  state.pendingAmbushNotification = undefined;
  state.pendingSiegeNotification = undefined;
  state.pendingDefenseNotification = undefined;
  state.pendingArmyArrivalNotification = playerRetreatNotification;
  state.logs = [...state.logs.slice(-50), {
    id: `peace-withdrawal-${Date.now()}-${factionAId}-${factionBId}`,
    text: `${state.factions[factionAId]?.name || factionAId}與${state.factions[factionBId]?.name || factionBId}停戰，所有敵境軍隊已撤回最近己方城池駐守。`,
    time: Date.now(),
    type: 'war',
  }];
}

export function getMarchTimePerStep(state: GameState, army: ArmyState | null): number {
  if (!army) return BASE_MARCH_TIME_PER_STEP;
  const completedPolicies = state.completedPolicies?.[army.factionId] || [];
  const policySpeedBonus = completedPolicies.reduce((total, policyId) => {
    const policy = POLICY_TREES.find((item) => item.id === policyId);
    return total + (policy?.effects.marchSpeedBonus || 0);
  }, 0);
  const compositionTotal = Object.values(army.unitComposition || {}).reduce((total, count) => total + Math.max(0, count || 0), 0);
  const unitSpeedBonus = compositionTotal > 0
    ? Object.entries(army.unitComposition || {}).reduce((sum, [unit, count]) => sum + (count / compositionTotal) * (UNIT_COMBAT_RULES[unit]?.speedPercent || 0), 0)
    : 0;
  const speedMultiplier = Math.max(0.1, 1 + policySpeedBonus / 100 + unitSpeedBonus / 100);
  return BASE_MARCH_TIME_PER_STEP / speedMultiplier;
}

// Process a single battle tick - extracted from tickGame
function processBattleTick(
  newState: GameState,
  battleId: string,
  battle: BattleState,
  deltaSeconds: number,
  battlesToRemove: string[]
): void {
  const targetCity = newState.cities[battle.targetNodeId];
  const targetPass = battle.targetPassId ? newState.passes[battle.targetPassId] : null;
  const army = battle.armyId ? newState.armies[battle.armyId] : null;
  const marchTimePerStep = getMarchTimePerStep(newState, army);

  if (battle.status === 'marching' && battle.currentStep < battle.path.length - 1) {
    const newBattle = { ...battle, progress: battle.progress + (100 / marchTimePerStep) * deltaSeconds };
    if (newBattle.progress >= 100) {
      newBattle.currentStep++;
      newBattle.progress = 0;
      if (newBattle.currentStep >= newBattle.path.length - 1) {
        // Check if this is a reinforcement arriving at a besieged city
        if (battle.isReinforcement && targetCity) {
          // Reinforcement arrived - join the defense
          // Find ALL siege battles on this city and merge them into one combined force
          const allSiegeBattles = Object.values(newState.battles).filter(b =>
            b.targetNodeId === battle.targetNodeId && (b.status === 'attacking' || b.status === 'arrived') && !b.isReinforcement
          );
          if (allSiegeBattles.length > 0 && army) {
            // 合併所有攻城敵軍的兵力和戰力
            const siegeBattle = allSiegeBattles[0]; // 以第一個為主戰鬥
            // 合併所有攻城軍的兵力
            let combinedSiegeTroops = 0;
            let combinedSiegePower = 0;
            let totalPowerWeight = 0;
            for (const sb of allSiegeBattles) {
              const sbArmy = sb.armyId ? newState.armies[sb.armyId] : null;
              if (sbArmy) {
                combinedSiegeTroops += sb.troops;
                combinedSiegePower += sbArmy.power * sb.troops;
                totalPowerWeight += sb.troops;
              }
            }
            const siegePower = totalPowerWeight > 0 ? Math.round(combinedSiegePower / totalPowerWeight) : 60;
            const siegeTroops = combinedSiegeTroops;
            const siegeArmy = siegeBattle.armyId ? newState.armies[siegeBattle.armyId] : null;
            if (siegeArmy && army) {
              // 援軍到達視為野外相遇 - 暫停遊戲並跳出通知
              // 若為玩家援軍，設置 encounterData 讓玩家選擇計謀
              const isPlayerReinforcement = army.factionId === newState.playerFactionId;
              if (isPlayerReinforcement && !newState.encounterData) {
                // 暫停所有攻城戰
                newBattle.status = 'encounter';
                for (const sb of allSiegeBattles) {
                  newState.battles[sb.id] = { ...newState.battles[sb.id], status: 'encounter' };
                }
                // 設置 encounterData（以第一個 siegeBattle 為代表）
                const reinforceGeneral = army.generalTalentId ? (getEraTalents(newState.era).find(t => t.id === army.generalTalentId) || newState.recruitedTalents[army.generalTalentId]) : null;
                newState.encounterData = {
                  id: `encounter-${Date.now()}`,
                  battle1Id: battleId,
                  battle2Id: siegeBattle.id,
                  army1Id: battle.armyId!,
                  army2Id: siegeBattle.armyId!,
                  faction1Id: army.factionId,
                  faction2Id: siegeBattle.attackerFaction,
                  troops1: battle.troops,
                  troops2: siegeTroops, // 使用合併後的兵力
                  power1: army.power,
                  power2: siegePower, // 使用加權平均戰力
                  general1Id: army.generalTalentId,
                  general2Id: siegeArmy.generalTalentId,
                  playerSide: 1,
                  chosenTactics: [],
                  resolved: false,
                };
                newState.phase = 'paused';
                newState.logs = [...newState.logs.slice(-50), {
                  id: `log-${Date.now()}-${Math.random()}`,
                  text: `${newState.factions[army.factionId]?.name || '援軍方'}${army.name}抵達${targetCity.name}，與${newState.factions[siegeBattle.attackerFaction]?.name || '攻方'}攻城軍（${allSiegeBattles.length}支）相遇！`,
                  time: Date.now(),
                  type: 'war',
                }];
                return; // 不繼續處理，等待玩家選擇
              }
              // AI 援軍直接計算勝負
              const reinforcePower = army?.power || 60;
              const reinforceTroops = battle.troops;
              const powerDiff = Math.abs(reinforcePower - siegePower);
              const troopRatio = reinforceTroops / siegeTroops;
              let reinforceWins: boolean;
              if (powerDiff >= 10 && Math.min(reinforceTroops, siegeTroops) / Math.max(reinforceTroops, siegeTroops) < 0.8) {
                reinforceWins = reinforcePower > siegePower;
              } else if (powerDiff <= 10 && troopRatio >= 1.05) {
                reinforceWins = reinforceTroops > siegeTroops;
              } else if (powerDiff <= 10 && troopRatio <= 0.95) {
                reinforceWins = false;
              } else if (reinforcePower === siegePower) {
                reinforceWins = reinforceTroops > siegeTroops;
              } else if (reinforceTroops === siegeTroops) {
                reinforceWins = reinforcePower > siegePower;
              } else {
                const score1 = reinforceTroops * (reinforcePower / 100);
                const score2 = siegeTroops * (siegePower / 100);
                reinforceWins = score1 > score2;
              }
              const winnerCasualtyRate = Math.random() * 0.05;
              const loserSurvivalRate = 0.4 + Math.random() * 0.2;
              if (reinforceWins) {
                const survivingTroops = Math.floor(reinforceTroops * (1 - winnerCasualtyRate));
                // 援軍勝利：駐守在當地，可再次觸發野外相遇
                if (battle.armyId && newState.armies[battle.armyId]) {
                  const aInfo = armyTierInfo(newState.armies[battle.armyId]);
                  const aMax = aInfo ? aInfo.soldiers : survivingTroops;
                  newState.armies[battle.armyId] = {
                    ...newState.armies[battle.armyId],
                    troops: Math.min(aMax, survivingTroops),
                    isMoving: false,
                    marchPath: [],
                    stationedAt: battle.targetNodeId,
                  };
                }
                // 所有攻城軍按比例撤退
                const totalEnemySurviving = Math.floor(siegeTroops * loserSurvivalRate);
                for (const sb of allSiegeBattles) {
                  const sbArmy = sb.armyId ? newState.armies[sb.armyId] : null;
                  if (sbArmy) {
                    const sbRatio = sb.troops / siegeTroops;
                    const sbSurviving = Math.floor(totalEnemySurviving * sbRatio);
                    const eInfo = armyTierInfo(sbArmy);
                    const eMax = eInfo ? eInfo.soldiers : sbSurviving;
                    const eIsAI = sbArmy.factionId !== newState.playerFactionId;
                    // 設置撤退狀態
                    const sbPath = sb.path;
                    let sbRetreatCityId: string | null = null;
                    for (let i = sb.currentStep; i >= 0; i--) {
                      const nodeId = sbPath[i];
                      const city = newState.cities[nodeId];
                      if (city && city.factionId === sb.attackerFaction) {
                        sbRetreatCityId = nodeId;
                        break;
                      }
                    }
                    if (!sbRetreatCityId) sbRetreatCityId = sbPath[0];
                    let sbRetreatStep = 0;
                    for (let i = 0; i < sbPath.length; i++) {
                      if (sbPath[i] === sbRetreatCityId) { sbRetreatStep = i; break; }
                    }
                    newState.battles[sb.id] = {
                      ...newState.battles[sb.id],
                      troops: Math.min(eMax, sbSurviving),
                      status: 'retreating',
                      progress: 0,
                      retreatTargetStep: sbRetreatStep,
                    };
                    newState.armies[sb.armyId!] = {
                      ...sbArmy,
                      troops: Math.min(eMax, sbSurviving),
                      isMoving: true,
                      cooldownUntil: eIsAI ? gameClockMs(newState) + 30000 : undefined,
                    };
                  }
                }
                // 累積warStats
                const rFaction = newState.armies[battle.armyId]?.factionId;
                const sFaction = siegeBattle.attackerFaction;
                if (rFaction && sFaction) {
                  const rWS = { ...(newState.factions[rFaction]?.warStats || {}) };
                  if (rWS[sFaction]) rWS[sFaction]!.totalTroopsLost += Math.floor(reinforceTroops * winnerCasualtyRate);
                  newState.factions[rFaction] = { ...newState.factions[rFaction]!, warStats: rWS };
                  const sWS = { ...(newState.factions[sFaction]?.warStats || {}) };
                  if (sWS[rFaction]) sWS[rFaction]!.totalTroopsLost += Math.floor(siegeTroops * (1 - loserSurvivalRate));
                  newState.factions[sFaction] = { ...newState.factions[sFaction]!, warStats: sWS };
                }
                newState.logs = [...newState.logs.slice(-50), {
                  id: `log-${Date.now()}-${Math.random()}`,
                  text: `${newState.factions[army.factionId]?.name || '守方'}援軍抵達${targetCity.name}，擊退${newState.factions[siegeBattle.attackerFaction]?.name || '攻方'}${allSiegeBattles.length}支圍城軍！`,
                  time: Date.now(),
                  type: 'war',
                }];
              } else {
                const survivingTroops = Math.floor(reinforceTroops * loserSurvivalRate);
                const enemySurviving = Math.floor(siegeTroops * (1 - winnerCasualtyRate));
                if (battle.armyId && newState.armies[battle.armyId]) {
                  const aInfo = armyTierInfo(newState.armies[battle.armyId]);
                  const aMax = aInfo ? aInfo.soldiers : survivingTroops;
                  const aIsAI = newState.armies[battle.armyId].factionId !== newState.playerFactionId;
                  newState.armies[battle.armyId] = {
                    ...newState.armies[battle.armyId],
                    troops: Math.min(aMax, survivingTroops),
                    isMoving: false,
                    marchPath: [],
                    cooldownUntil: aIsAI ? gameClockMs(newState) + 30000 : undefined,
                  };
                }
                // 所有攻城軍按比例分配剩餘兵力，繼續攻城
                for (const sb of allSiegeBattles) {
                  const sbArmy = sb.armyId ? newState.armies[sb.armyId] : null;
                  if (sbArmy) {
                    const sbRatio = sb.troops / siegeTroops;
                    const sbSurviving = Math.floor(enemySurviving * sbRatio);
                    const eInfo = armyTierInfo(sbArmy);
                    const eMax = eInfo ? eInfo.soldiers : sbSurviving;
                    newState.battles[sb.id] = {
                      ...newState.battles[sb.id],
                      troops: Math.min(eMax, sbSurviving),
                      status: 'attacking',
                    };
                    newState.armies[sb.armyId!] = {
                      ...sbArmy,
                      troops: Math.min(eMax, sbSurviving),
                    };
                  }
                }
                // 累積warStats
                const rFaction2 = newState.armies[battle.armyId]?.factionId;
                const sFaction2 = siegeBattle.attackerFaction;
                if (rFaction2 && sFaction2) {
                  const rWS2 = { ...(newState.factions[rFaction2]?.warStats || {}) };
                  if (rWS2[sFaction2]) rWS2[sFaction2]!.totalTroopsLost += Math.floor(reinforceTroops * (1 - loserSurvivalRate));
                  newState.factions[rFaction2] = { ...newState.factions[rFaction2]!, warStats: rWS2 };
                  const sWS2 = { ...(newState.factions[sFaction2]?.warStats || {}) };
                  if (sWS2[rFaction2]) sWS2[rFaction2]!.totalTroopsLost += Math.floor(siegeTroops * winnerCasualtyRate);
                  newState.factions[sFaction2] = { ...newState.factions[sFaction2]!, warStats: sWS2 };
                }
                newState.logs = [...newState.logs.slice(-50), {
                  id: `log-${Date.now()}-${Math.random()}`,
                  text: `${newState.factions[army.factionId]?.name || '守方'}援軍在${targetCity.name}外被${newState.factions[siegeBattle.attackerFaction]?.name || '攻方'}擊退。`,
                  time: Date.now(),
                  type: 'war',
                }];
              }
              battlesToRemove.push(battleId);
              return;
            }
          }
          // No siege battle found - reinforcement waits at the city (doesn't attack city)
          if (battle.armyId && newState.armies[battle.armyId]) {
            newState.armies[battle.armyId] = {
              ...newState.armies[battle.armyId],
              isMoving: false,
              marchPath: [],
              stationedAt: battle.targetNodeId,
            };
          }
          battlesToRemove.push(battleId);
          return;
        }
        // 部署軍隊到達 - 直接駐紮，不觸發攻城
        if (battle.isDeployment) {
          if (battle.armyId && newState.armies[battle.armyId]) {
            newState.armies[battle.armyId] = {
              ...newState.armies[battle.armyId],
              isMoving: false,
              marchPath: [],
              stationedAt: battle.targetNodeId,
            };
          }
          battlesToRemove.push(battleId);
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${army?.name || '軍隊'}已抵達${targetCity?.name || battle.targetNodeId}`,
            time: Date.now(),
            type: 'info',
          }];
          if (army?.factionId === newState.playerFactionId) {
            newState.pendingArmyArrivalNotification = {
              armyId: army.id,
              armyName: army.name,
              cityName: targetCity?.name || battle.targetNodeId,
              kind: 'deployment',
            };
            newState.phase = 'paused';
          }
          return;
        }
        // 軍隊到達目標 - 若城內有敵方中央軍，必須先進行中央軍遭遇戰。
        // 守軍與城池耐久不會加入這場野外交戰；中央軍戰敗或撤離後才可攻城。
        const stationedDefender = targetCity && !battle.isReinforcement
          ? Object.values(newState.armies).find(candidate =>
              candidate.factionId === targetCity.factionId &&
              candidate.stationedAt === targetCity.id &&
              !candidate.isMoving &&
              !candidate.isTraining &&
              candidate.troops > 0
            )
          : undefined;
        if (targetCity && army && stationedDefender && stationedDefender.factionId !== army.factionId) {
          const defenderBattleId = `garrison-intercept-${battleId}-${stationedDefender.id}`;
          const defenderBattle: BattleState = {
            id: defenderBattleId,
            attackerFaction: stationedDefender.factionId,
            defenderFaction: army.factionId,
            targetNodeId: targetCity.id,
            armyId: stationedDefender.id,
            troops: stationedDefender.troops,
            progress: 0,
            path: [targetCity.id],
            currentStep: 0,
            tactics: [],
            defenseTactics: [],
            status: 'encounter',
            isGarrisonInterception: true,
          };
          newBattle.status = 'encounter';
          newState.battles[defenderBattleId] = defenderBattle;
          const playerSide = army.factionId === newState.playerFactionId
            ? 1
            : stationedDefender.factionId === newState.playerFactionId
              ? 2
              : 0;
          newState.encounterData = {
            id: `garrison-encounter-${Date.now()}`,
            battle1Id: battleId,
            battle2Id: defenderBattleId,
            army1Id: army.id,
            army2Id: stationedDefender.id,
            faction1Id: army.factionId,
            faction2Id: stationedDefender.factionId,
            troops1: battle.troops,
            troops2: stationedDefender.troops,
            power1: army.power,
            power2: stationedDefender.power,
            general1Id: army.generalTalentId,
            general2Id: stationedDefender.generalTalentId,
            playerSide,
            chosenTactics: [],
            resolved: false,
          };
          if (playerSide !== 0) newState.phase = 'paused';
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${newState.factions[army.factionId]?.name || '攻方'}${army.name}抵達${targetCity.name}，先與${newState.factions[stationedDefender.factionId]?.name || '守方'}駐守的${stationedDefender.name}交戰。`,
            time: Date.now(),
            type: 'war',
          }];
        // 軍隊到達目標 - 檢查是否為玩家軍隊
        } else {
        const isPlayerArmy = army?.factionId === newState.playerFactionId;
        const isTargetPlayerCity = targetCity?.factionId === newState.playerFactionId;
        const stillAtWar = Boolean(targetCity && army && newState.factions[army.factionId]?.atWarWith.includes(targetCity.factionId));
        if (isPlayerArmy && !battle.isReinforcement && !stillAtWar && targetCity && targetCity.factionId !== army?.factionId) {
          newBattle.status = 'ambush-ready';
          newState.pendingAmbushNotification = {
            armyId: battle.armyId,
            armyName: army?.name || '我方軍隊',
            targetNodeId: newBattle.targetNodeId,
            targetName: targetCity.name,
            factionId: army?.factionId || '',
            battleId,
          };
          newState.phase = 'paused';
        } else if (isPlayerArmy && !battle.isReinforcement) {
          // 玩家軍隊到達敵方城池 - 設置 arrived 狀態並暫停遊戲
          newBattle.status = 'arrived';
          const targetCityName = targetCity?.name || newBattle.targetNodeId;
          const armyName = army?.name || '我方軍隊';
          newState.pendingSiegeNotification = {
            armyId: battle.armyId,
            armyName,
            targetNodeId: newBattle.targetNodeId,
            targetName: targetCityName,
            factionId: army?.factionId || '',
            battleId,
          };
          newState.phase = 'paused';
        } else if (!isPlayerArmy && !battle.isReinforcement && isTargetPlayerCity) {
          // AI軍隊到達我方城池 - 設置 arrived 狀態，觸發守城通知
          newBattle.status = 'arrived';
          // 守城通知會在 tickGame 的 pendingDefenseNotification 檢測中觸發
        } else if (stillAtWar) {
          // AI軍隊攻打 AI 城池 - 直接進入攻擊
          newBattle.status = 'attacking';
        } else if (army) {
          // AI 和談後抵達原目標時停止進攻，不因過期行軍命令繼續攻城。
          newState.armies[army.id] = { ...army, isMoving: false, marchPath: [], stationedAt: targetCity?.id || army.stationedAt };
          battlesToRemove.push(battleId);
        }
        }
      }
    }
    if (newBattle.status === 'marching' && !battle.isDeployment && !battle.isReinforcement && newBattle.progress === 0 && newBattle.currentStep < newBattle.path.length - 1) {
      const blocking = getPassOnEdge(newState.passes, newBattle.path[newBattle.currentStep], newBattle.path[newBattle.currentStep + 1]);
      if (blocking && passRuleFor(newState, battle.attackerFaction, blocking, 'attack') === 'siege') {
        newBattle.status = 'attacking';
        newBattle.targetPassId = blocking.id;
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[battle.attackerFaction]?.name || '攻方'}${army?.name || '軍隊'}受阻於${blocking.name}，開始攻關。`,
          time: Date.now(),
          type: 'war',
        }];
      }
    }
    newState.battles[battleId] = newBattle;
    if (army) {
      newState.armies[battle.armyId] = {
        ...army,
        marchStep: newBattle.currentStep,
        marchProgress: newBattle.progress / 100,
      };
    }
  } else if (battle.status === 'retreating') {
    // Retreating - move backwards along path to retreatTargetStep
    const targetStep = battle.retreatTargetStep ?? 0;
      const newBattle = { ...battle, progress: battle.progress + (100 / marchTimePerStep) * deltaSeconds };
    if (newBattle.progress >= 100) {
      newBattle.currentStep--;
      newBattle.progress = 0;
      if (newBattle.currentStep <= targetStep) {
        // Reached retreat target - return troops to army and station at city
        const retreatCityId = battle.path[targetStep];
        if (battle.armyId && newState.armies[battle.armyId]) {
          const rInfo = armyTierInfo(newState.armies[battle.armyId]);
          const rMax = rInfo ? rInfo.soldiers : newBattle.troops;
          // AI軍隊戰敗撤回後30秒冷卻
          const isAI = newState.armies[battle.armyId].factionId !== newState.playerFactionId;
          // armies.troops 已在戰鬥中同步過，直接用 newBattle.troops 覆蓋（避免重複累加）
          newState.armies[battle.armyId] = {
            ...newState.armies[battle.armyId],
            troops: Math.min(rMax, newBattle.troops),
            isMoving: false,
            marchPath: [],
            stationedAt: retreatCityId,
            cooldownUntil: isAI ? gameClockMs(newState) + 30000 : undefined,
          };
        }
        battlesToRemove.push(battleId);
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[battle.attackerFaction]?.name || '攻方'}${newState.armies[battle.armyId]?.name || '軍隊'}自${targetCity?.name || '戰場'}撤退至${newState.cities[retreatCityId]?.name || '本國城市'}。`,
          time: Date.now(),
          type: 'war',
        }];
        const retreatArmy = battle.armyId ? newState.armies[battle.armyId] : null;
        if (retreatArmy?.factionId === newState.playerFactionId) {
          newState.pendingArmyArrivalNotification = {
            armyId: retreatArmy.id,
            armyName: retreatArmy.name,
            cityName: newState.cities[retreatCityId]?.name || retreatCityId,
            kind: 'retreat',
          };
          newState.phase = 'paused';
        }
      }
    }
    newState.battles[battleId] = newBattle;
    if (army && !battlesToRemove.includes(battleId)) {
      newState.armies[battle.armyId] = {
        ...army,
        marchStep: newBattle.currentStep,
        marchProgress: newBattle.progress / 100,
      };
    }
  } else if (battle.status === 'attacking' || battle.currentStep >= battle.path.length - 1) {
    if (targetPass && battle.targetPassId) {
      const stationed = targetPass.stationedArmyId ? newState.armies[targetPass.stationedArmyId] : undefined;
      const passArmy = stationed && stationed.factionId === targetPass.factionId && stationed.stationedAt === targetPass.id && !stationed.isMoving ? stationed : undefined;
      const garrison = Math.max(0, targetPass.garrison ?? 0);
      const defenders = garrison + (passArmy?.troops || 0);
      const levelBonus = 1 + PASS_COMBAT.LEVEL_BONUS * Math.max(0, (targetPass.level || 1) - 1);
      const attackers = Math.max(0, battle.troops);
      const pressure = attackers / Math.max(1, attackers + defenders * PASS_COMBAT.DEFENDER_WEIGHT * levelBonus);
      const durabilityDamage = attackers * PASS_COMBAT.ATTACK_DURABILITY_PER_TROOP * pressure * deltaSeconds;
      const attackerLoss = Math.min(attackers, defenders * PASS_COMBAT.DEFENDER_KILL_RATE * levelBonus * deltaSeconds);
      const defenderLoss = Math.min(defenders, attackers * PASS_COMBAT.ATTACKER_KILL_RATE * deltaSeconds);
      const garrisonLoss = defenders > 0 ? defenderLoss * (garrison / defenders) : 0;
      const armyLoss = defenderLoss - garrisonLoss;
      const attackerFactionState = newState.factions[battle.attackerFaction];
      const defenderFactionState = newState.factions[targetPass.factionId];
      if (attackerFactionState?.warStats?.[targetPass.factionId]) {
        attackerFactionState.warStats[targetPass.factionId]!.totalTroopsLost += attackerLoss;
      }
      if (defenderFactionState?.warStats?.[battle.attackerFaction]) {
        defenderFactionState.warStats[battle.attackerFaction]!.totalTroopsLost += defenderLoss;
      }
      if (passArmy && armyLoss > 0) {
        const remaining = Math.max(0, passArmy.troops - armyLoss);
        newState.armies[passArmy.id] = { ...passArmy, troops: remaining, unitComposition: getScaledComposition(passArmy, remaining) };
      }
      const remainingAttackers = attackers - attackerLoss;
      const newDurability = targetPass.durability - durabilityDamage;
      if (remainingAttackers < 1) {
        newState.passes[battle.targetPassId] = { ...targetPass, durability: Math.max(1, newDurability), garrison: Math.max(0, garrison - garrisonLoss) };
        battlesToRemove.push(battleId);
        if (army) {
          const home = battle.path[Math.max(0, battle.currentStep)];
          newState.armies[battle.armyId] = { ...army, isMoving: false, marchPath: [], stationedAt: newState.cities[home]?.factionId === army.factionId ? home : newState.factions[army.factionId]?.capital };
        }
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${defenderFactionState?.name || '守方'}據守${targetPass.name}，${attackerFactionState?.name || '攻方'}${army?.name || '軍隊'}攻關潰敗。`,
          time: Date.now(),
          type: 'war',
        }];
      } else if (newDurability <= 0) {
        const retreatNode = [targetPass.from, targetPass.to].find((nodeId) => newState.cities[nodeId]?.factionId === targetPass.factionId)
          || newState.factions[targetPass.factionId]?.capital;
        const survivingArmy = passArmy ? newState.armies[passArmy.id] : undefined;
        if (survivingArmy) {
          newState.armies[survivingArmy.id] = { ...survivingArmy, stationedAt: retreatNode, isMoving: false, marchPath: [] };
        }
        if (defenderFactionState) {
          newState.factions[targetPass.factionId] = { ...defenderFactionState, troops: defenderFactionState.troops + Math.max(0, Math.floor(garrison - garrisonLoss)) };
        }
        newState.passes[battle.targetPassId] = {
          ...targetPass,
          factionId: battle.attackerFaction,
          durability: Math.round((targetPass.maxDurability ?? GAME_CONSTANTS.PASS_BASE_DURABILITY) * 0.3),
          garrison: 0,
          stationedArmyId: undefined,
        };
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: formatPassBreachLog(defenderFactionState?.name || '守方', targetPass.name, attackerFactionState?.name || '攻方'),
          time: Date.now(),
          type: 'war',
        }];
        const continues = battle.currentStep < battle.path.length - 1 && Boolean(targetCity) && battle.targetNodeId !== battle.targetPassId;
        if (continues) {
          newState.battles[battleId] = { ...battle, troops: remainingAttackers, status: 'marching', targetPassId: undefined, progress: 0 };
        } else {
          battlesToRemove.push(battleId);
          if (battle.armyId && newState.armies[battle.armyId]) {
            newState.armies[battle.armyId] = {
              ...newState.armies[battle.armyId],
              troops: newState.armies[battle.armyId].troops + remainingAttackers,
              isMoving: false,
              marchPath: [],
            };
          }
        }
        if (battle.attackerFaction === newState.playerFactionId || targetPass.factionId === newState.playerFactionId) {
          newState.pendingSiegeResultNotification = {
            outcome: 'victory',
            attackerFactionId: battle.attackerFaction,
            defenderFactionId: targetPass.factionId,
            targetName: targetPass.name,
            targetKind: 'pass',
            attackerArmyName: army?.name || '軍隊',
          };
          newState.phase = 'paused';
        }
      } else {
        newState.passes[battle.targetPassId] = { ...targetPass, durability: newDurability, garrison: Math.max(0, garrison - garrisonLoss) };
        newState.battles[battleId] = { ...battle, troops: remainingAttackers, progress: battle.progress + (100 / 10) * deltaSeconds };
      }
    } else if (targetCity) {
      let effectiveDurability = targetCity.durability;
      const usedSiegeTactics = battle.tactics || [];
      const previouslyAppliedSiegeTactics = battle.appliedSiegeTactics || [];
      const tacticsApplied = usedSiegeTactics.filter((tactic) => !previouslyAppliedSiegeTactics.includes(tactic));
      const appliedSiegeTactics = [...previouslyAppliedSiegeTactics, ...tacticsApplied];
      let defenseTacticsApplied = battle.defenseTactics || [];
      // 攻城計謀：降低城池耐久（成效減半+智略限制）
      const attackerArmy = battle.armyId ? newState.armies[battle.armyId] : null;
      const attackerGeneral = attackerArmy?.generalTalentId
        ? (getEraTalents(newState.era).find(t => t.id === attackerArmy.generalTalentId) || newState.recruitedTalents[attackerArmy.generalTalentId])
        : null;
      void attackerGeneral; void tacticsApplied;
      // 計謀已於施放時即時結算；此處只依圍城／強攻模式計算接戰。
      const storming = (battle.siegeMode || 'storm') === 'storm';
      const levelBonus = cityLevelBonus(targetCity.level);
      const attackFactor = moraleFactor(battle.attackerMorale);
      const defendFactor = moraleFactor(battle.defenderMorale);
      const siegeDamage = storming ? battle.troops * SIEGE.STORM_DURABILITY_PER_TROOP * attackFactor / levelBonus * deltaSeconds : 0;
      const wallLosses = storming ? targetCity.level * SIEGE.WALL_KILL_PER_LEVEL * defendFactor * deltaSeconds : 0;
      let battleTroopsAfterDefense = Math.max(0, battle.troops - wallLosses);
      recordSiegeLoss(newState, battle.attackerFaction, targetCity.factionId, wallLosses);
      const moraleAfterLoss = (lost: number) => Math.max(0, (battle.attackerMorale ?? 70) - (battle.troops > 0 ? (lost / battle.troops) * 100 * SIEGE.LOSS_MORALE_PER_PERCENT : 0));
      // 先消耗守軍（garrisonTroops），守軍耗盡才消耗城池耐久
      const currentGarrison = targetCity.garrisonTroops || 0;
      if (currentGarrison > 0) {
        const garrisonDamage = storming ? battle.troops * SIEGE.STORM_GARRISON_KILL_RATE * attackFactor * deltaSeconds : 0;
        const newGarrison = Math.max(0, currentGarrison - garrisonDamage);
        const attackerLosses = storming ? currentGarrison * SIEGE.GARRISON_KILL_RATE * levelBonus * defendFactor * deltaSeconds : 0;
        recordSiegeLoss(newState, battle.attackerFaction, targetCity.factionId, attackerLosses);
        recordSiegeLoss(newState, targetCity.factionId, battle.attackerFaction, currentGarrison - newGarrison);
        const newBattleTroops = Math.max(0, battleTroopsAfterDefense - attackerLosses);
        newState.cities[battle.targetNodeId] = { ...targetCity, garrisonTroops: newGarrison };
        newState.battles[battleId] = { ...battle, troops: newBattleTroops, attackerMorale: moraleAfterLoss(attackerLosses + wallLosses), progress: battle.progress + (100 / 15) * deltaSeconds, tactics: usedSiegeTactics, appliedSiegeTactics, defenseTactics: defenseTacticsApplied };
        // 同步更新 armies 中的 troops（直接用 newBattleTroops 覆蓋，避免重複累加）
        if (battle.armyId && newState.armies[battle.armyId]) {
          const aInfo = armyTierInfo(newState.armies[battle.armyId]);
          const aMax = aInfo ? aInfo.soldiers : newBattleTroops;
          newState.armies[battle.armyId] = {
            ...newState.armies[battle.armyId],
            troops: Math.min(aMax, newBattleTroops),
          };
        }
        if (newBattleTroops <= 0) {
          // 攻方兵力耗盡，撤退（armies.troops 已在前面同步過了）
          battlesToRemove.push(battleId);
          if (battle.armyId && newState.armies[battle.armyId]) {
            newState.armies[battle.armyId] = {
              ...newState.armies[battle.armyId],
              troops: 0,
              isMoving: false,
              marchPath: [],
            };
          }
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${newState.factions[battle.attackerFaction]?.name || '攻方'}${army?.name || '軍隊'}在${targetCity.name}外被${newState.factions[targetCity.factionId]?.name || '守方'}守軍擊退！`,
            time: Date.now(),
            type: 'war',
          }];
          // 更新戰爭評分：攻方連續進攻失敗+1
          const attackerWS = newState.factions[battle.attackerFaction]?.warStats;
          if (attackerWS && attackerWS[targetCity.factionId]) {
            attackerWS[targetCity.factionId]!.consecutiveAttackFailures += 1;
            attackerWS[targetCity.factionId]!.totalTroopsLost += battle.troops; // 攻方全滅
          }
          if (battle.attackerFaction === newState.playerFactionId || targetCity.factionId === newState.playerFactionId) {
            newState.pendingSiegeResultNotification = {
              outcome: 'defeat',
              attackerFactionId: battle.attackerFaction,
              defenderFactionId: targetCity.factionId,
              targetName: targetCity.name,
              targetKind: 'city',
              attackerArmyName: army?.name || '軍隊',
            };
            newState.phase = 'paused';
          }
        }
        return;
      }
      // 守軍已耗盡，開始消耗城池耐久
      // 同步更新 armies 中的 troops（直接用 battleTroopsAfterDefense 覆蓋，避免重複累加）
      if (battle.armyId && newState.armies[battle.armyId]) {
        const aInfo = armyTierInfo(newState.armies[battle.armyId]);
        const aMax = aInfo ? aInfo.soldiers : battleTroopsAfterDefense;
        newState.armies[battle.armyId] = {
          ...newState.armies[battle.armyId],
          troops: Math.min(aMax, battleTroopsAfterDefense),
        };
      }
      const newDurability = effectiveDurability - siegeDamage;
      if (newDurability <= 0) {
        const oldFactionId = targetCity.factionId;
        const newFactionId = battle.attackerFaction;
        const wasCapital = targetCity.isCapital;
        let defeatedCapitalId: string | undefined;
        const warNumber = Math.max(
          newState.factions[newFactionId]?.warHistory?.[oldFactionId] || 1,
          newState.factions[oldFactionId]?.warHistory?.[newFactionId] || 1,
        );
        const survivingTroops = Math.floor(battleTroopsAfterDefense * 0.85);

        // 首次戰爭攻破首都只構成決定性勝利：兩方立即求和、首都不易手，攻城軍自原路前一節點撤回。
        if (wasCapital && warNumber === 1 && !battle.isAmbush) {
          newState.cities[battle.targetNodeId] = {
            ...targetCity,
            durability: targetCity.maxDurability,
            garrisonTroops: targetCity.level * 500,
          };
          if (battle.armyId && newState.armies[battle.armyId]) {
            const retreatArmy = newState.armies[battle.armyId];
            const retreatInfo = armyTierInfo(retreatArmy);
            newState.armies[battle.armyId] = {
              ...retreatArmy,
              troops: Math.min(retreatInfo ? retreatInfo.soldiers : survivingTroops, survivingTroops),
              isMoving: true,
              marchPath: battle.path.slice(0, battle.currentStep + 1),
              marchStep: battle.currentStep,
              marchProgress: 0,
            };
          }
          newState.battles[battleId] = {
            ...battle,
            troops: survivingTroops,
            status: 'retreating',
            progress: 0,
            retreatTargetStep: Math.max(0, battle.currentStep - 1),
          };
          const capitalPeace = makeImmediatePeace(
            newState,
            newFactionId,
            oldFactionId,
            `${newState.factions[newFactionId]?.name || '攻方'}攻破${newState.factions[oldFactionId]?.name || '守方'}首都${targetCity.name}；此為雙方首次戰爭，守方求和，首都不易手。`,
          );
          const codexPeace = maybeUnlockJiangYiDaijingPeace(
            capitalPeace,
            battle.armyId ? newState.armies[battle.armyId] : undefined,
            newFactionId,
            oldFactionId,
            warNumber,
          );
          newState.factions = codexPeace.factions;
          newState.logs = codexPeace.logs;
          newState.characterCodex = codexPeace.characterCodex;
          newState.pendingCodexNotification = codexPeace.pendingCodexNotification;
          newState.phase = codexPeace.phase;
          return;
        }
        newState.cities[battle.targetNodeId] = {
          ...targetCity,
          factionId: newFactionId,
          durability: targetCity.maxDurability,
          // 繼承該城池等級，不重設為1
          isCapital: false,
          garrisonTroops: targetCity.level * 500,  // 攻陷後重新生成守軍
          stability: STABILITY.CONQUERED_START,
          isConquered: true,
        };
        if (newState.factions[newFactionId]) {
          newState.factions[newFactionId] = {
            ...newState.factions[newFactionId],
            warWeariness: Math.max(0, (newState.factions[newFactionId].warWeariness || 0) + WEARINESS.CONQUEST_RELIEF),
          };
        }
        if (newState.factions[oldFactionId]) {
          const oldFactionCities = newState.factions[oldFactionId].cities.filter(c => c !== battle.targetNodeId);
          newState.factions[oldFactionId] = {
            ...newState.factions[oldFactionId],
            cities: oldFactionCities,
          };
          if (wasCapital) {
            const remainingCities = oldFactionCities.map(cid => newState.cities[cid]).filter(Boolean);
            if (remainingCities.length > 0) {
              const newCapital = remainingCities.reduce((best, city) =>
                city.level > best.level ? city : best
              );
              // 明確撤銷被攻陷舊都的首都標記，並先將新都資料同步後再更新政權首都 ID。
              // 這可避免遷都瞬間出現「有攻城按鈕但目標首都資料未完成」的任務建立失敗。
              newState.cities[newCapital.id] = { ...newCapital, isCapital: true };
              newState.factions[oldFactionId] = {
                ...newState.factions[oldFactionId],
                capital: newCapital.id,
              };
              newState.logs = [...newState.logs.slice(-50), {
                id: `log-${Date.now()}-${Math.random()}`,
                text: `${newState.factions[oldFactionId]?.name || ''}首都遷至${newCapital.name}`,
                time: Date.now(),
                type: 'war',
              }];
            } else {
              defeatedCapitalId = newState.factions[oldFactionId].capital || battle.targetNodeId;
              newState.factions[oldFactionId] = {
                ...newState.factions[oldFactionId],
                capital: '',
                troops: 0,
                food: 0,
              };
              newState.logs = [...newState.logs.slice(-50), {
                id: `log-${Date.now()}-${Math.random()}`,
                text: `${newState.factions[oldFactionId]?.name || ''}已滅亡！`,
                time: Date.now(),
                type: 'war',
              }];
            }
          }
        }
        if (newState.factions[newFactionId]) {
          newState.factions[newFactionId] = {
            ...newState.factions[newFactionId],
            cities: [...newState.factions[newFactionId].cities, battle.targetNodeId],
          };
        }
        for (const [farmId, farm] of Object.entries(newState.farms)) {
          if (farm.nodeId === battle.targetNodeId) {
            newState.farms[farmId] = { ...farm, factionId: newFactionId };
          }
        }
        if (defeatedCapitalId) {
          newState = removeDefeatedFactionReferences(newState, oldFactionId, defeatedCapitalId, newFactionId);
        }
        battlesToRemove.push(battleId);
        // 更新戰爭評分：被佔城池數+1，攻方連續進攻失敗重置
        const defenderWS = newState.factions[oldFactionId]?.warStats;
        if (defenderWS && defenderWS[battle.attackerFaction]) {
          defenderWS[battle.attackerFaction]!.citiesLostInWar += 1;
        }
        const attackerWS2 = newState.factions[battle.attackerFaction]?.warStats;
        if (attackerWS2 && attackerWS2[oldFactionId]) {
          attackerWS2[oldFactionId]!.consecutiveAttackFailures = 0; // 攻下城池，重置連續失敗
          attackerWS2[oldFactionId]!.totalTroopsLost += (battle.troops - battleTroopsAfterDefense);
        }
        // 攻陷後軍隊生還兵 = 戰後剩餘兵力 * 0.85
        if (battle.armyId && newState.armies[battle.armyId]) {
          const sInfo = armyTierInfo(newState.armies[battle.armyId]);
          const sMax = sInfo ? sInfo.soldiers : survivingTroops;
          // 直接用生還兵數覆蓋，避免重複累加
          newState.armies[battle.armyId] = {
            ...newState.armies[battle.armyId],
            troops: Math.min(sMax, survivingTroops),
            isMoving: false,
            marchPath: [],
            stationedAt: battle.targetNodeId,
          };
        }
        newState.logs = [...newState.logs.slice(-50), {
          id: `log-${Date.now()}-${Math.random()}`,
          text: `${newState.factions[oldFactionId]?.name || '守方'}的${targetCity.name}被${newState.factions[newFactionId]?.name || '攻方'}攻陷！`,
          time: Date.now(),
          type: 'war',
        }];
        newState = maybeUnlockBaiJingyiTianwu(newState, newFactionId, battle.defenderFaction, battle.targetNodeId);
        if (newFactionId === newState.playerFactionId || oldFactionId === newState.playerFactionId) {
          newState.pendingSiegeResultNotification = {
            outcome: 'victory',
            attackerFactionId: newFactionId,
            defenderFactionId: oldFactionId,
            targetName: targetCity.name,
            targetKind: 'city',
            attackerArmyName: army?.name || '軍隊',
          };
          newState.phase = 'paused';
        }
        if (wasCapital && !battle.isAmbush) {
          const capitalPeace = makeImmediatePeace(
            newState,
            newFactionId,
            oldFactionId,
            `${newState.factions[newFactionId]?.name || '攻方'}攻破${newState.factions[oldFactionId]?.name || '守方'}首都${targetCity.name}；後續戰爭首都易手，守方遷都並求和。`,
          );
          newState.factions = capitalPeace.factions;
          newState.logs = capitalPeace.logs;
        }
        if (battle.isAmbush) {
          newState.logs = [...newState.logs.slice(-50), {
            id: `log-${Date.now()}-${Math.random()}`,
            text: `${newState.factions[newFactionId]?.name || '我方'}對${targetCity.name}的突襲已結束，雙方維持和談狀態。`,
            time: Date.now(),
            type: 'war',
          }];
        }
      } else {
        newState.cities[battle.targetNodeId] = { ...targetCity, durability: newDurability };
        newState.battles[battleId] = { ...battle, troops: battleTroopsAfterDefense, attackerMorale: moraleAfterLoss(wallLosses), progress: battle.progress + (100 / 15) * deltaSeconds, tactics: usedSiegeTactics, appliedSiegeTactics, defenseTactics: defenseTacticsApplied };
        // 同步更新 armies 中的 troops
        if (battle.armyId && newState.armies[battle.armyId]) {
          const aInfo = armyTierInfo(newState.armies[battle.armyId]);
          const aMax = aInfo ? aInfo.soldiers : battleTroopsAfterDefense;
          newState.armies[battle.armyId] = {
            ...newState.armies[battle.armyId],
            troops: Math.min(aMax, battleTroopsAfterDefense),
          };
        }
        // 累積warStats: 攻方在守城階段的損失
        const troopsLostThisTick = battle.troops - battleTroopsAfterDefense;
        if (troopsLostThisTick > 0) {
          const atWS = newState.factions[battle.attackerFaction]?.warStats;
          if (atWS && atWS[targetCity.factionId]) {
            atWS[targetCity.factionId]!.totalTroopsLost += Math.floor(troopsLostThisTick);
          }
        }
      }
    }
  }
}

function upgradeCity(state: GameState, cityId: string): GameState {
  const city = state.cities[cityId];
  if (!city) return state;
  const faction = state.factions[city.factionId];
  if (!faction) return state;
  const upgradeCost = cityUpgradeCost(city.level);
  if (faction.food < upgradeCost.food || faction.troops < upgradeCost.troops) return state;
  if (city.isUpgrading) return state; // 已在升級中
  if (city.level >= GAME_CONSTANTS.MAX_CITY_LEVEL) return state; // 已達最高等級

  return {
    ...state,
    factions: {
      ...state.factions,
      [city.factionId]: {
        ...faction,
        food: faction.food - upgradeCost.food,
        troops: faction.troops - upgradeCost.troops,
      },
    },
    cities: {
      ...state.cities,
      [cityId]: {
        ...city,
        isUpgrading: true,
        buildProgress: 0,
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${city.name}開始升級至${city.level + 1}級...`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function buildCity(state: GameState, nodeId: string, name: string, x?: number, y?: number): GameState {
  const node = MAP_NODES[nodeId];
  // 支援自訂座標的新城鎮（node 可不存在於 MAP_NODES 中）
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  if (!playerFaction) return state;
  if (playerFaction.food < GAME_CONSTANTS.CITY_NEW_COST_FOOD || playerFaction.troops < GAME_CONSTANTS.CITY_NEW_COST_TROOPS) return state;
  // Cannot build on an existing city
  if (state.cities[nodeId]) return state;

  const cityX = x ?? node?.x ?? 0;
  const cityY = y ?? node?.y ?? 0;
  // 僅允許在最近己方城池一個「丹陽府至東道城」基準單位內建城，避免跨地圖任意擴張。
  const isWithinBuildRange = Object.values(state.cities)
    .filter((city) => city.factionId === playerFaction.id)
    .some((city) => {
      const cityNode = MAP_NODES[city.nodeId];
      const existingX = city.x ?? cityNode?.x;
      const existingY = city.y ?? cityNode?.y;
      if (existingX === undefined || existingY === undefined) return false;
      return Math.hypot(cityX - existingX, cityY - existingY) <= CITY_BUILD_DISTANCE_UNIT;
    });
  if (!isWithinBuildRange) return state;

  const newCity: CityState = {
    id: nodeId,
    nodeId,
    factionId: playerFaction.id,
    name: name || '新城',
    level: 1,
    durability: GAME_CONSTANTS.CITY_BASE_DURABILITY,
    maxDurability: GAME_CONSTANTS.CITY_BASE_DURABILITY,
    isCapital: false,
    buildProgress: 0,
    isUpgrading: true,
    isNewCity: true,
    constructionType: 'new-city',
    x: cityX,
    y: cityY,
        garrisonTroops: 500,  // 一級城池500守軍
    population: 1000,  // 一級城池1000人口
    populationBaseline: 1000,
    corveeRate: 15,  // 預設傜役率15%
    stability: 100,  // 初始穩定度100%
  };
  return {
    ...state,
    factions: {
      ...state.factions,
      [playerFaction.id]: {
        ...playerFaction,
        food: playerFaction.food - GAME_CONSTANTS.CITY_NEW_COST_FOOD,
        troops: playerFaction.troops - GAME_CONSTANTS.CITY_NEW_COST_TROOPS,
        cities: [...playerFaction.cities, nodeId],
      },
    },
    cities: {
      ...state.cities,
      [nodeId]: newCity,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `新建城池：${name || '城池'}`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function upgradeFarm(state: GameState, farmId: string): GameState {
  const farm = state.farms[farmId];
  if (!farm) return state;
  const faction = state.factions[farm.factionId];
  if (!faction) return state;
  const farmCost = farmUpgradeCost(farm.level);
  if (faction.food < farmCost) return state;
  if (farm.isUpgrading) return state;
  if (farm.level >= GAME_CONSTANTS.MAX_FARM_LEVEL) return state; // 已達最高等級

  return {
    ...state,
    factions: {
      ...state.factions,
      [farm.factionId]: {
        ...faction,
        food: faction.food - farmCost,
      },
    },
    farms: {
      ...state.farms,
      [farmId]: {
        ...farm,
        isUpgrading: true,
        buildProgress: 0,
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `農田開始升級至${farm.level + 1}級...`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function buildFarm(state: GameState, nodeId: string, x?: number, y?: number): GameState {
  // Find the faction that owns this node (could be player or AI)
  const city = Object.values(state.cities).find(c => c.nodeId === nodeId);
  if (!city) return state;
  const faction = state.factions[city.factionId];
  if (!faction) return state;
  if (faction.food < GAME_CONSTANTS.FARM_NEW_COST) return state;

  // 檢查農田數量上限：基礎2個 + 每級+2
  const existingFarms = Object.values(state.farms).filter(f => f.nodeId === nodeId);
  const maxFarms = GAME_CONSTANTS.FARMS_PER_LEVEL + (city.level - 1) * GAME_CONSTANTS.FARMS_PER_LEVEL;
  if (existingFarms.length >= maxFarms) return state;

  // 工具列可傳入自由座標；由城池面板新增時，依同城既有農田數量環狀排開，避免
  // 多筆資料重疊於都城圖示而造成升級完成後看似未顯示、無法點選的情況。
  const node = MAP_NODES[nodeId];
  const cityX = city.x ?? node?.x ?? 0;
  const cityY = city.y ?? node?.y ?? 0;
  const farmSlot = existingFarms.length;
  const ring = Math.floor(farmSlot / 6);
  const angle = (-90 + (farmSlot % 6) * 60) * (Math.PI / 180);
  const radius = 22 + ring * 9;
  const farmX = x ?? cityX + Math.cos(angle) * radius;
  const farmY = y ?? cityY + Math.sin(angle) * radius;

  const timestamp = Date.now();
  let sequence = farmSlot;
  let farmId = `farm-${nodeId}-${timestamp}-${sequence}`;
  while (state.farms[farmId]) {
    sequence += 1;
    farmId = `farm-${nodeId}-${timestamp}-${sequence}`;
  }
  const newFarm: FarmState = {
    id: farmId,
    nodeId,
    factionId: faction.id,
    level: 1,
    production: GAME_CONSTANTS.FARM_NEW_PRODUCTION,
    x: farmX,
    y: farmY,
    buildProgress: 0,
    isUpgrading: true,
    isNewFarm: true,
  };

  return {
    ...state,
    factions: {
      ...state.factions,
      [faction.id]: {
        ...faction,
        food: faction.food - GAME_CONSTANTS.FARM_NEW_COST,
      },
    },
    farms: {
      ...state.farms,
      [farmId]: newFarm,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `開墾新農田`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function buildRoad(state: GameState, from: string, to: string): GameState {
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  if (!playerFaction) return state;
  if (playerFaction.food < GAME_CONSTANTS.ROAD_COST_FOOD || playerFaction.troops < GAME_CONSTANTS.ROAD_COST_TROOPS) return state;

  // Both endpoints must be player's territory
  const fromCity = Object.values(state.cities).find(c => c.nodeId === from && c.factionId === playerFaction.id);
  const toCity = Object.values(state.cities).find(c => c.nodeId === to && c.factionId === playerFaction.id);
  if (!fromCity || !toCity) return state;

  // Check no existing road between these two nodes
  const existingRoad = Object.values(state.roads).find(r =>
    (r.from === from && r.to === to) || (r.from === to && r.to === from)
  );
  if (existingRoad) return state;

  // Check no barrier/pass between these two nodes
  const existingPass = Object.values(state.passes).find(p =>
    (p.from === from && p.to === to) || (p.from === to && p.to === from)
  );
  if (existingPass) return state;

  const roadId = `road-${from}-${to}-${Date.now()}`;
  const newRoad: RoadState = {
    id: roadId,
    from,
    to,
    factionId: playerFaction.id,
    isBuilt: false,
    buildProgress: 0,
    isPlayerBuilt: true,
  };

  return {
    ...state,
    factions: {
      ...state.factions,
      [playerFaction.id]: {
        ...playerFaction,
        food: playerFaction.food - GAME_CONSTANTS.ROAD_COST_FOOD,
        troops: playerFaction.troops - GAME_CONSTANTS.ROAD_COST_TROOPS,
      },
    },
    roads: {
      ...state.roads,
      [roadId]: newRoad,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `開始闢建道路：${fromCity.name} → ${toCity.name}`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function repairPass(state: GameState, passId: string): GameState {
  const pass = state.passes[passId];
  if (!pass) return state;
  const faction = state.factions[pass.factionId];
  if (!faction) return state;
  if (faction.troops < GAME_CONSTANTS.PASS_REPAIR_COST_TROOPS || faction.food < GAME_CONSTANTS.PASS_REPAIR_COST_FOOD) return state;

  return {
    ...state,
    factions: {
      ...state.factions,
      [pass.factionId]: {
        ...faction,
        troops: faction.troops - GAME_CONSTANTS.PASS_REPAIR_COST_TROOPS,
        food: faction.food - GAME_CONSTANTS.PASS_REPAIR_COST_FOOD,
      },
    },
    passes: {
      ...state.passes,
      [passId]: {
        ...pass,
        durability: pass.maxDurability,
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `關隘修復完成`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function upgradePass(state: GameState, passId: string): GameState {
  const pass = state.passes[passId];
  if (!pass) return state;
  const faction = state.factions[pass.factionId];
  if (!faction) return state;
  if (faction.troops < GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS || faction.food < GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD) return state;
  if ((pass.level || 1) >= GAME_CONSTANTS.MAX_PASS_LEVEL) return state;

  const newMaxDurability = pass.maxDurability * 2;

  return {
    ...state,
    factions: {
      ...state.factions,
      [pass.factionId]: {
        ...faction,
        troops: faction.troops - GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS,
        food: faction.food - GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD,
      },
    },
    passes: {
      ...state.passes,
      [passId]: {
        ...pass,
        level: pass.level + 1,
        maxDurability: newMaxDurability,
        durability: pass.durability + (newMaxDurability - pass.maxDurability),
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `關隘升級完成，耐久度提升`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function buildPass(state: GameState, from: string, to: string): GameState {
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  if (!playerFaction) return state;
  if (playerFaction.troops < GAME_CONSTANTS.PASS_NEW_COST_TROOPS || playerFaction.food < GAME_CONSTANTS.PASS_NEW_COST_FOOD) return state;
  // At least one endpoint must be player's territory
  const fromCity = Object.values(state.cities).find(c => c.nodeId === from && c.factionId === playerFaction.id);
  const toCity = Object.values(state.cities).find(c => c.nodeId === to && c.factionId === playerFaction.id);
  if (!fromCity && !toCity) return state;
  // Check no existing pass between these nodes
  const existingPass = Object.values(state.passes).find(p =>
    (p.from === from && p.to === to) || (p.from === to && p.to === from)
  );
  if (existingPass) return state;

  const passId = `pass-${from}-${to}-${Date.now()}`;
  const newPass: PassState = {
    id: passId,
    from,
    to,
    factionId: playerFaction.id,
    name: '新關隘',
    garrison: 0,
    level: 1,
    durability: GAME_CONSTANTS.PASS_BASE_DURABILITY,
    maxDurability: GAME_CONSTANTS.PASS_BASE_DURABILITY,
  };

  return {
    ...state,
    factions: {
      ...state.factions,
      [playerFaction.id]: {
        ...playerFaction,
        troops: playerFaction.troops - GAME_CONSTANTS.PASS_NEW_COST_TROOPS,
        food: playerFaction.food - GAME_CONSTANTS.PASS_NEW_COST_FOOD,
      },
    },
    passes: {
      ...state.passes,
      [passId]: newPass,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `新建關隘防線`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function garrisonPass(state: GameState, passId: string, troops: number, factionId?: string): GameState {
  const pass = state.passes[passId];
  if (!pass) return state;
  const actorId = factionId || state.playerFactionId;
  const playerFaction = actorId ? state.factions[actorId] : null;
  if (!playerFaction) return state;
  if (pass.factionId !== playerFaction.id) return state;
  troops = Math.floor(troops);
  if (troops <= 0 || playerFaction.troops < troops) return state;

  return {
    ...state,
    factions: {
      ...state.factions,
      [playerFaction.id]: {
        ...playerFaction,
        troops: playerFaction.troops - troops,
      },
    },
    passes: {
      ...state.passes,
      [passId]: {
        ...pass,
        garrison: pass.garrison + troops,
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `派遣 ${troops} 兵馬駐守關隘`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

interface WarDeclarationOptions {
  /** 霸主僭越屬於政權更替事件，可突破一般戰後休戰期。 */
  bypassPeaceCooldown?: boolean;
  /** 霸主交接戰爭應自動解除兩國同盟，而非讓既有同盟阻斷事件。 */
  bypassAllianceRequirement?: boolean;
  /** 多國同時對玩家宣戰時，交由霸主交接通知統一說明，避免通知覆蓋。 */
  suppressPlayerNotification?: boolean;
}

function declareWar(state: GameState, fromFaction: string, toFaction: string, ministerId?: string, options: WarDeclarationOptions = {}): GameState {
  const from = state.factions[fromFaction];
  const to = state.factions[toFaction];
  if (!from || !to) return state;
  if (!options.bypassAllianceRequirement && from.allies.includes(toFaction)) return state; // 同盟中不能宣戰，必須先斷交
  if (from.atWarWith.includes(toFaction)) return state; // 已在交戰中
  // 戰後6個月冷卻檢查
  const now = gameClockMs(state);
  const fromCooldown = from.peaceCooldownUntil?.[toFaction];
  const toCooldown = to.peaceCooldownUntil?.[fromFaction];
  if (!options.bypassPeaceCooldown && fromCooldown && fromCooldown > now) return state; // 冷卻中不可宣戰
  if (!options.bypassPeaceCooldown && toCooldown && toCooldown > now) return state;
  // 初始化戰爭評分追蹤
  const fromWarStats = { ...(from.warStats || {}) };
  fromWarStats[toFaction] = { consecutiveAttackFailures: 0, citiesLostInWar: 0, initialTroops: from.troops, totalTroopsLost: 0, aggressor: true, startedMonth: Math.floor(state.elapsedSeconds / GAME_CONSTANTS.TIME_PER_MONTH) };
  const toWarStats = { ...(to.warStats || {}) };
  toWarStats[fromFaction] = { consecutiveAttackFailures: 0, citiesLostInWar: 0, initialTroops: to.troops, totalTroopsLost: 0, aggressor: false, startedMonth: Math.floor(state.elapsedSeconds / GAME_CONSTANTS.TIME_PER_MONTH) };
  // 兩方共用同一場次編號；取雙方既有最高值，修復非對稱舊存檔後仍可穩定遞增。
  const warNumber = Math.max(from.warHistory?.[toFaction] || 0, to.warHistory?.[fromFaction] || 0) + 1;
  const fromWarHistory = { ...(from.warHistory || {}), [toFaction]: warNumber };
  const toWarHistory = { ...(to.warHistory || {}), [fromFaction]: warNumber };
  const breaksFromVassalage = from.vassalOf === toFaction;
  const newState: GameState = {
    ...state,
    factions: {
      ...state.factions,
      [fromFaction]: {
        ...from,
        allies: options.bypassAllianceRequirement ? from.allies.filter((factionId) => factionId !== toFaction) : from.allies,
        vassalOf: breaksFromVassalage ? undefined : from.vassalOf,
        atWarWith: [...from.atWarWith, toFaction],
        warStats: fromWarStats,
        warHistory: fromWarHistory,
      },
      [toFaction]: {
        ...to,
        allies: options.bypassAllianceRequirement ? to.allies.filter((factionId) => factionId !== fromFaction) : to.allies,
        atWarWith: [...to.atWarWith, fromFaction],
        warStats: toWarStats,
        warHistory: toWarHistory,
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}向${to.name}宣戰！`,
      time: Date.now(),
      type: 'war',
    }],
  };
  // 如果 AI 對玩家宣戰，暫停並跳出通知
  if (toFaction === state.playerFactionId && !from.isPlayer && !options.suppressPlayerNotification) {
    const envoyName = getDiplomaticEnvoyName(state, fromFaction, ministerId);
    newState.pendingDiplomacyNotification = {
      fromFactionId: fromFaction,
      fromFactionName: from.name,
      toFactionId: toFaction,
      diploType: 'war',
      envoyName,
      message: `${from.name}使臣${envoyName}宣告向我國開戰！`,
    };
    newState.phase = 'paused';
  }
  // 盟國遭第三方宣戰時，玩家可選擇以同盟名義參戰；確認後仍走同一 DECLARE_WAR 流程。
  const playerFactionId = state.playerFactionId;
  const player = playerFactionId ? newState.factions[playerFactionId] : null;
  const playerTruceUntil = player
    ? Math.max(player.peaceCooldownUntil?.[fromFaction] || 0, from.peaceCooldownUntil?.[playerFactionId!] || 0)
    : 0;
  if (
    player && playerFactionId !== fromFaction && playerFactionId !== toFaction &&
    player.allies.includes(toFaction) && !player.allies.includes(fromFaction) &&
    !player.atWarWith.includes(fromFaction) && playerTruceUntil <= now
  ) {
    newState.pendingAllianceWarNotification = { allyFactionId: toFaction, enemyFactionId: fromFaction };
    newState.phase = 'paused';
  }
  // 同一霸主的附庸互攻時，玩家攻方須決定是否服從調停；玩家霸主則可為附庸介入調停。
  const commonHegemon = from.vassalOf && from.vassalOf === to.vassalOf ? from.vassalOf : undefined;
  if (commonHegemon && fromFaction === state.playerFactionId) {
    newState.pendingMediationNotification = { hegemonId: commonHegemon, attackerFactionId: fromFaction, defenderFactionId: toFaction, mode: 'vassalConflict' };
    newState.phase = 'paused';
  } else if (to.vassalOf === state.playerFactionId && state.hegemonyState?.hegemonId === state.playerFactionId && fromFaction !== state.playerFactionId) {
    newState.pendingMediationNotification = { hegemonId: state.playerFactionId, attackerFactionId: fromFaction, defenderFactionId: toFaction, mode: 'protectVassal' };
    newState.phase = 'paused';
  }
  // 霸主遭攻時，可選擇徵召附庸；每一附庸將依好感度獨立判定是否出兵。
  if (toFaction === state.playerFactionId && state.hegemonyState?.hegemonId === toFaction && (to.vassals || []).length > 0) {
    newState.pendingVassalCallToArmsNotification = { hegemonId: toFaction, attackerFactionId: fromFaction };
    newState.phase = 'paused';
  }
  // 教學模式下，玩家首次主動開戰時說明戰爭面板與攻守流程；其後不再重複打斷遊戲。
  if (state.tutorialEnabled && fromFaction === state.playerFactionId && !state.passiveTutorialTriggered?.war) {
    newState.tutorialContextPrompt = 'war';
    newState.tutorialVisible = true;
    newState.passiveTutorialTriggered = { ...newState.passiveTutorialTriggered, war: true };
  }
  return newState;
}

function startTimedWarDiplomacy(state: GameState, fromFactionId: string, toFactionId: string, ministerId?: string): GameState {
  const from = state.factions[fromFactionId];
  const to = state.factions[toFactionId];
  if (!from || !to || from.id === to.id || from.allies.includes(to.id) || from.atWarWith.includes(to.id)) return state;
  const now = gameClockMs(state);
  if ((from.peaceCooldownUntil?.[to.id] || 0) > now || (to.peaceCooldownUntil?.[from.id] || 0) > now) return state;
  if (ministerId && state.talentAssignments[ministerId]) return state;
  if (Object.values(state.diplomacyActions).some((diplomacy) => diplomacy.type === 'war' && diplomacy.fromFaction === from.id && diplomacy.toFaction === to.id)) return state;
  const actionId = `war-diplo-${Date.now()}`;
  const totalMonths = 3;
  return {
    ...state,
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: {
        id: actionId,
        type: 'war',
        fromFaction: from.id,
        toFaction: to.id,
        progress: 0,
        duration: totalMonths * GAME_CONSTANTS.TIME_PER_MONTH,
        ministerId,
        totalMonths,
        elapsedMonths: 0,
      },
    },
    talentAssignments: ministerId
      ? { ...state.talentAssignments, [ministerId]: { type: 'diplomacy', diplomacyId: actionId } }
      : state.talentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `war-diplo-start-${Date.now()}`,
      text: `${from.name}開始向${to.name}宣戰程序（預計${totalMonths}個月）。`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}

function startHegemonyDiplomacy(
  state: GameState,
  type: 'vassalRequest' | 'dominate' | 'borrowFood' | 'borrowTroops',
  targetFactionId: string,
  ministerId: string,
  totalMonths: number,
  requestedAmount?: number,
): GameState {
  const playerFactionId = state.playerFactionId;
  const from = playerFactionId ? state.factions[playerFactionId] : undefined;
  const to = state.factions[targetFactionId];
  if (!from || !to || from.id === to.id || !ministerId || state.talentAssignments[ministerId]) return state;
  const isVassalRequest = type === 'vassalRequest';
  const isDomination = type === 'dominate';
  const isBorrow = type === 'borrowFood' || type === 'borrowTroops';
  if (isVassalRequest && (state.hegemonyState?.hegemonId !== to.id || from.vassalOf || from.food < 5000)) return state;
  if (isDomination && (state.hegemonyState?.hegemonId !== from.id || to.vassalOf)) return state;
  if (isBorrow && from.vassalOf !== to.id) return state;
  if ((isVassalRequest || isDomination) && Object.values(state.diplomacyActions).some((action) =>
    (action.type === 'vassalRequest' || action.type === 'dominate') &&
    ((action.fromFaction === from.id && action.toFaction === to.id) || (action.fromFaction === to.id && action.toFaction === from.id))
  )) return state;
  const actionId = `hegemon-diplo-${Date.now()}`;
  const diplomacy: DiplomacyAction = {
    id: actionId, type, fromFaction: from.id, toFaction: to.id, progress: 0,
    duration: totalMonths * GAME_CONSTANTS.TIME_PER_MONTH,
    foodOffer: Math.max(0, Math.floor(requestedAmount || 0)),
    ministerId, totalMonths, elapsedMonths: 0,
  };
  return {
    ...state,
    factions: isVassalRequest ? { ...state.factions, [from.id]: { ...from, food: from.food - 5000 } } : state.factions,
    diplomacyActions: { ...state.diplomacyActions, [actionId]: diplomacy },
    talentAssignments: { ...state.talentAssignments, [ministerId]: { type: 'diplomacy', diplomacyId: actionId } },
    logs: [...state.logs.slice(-50), {
      id: `hegemon-diplo-start-${Date.now()}`,
      text: `${from.name}開始對${to.name}${isVassalRequest ? '自請入朝' : isDomination ? '施行威服' : type === 'borrowFood' ? '請求借糧' : '請求借兵'}（預計${totalMonths}個月）。`,
      time: Date.now(), type: 'diplo',
    }],
  };
}

function grantVassalResources(state: GameState, vassalFactionId: string, food: number, troops: number): GameState {
  const playerFactionId = state.playerFactionId;
  const hegemon = playerFactionId ? state.factions[playerFactionId] : undefined;
  const vassal = state.factions[vassalFactionId];
  const safeFood = Math.max(0, Math.floor(food));
  const safeTroops = Math.max(0, Math.floor(troops));
  if (!hegemon || !vassal || state.hegemonyState?.hegemonId !== hegemon.id || vassal.vassalOf !== hegemon.id) return state;
  if (safeFood > hegemon.food || safeTroops > hegemon.troops || (safeFood === 0 && safeTroops === 0)) return state;
  return {
    ...state,
    factions: {
      ...state.factions,
      [hegemon.id]: { ...hegemon, food: hegemon.food - safeFood, troops: hegemon.troops - safeTroops },
      [vassal.id]: { ...vassal, food: vassal.food + safeFood, troops: vassal.troops + safeTroops },
    },
    logs: [...state.logs.slice(-50), {
      id: `hegemon-grant-${Date.now()}`,
      text: `${hegemon.name}向附庸${vassal.name}贈與${safeFood.toLocaleString()}糧草、${safeTroops.toLocaleString()}預備兵。`,
      time: Date.now(), type: 'diplo',
    }],
  };
}

function makeImmediatePeace(state: GameState, factionAId: string, factionBId: string, logText: string): GameState {
  const factionA = state.factions[factionAId];
  const factionB = state.factions[factionBId];
  if (!factionA || !factionB) return state;
  const cooldownTime = gameClockMs(state) + PEACE_TRUCE_DURATION_MS;
  return {
    ...state,
    factions: {
      ...state.factions,
      [factionAId]: { ...factionA, atWarWith: factionA.atWarWith.filter((id) => id !== factionBId), peaceCooldownUntil: { ...(factionA.peaceCooldownUntil || {}), [factionBId]: cooldownTime } },
      [factionBId]: { ...factionB, atWarWith: factionB.atWarWith.filter((id) => id !== factionAId), peaceCooldownUntil: { ...(factionB.peaceCooldownUntil || {}), [factionAId]: cooldownTime } },
    },
    logs: [...state.logs.slice(-50), { id: `hegemon-peace-${Date.now()}`, text: logText, time: Date.now(), type: 'diplo' }],
  };
}

function respondToMediation(state: GameState, accept: boolean): GameState {
  const notice = state.pendingMediationNotification;
  const playerFactionId = state.playerFactionId;
  if (!notice || !playerFactionId) return state;
  const cleared = { ...state, pendingMediationNotification: undefined, phase: 'playing' as const };
  if (notice.mode === 'vassalConflict') {
    if (accept) return makeImmediatePeace(cleared, notice.attackerFactionId, notice.defenderFactionId, '霸主調停成功，附庸之間的戰事已止。');
    const player = cleared.factions[playerFactionId];
    const hegemon = cleared.factions[notice.hegemonId];
    if (!player || !hegemon) return cleared;
    let result: GameState = { ...cleared, factions: { ...cleared.factions, [playerFactionId]: { ...player, vassalOf: undefined } } };
    for (const factionId of [notice.hegemonId, ...(hegemon.vassals || []).filter((id) => id !== playerFactionId)]) result = declareWar(result, playerFactionId, factionId);
    return recalculateHegemonyState(result, false);
  }
  if (notice.mode === 'protectVassal') {
    if (!accept) return { ...cleared, logs: [...cleared.logs.slice(-50), { id: `mediation-decline-${Date.now()}`, text: '我國未介入附庸戰事。', time: Date.now(), type: 'diplo' }] };
    const hegemon = cleared.factions[notice.hegemonId];
    const attacker = cleared.factions[notice.attackerFactionId];
    const chance = Math.min(0.20, 0.04 + Math.max(0, hegemon?.relations[attacker?.id || ''] || 0) / 100 * 0.16);
    if (Math.random() < chance) return makeImmediatePeace(cleared, notice.attackerFactionId, notice.defenderFactionId, '我國調停獲准，附庸戰事已止。');
    return {
      ...cleared,
      phase: 'paused',
      pendingMediationNotification: { ...notice, mode: 'retaliate' },
      logs: [...cleared.logs.slice(-50), { id: `mediation-failed-${Date.now()}`, text: '進攻方拒絕調停，是否以霸主之名宣戰？', time: Date.now(), type: 'diplo' }],
    };
  }
  return accept ? declareWar(cleared, playerFactionId, notice.attackerFactionId) : cleared;
}

function respondToVassalCallToArms(state: GameState, participate: boolean): GameState {
  const notice = state.pendingVassalCallToArmsNotification;
  if (!notice) return state;
  let result: GameState = { ...state, pendingVassalCallToArmsNotification: undefined, phase: 'playing' };
  if (!participate) return result;
  const hegemon = result.factions[notice.hegemonId];
  const attacker = result.factions[notice.attackerFactionId];
  if (!hegemon || !attacker) return result;
  const participants: string[] = [];
  for (const vassalId of hegemon.vassals || []) {
    const vassal = result.factions[vassalId];
    const chance = Math.min(0.20, 0.02 + Math.max(0, vassal?.relations[hegemon.id] || 0) / 100 * 0.18);
    if (vassal && !vassal.atWarWith.includes(attacker.id) && Math.random() < chance) {
      result = declareWar(result, vassalId, attacker.id);
      participants.push(vassal.name);
    }
  }
  return {
    ...result,
    logs: [...result.logs.slice(-50), {
      id: `vassal-call-${Date.now()}`,
      text: participants.length ? `${participants.join('、')}響應徵召，加入戰事。` : '附庸暫未響應徵召。',
      time: Date.now(), type: 'diplo',
    }],
  };
}

function formAlliance(state: GameState, fromFaction: string, toFaction: string, ministerId?: string): GameState {
  const from = state.factions[fromFaction];
  const to = state.factions[toFaction];
  if (!from || !to) return state;
  if (from.food < GAME_CONSTANTS.ALLIANCE_COST) return state;
  if (from.atWarWith.includes(toFaction)) return state;
  // 好感度60以上才能結盟
  const relation = from.relations[toFaction] ?? 20;
  if (relation < 60) return state;
  // 朝臣忙碌檢查
  const effectiveMinisterId = ministerId || Object.values(state.courtTalents[fromFaction] || []).find(a => a.role === 'minister')?.talentId;
  if (ministerId && !Object.values(state.courtTalents[fromFaction] || []).some(a => a.role === 'minister' && a.talentId === ministerId)) return state;
  if (effectiveMinisterId && state.talentAssignments[effectiveMinisterId]) return state;
  // 外交納入政策進度，需2-3個月
  const actionId = `diplo-${Date.now()}`;
  const totalMonths = 2 + Math.floor(Math.random() * 2); // 2-3個月
  const duration = totalMonths * GAME_CONSTANTS.TIME_PER_MONTH;
  const newDiplomacy: DiplomacyAction = {
    id: actionId,
    type: 'alliance',
    fromFaction,
    toFaction,
    progress: 0,
    duration,
    ministerId: effectiveMinisterId,
    totalMonths,
    elapsedMonths: 0,
  };
  const newTalentAssignments = { ...state.talentAssignments };
  if (effectiveMinisterId) newTalentAssignments[effectiveMinisterId] = { type: 'diplomacy', diplomacyId: actionId };
  return {
    ...state,
    factions: {
      ...state.factions,
      [fromFaction]: {
        ...from,
        food: from.food - GAME_CONSTANTS.ALLIANCE_COST,
      },
    },
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: newDiplomacy,
    },
    talentAssignments: newTalentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}開始與${to.name}進行結盟談判...（預計${totalMonths}個月）`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}

function requestPeace(state: GameState, fromFaction: string, toFaction: string, foodOffer: number, troopsOffer: number, ministerId?: string): GameState {
  const from = state.factions[fromFaction];
  if (!from) return state;
  if (!from.atWarWith.includes(toFaction)) return state;
  // 朝臣忙碌檢查
  const effectiveMinisterId = ministerId || Object.values(state.courtTalents[fromFaction] || []).find(a => a.role === 'minister')?.talentId;
  if (ministerId && !Object.values(state.courtTalents[fromFaction] || []).some(a => a.role === 'minister' && a.talentId === ministerId)) return state;
  if (effectiveMinisterId && state.talentAssignments[effectiveMinisterId]) return state;
  const actionId = `diplo-${Date.now()}`;
  // 外交納入政策進度，需2-3個月
  const totalMonths = 2 + Math.floor(Math.random() * 2);
  const duration = totalMonths * GAME_CONSTANTS.TIME_PER_MONTH;
  const newDiplomacy: DiplomacyAction = {
    id: actionId,
    type: 'peace',
    fromFaction,
    toFaction,
    progress: 0,
    duration,
    foodOffer,
    troopsOffer,
    ministerId: effectiveMinisterId,
    totalMonths,
    elapsedMonths: 0,
  };
  const newTalentAssignments = { ...state.talentAssignments };
  if (effectiveMinisterId) newTalentAssignments[effectiveMinisterId] = { type: 'diplomacy', diplomacyId: actionId };

  return {
    ...state,
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: newDiplomacy,
    },
    talentAssignments: newTalentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}向${state.factions[toFaction]?.name}發起求和...`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}

function breakAlliance(state: GameState, fromFaction: string, toFaction: string): GameState {
  const from = state.factions[fromFaction];
  if (!from) return state;
  if (!from.allies.includes(toFaction)) return state;
  if (from.food < GAME_CONSTANTS.BREAK_COST) return state;
  // 朝臣忙碌檢查
  const effectiveMinisterId = Object.values(state.courtTalents[fromFaction] || []).find(a => a.role === 'minister')?.talentId;
  if (effectiveMinisterId && state.talentAssignments[effectiveMinisterId]) return state;
  const actionId = `diplo-${Date.now()}`;
  // 斷交納入政策進度，需2-3個月
  const totalMonths = 2 + Math.floor(Math.random() * 2);
  const duration = totalMonths * GAME_CONSTANTS.TIME_PER_MONTH;
  const newDiplomacy: DiplomacyAction = {
    id: actionId,
    type: 'breakAlliance',
    fromFaction,
    toFaction,
    progress: 0,
    duration,
    ministerId: effectiveMinisterId,
    totalMonths,
    elapsedMonths: 0,
  };
  const newTalentAssignments = { ...state.talentAssignments };
  if (effectiveMinisterId) newTalentAssignments[effectiveMinisterId] = { type: 'diplomacy', diplomacyId: actionId };

  return {
    ...state,
    factions: {
      ...state.factions,
      [fromFaction]: {
        ...from,
        food: from.food - GAME_CONSTANTS.BREAK_COST,
      },
    },
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: newDiplomacy,
    },
    talentAssignments: newTalentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}開始與${state.factions[toFaction]?.name}斷交程序...`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}

// 示好：贈送2000糧食，隨機提高20-80好感度
function befriend(state: GameState, fromFaction: string, toFaction: string, ministerId?: string): GameState {
  const from = state.factions[fromFaction];
  const to = state.factions[toFaction];
  if (!from || !to) return state;
  if (from.food < 2000) return state;
  // 交戰中不可示好
  if (from.atWarWith.includes(toFaction)) return state;
  // 朝臣忙碌檢查
  const effectiveMinisterId = ministerId || Object.values(state.courtTalents[fromFaction] || []).find(a => a.role === 'minister')?.talentId;
  if (effectiveMinisterId && state.talentAssignments[effectiveMinisterId]) return state;
  // 外交納入政策進度，需2-3個月
  const actionId = `diplo-${Date.now()}`;
  const totalMonths = 2 + Math.floor(Math.random() * 2);
  const duration = totalMonths * GAME_CONSTANTS.TIME_PER_MONTH;
  const newDiplomacy: DiplomacyAction = {
    id: actionId,
    type: 'befriend',
    fromFaction,
    toFaction,
    progress: 0,
    duration,
    foodOffer: 2000,
    ministerId: effectiveMinisterId,
    totalMonths,
    elapsedMonths: 0,
  };
  const newTalentAssignments = { ...state.talentAssignments };
  if (effectiveMinisterId) newTalentAssignments[effectiveMinisterId] = { type: 'diplomacy', diplomacyId: actionId };
  return {
    ...state,
    factions: {
      ...state.factions,
      [fromFaction]: { ...from, food: from.food - 2000 },
    },
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: newDiplomacy,
    },
    talentAssignments: newTalentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}派遣朝臣前往${to.name}示好...（預計${totalMonths}個月）`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}
// 斷交：解除同盟關係
function breakRelations(state: GameState, fromFaction: string, toFaction: string, ministerId?: string): GameState {
  const from = state.factions[fromFaction];
  const to = state.factions[toFaction];
  if (!from || !to) return state;
  if (!from.allies.includes(toFaction)) return state; // 只有同盟關係才能斷交
  // 朝臣忙碌檢查
  const effectiveMinisterId = ministerId || Object.values(state.courtTalents[fromFaction] || []).find(a => a.role === 'minister')?.talentId;
  if (effectiveMinisterId && state.talentAssignments[effectiveMinisterId]) return state;
  // 外交納入政策進度
  const actionId = `diplo-${Date.now()}`;
  const totalMonths = 2;
  const duration = totalMonths * GAME_CONSTANTS.TIME_PER_MONTH;
  const newDiplomacy: DiplomacyAction = {
    id: actionId,
    type: 'break',
    fromFaction,
    toFaction,
    progress: 0,
    duration,
    ministerId: effectiveMinisterId,
    totalMonths,
    elapsedMonths: 0,
  };
  const newTalentAssignments = { ...state.talentAssignments };
  if (effectiveMinisterId) newTalentAssignments[effectiveMinisterId] = { type: 'diplomacy', diplomacyId: actionId };
  return {
    ...state,
    diplomacyActions: {
      ...state.diplomacyActions,
      [actionId]: newDiplomacy,
    },
    talentAssignments: newTalentAssignments,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${from.name}開始與${to.name}斷交程序...（預計${totalMonths}個月）`,
      time: Date.now(),
      type: 'diplo',
    }],
  };
}
/** 合兵出征時，主軍的兵額上限含配屬兵力，避免戰後回寫被階級上限截斷。 */
function armyTierInfo(army: ArmyState | undefined | null) {
  const info = army ? ARMY_TIERS[army.tier - 1] : undefined;
  if (!info || !army?.attachment) return info;
  const extra = Object.values(army.attachment.from).reduce((sum, n) => sum + n, 0);
  return { ...info, soldiers: info.soldiers + extra };
}

export function canJoinAttack(state: GameState, lead: ArmyState, candidate: ArmyState): boolean {
  return candidate.id !== lead.id
    && candidate.factionId === lead.factionId
    && candidate.stationedAt === lead.stationedAt
    && !candidate.isMoving && !candidate.isTraining && !candidate.attachedTo && !candidate.attachment
    && candidate.troops > 0
    && !Object.values(state.battles || {}).some((b) => b.armyId === candidate.id && b.status !== 'retreating');
}

/** 主軍已無戰事時，倖存兵力依出兵比例歸還各配屬軍。 */
function settleArmyAttachments(state: GameState): void {
  const busy = new Set(Object.values(state.battles || {}).map((b) => b.armyId));
  for (const armyId of Object.keys(state.armies)) {
    const army = state.armies[armyId];
    if (army.attachedTo && !state.armies[army.attachedTo]?.attachment) {
      state.armies[army.id] = { ...army, attachedTo: undefined, isMoving: false, marchPath: [] };
    }
    if (!army.attachment || busy.has(army.id) || army.isMoving) continue;
    const { own, power, from } = army.attachment;
    const sent = own + Object.values(from).reduce((sum, n) => sum + n, 0);
    const ratio = sent > 0 ? Math.min(1, army.troops / sent) : 0;
    let returned = 0;
    for (const [supportId, contributed] of Object.entries(from)) {
      const support = state.armies[supportId];
      if (!support) continue;
      const cap = ARMY_TIERS[support.tier - 1]?.soldiers ?? Infinity;
      const back = Math.min(cap, Math.floor(contributed * ratio));
      returned += back;
      state.armies[supportId] = {
        ...support,
        troops: support.troops + back,
        unitComposition: getScaledComposition(support, support.troops + back),
        attachedTo: undefined,
        isMoving: false,
        marchPath: [], marchStep: 0, marchProgress: 0,
        stationedAt: army.stationedAt || support.stationedAt,
        cooldownUntil: army.cooldownUntil,
      };
    }
    const leadCap = ARMY_TIERS[army.tier - 1]?.soldiers ?? Infinity;
    const leadTroops = Math.min(leadCap, Math.max(0, army.troops - returned));
    state.armies[army.id] = { ...army, troops: leadTroops, unitComposition: getScaledComposition(army, leadTroops), power, attachment: undefined };
  }
}

function startAttack(state: GameState, targetNodeId: string, troops: number, path: string[], armyId?: string, tactics: string[] = [], supplyMonths: number = SIEGE.DEFAULT_SUPPLY_MONTHS, supportArmyIds: string[] = []): GameState {
  let resolvedTargetNodeId = targetNodeId;
  let targetCity = state.cities[resolvedTargetNodeId];
  let targetFactionId = targetCity?.factionId;
  if (!targetFactionId) return state;
  // Must use a specific army
  if (!armyId) return state;
  const army = state.armies[armyId];
  if (!army || army.troops < troops || troops <= 0) return state;
  // 軍隊正在任務中，不可重複指派
  if (army.isMoving) return state;
  if (Object.values(state.battles).some(b => b.armyId === armyId && b.status !== 'retreating')) return state;
  // 將領忙碌檢查（訓練中不能出擊）
  if (army.generalTalentId && state.talentAssignments[army.generalTalentId]?.type === 'training') return state;
  const attackerFaction = state.factions[army.factionId];
  if (!attackerFaction || !attackerFaction.atWarWith.includes(targetFactionId)) return state;
  // 使用 BFS 尋路：從軍隊當前位置到目標城市
  const computedPath = shortestFromStarts(state, army, targetNodeId, 'attack');
  if (!computedPath || computedPath.length < 2) {
    // 無法找到路徑，使用原始 path 作為備用
    return state;
  }
  // 不得跨越仍屬交戰敵方的城池直攻後方：路線上的第一座敵城必須先被攻下。
  const firstEnemyNode = computedPath.slice(1).find((nodeId) => {
    const city = state.cities[nodeId];
    return Boolean(city && city.factionId !== attackerFaction.id && attackerFaction.atWarWith.includes(city.factionId));
  });
  if (firstEnemyNode) {
    resolvedTargetNodeId = firstEnemyNode;
    targetCity = state.cities[resolvedTargetNodeId];
    targetFactionId = targetCity?.factionId;
  }
  if (!targetCity || !targetFactionId) return state;
  const finalPath = computedPath.slice(0, computedPath.indexOf(resolvedTargetNodeId) + 1);

  const supports = Array.from(new Set(supportArmyIds))
    .map((id) => state.armies[id])
    .filter((candidate): candidate is ArmyState => Boolean(candidate) && canJoinAttack(state, army, candidate));
  const supportTroops = supports.reduce((sum, a) => sum + a.troops, 0);
  const ownTroops = troops;
  troops = ownTroops + supportTroops;
  const carriedMonths = Math.max(1, Math.min(SIEGE.MAX_SUPPLY_MONTHS, Math.round(supplyMonths || SIEGE.DEFAULT_SUPPLY_MONTHS)));
  const attackFoodCost = supplyFoodCost(troops, carriedMonths);
  if (attackerFaction.food < attackFoodCost) return state;

  const battleId = `battle-${Date.now()}`;
  // 城池攻擊只以目標城池為準；相鄰關隘不可把一般城池攻城誤判為關隘戰。
  const updatedArmies = { ...state.armies };
  const combinedPower = supports.length
    ? Math.round((army.power * ownTroops + supports.reduce((sum, a) => sum + a.power * a.troops, 0)) / troops)
    : army.power;
  updatedArmies[armyId] = {
    ...army,
    troops: army.troops - ownTroops,
    isMoving: true,
    marchPath: finalPath,
    marchStep: 0,
    marchProgress: 0,
    power: combinedPower,
    attachment: supports.length ? { own: ownTroops, power: army.power, from: Object.fromEntries(supports.map((a) => [a.id, a.troops])) } : undefined,
  };
  for (const support of supports) {
    updatedArmies[support.id] = { ...support, troops: 0, unitComposition: getScaledComposition(support, 0), isMoving: true, marchPath: [], attachedTo: armyId };
  }
  const newBattle: BattleState = {
    id: battleId,
    attackerFaction: attackerFaction.id,
    defenderFaction: targetFactionId,
    targetNodeId: resolvedTargetNodeId,
    armyId,
    troops,
    progress: 0,
    path: finalPath,
    currentStep: 0,
    // 出征只建立行軍與攻城任務；攻城計謀必須在確認開始攻城後才可於戰況面板選用。
    tactics: [],
    defenseTactics: [],
    status: finalPath.length > 1 ? 'marching' : 'attacking',
    attackerSupply: carriedMonths,
    attackerMorale: initialAttackMorale(attackerFaction.warWeariness),
  };
  const firstPass = finalPath.length > 1 ? getPassOnEdge(state.passes, finalPath[0], finalPath[1]) : undefined;
  if (firstPass && passRuleFor(state, attackerFaction.id, firstPass, 'attack') === 'siege') {
    newBattle.status = 'attacking';
    newBattle.targetPassId = firstPass.id;
  }

  return {
    ...state,
    factions: {
      ...state.factions,
      [attackerFaction.id]: {
        ...attackerFaction,
        food: attackerFaction.food - attackFoodCost,
      },
    },
    armies: { ...updatedArmies, [armyId]: { ...updatedArmies[armyId], stationedAt: finalPath[0] } },
    passes: releaseArmyFromPass(state, armyId),
    battles: {
      ...state.battles,
      [battleId]: newBattle,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${attackerFaction.name}的${army.name}${supports.length ? `合${supports.map((a) => a.name).join('、')}` : ''}${troops}人攜糧${carriedMonths}月出兵攻打${state.factions[targetFactionId]?.name || targetFactionId}的${targetCity.name || resolvedTargetNodeId}（消耗糧草${attackFoodCost}）`,
      time: Date.now(),
      type: 'war',
    }],
  };
}

export function maybeUnlockJiangYiDaijingPeace(
  state: GameState,
  army: ArmyState | undefined,
  victorFactionId: string,
  defeatedFactionId: string,
  warNumber: number,
): GameState {
  return victorFactionId === state.playerFactionId
    && defeatedFactionId === 'an'
    && warNumber === 1
    && army?.generalTalentId === 't-jiang-yi'
    ? unlockJiangYiCodexStory(state, 'jiang-yi-first-war')
    : state;
}

function unlockJiangYiCodexStory(state: GameState, storyId: 'jiang-yi-policy' | 'jiang-yi-first-war'): GameState {
  const entryId = 't-jiang-yi';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.stories?.[storyId]) return state;
  const story = storyId === 'jiang-yi-policy'
    ? { title: '江逸・致君上', message: '江逸以丞相之位主持首項政策，人物篇「致君上」已解鎖。' }
    : { title: '江逸・大井川戰報', message: '江逸統兵擊潰安氏丹陽並迫使其求和，人物篇「大井川戰報」已解鎖。' };
  return {
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: {
        ...progress,
        stories: { ...(progress.stories || {}), [storyId]: { unlockedAt: Date.now() } },
      },
    },
    pendingCodexNotification: { entryId, storyId, title: story.title, message: story.message },
    logs: [...state.logs.slice(-50), {
      id: `codex-${storyId}-${Date.now()}`,
      text: `風雲史錄：${story.message}`,
      time: Date.now(),
      type: 'info',
    }],
  };
}

function unlockWeiYingCodexStory(state: GameState, storyId: 'wei-ying-court-record' | 'wei-ying-wind-sickness'): GameState {
  const entryId = 't-wei-ying';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.stories?.[storyId]) return state;
  const story = storyId === 'wei-ying-court-record'
    ? { title: '魏英・朝會記事', message: '魏英以朝臣之位主持政策，人物篇「朝會記事」已解鎖。' }
    : { title: '魏英・風疾', message: '魏英完成政策並統領軍隊完成訓練，人物篇「風疾」已解鎖。' };
  return {
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: {
        ...progress,
        stories: { ...(progress.stories || {}), [storyId]: { unlockedAt: Date.now() } },
      },
    },
    pendingCodexNotification: { entryId, storyId, title: story.title, message: story.message },
    logs: [...state.logs.slice(-50), {
      id: `codex-${storyId}-${Date.now()}`,
      text: `風雲史錄：${story.message}`,
      time: Date.now(),
      type: 'info',
    }],
  };
}

function recordWeiYingWindSicknessCondition(
  state: GameState,
  condition: 'policy-completed' | 'training-completed',
): GameState {
  const entryId = 't-wei-ying';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.conditions?.[condition]) return state;
  const conditions = { ...(progress.conditions || {}), [condition]: true };
  const nextState: GameState = {
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: { ...progress, conditions },
    },
  };
  return conditions['policy-completed'] && conditions['training-completed']
    ? unlockWeiYingCodexStory(nextState, 'wei-ying-wind-sickness')
    : nextState;
}

function enqueueCodexNotification(state: GameState, notification: CodexNotification): GameState {
  if (!state.pendingCodexNotification) return { ...state, pendingCodexNotification: notification };
  return {
    ...state,
    pendingCodexNotifications: [...(state.pendingCodexNotifications || []), notification],
  };
}

/** 全部人物篇完成後，將對應靈蘊以帳號級圖鑑進度永久保存；通知僅在首次取得時加入佇列。 */
function maybeUnlockCodexSpirit(state: GameState, entryId: string): GameState {
  const entry = getCodexEntry(entryId);
  const progress = state.characterCodex?.[entryId];
  if (!entry || !progress?.unlockedAt || progress.spiritUnlockedAt) return state;
  if (!entry.stories.every((story) => Boolean(progress.stories?.[story.id]))) return state;
  const unlockedAt = Date.now();
  const nextState: GameState = {
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: { ...progress, spiritUnlockedAt: unlockedAt },
    },
    logs: [...state.logs.slice(-50), {
      id: `spirit-unlocked-${entryId}-${unlockedAt}`,
      text: `靈蘊覺醒：${entry.name}的全部人物篇已完成，可於任一存檔召喚${entry.spirit.name}。`,
      time: unlockedAt,
      type: 'info',
    }],
  };
  return enqueueCodexNotification(nextState, {
    entryId,
    title: `靈蘊覺醒・${entry.spirit.name}`,
    message: `${entry.name}的全部人物篇已完成。已獲得${entry.spirit.name}靈蘊，可在每份存檔各召喚一次。`,
  });
}

function maybeUnlockAllCodexSpirits(state: GameState): GameState {
  return ['t-jiang-yi', 't-wei-ying', 't-li-zhong-ge', 't-bai-jing-yi'].reduce(
    (nextState, entryId) => maybeUnlockCodexSpirit(nextState, entryId),
    state,
  );
}

/** 靈蘊能力、智謀與專長完整承接來源人物；其獎勵永久歸帳號，召喚紀錄只屬於當前存檔。 */
function summonCodexSpirit(state: GameState, entryId: string): GameState {
  const entry = getCodexEntry(entryId);
  const playerFactionId = state.playerFactionId;
  const progress = state.characterCodex?.[entryId];
  if (!entry || !playerFactionId || !progress?.spiritUnlockedAt || state.summonedSpirits?.[entryId]) return state;
  const talentId = entry.spirit.id;
  const assignments = state.courtTalents[playerFactionId] || [];
  const summonedAt = Date.now();
  return appendGameLog({
    ...state,
    recruitedTalents: {
      ...state.recruitedTalents,
      [talentId]: {
        id: talentId,
        name: entry.spirit.name,
        faction: playerFactionId,
        attrs: [...entry.attributes],
        age: 0,
        strategy: entry.strategy,
        biography: entry.spirit.biography,
        abilities: { ...entry.abilities },
        source: 'spirit',
      },
    },
    courtTalents: {
      ...state.courtTalents,
      [playerFactionId]: assignments.some((assignment) => assignment.talentId === talentId)
        ? assignments
        : [...assignments, { talentId, role: 'idle', yearAppointed: state.gameYear }],
    },
    summonedSpirits: {
      ...(state.summonedSpirits || {}),
      [entryId]: { summonedAt, talentId },
    },
  }, `靈蘊${entry.spirit.name}應召而至，已列入禮賢館，可任命為朝臣或將領；本存檔不可再次召喚。`);
}

function maybeUnlockLiZhonggeLegalistStories(state: GameState, factionId: string): GameState {
  if (factionId !== state.playerFactionId) return state;
  const entryId = 't-li-zhong-ge';
  const progress = state.characterCodex?.[entryId];
  const playerStillHasLiZhongge = (state.courtTalents[factionId] || []).some((assignment) => assignment.talentId === entryId);
  if (!progress?.unlockedAt || !playerStillHasLiZhongge) return state;
  const legalistPolicies = (state.completedPolicies[factionId] || []).filter((policyId) => policyId.startsWith('legalist-'));
  const isSicheng = (state.courtTalents[factionId] || []).some((assignment) => (
    assignment.talentId === entryId && assignment.role === 'minister' && assignment.officeId === 'sicheng'
  ));
  let nextState = state;
  if (isSicheng && legalistPolicies.length >= 1) nextState = unlockLiZhonggeCodexStory(nextState, 'li-zhongge-ruined-temple');
  if (legalistPolicies.length >= 3) nextState = unlockLiZhonggeCodexStory(nextState, 'li-zhongge-resist-fields');
  return nextState;
}

function unlockLiZhonggeCodexStory(state: GameState, storyId: 'li-zhongge-ruined-temple' | 'li-zhongge-resist-fields'): GameState {
  const entryId = 't-li-zhong-ge';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.stories?.[storyId]) return state;
  const story = storyId === 'li-zhongge-ruined-temple'
    ? { title: '李重葛・破廟', message: '李重葛任司丞後見證首項法家政策完成，人物篇「破廟」已解鎖。' }
    : { title: '李重葛・抗田', message: '李重葛見證三項法家政策完成，人物篇「抗田」已解鎖。' };
  return enqueueCodexNotification({
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: {
        ...progress,
        stories: { ...(progress.stories || {}), [storyId]: { unlockedAt: Date.now() } },
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `codex-${storyId}-${Date.now()}`,
      text: `風雲史錄：${story.message}`,
      time: Date.now(),
      type: 'info',
    }],
  }, { entryId, storyId, title: story.title, message: story.message });
}

function isPlayerAnWithBaiJingyiAppointed(state: GameState, factionId: string): boolean {
  return factionId === 'an'
    && factionId === state.playerFactionId
    && (state.courtTalents[factionId] || []).some((assignment) => (
      assignment.talentId === 't-bai-jing-yi' && assignment.role !== 'idle'
    ));
}

function recordBaiJingyiColdRainEnvoy(state: GameState, fromFactionId: string, toFactionId: string): GameState {
  if (toFactionId !== 'xiao' || !isPlayerAnWithBaiJingyiAppointed(state, fromFactionId)) return state;
  const entryId = 't-bai-jing-yi';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.conditions?.['bai-jingyi-xiao-envoy-completed']) return state;
  return maybeUnlockBaiJingyiColdRain({
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: {
        ...progress,
        conditions: { ...(progress.conditions || {}), 'bai-jingyi-xiao-envoy-completed': true },
      },
    },
  }, fromFactionId);
}

function maybeUnlockBaiJingyiColdRain(state: GameState, factionId: string): GameState {
  const progress = state.characterCodex?.['t-bai-jing-yi'];
  return progress?.conditions?.['bai-jingyi-xiao-envoy-completed'] && isPlayerAnWithBaiJingyiAppointed(state, factionId)
    ? unlockBaiJingyiCodexStory(state, 'bai-jingyi-cold-rain')
    : state;
}

function maybeUnlockBaiJingyiTianwu(
  state: GameState,
  attackerFactionId: string,
  defenderFactionId: string,
  capturedCityId: string,
): GameState {
  return attackerFactionId === 'an'
    && defenderFactionId === 'xiao'
    && capturedCityId === 'A-7'
    && isPlayerAnWithBaiJingyiAppointed(state, attackerFactionId)
    ? unlockBaiJingyiCodexStory(state, 'bai-jingyi-tianwu')
    : state;
}

function unlockBaiJingyiCodexStory(state: GameState, storyId: 'bai-jingyi-cold-rain' | 'bai-jingyi-tianwu'): GameState {
  const entryId = 't-bai-jing-yi';
  const progress = state.characterCodex?.[entryId];
  if (!progress?.unlockedAt || progress.stories?.[storyId]) return state;
  const story = storyId === 'bai-jingyi-cold-rain'
    ? { title: '白靜伊・丹陽府，寒雨', message: '白靜伊完成對蕭氏大祁的出使，人物篇「丹陽府，寒雨」已解鎖。' }
    : { title: '白靜伊・天武', message: '白靜伊見證安氏攻佔天武城，人物篇「天武」已解鎖。' };
  return enqueueCodexNotification({
    ...state,
    characterCodex: {
      ...(state.characterCodex || {}),
      [entryId]: {
        ...progress,
        stories: { ...(progress.stories || {}), [storyId]: { unlockedAt: Date.now() } },
      },
    },
    logs: [...state.logs.slice(-50), {
      id: `codex-${storyId}-${Date.now()}`,
      text: `風雲史錄：${story.message}`,
      time: Date.now(),
      type: 'info',
    }],
  }, { entryId, storyId, title: story.title, message: story.message });
}

export function formatPassBreachLog(defenderFactionName: string, passName: string, attackerFactionName: string): string {
  return `${defenderFactionName}的${passName}被${attackerFactionName}攻破！`;
}

// ============ Court & Army Functions ============

function assignTalent(state: GameState, factionId: string, talentId: string, role: 'minister' | 'general', officeId?: string, armyId?: string): GameState {
  const talent = getEraTalents(state.era).find(t => t.id === talentId) || state.recruitedTalents[talentId];
  if (!talent || talent.faction !== factionId) return state;
  // 檢查解鎖年份
  if ((talent as any).unlockYear && state.gameYear < (talent as any).unlockYear) return state;
  const currentAssignments = state.courtTalents[factionId] || [];
  const existingForTalent = currentAssignments.filter(a => a.talentId === talentId);
  if (role === 'minister') {
    if (!officeId) return state;
    const office = (FACTION_OFFICES[factionId] || []).find(candidate => candidate.id === officeId);
    const isGuestOffice = officeId === GUEST_OFFICER_ID;
    const officeCapacity = office?.count ?? (isGuestOffice ? (state.guestOfficerSlots ?? 0) : 0);
    if (!office && !isGuestOffice) return state;
    const currentOfficeHolders = currentAssignments.filter(a => a.role === 'minister' && a.officeId === officeId && a.talentId !== talentId);
    if (currentOfficeHolders.length >= officeCapacity) return state;
  }
  // 任命會消耗禮賢館人才身分，但仍允許朝臣兼任將領。
  const filtered = currentAssignments.filter(a => !(
    a.talentId === talentId && (a.role === role || a.role === 'idle')
  ));

  const newAssignment: TalentAssignment = { talentId, role, officeId, armyId, yearAppointed: state.gameYear };
  // 若為將領且有指定軍隊，同步更新軍隊的 generalTalentId
  let updatedArmies = state.armies;
  if (role === 'general' && armyId) {
    updatedArmies = {
      ...state.armies,
      [armyId]: {
        ...state.armies[armyId],
        generalTalentId: talentId,
      },
    };
  }
  return {
    ...state,
    armies: updatedArmies,
    courtTalents: {
      ...state.courtTalents,
      [factionId]: [...filtered, newAssignment],
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${talent.name}被任命為${role === 'minister' ? '朝臣' : '將領'}`,
      time: Date.now(),
      type: 'info',
    }],
  };
}

function appendGameLog(state: GameState, text: string): GameState {
  return {
    ...state,
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text,
      time: Date.now(),
      type: 'info',
    }],
  };
}

/** 僅學府接納、且仍閒置於禮賢館的人才可被驅逐；歷史朝臣與宗府子嗣均不在 recruitedTalents。 */
function expelIdleTalent(state: GameState, factionId: string, talentId: string): GameState {
  const talent = state.recruitedTalents[talentId];
  const assignments = state.courtTalents[factionId] || [];
  const idleAssignment = assignments.find((assignment) => assignment.talentId === talentId && assignment.role === 'idle');
  if (!talent || talent.faction !== factionId || !idleAssignment || talent.source === 'royal' || talent.source === 'spirit') return state;

  const { [talentId]: _removedTalent, ...remainingRecruitedTalents } = state.recruitedTalents;
  return appendGameLog({
    ...state,
    recruitedTalents: remainingRecruitedTalents,
    courtTalents: {
      ...state.courtTalents,
      [factionId]: assignments.filter((assignment) => assignment.talentId !== talentId),
    },
  }, `${talent.name}已自禮賢館驅逐。`);
}

function unlockGuestOfficer(state: GameState, factionId: string): GameState {
  const faction = state.factions[factionId];
  if (!faction || factionId !== state.playerFactionId) return state;
  const currentSlots = state.guestOfficerSlots ?? 0;
  if (currentSlots >= MAX_GUEST_OFFICER_SLOTS) {
    return appendGameLog(state, `客卿席位已達上限（${MAX_GUEST_OFFICER_SLOTS}席）。`);
  }

  const completedPolicyCount = (state.completedPolicies[factionId] || []).length;
  const requiredPolicies = currentSlots === 0 ? 3 : currentSlots === 1 ? 5 : 0;
  const requiredFood = currentSlots >= 2 ? 10000 : 0;
  if (completedPolicyCount < requiredPolicies) {
    return appendGameLog(state, `解鎖第${currentSlots + 1}席客卿須完成${requiredPolicies}項政策（目前${completedPolicyCount}項）。`);
  }
  if (faction.food < requiredFood) {
    return appendGameLog(state, `解鎖第${currentSlots + 1}席客卿需糧草${requiredFood.toLocaleString()}（目前${Math.floor(faction.food).toLocaleString()}）。`);
  }

  return appendGameLog({
    ...state,
    guestOfficerSlots: currentSlots + 1,
    factions: {
      ...state.factions,
      [factionId]: { ...faction, food: faction.food - requiredFood },
    },
  }, `已解鎖第${currentSlots + 1}席客卿${requiredFood > 0 ? `，消耗糧草${requiredFood.toLocaleString()}` : ''}。`);
}

// 學府系統：每月生成新來訪人才
function generateVisitors(state: GameState): GameState {
  const playerFactionId = state.playerFactionId;
  if (!playerFactionId) return state;
  const surnames = RANDOM_SURNAMES;
  const givenNames = RANDOM_GIVEN_NAMES;
  const attrsPool = RANDOM_ATTRS;
  const newVisitors: AcademyVisitor[] = [];
  const count = 2 + Math.floor(Math.random() * 2); // 2-3位
  for (let i = 0; i < count; i++) {
    const surname = surnames[Math.floor(Math.random() * surnames.length)];
    const given = givenNames[Math.floor(Math.random() * givenNames.length)];
    const attrs = attrsPool[Math.floor(Math.random() * attrsPool.length)];
    const strategy = 1 + Math.floor(Math.random() * 3);
    newVisitors.push({
      id: `visitor-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: surname + given,
      attrs,
      faction: playerFactionId,
      arrivedYear: state.gameYear,
      arrivedMonth: state.gameMonth,
      age: 16 + Math.floor(Math.random() * 40), // 16-55歲
      strategy, // 1-3星
      abilities: generateTalentAbilities(attrs, strategy),
    });
  }
  return {
    ...state,
    academyVisitors: [...state.academyVisitors, ...newVisitors],
  };
}

// 學府系統：接納來訪人才至禮賢館，之後才可在朝堂指派職位。
function recruitVisitor(state: GameState, visitorId: string): GameState {
  const visitor = state.academyVisitors.find(v => v.id === visitorId);
  if (!visitor) return state;
  if (getFactionTalentCount(state, visitor.faction) >= TALENT_CAPACITY) {
    const factionName = state.factions[visitor.faction]?.name || visitor.faction;
    return {
      ...state,
      logs: [...state.logs.slice(-50), {
        id: `talent-capacity-${visitor.faction}-${Date.now()}`,
        text: `${factionName}禮賢館已滿（${TALENT_CAPACITY}/${TALENT_CAPACITY}），暫時無法接納${visitor.name}。`,
        time: Date.now(),
        type: 'info',
      }],
    };
  }
  // 從來訪列表中移除
  const remainingVisitors = state.academyVisitors.filter(v => v.id !== visitorId);
  // 建立動態人才記錄
  const newTalentId = `dyn-${visitor.id}`;
  const newAssignment: TalentAssignment = { talentId: newTalentId, role: 'idle', yearAppointed: state.gameYear };
  const currentAssignments = state.courtTalents[visitor.faction] || [];
  // 將動態人才資料存入 recruitedTalents
  const newRecruited = {
    ...state.recruitedTalents,
    [newTalentId]: {
      id: newTalentId,
      name: visitor.name,
      faction: visitor.faction,
      attrs: visitor.attrs,
      age: visitor.age || 25,
      strategy: visitor.strategy || 2,
      biography: visitor.biography,
      abilities: visitor.abilities || generateTalentAbilities(visitor.attrs, visitor.strategy || 2),
    },
  };
  return {
    ...state,
    academyVisitors: remainingVisitors,
    recruitedTalents: newRecruited,
    courtTalents: {
      ...state.courtTalents,
      [visitor.faction]: [...currentAssignments, newAssignment],
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${visitor.name}已接納至禮賢館`,
      time: Date.now(),
      type: 'info',
    }],
  };
}

// 學府系統：送走來訪人才
function dismissVisitor(state: GameState, visitorId: string): GameState {
  return {
    ...state,
    academyVisitors: state.academyVisitors.filter(v => v.id !== visitorId),
  };
}

function unassignTalent(state: GameState, factionId: string, talentId: string, role?: 'minister' | 'general'): GameState {
  const currentAssignments = state.courtTalents[factionId] || [];
  const removedRoles = currentAssignments.filter(a => a.talentId === talentId && (!role || a.role === role));
  if (removedRoles.length === 0) return state;
  const retainedAssignments = currentAssignments.filter(a => !(a.talentId === talentId && (!role || a.role === role)));
  const stillAssigned = retainedAssignments.some(a => a.talentId === talentId && a.role !== 'idle');
  const alreadyIdle = retainedAssignments.some(a => a.talentId === talentId && a.role === 'idle');
  const newAssignments = stillAssigned || alreadyIdle
    ? retainedAssignments
    : [...retainedAssignments, { talentId, role: 'idle' as const, yearAppointed: state.gameYear }];
  let armies = state.armies;
  if (!role || role === 'general') {
    armies = Object.fromEntries(Object.entries(state.armies).map(([armyId, army]) => [
      armyId,
      army.generalTalentId === talentId ? { ...army, generalTalentId: undefined } : army,
    ]));
  }
  return {
    ...state,
    armies,
    courtTalents: {
      ...state.courtTalents,
      [factionId]: newAssignments,
    },
  };
}

function upgradeArmy(state: GameState, armyId: string): GameState {
  const army = state.armies[armyId];
  if (!army) return state;
  const faction = state.factions[army.factionId];
  if (!faction) return state;
  if (army.tier >= ARMY_TIERS.length) return state; // 已達最高階

  const newTier = army.tier + 1;
  const tierInfo = ARMY_TIERS[newTier - 1];
  const maxTroops = tierInfo.soldiers;
  // 升階消耗：糧草 = tier * 2000
  const cost = newTier * 2000;
  if (faction.food < cost) return state;

  return {
    ...state,
    factions: {
      ...state.factions,
      [army.factionId]: { ...faction, food: faction.food - cost },
    },
    armies: {
      ...state.armies,
      [armyId]: { ...army, tier: newTier, troops: Math.min(army.troops, maxTroops) },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${army.name}升階至${newTier}階（上限${maxTroops}人）`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

function assignTroops(state: GameState, armyId: string, troops: number): GameState {
  const army = state.armies[armyId];
  if (!army) return state;
  const faction = state.factions[army.factionId];
  if (!faction) return state;
  const tierInfo = ARMY_TIERS[army.tier - 1];
  const maxTroops = tierInfo.soldiers;
  // 將目標兵種編制縮放至指定兵力，並以餘額補正，確保合計永不超過實際兵力。
  function scaleComposition(sourceTroops: number, newTroops: number, comp: Record<string, number>): Record<string, number> {
    const entries = Object.entries(comp).filter(([, value]) => value > 0);
    if (sourceTroops <= 0 || entries.length === 0 || newTroops <= 0) return {};
    const ratio = newTroops / sourceTroops;
    const result: Record<string, number> = {};
    let allocated = 0;
    for (const [unit, count] of entries) {
      const scaled = Math.floor(count * ratio);
      if (scaled > 0) result[unit] = scaled;
      allocated += scaled;
    }
    // 由兵種編制比例產生的無條件捨去餘額，按既有順序補足。
    let remainder = Math.max(0, newTroops - allocated);
    for (const [unit] of entries) {
      if (remainder <= 0) break;
      result[unit] = (result[unit] || 0) + 1;
      remainder -= 1;
    }
    return result;
  }
  const configuredTroops = Math.max(army.troops, army.targetTroops || 0, Object.values(army.targetComposition || {}).reduce((sum, value) => sum + value, 0));
  const configuredComposition = Object.keys(army.targetComposition || {}).length > 0
    ? army.targetComposition!
    : army.unitComposition;
  if (troops < 0) {
    // 減兵：將兵力退回陣營池
    const reduceAmount = Math.min(-troops, army.troops);
    if (reduceAmount <= 0) return state;
    const newTroops = army.troops - reduceAmount;
    const newTargetComposition = scaleComposition(configuredTroops, newTroops, configuredComposition);
    return {
      ...state,
      factions: {
        ...state.factions,
        [army.factionId]: { ...faction, troops: faction.troops + reduceAmount },
      },
      armies: {
        ...state.armies,
        [armyId]: { ...army, troops: newTroops, unitComposition: newTargetComposition, targetTroops: newTroops, targetComposition: newTargetComposition },
      },
    };
  }
  // 加兵：從陣營池分配到軍隊
  const actualTroops = Math.min(troops, maxTroops - army.troops, faction.troops);
  if (actualTroops <= 0) return state;
  const newTroops = army.troops + actualTroops;
  // 戰場減員不改變倖存老兵的戰力；但手動補入的所有預備兵馬皆視為戰力 60 的新兵，
  // 因而依新、舊兵力比例下修整體戰力，需再經三個月訓練恢復。
  const replenishedPower = army.troops > 0
    ? Math.round(((army.power * army.troops) + (60 * actualTroops)) / newTroops)
    : 60;
  // 只有玩家將編制擴張到既定目標以上時才提高目標；一般戰損回補維持原設定上限與比例。
  const isExpandingTarget = newTroops > configuredTroops;
  const newTargetTroops = isExpandingTarget ? newTroops : configuredTroops;
  const newTargetComposition = isExpandingTarget
    ? scaleComposition(configuredTroops, newTargetTroops, configuredComposition)
    : configuredComposition;
  const newComp = scaleComposition(newTargetTroops, newTroops, newTargetComposition);
  return {
    ...state,
    factions: {
      ...state.factions,
      [army.factionId]: { ...faction, troops: faction.troops - actualTroops },
    },
    armies: {
      ...state.armies,
        [armyId]: {
          ...army,
          troops: newTroops,
          power: replenishedPower,
          unitComposition: newComp,
          targetTroops: newTargetTroops,
          targetComposition: newTargetComposition,
        },
    },
  };
}

function setArmyTarget(state: GameState, armyId: string, targetNodeId: string | null): GameState {
  const army = state.armies[armyId];
  if (!army) return state;
  return {
    ...state,
    armies: {
      ...state.armies,
      [armyId]: { ...army, targetNodeId: targetNodeId || undefined },
    },
  };
}

function setUnitComposition(state: GameState, armyId: string, composition: Record<string, number>): GameState {
  const army = state.armies[armyId];
  if (!army) return state;
  const allowedUnits = FACTION_UNITS[army.factionId] || [];
  // 過濾只保留允許的兵種
  const filtered: Record<string, number> = {};
  for (const [unit, count] of Object.entries(composition)) {
    if (allowedUnits.includes(unit) && count >= 0) {
      filtered[unit] = count;
    }
  }
  return {
    ...state,
    armies: {
      ...state.armies,
      [armyId]: {
        ...army,
        unitComposition: filtered,
        targetTroops: army.troops,
        targetComposition: filtered,
      },
    },
  };
}

// ============ Army Training ============

function startTraining(state: GameState, armyId: string): GameState {
  const army = state.armies[armyId];
  if (!army) return state;
  if (army.isMoving) return state; // 行軍中不能訓練
  if (army.power >= 100) return state; // 已達上限
  const compositionTotal = Object.values(army.unitComposition).reduce((sum, count) => sum + count, 0);
  const hasAssignedGeneral = Boolean(army.generalTalentId) && state.courtTalents[army.factionId]?.some(assignment =>
    assignment.role === 'general' && assignment.armyId === armyId && assignment.talentId === army.generalTalentId
  );
  // 必須先完成兵馬編制、兵種配置與將領任命；將領不得同時執行其他任務。
  if (army.troops <= 0 || compositionTotal !== army.troops || !hasAssignedGeneral) return state;
  if (army.generalTalentId && state.talentAssignments[army.generalTalentId]) return state;
  // 每次訓練固定花費三個遊戲月，完成後提升十點戰力。
  const trainingTarget = Math.min(100, army.power + 10);
  const newTalentAssignments = { ...state.talentAssignments };
  if (army.generalTalentId) newTalentAssignments[army.generalTalentId] = { type: 'training', armyId };
  return {
    ...state,
    armies: {
      ...state.armies,
      [armyId]: { ...army, isTraining: true, trainingProgress: 0, trainingTarget },
    },
    talentAssignments: newTalentAssignments,
  };
}

// ============ 拓荒系統 ============

// 連接野村到城池（需建設道路）
function connectVillage(state: GameState, villageId: string, cityId: string): GameState {
  const village = state.villages[villageId];
  if (!village) return state;
  const city = state.cities[cityId];
  if (!city) return state;
  // 只有玩家政權可以連接
  if (state.playerFactionId && city.factionId !== state.playerFactionId) return state;
  // 消耗糧草
  const faction = state.factions[city.factionId];
  if (!faction) return state;
  const cost = 500; // 連接消耗
  if (faction.food < cost) return state;

  return {
    ...state,
    factions: {
      ...state.factions,
      [city.factionId]: { ...faction, food: faction.food - cost },
    },
    villages: {
      ...state.villages,
      [villageId]: { ...village, ownerFactionId: city.factionId, connectedCityId: cityId },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${village.name}已連接至${city.name}，歸屬${getEraConfig(state.era).factions[city.factionId]?.name || ''}`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

// 升級野村等級（1→2→3，三級後可變成城鎮）
function upgradeVillage(state: GameState, villageId: string): GameState {
  const village = state.villages[villageId];
  if (!village) return state;
  if (!village.ownerFactionId) return state; // 未歸屬不能升級
  if (village.isUpgrading) return state; // 已在升級中

  const faction = state.factions[village.ownerFactionId];
  if (!faction) return state;
  const cost = 300 * village.level;
  if (faction.food < cost) return state;

  return {
    ...state,
    factions: {
      ...state.factions,
      [village.ownerFactionId]: { ...faction, food: faction.food - cost },
    },
    villages: {
      ...state.villages,
      [villageId]: { ...village, isUpgrading: true, upgradeProgress: 0 },
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${village.name}開始升級...`,
      time: Date.now(),
      type: 'build',
    }],
  };
}

// ============ Encounter Resolution ============

function resolveEncounter(state: GameState, playerTactics: string[]): GameState {
  const encounter = state.encounterData;
  if (!encounter || encounter.resolved) return state;

  const newState = { ...state };
  newState.armies = { ...state.armies };
  newState.battles = { ...state.battles };
  newState.factions = { ...state.factions };

  // Apply tactics: each tactic randomly reduces 2-10% of enemy troops
  let troops1 = encounter.troops1;
  let troops2 = encounter.troops2;
  const initialTroops1 = encounter.troops1;
  const initialTroops2 = encounter.troops2;
  const power1 = encounter.power1;
  const power2 = encounter.power2;

  if (encounter.playerSide === 1) {
    // Player is side 1, tactics reduce enemy (side 2) troops
    for (const _tactic of playerTactics) {
      const reduction = 0.02 + Math.random() * 0.08; // 2-10%
      troops2 = Math.floor(troops2 * (1 - reduction));
    }
  } else if (encounter.playerSide === 2) {
    for (const _tactic of playerTactics) {
      const reduction = 0.02 + Math.random() * 0.08;
      troops1 = Math.floor(troops1 * (1 - reduction));
    }
  }

  // beta.0.11：混編逐兵種結算。弓弩兵先手以 30/100 基礎傷害先消耗敵軍，
  // 再按基礎傷害、相剋倍率與既有戰力比較；完全相同時以 50% 機率決勝。
  const army1 = newState.armies[encounter.army1Id];
  const army2 = newState.armies[encounter.army2Id];
  const opening1 = getCompositionDamageScore(army1, troops1, army2, troops2);
  const opening2 = getCompositionDamageScore(army2, troops2, army1, troops1);
  troops1 = Math.max(0, troops1 - Math.min(troops1, Math.floor((opening2.firstStrike * (power2 / 100)) / 100)));
  troops2 = Math.max(0, troops2 - Math.min(troops2, Math.floor((opening1.firstStrike * (power1 / 100)) / 100)));
  const combat1 = getCompositionDamageScore(army1, troops1, army2, troops2);
  const combat2 = getCompositionDamageScore(army2, troops2, army1, troops1);
  const score1 = combat1.score * (power1 / 100);
  const score2 = combat2.score * (power2 / 100);
  const side1Wins = score1 === score2 ? Math.random() < 0.5 : score1 > score2;

  // Winner casualties: 0-5% on road
  const winnerCasualtyRate = Math.random() * 0.05;
  // Loser survival: 40-60%
  const loserSurvivalRate = 0.4 + Math.random() * 0.2;

  let winnerTroops: number, loserTroops: number;
  let winnerSide: 1 | 2;
  let winnerArmyId: string, loserArmyId: string;
  let winnerFactionId: string, loserFactionId: string;
  let winnerBattleId: string, loserBattleId: string;

  if (side1Wins) {
    winnerSide = 1;
    winnerTroops = Math.floor(troops1 * (1 - winnerCasualtyRate));
    loserTroops = Math.floor(troops2 * loserSurvivalRate);
    winnerArmyId = encounter.army1Id;
    loserArmyId = encounter.army2Id;
    winnerFactionId = encounter.faction1Id;
    loserFactionId = encounter.faction2Id;
    winnerBattleId = encounter.battle1Id;
    loserBattleId = encounter.battle2Id;
  } else {
    winnerSide = 2;
    winnerTroops = Math.floor(troops2 * (1 - winnerCasualtyRate));
    loserTroops = Math.floor(troops1 * loserSurvivalRate);
    winnerArmyId = encounter.army2Id;
    loserArmyId = encounter.army1Id;
    winnerFactionId = encounter.faction2Id;
    loserFactionId = encounter.faction1Id;
    winnerBattleId = encounter.battle2Id;
    loserBattleId = encounter.battle1Id;
  }

  // Update winner army: continue marching
  const winnerArmy = newState.armies[winnerArmyId];
  if (winnerArmy) {
    const wInfo = armyTierInfo(winnerArmy);
    const wMax = wInfo ? wInfo.soldiers : winnerTroops;
    const winnerBattle = newState.battles[winnerBattleId];
    if (winnerBattle) {
      if (winnerBattle.isGarrisonInterception) {
        delete newState.battles[winnerBattleId];
        newState.armies[winnerArmyId] = {
          ...winnerArmy,
          troops: Math.min(wMax, winnerTroops),
          isMoving: false,
          stationedAt: winnerBattle.targetNodeId,
        };
      } else {
      newState.battles[winnerBattleId] = {
        ...winnerBattle,
        troops: winnerTroops,
        status: winnerBattle.currentStep >= winnerBattle.path.length - 1 ? 'arrived' : 'marching',
        encounterBattleId: undefined,
      };
      // 直接用戰後剩餘兵力覆蓋，避免重複累加
      newState.armies[winnerArmyId] = { ...winnerArmy, troops: Math.min(wMax, winnerTroops), isMoving: true };
      if (winnerBattle.currentStep >= winnerBattle.path.length - 1) {
        const targetCity = newState.cities[winnerBattle.targetNodeId];
        if (targetCity && winnerArmy.factionId === newState.playerFactionId) {
          newState.pendingSiegeNotification = {
            armyId: winnerArmyId,
            armyName: winnerArmy.name,
            targetNodeId: winnerBattle.targetNodeId,
            targetName: targetCity.name,
            factionId: winnerArmy.factionId,
            battleId: winnerBattleId,
          };
          newState.phase = 'paused';
        }
      }
      }
    } else {
      newState.armies[winnerArmyId] = { ...winnerArmy, troops: Math.min(wMax, winnerTroops), isMoving: true };
    }
  }

  // Update loser army: retreat to previous friendly city
  const loserArmy = newState.armies[loserArmyId];
  const loserBattle = newState.battles[loserBattleId];
  let retreatCityId: string | null = null;
  if (loserBattle?.isGarrisonInterception) {
    delete newState.battles[loserBattleId];
    const fallbackCity = Object.values(newState.cities).find(city =>
      city.factionId === loserFactionId && city.id !== loserBattle.targetNodeId && city.isCapital
    ) || Object.values(newState.cities).find(city =>
      city.factionId === loserFactionId && city.id !== loserBattle.targetNodeId
    );
    if (loserArmy) {
      const lInfo = armyTierInfo(loserArmy);
      const lMax = lInfo ? lInfo.soldiers : loserTroops;
      newState.armies[loserArmyId] = {
        ...loserArmy,
        troops: Math.min(lMax, loserTroops),
        isMoving: false,
        stationedAt: fallbackCity?.id,
        cooldownUntil: loserFactionId !== newState.playerFactionId ? gameClockMs(state) + 30000 : undefined,
      };
    }
  } else if (loserBattle) {
    const retreatTarget = getSafeRetreatTarget(newState, loserFactionId, loserBattle.path, loserBattle.currentStep);
    retreatCityId = retreatTarget?.cityId || null;
    if (retreatTarget && !retreatTarget.onOriginalPath && loserArmy) {
      // 原路沒有可安全返回的本國城池時，直接撤至最近友城；此為戰後安全撤離，絕不觸發遭遇戰。
      delete newState.battles[loserBattleId];
      const lInfo = armyTierInfo(loserArmy);
      newState.armies[loserArmyId] = {
        ...loserArmy,
        troops: Math.min(lInfo ? lInfo.soldiers : loserTroops, loserTroops),
        isMoving: false,
        marchPath: [],
        stationedAt: retreatTarget.cityId,
        cooldownUntil: loserFactionId !== newState.playerFactionId ? gameClockMs(state) + 30000 : undefined,
      };
    } else if (retreatTarget) {
      newState.battles[loserBattleId] = {
        ...loserBattle,
        troops: loserTroops,
        status: 'retreating',
        encounterBattleId: undefined,
        currentStep: loserBattle.currentStep,
        progress: 0,
        retreatTargetStep: retreatTarget.pathStep,
      };
    }
  }
  if (loserArmy) {
    const lInfo = armyTierInfo(loserArmy);
    const lMax = lInfo ? lInfo.soldiers : loserTroops;
    // AI敗方設置冷卻標記（在撤退到達後才正式設置 cooldownUntil）
    const isAILoser = loserFactionId !== newState.playerFactionId;
    // 直接用戰後剩餘兵力覆蓋，避免重複累加
    const alreadySafeAtCity = Boolean(retreatCityId && !newState.battles[loserBattleId]);
    newState.armies[loserArmyId] = { ...newState.armies[loserArmyId] || loserArmy, troops: Math.min(lMax, loserTroops), isMoving: !alreadySafeAtCity, cooldownUntil: isAILoser ? gameClockMs(state) + 30000 : undefined };
  }

  // Log
  const winnerFactionName = newState.factions[winnerFactionId]?.name || '未知';
  const loserFactionName = newState.factions[loserFactionId]?.name || '未知';
  newState.logs = [...newState.logs.slice(-50), {
    id: `log-${Date.now()}-${Math.random()}`,
    text: `路上交戰：${winnerFactionName}勝，${loserFactionName}敗退（生還${Math.round(loserSurvivalRate * 100)}%）`,
    time: Date.now(),
    type: 'war',
  }];

  // 累積warStats: 野外相遇戰鬥損失
  const encLoss1 = troops1 - winnerTroops; // side1損失（如果side1勝）或 troops1 - loserTroops（如果side1敗）
  const encLoss2 = troops2 - winnerTroops; // side2損失（如果side2勝）或 troops2 - loserTroops（如果side2敗）
  const actualLoss1 = side1Wins ? Math.floor(troops1 * winnerCasualtyRate) : Math.floor(troops1 * (1 - loserSurvivalRate));
  const actualLoss2 = side1Wins ? Math.floor(troops2 * (1 - loserSurvivalRate)) : Math.floor(troops2 * winnerCasualtyRate);
  void encLoss1; void encLoss2; // avoid unused
  const f1WS = { ...(newState.factions[encounter.faction1Id]?.warStats || {}) };
  if (f1WS[encounter.faction2Id]) f1WS[encounter.faction2Id]!.totalTroopsLost += actualLoss1;
  newState.factions[encounter.faction1Id] = { ...newState.factions[encounter.faction1Id]!, warStats: f1WS };
  const f2WS = { ...(newState.factions[encounter.faction2Id]?.warStats || {}) };
  if (f2WS[encounter.faction1Id]) f2WS[encounter.faction1Id]!.totalTroopsLost += actualLoss2;
  newState.factions[encounter.faction2Id] = { ...newState.factions[encounter.faction2Id]!, warStats: f2WS };

  // Clear encounter. 玩家必須先閱讀獨立戰果通知，才能恢復時間流逝。
  newState.encounterData = null;
  const playerWon = winnerFactionId === newState.playerFactionId;
  const playerLost = loserFactionId === newState.playerFactionId;
  if ((playerWon || playerLost) && (playerWon ? winnerArmy : loserArmy)) {
    const playerArmy = playerWon ? winnerArmy! : loserArmy!;
    const originalTroops = playerWon
      ? (winnerSide === 1 ? initialTroops1 : initialTroops2)
      : (winnerSide === 1 ? initialTroops2 : initialTroops1);
    const remainingTroops = playerWon ? winnerTroops : loserTroops;
    const destinationBattle = playerWon ? newState.battles[winnerBattleId] : newState.battles[loserBattleId];
    const destinationName = playerWon
      ? (destinationBattle ? (newState.cities[destinationBattle.targetNodeId]?.name || '原定目標') : '原定目標')
      : (retreatCityId ? (newState.cities[retreatCityId]?.name || '最近友方城池') : '最近友方城池');
    newState.pendingEncounterResultNotification = {
      outcome: playerWon ? 'victory' : 'defeat',
      armyId: playerArmy.id,
      armyName: playerArmy.name,
      losses: Math.max(0, originalTroops - remainingTroops),
      destinationName,
      destinationKind: playerWon ? 'continue' : 'retreat',
    };
    newState.phase = 'paused';
  } else {
    newState.phase = 'playing';
  }

  return newState;
}

// ============ Retreat from Encounter ============
function retreatFromEncounter(state: GameState): GameState {
  const encounter = state.encounterData;
  if (!encounter || encounter.resolved) return state;
  const newState = { ...state };
  newState.armies = { ...state.armies };
  newState.battles = { ...state.battles };
  // Player retreats: player army goes back to previous friendly city
  const playerSide = encounter.playerSide;
  const playerBattleId = playerSide === 1 ? encounter.battle1Id : encounter.battle2Id;
  const playerArmyId = playerSide === 1 ? encounter.army1Id : encounter.army2Id;
  const playerFactionId = playerSide === 1 ? encounter.faction1Id : encounter.faction2Id;
  const enemyBattleId = playerSide === 1 ? encounter.battle2Id : encounter.battle1Id;
  const enemyArmyId = playerSide === 1 ? encounter.army2Id : encounter.army1Id;
  const playerBattle = newState.battles[playerBattleId];
  if (playerBattle) {
    // Find previous friendly city in the path
    const path = playerBattle.path;
    let retreatCityId: string | null = null;
    for (let i = playerBattle.currentStep; i >= 0; i--) {
      const nodeId = path[i];
      const city = newState.cities[nodeId];
      if (city && city.factionId === playerFactionId) {
        retreatCityId = nodeId;
        break;
      }
    }
    if (!retreatCityId) retreatCityId = path[0];
    let retreatStep = 0;
    for (let i = 0; i < path.length; i++) {
      if (path[i] === retreatCityId) { retreatStep = i; break; }
    }
    newState.battles[playerBattleId] = {
      ...playerBattle,
      status: 'retreating',
      encounterBattleId: undefined,
      progress: 0,
      retreatTargetStep: retreatStep,
    };
  }
  if (newState.armies[playerArmyId]) {
    newState.armies[playerArmyId] = { ...newState.armies[playerArmyId], isMoving: true };
  }
  // Enemy army continues marching
  const enemyBattle = newState.battles[enemyBattleId];
  if (enemyBattle) {
    newState.battles[enemyBattleId] = {
      ...enemyBattle,
      status: 'marching',
      encounterBattleId: undefined,
    };
  }
  if (newState.armies[enemyArmyId]) {
    newState.armies[enemyArmyId] = { ...newState.armies[enemyArmyId], isMoving: true };
  }
  newState.logs = [...newState.logs.slice(-50), {
    id: `log-${Date.now()}-${Math.random()}`,
    text: `我方軍隊撤退，避開敵軍鋒芒`,
    time: Date.now(),
    type: 'war',
  }];
  newState.encounterData = null;
  newState.phase = 'playing';
  return newState;
}
// ============ Reinforcement System ============

function sendReinforcement(state: GameState, targetCityId: string, armyId: string, path: string[]): GameState {
  const army = state.armies[armyId];
  if (!army || army.troops <= 0) return state;
  const targetCity = state.cities[targetCityId];
  if (!targetCity) return state;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  if (!playerFaction) return state;

  // Target city must be friendly and under siege
  const isUnderSiege = Object.values(state.battles).some(b => b.targetNodeId === targetCityId && b.status === 'attacking');
  if (!isUnderSiege) return state;
  if (targetCity.factionId !== playerFaction.id) return state;

  // Check if army is already moving or has any active task (attack, deploy, reinforce)
  if (army.isMoving) return state;
  if (Object.values(state.battles).some(b => b.armyId === armyId && b.status !== 'retreating')) return state;
  // 將領忙碌檢查（訓練中不能增援）
  if (army.generalTalentId && state.talentAssignments[army.generalTalentId]?.type === 'training') return state;

  // Food cost
  const attackFoodCost = Math.ceil(army.troops / 1000) * GAME_CONSTANTS.ATTACK_FOOD_PER_1000;
  if (playerFaction.food < attackFoodCost) return state;

  const battleId = `reinforce-${Date.now()}`;
  const updatedArmies = { ...state.armies };
  updatedArmies[armyId] = {
    ...army,
    isMoving: true,
    marchPath: path,
    marchStep: 0,
    marchProgress: 0,
  };

  const newBattle: BattleState = {
    id: battleId,
    attackerFaction: playerFaction.id,
    defenderFaction: targetCity.factionId,
    targetNodeId: targetCityId,
    armyId,
    troops: army.troops,
    progress: 0,
    path,
    defenseTactics: [],
    currentStep: 0,
    tactics: [],
    status: 'marching',
    isReinforcement: true,
  };

  return {
    ...state,
    factions: {
      ...state.factions,
      [playerFaction.id]: { ...playerFaction, food: playerFaction.food - attackFoodCost },
    },
    armies: updatedArmies,
    battles: {
      ...state.battles,
      [battleId]: newBattle,
    },
    logs: [...state.logs.slice(-50), {
      id: `log-${Date.now()}-${Math.random()}`,
      text: `${army.name}出發支援${targetCity.name}（消耗糧草${attackFoodCost}）`,
      time: Date.now(),
      type: 'war',
    }],
  };
}


// 通知確認動作與對應的待處理通知欄位映射。
// 只有這些阻塞通知可以讓「確認」改變已建立的事件檢查點。
const NOTIFICATION_ACTION_FIELDS: Partial<Record<GameAction['type'], keyof GameState>> = {
  RESPOND_ALLIANCE_WAR: 'pendingAllianceWarNotification',
  RESPOND_MEDIATION: 'pendingMediationNotification',
  RESPOND_CALL_TO_ARMS: 'pendingVassalCallToArmsNotification',
  DISMISS_HEGEMONY_PROCLAMATION: 'pendingHegemonyProclamationNotification',
  DISMISS_HEGEMON_CHANGE_NOTIFICATION: 'pendingHegemonChangeNotification',
  DISMISS_HEGEMON_TAKEOVER_NOTIFICATION: 'pendingHegemonTakeoverNotification',
  DISMISS_MEDIATION_NOTIFICATION: 'pendingMediationNotification',
  DISMISS_VASSAL_BREAKAWAY_NOTIFICATION: 'pendingVassalBreakawayNotification',
  CONFIRM_SIEGE: 'pendingSiegeNotification',
  DISMISS_SIEGE_NOTIFICATION: 'pendingSiegeNotification',
  CONFIRM_AMBUSH: 'pendingAmbushNotification',
  DISMISS_AMBUSH_NOTIFICATION: 'pendingAmbushNotification',
  DISMISS_DEFENSE_NOTIFICATION: 'pendingDefenseNotification',
  DISMISS_ENCOUNTER_RESULT_NOTIFICATION: 'pendingEncounterResultNotification',
  DISMISS_SIEGE_RESULT_NOTIFICATION: 'pendingSiegeResultNotification',
  DISMISS_ARMY_ARRIVAL_NOTIFICATION: 'pendingArmyArrivalNotification',
  DISMISS_DIPLOMACY_NOTIFICATION: 'pendingDiplomacyNotification',
  DISMISS_MINISTER_DEATH_NOTIFICATION: 'pendingMinisterDeathNotification',
  DISMISS_ROYAL_BIRTH_NOTIFICATION: 'pendingRoyalBirthNotification',
  DISMISS_RESTORATION_REBELLION_NOTIFICATION: 'pendingRestorationRebellionNotification',
  DISMISS_VICTORY_NOTIFICATION: 'pendingVictoryNotification',
};

function getNotificationKey(state: GameState, field?: keyof GameState): string | undefined {
  if (!field) return undefined;
  const value = state[field];
  if (!value || typeof value !== 'object') return undefined;
  return `${String(field)}:${JSON.stringify(value)}`;
}

function getAnyBlockingNotificationKey(state: GameState): string | undefined {
  return Array.from(new Set(Object.values(NOTIFICATION_ACTION_FIELDS)))
    .map((field) => getNotificationKey(state, field))
    .find(Boolean);
}

/**
 * 優先使用檢查點 ID 當作確認識別。相同內容可在不同月份再次發生，因此不可只以
 * 通知 payload 判斷是否已處理；舊存檔沒有檢查點時才以 payload 作相容性退路。
 */
function getNotificationEventId(state: GameState, notificationKey?: string): string | undefined {
  if (!notificationKey) return undefined;
  const checkpoint = state.pendingEventCheckpoint;
  if (checkpoint?.id && checkpoint.notificationKey === notificationKey) return checkpoint.id;
  return notificationKey;
}

/**
 * 唯一的公開 reducer 入口。所有非讀檔的有效狀態變化都生成遞增版本；任何阻塞
 * 通知出現時，都建立可持久化的檢查點，確認後同一事件不可再次結算。
 */
export function reducer(state: GameState, action: GameAction): GameState {
  const notificationField = NOTIFICATION_ACTION_FIELDS[action.type];
  const confirmationKey = getNotificationKey(state, notificationField);
  const confirmationEventId = getNotificationEventId(state, confirmationKey);
  const processedEventIdsBefore = state.processedEventIds ?? [];

  if (confirmationEventId && processedEventIdsBefore.includes(confirmationEventId)) return state;
  if (notificationField && !confirmationKey) return state;

  const previousBlockingKey = getAnyBlockingNotificationKey(state);
  const next = reduceGameStateRules(state, action);
  if (next === state) return state;
  // 讀檔必須忠實恢復已保存的時間線；不得因載入本身創造新事件或版本。
  if (action.type === 'LOAD_GAME') return next;

  const nextBlockingKey = getAnyBlockingNotificationKey(next);
  const revision = Math.max(state.timelineRevision || 0, next.timelineRevision || 0) + 1;
  const processedEventIds = confirmationEventId
    ? Array.from(new Set([...processedEventIdsBefore, confirmationEventId])).slice(-100)
    : processedEventIdsBefore;
  const isNewBlockingEvent = Boolean(nextBlockingKey && nextBlockingKey !== previousBlockingKey);
  const sequence = (state.timelineEventSequence || 0) + (isNewBlockingEvent ? 1 : 0);
  const pendingEventCheckpoint = isNewBlockingEvent && nextBlockingKey
    ? {
        id: `event-${sequence}-${revision}`,
        revision,
        sequence,
        year: next.gameYear,
        month: next.gameMonth,
        notificationKey: nextBlockingKey,
      }
    : confirmationEventId
      ? null
      : (next.pendingEventCheckpoint ?? null);

  return {
    ...next,
    timelineRevision: revision,
    timelineEventSequence: sequence,
    processedEventIds,
    pendingEventCheckpoint,
  };
}

// ============ Context ============
interface GameContextType {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
}

const GameContext = createContext<GameContextType | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const lastTickRef = useRef<number>(Date.now());
  const offlineProfileLoadedRef = useRef(false);
  const lastPersistedOfflineCodexRef = useRef<string>('');

  useEffect(() => {
    if (offlineProfileLoadedRef.current) return;
    offlineProfileLoadedRef.current = true;
    const profile = getOfflineProfile();
    lastPersistedOfflineCodexRef.current = JSON.stringify(profile.characterCodex || {});
    dispatch({ type: 'SET_PLAYER', nickname: profile.nickname });
    dispatch({ type: 'MERGE_ACCOUNT_CODEX', progress: profile.characterCodex || {} });
  }, []);

  useEffect(() => {
    if (!offlineProfileLoadedRef.current) return;
    const serialized = JSON.stringify(state.characterCodex || {});
    const nickname = state.playerNickname || getOfflineProfile().nickname;
    if (serialized === lastPersistedOfflineCodexRef.current && nickname === getOfflineProfile().nickname) return;
    if (saveOfflineProfile({ nickname, characterCodex: state.characterCodex || {} })) {
      lastPersistedOfflineCodexRef.current = serialized;
    }
  }, [state.characterCodex, state.playerNickname]);

  useEffect(() => {
    if (state.phase !== 'playing') {
      lastTickRef.current = Date.now();
      return;
    }
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      if (delta > 0 && delta < 5) {
        dispatch({ type: 'TICK', deltaSeconds: delta * state.gameSpeed });
      }
    }, 100);
    return () => clearInterval(interval);
  }, [state.phase, state.gameSpeed]);

  // AI actions interval - use ref to avoid recreating interval on every state change
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (state.phase !== 'playing') return;
    const interval = setInterval(() => {
      const aiActions = getAIActions(stateRef.current);
      for (const action of aiActions) {
        dispatch(action);
      }
    }, 3000 / Math.max(1, state.gameSpeed));
    return () => clearInterval(interval);
  }, [state.phase, state.gameSpeed]);

  return React.createElement(GameContext.Provider, { value: { state, dispatch } }, children);
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
