import type { GameState, GameAction } from '../contexts/GameContext';
import { WEARINESS, cityUpgradeCost, farmUpgradeCost, troopUpkeepPerYear } from '../lib/economy';
import { gameClockMs } from '../lib/gameClock';
import { getPassOnEdge, passRuleFor } from '../lib/passes';
import { surrenderConditionsMet } from '../lib/siege';
import { MAP_NODES, GAME_CONSTANTS, ROADS, ARMY_TIERS, POLICY_TREES, TALENTS, FACTION_OFFICES, getEraConfig } from '../../../shared/gameData';

function canAffordCityUpgrade(faction: { food: number; troops: number }, city: { level: number }): boolean {
  const cost = cityUpgradeCost(city.level);
  return faction.food >= cost.food + troopUpkeepPerYear(faction.troops) * 0.5 && faction.troops >= cost.troops * 4;
}

function elapsedGameMonths(state: GameState): number {
  const startYear = getEraConfig(state.era).startYear;
  return Math.max(0, (state.gameYear - startYear) * 12 + state.gameMonth - 1);
}

/**
 * AI 的內政里程碑採「優先序」而非行為鎖定。此函式每次只產生一個最急迫的
 * 可支付行動，讓道路、駐軍、訓練與所有外交仍可在同一輪決策中同步執行。
 */
