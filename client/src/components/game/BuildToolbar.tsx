import { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { CITY_BUILD_DISTANCE_UNIT, GAME_CONSTANTS, MAP_NODES } from '../../../../shared/gameData';

type BuildMode = 'none' | 'farm' | 'city' | 'road' | 'pass';

export function BuildToolbar() {
  const { state, dispatch } = useGame();
  const [buildMode, setBuildMode] = useState<BuildMode>('none');
  const [roadFrom, setRoadFrom] = useState<string | null>(null);
  const [passFrom, setPassFrom] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [pendingCityPos, setPendingCityPos] = useState<{ x: number; y: number } | null>(null);
  const [pendingCityName, setPendingCityName] = useState<string>('新城');
  const [pendingCityRoadTo, setPendingCityRoadTo] = useState<string | null>(null);

  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  if (!playerFaction) return null;

  const canAfford = (food: number, troops: number) =>
    playerFaction.food >= food && playerFaction.troops >= troops;

  const handleNodeSelect = (nodeId: string) => {
    if (buildMode === 'road') {
      if (!roadFrom) {
        setRoadFrom(nodeId);
        setStatusMsg(`選擇終點城鎮`);
      } else if (roadFrom !== nodeId) {
        dispatch({ type: 'BUILD_ROAD', from: roadFrom, to: nodeId });
        setStatusMsg(`道路建造開始`);
        setRoadFrom(null);
        setBuildMode('none');
      }
    } else if (buildMode === 'pass') {
      if (!passFrom) {
        setPassFrom(nodeId);
        setStatusMsg(`選擇終點城鎮`);
      } else if (passFrom !== nodeId) {
        dispatch({ type: 'BUILD_PASS', from: passFrom, to: nodeId });
        setStatusMsg(`關隘建造開始`);
        setPassFrom(null);
        setBuildMode('none');
      }
    } else if (buildMode === 'farm') {
      const node = MAP_NODES[nodeId];
      const city = state.cities[nodeId];
      if (city && city.factionId === state.playerFactionId) {
        const offsetX = (Math.random() - 0.5) * 30;
        const offsetY = (Math.random() - 0.5) * 30 + 25;
        dispatch({ type: 'BUILD_FARM', nodeId, x: node.x + offsetX, y: node.y + offsetY });
        setStatusMsg(`農田建造開始`);
      } else {
        setStatusMsg(`只能在自己的城鎮附近建造農田`);
      }
      setBuildMode('none');
    } else if (buildMode === 'city') {
      // 城池建造模式：點擊現有節點時
      const city = state.cities[nodeId];
      if (city && city.factionId === state.playerFactionId) {
        setStatusMsg(`該位置已有城鎮`);
        setBuildMode('none');
      } else {
        const node = MAP_NODES[nodeId];
        if (node) {
          // 點擊了地圖節點，使用該節點座標
          setPendingCityPos({ x: node.x, y: node.y });
          setStatusMsg(`確認在此位置建造城鎮？`);
        }
      }
    }
  };

  // 處理地圖空白處點擊
  const handleMapClick = (mapX: number, mapY: number) => {
    if (buildMode === 'city') {
      setPendingCityPos({ x: mapX, y: mapY });
      setStatusMsg(`確認在此位置建造城鎮？`);
    }
  };

  // 確認建造城鎮
  const confirmBuildCity = () => {
    if (!pendingCityPos) return;
    // 找最近的我方城鎮作為道路連接點
    let nearestCityId = pendingCityRoadTo;
    if (!nearestCityId) {
      let minDist = Infinity;
      for (const [cityId, city] of Object.entries(state.cities)) {
        if (city.factionId !== state.playerFactionId) continue;
        const node = MAP_NODES[cityId];
        const cx = node?.x ?? city.x ?? 0;
        const cy = node?.y ?? city.y ?? 0;
        const dist = Math.sqrt((cx - pendingCityPos.x) ** 2 + (cy - pendingCityPos.y) ** 2);
        if (dist < minDist && dist <= CITY_BUILD_DISTANCE_UNIT) {
          minDist = dist;
          nearestCityId = cityId;
        }
      }
    }
    if (!nearestCityId) {
      setStatusMsg('新城池必須位於最近己方城池一個單位內（一單位＝丹陽府至東道城距離）');
      return;
    }
    const requiredFood = GAME_CONSTANTS.CITY_NEW_COST_FOOD + GAME_CONSTANTS.ROAD_COST_FOOD;
    const requiredTroops = GAME_CONSTANTS.CITY_NEW_COST_TROOPS + GAME_CONSTANTS.ROAD_COST_TROOPS;
    if (!canAfford(requiredFood, requiredTroops)) {
      setStatusMsg(`建造新城與連接道路共需 ${requiredFood} 糧草、${requiredTroops} 預備兵馬`);
      return;
    }
    const newCityId = `city-custom-${Date.now()}`;
    // 城池與連外道路同一次狀態轉換完成，避免尚未更新動態城市端點時道路被拒絕。
    dispatch({ type: 'BUILD_CITY', nodeId: newCityId, name: pendingCityName, x: pendingCityPos.x, y: pendingCityPos.y, connectTo: nearestCityId });
    setStatusMsg(`城池與道路工程已立案，將於工期完成後落成並納入城池數。`);
    setPendingCityPos(null);
    setPendingCityName('新城');
    setPendingCityRoadTo(null);
    setBuildMode('none');
  };

  // Expose handlers to parent via window
  if (buildMode !== 'none') {
    (window as any).__buildModeHandler = handleNodeSelect;
    (window as any).__buildModeMapClickHandler = handleMapClick;
  } else {
    (window as any).__buildModeHandler = null;
    (window as any).__buildModeMapClickHandler = null;
  }

  const modeButton = (mode: BuildMode, label: string, icon: string, cost: string, affordable: boolean) => (
    <button
      onClick={() => {
        if (buildMode === mode) {
          setBuildMode('none');
          setRoadFrom(null);
          setPassFrom(null);
          setStatusMsg('');
          setPendingCityPos(null);
        } else {
          setBuildMode(mode);
          setRoadFrom(null);
          setPassFrom(null);
          setPendingCityPos(null);
          setStatusMsg(mode === 'farm' ? '點選自己的城鎮以新增農田' :
                       mode === 'city' ? '點選地圖空白處建造新城池' :
                       mode === 'road' ? '選擇起點城鎮' :
                       mode === 'pass' ? '選擇起點城鎮' : '');
        }
      }}
      disabled={!affordable && buildMode !== mode}
      style={{
        padding: '6px 10px',
        background: buildMode === mode ? '#3a3a4e' : affordable ? '#1a1a2e' : '#111',
        border: buildMode === mode ? '1px solid #c4a35a' : '1px solid #333',
        borderRadius: 4,
        color: buildMode === mode ? '#c4a35a' : affordable ? '#8a8070' : '#444',
        cursor: 'pointer',
        fontSize: 11,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        minWidth: 60,
      }}
    >
      <span style={{ fontSize: 16 }}>{icon}</span>
      <span>{label}</span>
      <span style={{ fontSize: 9, color: '#5a5040' }}>{cost}</span>
    </button>
  );

  return (
    <>
      <div style={{
        position: 'absolute',
        bottom: 20,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 8,
        padding: '8px 12px',
        background: 'rgba(10,10,20,0.9)',
        border: '1px solid #c4a35a44',
        borderRadius: 8,
        zIndex: 90,
        backdropFilter: 'blur(8px)',
        fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
      }}>
        {modeButton('farm', '農田', '田', `糧${GAME_CONSTANTS.FARM_NEW_COST}`, canAfford(GAME_CONSTANTS.FARM_NEW_COST, 0))}
        {modeButton('city', '城池', '城', `糧${GAME_CONSTANTS.CITY_NEW_COST_FOOD}+兵${GAME_CONSTANTS.CITY_NEW_COST_TROOPS}`, canAfford(GAME_CONSTANTS.CITY_NEW_COST_FOOD, GAME_CONSTANTS.CITY_NEW_COST_TROOPS))}
        {modeButton('road', '道路', '路', `糧${GAME_CONSTANTS.ROAD_COST_FOOD}+兵${GAME_CONSTANTS.ROAD_COST_TROOPS}`, canAfford(GAME_CONSTANTS.ROAD_COST_FOOD, GAME_CONSTANTS.ROAD_COST_TROOPS))}
        {modeButton('pass', '關隘', '關', `兵${GAME_CONSTANTS.PASS_NEW_COST_TROOPS}+糧${GAME_CONSTANTS.PASS_NEW_COST_FOOD}`, canAfford(GAME_CONSTANTS.PASS_NEW_COST_FOOD, GAME_CONSTANTS.PASS_NEW_COST_TROOPS))}
        {statusMsg && (
          <div style={{
            position: 'absolute',
            top: -28,
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            background: 'rgba(10,10,20,0.95)',
            color: '#c4a35a',
            padding: '4px 12px',
            borderRadius: 4,
            fontSize: 11,
            border: '1px solid #c4a35a44',
          }}>
            {statusMsg}
          </div>
        )}
      </div>

      {/* 建造城鎮確認彈窗 */}
      {pendingCityPos && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'rgba(15,15,25,0.98)',
          border: '2px solid #c4a35a',
          borderRadius: 12,
          padding: 24,
          zIndex: 200,
          minWidth: 320,
          fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        }}>
          <h3 style={{ color: '#c4a35a', fontSize: 18, margin: '0 0 16px 0', textAlign: 'center' }}>建造新城鎮</h3>
          <div style={{ color: '#a0a0b0', fontSize: 13, marginBottom: 12 }}>
            座標：({Math.round(pendingCityPos.x)}, {Math.round(pendingCityPos.y)})
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ color: '#8a8070', fontSize: 12, display: 'block', marginBottom: 4 }}>城鎮名稱</label>
            <input
              type="text"
              value={pendingCityName}
              onChange={(e) => setPendingCityName(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                background: '#1a1a2e',
                border: '1px solid #444',
                borderRadius: 4,
                color: '#e0e0e0',
                fontSize: 14,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            />
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={{ color: '#8a8070', fontSize: 12, display: 'block', marginBottom: 4 }}>連接道路至（可選，留空自動選最近城鎮）</label>
            <select
              value={pendingCityRoadTo || ''}
              onChange={(e) => setPendingCityRoadTo(e.target.value || null)}
              style={{
                width: '100%',
                padding: '8px 10px',
                background: '#1a1a2e',
                border: '1px solid #444',
                borderRadius: 4,
                color: '#e0e0e0',
                fontSize: 13,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              <option value="">自動選擇最近城鎮</option>
              {Object.entries(state.cities)
                .filter(([, c]) => c.factionId === state.playerFactionId)
                .map(([id, city]) => (
                  <option key={id} value={id}>{city.name}</option>
                ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              onClick={confirmBuildCity}
              style={{
                padding: '8px 24px',
                background: '#3a3a4e',
                border: '1px solid #c4a35a',
                borderRadius: 6,
                color: '#c4a35a',
                cursor: 'pointer',
                fontSize: 14,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              確認建造
            </button>
            <button
              onClick={() => {
                setPendingCityPos(null);
                setBuildMode('none');
                setStatusMsg('');
              }}
              style={{
                padding: '8px 24px',
                background: '#1a1a2e',
                border: '1px solid #444',
                borderRadius: 6,
                color: '#888',
                cursor: 'pointer',
                fontSize: 14,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              取消
            </button>
          </div>
        </div>
      )}
    </>
  );
}
