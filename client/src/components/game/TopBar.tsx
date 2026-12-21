import { useGame } from '../../contexts/GameContext';
import { wearinessLevel } from '../../lib/economy';
import { mapColorFor, sealTextColor } from './MapLayers';
import { GAME_CONSTANTS, getEraConfig } from '../../../../shared/gameData';
import {
  formatK,
  serializeLatestGameSnapshot,
} from '../../lib/utils';
import {
  clearPendingSaveLoad,
  LOAD_FAILURE_MESSAGE,
  markPendingSaveLoad,
  parseLoadableGameSnapshot,
} from '../../lib/saveLoadGuard';
import { createOfflineBackup, deleteOfflineGame, listOfflineSaves, loadOfflineGame, restoreOfflineBackup, saveOfflineGame, type OfflineBackup, type OfflineSaveRecord } from '../../lib/offlineStorage';
import { CharacterCodexPanel } from './CharacterCodexPanel';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

type CapitalTabId = 'court' | 'army' | 'academy' | 'bureau' | 'jifu' | 'policy' | 'royal';
const CAPITAL_TAB_GROUPS: { label: string; tabs: { id: CapitalTabId; label: string }[] }[] = [
  { label: '朝堂', tabs: [{ id: 'court', label: '朝堂' }] },
  { label: '政策律令', tabs: [{ id: 'policy', label: '政策' }] },
  { label: '內閣', tabs: [{ id: 'army', label: '軍府' }, { id: 'academy', label: '學府' }, { id: 'jifu', label: '稷府' }, { id: 'bureau', label: '計府' }, { id: 'royal', label: '宗府' }] },
];
const TUTORIAL_TAB: Record<string, CapitalTabId> = { development: 'bureau', minister: 'court', army: 'army', policy: 'policy', diplomacy: 'jifu' };
const UI_SCALE_STEPS = [80, 90, 100, 110, 125, 150];

export interface TopBarProps { uiScale?: number; onUiScaleChange?: (value: number) => void }

export function TopBar(props: TopBarProps) {
  const { state } = useGame();
  if (!state.playerFactionId || !state.factions[state.playerFactionId]) return null;
  return <TopBarInner {...props} />;
}