export function getAIDevelopmentMilestoneAction(state: GameState, factionId: string): GameAction | null {
  const faction = state.factions[factionId];
  if (!faction || !faction.isAI) return null;

  const months = elapsedGameMonths(state);
  const aiCities = Object.values(state.cities).filter(city => city.factionId === factionId);
  const aiFarms = Object.values(state.farms).filter(farm => farm.factionId === factionId);
  const aiArmies = Object.values(state.armies).filter(army => army.factionId === factionId);
  const development = faction.aiDevelopment || { cityUpgradesCompleted: 0, farmInvestmentsCompleted: 0, upgradedCityIds: [] };
  const pendingCityUpgradeIds = aiCities.filter(city => city.isUpgrading && !city.isNewCity).map(city => city.id);
  const pendingFarmInvestments = aiFarms.filter(farm => farm.isUpgrading).length;
  const policyStartedOrCompleted = new Set([
    ...(state.completedPolicies?.[factionId] || []),
    ...Object.values(state.activePolicies || {}).filter(policy => policy.factionId === factionId).map(policy => policy.policyId),
  ]);
  const talentCatalog = new Map([
    ...TALENTS,
    ...Object.values(state.recruitedTalents || {}),
  ].map(talent => [talent.id, talent]));
  const factionTalents = state.courtTalents?.[factionId] || [];
  const availableTalentFor = (requiredAttr: string) => {
    for (const assignment of factionTalents) {
      const talent = talentCatalog.get(assignment.talentId);
      if (talent && talent.attrs.some(attr => requiredAttr.includes(attr)) && !state.talentAssignments?.[talent.id]) return { talent, assignment };
    }
    return undefined;
  };
  const policyTargets = ['confucian-1', 'legalist-1'];

  const desiredArmyStrength = months < 24 ? 30000 : 50000;
  const strongestArmy = [...aiArmies].sort((a, b) => b.troops - a.troops)[0];
  if ((!strongestArmy || strongestArmy.troops < desiredArmyStrength) && aiArmies.length > 0) {
    const expandableArmy = [...aiArmies]
      .filter(army => army.tier < ARMY_TIERS.length)
      .sort((a, b) => b.tier - a.tier || b.troops - a.troops)[0];
    const armyForTarget = [...aiArmies]
      .filter(army => ARMY_TIERS[army.tier - 1]?.soldiers >= desiredArmyStrength)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!armyForTarget && expandableArmy) {
      const nextTierCost = (expandableArmy.tier + 1) * 2000;
      if (faction.food >= nextTierCost) return { type: 'UPGRADE_ARMY', armyId: expandableArmy.id };
    }
    if (armyForTarget && faction.troops > 500) {
      const needed = desiredArmyStrength - armyForTarget.troops;
      if (needed > 0) return { type: 'ASSIGN_TROOPS', armyId: armyForTarget.id, troops: Math.min(needed, faction.troops) };
    }
  }

  if (months < 3 && policyStartedOrCompleted.size < 2) {
    for (const policyId of policyTargets) {
      if (policyStartedOrCompleted.has(policyId)) continue;
      const policy = POLICY_TREES.find(definition => definition.id === policyId);
      if (!policy) continue;
      const requiredAttr = policy.requiredAttr;
      const cost = policy.cost;
      const candidate = availableTalentFor(requiredAttr);
      if (candidate && faction.food >= cost) {
        if (candidate.assignment.role !== 'minister') {
          const occupiedByOffice = factionTalents
            .filter(assignment => assignment.role === 'minister')
            .reduce<Record<string, number>>((counts, assignment) => ({ ...counts, [assignment.officeId || '']: (counts[assignment.officeId || ''] || 0) + 1 }), {});
          const openOffice = (FACTION_OFFICES[factionId] || []).find(office => (occupiedByOffice[office.id] || 0) < office.count);
          if (openOffice) return { type: 'ASSIGN_TALENT', factionId, talentId: candidate.talent.id, role: 'minister', officeId: openOffice.id };
          continue;
        }
        return { type: 'START_POLICY', policyId, ministerId: candidate.talent.id, factionId };
      }
    }
  }

  if (months < 3 && development.cityUpgradesCompleted + pendingCityUpgradeIds.length < 3) {
    const targetCity = [...aiCities].filter(city => city.level < 12 && !city.isUpgrading).sort((a, b) => a.level - b.level)[0];
    if (targetCity && canAffordCityUpgrade(faction, targetCity)) {
      return { type: 'UPGRADE_CITY', cityId: targetCity.id };
    }
  }

  if (months < 3 && development.farmInvestmentsCompleted + pendingFarmInvestments < 3) {
    const targetFarm = [...aiFarms].filter(farm => farm.level < GAME_CONSTANTS.MAX_FARM_LEVEL && !farm.isUpgrading).sort((a, b) => a.level - b.level)[0];
    if (targetFarm && faction.food >= farmUpgradeCost(targetFarm.level)) return { type: 'UPGRADE_FARM', farmId: targetFarm.id };
    const city = aiCities.find(candidate => {
      const existingFarmCount = aiFarms.filter(farm => farm.nodeId === candidate.nodeId).length;
      return existingFarmCount < GAME_CONSTANTS.FARMS_PER_LEVEL * candidate.level;
    });
    const node = city && MAP_NODES[city.nodeId];
    if (city && faction.food >= GAME_CONSTANTS.FARM_NEW_COST) {
      return { type: 'BUILD_FARM', nodeId: city.nodeId, x: node?.x !== undefined ? node.x + 16 : undefined, y: node?.y !== undefined ? node.y + 22 : undefined };
    }
  }

  const upgradedOrPendingCityIds = new Set([...development.upgradedCityIds, ...pendingCityUpgradeIds]);
  if (months >= 6 && upgradedOrPendingCityIds.size < Math.ceil(aiCities.length / 2)) {
    const targetCity = [...aiCities].filter(city => city.level < 12 && !city.isUpgrading).sort((a, b) => a.level - b.level)[0];
    if (targetCity && canAffordCityUpgrade(faction, targetCity)) {
      return { type: 'UPGRADE_CITY', cityId: targetCity.id };
    }
  }

  return null;
}

function cityIdForNode(state: GameState, nodeId: string): string | undefined {
  return Object.values(state.cities).find((city) => city.id === nodeId || city.nodeId === nodeId)?.id;
}

