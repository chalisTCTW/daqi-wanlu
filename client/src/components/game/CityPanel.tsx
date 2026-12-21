import { useGame, SIEGE_TACTICS, DEFENSE_TACTICS } from '../../contexts/GameContext';
import { GAME_CONSTANTS, getEraTalents, MAP_NODES, FACTION_UNITS } from '../../../../shared/gameData';
import { formatK } from '../../lib/utils';
import { cityLevelCapacity, cityUpgradeCost, farmUpgradeCost, foodCapacity, foodStabilityFactor, mobilizationCap, monthlyRecruitLimit, populationCapacity, stabilityFactor } from '../../lib/economy';
import React, { useState } from 'react';

// 兵種圖示
const UNIT_ICONS: Record<string, string> = {
  '車兵': '車',
  '步兵': '步',
  '火兵': '火',
  '弓弩兵': '弓',
  '水兵': '水',
  '騎兵': '騎',
  '重裝鐵騎': '鐵',
};

export function getStationedArmies<T extends { factionId: string; stationedAt?: string; isMoving?: boolean }>(
  armies: Record<string, T>,
  factionId: string,
  cityId: string,
): T[] {
  return Object.values(armies).filter((army) =>
    army.factionId === factionId && army.stationedAt === cityId && !army.isMoving,
  );
}

