import React, { useMemo, useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { GAME_CONSTANTS, getEraTalents, MAP_NODES } from '../../../../shared/gameData';
import { formatK } from '../../lib/utils';
import { gameClockMs } from '../../lib/gameClock';

type ConfirmAction = 'befriend' | 'alliance' | 'peace' | 'passage' | 'withdrawPassage' | 'break' | 'war' | 'vassalRequest' | 'dominate' | 'borrowFood' | 'borrowTroops';

const ACTION_DETAILS: Record<ConfirmAction, { label: string; duration: string; cost: string; needsMinister?: boolean }> = {
  befriend: { label: '示好', duration: '2–3 個月', cost: '2,000 糧草', needsMinister: true },
  alliance: { label: '結盟', duration: '2–3 個月', cost: `${GAME_CONSTANTS.ALLIANCE_COST.toLocaleString()} 糧草；好感度至少 60`, needsMinister: true },
  peace: { label: '求和', duration: '2–3 個月', cost: '依所提條件而定', needsMinister: true },
  passage: { label: '借道', duration: '3 個月', cost: '自訂送糧；交戰期間不可申請', needsMinister: true },
  withdrawPassage: { label: '撤回借道', duration: '3 個月', cost: '需已借道滿 6 個月、好感低於 30；同盟與附庸不可撤回', needsMinister: true },
  break: { label: '斷交', duration: '2–3 個月', cost: '解除既有同盟', needsMinister: true },
  war: { label: '宣戰', duration: '3 個月', cost: '無直接糧草成本', needsMinister: true },
  vassalRequest: { label: '自請入朝', duration: '2 個月', cost: '5,000 糧草；最高成功率 40%', needsMinister: true },
  dominate: { label: '威服', duration: '6 個月', cost: '無直接糧草成本；最高成功率 20%', needsMinister: true },
  borrowFood: { label: '借糧', duration: '2 個月', cost: '自訂請求量；最高成功率 20%', needsMinister: true },
  borrowTroops: { label: '借兵', duration: '2 個月', cost: '自訂請求量；最高成功率 20%', needsMinister: true },
};

export function DiplomacyPanel({ capitalNodeId, mobile = false }: { capitalNodeId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const [pendingAction, setPendingAction] = useState<ConfirmAction | null>(null);
  const [ministerId, setMinisterId] = useState('');
  const [foodOffer, setFoodOffer] = useState(0);
  const [troopsOffer, setTroopsOffer] = useState(0);
  const [passageFood, setPassageFood] = useState(1000);
  const [requestAmount, setRequestAmount] = useState(5000);
  const [mobileStep, setMobileStep] = useState<'overview' | 'actions'>('overview');
  const [mobileOverviewDetails, setMobileOverviewDetails] = useState(false);

  const node = MAP_NODES[capitalNodeId];
  const targetFaction = Object.values(state.factions).find((f) => f.capital === capitalNodeId);
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const ministers = useMemo(() => {
    if (!playerFaction) return [];
    const getStrategy = (talentId: string) => eraTalents.find((talent) => talent.id === talentId)?.strategy
      ?? state.recruitedTalents[talentId]?.strategy
      ?? 0;
    return (state.courtTalents[playerFaction.id] || [])
      .filter((assignment) => assignment.role === 'minister')
      .sort((a, b) => getStrategy(b.talentId) - getStrategy(a.talentId) || a.talentId.localeCompare(b.talentId));
  }, [playerFaction, state.courtTalents, eraTalents, state.recruitedTalents]);
  if (!targetFaction || !playerFaction || !node) return null;

  const isAlly = playerFaction.allies.includes(targetFaction.id);
  const isAtWar = playerFaction.atWarWith.includes(targetFaction.id);
  const truceUntil = Math.max(playerFaction.peaceCooldownUntil?.[targetFaction.id] || 0, targetFaction.peaceCooldownUntil?.[playerFaction.id] || 0);
  const isInTruce = truceUntil > gameClockMs(state);
  const truceMonthsRemaining = isInTruce ? Math.ceil((truceUntil - gameClockMs(state)) / (GAME_CONSTANTS.TIME_PER_MONTH * 1000)) : 0;
  const relation = playerFaction.relations[targetFaction.id] ?? 20;
  const relationLevel = relation >= 60 ? '友好' : relation >= 40 ? '友善' : relation >= 20 ? '中立' : relation > 0 ? '冷淡' : '敵對';
  const relationColor = relation >= 60 ? '#3f6b35' : relation >= 40 ? '#4e7a45' : relation >= 20 ? '#5a4a36' : relation > 0 ? '#a8362a' : '#8a2a20';
  const centralTroops = Object.values(state.armies).filter((army) => army.factionId === targetFaction.id).reduce((total, army) => total + Math.floor(army.troops || 0), 0);
  const isPlayerHegemon = state.hegemonyState?.hegemonId === playerFaction.id;
  const isTargetHegemon = state.hegemonyState?.hegemonId === targetFaction.id;
  const canRequestVassal = !playerFaction.vassalOf && !isPlayerHegemon && isTargetHegemon && playerFaction.food >= 5000;
  const canDominate = isPlayerHegemon && !targetFaction.vassalOf && targetFaction.id !== playerFaction.id;
  const canBorrow = playerFaction.vassalOf === targetFaction.id;
  const hasPassage = (state.passagePermissions[playerFaction.id] || []).includes(targetFaction.id);
  const passageEstablishedAt = state.passageEstablishedAt?.[`${playerFaction.id}:${targetFaction.id}`] || 0;
  const canWithdrawPassage = hasPassage
    && relation < 30
    && !isAlly
    && !playerFaction.vassalOf
    && passageEstablishedAt > 0
    && gameClockMs(state) - passageEstablishedAt >= 6 * GAME_CONSTANTS.TIME_PER_MONTH * 1000;
  const diploInProgress = Object.values(state.diplomacyActions).filter((action) =>
    (action.fromFaction === playerFaction.id && action.toFaction === targetFaction.id) || (action.fromFaction === targetFaction.id && action.toFaction === playerFaction.id));

  const ministerName = (id: string) => eraTalents.find((talent) => talent.id === id)?.name || state.recruitedTalents[id]?.name || id;
  const openConfirm = (action: ConfirmAction) => {
    if (ministers.length === 0) {
      window.alert('請先於朝堂任命一位朝臣，再進行外交。');
      return;
    }
    const firstAvailable = ministers.find((minister) => !isBusy(minister.talentId));
    setMinisterId((current) => current && !isBusy(current) ? current : firstAvailable?.talentId || '');
    setPendingAction(action);
  };
  const closeConfirm = () => setPendingAction(null);
  const submit = () => {
    if (!pendingAction) return;
    if (ACTION_DETAILS[pendingAction].needsMinister && !ministerId) return;
    switch (pendingAction) {
      case 'befriend': dispatch({ type: 'BEFRIEND', fromFaction: playerFaction.id, toFaction: targetFaction.id, ministerId }); break;
      case 'alliance': dispatch({ type: 'FORM_ALLIANCE', fromFaction: playerFaction.id, toFaction: targetFaction.id, ministerId }); break;
      case 'peace': dispatch({ type: 'REQUEST_PEACE', fromFaction: playerFaction.id, toFaction: targetFaction.id, foodOffer, troopsOffer, ministerId }); break;
      case 'passage': dispatch({ type: 'REQUEST_PASSAGE', targetFactionId: targetFaction.id, food: passageFood, ministerId }); break;
      case 'withdrawPassage': dispatch({ type: 'WITHDRAW_PASSAGE', targetFactionId: targetFaction.id, ministerId }); break;
      case 'break': dispatch({ type: 'BREAK_RELATIONS', fromFaction: playerFaction.id, toFaction: targetFaction.id, ministerId }); break;
      case 'war':
        dispatch({ type: 'START_WAR_DIPLOMACY', fromFaction: playerFaction.id, toFaction: targetFaction.id, ministerId });
        break;
      case 'vassalRequest': dispatch({ type: 'REQUEST_VASSAL', targetFactionId: targetFaction.id, ministerId }); break;
      case 'dominate': dispatch({ type: 'DOMINATE', targetFactionId: targetFaction.id, ministerId }); break;
      case 'borrowFood': dispatch({ type: 'BORROW_FOOD', amount: requestAmount, ministerId }); break;
      case 'borrowTroops': dispatch({ type: 'BORROW_TROOPS', amount: requestAmount, ministerId }); break;
    }
    closeConfirm();
  };
  const actionButton = (label: string, action: ConfirmAction, enabled: boolean, tone: string) => (
    <button key={action} onClick={() => openConfirm(action)} disabled={!enabled} style={{ padding: '7px 10px', borderRadius: 4, border: `1px solid ${enabled ? tone : '#36333a'}`, background: enabled ? `${tone}26` : '#f2e8cf', color: enabled ? tone : '#5d5963', cursor: enabled ? 'pointer' : 'not-allowed', fontSize: 13, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>{label}</button>
  );
  const diploLabel: Record<string, string> = { peace: '求和', breakAlliance: '斷交', alliance: '結盟', befriend: '示好', break: '斷交', passage: '借道', withdrawPassage: '撤回借道', war: '宣戰', vassalRequest: '自請入朝', dominate: '威服', borrowFood: '借糧', borrowTroops: '借兵' };
  const isBusy = (id: string) => Boolean(state.talentAssignments[id]);
  const pendingCondition = pendingAction === 'war'
    ? '雙方目前未交戰、未同盟且不在休戰期。'
    : pendingAction === 'alliance'
      ? '雙方未交戰、尚未同盟，且好感度至少為 60。'
      : pendingAction === 'peace'
        ? '雙方目前處於交戰狀態。'
        : pendingAction === 'passage'
          ? '雙方未交戰，且我方須能負擔提出的送糧。'
          : pendingAction === 'withdrawPassage'
            ? '借道已滿六個月、好感度低於 30，且雙方非同盟或附庸。'
            : pendingAction === 'dominate'
              ? '我國為霸主，目標尚未附庸他國，且目標不是我國。'
              : pendingAction === 'vassalRequest'
                ? '我國未附庸、目標為霸主，且我方至少持有 5,000 糧草。'
                : pendingAction === 'befriend'
                  ? '雙方未交戰，且我方至少持有 2,000 糧草。'
                  : pendingAction === 'break'
                    ? '雙方目前維持同盟關係。'
                    : pendingAction === 'borrowFood' || pendingAction === 'borrowTroops'
                      ? '我國目前為目標政權附庸，且選定朝臣未被其他任務占用。'
                      : '選定朝臣必須未被其他任務占用，且目前外交狀態允許此命令。';
  const pendingConsequence = pendingAction === 'war'
    ? '將派遣使臣宣戰，完成後兩國進入交戰，既有同盟不可直接維持。'
    : pendingAction === 'alliance'
      ? '將派遣使臣提議結盟；同意後雙方共享同盟關係並可進一步協作。'
      : pendingAction === 'peace'
        ? '將派遣使臣提出和談條件；同意後雙方進入休戰冷卻，暫不可重新宣戰。'
        : pendingAction === 'passage'
          ? '將派遣使臣申請借道；同意後我軍可經對方城池與道路行軍。'
          : pendingAction === 'withdrawPassage'
            ? '將派遣使臣撤回借道；完成後我軍不得再以原借道路線通行。'
            : pendingAction === 'break'
              ? '將派遣使臣斷絕同盟；完成後雙方不再享有同盟協作與互相借道。'
              : pendingAction === 'vassalRequest'
                ? '將派遣使臣請求入朝；若成功，我國成為目標霸主的附庸。'
                : pendingAction === 'dominate'
                  ? '將派遣使臣要求威服；若成功，目標政權將成為我國附庸。'
                  : pendingAction === 'borrowFood'
                    ? '將派遣使臣向霸主請求糧草；是否取得資源依成功率判定。'
                    : pendingAction === 'borrowTroops'
                      ? '將派遣使臣向霸主請求兵馬；是否取得預備兵依成功率判定。'
                      : '將派遣選定朝臣執行交涉；結果與持續時間依本次外交命令判定。';

  return <>
    <div className={mobile ? 'mobile-diplomacy-panel' : undefined} style={{ position: mobile ? 'fixed' : 'absolute', inset: mobile ? 0 : undefined, right: mobile ? 0 : 20, top: mobile ? 0 : 70, width: mobile ? '100%' : 315, maxHeight: mobile ? '100%' : '80vh', overflowY: 'auto', background: '#f2e8cf', border: `1px solid ${targetFaction.color}`, borderRadius: mobile ? 0 : 8, padding: mobile ? 'max(14px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom))' : 16, boxSizing: 'border-box', zIndex: mobile ? 270 : 50, backdropFilter: 'none', boxShadow: `0 0 20px ${targetFaction.color}33`, fontFamily: "'Noto Serif TC', 'STKaiti', 'KaiTi', serif" }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div><h3 style={{ color: '#2b241b', fontSize: 18, fontWeight: 'bold', margin: 0 }}>{targetFaction.name}</h3><div style={{ color: '#5a4a36', fontSize: 11 }}>首都：{node.name} · 難度{'★'.repeat(targetFaction.difficulty)}</div></div>
        <button onClick={() => dispatch({ type: 'SELECT_FACTION_CAPITAL', nodeId: null })} style={{ background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 18 }}>✕</button>
      </div>
      {mobile && <div className="mobile-diplomacy-step"><span>{mobileStep === 'overview' ? '第 1 步：查看國情、關係與限制' : '第 2 步：選擇外交行動'}</span><small>{mobileStep === 'overview' ? '確認關係與休戰狀態後，再前往行動頁。' : '選取命令後，將先顯示成本、時間、朝臣與後果。'}</small></div>}
      {(!mobile || mobileStep === 'overview') && <>
      <div style={{ marginBottom: 12, padding: 8, background: '#f2e8cf', borderRadius: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><span style={{ color: '#5a4a36', fontSize: mobile ? 14 : 11 }}>好感度</span><span style={{ color: relationColor, fontSize: mobile ? 16 : 13, fontWeight: 'bold' }}>{relation}（{relationLevel}）</span></div>
        <div style={{ height: 6, background: '#f2e8cf', borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: `${relation}%`, background: relationColor, borderRadius: 3 }} /></div>
      </div>
      <div className={mobile ? 'mobile-diplomacy-overview' : undefined} style={{ background: '#f2e8cf', padding: 8, borderRadius: 4, marginBottom: 12, fontSize: mobile ? 16 : 11 }}>
        <div style={{ color: '#7a5216' }}>國力：{(targetFaction.nationalPower || 0).toFixed(1)} {isTargetHegemon ? '· 天下霸主' : targetFaction.vassalOf ? `· ${state.factions[targetFaction.vassalOf]?.name || '未知'}附庸` : ''}</div>
        {mobile && <button className="mobile-diplomacy-detail-toggle" aria-expanded={mobileOverviewDetails} onClick={() => setMobileOverviewDetails((open) => !open)}>{mobileOverviewDetails ? '收起國情細節' : '展開國情細節'}</button>}
        {(!mobile || mobileOverviewDetails) && <div className={mobile ? 'mobile-diplomacy-detail-foldout' : undefined}>
          <div style={{ color: '#5a4a36', fontSize: mobile ? 14 : 10, marginTop: 3 }}>評比：城池25%／人口25%／糧食25%／中央軍15%／政策10%</div>
          <div style={{ color: '#7a5216' }}>糧草：{formatK(Math.floor(targetFaction.food))}</div><div style={{ color: '#2b241b' }}>中央軍：{formatK(centralTroops)}</div><div style={{ color: '#5a4a36' }}>城池：{targetFaction.cities.length}</div>
          {isAlly && <div style={{ color: '#2f4a7a', marginTop: 4 }}>同盟關係</div>}{isAtWar && <div style={{ color: '#a8362a', marginTop: 4 }}>交戰中</div>}{!isAtWar && isInTruce && <div style={{ color: '#2f4a7a', marginTop: 4 }}>休戰尚餘約 {truceMonthsRemaining} 個月</div>}
        </div>}
      </div>
      </>}
      {(!mobile || mobileStep === 'actions') && <>
      <section style={{ marginBottom: 10 }}><h4 style={{ color: '#7a5216', fontSize: 12, margin: '0 0 6px', borderBottom: '1px solid rgba(138,106,68,0.55)', paddingBottom: 4 }}>友好外交</h4><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {actionButton('示好', 'befriend', !isAtWar && playerFaction.food >= 2000, '#7cc482')}{actionButton('結盟', 'alliance', !isAlly && !isAtWar && playerFaction.food >= GAME_CONSTANTS.ALLIANCE_COST && relation >= 60, '#8edb76')}{actionButton('求和', 'peace', isAtWar, '#78add8')}{actionButton('借道', 'passage', !isAtWar && playerFaction.food >= 0, '#86a8df')}{actionButton('撤回借道', 'withdrawPassage', canWithdrawPassage, '#ca8a6a')}
      </div></section>
      <section style={{ marginBottom: 10 }}><h4 style={{ color: '#a8362a', fontSize: 12, margin: '0 0 6px', borderBottom: '1px solid rgba(138,106,68,0.55)', paddingBottom: 4 }}>敵對外交</h4><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {actionButton('斷交', 'break', isAlly, '#d89b65')}{actionButton(isInTruce ? `休戰 ${truceMonthsRemaining}月` : '宣戰', 'war', !isAlly && !isAtWar && !isInTruce, '#ed7062')}
      </div></section>
      <section style={{ marginBottom: 8 }}><h4 style={{ color: '#6a4a7a', fontSize: 12, margin: '0 0 6px', borderBottom: '1px solid rgba(138,106,68,0.55)', paddingBottom: 4 }}>邦屬外交</h4><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {actionButton('自請入朝', 'vassalRequest', canRequestVassal, '#b69ae7')}{actionButton('威服', 'dominate', canDominate, '#b69ae7')}{actionButton('借糧', 'borrowFood', canBorrow, '#9cbdde')}{actionButton('借兵', 'borrowTroops', canBorrow, '#9cbdde')}
      </div>{isPlayerHegemon && targetFaction.vassalOf === playerFaction.id && <div style={{ color: '#6a4a7a', fontSize: 10, marginTop: 6 }}>資源贈與請於稷府進行。</div>}</section>
      {diploInProgress.map((action) => <div key={action.id} style={{ marginTop: 8, background: '#f2e8cf', padding: 8, borderRadius: 4 }}><div style={{ color: '#7a5216', fontSize: 11 }}>{diploLabel[action.type] || '外交'}進行中 {action.totalMonths ? `· 預計${action.totalMonths}個月` : ''}{action.envoyName || action.ministerId ? ` · ${action.envoyName || ministerName(action.ministerId!)}使臣` : ''}</div><div style={{ height: 4, background: '#f2e8cf', borderRadius: 2, marginTop: 5 }}><div style={{ height: '100%', width: `${action.progress}%`, background: '#e3cf9c', borderRadius: 2 }} /></div></div>)}
      </>}
      {mobile && <nav className="mobile-diplomacy-tabbar" aria-label="外交步驟"><button className={mobileStep === 'overview' ? 'is-active' : undefined} onClick={() => setMobileStep('overview')}>國情</button><button className={mobileStep === 'actions' ? 'is-active' : undefined} onClick={() => setMobileStep('actions')}>行動</button></nav>}
    </div>
    {pendingAction && <div className={mobile ? 'mobile-command-confirm-scrim' : undefined} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(43,36,27,0.204)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className={mobile ? 'mobile-command-confirm-card' : undefined} role="dialog" aria-modal="true" style={{ width: 'min(430px, 100%)', background: '#f2e8cf', border: '1px solid #8a6a44', borderRadius: 8, padding: 20, boxShadow: '0 14px 45px rgba(43,36,27,0.24)', color: '#7a5216', fontFamily: "'Noto Serif TC', serif" }}>
        {mobile && <small>第 3 步：確認外交命令</small>}
        <h3 style={{ margin: '0 0 12px', color: '#7a5216' }}>{ACTION_DETAILS[pendingAction].label} · {targetFaction.name}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '76px 1fr', gap: '8px 10px', padding: '10px 0', borderTop: '1px solid rgba(138,106,68,0.55)', borderBottom: '1px solid rgba(138,106,68,0.55)', fontSize: 13 }}><span style={{ color: '#5a4a36' }}>前置條件</span><span>{pendingCondition}</span><span style={{ color: '#5a4a36' }}>耗費</span><span>{ACTION_DETAILS[pendingAction].cost}</span><span style={{ color: '#5a4a36' }}>所需時間</span><span>{ACTION_DETAILS[pendingAction].duration}</span><span style={{ color: '#5a4a36' }}>後果</span><span>{pendingConsequence}</span><span style={{ color: '#5a4a36' }}>派遣朝臣</span><select value={ministerId} onChange={(event) => setMinisterId(event.target.value)} style={{ background: '#f2e8cf', color: '#7a5216', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 4, padding: '5px 7px' }}><option value="">選擇朝臣</option>{ministers.map((minister) => { const talent = eraTalents.find((candidate) => candidate.id === minister.talentId) ?? state.recruitedTalents[minister.talentId]; const strategy = talent?.strategy ?? 0; const attrs = talent?.attrs?.join('') || '無'; return <option key={minister.talentId} value={minister.talentId} disabled={isBusy(minister.talentId)}>{ministerName(minister.talentId)}（智略{strategy}・{attrs}）{isBusy(minister.talentId) ? '（忙碌中）' : ''}</option>; })}</select></div>
        {(pendingAction === 'peace' || pendingAction === 'passage' || pendingAction === 'borrowFood' || pendingAction === 'borrowTroops') && <div style={{ marginTop: 12 }}>{pendingAction === 'peace' ? <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}><input type="number" value={foodOffer || ''} placeholder="糧草條件" onChange={(event) => setFoodOffer(Number(event.target.value) || 0)} style={{ background: '#f2e8cf', color: '#7a5216', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 4, padding: 7 }} /><input type="number" value={troopsOffer || ''} placeholder="兵馬條件" onChange={(event) => setTroopsOffer(Number(event.target.value) || 0)} style={{ background: '#f2e8cf', color: '#7a5216', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 4, padding: 7 }} /></div> : <label style={{ display: 'block', color: '#2b241b', fontSize: 12 }}>{pendingAction === 'passage' ? '送出糧草' : '請求數量'}<input type="number" min={0} value={pendingAction === 'passage' ? passageFood : requestAmount} onChange={(event) => pendingAction === 'passage' ? setPassageFood(Number(event.target.value) || 0) : setRequestAmount(Number(event.target.value) || 0)} style={{ width: '100%', boxSizing: 'border-box', display: 'block', marginTop: 4, background: '#f2e8cf', color: '#7a5216', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 4, padding: 7 }} /></label>}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}><button onClick={closeConfirm} style={{ padding: '7px 14px', border: '1px solid rgba(138,106,68,0.55)', background: '#f2e8cf', color: '#2b241b', borderRadius: 4, cursor: 'pointer' }}>取消</button><button onClick={submit} disabled={!ministerId || isBusy(ministerId)} style={{ padding: '7px 14px', border: '1px solid #8a6a44', background: '#e3cf9c', color: '#7a5216', borderRadius: 4, cursor: !ministerId || isBusy(ministerId) ? 'not-allowed' : 'pointer', opacity: !ministerId || isBusy(ministerId) ? .5 : 1 }}>派遣並開始</button></div>
      </div>
    </div>}
  </>;
}
