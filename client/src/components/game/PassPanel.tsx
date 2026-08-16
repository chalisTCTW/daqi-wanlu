import { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS, MAP_NODES } from '../../../../shared/gameData';

export function PassPanel({ passId }: { passId: string }) {
  const { state, dispatch } = useGame();
  const pass = state.passes[passId];
  const [garrisonInput, setGarrisonInput] = useState('');
  const [selectedArmyId, setSelectedArmyId] = useState('');

  if (!pass) return null;

  const faction = state.factions[pass.factionId];
  const isPlayerPass = pass.factionId === state.playerFactionId;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const fromNode = MAP_NODES[pass.from];
  const toNode = MAP_NODES[pass.to];

  const canRepair = isPlayerPass && playerFaction &&
    playerFaction.troops >= GAME_CONSTANTS.PASS_REPAIR_COST_TROOPS &&
    playerFaction.food >= GAME_CONSTANTS.PASS_REPAIR_COST_FOOD;

  const canUpgrade = isPlayerPass && playerFaction &&
    playerFaction.troops >= GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS &&
    playerFaction.food >= GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD;

  const canGarrison = isPlayerPass && playerFaction &&
    playerFaction.troops > 0;

  const garrisonAmount = parseInt(garrisonInput) || 0;
  const canSendGarrison = isPlayerPass && playerFaction && garrisonAmount > 0 && garrisonAmount <= playerFaction.troops;
  const eligibleArmies = Object.values(state.armies).filter((army) => army.factionId === state.playerFactionId && !army.isMoving && !army.isTraining && army.troops > 0);
  const stationedArmy = pass.stationedArmyId ? state.armies[pass.stationedArmyId] : undefined;

  const durabilityRatio = pass.durability / pass.maxDurability;

  return (
    <div style={{
      position: 'absolute',
      right: 20,
      top: 70,
      width: 280,
      background: 'rgba(10,10,20,0.95)',
      border: '1px solid #c4a35a',
      borderRadius: 8,
      padding: 16,
      zIndex: 50,
      backdropFilter: 'blur(8px)',
      fontFamily: "'Noto Serif TC', 'STKaiti', serif",
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ color: '#c4a35a', fontSize: 16, fontWeight: 'bold', margin: 0 }}>
          關隘 · {pass.name}
        </h3>
        <button
          onClick={() => dispatch({ type: 'SELECT_PASS', passId: null })}
          style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 18 }}
        >
          ✕
        </button>
      </div>

      <div style={{ marginBottom: 10, fontSize: 12, color: '#c4b89a' }}>
        <div>駐守方：<span style={{ color: faction?.color }}>{faction?.name}</span></div>
        <div style={{ marginTop: 4, color: '#8a8070' }}>
          {fromNode?.name} ↔ {toNode?.name}
        </div>
        <div style={{ marginTop: 4, color: '#8a8070' }}>
          駐軍：<span style={{ color: '#e8d5b7' }}>{Math.floor(pass.garrison).toLocaleString()}</span>
        </div>
        {stationedArmy && <div style={{ marginTop: 4, color: '#9fd4f4' }}>中央軍：{stationedArmy.name}（{Math.floor(stationedArmy.troops).toLocaleString()}）</div>}
      </div>

      <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4, marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#8a8070', fontSize: 10 }}>等級</span>
          <span style={{ color: '#e8d5b7', fontSize: 12 }}>Lv. {pass.level}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <span style={{ color: '#8a8070', fontSize: 10 }}>耐久度</span>
          <span style={{ color: '#e8d5b7', fontSize: 12 }}>
            {Math.floor(pass.durability).toLocaleString()} / {Math.floor(pass.maxDurability).toLocaleString()}
          </span>
        </div>
        <div style={{ height: 4, background: '#333', borderRadius: 2, marginTop: 6 }}>
          <div style={{
            height: '100%',
            width: `${durabilityRatio * 100}%`,
            background: durabilityRatio > 0.5 ? '#4caf50' : durabilityRatio > 0.25 ? '#ff9800' : '#f44336',
            borderRadius: 2,
          }} />
        </div>
      </div>

      {isPlayerPass && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Garrison troops */}
          <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4 }}>
            <div style={{ color: '#8a8070', fontSize: 10, marginBottom: 4 }}>派兵駐守</div>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="number"
                value={garrisonInput}
                onChange={(e) => setGarrisonInput(e.target.value)}
                placeholder="兵力數量"
                style={{
                  flex: 1,
                  background: '#0a0a14',
                  border: '1px solid #4a4a5a',
                  borderRadius: 3,
                  color: '#e8d5b7',
                  fontSize: 12,
                  padding: '4px 8px',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              />
              <button
                onClick={() => {
                  if (canSendGarrison) {
                    dispatch({ type: 'GARRISON_PASS', passId, troops: garrisonAmount });
                    setGarrisonInput('');
                  }
                }}
                disabled={!canSendGarrison}
                style={{
                  padding: '4px 10px',
                  background: canSendGarrison ? '#2d5a27' : '#1a1a2e',
                  border: '1px solid #4a8a3a',
                  borderRadius: 3,
                  color: canSendGarrison ? '#6ada5a' : '#555',
                  cursor: canSendGarrison ? 'pointer' : 'not-allowed',
                  fontSize: 11,
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >
                駐守
              </button>
            </div>
          </div>

          <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4 }}>
            <div style={{ color: '#8a8070', fontSize: 10, marginBottom: 4 }}>中央軍駐守</div>
            <div style={{ display: 'flex', gap: 4 }}>
              <select value={selectedArmyId} onChange={(event) => setSelectedArmyId(event.target.value)} style={{ flex: 1, minWidth: 0, background: '#0a0a14', border: '1px solid #4a4a5a', borderRadius: 3, color: '#e8d5b7', fontSize: 11, padding: '4px' }}>
                <option value="">選擇中央軍</option>
                {eligibleArmies.map((army) => <option key={army.id} value={army.id}>{army.name}（{Math.floor(army.troops).toLocaleString()}）</option>)}
              </select>
              <button disabled={!selectedArmyId} onClick={() => { if (selectedArmyId) { dispatch({ type: 'STATION_ARMY_AT_PASS', passId, armyId: selectedArmyId }); setSelectedArmyId(''); } }} style={{ padding: '4px 8px', background: selectedArmyId ? '#2d4a5a' : '#1a1a2e', border: '1px solid #4a6a8a', borderRadius: 3, color: selectedArmyId ? '#9fd4f4' : '#555', cursor: selectedArmyId ? 'pointer' : 'not-allowed', fontSize: 11 }}>駐守</button>
            </div>
          </div>

          <button
            onClick={() => dispatch({ type: 'REPAIR_PASS', passId })}
            disabled={!canRepair}
            style={{
              padding: '8px 12px',
              background: canRepair ? '#2d4a5a' : '#1a1a2e',
              border: '1px solid #4a6a8a',
              borderRadius: 4,
              color: canRepair ? '#6aa4ca' : '#555',
              cursor: canRepair ? 'pointer' : 'not-allowed',
              fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            修復 (兵{GAME_CONSTANTS.PASS_REPAIR_COST_TROOPS} + 糧{GAME_CONSTANTS.PASS_REPAIR_COST_FOOD})
          </button>
          <button
            onClick={() => dispatch({ type: 'UPGRADE_PASS', passId })}
            disabled={!canUpgrade}
            style={{
              padding: '8px 12px',
              background: canUpgrade ? '#5a4a2d' : '#1a1a2e',
              border: '1px solid #8a7a4a',
              borderRadius: 4,
              color: canUpgrade ? '#caa46a' : '#555',
              cursor: canUpgrade ? 'pointer' : 'not-allowed',
              fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            升級 (兵{GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS} + 糧{GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD})
          </button>
        </div>
      )}

      {!isPlayerPass && (
        <div style={{ color: '#8a8070', fontSize: 11, textAlign: 'center', padding: '8px 0' }}>
          此關隘由 {faction?.name} 駐守
          {pass.garrison > 0 && <div style={{ marginTop: 4, color: '#e44' }}>駐軍 {Math.floor(pass.garrison).toLocaleString()}</div>}
        </div>
      )}
    </div>
  );
}