function TopBarInner({ uiScale = 100, onUiScaleChange }: TopBarProps) {
  const { state, dispatch } = useGame();
  const latestStateRef = useRef(state);
  // 所有自動存檔串列化執行，確保較舊快照不會在較新的事件檢查點之後才寫入。
  const autoSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const [showFileDialog, setShowFileDialog] = useState(false);
  const [fileDialogTab, setFileDialogTab] = useState<'save' | 'load'>('save');
  const [saveName, setSaveName] = useState('');
  const [offlineSaves, setOfflineSaves] = useState<OfflineSaveRecord[]>(() => listOfflineSaves());
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [pendingBackupImport, setPendingBackupImport] = useState<OfflineBackup | null>(null);
  const backupImportRef = useRef<HTMLInputElement | null>(null);
  const [systemOpen, setSystemOpen] = useState(false);
  const [showCodex, setShowCodex] = useState(false);

  if (!playerFaction) return null;

  const displayedSaves = offlineSaves;
  const refreshSaves = () => setOfflineSaves(listOfflineSaves());

  const handleExportOfflineBackup = () => {
    const backup = createOfflineBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `大祁萬年錄-離線備份-${new Date(backup.exportedAt).toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setSaveSuccess('本機備份已匯出。請妥善保存在其他裝置或受保護位置。');
  };

  const handleSelectOfflineBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const value = JSON.parse(await file.text()) as OfflineBackup;
      if (value.format !== 'daqi-offline-backup' || value.version !== 1 || !Array.isArray(value.saves)) {
        throw new Error('此檔案不是相容的離線備份。');
      }
      setPendingBackupImport(value);
      setSaveError('');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '備份檔無法讀取。');
    }
  };

  const confirmOfflineBackupImport = () => {
    if (!pendingBackupImport) return;
    const result = restoreOfflineBackup(pendingBackupImport);
    setPendingBackupImport(null);
    if (!result.ok) {
      setSaveError(result.error || '本機備份無法還原。');
      return;
    }
    refreshSaves();
    setSaveSuccess(`已還原 ${result.importedSaves} 份本機存檔與玩家進度。`);
  };

  const factionConfig = playerFaction ? getEraConfig(state.era).factions[playerFaction.id] : null;
  const shortName = factionConfig?.shortName || playerFaction.name[0];

  // 計算國家穩定度
  const playerCities = playerFaction.cities.map(id => state.cities[id]).filter(c => c);
  const avgStability = playerCities.length > 0
    ? Math.round(playerCities.reduce((sum, c) => sum + (c.stability ?? 100), 0) / playerCities.length)
    : 100;
  const totalPopulation = playerCities.reduce((sum, c) => sum + Math.floor(c.population || 0), 0);
  const totalArmyTroops = Object.values(state.armies)
    .filter(a => a.factionId === state.playerFactionId)
    .reduce((sum, a) => sum + Math.floor(a.troops || 0), 0);
  const reserveTroops = Math.floor(playerFaction.troops || 0);
  const monarchName = factionConfig?.ruler || '未知';

  const handleSave = async () => {
    if (!saveName.trim()) return;
    setSaveError('');
    setSaveSuccess('');
    try {
      const gameData = JSON.stringify(state);
      const saved = saveOfflineGame({
        saveName: saveName.trim(),
        era: state.era,
        factionId: state.playerFactionId || '',
        gameData,
        isAutoSave: false,
      });
      if (!saved) throw new Error('裝置儲存空間不足或無法寫入本機存檔。');
      setSaveSuccess(`已保存至本機！${saved.saveName}`);
      setSaveName('');
      refreshSaves();
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (e: any) {
      setSaveError(e.message || '存檔失敗');
    }
  };

  const handleLoadSave = async (saveId: string | number) => {
    setSaveError('');
    setSaveSuccess('');
    try {
      const save = loadOfflineGame(String(saveId));
      if (!save || !save.gameData) {
        setSaveError(LOAD_FAILURE_MESSAGE);
        return;
      }
      const gameState = parseLoadableGameSnapshot(save.gameData);
      markPendingSaveLoad();
      dispatch({ type: 'LOAD_GAME', savedState: gameState as any });
      setShowFileDialog(false);
      setSaveSuccess('讀檔成功！');
    } catch (e: any) {
      clearPendingSaveLoad();
      setSaveError(LOAD_FAILURE_MESSAGE);
    }
  };

  const handleDeleteSave = async (saveId: string | number) => {
    try {
      if (!deleteOfflineGame(String(saveId))) throw new Error('本機存檔不存在或無法刪除。');
      refreshSaves();
    } catch (e: any) {
      setSaveError(e.message || '刪除失敗');
    }
  };

  const lastPersistedCheckpointIdRef = useRef<string | null>(null);
  // 阻塞通知顯示即保存其完整戰局；相同檢查點重新渲染時不得重複寫入。
  useEffect(() => {
    const checkpoint = state.pendingEventCheckpoint;
    if (!checkpoint || lastPersistedCheckpointIdRef.current === checkpoint.id) return;
    const checkpointState = state;
    const gameData = serializeLatestGameSnapshot(checkpointState);
    autoSaveQueueRef.current = autoSaveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const payload = {
          era: checkpointState.era,
          factionId: checkpointState.playerFactionId || '',
          gameData,
        };
        if (!saveOfflineGame({ ...payload, saveName: '自動存檔', isAutoSave: true })) {
          console.error('本機事件檢查點自動保存失敗');
          return;
        }
        lastPersistedCheckpointIdRef.current = checkpoint.id;
      })
      .then(() => undefined)
      .catch(() => undefined);
  }, [state.pendingEventCheckpoint?.id]);

  // 每10分鐘自動存檔
  useEffect(() => {
    if (state.phase !== 'playing') return;
    const interval = setInterval(() => {
      const latestState = latestStateRef.current;
      const gameData = serializeLatestGameSnapshot(latestState);
      autoSaveQueueRef.current = autoSaveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const payload = {
            era: latestState.era,
            factionId: latestState.playerFactionId || '',
            gameData,
          };
          if (!saveOfflineGame({ ...payload, saveName: '自動存檔', isAutoSave: true })) {
            throw new Error('本機定時自動存檔無法寫入。');
          }
        })
        .then(() => undefined)
        .catch(() => undefined);
    }, 10 * 60 * 1000); // 10分鐘
    return () => clearInterval(interval);
  }, [state.phase]);

  const eraConfig = getEraConfig(state.era);
  const capitalName = playerFaction.capital ? state.cities[playerFaction.capital]?.name : undefined;
  const warNames = playerFaction.atWarWith.map(id => state.factions[id]?.name).filter(Boolean);
  const allyNames = playerFaction.allies.map(id => state.factions[id]?.name).filter(Boolean);
  const situation = warNames.length > 0 ? `交戰：${warNames.join('、')}` : allyNames.length > 0 ? `同盟：${allyNames.join('、')}` : '天下太平';
  const nationalPower = Math.round(playerFaction.nationalPower || 0);

  return (
    <>
      <div className="hud-top-left">
        <button
          type="button"
          className="hud-plate hud-nation"
          aria-label={`${playerFaction.name}，開啟朝堂`}
          onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'court' })}
        >
          <span className="hud-seal" style={{ background: mapColorFor(playerFaction.id, playerFaction.color), color: sealTextColor(playerFaction.id) }}>{shortName}</span>
          <span className="hud-nation-text">
            <strong>{playerFaction.name}</strong>
            <small>君主 {monarchName}{capitalName ? ` · 都 ${capitalName}` : ''}</small>
          </span>
        </button>
        <div className="hud-plate hud-stats" aria-label="國勢">
          <div className="hud-stat"><span>糧草</span><strong>{formatK(Math.floor(playerFaction.food))}</strong></div>
          <div className="hud-stat"><span>人口</span><strong>{formatK(totalPopulation)}</strong></div>
          <div className="hud-stat"><span>中央軍／預備兵</span><strong>{formatK(totalArmyTroops)} / {formatK(reserveTroops)}</strong></div>
          <div className="hud-stat"><span>穩定度</span><strong style={{ color: avgStability >= 70 ? undefined : avgStability >= 40 ? '#9a6a12' : '#a8362a' }}>{avgStability}%</strong></div>
          <div className="hud-stat" title="長期或過度用兵累積；30 起逃兵，60 起人口成長減半、穩定度下降，85 起人口衰減">
            <span>厭戰</span>
            <strong style={{ color: (playerFaction.warWeariness || 0) >= 60 ? '#a8362a' : (playerFaction.warWeariness || 0) >= 30 ? '#9a6a12' : undefined }}>{Math.round(playerFaction.warWeariness || 0)}·{wearinessLevel(playerFaction.warWeariness)}</strong>
          </div>
          <div className="hud-stat"><span>城池</span><strong>{playerFaction.cities.length}</strong></div>
          <div className="hud-stat"><span>國力</span><strong>{nationalPower}</strong></div>
        </div>
      </div>

      <div className="hud-top-right">
        <div className="hud-plate hud-date">
          <strong>{state.gameYear}年 {state.gameMonth}月</strong>
          <small>{eraConfig.name} · {situation}</small>
        </div>
        <div className="hud-system">
          <button type="button" className="hud-system-button" aria-haspopup="menu" aria-expanded={systemOpen} onClick={() => setSystemOpen((v) => !v)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            系統
          </button>
          {systemOpen && (
            <div className="hud-plate hud-menu" role="menu" aria-label="系統選單">
              <button type="button" role="menuitem" onClick={() => { setSystemOpen(false); setShowFileDialog(true); setFileDialogTab('save'); }}>管理檔案</button>
              {onUiScaleChange && (
                <label className="hud-menu-row">
                  <span>介面大小</span>
                  <select aria-label="介面大小" value={uiScale} onChange={(e) => onUiScaleChange(Number(e.target.value))}>
                    {UI_SCALE_STEPS.map((step) => <option key={step} value={step}>{step}%</option>)}
                  </select>
                </label>
              )}
              <button type="button" role="menuitem" onClick={() => { setSystemOpen(false); if (confirm('確定返回首頁？未保存的進度將遺失')) { dispatch({ type: 'RETURN_TO_MENU' }); } }}>返回首頁</button>
            </div>
          )}
        </div>
      </div>

      <nav className="hud-rail" aria-label="國政">
        {CAPITAL_TAB_GROUPS.map((group, gi) => (
          <div key={group.label} className="hud-rail-group" role="group" aria-label={group.label}>
            {gi === 2 && <span className="hud-rail-label" aria-hidden="true">內閣</span>}
            {group.tabs.map((tab) => {
              const active = Boolean(state.showCapitalPanel) && state.capitalPanelTab === tab.id;
              const tutorialStep = state.activeTutorial ? (state.tutorialProgress?.[state.activeTutorial] || 0) : -1;
              const isTutorialTarget = tutorialStep === 0 && !state.showCapitalPanel && TUTORIAL_TAB[state.activeTutorial || ''] === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={[active ? 'is-active' : '', isTutorialTarget ? 'tutorial-highlight' : ''].filter(Boolean).join(' ') || undefined}
                  data-tutorial-target={isTutorialTarget ? tab.id : undefined}
                  aria-pressed={active}
                  onClick={() => dispatch(active ? { type: 'CLOSE_CAPITAL_PANEL' } : { type: 'OPEN_CAPITAL_PANEL', tab: tab.id })}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ))}
        <span className="hud-rail-rule" aria-hidden="true" />
        <button type="button" className="codex-entry-button" aria-label={state.pendingCodexNotification ? '風雲史錄，有新收錄' : '風雲史錄'} onClick={() => setShowCodex(true)}>
          史錄
          {state.pendingCodexNotification && <span className="hud-dot" aria-hidden="true" />}
        </button>
      </nav>

      {showCodex && <CharacterCodexPanel state={state} onClose={() => setShowCodex(false)} onSummonSpirit={(entryId) => dispatch({ type: 'SUMMON_CODEX_SPIRIT', entryId })} />}

      {state.pendingCodexNotification && (
        <div className="hud-plate hud-toast" role="status">
          <span className="hud-toast-tag">史錄</span>
          <span><strong>{state.pendingCodexNotification.title}</strong>　{state.pendingCodexNotification.message}</span>
          <button type="button" onClick={() => setShowCodex(true)}>閱覽</button>
          <button type="button" aria-label="確認圖鑑解鎖" onClick={() => dispatch({ type: 'DISMISS_CODEX_NOTIFICATION' })}>知悉</button>
        </div>
      )}

      {/* File Management dialog */}
      {showFileDialog && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100dvh',
            background: 'rgba(43,36,27,0.21)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2147483647,
            backdropFilter: 'blur(4px)',
            overflowY: 'auto',
            padding: 'max(20px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom))',
            boxSizing: 'border-box',
          }}
          onClick={() => { setShowFileDialog(false); setSaveError(''); setSaveSuccess(''); }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(460px, calc(100vw - 40px))',
              maxHeight: 'calc(100dvh - 40px)',
              overflow: 'auto',
              background: '#f2e8cf',
              border: '1px solid rgba(138,106,68,0.45)',
              borderRadius: 8,
              padding: 24,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            <h3 className="text-3d" style={{ color: '#7a5216', fontSize: 19, marginBottom: 16, textAlign: 'center' }}>管理檔案</h3>

            {/* Tab buttons */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                onClick={() => setFileDialogTab('save')}
                className="ancient-btn"
                style={{
                  flex: 1,
                  padding: '8px',
                  color: fileDialogTab === 'save' ? '#7a5216' : '#5a4a36',
                  fontSize: 15,
                  fontWeight: fileDialogTab === 'save' ? 'bold' : 'normal',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  background: fileDialogTab === 'save' ? '#e3cf9c' : undefined,
                }}
              >
                存檔
              </button>
              <button
                onClick={() => { setFileDialogTab('load'); refreshSaves(); }}
                className="ancient-btn"
                style={{
                  flex: 1,
                  padding: '8px',
                  color: fileDialogTab === 'load' ? '#7a5216' : '#5a4a36',
                  fontSize: 15,
                  fontWeight: fileDialogTab === 'load' ? 'bold' : 'normal',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  background: fileDialogTab === 'load' ? '#e3cf9c' : undefined,
                }}
              >
                讀檔
              </button>
            </div>

            {saveError && (
              <div style={{ color: '#a8362a', fontSize: 14, textAlign: 'center', marginBottom: 12, padding: '8px', background: '#f0d9cf', borderRadius: 4 }}>
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div style={{ color: '#2f4a7a', fontSize: 14, textAlign: 'center', marginBottom: 12, padding: '8px', background: '#d9e2e6', borderRadius: 4 }}>
                {saveSuccess}
              </div>
            )}
            {(
              <section style={{ marginBottom: 16, padding: 12, border: '1px solid rgba(138,106,68,0.45)', borderRadius: 6, background: '#e3cf9c' }}>
                <strong style={{ display: 'block', color: '#7a5216', fontSize: 15, marginBottom: 5 }}>離線備份</strong>
                <p style={{ color: '#7a5216', fontSize: 13, lineHeight: 1.55, margin: '0 0 10px' }}>備份包含本機玩家、風雲史錄、靈蘊與所有存檔；換機前請先匯出。</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#7a5216', fontSize: 14 }} onClick={handleExportOfflineBackup}>匯出備份</button>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#7a5216', fontSize: 14 }} onClick={() => backupImportRef.current?.click()}>選擇備份</button>
                  <input ref={backupImportRef} type="file" accept="application/json,.json" onChange={handleSelectOfflineBackup} style={{ display: 'none' }} />
                </div>
              </section>
            )}
            {pendingBackupImport && (
              <section style={{ marginBottom: 16, padding: 12, border: '1px solid #8a6a44', borderRadius: 6, background: '#e3cf9c' }} role="alert">
                <strong style={{ display: 'block', color: '#7a5216', fontSize: 15, marginBottom: 5 }}>確認還原本機備份</strong>
                <p style={{ color: '#7a5216', fontSize: 13, lineHeight: 1.55, margin: '0 0 10px' }}>此備份含 {pendingBackupImport.saves.length} 份存檔。確認後會取代目前裝置的存檔與圖鑑／靈蘊進度，無法復原。</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#5a4a36', fontSize: 14 }} onClick={() => setPendingBackupImport(null)}>取消</button>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#7a5216', fontSize: 14 }} onClick={confirmOfflineBackupImport}>確認還原</button>
                </div>
              </section>
            )}

            {/* Save tab */}
            {fileDialogTab === 'save' && (
              <div>
                <input
                  type="text"
                  placeholder="存檔名稱"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: '#f2e8cf',
                    border: '1px solid rgba(138,106,68,0.45)',
                    borderRadius: 4,
                    color: '#7a5216',
                    fontSize: 15,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    outline: 'none',
                    marginBottom: 12,
                    boxSizing: 'border-box',
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
                />
                <button
                  onClick={handleSave}
                  disabled={!saveName.trim()}
                  className="ancient-btn"
                  style={{
                    width: '100%',
                    padding: '10px',
                    color: '#7a5216',
                    fontSize: 15,
                    fontWeight: 'bold',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    marginBottom: 16,
                  }}
                >
                  保存至本機
                </button>
                <div style={{ borderTop: '1px solid rgba(138,106,68,0.45)', paddingTop: 12 }}>
                  <div style={{ color: '#5a4a36', fontSize: 13, marginBottom: 8 }}>現有存檔（點擊可讀取）：</div>
                  {displayedSaves.length === 0 && (
                    <div style={{ color: '#5a4a36', fontSize: 13 }}>暫無存檔</div>
                  )}
                  {displayedSaves.map((save: any) => (
                    <div key={save.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '8px 12px', background: 'rgba(43,36,27,0.18)', borderRadius: 4,
                      marginBottom: 6, border: '1px solid rgba(138,106,68,0.45)',
                    }}>
                      <div
                        style={{ cursor: 'pointer', flex: 1 }}
                        onClick={() => handleLoadSave(save.id)}
                      >
                        <div style={{ fontSize: 14, color: '#7a5216' }}>
                          {save.saveName}
                          {save.isAutoSave && <span style={{ fontSize: 11, color: '#5a4a36', marginLeft: 6 }}>（自動）</span>}
                        </div>
                        <div style={{ fontSize: 11, color: '#7d6c55' }}>{new Date(save.updatedAt).toLocaleString()}</div>
                      </div>
                      <button
                        onClick={() => handleDeleteSave(save.id)}
                        className="ancient-btn"
                        style={{ padding: '4px 10px', color: '#a8362a', fontSize: 12, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
                      >
                        刪除
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Load tab */}
            {fileDialogTab === 'load' && (
              <div>
                {displayedSaves.length === 0 && (
                  <div style={{ color: '#5a4a36', textAlign: 'center' }}>暫無存檔</div>
                )}
                {displayedSaves.map((save: any) => (
                  <div
                    key={save.id}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      background: '#f2e8cf',
                      border: '1px solid rgba(138,106,68,0.45)',
                      borderRadius: 6,
                      padding: '12px 16px',
                      marginBottom: 8,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    <div
                      style={{ cursor: 'pointer', flex: 1 }}
                      onClick={() => handleLoadSave(save.id)}
                    >
                      <div style={{ fontSize: 16, color: '#7a5216' }}>
                        {save.saveName}
                        {save.isAutoSave && <span style={{ fontSize: 11, color: '#5a4a36', marginLeft: 6 }}>（自動）</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#5a4a36', marginTop: 2 }}>
                        {save.era} · {getEraConfig(save.era).factions[save.factionId]?.name || save.factionId}
                      </div>
                      <div style={{ fontSize: 11, color: '#7d6c55', marginTop: 2 }}>
                        {new Date(save.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteSave(save.id)}
                      className="ancient-btn"
                      style={{ padding: '4px 10px', color: '#a8362a', fontSize: 12, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
                    >
                      刪除
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Close button */}
            <button
              onClick={() => { setShowFileDialog(false); setSaveError(''); setSaveSuccess(''); }}
              className="ancient-btn"
              style={{
                width: '100%',
                padding: '10px',
                color: '#5a4a36',
                fontSize: 15,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                marginTop: 12,
              }}
            >
              關閉
            </button>
          </div>
        </div>
      , document.body)}
    </>
  );
}