export function CityPanel({ cityId, mobile = false }: { cityId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const city = state.cities[cityId];
  if (!city) return null;

  const faction = state.factions[city.factionId];
  const isPlayerCity = city.factionId === state.playerFactionId;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const isAtWar = playerFaction?.atWarWith.includes(city.factionId);

  const MAX_CITY_LEVEL = (GAME_CONSTANTS as any).MAX_CITY_LEVEL || 12;
  const MAX_FARM_LEVEL = (GAME_CONSTANTS as any).MAX_FARM_LEVEL || 5;
  const maxFarmsForLevel = (level: number) => level * 2; // 一級2個，每升一級多2個

  const canUpgrade = isPlayerCity &&
    playerFaction &&
    city.level < MAX_CITY_LEVEL &&
    !city.isUpgrading &&
    playerFaction.food >= cityUpgradeCost(city.level).food &&
    playerFaction.troops >= cityUpgradeCost(city.level).troops;

  // 可用軍隊：未在任務中（isMoving=false 且沒有正在進行的 battle）
  const isArmyBusy = (armyId: string) => {
    const army = state.armies[armyId];
    if (!army) return true;
    if (army.isMoving) return true;
    if (Object.values(state.battles).some(b => b.armyId === armyId && b.status !== 'retreating')) return true;
    return false;
  };
  const canAttack = isAtWar && playerFaction && Object.values(state.armies).some(a => a.factionId === playerFaction.id && a.troops > 0 && !isArmyBusy(a.id));
  const playerArmies = Object.values(state.armies).filter(a => a.factionId === state.playerFactionId && a.troops > 0 && !isArmyBusy(a.id));

  // Find farms belonging to this city
  const cityFarms = Object.values(state.farms).filter(f => f.nodeId === cityId);
  const canBuildFarm = isPlayerCity && playerFaction &&
    cityFarms.length < maxFarmsForLevel(city.level) &&
    playerFaction.food >= GAME_CONSTANTS.FARM_NEW_COST;

  // Attack food cost preview
  const attackCostPreview = (troops: number) => Math.ceil(troops / 1000) * GAME_CONSTANTS.ATTACK_FOOD_PER_1000;
  const [selectedArmyId, setSelectedArmyId] = useState<string | null>(null);
  const [showAttackUI, setShowAttackUI] = useState(false);
  const [selectedReinforceArmyId, setSelectedReinforceArmyId] = useState<string | null>(null);
  const defenseTactics = [...DEFENSE_TACTICS];
  const selectedArmy = selectedArmyId ? state.armies[selectedArmyId] : null;

  // 攻城狀態：查看此城市是否正在被攻擊
  const activeBattle = Object.values(state.battles).find(b => b.targetNodeId === cityId && (b.status === 'attacking' || b.status === 'arrived'));
  const isUnderSiege = !!activeBattle;
  const attackerFaction = activeBattle ? state.factions[activeBattle.attackerFaction] : null;
  const attackerArmy = activeBattle?.armyId ? state.armies[activeBattle.armyId] : null;
  const stationedArmies = getStationedArmies(state.armies, city.factionId, cityId);
  const stationedTroops = stationedArmies.reduce((sum, army) => sum + army.troops, 0);

  // 守城：可調派的閒置軍隊（使用 isArmyBusy 統一檢查）
  const availableReinforcementArmies = isPlayerCity && isUnderSiege ? Object.values(state.armies).filter(a =>
    a.factionId === state.playerFactionId && a.troops > 0 && a.id !== activeBattle?.armyId && !isArmyBusy(a.id)
  ) : [];
  const selectedReinforceArmy = selectedReinforceArmyId ? state.armies[selectedReinforceArmyId] : null;

  // 守城計謀
  const defenseGeneral = isPlayerCity ? (() => {
    const assignments = state.courtTalents[city.factionId] || [];
    const cityGeneral = assignments.find(a => a.role === 'general');
    return cityGeneral ? (eraTalents.find(t => t.id === cityGeneral.talentId) || state.recruitedTalents[cityGeneral.talentId]) : null;
  })() : null;
  const canUseDefenseTactics = true; // 守城計謀任何人都能使用

  return (
    <div className={mobile ? 'mobile-city-detail-panel' : undefined} style={{
      position: mobile ? 'fixed' : 'absolute',
      right: mobile ? 0 : 96,
      top: mobile ? 0 : 96,
      left: mobile ? 0 : undefined,
      bottom: mobile ? 0 : undefined,
      width: mobile ? '100%' : 300,
      maxHeight: mobile ? '100%' : 'calc(100vh - 100px)',
      overflowY: 'auto',
      background: '#f2e8cf',
      border: `1px solid ${faction?.color || 'rgba(138,106,68,0.55)'}`,
      borderRadius: mobile ? 0 : 8,
      padding: mobile ? 'max(14px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom))' : 16,
      boxSizing: 'border-box',
      zIndex: mobile ? 260 : 50,
      backdropFilter: 'none',
      boxShadow: `0 0 20px ${faction?.color || 'rgba(43,36,27,0.24)'}33`,
      fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h3 style={{ color: faction?.color || '#7a5216', fontSize: 18, fontWeight: 'bold', margin: 0 }}>
            {city.name}
          </h3>
          <div style={{ color: '#5a4a36', fontSize: 11 }}>
            {city.isCapital ? '首都' : '城池'} · 等級 {city.level}
          </div>
        </div>
        <button
          onClick={() => dispatch({ type: 'SELECT_NODE', nodeId: null })}
          style={{
            background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 18,
          }}
        >
          ✕
        </button>
      </div>

      {/* Faction */}
      <div style={{ marginBottom: 10, fontSize: 12, color: '#7a5216' }}>
        所屬：<span style={{ color: faction?.color }}>{faction?.name}</span>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
        <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4 }}>
          <div style={{ color: '#5a4a36', fontSize: 10 }}>耐久度</div>
          <div style={{ color: '#7a5216', fontSize: 14, fontWeight: 'bold' }}>
            {formatK(Math.floor(city.durability))}
          </div>
          <div style={{ color: '#7d6c55', fontSize: 10 }}>
            / {formatK(Math.floor(city.maxDurability))}
          </div>
          {/* Durability bar */}
          <div style={{ height: 3, background: '#f2e8cf', borderRadius: 2, marginTop: 4 }}>
            <div style={{
              height: '100%',
              width: `${(city.durability / city.maxDurability) * 100}%`,
              background: city.durability / city.maxDurability > 0.5 ? '#dde6cf' :
                city.durability / city.maxDurability > 0.25 ? '#ff9800' : '#f44336',
              borderRadius: 2,
            }} />
          </div>
        </div>
        <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4 }}>
          <div style={{ color: '#5a4a36', fontSize: 10 }}>每月產出</div>
          <div style={{ color: '#7a5216', fontSize: 12 }}>+{formatK(Math.round((cityFarms.filter((farm) => !farm.isNewFarm).reduce((sum, farm) => sum + farm.production, 0) + GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION) * foodStabilityFactor(city.stability) / 12))} 糧</div>
          <div style={{ color: '#2b241b', fontSize: 12 }}>可徵 {formatK(Math.round(monthlyRecruitLimit(city.population, city.corveeRate ?? 15, city.stability)))} 兵</div>
        </div>
      </div>

      {/* 城防軍資訊 */}
      <div style={{ marginBottom: 12, padding: 10, background: '#f2e8cf', borderRadius: 6, border: '1px solid #2f4a7a' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ color: '#5a4a36', fontSize: 11 }}>城防軍</span>
          <span style={{ color: '#7a5216', fontSize: 13, fontWeight: 'bold' }}>{formatK(Math.floor(city.garrisonTroops || 0))} 人</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#7d6c55', fontSize: 10 }}>戰力 60 · 每級 500 人</span>
          <span style={{ color: '#7d6c55', fontSize: 10 }}>滿編 {city.level * 500} 人</span>
        </div>
        {/* Garrison bar */}
        <div style={{ height: 3, background: '#f2e8cf', borderRadius: 2, marginTop: 4 }}>
          <div style={{
            height: '100%',
            width: `${city.garrisonTroops > 0 ? Math.min(100, ((city.garrisonTroops || 0) / (city.level * 500)) * 100) : 0}%`,
            background: '#d9e2e6',
            borderRadius: 2,
          }} />
        </div>
      </div>

      {/* 中央軍駐軍：不論我方、他方、和平或戰爭皆可查閱 */}
      <div style={{ marginBottom: 12, padding: 10, background: '#e3cf9c', borderRadius: 6, border: `1px solid ${faction?.color || '#8a6a44'}66` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: stationedArmies.length ? 6 : 0 }}>
          <span style={{ color: '#7a5216', fontSize: 11 }}>中央駐軍</span>
          <span style={{ color: '#7a5216', fontSize: 13, fontWeight: 'bold' }}>{stationedArmies.length ? `${stationedArmies.length} 軍・${formatK(Math.floor(stationedTroops))} 人` : '未有中央軍駐守'}</span>
        </div>
        {stationedArmies.map(army => <div key={army.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: '#5a4a36', fontSize: 11, paddingTop: 4, borderTop: '1px solid rgba(138,106,68,0.55)' }}><span>{army.name}</span><span className="num-rounded">{formatK(Math.floor(army.troops))} 人</span></div>)}
      </div>

      {/* 攻城狀態顯示 - 當城市正在被攻擊時 */}
      {isUnderSiege && activeBattle && (
        <div style={{ marginBottom: 12, padding: 10, background: '#f0d9cf', borderRadius: 6, border: '1px solid #a8362a' }}>
          <div style={{ fontSize: 13, color: '#a8362a', fontWeight: 'bold', marginBottom: 6 }}>
            {isPlayerCity ? '※ 此城正在被圍攻！' : '※ 攻城進行中'}
          </div>
          {/* 攻方資訊 */}
          <div style={{ fontSize: 11, color: '#7a5216', marginBottom: 4 }}>
            攻方：<span style={{ color: '#2b241b', textShadow: 'none' }}>{attackerFaction?.name || '未知'}</span>
          </div>
          {attackerArmy && (
            <div style={{ fontSize: 11, color: '#7a5216', marginBottom: 4 }}>
              軍隊：{attackerArmy.name} | 兵力：{formatK(activeBattle.troops)} | 戰力：{attackerArmy.power}
              {attackerArmy.generalTalentId && (
                <span style={{ color: '#7a5216' }}>
                  {' '}將：{(eraTalents.find(t => t.id === attackerArmy.generalTalentId) || state.recruitedTalents[attackerArmy.generalTalentId])?.name || ''}
                </span>
              )}
            </div>
          )}
          {/* 守方資訊 */}
          <div style={{ fontSize: 11, color: '#a8362a', marginBottom: 4, marginTop: 6, borderTop: '1px solid rgba(138,106,68,0.55)', paddingTop: 6 }}>
            <div style={{ fontWeight: 'bold', marginBottom: 2 }}>守方資訊</div>
            <div>城池守軍：{city.garrisonTroops.toLocaleString()}（戰力60）</div>
            <div>城池耐久：{formatK(Math.floor(city.durability))} / {formatK(Math.floor(city.maxDurability))}</div>
            {(() => {
              if (stationedArmies.length === 0) return null;
              return (
                <div style={{ marginTop: 4, padding: 4, background: 'rgba(43,36,27,0.06)', borderRadius: 3 }}>
                  {stationedArmies.map(a => {
                    const gen = a.generalTalentId ? (eraTalents.find(t => t.id === a.generalTalentId) || state.recruitedTalents[a.generalTalentId]) : null;
                    return (
                      <div key={a.id} style={{ color: '#7a5216', marginBottom: 4, paddingBottom: 4, borderBottom: '1px solid rgba(138,106,68,0.55)' }}>
                        <div>
                          <span style={{ color: '#7a5216' }}>駐軍</span> {a.name} |
                          <span> 將領：{gen ? gen.name : '無'}</span>
                          {gen && <span style={{ color: '#5a4a36' }}> ({gen.attrs.join('')})</span>}
                          {gen?.age && <span style={{ color: '#5a4a36' }}> {gen.age}歲</span>}
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <span>兵力：{formatK(Math.floor(a.troops))}</span> |
                          <span> 戰力：{a.power}</span>
                        </div>
                        {a.unitComposition && Object.keys(a.unitComposition).length > 0 && (
                          <div style={{ fontSize: 10, color: '#7a5216', marginTop: 2 }}>
                            {Object.entries(a.unitComposition).map(([unit, count]) => (
                              <span key={unit} style={{ marginRight: 6 }}>
                                {UNIT_ICONS[unit] || '兵'}{Math.floor(count).toLocaleString()}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            {/* 攻方詳細資訊 */}
            {attackerArmy && (
              <div style={{ marginTop: 6, padding: 4, background: 'rgba(43,36,27,0.09)', borderRadius: 3, border: '1px solid #a8362a' }}>
                <div style={{ fontWeight: 'bold', marginBottom: 2, color: '#a8362a' }}>攻方資訊</div>
                <div>軍隊：{attackerArmy.name} | 兵力：{formatK(activeBattle.troops)} | 戰力：{attackerArmy.power}</div>
                {(() => {
                  const atkGen = attackerArmy.generalTalentId ? (eraTalents.find(t => t.id === attackerArmy.generalTalentId) || state.recruitedTalents[attackerArmy.generalTalentId]) : null;
                  if (!atkGen) return <div style={{ color: '#5a4a36' }}>將領：無</div>;
                  return (
                    <div style={{ color: '#7a5216' }}>
                      將領：{atkGen.name}（{atkGen.attrs.join('')}） 智謀{'★'.repeat(atkGen.strategy || 1)}
                      {atkGen.age && <span style={{ color: '#5a4a36' }}> {atkGen.age}歲</span>}
                    </div>
                  );
                })()}
                <div style={{ color: '#5a4a36', fontSize: 10 }}>所屬：<span style={{ color: '#2b241b', textShadow: 'none' }}>{attackerFaction?.name}</span></div>
                {/* 攻方兵種配置 */}
                {attackerArmy.unitComposition && Object.keys(attackerArmy.unitComposition).length > 0 && (
                  <div style={{ marginTop: 4, fontSize: 10, color: '#7a5216' }}>
                    <div style={{ color: '#5a4a36', marginBottom: 2 }}>兵種配置：</div>
                    {Object.entries(attackerArmy.unitComposition).map(([unit, count]) => (
                      <div key={unit} style={{ display: 'inline-block', marginRight: 8 }}>
                        {UNIT_ICONS[unit] || '兵'} {unit}：{Math.floor(count).toLocaleString()}
                      </div>
                    ))}
                  </div>
                )}
                {/* 攻方損傷 */}
                {attackerArmy.troops !== activeBattle.troops && (
                  <div style={{ fontSize: 10, color: '#a8362a', marginTop: 2 }}>
                    損傷：{formatK(Math.floor(attackerArmy.troops - activeBattle.troops))}兵
                  </div>
                )}
              </div>
            )}
          </div>
          {/* 已使用戰術 */}
          {activeBattle.tactics && activeBattle.tactics.length > 0 && (
            <div style={{ fontSize: 11, color: '#7a5216', marginBottom: 4 }}>
              已用計謀：{activeBattle.tactics.join('、')}
            </div>
          )}
          {/* 攻城計謀按鈕 - 攻方可以使用 */}
          {!isPlayerCity && activeBattle.status === 'attacking' && (() => {
            const attackArmy = activeBattle.armyId ? state.armies[activeBattle.armyId] : null;
            const attackGeneral = attackArmy?.generalTalentId ? (eraTalents.find(t => t.id === attackArmy.generalTalentId) || state.recruitedTalents[attackArmy.generalTalentId]) : null;
            const canUseSiegeTactics = !!attackGeneral;
            const tacticLimit = attackGeneral?.attrs.includes('神') ? 6 : Math.min(5, Math.max(1, attackGeneral?.strategy || 1));
            const usedTactics = activeBattle.tactics || [];
            const remainingTactics = [...SIEGE_TACTICS].filter((tactic) => !usedTactics.includes(tactic) && (!['離間', '勸降'].includes(tactic) || attackGeneral?.attrs.includes('神')));
            if (!canUseSiegeTactics) {
              return (
                <div style={{ fontSize: 10, color: '#5a4a36', marginTop: 6 }}>
                  尚未指派將領，無法使用攻城計謀
                </div>
              );
            }
            if (remainingTactics.length === 0 || usedTactics.length >= tacticLimit) {
              return (
                <div style={{ fontSize: 10, color: '#5a4a36', marginTop: 6 }}>
                  計謀已全部使用
                </div>
              );
            }
            return (
              <div style={{ marginTop: 8, borderTop: '1px solid rgba(138,106,68,0.55)', paddingTop: 8 }}>
                <div style={{ fontSize: 11, color: '#7a5216', marginBottom: 4 }}>攻城計謀（本場已用 {usedTactics.length}/{tacticLimit}；每種僅限一次）</div>
                {remainingTactics.map(tactic => (
                  <button
                    key={tactic}
                    onClick={() => {
                      dispatch({ type: 'USE_SIEGE_TACTIC', battleId: activeBattle.id, tactic });
                    }}
                    style={{
                      padding: '4px 8px',
                      margin: '2px',
                      background: '#e3cf9c',
                      border: '1px solid #8a6a44',
                      borderRadius: 3,
                      color: '#7a5216',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    {tactic}
                  </button>
                ))}
              </div>
            );
          })()}
          {/* 耐久消耗進度條 */}
          <div style={{ marginTop: 6 }}>
            <div style={{ fontSize: 10, color: '#5a4a36', marginBottom: 2 }}>
              城池耐久：{formatK(Math.floor(city.durability))} / {formatK(Math.floor(city.maxDurability))}
            </div>
            <div style={{ width: '100%', height: 6, background: 'rgba(43,36,27,0.15)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${(city.durability / city.maxDurability) * 100}%`,
                height: '100%',
                background: '#e3cf9c',
                borderRadius: 3,
              }} />
            </div>
          </div>
          {/* 守軍消耗進度條 */}
          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 10, color: '#a8362a', marginBottom: 2 }}>
              守軍：{city.garrisonTroops.toLocaleString()} / {(city.level * 500).toLocaleString()}
            </div>
            <div style={{ width: '100%', height: 6, background: 'rgba(43,36,27,0.15)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${(city.garrisonTroops / (city.level * 500)) * 100}%`,
                height: '100%',
                background: '#f0d9cf',
                borderRadius: 3,
              }} />
            </div>
          </div>
        </div>
      )}

      {/* 守城計謀區 - 我方城市被攻擊時 */}
      {isPlayerCity && isUnderSiege && activeBattle && (
        <div style={{ marginBottom: 12, padding: 10, background: 'rgba(43,36,27,0.15)', borderRadius: 6, border: '1px solid #2f4a7a' }}>
          <div style={{ fontSize: 12, color: '#2f4a7a', fontWeight: 'bold', marginBottom: 6 }}>守城計謀（對攻方軍隊造成傷亡）</div>
          {canUseDefenseTactics ? (
            <>
              {defenseTactics.map(tactic => {
                const usedDefenseTactics = activeBattle?.defenseTactics || [];
                const isUsed = usedDefenseTactics.includes(tactic);
                return (
                  <button
                    key={tactic}
                    onClick={() => {
                      if (activeBattle) {
                        dispatch({ type: 'USE_DEFENSE_TACTIC', battleId: activeBattle.id, tactic });
                      }
                    }}
                    disabled={isUsed}
                    style={{
                      padding: '4px 10px',
                      margin: '2px',
                      background: isUsed ? '#f2e8cf' : '#d9e2e6',
                      border: `1px solid ${isUsed ? 'rgba(138,106,68,0.55)' : '#2f4a7a'}`,
                      borderRadius: 3,
                      color: isUsed ? '#7d6c55' : '#2f4a7a',
                      cursor: isUsed ? 'not-allowed' : 'pointer',
                      fontSize: 12,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    {isUsed ? `✓ ${tactic}` : tactic}
                  </button>
                );
              })}
              <div style={{ fontSize: 10, color: '#5a4a36', marginTop: 4 }}>
                每個計謀對攻方軍隊造成15%傷亡
              </div>
            </>
          ) : null}
        </div>
      )}

      {isPlayerCity && city.isCapital && isUnderSiege && (
        <button
          onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL' })}
          style={{ width: '100%', marginBottom: 10, padding: '7px 10px', background: '#d9e2e6', border: '1px solid #2f4a7a', borderRadius: 4, color: '#7a5216', cursor: 'pointer', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
        >
          國家狀態與外交
        </button>
      )}

      {/* 守城：調派閒置軍隊 */}
      {isPlayerCity && isUnderSiege && availableReinforcementArmies.length > 0 && (
        <div style={{ marginBottom: 12, padding: 10, background: 'rgba(43,36,27,0.09)', borderRadius: 6, border: '1px solid #8a6a44' }}>
          <div style={{ fontSize: 12, color: '#7a5216', fontWeight: 'bold', marginBottom: 6 }}>調派援軍</div>
          {availableReinforcementArmies.map(army => (
            <button
              key={army.id}
              onClick={() => setSelectedReinforceArmyId(army.id)}
              style={{
                width: '100%',
                padding: '6px 10px',
                margin: '2px 0',
                background: selectedReinforceArmyId === army.id ? '#e3cf9c' : 'rgba(43,36,27,0.06)',
                border: `1px solid ${selectedReinforceArmyId === army.id ? '#8a6a44' : '#8a6a44'}`,
                borderRadius: 4,
                color: '#7a5216',
                cursor: 'pointer',
                fontSize: 12,
                textAlign: 'left',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              {army.name} (Lv.{army.tier}) - {formatK(army.troops)}兵
              {army.generalTalentId && eraTalents.find(t => t.id === army.generalTalentId) && (
                <span style={{ color: '#7a5216', marginLeft: 4 }}>
                  將:{eraTalents.find(t => t.id === army.generalTalentId)!.name}
                </span>
              )}
            </button>
          ))}
          {selectedReinforceArmy && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 10, color: '#5a4a36', marginBottom: 4 }}>
                援軍：{selectedReinforceArmy.name} ({formatK(selectedReinforceArmy.troops)}兵)
                <br />糧草消耗：{attackCostPreview(selectedReinforceArmy.troops)}
              </div>
              <button
                onClick={() => {
                  if (!selectedReinforceArmy || !playerFaction) return;
                  const foodCost = attackCostPreview(selectedReinforceArmy.troops);
                  if (playerFaction.food < foodCost) {
                    alert(`糧草不足！需要 ${foodCost} 糧草`);
                    return;
                  }
                  const startNode = selectedReinforceArmy.stationedAt || cityId;
                  dispatch({ type: 'SEND_REINFORCEMENT', targetCityId: cityId, armyId: selectedReinforceArmy.id, path: [startNode, cityId] });
                  setSelectedReinforceArmyId(null);
                }}
                style={{
                  width: '100%',
                  padding: '6px 12px',
                  background: '#f0d9cf',
                  border: '1px solid #8a6a44',
                  borderRadius: 4,
                  color: '#a8362a',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 'bold',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >
                確認派遣援軍
              </button>
            </div>
          )}
        </div>
      )}

      {/* Farm management section */}
      {isPlayerCity && (() => {
          const farmProduction = cityFarms.filter((farm) => !farm.isNewFarm).reduce((sum, farm) => sum + farm.production, 0);
          const levelCap = cityLevelCapacity(city.level);
          const foodCap = foodCapacity(farmProduction);
          const capacity = populationCapacity(city.level, farmProduction);
          const corvee = city.corveeRate ?? 15;
          const factor = stabilityFactor(city.stability);
          return (
            <div className="city-civic" style={{ marginBottom: 12, padding: 8, background: '#f2e8cf', borderRadius: 4, border: '1px solid #8a6a44', fontSize: 12, color: '#2b241b', lineHeight: 1.7 }}>
              <div style={{ fontWeight: 'bold', marginBottom: 4 }}>民政</div>
              <div>人口 {formatK(city.population)} / 上限 {formatK(capacity)}{city.population > capacity ? '（超載）' : ''}</div>
              <div style={{ color: '#5a4a36', fontSize: 11 }}>城級容量 {formatK(levelCap)} · 糧食承載 {formatK(foodCap)}{foodCap < levelCap ? '（受農田限制）' : '（受城級限制）'}</div>
              <div>穩定度 {Math.round(city.stability ?? 100)}{factor < 1 ? `（產出與成長 ×${factor.toFixed(2)}）` : ''}</div>
              <div>傜役 {corvee}% · 可徵 {formatK(Math.round(mobilizationCap(city.population, corvee)))} · 每月最多徵 {formatK(Math.round(monthlyRecruitLimit(city.population, corvee, city.stability)))}</div>
            </div>
          );
        })()}
      {isPlayerCity && (
        <div style={{ marginBottom: 12, padding: 8, background: '#f2e8cf', borderRadius: 4, border: '1px solid #4e7a45' }}>
          <div style={{ color: '#3f6b35', fontSize: 12, fontWeight: 'bold', marginBottom: 6 }}>農田管理</div>
          {cityFarms.length > 0 ? (
            cityFarms.map(farm => (
              <div key={farm.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #2f4a7a' }}>
                <div style={{ fontSize: 11, color: '#7a5216' }}>
                  農田 Lv.{farm.level}（年產 {formatK(Math.round(farm.production))}）
                </div>
                <button
                  onClick={() => dispatch({ type: 'UPGRADE_FARM', farmId: farm.id })}
                  disabled={farm.isUpgrading || farm.level >= MAX_FARM_LEVEL || playerFaction!.food < farmUpgradeCost(farm.level)}
                  style={{
                    padding: '2px 8px',
                    background: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? '#f2e8cf' : (playerFaction!.food >= farmUpgradeCost(farm.level) ? '#dde6cf' : '#f2e8cf'),
                    border: '1px solid #4e7a45',
                    borderRadius: 3,
                    color: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? '#7d6c55' : (playerFaction!.food >= farmUpgradeCost(farm.level) ? '#3f6b35' : '#7d6c55'),
                    cursor: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? 'not-allowed' : (playerFaction!.food >= farmUpgradeCost(farm.level) ? 'pointer' : 'not-allowed'),
                    fontSize: 11,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {farm.isUpgrading
                    ? `${farm.buildProgress === 0 ? '建造中' : '升級中'} ${Math.round(farm.buildProgress ?? 0)}%`
                    : farm.level >= MAX_FARM_LEVEL ? '已滿級' : `升級(糧${formatK(farmUpgradeCost(farm.level))})`}
                </button>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 11, color: '#5a4a36', marginBottom: 4 }}>無農田</div>
          )}
          <button
            onClick={() => dispatch({ type: 'BUILD_FARM', nodeId: cityId })}
            disabled={!canBuildFarm}
            style={{
              width: '100%',
              marginTop: 6,
              padding: '4px 8px',
              background: canBuildFarm ? '#dde6cf' : '#f2e8cf',
              border: '1px solid #4e7a45',
              borderRadius: 3,
              color: canBuildFarm ? '#3f6b35' : '#7d6c55',
              cursor: canBuildFarm ? 'pointer' : 'not-allowed',
              fontSize: 11,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            新增農田 ({cityFarms.length}/{maxFarmsForLevel(city.level)}) (糧{GAME_CONSTANTS.FARM_NEW_COST})
          </button>
        </div>
      )}

      {/* Upgrade city */}
      {isPlayerCity && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {city.isUpgrading && city.buildProgress !== undefined ? (
            <div style={{ padding: 8, background: 'rgba(43,36,27,0.09)', borderRadius: 4, border: '1px solid rgba(138,106,68,0.45)' }}>
              <div style={{ fontSize: 12, color: '#7a5216', marginBottom: 4 }}>
                {city.isNewCity || city.constructionType === 'new-city'
                  ? `${city.name}興建中... 落成後將納入我國城池`
                  : `${city.name}升級中... Lv.${city.level} → Lv.${city.level + 1}`}
              </div>
              <div style={{ width: '100%', height: 6, background: 'rgba(43,36,27,0.15)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{
                  width: `${city.buildProgress}%`,
                  height: '100%',
                  background: '#e3cf9c',
                  borderRadius: 3,
                  transition: 'width 0.3s ease',
                }} />
              </div>
              <div style={{ fontSize: 10, color: '#5a4a36', marginTop: 4, textAlign: 'right' }}>
                剩餘 {Math.max(1, Math.ceil(((100 - city.buildProgress) / 100 * GAME_CONSTANTS.CITY_BUILD_TIME) / GAME_CONSTANTS.TIME_PER_MONTH))} 個月
              </div>
            </div>
          ) : city.level >= MAX_CITY_LEVEL ? (
            <div style={{ padding: 8, textAlign: 'center', color: '#7a5216', fontSize: 13, background: 'rgba(43,36,27,0.06)', borderRadius: 4 }}>
              已達最高等級 (Lv.{MAX_CITY_LEVEL})
            </div>
          ) : (
            <button
              onClick={() => dispatch({ type: 'UPGRADE_CITY', cityId })}
              disabled={!canUpgrade}
              style={{
                padding: '8px 12px',
                background: canUpgrade ? '#dde6cf' : '#f2e8cf',
                border: '1px solid #4e7a45',
                borderRadius: 4,
                color: canUpgrade ? '#3f6b35' : '#7d6c55',
                cursor: canUpgrade ? 'pointer' : 'not-allowed',
                fontSize: 13,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              升級城鎮 Lv.{city.level}→{city.level + 1} (糧{formatK(cityUpgradeCost(city.level).food)} + 兵{formatK(cityUpgradeCost(city.level).troops)})
            </button>
          )}
          <div style={{ fontSize: 10, color: '#5a4a36', textAlign: 'center' }}>
            農田上限：{cityFarms.length}/{maxFarmsForLevel(city.level)}
          </div>
        </div>
      )}

      {/* Attack option - 使用編制軍隊攻城 */}
      {isAtWar && !isPlayerCity && (
        <div style={{ marginTop: 8 }}>
          {!showAttackUI ? (
            <button
              onClick={() => setShowAttackUI(true)}
              disabled={!canAttack}
              style={{
                width: '100%',
                padding: '8px 12px',
                background: canAttack ? '#f0d9cf' : '#f2e8cf',
                border: '1px solid #a8362a',
                borderRadius: 4,
                color: canAttack ? '#a8362a' : '#7d6c55',
                cursor: canAttack ? 'pointer' : 'not-allowed',
                fontSize: 13,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              {canAttack ? '出兵攻城' : '無可用軍隊'}
            </button>
          ) : (
            <div style={{ background: 'rgba(43,36,27,0.09)', borderRadius: 6, padding: 10 }}>
              {/* 選擇軍隊 */}
              <div style={{ fontSize: 12, color: '#7a5216', marginBottom: 6 }}>選擇出征軍隊</div>
              {playerArmies.length === 0 && (
                <div style={{ fontSize: 11, color: '#5a4a36', textAlign: 'center', padding: 8 }}>
                  請先在軍府編制軍隊
                </div>
              )}
              {playerArmies.map(army => (
                <button
                  key={army.id}
                  onClick={() => setSelectedArmyId(army.id)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    margin: '2px 0',
                    background: selectedArmyId === army.id ? '#e3cf9c' : 'rgba(43,36,27,0.06)',
                    border: `1px solid ${selectedArmyId === army.id ? '#8a6a44' : '#8a6a44'}`,
                    borderRadius: 4,
                    color: '#7a5216',
                    cursor: 'pointer',
                    fontSize: 12,
                    textAlign: 'left',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {army.name} (Lv.{army.tier}) - {formatK(army.troops)}兵
              {army.generalTalentId && (eraTalents.find(t => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId]) && (
                    <span style={{ color: '#7a5216', marginLeft: 4 }}>
                  將:{(eraTalents.find(t => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId])!.name}
                    </span>
                  )}
                </button>
              ))}

              {/* 確認出兵 */}
              {selectedArmy && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 10, color: '#5a4a36', marginBottom: 4 }}>
                    軍隊：{selectedArmy.name} ({formatK(selectedArmy.troops)}兵)
                    <br />糧草消耗：{attackCostPreview(selectedArmy.troops)}
                  </div>
                  <button
                    onClick={() => {
                      if (!selectedArmy || !playerFaction) return;
                      const foodCost = attackCostPreview(selectedArmy.troops);
                      if (playerFaction.food < foodCost) {
                        alert(`糧草不足！需要 ${foodCost} 糧草`);
                        return;
                      }
                      // 計算行軍路徑：從軍隊駐守地到目標城市
                      const startNode = selectedArmy.stationedAt || playerFaction.capital;
                      const path = [startNode, cityId];
                      dispatch({ type: 'ATTACK', targetNodeId: cityId, troops: selectedArmy.troops, path, armyId: selectedArmy.id });
                      setShowAttackUI(false);
                      setSelectedArmyId(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '6px 12px',
                      background: '#f0d9cf',
                      border: '1px solid #8a6a44',
                      borderRadius: 4,
                      color: '#a8362a',
                      cursor: 'pointer',
                      fontSize: 13,
                      fontWeight: 'bold',
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    確認出兵
                  </button>
                  <button
                    onClick={() => { setShowAttackUI(false); setSelectedArmyId(null); }}
                    style={{
                      width: '100%',
                      padding: '4px 12px',
                      marginTop: 4,
                      background: 'rgba(43,36,27,0.06)',
                      borderRadius: 4,
                      color: '#5a4a36',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          )}
          <div style={{ fontSize: 10, color: '#5a4a36', textAlign: 'center', marginTop: 4 }}>
            每1000兵消耗糧草{GAME_CONSTANTS.ATTACK_FOOD_PER_1000}
          </div>
        </div>
      )}

      {/* Enemy city info */}
      {!isPlayerCity && !isAtWar && (
        <div style={{ color: '#5a4a36', fontSize: 12, textAlign: 'center', padding: 8 }}>
          非交戰狀態，無法進攻
        </div>
      )}
    </div>
  );
}
