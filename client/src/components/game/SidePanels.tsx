import { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS } from '../../../../shared/gameData';

export function getWarLogColor(log: { type: string; text: string }, playerFactionName: string): string {
  if (log.type === 'war') {
    return log.text.includes(playerFactionName) || log.text.includes('我方') ? '#f2cf62' : '#f2efe3';
  }
  return log.type === 'diplo' ? '#6aa4ca' : '#c4b89a';
}

// ============ 左側拉出選單：政策進度 + 天下大事 ============
export function SidePanels() {
  const { state, dispatch } = useGame();
  const [progressOpen, setProgressOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  // 收集所有進行中的政策
  const projects: { name: string; progress: number; remaining: string }[] = [];

  // 城池升級
  Object.values(state.cities).forEach(city => {
    if (city.factionId !== state.playerFactionId) return;
    if (city.isUpgrading && city.buildProgress !== undefined && city.buildProgress < 100) {
      const remaining = Math.max(1, Math.ceil(((100 - city.buildProgress) / 100 * GAME_CONSTANTS.CITY_BUILD_TIME) / GAME_CONSTANTS.TIME_PER_MONTH));
      projects.push({
        name: city.isNewCity || city.constructionType === 'new-city' ? `${city.name}興建中` : `${city.name}升級中`,
        progress: city.buildProgress,
        remaining: `${remaining}個月`,
      });
    }
  });
  // 農田建造/升級
  Object.values(state.farms).forEach(farm => {
    if (farm.factionId !== state.playerFactionId) return;
    if (farm.isUpgrading && farm.buildProgress !== undefined && farm.buildProgress < 100) {
      const remaining = Math.ceil((100 - farm.buildProgress) / (100 / 3));
      projects.push({ name: `農田建造中`, progress: farm.buildProgress, remaining: `${remaining}個月` });
    }
  });
  // 道路建造
  Object.values(state.roads).forEach(road => {
    if (road.factionId !== state.playerFactionId) return;
    if (road.buildProgress !== undefined && road.buildProgress < 100) {
      const remaining = Math.ceil((100 - road.buildProgress) / (100 / 3));
      projects.push({ name: `道路建造中`, progress: road.buildProgress, remaining: `${remaining}個月` });
    }
  });
  // 野村升級
  Object.values(state.villages).forEach(village => {
    if (village.ownerFactionId !== state.playerFactionId) return;
    if (village.isUpgrading && village.upgradeProgress !== undefined && village.upgradeProgress < 100) {
      const remaining = Math.ceil((100 - village.upgradeProgress) / (100 / 6));
      projects.push({ name: `${village.name}升級中`, progress: village.upgradeProgress, remaining: `${remaining}個月` });
    }
  });
  // 行軍進度
  Object.values(state.armies).forEach(army => {
    if (army.factionId !== state.playerFactionId) return;
    if (army.isMoving && army.marchPath && army.marchPath.length > 0) {
      const totalSegments = army.marchPath.length - 1;
      const currentSegment = army.marchStep || 0;
      const segmentProgress = army.marchProgress || 0;
      const overallProgress = totalSegments > 0 ? ((currentSegment + segmentProgress) / totalSegments) * 100 : 100;
      const fromNode = army.marchPath[currentSegment];
      const toNode = army.marchPath[currentSegment + 1] || army.marchPath[currentSegment];
      const fromName = state.cities[fromNode]?.name || fromNode;
      const toName = state.cities[toNode]?.name || toNode;
      projects.push({ name: `${army.name}行軍中`, progress: overallProgress, remaining: `${fromName}→${toName}` });
    }
    if (army.isTraining && army.trainingProgress !== undefined && army.trainingProgress < 100) {
      const remaining = Math.ceil((100 - army.trainingProgress) / (100 / 3));
      projects.push({ name: `${army.name}訓練中`, progress: army.trainingProgress, remaining: `${remaining}個月` });
    }
  });
  // 攻城進度
  Object.values(state.battles).forEach(battle => {
    if (battle.attackerFaction !== state.playerFactionId) return;
    if (battle.status === 'attacking') {
      const targetCity = state.cities[battle.targetNodeId];
      projects.push({ name: `攻城：${targetCity?.name || battle.targetNodeId}`, progress: battle.progress, remaining: `${Math.floor(battle.progress)}%` });
    }
  });
  // 外交進度
  Object.values(state.diplomacyActions).forEach(d => {
    if (d.fromFaction !== state.playerFactionId) return;
    const targetFaction = state.factions[d.toFaction];
    const labels: Record<string, string> = {
      peace: '求和', alliance: '結盟', befriend: '示好', break: '斷交', breakAlliance: '斷交', passage: '借道',
    };
    const label = labels[d.type] || '外交';
    const remaining = d.totalMonths ? `${Math.ceil((100 - d.progress) / (100 / d.totalMonths))}個月` : '';
    projects.push({ name: `${label}：${targetFaction?.name || d.toFaction}`, progress: d.progress, remaining });
  });
  // 政策律令進度
  Object.values(state.activePolicies).forEach(p => {
    if (p.factionId !== state.playerFactionId) return;
    const remaining = Math.ceil((100 - p.progress) / (100 / 6));
    projects.push({ name: `政策執行中`, progress: p.progress, remaining: `${remaining}個月` });
  });

  // 天下大事：只顯示 war 和 diplo
  const recentLogs = state.logs
    .filter(log => log.type === 'war' || log.type === 'diplo')
    .slice(-10)
    .reverse();

  const playerFactionName = state.playerFactionId ? (state.factions[state.playerFactionId]?.name || '我方') : '我方';
  const panelWidth = 280;
  const tabWidth = 36;
  const contentWidth = panelWidth - tabWidth;

  return (
    <>
      {/* ============ 政策進度拉出選單 ============ */}
      <div style={{
        position: 'absolute',
        left: 0,
        top: 60,
        zIndex: 100,
        display: 'flex',
        flexDirection: 'row',
        transform: progressOpen ? 'translateX(0)' : `translateX(-${contentWidth}px)`,
        transition: 'transform 0.3s cubic-bezier(0.23, 1, 0.32, 1)',
        fontFamily: "'EduLishu', 'Noto Serif TC', serif",
      }}>
        {/* 選單內容（在左） */}
        <div style={{
          width: contentWidth,
          background: 'rgba(15,15,25,0.95)',
          border: '1px solid #c4a35a44',
          borderRight: 'none',
          borderRadius: '8px 0 0 8px',
          padding: 12,
          overflowY: 'auto',
          maxHeight: '60vh',
          backdropFilter: 'blur(8px)',
        }}>
          <div style={{ marginBottom: 10 }}>
            <span style={{ color: '#c4a35a', fontSize: 14, fontWeight: 'bold' }}>政策進度</span>
          </div>
          {projects.length === 0 && (
            <div style={{ color: '#5a5040', fontSize: 12, textAlign: 'center', padding: '8px 0' }}>目前無進行中政策</div>
          )}
          {projects.map((p, i) => (
            <div key={i} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#a0a0b0', marginBottom: 3 }}>
                <span>{p.name}</span>
                <span style={{ color: '#8a8070' }}>{p.remaining}</span>
              </div>
              <div style={{ width: '100%', height: 5, background: 'rgba(0,0,0,0.5)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{
                  width: `${p.progress}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #fbbf24, #f59e0b)',
                  borderRadius: 3,
                  transition: 'width 0.3s ease',
                }} />
              </div>
            </div>
          ))}
        </div>
        {/* 拉出標籤（在右，始終可見） */}
        <div
          onClick={() => setProgressOpen(!progressOpen)}
          style={{
            width: tabWidth,
            background: 'rgba(15,15,25,0.92)',
            border: '1px solid #c4a35a44',
            borderLeft: 'none',
            borderRadius: '0 6px 6px 0',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px 4px',
            writingMode: 'vertical-rl',
            color: '#c4a35a',
            fontSize: 13,
            fontWeight: 'bold',
            letterSpacing: '0.15em',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <span style={{ writingMode: 'horizontal-tb', fontSize: 11 }}>{progressOpen ? '收' : '展'}</span>
          <span>政策進度</span>
          {projects.length > 0 && (
            <span style={{ background: '#f59e0b', color: '#000', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, writingMode: 'horizontal-tb' }}>{projects.length}</span>
          )}
        </div>
      </div>

      {/* ============ 天下大事拉出選單 ============ */}
      <div style={{
        position: 'absolute',
        left: 0,
        top: 155,
        zIndex: 100,
        display: 'flex',
        flexDirection: 'row',
        transform: logOpen ? 'translateX(0)' : `translateX(-${contentWidth}px)`,
        transition: 'transform 0.3s cubic-bezier(0.23, 1, 0.32, 1)',
        fontFamily: "'EduLishu', 'Noto Serif TC', serif",
      }}>
        {/* 選單內容（在左） */}
        <div style={{
          width: contentWidth,
          background: 'rgba(10,10,20,0.95)',
          border: '1px solid #c4a35a33',
          borderRight: 'none',
          borderRadius: '8px 0 0 8px',
          padding: 12,
          overflowY: 'auto',
          maxHeight: '40vh',
          backdropFilter: 'blur(8px)',
        }}>
          <div style={{ color: '#c4a35a', fontSize: 14, fontWeight: 'bold', marginBottom: 8 }}>天下大事</div>
          {recentLogs.length === 0 && (
            <div style={{ color: '#5a5040', fontSize: 11 }}>天下太平</div>
          )}
          {recentLogs.map(log => (
            <div key={log.id} style={{
              color: getWarLogColor(log, playerFactionName),
              fontSize: 11,
              marginBottom: 4,
              padding: '2px 0',
              borderBottom: '1px solid #ffffff08',
            }}>
              {log.text}
            </div>
          ))}
        </div>
        {/* 拉出標籤（在右，始終可見） */}
        <div
          onClick={() => setLogOpen(!logOpen)}
          style={{
            width: tabWidth,
            background: 'rgba(10,10,20,0.92)',
            border: '1px solid #c4a35a33',
            borderLeft: 'none',
            borderRadius: '0 6px 6px 0',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px 4px',
            writingMode: 'vertical-rl',
            color: '#c4a35a',
            fontSize: 13,
            fontWeight: 'bold',
            letterSpacing: '0.15em',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <span style={{ writingMode: 'horizontal-tb', fontSize: 11 }}>{logOpen ? '收' : '展'}</span>
          <span>天下大事</span>
        </div>
      </div>
    </>
  );
}

// ============ 國家資訊面板（已整合到 TopBar，此元件不再需要獨立顯示） ============
export function NationInfoPanel() {
  return null;
}
