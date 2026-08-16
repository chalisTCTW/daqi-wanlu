import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS } from '../../../../shared/gameData';

export function FarmPanel({ farmId }: { farmId: string }) {
  const { state, dispatch } = useGame();
  const farm = state.farms[farmId];
  if (!farm) return null;

  const faction = state.factions[farm.factionId];
  const isPlayerFarm = farm.factionId === state.playerFactionId;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const canUpgrade = isPlayerFarm && playerFaction && playerFaction.food >= GAME_CONSTANTS.FARM_UPGRADE_COST;

  return (
    <div style={{
      position: 'absolute',
      right: 20,
      top: 70,
      width: 240,
      background: 'rgba(10,10,20,0.95)',
      border: '1px solid #4a7c3a',
      borderRadius: 8,
      padding: 16,
      zIndex: 50,
      backdropFilter: 'blur(8px)',
      fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ color: '#7cc472', fontSize: 16, fontWeight: 'bold', margin: 0 }}>
          農田
        </h3>
        <button
          onClick={() => dispatch({ type: 'SELECT_FARM', farmId: null })}
          style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 18 }}
        >
          ✕
        </button>
      </div>

      <div style={{ marginBottom: 10, fontSize: 12, color: '#c4b89a' }}>
        所屬：<span style={{ color: faction?.color }}>{faction?.name}</span>
      </div>

      <div style={{ background: '#1a1a2e', padding: 8, borderRadius: 4, marginBottom: 12 }}>
        <div style={{ color: '#8a8070', fontSize: 10 }}>等級</div>
        <div style={{ color: '#e8d5b7', fontSize: 14, fontWeight: 'bold' }}>Lv. {farm.level}</div>
        <div style={{ color: '#d4a85a', fontSize: 12, marginTop: 4 }}>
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
            background: canUpgrade ? '#2d5a27' : '#1a1a2e',
            border: '1px solid #4a8a44',
            borderRadius: 4,
            color: canUpgrade ? '#7cc472' : '#555',
            cursor: canUpgrade ? 'pointer' : 'not-allowed',
            fontSize: 13,
          }}
        >
          升級農田 (糧{GAME_CONSTANTS.FARM_UPGRADE_COST}) · 產出翻倍
        </button>
      )}
    </div>
  );
}
