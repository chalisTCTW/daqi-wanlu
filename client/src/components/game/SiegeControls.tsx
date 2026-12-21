import React from 'react';
import { useGame, type BattleState } from '../../contexts/GameContext';
import { getEraTalents } from '../../../../shared/gameData';
import { SIEGE_TACTIC_INFO, attackTacticPoints, cityStores, defenseTacticPoints, surrenderConditionsMet, tacticsFor } from '../../lib/siege';

const bar = (value: number, color: string) => (
  <div style={{ height: 5, background: 'rgba(43,36,27,0.15)', borderRadius: 3, overflow: 'hidden' }}>
    <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', background: color }} />
  </div>
);

export function SiegeControls({ battle, side }: { battle: BattleState; side: 'attack' | 'defense' }) {
  const { state, dispatch } = useGame();
  const city = state.cities[battle.targetNodeId];
  if (!city || battle.targetPassId) return null;
  const mode = battle.siegeMode || 'storm';
  const army = state.armies[battle.armyId];
  const general = army?.generalTalentId ? (getEraTalents(state.era).find((t) => t.id === army.generalTalentId) || state.recruitedTalents[army.generalTalentId]) : null;
  const points = side === 'attack' ? attackTacticPoints(general?.strategy, Boolean(general?.attrs?.includes('神'))) : defenseTacticPoints(city.level);
  const used = side === 'attack' ? (battle.tactics || []) : (battle.defenseTactics || []);
  const options = tacticsFor(side, mode);
  const canAct = battle.status === 'attacking';
  const isAttackerPlayer = battle.attackerFaction === state.playerFactionId;
  const stores = cityStores(city);
  const supply = battle.attackerSupply ?? 0;
  const surrenderMet = surrenderConditionsMet(city, battle);

  return (
    <div className="siege-controls" style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(138,106,68,0.55)', fontSize: 11, color: '#2b241b' }}>
      {side === 'attack' && isAttackerPlayer && canAct && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }} role="group" aria-label="攻城方式">
          {(['blockade', 'storm'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={mode === value}
              onClick={() => dispatch({ type: 'SET_SIEGE_MODE', battleId: battle.id, mode: value })}
              style={{ flex: 1, minHeight: 36, border: '1px solid #8a6a44', borderRadius: 3, background: mode === value ? '#2f4a52' : '#f2e8cf', color: mode === value ? '#f2e8cf' : '#2b241b', fontFamily: 'inherit', cursor: 'pointer' }}
            >
              {value === 'blockade' ? '圍城（斷糧耗守）' : '強攻（破牆接戰）'}
            </button>
          ))}
        </div>
      )}
      {!(side === 'attack' && isAttackerPlayer) && (
        <div style={{ marginBottom: 6 }}>攻方方式：<b>{mode === 'blockade' ? '圍城' : '強攻'}</b></div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
        <div>
          <div>攻方軍糧 {supply.toFixed(1)} 月</div>
          {bar((supply / 6) * 100, supply <= 1 ? '#a8362a' : '#7a5216')}
          <div style={{ marginTop: 4 }}>攻方士氣 {Math.round(battle.attackerMorale ?? 70)}</div>
          {bar(battle.attackerMorale ?? 70, '#2f4a7a')}
        </div>
        <div>
          <div>城內存糧 {stores.toFixed(1)} 月</div>
          {bar((stores / 9) * 100, stores <= 1 ? '#a8362a' : '#4e7a45')}
          <div style={{ marginTop: 4 }}>守方士氣 {Math.round(battle.defenderMorale ?? 50)}</div>
          {bar(battle.defenderMorale ?? 50, '#2f4a7a')}
        </div>
      </div>
      {side === 'attack' && (
        <div style={{ color: '#5a4a36', marginBottom: 6 }}>
          勸降條件（守軍、士氣、存糧見底）：{surrenderMet}/3{surrenderMet >= 2 ? '，可勸降' : ''}
        </div>
      )}
      {canAct && (side === 'defense' || isAttackerPlayer) && (
        <>
          <div style={{ color: '#7a5216', marginBottom: 4 }}>{side === 'attack' ? '攻城' : '守城'}計謀（{mode === 'blockade' ? '圍城' : '強攻'}階段；已用 {used.length}/{points}，每種限一次）</div>
          <div style={{ display: 'grid', gap: 4 }}>
            {options.map((tactic) => {
              const done = used.includes(tactic);
              const disabled = done || used.length >= points;
              return (
                <button
                  key={tactic}
                  disabled={disabled}
                  onClick={() => dispatch({ type: side === 'attack' ? 'USE_SIEGE_TACTIC' : 'USE_DEFENSE_TACTIC', battleId: battle.id, tactic })}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 8, minHeight: 36, padding: '4px 8px', border: '1px solid #8a6a44', borderRadius: 3, background: disabled ? '#f2e8cf' : '#e3cf9c', color: disabled ? '#7d6c55' : '#2b241b', fontFamily: 'inherit', fontSize: 11, textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer' }}
                >
                  <b style={{ fontWeight: 400, fontSize: 13 }}>{done ? `✓ ${tactic}` : tactic}</b>
                  <span>{SIEGE_TACTIC_INFO[tactic].text}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
