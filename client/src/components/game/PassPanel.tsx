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

  const atMaxLevel = (pass.level || 1) >= GAME_CONSTANTS.MAX_PASS_LEVEL;
  const canUpgrade = isPlayerPass && playerFaction && !atMaxLevel &&
    playerFaction.troops >= GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS &&
    playerFaction.food >= GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD;

  const canGarrison = isPlayerPass && playerFaction &&
    playerFaction.troops > 0;

  const garrisonAmount = parseInt(garrisonInput) || 0;
  const canSendGarrison = isPlayerPass && playerFaction && garrisonAmount > 0 && garrisonAmount <= playerFaction.troops;
  const eligibleArmies = Object.values(state.armies).filter((army) => army.factionId === state.playerFactionId && !army.isMoving && !army.isTraining && army.troops > 0 && (army.stationedAt === pass.from || army.stationedAt === pass.to));
  const stationedCandidate = pass.stationedArmyId ? state.armies[pass.stationedArmyId] : undefined;
  const stationedArmy = stationedCandidate?.stationedAt === pass.id ? stationedCandidate : undefined;
  const underAssault = Object.values(state.battles).some((battle) => battle.targetPassId === pass.id);
  const canWithdraw = isPlayerPass && garrisonAmount > 0 && garrisonAmount <= Math.floor(pass.garrison || 0) && !underAssault;

  const durabilityRatio = pass.durability / pass.maxDurability;

  return (
    <div style={{
      position: 'absolute',
      right: 96,
      top: 96,
      width: 280,
      background: '#f2e8cf',
      border: '1px solid #8a6a44',
      borderRadius: 8,
      padding: 16,
      zIndex: 50,
      backdropFilter: 'none',
      fontFamily: "'Noto Serif TC', 'STKaiti', serif",
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ color: '#7a5216', fontSize: 16, fontWeight: 'bold', margin: 0 }}>
          關隘 · {pass.name}
        </h3>
        <button
          onClick={() => dispatch({ type: 'SELECT_PASS', passId: null })}
          style={{ background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 18 }}
        >
          ✕
        </button>
      </div>

      <div style={{ marginBottom: 10, fontSize: 12, color: '#7a5216' }}>
        <div>駐守方：<span style={{ color: faction?.color }}>{faction?.name}</span></div>
        <div style={{ marginTop: 4, color: '#5a4a36' }}>
          {fromNode?.name} ↔ {toNode?.name}
        </div>
        <div style={{ marginTop: 4, color: '#5a4a36' }}>
          駐軍：<span style={{ color: '#7a5216' }}>{Math.floor(pass.garrison).toLocaleString()}</span>
        </div>
        {stationedArmy && <div style={{ marginTop: 4, color: '#2f4a7a' }}>中央軍：{stationedArmy.name}（{Math.floor(stationedArmy.troops).toLocaleString()}）</div>}
      </div>

      <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4, marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: '#5a4a36', fontSize: 10 }}>等級</span>
          <span style={{ color: '#7a5216', fontSize: 12 }}>Lv. {pass.level}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <span style={{ color: '#5a4a36', fontSize: 10 }}>耐久度</span>
          <span style={{ color: '#7a5216', fontSize: 12 }}>
            {Math.floor(pass.durability).toLocaleString()} / {Math.floor(pass.maxDurability).toLocaleString()}
          </span>
        </div>
        <div style={{ height: 4, background: '#f2e8cf', borderRadius: 2, marginTop: 6 }}>
          <div style={{
            height: '100%',
            width: `${durabilityRatio * 100}%`,
            background: durabilityRatio > 0.5 ? '#dde6cf' : durabilityRatio > 0.25 ? '#e3cf9c' : '#f0d9cf',
            borderRadius: 2,
          }} />
        </div>
      </div>

      {isPlayerPass && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Garrison troops */}
          <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4 }}>
            <div style={{ color: '#5a4a36', fontSize: 10, marginBottom: 4 }}>派兵駐守</div>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                type="number"
                value={garrisonInput}
                onChange={(e) => setGarrisonInput(e.target.value)}
                placeholder="兵力數量"
                style={{
                  flex: 1,
                  background: '#f2e8cf',
                  border: '1px solid rgba(138,106,68,0.55)',
                  borderRadius: 3,
                  color: '#7a5216',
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
                  background: canSendGarrison ? '#dde6cf' : '#f2e8cf',
                  border: '1px solid #4e7a45',
                  borderRadius: 3,
                  color: canSendGarrison ? '#3f6b35' : '#7d6c55',
                  cursor: canSendGarrison ? 'pointer' : 'not-allowed',
                  fontSize: 11,
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >
                駐守
              </button>
              <button
                onClick={() => {
                  if (canWithdraw) {
                    dispatch({ type: 'WITHDRAW_PASS_GARRISON', passId, troops: garrisonAmount });
                    setGarrisonInput('');
                  }
                }}
                disabled={!canWithdraw}
                title={underAssault ? '攻關期間不可撤兵' : '撤回至兵源'}
                style={{
                  padding: '4px 10px',
                  background: '#f2e8cf',
                  border: '1px solid #8a6a44',
                  borderRadius: 3,
                  color: canWithdraw ? '#7a5216' : '#7d6c55',
                  cursor: canWithdraw ? 'pointer' : 'not-allowed',
                  fontSize: 11,
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >
                撤回
              </button>
            </div>
            <div style={{ color: '#7d6c55', fontSize: 10, marginTop: 4, lineHeight: 1.5 }}>敵軍須先破關才能通過。守軍越多、關隘等級越高，攻方折損越重。</div>
          </div>

          <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4 }}>
            <div style={{ color: '#5a4a36', fontSize: 10, marginBottom: 4 }}>中央軍駐守</div>
            <div style={{ display: 'flex', gap: 4 }}>
              <select value={selectedArmyId} onChange={(event) => setSelectedArmyId(event.target.value)} style={{ flex: 1, minWidth: 0, background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 3, color: '#7a5216', fontSize: 11, padding: '4px' }}>
                <option value="">{eligibleArmies.length ? '選擇中央軍' : '需先駐於關隘兩側城池'}</option>
                {eligibleArmies.map((army) => <option key={army.id} value={army.id}>{army.name}（{Math.floor(army.troops).toLocaleString()}）</option>)}
              </select>
              <button disabled={!selectedArmyId} onClick={() => { if (selectedArmyId) { dispatch({ type: 'STATION_ARMY_AT_PASS', passId, armyId: selectedArmyId }); setSelectedArmyId(''); } }} style={{ padding: '4px 8px', background: selectedArmyId ? '#d9e2e6' : '#f2e8cf', border: '1px solid #2f4a7a', borderRadius: 3, color: selectedArmyId ? '#2f4a7a' : '#7d6c55', cursor: selectedArmyId ? 'pointer' : 'not-allowed', fontSize: 11 }}>駐守</button>
            </div>
          </div>

          <button
            onClick={() => dispatch({ type: 'REPAIR_PASS', passId })}
            disabled={!canRepair}
            style={{
              padding: '8px 12px',
              background: canRepair ? '#d9e2e6' : '#f2e8cf',
              border: '1px solid #2f4a7a',
              borderRadius: 4,
              color: canRepair ? '#2f4a7a' : '#7d6c55',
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
              background: canUpgrade ? '#e3cf9c' : '#f2e8cf',
              border: '1px solid #8a6a44',
              borderRadius: 4,
              color: canUpgrade ? '#7a5216' : '#7d6c55',
              cursor: canUpgrade ? 'pointer' : 'not-allowed',
              fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            {atMaxLevel ? `已達最高等級 (Lv.${GAME_CONSTANTS.MAX_PASS_LEVEL})` : `升級 (兵${GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS} + 糧${GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD})`}
          </button>
        </div>
      )}

      {!isPlayerPass && (
        <div style={{ color: '#5a4a36', fontSize: 11, textAlign: 'center', padding: '8px 0' }}>
          此關隘由 {faction?.name} 駐守
          {pass.garrison > 0 && <div style={{ marginTop: 4, color: '#a8362a' }}>駐軍 {Math.floor(pass.garrison).toLocaleString()}</div>}
        </div>
      )}
    </div>
  );
}
