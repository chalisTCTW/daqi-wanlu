import { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS } from '../../../../shared/gameData';

export function getWarLogColor(log: { type: string; text: string }, playerFactionName: string): string {
  if (log.type === 'war') {
    return log.text.includes(playerFactionName) || log.text.includes('我方') ? '#a8362a' : '#2b241b';
  }
  if (log.type === 'diplo' || log.type === 'diplomacy' || log.type === 'alliance' || log.type === 'peace' || log.type === 'passage') return '#2f4a7a';
  return '#5a4a36';
}

const LOG_FILTERS: { id: 'all' | 'war' | 'diplo' | 'domestic'; label: string; match: (type: string) => boolean }[] = [
  { id: 'all', label: '全部', match: () => true },
  { id: 'war', label: '戰事', match: (t) => t === 'war' },
  { id: 'diplo', label: '外交', match: (t) => ['diplo', 'diplomacy', 'alliance', 'peace', 'passage'].includes(t) },
  { id: 'domestic', label: '內政', match: (t) => ['info', 'build', 'policy', 'training'].includes(t) },
];

// ============ 左側拉出選單：政策進度 + 天下大事 ============
export function SidePanels() {
  const { state, dispatch } = useGame();
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<'log' | 'progress'>('log');
  const [filter, setFilter] = useState<'all' | 'war' | 'diplo' | 'domestic'>('all');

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

  const activeFilter = LOG_FILTERS.find((f) => f.id === filter) || LOG_FILTERS[0];
  const recentLogs = state.logs.filter(log => activeFilter.match(log.type)).slice(-40).reverse();
  const playerFactionName = state.playerFactionId ? (state.factions[state.playerFactionId]?.name || '我方') : '我方';
  return (
    <section className={`hud-plate hud-chronicle${collapsed ? ' is-collapsed' : ''}`} aria-label="天下大事與政策進度">
      <header className="hud-chronicle-head">
        <div role="tablist" aria-label="紀錄">
          <button type="button" role="tab" aria-selected={tab === 'log'} onClick={() => { setTab('log'); setCollapsed(false); }}>天下大事</button>
          <button type="button" role="tab" aria-selected={tab === 'progress'} onClick={() => { setTab('progress'); setCollapsed(false); }}>
            政策進度{projects.length > 0 ? `（${projects.length}）` : ''}
          </button>
        </div>
        <button type="button" className="hud-chronicle-toggle" aria-label={collapsed ? '展開紀錄' : '收合紀錄'} aria-expanded={!collapsed} onClick={() => setCollapsed((v) => !v)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={collapsed ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
        </button>
      </header>
      {!collapsed && tab === 'log' && (
        <>
          <div className="hud-chronicle-filters" role="group" aria-label="篩選">
            {LOG_FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
            ))}
          </div>
          <ol className="hud-chronicle-list">
            {recentLogs.length === 0 && <li className="is-empty">天下太平</li>}
            {recentLogs.map(log => (
              <li key={log.id} style={{ color: getWarLogColor(log, playerFactionName) }}>{log.text}</li>
            ))}
          </ol>
        </>
      )}
      {!collapsed && tab === 'progress' && (
        <ol className="hud-chronicle-list">
          {projects.length === 0 && <li className="is-empty">目前無進行中政策</li>}
          {projects.map((p, i) => (
            <li key={i} className="hud-progress">
              <div><span>{p.name}</span><span>{p.remaining}</span></div>
              <div className="hud-progress-bar"><div style={{ width: `${Math.max(0, Math.min(100, p.progress))}%` }} /></div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ============ 國家資訊面板（已整合到 TopBar，此元件不再需要獨立顯示） ============
export function NationInfoPanel() {
  return null;
}