function roadNeighbors(state: GameState, cityId: string): string[] {
  const city = state.cities[cityId];
  if (!city) return [];
  const keys = [city.id, city.nodeId];
  const neighbors = new Set<string>();
  for (const road of Object.values(state.roads)) {
    if (!road.isBuilt) continue;
    if (keys.includes(road.from)) {
      const neighborId = cityIdForNode(state, road.to);
      if (neighborId) neighbors.add(neighborId);
    }
    if (keys.includes(road.to)) {
      const neighborId = cityIdForNode(state, road.from);
      if (neighborId) neighbors.add(neighborId);
    }
  }
  return Array.from(neighbors);
}

function findRoadPath(state: GameState, startId: string, destinationId: string, factionId?: string): string[] | null {
  if (startId === destinationId) return [startId];
  const queue: string[][] = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    for (const neighbor of roadNeighbors(state, current)) {
      if (visited.has(neighbor)) continue;
      const edgePass = factionId ? getPassOnEdge(state.passes, current, neighbor) : undefined;
      if (edgePass && passRuleFor(state, factionId!, edgePass, 'attack') === 'blocked') continue;
      const nextPath = [...path, neighbor];
      if (neighbor === destinationId) return nextPath;
      visited.add(neighbor);
      queue.push(nextPath);
    }
  }
  return null;
}

function selectWarObjective(state: GameState, factionId: string, enemyFactionId: string, startId: string): string | null {
  const enemyFaction = state.factions[enemyFactionId];
  if (!enemyFaction) return null;
  // 近期被攻佔的敵方城池視為優先收復目標；其餘情況一律朝敵都推進。
  const recentlyConquered = Object.values(state.cities)
    .filter((city) => city.factionId === enemyFactionId && city.isConquered)
    .map((city) => ({ city, path: findRoadPath(state, startId, city.id, factionId) }))
    .filter((item): item is { city: GameState['cities'][string]; path: string[] } => Boolean(item.path))
    .sort((a, b) => a.path.length - b.path.length);
  const destination = recentlyConquered[0]?.city.id || enemyFaction.capital;
  const path = findRoadPath(state, startId, destination, factionId);
  if (!path || path.length < 2) return null;
  return path.slice(1)
    .map((cityId) => state.cities[cityId])
    .find((city) => city?.factionId === enemyFactionId)?.id || destination;
}

// AI decision cooldown tracking
const aiCooldowns: Record<string, { lastAction: number; lastDiplo: number; lastAttack: number; lastEcon: number; lastBuild: number; lastDeploy: number; lastTrain: number }> = {};

