import { useGame } from '../../contexts/GameContext';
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
import { OFFLINE_BUILD, createOfflineBackup, deleteOfflineGame, listOfflineSaves, loadOfflineGame, restoreOfflineBackup, saveOfflineGame, type OfflineBackup, type OfflineSaveRecord } from '../../lib/offlineStorage';
import { trpc } from '../../lib/trpc';
import { CharacterCodexPanel } from './CharacterCodexPanel';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// ============ 單色簡約線條 SVG 圖示 ============
const IconGrain = () => (
  <span className="line-icon" style={{ color: '#d4a85a' }}>
    <svg viewBox="0 0 24 24"><path d="M12 2v20M12 6c-2 0-4 1-4 3M12 6c2 0 4 1 4 3M12 10c-2 0-4 1-4 3M12 10c2 0 4 1 4 3M12 14c-2 0-4 1-4 3M12 14c2 0 4 1 4 3" /></svg>
  </span>
);
const IconShield = () => (
  <span className="line-icon" style={{ color: '#c4c4d4' }}>
    <svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z" /></svg>
  </span>
);
const IconPeople = () => (
  <span className="line-icon" style={{ color: '#a0d4a0' }}>
    <svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M3 20c0-3 2-5 5-5s5 2 5 5M13 20c0-3 2-5 3-5s5 2 5 5" /></svg>
  </span>
);
const IconHeart = () => (
  <span className="line-icon" style={{ color: '#e88080' }}>
    <svg viewBox="0 0 24 24"><path d="M12 21C8 17 3 13 3 8.5 3 6 5 4 7.5 4c1.8 0 3.2 1 4.5 2.5C13.3 5 14.7 4 16.5 4 19 4 21 6 21 8.5c0 4.5-5 8.5-9 12.5z" /></svg>
  </span>
);

