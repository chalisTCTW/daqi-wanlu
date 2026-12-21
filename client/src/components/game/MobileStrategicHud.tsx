import React, { useEffect, useState } from 'react';
import { supplyFoodCost } from '../../lib/siege';
import { useGame, canJoinAttack } from '../../contexts/GameContext';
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
  fontSize: 15,
};

export function MobileStrategicHud({ commandTargetId, onClearCommandTarget, interfaceScale = 100, onInterfaceScaleChange = () => {} }: MobileStrategicHudProps) {
  const { state, dispatch } = useGame();
  const [drawer, setDrawer] = useState<DrawerName>(null);
  const [pendingCommand, setPendingCommand] = useState<'deploy' | 'attack' | 'supply' | null>(null);
  const [showCodex, setShowCodex] = useState(false);
  const [supportIds, setSupportIds] = useState<string[]>([]);
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [confirmHome, setConfirmHome] = useState(false);
  useEffect(() => { setCabinetOpen(false); }, [state.selectedNodeId, state.selectedArmyId, drawer]);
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
  const [supplyMonths, setSupplyMonths] = useState(3);
  const joinableArmies = selectedArmy ? Object.values(state.armies).filter((a) => canJoinAttack(state, selectedArmy, a)) : [];
  const activeSupportIds = supportIds.filter((id) => joinableArmies.some((a) => a.id === id));
  const combinedTroops = (selectedArmy?.troops || 0) + activeSupportIds.reduce((sum, id) => sum + (state.armies[id]?.troops || 0), 0);
  const attackFoodCost = selectedArmy ? supplyFoodCost(combinedTroops, supplyMonths) : 0;
  const supplyAmount = selectedArmy && playerFaction
    ? Math.min(1000, Math.max(0, (selectedArmy.targetTroops || selectedArmy.troops) - selectedArmy.troops), playerFaction.troops)
    : 0;
  const recentLogs = state.logs.slice(-12).reverse();
  const latestLog = state.logs[state.logs.length - 1];
  const capitalTab = state.showCapitalPanel ? state.capitalPanelTab : null;
  const openCapital = (tab: 'court' | 'policy' | 'army' | 'academy' | 'jifu' | 'bureau' | 'royal') => {
    setCabinetOpen(false);
    dispatch({ type: 'OPEN_CAPITAL_PANEL', tab });
  };
  const cabinetTabs = [['army', '軍府'], ['academy', '學府'], ['jifu', '稷府'], ['bureau', '計府'], ['royal', '宗府']] as const;
  const cabinetActive = cabinetTabs.some(([id]) => id === capitalTab);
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
        supplyMonths,
        supportArmyIds: activeSupportIds,
      });
      setSupportIds([]);
      setPendingCommand(null);
      closeArmyCommand();
    }
  };

  return (
    <div className="mobile-strategic-layout" aria-label="行動戰略控制介面">
      <header className="mobile-hud-top">
        <button className="mobile-faction-chip" onClick={() => openCapital('court')} aria-label="開啟都城">
          <span className="mobile-faction-seal" style={{ background: playerFaction?.color || '#6b7280' }}>{playerFaction?.name?.[0] || '國'}</span>
          <span>
            <strong>{playerFaction?.name || '未選政權'}</strong>
            <small>城 {playerFaction?.cities.length || 0}</small>
          </span>
        </button>
        <div className="mobile-resource-strip" aria-label="核心資源">
          <span><i>糧</i><b>{formatK(Math.floor(playerFaction?.food || 0))}</b></span>
          <span><i>兵</i><b>{formatK(Math.floor(playerFaction?.troops || 0))}</b></span>
          {(playerFaction?.warWeariness || 0) >= 30 && <span className="mobile-weary"><i>厭戰</i><b>{Math.round(playerFaction?.warWeariness || 0)}</b></span>}
        </div>
        <div className="mobile-date" aria-label="時間">
          <b>{state.gameYear}年 {state.gameMonth}月</b>
          {state.phase === 'paused' && <small>已暫停</small>}
        </div>
        <button
          className="mobile-speed-button"
          onClick={() => { dispatch({ type: 'SET_GAME_SPEED', speed: state.gameSpeed === 3 ? 1 : 3 }); dispatch({ type: 'RESUME' }); }}
          aria-label={`切換倍速，目前 ${state.gameSpeed} 倍`}
        >
          {state.gameSpeed}×
        </button>
        <button className={`mobile-pause-button${state.phase === 'paused' ? ' is-paused' : ''}`} aria-label={state.phase === 'paused' ? '繼續推演' : '暫停推演'} onClick={() => dispatch({ type: state.phase === 'paused' ? 'RESUME' : 'PAUSE' })}>
          {state.phase === 'paused'
            ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
            : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>}
        </button>
        <button className="mobile-codex-button" onClick={() => setShowCodex(true)} aria-label="開啟風雲史錄">史錄{state.pendingCodexNotification && <span className="hud-dot" />}</button>
        <button className="mobile-system-button" onClick={() => setDrawer(drawer === 'menu' ? null : 'menu')} aria-label="系統（更多）">系統</button>
      </header>

      <nav className="mobile-rail" aria-label="都城機構">
        <button className={capitalTab === 'court' ? 'is-active' : undefined} onClick={() => openCapital('court')}>朝堂</button>
        <button className={capitalTab === 'policy' ? 'is-active' : undefined} onClick={() => openCapital('policy')}>政策</button>
        <button className={cabinetActive || cabinetOpen ? 'is-active' : undefined} aria-expanded={cabinetOpen} onClick={() => setCabinetOpen((open) => !open)}>內閣</button>
        {cabinetOpen && (
          <div className="mobile-rail-pop" role="menu" aria-label="內閣">
            {cabinetTabs.map(([id, label]) => (
              <button key={id} role="menuitem" className={capitalTab === id ? 'is-active' : undefined} onClick={() => openCapital(id)}>{label}</button>
            ))}
          </div>
        )}
      </nav>

      <button className="mobile-chronicle-line" onClick={() => setDrawer(drawer === 'status' ? null : 'status')} aria-label="天下大事">
        <span className="mobile-chronicle-tag">天下大事</span>
        <span className="mobile-chronicle-text">{latestLog ? latestLog.text : '天下太平'}</span>
        {activeProjects > 0 && <span className="mobile-chronicle-count">{activeProjects} 項進行中</span>}
      </button>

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
              <span>目的地：<b style={{ color: targetFaction?.color || '#2b241b' }}>{targetCity.name}</b> · {friendlyTarget ? '可駐守' : hostileTarget ? '可出征' : '目前不可下令'}</span>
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
            <button style={{ ...actionButtonStyle, color: selectedArmy.isMoving ? '#a8362a' : undefined }} disabled={!selectedArmy.isMoving || Boolean(selectedArmy.attachedTo)} onClick={() => selectedArmy.isMoving && dispatch({ type: 'CANCEL_MARCH', armyId: selectedArmy.id })}>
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
              {pendingCommand === 'attack' && joinableArmies.length > 0 && (
                <div>
                  <dt>合兵</dt>
                  <dd className="mobile-join-list">
                    {joinableArmies.map((a) => (
                      <label key={a.id}>
                        <input type="checkbox" checked={activeSupportIds.includes(a.id)} onChange={(e) => setSupportIds((ids) => e.target.checked ? [...ids, a.id] : ids.filter((id) => id !== a.id))} />
                        {a.name} · {formatK(a.troops)} 兵
                      </label>
                    ))}
                    {activeSupportIds.length > 0 && <small>合計 {formatK(combinedTroops)} 兵，由{selectedArmy.name}主將統領</small>}
                  </dd>
                </div>
              )}
              {pendingCommand === 'attack' && (
                <div>
                  <dt>隨軍糧草</dt>
                  <dd className="mobile-supply-stepper">
                    <button aria-label="減少隨軍糧草" onClick={() => setSupplyMonths((m) => Math.max(1, m - 1))}>−</button>
                    <b>{supplyMonths} 個月</b>
                    <button aria-label="增加隨軍糧草" onClick={() => setSupplyMonths((m) => Math.min(12, m + 1))}>＋</button>
                  </dd>
                </div>
              )}
              <div><dt>後果</dt><dd>{pendingCommand === 'attack' ? '抵達後可選圍城或強攻；路上的敵方關隘須先攻破。糧盡則士氣崩落、兵卒逃散。' : pendingCommand === 'supply' ? '新補入兵馬的戰力視為 60，將依既有規則拉低整體戰力，需再由軍府訓練恢復。' : '原本的部署行軍會被新的駐守命令取代。'}</dd></div>
            </dl>
            <div className="mobile-command-confirm-actions">
              <button onClick={() => setPendingCommand(null)}>取消</button>
              <button disabled={(pendingCommand === 'attack' && (playerFaction?.food || 0) < attackFoodCost) || (pendingCommand === 'supply' && supplyAmount <= 0)} onClick={issueArmyCommand}>{pendingCommand === 'attack' ? '確認並出征' : pendingCommand === 'supply' ? '確認並補給' : '確認並駐守'}</button>
            </div>
          </section>
        </div>
      )}

      {drawer && (
        <div className="mobile-drawer-scrim" onClick={() => setDrawer(null)}>
          <section className="mobile-centered-drawer" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <small>{drawer === 'status' ? '天下大事' : '系統'}</small>
                <h2>{drawer === 'status' ? '戰報與進度' : '介面與史錄'}</h2>
              </div>
              <button className="mobile-icon-close" onClick={() => setDrawer(null)} aria-label="關閉">×</button>
            </header>
            {drawer === 'status' ? (
              <div className="mobile-log-list">
                <p className="mobile-project-count">目前有 <b>{activeProjects}</b> 項軍政進度正在推進。</p>
                {recentLogs.length > 0 ? recentLogs.map((log) => <p key={log.id} className={log.type === 'war' ? 'is-war' : log.type === 'diplo' ? 'is-diplo' : ''}>{log.text}</p>) : <p className="mobile-empty">天下太平，尚無戰報或外交來函。</p>}
              </div>
            ) : (
              <>
              <div className="mobile-menu-grid">
                <button onClick={() => { setShowCodex(true); setDrawer(null); }}>風雲史錄</button>
                <button onClick={() => setConfirmHome(true)}>返回首頁</button>
              </div>
              {confirmHome && (
                <div className="mobile-home-confirm" role="alertdialog" aria-label="確認返回首頁">
                  <p>確定返回首頁？未保存的進度將遺失。</p>
                  <div>
                    <button onClick={() => setConfirmHome(false)}>取消</button>
                    <button className="is-danger" onClick={() => { setConfirmHome(false); setDrawer(null); dispatch({ type: 'RETURN_TO_MENU' }); }}>返回首頁</button>
                  </div>
                </div>
              )}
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
          <button aria-label="確認圖鑑解鎖" onClick={() => dispatch({ type: "DISMISS_CODEX_NOTIFICATION" })}>知悉</button>
        </div>
      )}
    </div>
  );
}