export function getAIActions(state: GameState): GameAction[] {
  const actions: GameAction[] = [];
  const now = gameClockMs(state);

  for (const [factionId, faction] of Object.entries(state.factions)) {
    if (!faction.isAI) continue;

    // Initialize cooldown; a rewound clock (new game or older save) resets it
    if (!aiCooldowns[factionId] || Object.values(aiCooldowns[factionId]).some((t) => t > now)) {
      const never = -Number.MAX_SAFE_INTEGER;
      aiCooldowns[factionId] = { lastAction: never, lastDiplo: never, lastAttack: never, lastEcon: never, lastBuild: never, lastDeploy: never, lastTrain: never };
    }
    const cooldown = aiCooldowns[factionId];

    // Difficulty-based aggression and economy focus
    const aggression = faction.difficulty >= 4 ? 0.8 : faction.difficulty >= 2 ? 0.5 : 0.3;
    const economyFocus = faction.difficulty >= 4 ? 0.5 : faction.difficulty >= 2 ? 0.6 : 0.8;

    // Get AI's armies
    const aiArmies = Object.values(state.armies).filter(a => a.factionId === factionId);
    const aiCities = Object.values(state.cities).filter(c => c.factionId === factionId);
    const aiCityIds = aiCities.map(c => c.id);

    // === Economy actions (every ~4 seconds) ===
    if (now - cooldown.lastEcon > 4000) {
      cooldown.lastEcon = now;
      const milestoneAction = getAIDevelopmentMilestoneAction(state, factionId);
      if (milestoneAction) {
        actions.push(milestoneAction);
      } else {
      // Upgrade cities
      if (Math.random() < economyFocus * 0.7) {
        const sortedCities = [...aiCities].sort((a, b) => a.level - b.level);
        const target = sortedCities[0];
        if (target && canAffordCityUpgrade(faction, target)) {
          actions.push({
            type: 'UPGRADE_CITY',
            cityId: target.id,
          });
        }
      }
      // Build farms if affordable
      if (faction.food >= GAME_CONSTANTS.FARM_NEW_COST * 2 && Math.random() < economyFocus * 0.6) {
        const randomCity = aiCities[Math.floor(Math.random() * aiCities.length)];
        if (randomCity) {
          const node = MAP_NODES[randomCity.nodeId];
          if (node) {
            const offsetX = (Math.random() - 0.5) * 30;
            const offsetY = (Math.random() - 0.5) * 30 + 25;
            actions.push({
              type: 'BUILD_FARM',
              nodeId: randomCity.nodeId,
              x: node.x + offsetX,
              y: node.y + offsetY,
            });
          }
        }
      }
      // Upgrade farms
      const aiFarms = Object.values(state.farms).filter(f => f.factionId === factionId);
      if (aiFarms.length > 0) {
        const lowestFarm = [...aiFarms].filter((farm) => farm.level < GAME_CONSTANTS.MAX_FARM_LEVEL).sort((a, b) => a.level - b.level)[0];
        if (lowestFarm && faction.food >= farmUpgradeCost(lowestFarm.level) + troopUpkeepPerYear(faction.troops) && Math.random() < economyFocus * 0.4) {
          actions.push({
            type: 'UPGRADE_FARM',
            farmId: lowestFarm.id,
          });
        }
      }
      }
    }

    // === Build roads (every ~15 seconds) ===
    if (now - cooldown.lastBuild > 15000) {
      cooldown.lastBuild = now;
      for (const [from, to] of ROADS) {
        if (aiCityIds.includes(from) && aiCityIds.includes(to)) {
          const roadExists = Object.values(state.roads).some(r =>
            (r.from === from && r.to === to) || (r.from === to && r.to === from)
          );
          if (!roadExists && faction.food >= GAME_CONSTANTS.ROAD_COST_FOOD &&
              faction.troops >= GAME_CONSTANTS.ROAD_COST_TROOPS && Math.random() < 0.5) {
            actions.push({
              type: 'BUILD_ROAD',
              from,
              to,
            });
            break;
          }
        }
      }
    }

    // === Army management: assign troops & deploy (every ~8 seconds) ===
    if (now - cooldown.lastDeploy > 8000) {
      cooldown.lastDeploy = now;
      // 優先填滿1-2個主力軍隊（按tier降序+現有兵力排序），再補其他軍隊
      const sortedArmies = [...aiArmies].sort((a, b) => b.tier - a.tier || b.troops - a.troops);
      const primaryArmies = sortedArmies.slice(0, 2); // 前2支主力
      const secondaryArmies = sortedArmies.slice(2); // 其他軍隊
      let assigned = false;
      // 先填滿主力軍隊至80%上限
      for (const army of primaryArmies) {
        const tierInfo = ARMY_TIERS[army.tier - 1];
        const maxTroops = tierInfo ? tierInfo.soldiers : 10000;
        const fillTarget = Math.floor(maxTroops * 0.8);
        if (army.troops < fillTarget && faction.troops > 1000) {
          const needed = fillTarget - army.troops;
          const assignAmount = Math.min(needed, Math.floor(faction.troops * 0.5));
          if (assignAmount > 500) {
            actions.push({
              type: 'ASSIGN_TROOPS',
              armyId: army.id,
              troops: assignAmount,
            });
            assigned = true;
            break;
          }
        }
      }
      // 主力已滿，再補其他軍隊
      if (!assigned) {
        for (const army of secondaryArmies) {
          const tierInfo = ARMY_TIERS[army.tier - 1];
          const maxTroops = tierInfo ? tierInfo.soldiers : 10000;
          const fillTarget = Math.floor(maxTroops * 0.6);
          if (army.troops < fillTarget && faction.troops > 1000) {
            const needed = fillTarget - army.troops;
            const assignAmount = Math.min(needed, Math.floor(faction.troops * 0.3));
            if (assignAmount > 500) {
              actions.push({
                type: 'ASSIGN_TROOPS',
                armyId: army.id,
                troops: assignAmount,
              });
              assigned = true;
              break;
            }
          }
        }
      }
      // Deploy armies to border cities (cities near enemy territory)
      // 戰時行軍完全交由攻城、收復與增援目標處理，避免邊境部署與進攻命令互相覆蓋造成往返。
      const idleArmies = aiArmies.filter(a => !a.isMoving && !a.isTraining && a.troops > 0 && (!a.cooldownUntil || a.cooldownUntil < now));
      if (faction.atWarWith.length === 0 && idleArmies.length > 0 && aiCities.length > 1) {
        // Find border cities (cities with road connections to non-AI territory)
        const borderCities: string[] = [];
        for (const city of aiCities) {
          for (const [from, to] of ROADS) {
            if (from === city.id || to === city.id) {
              const otherNode = from === city.id ? to : from;
              const otherCity = Object.values(state.cities).find(c => c.nodeId === otherNode || c.id === otherNode);
              if (otherCity && otherCity.factionId !== factionId) {
                borderCities.push(city.id);
                break;
              }
            }
          }
        }
        // 非戰時以最強的閒置軍優先填滿不同邊境，不讓多支軍隊重複駐守同一城。
        if (borderCities.length > 0) {
          const availableBorders = Array.from(new Set(borderCities));
          const occupiedCities = new Set(aiArmies.filter((army) => !army.isMoving && army.stationedAt).map((army) => army.stationedAt));
          const unoccupiedBorders = availableBorders.filter((cityId) => !occupiedCities.has(cityId));
          for (const army of [...idleArmies].sort((a, b) => b.troops - a.troops)) {
            const targetCity = unoccupiedBorders.shift();
            if (!targetCity) break;
            if (army.stationedAt !== targetCity) {
              actions.push({ type: 'DEPLOY_ARMY', armyId: army.id, cityId: targetCity });
            }
          }
        }
      }
    }

    // === Training (every ~12 seconds) ===
    if (now - cooldown.lastTrain > 12000) {
      cooldown.lastTrain = now;
      const idleArmies = aiArmies.filter(a => !a.isMoving && !a.isTraining && a.troops > 0 && a.power < 80 && (!a.cooldownUntil || a.cooldownUntil < now));
      if (faction.atWarWith.length === 0 && idleArmies.length > 0 && faction.food >= 500) {
        const army = idleArmies[Math.floor(Math.random() * idleArmies.length)];
        actions.push({
          type: 'START_TRAINING',
          armyId: army.id,
        });
      }
    }

    // === Diplomacy actions (every ~15 seconds) ===
    if (now - cooldown.lastDiplo > 15000) {
      cooldown.lastDiplo = now;
      const otherFactions = Object.values(state.factions).filter(f => f.id !== factionId);
      // 撤回借道：好感低於 30、成立滿六個月、非同盟，且 AI 不是附庸時主動啟動三個月程序。
      for (const targetFactionId of state.passagePermissions?.[factionId] || []) {
        const targetFaction = state.factions[targetFactionId];
        const relation = faction.relations?.[targetFactionId] ?? 20;
        const establishedAt = state.passageEstablishedAt?.[`${factionId}:${targetFactionId}`] ?? 0;
        const isPending = Object.values(state.diplomacyActions).some((diplomacy) =>
          diplomacy.type === 'withdrawPassage' && diplomacy.fromFaction === factionId && diplomacy.toFaction === targetFactionId,
        );
        if (targetFaction
          && relation < 30
          && !faction.allies.includes(targetFactionId)
          && !faction.vassalOf
          && establishedAt > 0
          && now - establishedAt >= 6 * GAME_CONSTANTS.TIME_PER_MONTH * 1000
          && !isPending) {
          actions.push({ type: 'WITHDRAW_PASSAGE', factionId, targetFactionId });
        }
      }
      if (otherFactions.length > 0 && Math.random() < 0.5) {
        const target = otherFactions[Math.floor(Math.random() * otherFactions.length)];
        if (!target) continue;
        const relation = faction.relations?.[target.id] ?? 20;
        // Befriend if relation < 40 and not at war
        if (!faction.atWarWith.includes(target.id) && relation < 40 && faction.food >= 2000 && Math.random() < 0.4) {
          actions.push({
            type: 'BEFRIEND',
            fromFaction: factionId,
            toFaction: target.id,
          });
        }
        // Form alliance if relation >= 60
        if (!faction.allies.includes(target.id) && !faction.atWarWith.includes(target.id) && relation >= 60) {
          if (faction.food >= GAME_CONSTANTS.ALLIANCE_COST && Math.random() < aggression * 0.4) {
            actions.push({
              type: 'FORM_ALLIANCE',
              fromFaction: factionId,
              toFaction: target.id,
            });
          }
        }
        // Declare war on weaker neighbors (non-allied and not in either side's truce period)
        const truceUntil = Math.max(
          faction.peaceCooldownUntil?.[target.id] || 0,
          target.peaceCooldownUntil?.[faction.id] || 0,
        );
        if (!faction.atWarWith.includes(target.id) && !faction.allies.includes(target.id) && truceUntil <= now) {
          const powerRatio = (faction.troops + faction.food) / (target.troops + target.food + 1);
          const weariness = faction.warWeariness || 0;
          if (powerRatio > 1.2 && weariness < WEARINESS.AI_NO_NEW_WAR_AT && faction.atWarWith.filter((id) => state.factions[id]).length === 0 && Math.random() < aggression * 0.25) {
            actions.push({
              type: 'START_WAR_DIPLOMACY',
              fromFaction: factionId,
              toFaction: target.id,
            });
          }
        }
        // Request peace if losing - 基於戰爭評分條件
        if (faction.atWarWith.includes(target.id)) {
          const ws = faction.warStats?.[target.id];
          let shouldSurrender = false;
          if (ws) {
            // 條件1：連續4次進攻失敗
            if (ws.consecutiveAttackFailures >= 4) shouldSurrender = true;
            // 條件2：被佔領超過3座城池，即第4座陷落時求和
            if (ws.citiesLostInWar >= 4) shouldSurrender = true;
            // 條件3：兵馬消耗超過原有一半
            if (ws.initialTroops > 0 && ws.totalTroopsLost > ws.initialTroops / 2) shouldSurrender = true;
          }
          if ((faction.warWeariness || 0) >= WEARINESS.AI_SEEK_PEACE_AT) shouldSurrender = true;
          if (shouldSurrender) {
            actions.push({
              type: 'REQUEST_PEACE',
              fromFaction: factionId,
              toFaction: target.id,
              foodOffer: Math.floor(faction.food * 0.15),
              troopsOffer: 0,
            });
          }
        }
      }
    }

    // === 攻守城計謀 ===
    for (const battle of Object.values(state.battles || {})) {
      if (battle.status !== 'attacking' || battle.targetPassId) continue;
      const besiegedCity = state.cities[battle.targetNodeId];
      if (!besiegedCity) continue;
      const mode = battle.siegeMode || 'storm';
      if (battle.attackerFaction === factionId) {
        const used = battle.tactics || [];
        const general = battle.armyId ? state.armies[battle.armyId] : undefined;
        void general;
        const order = mode === 'blockade' ? ['火攻', '離間', '搶糧', '納叛'] : ['鼓舞', '衝城', '水淹'];
        if (surrenderConditionsMet(besiegedCity, battle) >= 2 && mode === 'storm' && !used.includes('勸降')) {
          actions.push({ type: 'USE_SIEGE_TACTIC', battleId: battle.id, tactic: '勸降' });
          break;
        }
        const next = order.find((tactic) => !used.includes(tactic));
        if (next && Math.random() < 0.3) { actions.push({ type: 'USE_SIEGE_TACTIC', battleId: battle.id, tactic: next }); break; }
      } else if (besiegedCity.factionId === factionId) {
        const used = battle.defenseTactics || [];
        const order = mode === 'blockade' ? ['配給', '劫糧', '夜襲', '民兵'] : ['壘石', '火油', '人和'];
        const next = order.find((tactic) => !used.includes(tactic));
        if (next && Math.random() < 0.3) { actions.push({ type: 'USE_DEFENSE_TACTIC', battleId: battle.id, tactic: next }); break; }
      }
    }

    // === 戰時守關：與敵境相鄰的己方關隘補足駐軍 ===
    const enemies = faction.atWarWith.filter((id) => state.factions[id]);
    if (enemies.length > 0 && faction.troops > 1500) {
      const frontier = Object.values(state.passes || {}).filter((pass) => {
        if (pass.factionId !== factionId || (pass.garrison || 0) >= 3000) return false;
        const sides = [state.cities[pass.from]?.factionId, state.cities[pass.to]?.factionId];
        return sides.some((owner) => owner && enemies.includes(owner));
      });
      const pass = frontier[0];
      if (pass) {
        const amount = Math.floor(Math.min(3000 - (pass.garrison || 0), faction.troops * 0.5));
        if (amount >= 500) actions.push({ type: 'GARRISON_PASS', passId: pass.id, troops: amount, factionId });
      }
    }

    // === Attack actions (every ~10 seconds when at war) ===
    if (now - cooldown.lastAttack > 10000 && faction.atWarWith.length > 0) {
      cooldown.lastAttack = now;
      if (Math.random() < aggression * 0.8) {
        // Find AI armies with troops that are idle, sort by troops descending to pick strongest first
        const availableArmies = aiArmies.filter(a => !a.isMoving && !a.isTraining && a.troops > 500 && (!a.cooldownUntil || a.cooldownUntil < now))
          .sort((a, b) => b.troops - a.troops);
        if (availableArmies.length > 0) {
          for (const enemyFactionId of faction.atWarWith) {
            const army = availableArmies[0]; // 最強軍隊優先出擊
            const startCityId = army.stationedAt || faction.capital;
            const targetId = selectWarObjective(state, factionId, enemyFactionId, startCityId);
            if (targetId) {
              const attackTroops = Math.floor(army.troops * (0.7 + Math.random() * 0.2));
              if (attackTroops > 300) {
                actions.push({
                  type: 'ATTACK',
                  targetNodeId: targetId,
                  troops: attackTroops,
                  path: [targetId],
                  armyId: army.id,
                  supplyMonths: faction.food > attackTroops * 8 ? 9 : 4,
                  supportArmyIds: (() => {
                    const target = state.cities[targetId];
                    const needed = (target?.garrisonTroops || 0) * 3 + (target?.level || 1) * 1500;
                    if (attackTroops >= needed) return [];
                    const joinable = availableArmies.filter((a) => a.id !== army.id && a.stationedAt === army.stationedAt && !a.attachedTo && !a.attachment);
                    const picked: string[] = [];
                    let total = attackTroops;
                    for (const a of joinable) { if (total >= needed) break; picked.push(a.id); total += a.troops; }
                    return picked;
                  })(),
                });
                break;
              }
            }
          }
        }
      }
    }
  }
  return actions;
}
