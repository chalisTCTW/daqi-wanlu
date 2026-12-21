import { farmUpgradeCost } from '../../lib/economy';
import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS } from '../../../../shared/gameData';

export function FarmPanel({ farmId }: { farmId: string }) {
  const { state, dispatch } = useGame();
  const farm = state.farms[farmId];
  if (!farm) return null;

  const faction = state.factions[farm.factionId];
  const isPlayerFarm = farm.factionId === state.playerFactionId;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const canUpgrade = isPlayerFarm && playerFaction && playerFaction.food >= farmUpgradeCost(farm.level);

  return (
    <div style={{
      position: 'absolute',
      right: 96,
      top: 96,
      width: 240,
      background: '#f2e8cf',
      border: '1px solid #4e7a45',
      borderRadius: 8,
      padding: 16,
      zIndex: 50,
      backdropFilter: 'none',
      fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ color: '#3f6b35', fontSize: 16, fontWeight: 'bold', margin: 0 }}>
          農田
        </h3>
        <button
          onClick={() => dispatch({ type: 'SELECT_FARM', farmId: null })}
          style={{ background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 18 }}
        >
          ✕
        </button>
      </div>

      <div style={{ marginBottom: 10, fontSize: 12, color: '#7a5216' }}>
        所屬：<span style={{ color: faction?.color }}>{faction?.name}</span>
      </div>

      <div style={{ background: '#f2e8cf', padding: 8, borderRadius: 4, marginBottom: 12 }}>
        <div style={{ color: '#5a4a36', fontSize: 10 }}>等級</div>
        <div style={{ color: '#7a5216', fontSize: 14, fontWeight: 'bold' }}>Lv. {farm.level}</div>
        <div style={{ color: '#7a5216', fontSize: 12, marginTop: 4 }}>
          產出：+{farm.production}/月 糧草
        </div>
      </div>

      {isPlayerFarm && (
        <button
          onClick={() => dispatch({ type: 'UPGRADE_FARM', farmId })}
          disabled={!canUpgrade}
          style={{
            width: '100%',
            padding: '8px 12px',
            background: canUpgrade ? '#dde6cf' : '#f2e8cf',
            border: '1px solid #4e7a45',
            borderRadius: 4,
            color: canUpgrade ? '#3f6b35' : '#7d6c55',
            cursor: canUpgrade ? 'pointer' : 'not-allowed',
            fontSize: 13,
          }}
        >
          升級農田 (糧{farmUpgradeCost(farm.level)}) · 產出翻倍
        </button>
      )}
    </div>
  );
}
