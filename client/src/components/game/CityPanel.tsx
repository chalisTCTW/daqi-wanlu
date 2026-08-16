import { useGame, SIEGE_TACTICS, DEFENSE_TACTICS } from '../../contexts/GameContext';
import { GAME_CONSTANTS, getEraTalents, MAP_NODES, FACTION_UNITS } from '../../../../shared/gameData';
import { formatK } from '../../lib/utils';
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
    playerFaction.food >= GAME_CONSTANTS.CITY_UPGRADE_COST_FOOD &&
    playerFaction.troops >= GAME_CONSTANTS.CITY_UPGRADE_COST_TROOPS;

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
      right: mobile ? 0 : 20,
      top: mobile ? 0 : 70,
      left: mobile ? 0 : undefined,
      bottom: mobile ? 0 : undefined,
      width: mobile ? '100%' : 300,
      maxHeight: mobile ? '100%' : 'calc(100vh - 100px)',
      overflowY: 'auto',
      background: 'rgba(10,10,20,0.95)',
      border: `1px solid ${faction?.color || '#666'}`,
      borderRadius: mobile ? 0 : 8,
      padding: mobile ? 'max(14px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom))' : 16,
      boxSizing: 'border-box',
      zIndex: mobile ? 260 : 50,
      backdropFilter: 'blur(8px)',
      boxShadow: `0 0 20px ${faction?.color || '#666'}33`,
      fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h3 style={{ color: faction?.color || '#e8d5b7', fontSize: 18, fontWeight: 'bold', margin: 0 }}>
            {city.name}
          </h3>
          <div style={{ color: '#8a8070', fontSize: 11 }}>
            {city.isCapital ? '首都' : '城池'} · 等級 {city.level}
          </div>
        </div>
        <button
          onClick={() => dispatch({ type: 'SELECT_NODE', nodeId: null })}
          style={{
            background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 18,
          }}
        >
          ✕
        </button>
      </div>

      {/* Faction */}
      <div style={{ marginBottom: 10, fontSize: 12, color: '#c4b89a' }}>
        所屬：<span style={{ color: faction?.color }}>{faction?.name}</span>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
        <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4 }}>
          <div style={{ color: '#8a8070', fontSize: 10 }}>耐久度</div>
          <div style={{ color: '#e8d5b7', fontSize: 14, fontWeight: 'bold' }}>
            {formatK(Math.floor(city.durability))}
          </div>
          <div style={{ color: '#5a5040', fontSize: 10 }}>
            / {formatK(Math.floor(city.maxDurability))}
          </div>
          {/* Durability bar */}
          <div style={{ height: 3, background: '#333', borderRadius: 2, marginTop: 4 }}>
            <div style={{
              height: '100%',
              width: `${(city.durability / city.maxDurability) * 100}%`,
              background: city.durability / city.maxDurability > 0.5 ? '#4caf50' :
                city.durability / city.maxDurability > 0.25 ? '#ff9800' : '#f44336',
              borderRadius: 2,
            }} />
          </div>
        </div>
        <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4 }}>
          <div style={{ color: '#8a8070', fontSize: 10 }}>每月產出</div>
          <div style={{ color: '#d4a85a', fontSize: 12 }}>+{formatK(GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION)} 糧</div>
          <div style={{ color: '#c4c4d4', fontSize: 12 }}>+{formatK(GAME_CONSTANTS.CITY_BASE_TROOP_PRODUCTION * Math.pow(2, city.level - 1))} 兵</div>
        </div>
      </div>

      {/* 城防軍資訊 */}
      <div style={{ marginBottom: 12, padding: 10, background: '#1a1a2e', borderRadius: 6, border: '1px solid #2a2a4a' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ color: '#8a8070', fontSize: 11 }}>城防軍</span>
          <span style={{ color: '#e8d5b7', fontSize: 13, fontWeight: 'bold' }}>{formatK(Math.floor(city.garrisonTroops || 0))} 人</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#5a5060', fontSize: 10 }}>戰力 60 · 每級 500 人</span>
          <span style={{ color: '#5a5060', fontSize: 10 }}>滿編 {city.level * 500} 人</span>
        </div>
        {/* Garrison bar */}
        <div style={{ height: 3, background: '#333', borderRadius: 2, marginTop: 4 }}>
          <div style={{
            height: '100%',
            width: `${city.garrisonTroops > 0 ? Math.min(100, ((city.garrisonTroops || 0) / (city.level * 500)) * 100) : 0}%`,
            background: '#6a8aaf',
            borderRadius: 2,
          }} />
        </div>
      </div>

      {/* 中央軍駐軍：不論我方、他方、和平或戰爭皆可查閱 */}
      <div style={{ marginBottom: 12, padding: 10, background: 'rgba(66,55,35,.34)', borderRadius: 6, border: `1px solid ${faction?.color || '#8d7447'}66` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: stationedArmies.length ? 6 : 0 }}>
          <span style={{ color: '#d6c58f', fontSize: 11 }}>中央駐軍</span>
          <span style={{ color: '#f0ddad', fontSize: 13, fontWeight: 'bold' }}>{stationedArmies.length ? `${stationedArmies.length} 軍・${formatK(Math.floor(stationedTroops))} 人` : '未有中央軍駐守'}</span>
        </div>
        {stationedArmies.map(army => <div key={army.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: '#c5baa4', fontSize: 11, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,.08)' }}><span>{army.name}</span><span className="num-rounded">{formatK(Math.floor(army.troops))} 人</span></div>)}
      </div>

      {/* 攻城狀態顯示 - 當城市正在被攻擊時 */}
      {isUnderSiege && activeBattle && (
        <div style={{ marginBottom: 12, padding: 10, background: 'rgba(90,40,40,0.3)', borderRadius: 6, border: '1px solid #8a4a4a' }}>
          <div style={{ fontSize: 13, color: '#ff6b4a', fontWeight: 'bold', marginBottom: 6 }}>
            {isPlayerCity ? '※ 此城正在被圍攻！' : '※ 攻城進行中'}
          </div>
          {/* 攻方資訊 */}
          <div style={{ fontSize: 11, color: '#c4a35a', marginBottom: 4 }}>
            攻方：<span style={{ color: '#ffffff', textShadow: '0 0 3px rgba(0,0,0,0.6)' }}>{attackerFaction?.name || '未知'}</span>
          </div>
          {attackerArmy && (
            <div style={{ fontSize: 11, color: '#e8d5b7', marginBottom: 4 }}>
              軍隊：{attackerArmy.name} | 兵力：{formatK(activeBattle.troops)} | 戰力：{attackerArmy.power}
              {attackerArmy.generalTalentId && (
                <span style={{ color: '#c4a35a' }}>
                  {' '}將：{(eraTalents.find(t => t.id === attackerArmy.generalTalentId) || state.recruitedTalents[attackerArmy.generalTalentId])?.name || ''}
                </span>
              )}
            </div>
          )}
          {/* 守方資訊 */}
          <div style={{ fontSize: 11, color: '#ff6b4a', marginBottom: 4, marginTop: 6, borderTop: '1px solid #3a3a4a', paddingTop: 6 }}>
            <div style={{ fontWeight: 'bold', marginBottom: 2 }}>守方資訊</div>
            <div>城池守軍：{city.garrisonTroops.toLocaleString()}（戰力60）</div>
            <div>城池耐久：{formatK(Math.floor(city.durability))} / {formatK(Math.floor(city.maxDurability))}</div>
            {(() => {
              if (stationedArmies.length === 0) return null;
              return (
                <div style={{ marginTop: 4, padding: 4, background: 'rgba(0,0,0,0.2)', borderRadius: 3 }}>
                  {stationedArmies.map(a => {
                    const gen = a.generalTalentId ? (eraTalents.find(t => t.id === a.generalTalentId) || state.recruitedTalents[a.generalTalentId]) : null;
                    return (
                      <div key={a.id} style={{ color: '#f9a825', marginBottom: 4, paddingBottom: 4, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                        <div>
                          <span style={{ color: '#c4a35a' }}>駐軍</span> {a.name} |
                          <span> 將領：{gen ? gen.name : '無'}</span>
                          {gen && <span style={{ color: '#8a8070' }}> ({gen.attrs.join('')})</span>}
                          {gen?.age && <span style={{ color: '#8a8070' }}> {gen.age}歲</span>}
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <span>兵力：{formatK(Math.floor(a.troops))}</span> |
                          <span> 戰力：{a.power}</span>
                        </div>
                        {a.unitComposition && Object.keys(a.unitComposition).length > 0 && (
                          <div style={{ fontSize: 10, color: '#c4b89a', marginTop: 2 }}>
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
              <div style={{ marginTop: 6, padding: 4, background: 'rgba(60,20,20,0.3)', borderRadius: 3, border: '1px solid #8a4a4a' }}>
                <div style={{ fontWeight: 'bold', marginBottom: 2, color: '#ff6b4a' }}>攻方資訊</div>
                <div>軍隊：{attackerArmy.name} | 兵力：{formatK(activeBattle.troops)} | 戰力：{attackerArmy.power}</div>
                {(() => {
                  const atkGen = attackerArmy.generalTalentId ? (eraTalents.find(t => t.id === attackerArmy.generalTalentId) || state.recruitedTalents[attackerArmy.generalTalentId]) : null;
                  if (!atkGen) return <div style={{ color: '#8a8070' }}>將領：無</div>;
                  return (
                    <div style={{ color: '#c4a35a' }}>
                      將領：{atkGen.name}（{atkGen.attrs.join('')}） 智謀{'★'.repeat(atkGen.strategy || 1)}
                      {atkGen.age && <span style={{ color: '#8a8070' }}> {atkGen.age}歲</span>}
                    </div>
                  );
                })()}
                <div style={{ color: '#8a8070', fontSize: 10 }}>所屬：<span style={{ color: '#ffffff', textShadow: '0 0 3px rgba(0,0,0,0.6)' }}>{attackerFaction?.name}</span></div>
                {/* 攻方兵種配置 */}
                {attackerArmy.unitComposition && Object.keys(attackerArmy.unitComposition).length > 0 && (
                  <div style={{ marginTop: 4, fontSize: 10, color: '#c4b89a' }}>
                    <div style={{ color: '#8a8070', marginBottom: 2 }}>兵種配置：</div>
                    {Object.entries(attackerArmy.unitComposition).map(([unit, count]) => (
                      <div key={unit} style={{ display: 'inline-block', marginRight: 8 }}>
                        {UNIT_ICONS[unit] || '兵'} {unit}：{Math.floor(count).toLocaleString()}
                      </div>
                    ))}
                  </div>
                )}
                {/* 攻方損傷 */}
                {attackerArmy.troops !== activeBattle.troops && (
                  <div style={{ fontSize: 10, color: '#ff6b4a', marginTop: 2 }}>
                    損傷：{formatK(Math.floor(attackerArmy.troops - activeBattle.troops))}兵
                  </div>
                )}
              </div>
            )}
          </div>
          {/* 已使用戰術 */}
          {activeBattle.tactics && activeBattle.tactics.length > 0 && (
            <div style={{ fontSize: 11, color: '#ffcc00', marginBottom: 4 }}>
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
                <div style={{ fontSize: 10, color: '#8a8070', marginTop: 6 }}>
                  尚未指派將領，無法使用攻城計謀
                </div>
              );
            }
            if (remainingTactics.length === 0 || usedTactics.length >= tacticLimit) {
              return (
                <div style={{ fontSize: 10, color: '#8a8070', marginTop: 6 }}>
                  計謀已全部使用
                </div>
              );
            }
            return (
              <div style={{ marginTop: 8, borderTop: '1px solid #3a3a4a', paddingTop: 8 }}>
                <div style={{ fontSize: 11, color: '#c4a35a', marginBottom: 4 }}>攻城計謀（本場已用 {usedTactics.length}/{tacticLimit}；每種僅限一次）</div>
                {remainingTactics.map(tactic => (
                  <button
                    key={tactic}
                    onClick={() => {
                      dispatch({ type: 'USE_SIEGE_TACTIC', battleId: activeBattle.id, tactic });
                    }}
                    style={{
                      padding: '4px 8px',
                      margin: '2px',
                      background: 'rgba(90,58,42,0.4)',
                      border: '1px solid #c4a35a',
                      borderRadius: 3,
                      color: '#ffcc00',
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
            <div style={{ fontSize: 10, color: '#8a8070', marginBottom: 2 }}>
              城池耐久：{formatK(Math.floor(city.durability))} / {formatK(Math.floor(city.maxDurability))}
            </div>
            <div style={{ width: '100%', height: 6, background: 'rgba(0,0,0,0.5)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${(city.durability / city.maxDurability) * 100}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #c4a35a, #8a6a3a)',
                borderRadius: 3,
              }} />
            </div>
          </div>
          {/* 守軍消耗進度條 */}
          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 10, color: '#ff6b4a', marginBottom: 2 }}>
              守軍：{city.garrisonTroops.toLocaleString()} / {(city.level * 500).toLocaleString()}
            </div>
            <div style={{ width: '100%', height: 6, background: 'rgba(0,0,0,0.5)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${(city.garrisonTroops / (city.level * 500)) * 100}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #ff6b4a, #c43a3a)',
                borderRadius: 3,
              }} />
            </div>
          </div>
        </div>
      )}

      {/* 守城計謀區 - 我方城市被攻擊時 */}
      {isPlayerCity && isUnderSiege && activeBattle && (
        <div style={{ marginBottom: 12, padding: 10, background: 'rgba(30,30,50,0.5)', borderRadius: 6, border: '1px solid #4a6a8a' }}>
          <div style={{ fontSize: 12, color: '#6aa4ca', fontWeight: 'bold', marginBottom: 6 }}>守城計謀（對攻方軍隊造成傷亡）</div>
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
                      background: isUsed ? '#333' : '#2d4a5a',
                      border: `1px solid ${isUsed ? '#555' : '#4a6a8a'}`,
                      borderRadius: 3,
                      color: isUsed ? '#666' : '#6aa4ca',
                      cursor: isUsed ? 'not-allowed' : 'pointer',
                      fontSize: 12,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    {isUsed ? `✓ ${tactic}` : tactic}
                  </button>
                );
              })}
              <div style={{ fontSize: 10, color: '#8a8070', marginTop: 4 }}>
                每個計謀對攻方軍隊造成15%傷亡
              </div>
            </>
          ) : null}
        </div>
      )}

      {isPlayerCity && city.isCapital && isUnderSiege && (
        <button
          onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL' })}
          style={{ width: '100%', marginBottom: 10, padding: '7px 10px', background: 'rgba(43,66,92,0.92)', border: '1px solid #8fb7d6', borderRadius: 4, color: '#f1dfb4', cursor: 'pointer', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
        >
          國家狀態與外交
        </button>
      )}

      {/* 守城：調派閒置軍隊 */}
      {isPlayerCity && isUnderSiege && availableReinforcementArmies.length > 0 && (
        <div style={{ marginBottom: 12, padding: 10, background: 'rgba(40,30,20,0.3)', borderRadius: 6, border: '1px solid #8a6a4a' }}>
          <div style={{ fontSize: 12, color: '#ca8a4a', fontWeight: 'bold', marginBottom: 6 }}>調派援軍</div>
          {availableReinforcementArmies.map(army => (
            <button
              key={army.id}
              onClick={() => setSelectedReinforceArmyId(army.id)}
              style={{
                width: '100%',
                padding: '6px 10px',
                margin: '2px 0',
                background: selectedReinforceArmyId === army.id ? '#3a2a1a' : 'rgba(0,0,0,0.2)',
                border: `1px solid ${selectedReinforceArmyId === army.id ? '#c4a35a' : '#3a3020'}`,
                borderRadius: 4,
                color: '#e8d5b7',
                cursor: 'pointer',
                fontSize: 12,
                textAlign: 'left',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              {army.name} (Lv.{army.tier}) - {formatK(army.troops)}兵
              {army.generalTalentId && eraTalents.find(t => t.id === army.generalTalentId) && (
                <span style={{ color: '#c4a35a', marginLeft: 4 }}>
                  將:{eraTalents.find(t => t.id === army.generalTalentId)!.name}
                </span>
              )}
            </button>
          ))}
          {selectedReinforceArmy && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 10, color: '#8a8070', marginBottom: 4 }}>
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
                  background: '#5a2d2d',
                  border: '1px solid #c4a35a',
                  borderRadius: 4,
                  color: '#ff6b4a',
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
      {isPlayerCity && (
        <div style={{ marginBottom: 12, padding: 8, background: '#1a1a2e', borderRadius: 4, border: '1px solid #2a3a1e' }}>
          <div style={{ color: '#7cc472', fontSize: 12, fontWeight: 'bold', marginBottom: 6 }}>農田管理</div>
          {cityFarms.length > 0 ? (
            cityFarms.map(farm => (
              <div key={farm.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #2a2a4e' }}>
                <div style={{ fontSize: 11, color: '#c4b89a' }}>
                  農田 Lv.{farm.level} (+{farm.production}/月)
                </div>
                <button
                  onClick={() => dispatch({ type: 'UPGRADE_FARM', farmId: farm.id })}
                  disabled={farm.isUpgrading || farm.level >= MAX_FARM_LEVEL || playerFaction!.food < GAME_CONSTANTS.FARM_UPGRADE_COST}
                  style={{
                    padding: '2px 8px',
                    background: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? '#1a1a2e' : (playerFaction!.food >= GAME_CONSTANTS.FARM_UPGRADE_COST ? '#2d5a27' : '#1a1a2e'),
                    border: '1px solid #4a8a44',
                    borderRadius: 3,
                    color: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? '#555' : (playerFaction!.food >= GAME_CONSTANTS.FARM_UPGRADE_COST ? '#7cc472' : '#555'),
                    cursor: farm.isUpgrading || farm.level >= MAX_FARM_LEVEL ? 'not-allowed' : (playerFaction!.food >= GAME_CONSTANTS.FARM_UPGRADE_COST ? 'pointer' : 'not-allowed'),
                    fontSize: 11,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {farm.isUpgrading
                    ? `${farm.buildProgress === 0 ? '建造中' : '升級中'} ${Math.round(farm.buildProgress ?? 0)}%`
                    : farm.level >= MAX_FARM_LEVEL ? '已滿級' : `升級(糧${GAME_CONSTANTS.FARM_UPGRADE_COST})`}
                </button>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 11, color: '#8a8070', marginBottom: 4 }}>無農田</div>
          )}
          <button
            onClick={() => dispatch({ type: 'BUILD_FARM', nodeId: cityId })}
            disabled={!canBuildFarm}
            style={{
              width: '100%',
              marginTop: 6,
              padding: '4px 8px',
              background: canBuildFarm ? '#2d5a27' : '#1a1a2e',
              border: '1px solid #4a8a44',
              borderRadius: 3,
              color: canBuildFarm ? '#7cc472' : '#555',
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
            <div style={{ padding: 8, background: 'rgba(60,50,20,0.3)', borderRadius: 4, border: '1px solid #c4a35a44' }}>
              <div style={{ fontSize: 12, color: '#c4a35a', marginBottom: 4 }}>
                {city.isNewCity || city.constructionType === 'new-city'
                  ? `${city.name}興建中... 落成後將納入我國城池`
                  : `${city.name}升級中... Lv.${city.level} → Lv.${city.level + 1}`}
              </div>
              <div style={{ width: '100%', height: 6, background: 'rgba(0,0,0,0.5)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{
                  width: `${city.buildProgress}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #fbbf24, #f59e0b)',
                  borderRadius: 3,
                  transition: 'width 0.3s ease',
                }} />
              </div>
              <div style={{ fontSize: 10, color: '#8a8070', marginTop: 4, textAlign: 'right' }}>
                剩餘 {Math.max(1, Math.ceil(((100 - city.buildProgress) / 100 * GAME_CONSTANTS.CITY_BUILD_TIME) / GAME_CONSTANTS.TIME_PER_MONTH))} 個月
              </div>
            </div>
          ) : city.level >= MAX_CITY_LEVEL ? (
            <div style={{ padding: 8, textAlign: 'center', color: '#c4a35a', fontSize: 13, background: 'rgba(60,50,20,0.2)', borderRadius: 4 }}>
              已達最高等級 (Lv.{MAX_CITY_LEVEL})
            </div>
          ) : (
            <button
              onClick={() => dispatch({ type: 'UPGRADE_CITY', cityId })}
              disabled={!canUpgrade}
              style={{
                padding: '8px 12px',
                background: canUpgrade ? '#2d5a27' : '#1a1a2e',
                border: '1px solid #4a8a44',
                borderRadius: 4,
                color: canUpgrade ? '#7cc472' : '#555',
                cursor: canUpgrade ? 'pointer' : 'not-allowed',
                fontSize: 13,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              升級城鎮 Lv.{city.level}→{city.level + 1} (糧{GAME_CONSTANTS.CITY_UPGRADE_COST_FOOD} + 兵{GAME_CONSTANTS.CITY_UPGRADE_COST_TROOPS})
            </button>
          )}
          <div style={{ fontSize: 10, color: '#8a8070', textAlign: 'center' }}>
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
                background: canAttack ? '#5a2d2d' : '#1a1a2e',
                border: '1px solid #8a4a4a',
                borderRadius: 4,
                color: canAttack ? '#ff6b4a' : '#555',
                cursor: canAttack ? 'pointer' : 'not-allowed',
                fontSize: 13,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              {canAttack ? '出兵攻城' : '無可用軍隊'}
            </button>
          ) : (
            <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 6, padding: 10 }}>
              {/* 選擇軍隊 */}
              <div style={{ fontSize: 12, color: '#c4a35a', marginBottom: 6 }}>選擇出征軍隊</div>
              {playerArmies.length === 0 && (
                <div style={{ fontSize: 11, color: '#8a8070', textAlign: 'center', padding: 8 }}>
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
                    background: selectedArmyId === army.id ? '#3a2a1a' : 'rgba(0,0,0,0.2)',
                    border: `1px solid ${selectedArmyId === army.id ? '#c4a35a' : '#3a3020'}`,
                    borderRadius: 4,
                    color: '#e8d5b7',
                    cursor: 'pointer',
                    fontSize: 12,
                    textAlign: 'left',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {army.name} (Lv.{army.tier}) - {formatK(army.troops)}兵
              {army.generalTalentId && (eraTalents.find(t => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId]) && (
                    <span style={{ color: '#c4a35a', marginLeft: 4 }}>
                  將:{(eraTalents.find(t => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId])!.name}
                    </span>
                  )}
                </button>
              ))}

              {/* 確認出兵 */}
              {selectedArmy && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 10, color: '#8a8070', marginBottom: 4 }}>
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
                      background: '#5a2d2d',
                      border: '1px solid #c4a35a',
                      borderRadius: 4,
                      color: '#ff6b4a',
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
                      background: 'rgba(0,0,0,0.2)',
                      borderRadius: 4,
                      color: '#8a8070',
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
          <div style={{ fontSize: 10, color: '#8a8070', textAlign: 'center', marginTop: 4 }}>
            每1000兵消耗糧草{GAME_CONSTANTS.ATTACK_FOOD_PER_1000}
          </div>
        </div>
      )}

      {/* Enemy city info */}
      {!isPlayerCity && !isAtWar && (
        <div style={{ color: '#8a8070', fontSize: 12, textAlign: 'center', padding: 8 }}>
          非交戰狀態，無法進攻
        </div>
      )}
    </div>
  );
}
