import React, { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { formatK } from '../../lib/utils';
import { GAME_CONSTANTS } from '../../../../shared/gameData';
import { CharacterCodexPanel } from './CharacterCodexPanel';

type MobileStrategicHudProps = {
  commandTargetId: string | null;
  onClearCommandTarget: () => void;
  interfaceScale?: number;
  onInterfaceScaleChange?: (scale: number) => void;
};

type DrawerName = 'status' | 'menu' | null;

const actionButtonStyle: React.CSSProperties = {
  minHeight: 44,
  borderRadius: 10,
  border: '1px solid rgba(225, 194, 122, 0.5)',
  background: 'linear-gradient(180deg, rgba(53, 49, 69, 0.96), rgba(28, 29, 44, 0.98))',
  color: '#f7e7bd',
  fontFamily: "'Noto Sans TC', sans-serif",
  fontSize: 14,
  fontWeight: 800,
  letterSpacing: '0.04em',
};

export function MobileStrategicHud({ commandTargetId, onClearCommandTarget, interfaceScale = 100, onInterfaceScaleChange = () => {} }: MobileStrategicHudProps) {
  const { state, dispatch } = useGame();
  const [drawer, setDrawer] = useState<DrawerName>(null);
  const [pendingCommand, setPendingCommand] = useState<'deploy' | 'attack' | 'supply' | null>(null);
  const [showCodex, setShowCodex] = useState(false);
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const selectedArmy = state.selectedArmyId ? state.armies[state.selectedArmyId] : null;
  const isPlayerArmy = Boolean(selectedArmy && selectedArmy.factionId === state.playerFactionId);
  const unitSummary = selectedArmy
    ? Object.entries(selectedArmy.unitComposition || {}).filter(([, amount]) => amount > 0).map(([unit, amount]) => `${unit}${formatK(amount)}`).join('／') || '編制未定'
    : '';
  const targetCity = commandTargetId ? state.cities[commandTargetId] : null;
  const targetFaction = targetCity ? state.factions[targetCity.factionId] : null;
  const friendlyTarget = Boolean(selectedArmy && targetCity && (
    targetCity.factionId === selectedArmy.factionId || state.factions[selectedArmy.factionId]?.allies.includes(targetCity.factionId)
  ));
  const hostileTarget = Boolean(selectedArmy && targetCity && state.factions[selectedArmy.factionId]?.atWarWith.includes(targetCity.factionId));
  const attackFoodCost = selectedArmy ? Math.ceil(selectedArmy.troops / 1000) * GAME_CONSTANTS.ATTACK_FOOD_PER_1000 : 0;
  const supplyAmount = selectedArmy && playerFaction
    ? Math.min(1000, Math.max(0, (selectedArmy.targetTroops || selectedArmy.troops) - selectedArmy.troops), playerFaction.troops)
    : 0;
  const recentLogs = state.logs.filter((log) => log.type === 'war' || log.type === 'diplo').slice(-5).reverse();
  const activeProjects = Object.values(state.battles).filter((battle) => battle.attackerFaction === state.playerFactionId && battle.status !== 'retreating').length
    + Object.values(state.activePolicies).filter((policy) => policy.factionId === state.playerFactionId).length;

  const closeArmyCommand = () => {
    onClearCommandTarget();
    dispatch({ type: 'SELECT_ARMY', armyId: null });
  };

  const issueArmyCommand = () => {
    if (!selectedArmy) return;
    if (pendingCommand === 'supply') {
      if (supplyAmount > 0) dispatch({ type: 'ASSIGN_TROOPS', armyId: selectedArmy.id, troops: supplyAmount });
      setPendingCommand(null);
      return;
    }
    if (!targetCity) return;
    if (friendlyTarget) {
      dispatch({ type: 'DEPLOY_ARMY', armyId: selectedArmy.id, cityId: targetCity.id });
      setPendingCommand(null);
      closeArmyCommand();
      return;
    }
    if (hostileTarget) {
      const startNode = selectedArmy.stationedAt || state.factions[selectedArmy.factionId]?.capital || targetCity.id;
      dispatch({
        type: 'ATTACK',
        targetNodeId: targetCity.id,
        troops: selectedArmy.troops,
        path: [startNode, targetCity.id],
        armyId: selectedArmy.id,
      });
      setPendingCommand(null);
      closeArmyCommand();
    }
  };

  return (
    <div className="mobile-strategic-layout" aria-label="行動戰略控制介面">
      <header className="mobile-hud-top">
        <button className="mobile-faction-chip" onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'court' })} aria-label="開啟都城">
          <span className="mobile-faction-seal" style={{ background: playerFaction?.color || '#6b7280' }}>{playerFaction?.name?.[0] || '國'}</span>
          <span>
            <strong>{playerFaction?.name || '未選政權'}</strong>
            <small>城 {playerFaction?.cities.length || 0}</small>
          </span>
        </button>
        <div className="mobile-resource-strip" aria-label="核心資源">
          <span>糧 <b>{formatK(Math.floor(playerFaction?.food || 0))}</b></span>
          <span>兵 <b>{formatK(Math.floor(playerFaction?.troops || 0))}</b></span>
          {state.phase === 'paused' && <span className="is-paused">已暫停</span>}
        </div>
        <button
          className="mobile-speed-button"
          onClick={() => { dispatch({ type: 'SET_GAME_SPEED', speed: state.gameSpeed === 3 ? 1 : 3 }); dispatch({ type: 'RESUME' }); }}
          aria-label={`切換倍速，目前 ${state.gameSpeed} 倍`}
        >
          {state.gameSpeed}×
        </button>
        <button className="mobile-pause-button" onClick={() => dispatch({ type: state.phase === 'paused' ? 'RESUME' : 'PAUSE' })}>
          {state.phase === 'paused' ? '續' : '停'}
        </button>
        <button className="mobile-codex-button" onClick={() => setShowCodex(true)} aria-label="開啟風雲史錄">秘</button>
      </header>

      {isPlayerArmy && selectedArmy && (
        <section className="mobile-army-command-bar" aria-label="戰場指揮列">
          <div className="mobile-command-summary">
            <span className="mobile-command-marker">軍</span>
            <div>
              <strong>{selectedArmy.name}</strong>
              <small>{formatK(selectedArmy.troops)} 兵 · {unitSummary} · 戰力 {selectedArmy.power} · {selectedArmy.stationedAt ? `駐 ${state.cities[selectedArmy.stationedAt]?.name || selectedArmy.stationedAt}` : '待命'}</small>
            </div>
            <button className="mobile-icon-close" onClick={closeArmyCommand} aria-label="取消選取部隊">×</button>
          </div>
          <div className="mobile-command-target">
            {targetCity ? (
              <span>目的地：<b style={{ color: targetFaction?.color || '#f7e7bd' }}>{targetCity.name}</b> · {friendlyTarget ? '可駐守' : hostileTarget ? '可出征' : '目前不可下令'}</span>
            ) : (
              <span>請於地圖點選城池，選擇目的地</span>
            )}
          </div>
          <div className="mobile-command-actions">
            <button style={actionButtonStyle} disabled={!targetCity || (!friendlyTarget && !hostileTarget) || selectedArmy.isMoving} onClick={() => setPendingCommand(hostileTarget ? 'attack' : 'deploy')}>
              {hostileTarget ? '出征' : friendlyTarget ? '移動' : '選擇目的地'}
            </button>
            <button style={actionButtonStyle} disabled={!friendlyTarget || selectedArmy.isMoving} onClick={() => setPendingCommand('deploy')}>
              駐守
            </button>
            <button style={{ ...actionButtonStyle, borderColor: selectedArmy.isMoving ? 'rgba(245, 132, 110, .7)' : 'rgba(120, 132, 158, .5)', color: selectedArmy.isMoving ? '#ffc3b5' : '#d5ddea' }} disabled={!selectedArmy.isMoving} onClick={() => selectedArmy.isMoving && dispatch({ type: 'CANCEL_MARCH', armyId: selectedArmy.id })}>
              撤退
            </button>
            <button style={actionButtonStyle} disabled={supplyAmount <= 0 || selectedArmy.isMoving} onClick={() => setPendingCommand('supply')}>
              {supplyAmount > 0 ? `補給 +${formatK(supplyAmount)}` : '補給已滿'}
            </button>
          </div>
        </section>
      )}

      {pendingCommand && selectedArmy && (targetCity || pendingCommand === 'supply') && (
        <div className="mobile-command-confirm-scrim" role="presentation">
          <section className="mobile-command-confirm-card" role="dialog" aria-modal="true" aria-labelledby="mobile-command-confirm-title">
            <small>第 3 步：確認命令</small>
            <h2 id="mobile-command-confirm-title">{pendingCommand === 'attack' ? '確認出征' : pendingCommand === 'supply' ? '確認補給' : '確認駐守'}</h2>
            <dl>
              <div><dt>部隊</dt><dd>{selectedArmy.name} · {formatK(selectedArmy.troops)} 兵 · 戰力 {selectedArmy.power}</dd></div>
              {pendingCommand !== 'supply' && targetCity && <div><dt>目的地</dt><dd>{targetCity.name} · {pendingCommand === 'attack' ? targetFaction?.name || '敵方城池' : '我方／同盟城池'}</dd></div>}
              <div><dt>{pendingCommand === 'attack' ? '糧草成本' : pendingCommand === 'supply' ? '補充兵力' : '行軍效果'}</dt><dd>{pendingCommand === 'attack' ? `${formatK(attackFoodCost)} 糧草（現有 ${formatK(playerFaction?.food || 0)}）` : pendingCommand === 'supply' ? `由預備兵補入 ${formatK(supplyAmount)} 人（現有預備兵 ${formatK(playerFaction?.troops || 0)}）。` : '部隊將依現有道路前往並駐守目標城池。'}</dd></div>
              <div><dt>後果</dt><dd>{pendingCommand === 'attack' ? '將建立行軍與攻城任務；若路線遇到第一座敵方城池，會先以該城為目標。' : pendingCommand === 'supply' ? '新補入兵馬的戰力視為 60，將依既有規則拉低整體戰力，需再由軍府訓練恢復。' : '原本的部署行軍會被新的駐守命令取代。'}</dd></div>
            </dl>
            <div className="mobile-command-confirm-actions">
              <button onClick={() => setPendingCommand(null)}>取消</button>
              <button disabled={(pendingCommand === 'attack' && (playerFaction?.food || 0) < attackFoodCost) || (pendingCommand === 'supply' && supplyAmount <= 0)} onClick={issueArmyCommand}>{pendingCommand === 'attack' ? '確認並出征' : pendingCommand === 'supply' ? '確認並補給' : '確認並駐守'}</button>
            </div>
          </section>
        </div>
      )}

      <nav className="mobile-hud-bottom" aria-label="行動戰略主選單">
        <button onClick={() => setDrawer(drawer === 'status' ? null : 'status')}>
          <span>局勢</span><small>{activeProjects ? `${activeProjects} 項` : '穩定'}</small>
        </button>
        <button onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'army' })}>
          <span>軍政</span><small>軍府</small>
        </button>
        <button className="mobile-capital-action" onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'court' })}>
          <span>都城</span><small>朝堂</small>
        </button>
        <button onClick={() => setDrawer(drawer === 'menu' ? null : 'menu')}>
          <span>更多</span><small>選單</small>
        </button>
      </nav>

      {drawer && (
        <div className="mobile-drawer-scrim" onClick={() => setDrawer(null)}>
          <section className="mobile-centered-drawer" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <small>{drawer === 'status' ? '天下大勢' : '行動入口'}</small>
                <h2>{drawer === 'status' ? '戰報與進度' : '治理與檔案'}</h2>
              </div>
              <button className="mobile-icon-close" onClick={() => setDrawer(null)} aria-label="關閉">×</button>
            </header>
            {drawer === 'status' ? (
              <div className="mobile-log-list">
                <p className="mobile-project-count">目前有 <b>{activeProjects}</b> 項軍政進度正在推進。</p>
                {recentLogs.length > 0 ? recentLogs.map((log) => <p key={log.id} className={log.type === 'war' ? 'is-war' : ''}>{log.text}</p>) : <p className="mobile-empty">天下太平，尚無戰報或外交來函。</p>}
              </div>
            ) : (
              <>
              <div className="mobile-menu-grid">
                <button style={actionButtonStyle} onClick={() => { dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'jifu' }); setDrawer(null); }}>稷府外交</button>
                <button style={actionButtonStyle} onClick={() => { dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'policy' }); setDrawer(null); }}>政策律令</button>
                <button style={actionButtonStyle} onClick={() => { dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'royal' }); setDrawer(null); }}>宗府</button>
                <button style={actionButtonStyle} onClick={() => { dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'bureau' }); setDrawer(null); }}>計府建設</button>
                <button style={actionButtonStyle} onClick={() => { setShowCodex(true); setDrawer(null); }}>風雲史錄</button>
              </div>
              <label className="mobile-ui-scale-control">
                <span>介面大小 <b>{interfaceScale}%</b></span>
                <input aria-label="調整行動介面大小" type="range" min="80" max="110" step="5" value={interfaceScale} onChange={(event) => onInterfaceScaleChange(Number(event.target.value))} />
                <small>縮小可讓控制列與彈窗保留更多空間；地圖縮放不受影響。</small>
              </label>
              </>
            )}
          </section>
        </div>
      )}

      {showCodex && <CharacterCodexPanel state={state} onClose={() => setShowCodex(false)} onSummonSpirit={(entryId) => dispatch({ type: 'SUMMON_CODEX_SPIRIT', entryId })} />}

      {state.pendingCodexNotification && (
        <div className="character-codex-notification mobile-codex-notification" role="alert">
          <span className="character-codex-notification-seal">秘</span>
          <div>
            <p>風雲史錄解鎖</p>
            <strong>{state.pendingCodexNotification.title}</strong>
            <span>{state.pendingCodexNotification.message}</span>
          </div>
          <button onClick={() => setShowCodex(true)}>閱覽</button>
          <button aria-label="確認圖鑑解鎖" onClick={() => dispatch({ type: 'DISMISS_CODEX_NOTIFICATION' })}>確認</button>
        </div>
      )}
    </div>
  );
}