export function TopBar() {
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
  const saveMutation = trpc.saves.save.useMutation();
  const autoSaveMutation = trpc.saves.autoSave.useMutation();
  const deleteMutation = trpc.saves.delete.useMutation();
  const loadMutation = trpc.saves.load.useMutation();
  const savesQuery = trpc.saves.list.useQuery(undefined, { refetchOnMount: true, staleTime: 0, retry: 1, enabled: !OFFLINE_BUILD });
  const [offlineSaves, setOfflineSaves] = useState<OfflineSaveRecord[]>(() => OFFLINE_BUILD ? listOfflineSaves() : []);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [pendingBackupImport, setPendingBackupImport] = useState<OfflineBackup | null>(null);
  const backupImportRef = useRef<HTMLInputElement | null>(null);
  const [infoExpanded, setInfoExpanded] = useState(true);
  const [showCodex, setShowCodex] = useState(false);

  if (!playerFaction) return null;

  const displayedSaves = OFFLINE_BUILD ? offlineSaves : (savesQuery.data || []);
  const savesLoading = OFFLINE_BUILD ? false : savesQuery.isLoading;
  const savesError = OFFLINE_BUILD ? false : savesQuery.isError;
  const refreshSaves = () => {
    if (OFFLINE_BUILD) setOfflineSaves(listOfflineSaves());
    else void savesQuery.refetch();
  };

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
      if (OFFLINE_BUILD) {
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
        return;
      }
      const result = await saveMutation.mutateAsync({
        saveName: saveName.trim(),
        era: state.era,
        factionId: state.playerFactionId || '',
        gameData,
        isAutoSave: false,
      });
      setSaveSuccess(`存檔成功！${result.saveName}`);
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
      const save = OFFLINE_BUILD
        ? loadOfflineGame(String(saveId))
        : await loadMutation.mutateAsync({ id: Number(saveId) });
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
      if (OFFLINE_BUILD) {
        if (!deleteOfflineGame(String(saveId))) throw new Error('本機存檔不存在或無法刪除。');
      } else {
        await deleteMutation.mutateAsync({ id: Number(saveId) });
      }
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
        let lastError: unknown;
        if (OFFLINE_BUILD) {
          if (!saveOfflineGame({ ...payload, saveName: '自動存檔', isAutoSave: true })) {
            console.error('本機事件檢查點自動保存失敗');
            return;
          }
          lastPersistedCheckpointIdRef.current = checkpoint.id;
          return;
        }
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await autoSaveMutation.mutateAsync(payload);
            lastPersistedCheckpointIdRef.current = checkpoint.id;
            return;
          } catch (error) {
            lastError = error;
          }
        }
        console.error('阻塞事件檢查點自動保存失敗', lastError);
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
          if (OFFLINE_BUILD) {
            if (!saveOfflineGame({ ...payload, saveName: '自動存檔', isAutoSave: true })) {
              throw new Error('本機定時自動存檔無法寫入。');
            }
            return;
          }
          await autoSaveMutation.mutateAsync(payload);
        })
        .then(() => undefined)
        .catch(() => undefined);
    }, 10 * 60 * 1000); // 10分鐘
    return () => clearInterval(interval);
  }, [state.phase]);

  return (
    <div
      style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 56,
        background: 'linear-gradient(180deg, rgba(65,55,42,0.92) 0%, rgba(65,55,42,0.82) 100%)',
        borderBottom: '1px solid #c4a35a66',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        zIndex: 100,
        backdropFilter: 'blur(8px)',
        fontFamily: "'EduLishu', 'Noto Serif TC', 'STKaiti', serif",
      }}
    >
      {/* Left: Faction info (expandable) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: playerFaction.color,
            border: '2px solid #c4a35a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            color: 'white',
            fontWeight: 'bold',
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            boxShadow: '0 0 8px ' + playerFaction.color + '44',
            textShadow: '0 1px 2px rgba(0,0,0,0.8)',
            flexShrink: 0,
          }}
        >
          {shortName}
        </div>
        <div
          onClick={() => setInfoExpanded(!infoExpanded)}
          style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}
        >
          <div className="text-3d" style={{ color: '#ffffff', fontSize: 15, fontWeight: 'bold', textShadow: '0 0 3px rgba(0,0,0,0.6)' }}>
            {playerFaction.name} {infoExpanded ? '▼' : '▲'}
          </div>
          <div style={{ color: '#8a8070', fontSize: 12 }}>
            城池 {playerFaction.cities.length} 座
          </div>
        </div>
        {infoExpanded && (
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginLeft: 8, padding: '4px 14px', background: 'rgba(30,28,22,0.6)', borderRadius: 6, border: '1px solid #c4a35a22' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="line-icon" style={{ color: '#e8d5b7', width: 16, height: 16 }}>
                <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M8 14c0 4 4 8 4 8s4-4 4-8" /></svg>
              </span>
              <div>
                <div className="text-3d" style={{ color: '#e8d5b7', fontSize: 13, fontWeight: 'bold' }}>{monarchName}</div>
                <div style={{ color: '#5a5040', fontSize: 10 }}>君主</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IconPeople />
              <div>
                <div className="text-3d num-rounded" style={{ color: '#a0d4a0', fontSize: 13, fontWeight: 'bold' }}>{formatK(totalPopulation)}</div>
                <div style={{ color: '#5a5040', fontSize: 10 }}>人口</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IconGrain />
              <div>
                <div className="text-3d num-rounded" style={{ color: '#d4a85a', fontSize: 13, fontWeight: 'bold' }}>{formatK(Math.floor(playerFaction.food))}</div>
                <div style={{ color: '#5a5040', fontSize: 10 }}>糧草</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IconShield />
              <div>
                <div className="text-3d num-rounded" style={{ color: '#c4c4d4', fontSize: 13, fontWeight: 'bold' }}>{formatK(totalArmyTroops)} / {formatK(reserveTroops)}</div>
                <div style={{ color: '#5a5040', fontSize: 10 }}>中央軍 / 預備兵</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IconHeart />
              <div>
                <div className="text-3d" style={{ color: avgStability >= 70 ? '#4caf50' : avgStability >= 40 ? '#ff9800' : '#f44336', fontSize: 13, fontWeight: 'bold' }}>{avgStability}%</div>
                <div style={{ color: '#5a5040', fontSize: 10 }}>穩定度</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Center: Date */}
      <div style={{ textAlign: 'center' }}>
        <div className="text-3d" style={{ color: '#e8d5b7', fontSize: 19, fontWeight: 'bold', letterSpacing: '0.1em' }}>
          公元 {state.gameYear}年 {state.gameMonth}月
        </div>
        <div style={{ color: '#5a5040', fontSize: 11, marginTop: 2 }}>
          {state.phase === 'paused' ? '停 已暫停' : `${state.gameSpeed}倍速`}
        </div>
      </div>

      {/* Right: Court button + File Management + Allies/Wars */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        {/* Allies */}
        {playerFaction.allies.length > 0 && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ color: '#4a9', fontSize: 13 }}>
              盟：{playerFaction.allies.map(id => state.factions[id]?.name).join(', ')}
            </div>
          </div>
        )}
        {/* Wars */}
        {playerFaction.atWarWith.length > 0 && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ color: '#e44', fontSize: 13 }}>
              戰：{playerFaction.atWarWith.map(id => state.factions[id]?.name).join(', ')}
            </div>
          </div>
        )}
        <button
          onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL' })}
          className="ancient-btn"
          style={{
            padding: '6px 14px',
            color: '#c4a35a',
            fontSize: 14,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            background: state.showCapitalPanel ? 'linear-gradient(180deg, rgba(70,55,35,0.9) 0%, rgba(50,38,22,0.95) 100%)' : undefined,
          }}
        >
          進入都城
        </button>
        <button
          onClick={() => setShowCodex(true)}
          className="ancient-btn codex-entry-button"
          style={{
            padding: '6px 14px',
            color: '#d9c179',
            fontSize: 14,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >
          風雲史錄
        </button>
        <button
          onClick={() => { setShowFileDialog(true); setFileDialogTab('save'); }}
          className="ancient-btn"
          style={{
            padding: '6px 14px',
            color: '#c4a35a',
            fontSize: 14,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >
          管理檔案
        </button>
        <button
          onClick={() => { if (confirm('確定返回首頁？未保存的進度將遺失')) { dispatch({ type: 'RETURN_TO_MENU' }); } }}
          className="ancient-btn"
          style={{
            padding: '6px 14px',
            color: '#8a8070',
            fontSize: 14,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >
          返回
        </button>
      </div>

      {showCodex && <CharacterCodexPanel state={state} onClose={() => setShowCodex(false)} onSummonSpirit={(entryId) => dispatch({ type: 'SUMMON_CODEX_SPIRIT', entryId })} />}

      {state.pendingCodexNotification && (
        <div className="character-codex-notification" role="alert">
          <span className="character-codex-notification-seal">秘</span>
          <div>
            <p>風雲史錄解鎖</p>
            <strong>{state.pendingCodexNotification.title}</strong>
            <span>{state.pendingCodexNotification.message}</span>
          </div>
          <button onClick={() => setShowCodex(true)}>閱覽</button>
          <button
            aria-label="確認圖鑑解鎖"
            onClick={() => dispatch({ type: 'DISMISS_CODEX_NOTIFICATION' })}
          >
            確認
          </button>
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
            background: 'rgba(0,0,0,0.7)',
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
              background: 'rgba(20,18,15,0.98)',
              border: '1px solid #c4a35a44',
              borderRadius: 8,
              padding: 24,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            <h3 className="text-3d" style={{ color: '#e8d5b7', fontSize: 19, marginBottom: 16, textAlign: 'center' }}>管理檔案</h3>

            {/* Tab buttons */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                onClick={() => setFileDialogTab('save')}
                className="ancient-btn"
                style={{
                  flex: 1,
                  padding: '8px',
                  color: fileDialogTab === 'save' ? '#e8d5b7' : '#8a8070',
                  fontSize: 15,
                  fontWeight: fileDialogTab === 'save' ? 'bold' : 'normal',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  background: fileDialogTab === 'save' ? 'linear-gradient(180deg, rgba(70,55,35,0.9) 0%, rgba(50,38,22,0.95) 100%)' : undefined,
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
                  color: fileDialogTab === 'load' ? '#e8d5b7' : '#8a8070',
                  fontSize: 15,
                  fontWeight: fileDialogTab === 'load' ? 'bold' : 'normal',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  background: fileDialogTab === 'load' ? 'linear-gradient(180deg, rgba(70,55,35,0.9) 0%, rgba(50,38,22,0.95) 100%)' : undefined,
                }}
              >
                讀檔
              </button>
            </div>

            {saveError && (
              <div style={{ color: '#e8654a', fontSize: 14, textAlign: 'center', marginBottom: 12, padding: '8px', background: 'rgba(232,101,74,0.1)', borderRadius: 4 }}>
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div style={{ color: '#4a9', fontSize: 14, textAlign: 'center', marginBottom: 12, padding: '8px', background: 'rgba(74,170,153,0.1)', borderRadius: 4 }}>
                {saveSuccess}
              </div>
            )}
            {OFFLINE_BUILD && (
              <section style={{ marginBottom: 16, padding: 12, border: '1px solid #c4a35a33', borderRadius: 6, background: 'rgba(64,53,32,0.25)' }}>
                <strong style={{ display: 'block', color: '#e8d5b7', fontSize: 15, marginBottom: 5 }}>離線備份</strong>
                <p style={{ color: '#bcae8d', fontSize: 13, lineHeight: 1.55, margin: '0 0 10px' }}>備份包含本機玩家、風雲史錄、靈蘊與所有存檔；換機前請先匯出。</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#d9c179', fontSize: 14 }} onClick={handleExportOfflineBackup}>匯出備份</button>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#d9c179', fontSize: 14 }} onClick={() => backupImportRef.current?.click()}>選擇備份</button>
                  <input ref={backupImportRef} type="file" accept="application/json,.json" onChange={handleSelectOfflineBackup} style={{ display: 'none' }} />
                </div>
              </section>
            )}
            {OFFLINE_BUILD && pendingBackupImport && (
              <section style={{ marginBottom: 16, padding: 12, border: '1px solid #e08b4f88', borderRadius: 6, background: 'rgba(112,64,28,0.22)' }} role="alert">
                <strong style={{ display: 'block', color: '#ffd09b', fontSize: 15, marginBottom: 5 }}>確認還原本機備份</strong>
                <p style={{ color: '#e8d5b7', fontSize: 13, lineHeight: 1.55, margin: '0 0 10px' }}>此備份含 {pendingBackupImport.saves.length} 份存檔。確認後會取代目前裝置的存檔與圖鑑／靈蘊進度，無法復原。</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#8a8070', fontSize: 14 }} onClick={() => setPendingBackupImport(null)}>取消</button>
                  <button className="ancient-btn" style={{ flex: 1, minHeight: 44, color: '#ffd09b', fontSize: 14 }} onClick={confirmOfflineBackupImport}>確認還原</button>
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
                    background: 'rgba(30,28,22,0.9)',
                    border: '1px solid #c4a35a44',
                    borderRadius: 4,
                    color: '#e8d5b7',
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
                  disabled={!saveName.trim() || (!OFFLINE_BUILD && saveMutation.isPending)}
                  className="ancient-btn"
                  style={{
                    width: '100%',
                    padding: '10px',
                    color: '#e8d5b7',
                    fontSize: 15,
                    fontWeight: 'bold',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    marginBottom: 16,
                  }}
                >
                  {!OFFLINE_BUILD && saveMutation.isPending ? '保存中...' : OFFLINE_BUILD ? '保存至本機' : '保存'}
                </button>
                <div style={{ borderTop: '1px solid #c4a35a22', paddingTop: 12 }}>
                  <div style={{ color: '#8a8070', fontSize: 13, marginBottom: 8 }}>現有存檔（點擊可讀取）：</div>
                  {savesLoading && <div style={{ color: '#8a8070', fontSize: 13 }}>載入中...</div>}
                  {savesError && <div style={{ color: '#e8654a', fontSize: 13 }}>讀取存檔列表失敗：{String(savesQuery.error)}</div>}
                  {displayedSaves.length === 0 && (
                    <div style={{ color: '#8a8070', fontSize: 13 }}>暫無存檔</div>
                  )}
                  {displayedSaves.map((save: any) => (
                    <div key={save.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '8px 12px', background: 'rgba(30,28,22,0.6)', borderRadius: 4,
                      marginBottom: 6, border: '1px solid #c4a35a22',
                    }}>
                      <div
                        style={{ cursor: 'pointer', flex: 1 }}
                        onClick={() => handleLoadSave(save.id)}
                      >
                        <div style={{ fontSize: 14, color: '#e8d5b7' }}>
                          {save.saveName}
                          {save.isAutoSave && <span style={{ fontSize: 11, color: '#6a8a6a', marginLeft: 6 }}>（自動）</span>}
                        </div>
                        <div style={{ fontSize: 11, color: '#6a6050' }}>{new Date(save.updatedAt).toLocaleString()}</div>
                      </div>
                      <button
                        onClick={() => handleDeleteSave(save.id)}
                        className="ancient-btn"
                        style={{ padding: '4px 10px', color: '#e8654a', fontSize: 12, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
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
                {savesLoading && <div style={{ color: '#8a8070', textAlign: 'center' }}>載入中...</div>}
                {savesError && <div style={{ color: '#e8654a', textAlign: 'center', fontSize: 13 }}>讀取失敗：{String(savesQuery.error)}</div>}
                {displayedSaves.length === 0 && (
                  <div style={{ color: '#8a8070', textAlign: 'center' }}>暫無存檔</div>
                )}
                {displayedSaves.map((save: any) => (
                  <div
                    key={save.id}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      background: 'rgba(50, 42, 30, 0.9)',
                      border: '1px solid rgba(196, 163, 90, 0.4)',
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
                      <div style={{ fontSize: 16, color: '#e8d5b7' }}>
                        {save.saveName}
                        {save.isAutoSave && <span style={{ fontSize: 11, color: '#6a8a6a', marginLeft: 6 }}>（自動）</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#8a8070', marginTop: 2 }}>
                        {save.era} · {getEraConfig(save.era).factions[save.factionId]?.name || save.factionId}
                      </div>
                      <div style={{ fontSize: 11, color: '#6a6050', marginTop: 2 }}>
                        {new Date(save.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteSave(save.id)}
                      className="ancient-btn"
                      style={{ padding: '4px 10px', color: '#e8654a', fontSize: 12, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
                    >
                      刪除
                    </button>
                  </div>
                ))}
                {loadMutation.isPending && <div style={{ color: '#c4a35a', textAlign: 'center', fontSize: 13, marginTop: 8 }}>讀檔中...</div>}
              </div>
            )}

            {/* Close button */}
            <button
              onClick={() => { setShowFileDialog(false); setSaveError(''); setSaveSuccess(''); }}
              className="ancient-btn"
              style={{
                width: '100%',
                padding: '10px',
                color: '#8a8070',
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
    </div>
  );
}
