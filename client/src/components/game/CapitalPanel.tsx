import React, { useState } from 'react';
import { useGame, getFactionTalentCount, GUEST_OFFICER_ID, MAX_GUEST_OFFICER_SLOTS, type ArmyState, type AcademyVisitor } from '../../contexts/GameContext';
import { ARMY_TIERS, FACTION_UNITS, FACTION_OFFICES, GAME_CONSTANTS, getEraConfig, getEraTalents, getTalentDisplayAge, generateTalentAbilities, POLICY_TREES, TALENT_CAPACITY, type OfficeDef, type PolicyDef } from '../../../../shared/gameData';
import { formatK } from '../../lib/utils';
import { gameClockMs } from '../../lib/gameClock';

export const CAPITAL_PANEL_GROUP_LABELS = ['朝堂', '政策律令', '內閣'] as const;

export function CapitalPanel({ mobile = false }: { mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraFactions = getEraConfig(state.era).factions;

  const playerFactionId = state.playerFactionId;
  if (!playerFactionId) return null;
  const playerFaction = state.factions[playerFactionId];
  if (!playerFaction) return null;

  const factionConfig = eraFactions[playerFactionId];
  const shortName = factionConfig?.shortName || playerFaction.name[0];
  const activeTutorialStep = state.activeTutorial ? (state.tutorialProgress?.[state.activeTutorial] || 0) : -1;
  const tutorialTargetTab = activeTutorialStep === 0
    ? ({ development: 'bureau', minister: 'court', army: 'army', policy: 'policy', diplomacy: 'jifu' } as const)[state.activeTutorial!]
    : undefined;
  const isTutorialTarget = (tab: typeof tutorialTargetTab) => tutorialTargetTab === tab;

  const panelStyle: React.CSSProperties = {
    position: mobile ? 'fixed' : 'absolute',
    top: mobile ? 0 : 60,
    left: mobile ? 0 : '50%',
    transform: mobile ? 'none' : 'translateX(-50%)',
    width: mobile ? '100%' : 620,
    height: mobile ? '100%' : undefined,
    maxHeight: mobile ? '100%' : '75vh',
    background: 'rgba(15,12,25,0.97)',
    border: '1px solid #c4a35a66',
    borderRadius: mobile ? 0 : 8,
    padding: mobile ? 'max(14px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom))' : 20,
    boxSizing: 'border-box',
    // 教學提示保持可見，但都城內目前閃爍的操作目標必須永遠可點擊。
    zIndex: 210,
    backdropFilter: 'blur(12px)',
    fontFamily: "'Noto Serif TC', 'STKaiti', serif",
    overflowY: 'auto',
    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '8px 22px',
    background: active
      ? 'linear-gradient(180deg, rgba(70,55,35,0.95) 0%, rgba(45,35,22,0.98) 100%)'
      : 'linear-gradient(180deg, rgba(30,28,22,0.6) 0%, rgba(20,18,15,0.7) 100%)',
    border: `1px solid ${active ? '#c4a35a' : '#c4a35a44'}`,
    borderRadius: 6,
    color: active ? '#c4a35a' : '#8a8070',
    cursor: 'pointer',
    fontSize: 16,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
    fontWeight: active ? 'bold' : 'normal',
    boxShadow: active
      ? '0 2px 6px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,220,150,0.15)'
      : '0 1px 3px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)',
  });
  const tabGroupStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6,
    padding: '7px 8px', border: '1px solid rgba(196,163,90,.28)', borderRadius: 7,
    background: 'rgba(7,6,13,.34)',
  };
  const groupLabelStyle: React.CSSProperties = {
    color: '#9f8654', fontSize: 11, letterSpacing: 1.5, paddingRight: 3,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
  };
  const mobileTabLabel: Record<typeof state.capitalPanelTab, string> = {
    court: '朝堂', army: '軍府', academy: '學府', bureau: '計府', jifu: '稷府', policy: '政策', royal: '宗府',
  };

  return (
    <div className={mobile ? 'mobile-capital-panel' : undefined} style={panelStyle}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: playerFaction.color, border: '2px solid #c4a35a',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 16, color: 'white', fontWeight: 'bold',
          }}>{shortName}</div>
          <div>
            <div style={{ color: '#ffffff', fontSize: 18, fontWeight: 'bold', textShadow: '0 0 3px rgba(0,0,0,0.6)' }}>
              {playerFaction.name} · 都城
            </div>
            <div style={{ color: '#8a8070', fontSize: 12 }}>
              君主：{playerFaction.ruler}
            </div>
          </div>
        </div>
        <button
          onClick={() => dispatch({ type: 'CLOSE_CAPITAL_PANEL' })}
          aria-label={mobile ? '返回地圖' : '關閉都城'}
          style={{ minHeight: mobile ? 44 : undefined, padding: mobile ? '6px 10px' : 0, background: 'none', border: 'none', color: '#d7c299', cursor: 'pointer', fontSize: mobile ? 15 : 20, fontFamily: "'Noto Sans TC', sans-serif" }}
        >{mobile ? '← 返回地圖' : '✕'}</button>
      </div>

      {mobile ? (
        <div className="mobile-capital-step" aria-label="行動端操作流程">
          <span>第 2 步：檢視 <b>{mobileTabLabel[state.capitalPanelTab]}</b> 的條件與影響</span>
          <small>完成此頁操作後，使用下方分頁前往下一項政務。</small>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
          <div style={tabGroupStyle}>
            <span style={groupLabelStyle}>{CAPITAL_PANEL_GROUP_LABELS[0]}</span>
            <button className={isTutorialTarget('court') ? 'tutorial-highlight' : undefined} data-tutorial-target="court" aria-describedby={isTutorialTarget('court') ? 'tutorial-current-instruction' : undefined} style={tabStyle(state.capitalPanelTab === 'court')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'court' })}>朝堂</button>
          </div>
          <div style={tabGroupStyle}>
            <span style={groupLabelStyle}>{CAPITAL_PANEL_GROUP_LABELS[1]}</span>
            <button className={isTutorialTarget('policy') ? 'tutorial-highlight' : undefined} data-tutorial-target="policy" aria-describedby={isTutorialTarget('policy') ? 'tutorial-current-instruction' : undefined} style={tabStyle(state.capitalPanelTab === 'policy')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'policy' })}>政策律令</button>
          </div>
          <div style={{ ...tabGroupStyle, gridColumn: '1 / -1', justifyContent: 'center' }}>
            <span style={{ ...groupLabelStyle, color: '#d0ae67' }}>{CAPITAL_PANEL_GROUP_LABELS[2]}</span>
            <button className={isTutorialTarget('army') ? 'tutorial-highlight' : undefined} data-tutorial-target="army" aria-describedby={isTutorialTarget('army') ? 'tutorial-current-instruction' : undefined} style={tabStyle(state.capitalPanelTab === 'army')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'army' })}>軍府</button>
            <button style={tabStyle(state.capitalPanelTab === 'academy')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'academy' })}>學府</button>
            <button className={isTutorialTarget('jifu') ? 'tutorial-highlight' : undefined} data-tutorial-target="jifu" aria-describedby={isTutorialTarget('jifu') ? 'tutorial-current-instruction' : undefined} style={tabStyle(state.capitalPanelTab === 'jifu')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'jifu' })}>稷府</button>
            <button className={isTutorialTarget('bureau') ? 'tutorial-highlight' : undefined} data-tutorial-target="bureau" aria-describedby={isTutorialTarget('bureau') ? 'tutorial-current-instruction' : undefined} style={tabStyle(state.capitalPanelTab === 'bureau')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'bureau' })}>計府</button>
            <button style={tabStyle(state.capitalPanelTab === 'royal')} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'royal' })}>宗府</button>
          </div>
        </div>
      )}
      {/* Court Tab */}
      {state.capitalPanelTab === 'court' && <CourtTab factionId={playerFactionId} mobile={mobile} />}
      {/* Army Tab */}
      {state.capitalPanelTab === 'army' && <ArmyTab factionId={playerFactionId} />}
      {/* Academy Tab */}
      {state.capitalPanelTab === 'academy' && <AcademyTab />}
      {/* Bureau Tab */}
      {state.capitalPanelTab === 'bureau' && <BureauTab factionId={playerFactionId} />}
      {/* Jifu Tab */}
      {state.capitalPanelTab === 'jifu' && <JifuTab factionId={playerFactionId} mobile={mobile} />}
      {/* Policy Tab */}
      {state.capitalPanelTab === 'policy' && <PolicyTab factionId={playerFactionId} mobile={mobile} />}
      {/* Royal Tab */}
      {state.capitalPanelTab === 'royal' && <RoyalTab factionId={playerFactionId} mobile={mobile} />}
      {mobile && (
        <nav className="mobile-capital-tabbar" aria-label="都城分頁">
          <button className={state.capitalPanelTab === 'court' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'court' })}>朝堂</button>
          <button className={state.capitalPanelTab === 'army' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'army' })}>軍府</button>
          <button className={state.capitalPanelTab === 'academy' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'academy' })}>學府</button>
          <button className={state.capitalPanelTab === 'bureau' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'bureau' })}>計府</button>
          <button className={state.capitalPanelTab === 'jifu' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'jifu' })}>稷府</button>
          <button className={state.capitalPanelTab === 'policy' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'policy' })}>政策</button>
          <button className={state.capitalPanelTab === 'royal' ? 'is-active' : undefined} onClick={() => dispatch({ type: 'SET_CAPITAL_TAB', tab: 'royal' })}>宗府</button>
        </nav>
      )}
    </div>
  );
}

function MobileRiskConfirm({ title, condition, cost, consequence, confirmLabel, onConfirm, onCancel }: {
  title: string;
  condition: string;
  cost: string;
  consequence: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mobile-command-confirm-scrim" role="presentation">
      <section className="mobile-command-confirm-card" role="dialog" aria-modal="true" aria-labelledby="mobile-risk-confirm-title">
        <small>第 2 步：確認重大決策</small>
        <h2 id="mobile-risk-confirm-title">{title}</h2>
        <dl>
          <div><dt>前置條件</dt><dd>{condition}</dd></div>
          <div><dt>成本</dt><dd>{cost}</dd></div>
          <div><dt>後果</dt><dd>{consequence}</dd></div>
        </dl>
        <div className="mobile-command-confirm-actions">
          <button onClick={onCancel}>取消</button>
          <button onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}

function MobileActionSteps({ label, steps, activeStep, onSelect }: { label: string; steps: [string, string, string]; activeStep: number; onSelect: (step: number) => void }) {
  return <div className="mobile-action-steps" aria-label={label}>
    {steps.map((step, index) => <button key={step} className={activeStep === index + 1 ? 'is-active' : undefined} onClick={() => onSelect(index + 1)}><b>{index + 1}</b><span>{step}</span></button>)}
  </div>;
}

// ============ 稷府：列國國情與共用外交入口 ============
function JifuTab({ factionId, mobile = false }: { factionId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const playerFaction = state.factions[factionId];
  const [grantDrafts, setGrantDrafts] = useState<Record<string, { food: number; troops: number }>>({});
  const [showHegemonyConfirm, setShowHegemonyConfirm] = useState(false);
  const [expandedNationId, setExpandedNationId] = useState<string | null>(null);
  const hegemonId = state.hegemonyState?.hegemonId;
  const rankLeaderId = state.hegemonyState?.rankLeaderId;
  const nations = Object.values(state.factions)
    .filter((nation) => nation.cities.length > 0 && Boolean(nation.capital) && !state.defeatedFactions?.[nation.id])
    .sort((a, b) => (b.nationalPower || 0) - (a.nationalPower || 0) || a.name.localeCompare(b.name, 'zh-Hant'));
  const isPlayerHegemon = hegemonId === factionId;
  const canProclaimHegemony = rankLeaderId === factionId && !isPlayerHegemon;
  const statusFor = (nationId: string) => {
    if (nationId === factionId) return { label: '我國', color: '#e4c474' };
    if (playerFaction.atWarWith.includes(nationId)) return { label: '交戰', color: '#ff8b72' };
    if (playerFaction.allies.includes(nationId)) return { label: '同盟', color: '#75d6a1' };
    const truceUntil = Math.max(playerFaction.peaceCooldownUntil?.[nationId] || 0, state.factions[nationId]?.peaceCooldownUntil?.[factionId] || 0);
    return truceUntil > gameClockMs(state) ? { label: '休戰', color: '#91bde8' } : { label: '和平', color: '#b9b0a2' };
  };

  return (
    <div>
      <div style={{ color: '#d9c8a7', fontSize: 14, lineHeight: 1.7, marginBottom: 12 }}>
        稷府掌列國國情、邦交與霸主關係。可查閱各國都城與國力概況，並由此進入共用的國情與外交介面；若我國為霸主，亦可在此調度資源援助附庸。
      </div>
      <div style={{ border: '1px solid #b49250', borderRadius: 7, padding: '9px 11px', marginBottom: 12, background: 'rgba(145,108,39,.16)', color: '#ead49b', fontSize: 13 }}>
        當世霸主：<strong>{hegemonId ? state.factions[hegemonId]?.name : '暫無正式霸主'}</strong>
        {playerFaction.vassalOf && <span style={{ color: '#c0b4d3', marginLeft: 10 }}>我國現為 {state.factions[playerFaction.vassalOf]?.name} 附庸</span>}
        {isPlayerHegemon && <span style={{ color: '#c0b4d3', marginLeft: 10 }}>我國附庸：{(playerFaction.vassals || []).length} 國</span>}
        {canProclaimHegemony && <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ color: '#f0d47c' }}>我國國力已居天下第一，尚未正式稱霸。</span>
          <button onClick={() => mobile ? setShowHegemonyConfirm(true) : dispatch({ type: 'PROCLAIM_HEGEMONY' })} style={{ flex: '0 0 auto', padding: '5px 11px', borderRadius: 4, cursor: 'pointer', background: '#6c4922', border: '1px solid #e0b65a', color: '#ffe6a0', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>僭越</button>
        </div>}
      </div>
      {showHegemonyConfirm && <MobileRiskConfirm
        title="詔告天下，正式僭越"
        condition="我國目前國力居天下第一，且尚未正式成為霸主。"
        cost="無直接糧草成本。"
        consequence="我國成為霸主；原霸主的附庸將恢復獨立，既有同盟維持不變。"
        confirmLabel="確認僭越"
        onCancel={() => setShowHegemonyConfirm(false)}
        onConfirm={() => { dispatch({ type: 'PROCLAIM_HEGEMONY' }); setShowHegemonyConfirm(false); }}
      />}
      <div style={{ display: 'grid', gap: 10 }}>
        {nations.map((nation, index) => {
          const status = statusFor(nation.id);
          const capital = nation.capital ? state.cities[nation.capital] : null;
          const centralTroops = Object.values(state.armies).filter(army => army.factionId === nation.id).reduce((sum, army) => sum + army.troops, 0);
          const isPlayerVassal = isPlayerHegemon && nation.vassalOf === factionId;
          const draft = grantDrafts[nation.id] || { food: 0, troops: 0 };
          return (
            <div key={nation.id} style={{ border: `1px solid ${nation.color}66`, borderLeft: `4px solid ${nation.color}`, borderRadius: 7, padding: '11px 12px', background: 'rgba(255,255,255,0.035)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: '#fff', fontSize: 15, fontWeight: 'bold' }}>第 {index + 1} 位 · {nation.name} {nation.id === hegemonId && <span style={{ color: '#e7c360', fontSize: 12 }}>天下霸主</span>}{nation.id === rankLeaderId && nation.id !== hegemonId && <span style={{ color: '#f0d47c', fontSize: 12 }}>國力第一・待僭越</span>}</div>
                  <div style={{ color: '#b9ae9b', fontSize: 12, marginTop: 3 }}>君主：<strong style={{ color: '#dfcfaf' }}>{nation.ruler}</strong>　首都：{capital?.name || '已失其都'}　城池：{nation.cities.length}</div>
                </div>
                <span style={{ color: status.color, fontSize: 12, fontWeight: 'bold', whiteSpace: 'nowrap' }}>{status.label}</span>
              </div>
              {mobile && <button className="mobile-court-detail-toggle" aria-expanded={expandedNationId === nation.id} onClick={() => setExpandedNationId((current) => current === nation.id ? null : nation.id)}>{expandedNationId === nation.id ? '收起列國詳情' : '展開列國詳情'}</button>}
              {(!mobile || expandedNationId === nation.id) && <div className={mobile ? 'mobile-court-detail-foldout' : undefined}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px 12px', color: '#958b7d', fontSize: 11, marginTop: 8 }}>
                  <span>國力：<strong className="num-rounded" style={{ color: '#e7cf8d' }}>{(nation.nationalPower || 0).toFixed(1)}</strong></span>
                  <span>中央軍：<strong className="num-rounded" style={{ color: '#d6c6a6' }}>{formatK(centralTroops)}</strong></span>
                  <span>糧草：<strong className="num-rounded" style={{ color: '#d6c6a6' }}>{formatK(nation.food)}</strong></span>
                  <span>關係：<strong className="num-rounded" style={{ color: '#d6c6a6' }}>{nation.id === factionId ? '—' : (playerFaction.relations[nation.id] ?? 20)}</strong></span>
                  {nation.vassalOf && <span style={{ color: '#bba4dc' }}>附庸於：{state.factions[nation.vassalOf]?.name || '未知'}</span>}
                </div>
              {isPlayerVassal && <div style={{ marginTop: 10, padding: 8, border: '1px solid #6c568b', background: 'rgba(72,54,95,.24)', borderRadius: 5 }}>
                <div style={{ color: '#d2c2ec', fontSize: 11, marginBottom: 6 }}>霸主資源贈與（即時轉移；僅可使用我國未編入中央軍的預備兵）</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 6 }}>
                  <input type="number" min={0} value={draft.food || ''} placeholder="糧草" onChange={(event) => setGrantDrafts({ ...grantDrafts, [nation.id]: { ...draft, food: Number(event.target.value) || 0 } })} style={{ minWidth: 0, padding: '5px 7px', background: '#171324', color: '#e7dfed', border: '1px solid #67587d', borderRadius: 4 }} />
                  <input type="number" min={0} value={draft.troops || ''} placeholder="預備兵" onChange={(event) => setGrantDrafts({ ...grantDrafts, [nation.id]: { ...draft, troops: Number(event.target.value) || 0 } })} style={{ minWidth: 0, padding: '5px 7px', background: '#171324', color: '#e7dfed', border: '1px solid #67587d', borderRadius: 4 }} />
                  <button onClick={() => dispatch({ type: 'GRANT_RESOURCES', vassalFactionId: nation.id, food: draft.food, troops: draft.troops })} style={{ padding: '5px 9px', background: '#4b385e', border: '1px solid #a98ad0', borderRadius: 4, color: '#edddff', cursor: 'pointer', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>贈與</button>
                </div>
              </div>}
              </div>}
              {nation.id !== factionId && capital && <button onClick={() => {
                dispatch({ type: 'CLOSE_CAPITAL_PANEL' });
                dispatch({ type: 'SELECT_FACTION_CAPITAL', nodeId: capital.id });
              }} style={{ marginTop: 10, width: '100%', padding: '7px 10px', borderRadius: 5, cursor: 'pointer', background: 'rgba(70,55,35,0.65)', border: '1px solid #c4a35a66', color: '#dfc17a', fontFamily: "'EduLishu', 'Noto Serif TC', serif", fontSize: 13 }}>查看國情與外交</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============ Court Tab ============
const TALENT_ABILITY_LABELS = [
  ['farming', '賦糧', '#d3b66f'],
  ['governance', '施政', '#8eb9df'],
  ['military', '軍略', '#d98276'],
  ['stability', '維穩', '#a28dce'],
  ['diplomacy', '外交', '#75bfa6'],
  ['engineering', '工程', '#ca9765'],
] as const;

function TalentAbilityBars({ talent }: { talent: any }) {
  if (!talent) return null;
  const abilities = talent.abilities || generateTalentAbilities(talent.attrs || [], talent.strategy || 1);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '4px 10px', marginTop: 7 }}>
      {TALENT_ABILITY_LABELS.map(([key, label, color]) => {
        const value = abilities[key] || 40;
        return <div key={key} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 25px', gap: 4, alignItems: 'center', minWidth: 0 }}>
          <span style={{ color: '#a99f90', fontSize: 10, whiteSpace: 'nowrap' }}>{label}</span>
          <div aria-label={`${label} ${value}`} style={{ height: 5, overflow: 'hidden', borderRadius: 99, background: '#090812', border: '1px solid #47404e' }}>
            <div style={{ width: `${Math.max(0, Math.min(100, value / 2))}%`, height: '100%', borderRadius: 99, background: `linear-gradient(90deg, ${color}99, ${color})` }} />
          </div>
          <span className="num-rounded" style={{ color, fontSize: 10, textAlign: 'right' }}>{value}</span>
        </div>;
      })}
    </div>
  );
}

function TalentProfile({ talent, fallbackName, gameYear, mobile = false }: { talent: any; fallbackName: string; gameYear: number; mobile?: boolean }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const displayAge = getTalentDisplayAge(talent, gameYear);
  const isSpirit = talent?.source === 'spirit';
  return (
    <div style={{ minWidth: 0, paddingRight: 10 }}>
      <div style={{ color: '#e8d5b7', fontSize: 13, fontWeight: 'bold' }}>
        {talent?.name || fallbackName}
        {isSpirit ? <small style={{ color: '#9bd7df', fontWeight: 'normal', marginLeft: 6 }}>靈・年歲未知</small> : displayAge ? <small style={{ color: '#aaa', fontWeight: 'normal', marginLeft: 6 }}>{displayAge}歲</small> : null}
      </div>
      {talent && <div style={{ color: '#9a8f9d', fontSize: 11, marginTop: 3 }}>
        <span style={{ color: '#c9b47a' }}>能力</span> {talent.attrs?.join('·') || '未詳'}
        {isSpirit && <span style={{ marginLeft: 8, color: '#9bd7df' }}>靈</span>}
        <span style={{ marginLeft: 8, color: '#c9b47a' }}>智謀</span> {'★'.repeat(talent.strategy || 0) || '未詳'}
      </div>}
      {mobile && talent && <button className="mobile-court-detail-toggle" aria-expanded={detailsOpen} onClick={() => setDetailsOpen((open) => !open)}>{detailsOpen ? '收起才能詳情' : '展開才能詳情'}</button>}
      {(!mobile || detailsOpen) && <div className={mobile ? 'mobile-court-detail-foldout' : undefined}>
        <TalentAbilityBars talent={talent} />
        {talent?.biography && <div style={{ color: '#938a9a', fontSize: 11, marginTop: 5, lineHeight: 1.5 }}>
          <span style={{ color: '#c4a35a' }}>史傳：</span>{talent.biography}
        </div>}
      </div>}
    </div>
  );
}

function CourtTab({ factionId, mobile = false }: { factionId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const [courtSubtab, setCourtSubtab] = useState<'ministers' | 'idle' | 'generals'>('ministers');
  const guestOfficerSlots = state.guestOfficerSlots ?? 0;
  const offices = [
    ...(FACTION_OFFICES[factionId] || []),
    ...(guestOfficerSlots > 0 ? [{ id: GUEST_OFFICER_ID, name: '客卿', count: guestOfficerSlots }] : []),
  ];
  const factionTalents = eraTalents.filter(t => t.faction === factionId);
  const dynamicTalents = Object.values(state.recruitedTalents).filter(t => t.faction === factionId);
  const talentCount = getFactionTalentCount(state, factionId);
  const allTalents = [...factionTalents, ...dynamicTalents];
  const assignments = state.courtTalents[factionId] || [];
  const getTalent = (talentId: string) => allTalents.find(t => t.id === talentId) || state.recruitedTalents[talentId];
  const activeTalent = (talentId: string) => {
    const talent = getTalent(talentId);
    return talent && (!(talent as any).unlockYear || state.gameYear >= (talent as any).unlockYear) ? talent : null;
  };

  const getOfficeAssignments = (officeId: string) => {
    return assignments.filter(a => a.role === 'minister' && a.officeId === officeId);
  };
  const idleAssignments = assignments.filter(a => a.role === 'idle' || (a.role === 'minister' && !a.officeId));
  const generalAssignments = assignments.filter(a => a.role === 'general');
  const idleTalents = idleAssignments.map(a => activeTalent(a.talentId)).filter(Boolean) as typeof allTalents;
  const selectableGeneralTalents = allTalents.filter(t => activeTalent(t.id) && !generalAssignments.some(a => a.talentId === t.id));
  const roleTabs: { id: typeof courtSubtab; label: string; count: number }[] = [
    { id: 'ministers', label: '朝臣', count: assignments.filter(a => a.role === 'minister' && !!a.officeId).length },
    { id: 'idle', label: '禮賢館', count: idleAssignments.length },
    { id: 'generals', label: '將領', count: generalAssignments.length },
  ];
  const personStyle = { padding: '8px 0', borderBottom: '1px solid #252234' };
  const actionButtonStyle: React.CSSProperties = {
    padding: '3px 9px', background: '#343143', border: '1px solid #6f6683', borderRadius: 4,
    color: '#ddd2bc', cursor: 'pointer', fontSize: 11, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
  };
  const completedPolicyCount = (state.completedPolicies[factionId] || []).length;
  const nextGuestSlot = guestOfficerSlots + 1;
  const guestPolicyRequirement = guestOfficerSlots === 0 ? 3 : guestOfficerSlots === 1 ? 5 : 0;
  const guestFoodCost = guestOfficerSlots >= 2 ? 10000 : 0;
  const canUnlockGuestOfficer = guestOfficerSlots < MAX_GUEST_OFFICER_SLOTS
    && completedPolicyCount >= guestPolicyRequirement
    && state.factions[factionId]?.food >= guestFoodCost;
  const guestRequirementText = guestOfficerSlots >= MAX_GUEST_OFFICER_SLOTS
    ? `已解鎖全部 ${MAX_GUEST_OFFICER_SLOTS} 席客卿`
    : guestPolicyRequirement > 0
      ? `第${nextGuestSlot}席：完成${guestPolicyRequirement}項政策（目前${completedPolicyCount}項）`
      : `第${nextGuestSlot}席：消耗糧草${guestFoodCost.toLocaleString()}（現有${Math.floor(state.factions[factionId]?.food || 0).toLocaleString()}）`;
  const [riskConfirm, setRiskConfirm] = useState<null | { type: 'guest' } | { type: 'expel'; talentId: string; talentName: string }>(null);
  const [mobileCourtStep, setMobileCourtStep] = useState(1);

  return (
    <div>
      {mobile && <><MobileActionSteps label="朝堂手機操作步驟" steps={['選擇名冊', '選定對象', '確認執行']} activeStep={mobileCourtStep} onSelect={setMobileCourtStep} /><div className="mobile-subflow">目前：<b>第 {mobileCourtStep} 步</b>　{mobileCourtStep === 1 ? '先從朝臣、禮賢館或將領中選擇名冊。' : mobileCourtStep === 2 ? '檢視任命、任將領或驅逐的對象與條件。' : '重大調整會開啟確認卡，確認後才套用既有規則。'}</div></>}
      <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 10, lineHeight: 1.55 }}>
        學府接納的人才先編入<strong style={{ color: '#c4a35a' }}>禮賢館</strong>；唯有補入朝堂官職者才取得朝臣身分。朝臣可兼任將領，但每個官職皆受既定席次限制。
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, padding: '7px 9px', border: `1px solid ${talentCount >= TALENT_CAPACITY ? '#a85e56' : '#5d5135'}`, borderRadius: 5, background: talentCount >= TALENT_CAPACITY ? 'rgba(124,51,45,.14)' : 'rgba(98,76,37,.13)', color: '#cfc1a4', fontSize: 11 }}>
        <span>人才總容量（朝臣、將領、禮賢館合計）</span>
        <strong className="num-rounded" style={{ color: talentCount >= TALENT_CAPACITY ? '#f08b7b' : '#e5c878' }}>{talentCount}/{TALENT_CAPACITY}</strong>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10, padding: '8px 9px', border: '1px solid #445264', borderRadius: 5, background: 'rgba(43,68,91,.18)', color: '#c6d6e4', fontSize: 11 }}>
        <div>
          <strong style={{ color: '#91c7e8' }}>客卿席位 {guestOfficerSlots}/{MAX_GUEST_OFFICER_SLOTS}</strong>
          <div style={{ marginTop: 3, color: '#9baebd' }}>不變更既有官職結構；解鎖後可額外任命朝臣。{guestRequirementText}</div>
        </div>
        <button onClick={() => { if (mobile) { setMobileCourtStep(3); setRiskConfirm({ type: 'guest' }); } else dispatch({ type: 'UNLOCK_GUEST_OFFICER', factionId }); }} disabled={!canUnlockGuestOfficer} style={{ ...actionButtonStyle, flexShrink: 0, opacity: canUnlockGuestOfficer ? 1 : .48, cursor: canUnlockGuestOfficer ? 'pointer' : 'not-allowed', borderColor: '#6287a5', color: '#c9e7fa' }}>解鎖客卿</button>
      </div>
      {riskConfirm?.type === 'guest' && <MobileRiskConfirm
        title={`解鎖第 ${nextGuestSlot} 席客卿`}
        condition={guestRequirementText}
        cost={guestFoodCost > 0 ? `消耗 ${guestFoodCost.toLocaleString()} 糧草。` : '無額外糧草成本。'}
        consequence="增加一席可任命朝臣的客卿名額，不會改變現有官職或已任命人才。"
        confirmLabel="確認解鎖"
        onCancel={() => setRiskConfirm(null)}
        onConfirm={() => { dispatch({ type: 'UNLOCK_GUEST_OFFICER', factionId }); setRiskConfirm(null); }}
      />}
      {riskConfirm?.type === 'expel' && <MobileRiskConfirm
        title={`驅逐「${riskConfirm.talentName}」`}
        condition="僅禮賢館內、由學府接納且尚未擔任既有官職的人才可被驅逐。"
        cost="無直接糧草成本。"
        consequence="該人才將離開我國並釋放人才容量，宗府子嗣與既有朝臣不會受此操作影響。"
        confirmLabel="確認驅逐"
        onCancel={() => setRiskConfirm(null)}
        onConfirm={() => { dispatch({ type: 'EXPEL_IDLE_TALENT', factionId, talentId: riskConfirm.talentId }); setRiskConfirm(null); }}
      />}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, borderBottom: '1px solid #514a5f', paddingBottom: 8 }}>
        {roleTabs.map(tab => (
          <button key={tab.id} onClick={() => { setCourtSubtab(tab.id); if (mobile) setMobileCourtStep(2); }} style={{
            padding: '5px 12px', borderRadius: 4, cursor: 'pointer', fontSize: 12,
            border: `1px solid ${courtSubtab === tab.id ? '#c4a35a' : '#4a4557'}`,
            background: courtSubtab === tab.id ? '#4a3a1c' : '#24202e',
            color: courtSubtab === tab.id ? '#f0d58d' : '#b8ad9b', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>{tab.label}（{tab.count}）</button>
        ))}
      </div>

      {courtSubtab === 'ministers' && offices.map((office: OfficeDef) => {
        const officeAssignments = getOfficeAssignments(office.id);
        return <div key={office.id} style={{ background: '#1a1a2e', border: '1px solid #3e394a', borderRadius: 6, padding: 12, marginBottom: 8 }}>
          <div style={{ color: office.id === GUEST_OFFICER_ID ? '#91c7e8' : '#c4a35a', fontSize: 14, fontWeight: 'bold', marginBottom: 4 }}>{office.name}（{officeAssignments.length}/{office.count}）</div>
          {officeAssignments.length === 0 && <div style={{ color: '#817887', fontSize: 11, padding: '5px 0' }}>此職暫缺。</div>}
          {officeAssignments.map(assignment => {
            const talent = getTalent(assignment.talentId) as any;
            return <div key={assignment.talentId} style={{ ...personStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <TalentProfile talent={talent} fallbackName={assignment.talentId} gameYear={state.gameYear} mobile={mobile} />
              <button onClick={() => dispatch({ type: 'UNASSIGN_TALENT', factionId, talentId: assignment.talentId, role: 'minister' })} style={{ ...actionButtonStyle, flexShrink: 0 }}>卸任</button>
            </div>;
          })}
          {officeAssignments.length < office.count && (
            idleTalents.length > 0 ? <select defaultValue="" onChange={(e) => e.target.value && dispatch({ type: 'ASSIGN_TALENT', factionId, talentId: e.target.value, role: 'minister', officeId: office.id })} style={{ marginTop: 8, padding: '5px 8px', width: '100%', background: '#111', border: '1px solid #5b526b', borderRadius: 4, color: '#e8d5b7', fontSize: 12 }}>
              <option value="">從禮賢館任命…</option>
              {idleTalents.map(talent => <option key={talent.id} value={talent.id}>{talent.name}（{talent.attrs.join('·')}／智謀{'★'.repeat(talent.strategy || 0)}）</option>)}
            </select> : <div style={{ color: '#9f8872', fontSize: 11, marginTop: 8 }}>禮賢館暫無人才可供任命，請先至學府接納人才。</div>
          )}
        </div>;
      })}

      {courtSubtab === 'idle' && <div style={{ background: '#1a1a2e', border: '1px solid #3e394a', borderRadius: 6, padding: 12 }}>
        <div style={{ color: '#c4a35a', fontSize: 14, fontWeight: 'bold', marginBottom: 6 }}>禮賢館人才名冊</div>
        <div style={{ color: '#8a8070', fontSize: 11, marginBottom: 8 }}>禮賢館人才尚未擔任朝堂職位；請於「朝臣」分頁的官職空缺中任命。只有從學府接納的人才可被驅逐，宗府子嗣與既有朝臣均受保護。六維數值本版僅供查閱，尚未影響遊戲結算。</div>
        {idleAssignments.length === 0 && <div style={{ color: '#817887', fontSize: 12 }}>目前禮賢館沒有待命人才。</div>}
        {idleAssignments.map(assignment => {
          const talent = getTalent(assignment.talentId) as any;
          return <div key={assignment.talentId} style={{ ...personStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <TalentProfile talent={talent} fallbackName={assignment.talentId} gameYear={state.gameYear} mobile={mobile} />
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              {!generalAssignments.some(general => general.talentId === assignment.talentId) && <button onClick={() => dispatch({ type: 'ASSIGN_TALENT', factionId, talentId: assignment.talentId, role: 'general' })} style={actionButtonStyle}>任將領</button>}
              {Boolean(state.recruitedTalents[assignment.talentId]) && !['royal', 'spirit'].includes(state.recruitedTalents[assignment.talentId]?.source || '') && <button onClick={() => { if (mobile) { setMobileCourtStep(3); setRiskConfirm({ type: 'expel', talentId: assignment.talentId, talentName: talent?.name || assignment.talentId }); } else dispatch({ type: 'EXPEL_IDLE_TALENT', factionId, talentId: assignment.talentId }); }} style={{ ...actionButtonStyle, borderColor: '#8f5a54', color: '#e8aea2' }}>驅逐</button>}
            </div>
          </div>;
        })}
      </div>}

      {courtSubtab === 'generals' && <div style={{ background: '#1a1a2e', border: '1px solid #3e394a', borderRadius: 6, padding: 12 }}>
        <div style={{ color: '#c4a35a', fontSize: 14, fontWeight: 'bold', marginBottom: 6 }}>將領名冊</div>
        <div style={{ color: '#8a8070', fontSize: 11, marginBottom: 8 }}>任命後可在軍府為將領指派所屬中央軍。</div>
        {generalAssignments.map(assignment => {
          const talent = getTalent(assignment.talentId) as any;
          return <div key={assignment.talentId} style={{ ...personStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <TalentProfile talent={talent} fallbackName={assignment.talentId} gameYear={state.gameYear} mobile={mobile} />
            <button onClick={() => dispatch({ type: 'UNASSIGN_TALENT', factionId, talentId: assignment.talentId, role: 'general' })} style={{ ...actionButtonStyle, flexShrink: 0 }}>卸將領</button>
          </div>;
        })}
        {generalAssignments.length === 0 && <div style={{ color: '#817887', fontSize: 12, marginBottom: 8 }}>尚未任命將領。</div>}
        {selectableGeneralTalents.length > 0 && <select defaultValue="" onChange={(e) => e.target.value && dispatch({ type: 'ASSIGN_TALENT', factionId, talentId: e.target.value, role: 'general' })} style={{ marginTop: 8, padding: '5px 8px', width: '100%', background: '#111', border: '1px solid #5b526b', borderRadius: 4, color: '#e8d5b7', fontSize: 12 }}>
          <option value="">任命將領…</option>
          {selectableGeneralTalents.map(talent => <option key={talent.id} value={talent.id}>{talent.name}（{talent.attrs.join('·')}／智謀{'★'.repeat(talent.strategy || 0)}）</option>)}
        </select>}
      </div>}
    </div>
  );
}

// ============ Army Tab ============
function ArmyTab({ factionId }: { factionId: string }) {
  const { state } = useGame();
  const factionArmies = Object.values(state.armies).filter(a => a.factionId === factionId);
  const allowedUnits = FACTION_UNITS[factionId] || [];

  return (
    <div>
      <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 12 }}>
        六軍編制 — 一階1萬、二階3萬、三階7.5萬（上限）｜可獨立指派進攻目標｜兵種依國家限制配置
      </div>
      {factionArmies.map(army => (
        <ArmyCard key={army.id} army={army} allowedUnits={allowedUnits} />
      ))}
    </div>
  );
}

// 兵種單色線條 SVG 圖示
const UnitIconSVG: React.FC<{ unit: string; size?: number }> = ({ unit, size = 18 }) => {
  const color = '#c4a35a';
  const s = size;
  const p = { fill: 'none', stroke: color, strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (unit) {
    case '車兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><rect x="4" y="4" width="16" height="16" rx="2" /><circle cx="8" cy="18" r="2" /><circle cx="16" cy="18" r="2" /><line x1="4" y1="10" x2="20" y2="10" /></g></svg>
    );
    case '步兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><circle cx="12" cy="5" r="2" /><line x1="12" y1="7" x2="12" y2="16" /><line x1="8" y1="10" x2="16" y2="10" /><line x1="12" y1="16" x2="9" y2="21" /><line x1="12" y1="16" x2="15" y2="21" /></g></svg>
    );
    case '火兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><path d="M12 2c1 3-2 4-2 7a4 4 0 0 0 8 0c0-3-3-4-2-7-2 1-3 3-4 5z" /></g></svg>
    );
    case '弓弩兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><path d="M3 12c0-5 4-9 9-9s9 4 9 9" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="12" y1="3" x2="12" y2="12" /><line x1="12" y1="12" x2="16" y2="20" /></g></svg>
    );
    case '水兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><path d="M3 14c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" /><path d="M3 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" /><path d="M8 10c0-3 2-6 4-6s4 3 4 6" /></g></svg>
    );
    case '騎兵': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><path d="M4 18c2-2 4-4 6-8 1-2 3-3 5-3l4 2-2 4-3 1-2 4c-1 2-3 3-5 3z" /><circle cx="16" cy="6" r="1.5" /><line x1="4" y1="20" x2="20" y2="20" /></g></svg>
    );
    case '重裝鐵騎': return (
      <svg width={s} height={s} viewBox="0 0 24 24"><g {...p}><path d="M4 18c2-2 4-4 6-8 1-2 3-3 5-3l4 2-2 4-3 1-2 4c-1 2-3 3-5 3z" /><circle cx="16" cy="6" r="1.5" /><line x1="4" y1="20" x2="20" y2="20" /><path d="M6 4l2 2M8 2l2 2M10 4l2 2" /></g></svg>
    );
    default: return <span style={{ fontSize: s, color }}>{unit[0]}</span>;
  }
};
const UNIT_ICONS: Record<string, string> = {
  '車兵': '車',
  '步兵': '步',
  '火兵': '火',
  '弓弩兵': '弓',
  '水兵': '水',
  '騎兵': '騎',
  '重裝鐵騎': '鐵',
};

// 兵種特殊效果說明
const UNIT_EFFECTS: Record<string, string> = {
  '車兵': '基礎野戰傷害110；破壞城防耐久度提高10%',
  '步兵': '基礎野戰傷害100（基準）',
  '水兵': '對火軍傷害提高20%，整體移動速度提高10%',
  '火兵': '對步兵、騎兵傷害+20%，對重裝騎兵傷害提高30%',
  '弓弩兵': '對步、車、水、騎傷害+20%；野戰先手30傷害，守城射程加成',
  '騎兵': '對步兵、車兵傷害提高20%，整體調動兵馬速度提高20%',
  '重裝鐵騎': '對步兵、騎兵、水兵傷害提高30%，整體調動兵馬速度減少10%',
};

function ArmyCard({ army, allowedUnits }: { army: ArmyState; allowedUnits: string[] }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const [showUnits, setShowUnits] = useState(false);
  const [unitValues, setUnitValues] = useState<Record<string, number>>({});
  const [showDeploy, setShowDeploy] = useState(false);

  const tierInfo = ARMY_TIERS[army.tier - 1];
  const maxTroops = tierInfo.soldiers;
  const faction = state.factions[army.factionId];
  const availableTroops = faction?.troops || 0;
  const canUpgrade = army.tier < ARMY_TIERS.length;
  const upgradeCost = (army.tier + 1) * 2000;

  const assignments = state.courtTalents[army.factionId] || [];
  const generalAssignment = assignments.find(a => a.role === 'general' && a.armyId === army.id);
    const generalTalent = generalAssignment ? (eraTalents.find(t => t.id === generalAssignment.talentId) || state.recruitedTalents[generalAssignment.talentId]) : null;
  const factionTalents = [...eraTalents.filter(t => t.faction === army.factionId), ...Object.values(state.recruitedTalents).filter(t => t.faction === army.factionId)];
  const availableGenerals = factionTalents.filter(t => {
    if ((t as any).unlockYear && state.gameYear < (t as any).unlockYear) return false;
    const isGeneral = assignments.some(a => a.talentId === t.id && a.role === 'general');
    return !isGeneral || (generalAssignment?.talentId === t.id);
  });
  const compositionTotal = Object.values(army.unitComposition).reduce((sum, count) => sum + count, 0);
  const hasCompleteComposition = army.troops > 0 && compositionTotal === army.troops;
  const hasGeneral = Boolean(generalAssignment && generalTalent);
  const trainingReady = hasCompleteComposition && hasGeneral && !army.isMoving;

  // 我方城鎮列表（用於部署）
  const myCities = Object.values(state.cities).filter(c => c.factionId === army.factionId);
  const stationedCity = army.stationedAt ? state.cities[army.stationedAt] : null;

  return (
    <div style={{
      background: '#1a1a2e',
      border: '1px solid #333',
      borderRadius: 6,
      padding: 12,
      marginBottom: 8,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div>
          <span style={{ color: '#e8d5b7', fontSize: 14, fontWeight: 'bold' }}>{army.name}</span>
          <span style={{ color: '#8a8070', fontSize: 11, marginLeft: 8 }}>
            {army.tier}階 · {formatK(army.troops)}/{formatK(maxTroops)}人
          </span>
          {stationedCity && (
            <span style={{ color: '#c4a35a', fontSize: 11, marginLeft: 8 }}>
              駐:{stationedCity.name}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {canUpgrade && (
            <button
              onClick={() => dispatch({ type: 'UPGRADE_ARMY', armyId: army.id })}
              disabled={(faction?.food || 0) < upgradeCost}
              style={{
                padding: '4px 10px',
                background: (faction?.food || 0) >= upgradeCost ? '#3a3a1a' : '#222',
                border: '1px solid #c4a35a66',
                borderRadius: 4,
                color: (faction?.food || 0) >= upgradeCost ? '#c4a35a' : '#555',
                cursor: (faction?.food || 0) >= upgradeCost ? 'pointer' : 'not-allowed',
                fontSize: 12,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >升階(糧{upgradeCost})</button>
          )}
        </div>
      </div>

      {/* 戰力與訓練 */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8, padding: '6px 8px', background: '#111', borderRadius: 4 }}>
        <div>
          <span style={{ color: '#8a8070', fontSize: 11 }}>戰力</span>
          <span style={{ color: '#ffcc00', fontSize: 14, fontWeight: 'bold', marginLeft: 4 }}>{army.power}</span>
          <span style={{ color: '#5a5040', fontSize: 10 }}> /100</span>
        </div>
        {army.isTraining ? (
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 10, color: '#7cc472', marginBottom: 2 }}>訓練中...</div>
            <div style={{ height: 8, background: '#222', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${(army.trainingProgress / 90) * 100}%`,
                background: 'linear-gradient(90deg, #4a8a44, #7cc472)',
                borderRadius: 4,
                transition: 'width 0.3s ease',
              }} />
            </div>
            <div style={{ fontSize: 10, color: '#5a5040', marginTop: 2 }}>
              {Math.floor(army.trainingProgress / 90 * 100)}% — 三個月完成後+10戰力
            </div>
          </div>
        ) : army.power < 100 ? (
          <button
            onClick={() => dispatch({ type: 'START_TRAINING', armyId: army.id })}
            disabled={!trainingReady}
            style={{
              padding: '4px 12px',
              background: trainingReady ? '#2d4a2d' : '#222',
              border: '1px solid #4a8a44',
              borderRadius: 4,
              color: trainingReady ? '#7cc472' : '#555',
              cursor: trainingReady ? 'pointer' : 'not-allowed',
              fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >訓練(3月後+10)</button>
        ) : (
          <span style={{ color: '#7cc472', fontSize: 11 }}>戰力已滿</span>
        )}
      </div>
      {!army.isTraining && army.power < 100 && !trainingReady && (
        <div style={{ color: '#c28b5b', fontSize: 10, marginTop: -4, marginBottom: 8 }}>
          {army.isMoving ? '行軍中不可訓練。' : !hasGeneral ? '請先任命將領後再訓練。' : '請先完成全部兵馬的兵種配置後再訓練。'}
        </div>
      )}

      {/* 兵力分配 - Slider + 數字輸入 */}
      <div style={{ marginBottom: 8, padding: '6px 8px', background: '#111', borderRadius: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ color: '#8a8070', fontSize: 12 }}>兵力分配 <small style={{ color: '#a99a79' }}>目標編制：{formatK(army.targetTroops ?? army.troops)}</small></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="number"
              min={0}
              max={maxTroops}
              value={army.troops}
              onChange={(e) => {
                const val = parseInt(e.target.value) || 0;
                const clamped = Math.max(0, Math.min(maxTroops, val));
                const diff = clamped - army.troops;
                if (diff > 0 && diff <= availableTroops) {
                  dispatch({ type: 'ASSIGN_TROOPS', armyId: army.id, troops: diff });
                } else if (diff < 0) {
                  dispatch({ type: 'ASSIGN_TROOPS', armyId: army.id, troops: diff });
                }
              }}
              style={{
                width: 80, padding: '2px 4px', background: '#1a1a2a', border: '1px solid #4a6a8a',
                borderRadius: 3, color: '#e8d5b7', fontSize: 12, textAlign: 'center',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            />
            <span style={{ color: '#5a5040', fontSize: 11 }}>/ {formatK(maxTroops)}</span>
            <span style={{ color: '#5a5040', fontSize: 10, marginLeft: 4 }}>
              (可加:{formatK(Math.min(maxTroops - army.troops, availableTroops))})
            </span>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={Math.min(maxTroops - army.troops + army.troops, maxTroops)}
          value={army.troops}
          onChange={(e) => {
            const val = parseInt(e.target.value);
            const diff = val - army.troops;
            if (diff > 0 && diff <= availableTroops) {
              dispatch({ type: 'ASSIGN_TROOPS', armyId: army.id, troops: diff });
            } else if (diff < 0) {
              dispatch({ type: 'ASSIGN_TROOPS', armyId: army.id, troops: diff });
            }
          }}
          style={{ width: '100%', accentColor: '#c4a35a' }}
        />
      </div>

      {/* 將領 */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <span style={{ color: '#8a8070', fontSize: 12 }}>將領：</span>
        {generalTalent ? (
          <>
            <span style={{ color: '#c4a35a', fontSize: 12 }}>{generalTalent.name}</span>
            <span style={{ color: '#8a8070', fontSize: 11 }}>
              ({generalTalent.attrs.join('·')})
            </span>
            <button
              onClick={() => dispatch({ type: 'UNASSIGN_TALENT', factionId: army.factionId, talentId: generalTalent.id, role: 'general' })}
              style={{
                padding: '2px 8px', background: '#333', border: '1px solid #555',
                borderRadius: 4, color: '#aaa', cursor: 'pointer', fontSize: 11,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >卸任</button>
          </>
        ) : (
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                dispatch({ type: 'ASSIGN_TALENT', factionId: army.factionId, talentId: e.target.value, role: 'general', armyId: army.id });
              }
            }}
            style={{
              padding: '4px 8px', background: '#111', border: '1px solid #444',
              borderRadius: 4, color: '#e8d5b7', fontSize: 12,
            }}
          >
            <option value="">選擇將領...</option>
            {availableGenerals.map(t => (
              <option key={t.id} value={t.id}>{t.name} ({t.attrs.join('·')})</option>
            ))}
          </select>
        )}
      </div>

      {/* 兵種配置 - Slider + 數字輸入 + 效果說明 */}
      <div style={{ marginBottom: 8 }}>
        <button
          onClick={() => setShowUnits(!showUnits)}
          style={{
            padding: '4px 10px', background: '#1a2a3a', border: '1px solid #4a6a8a',
            borderRadius: 4, color: '#7a9aca', cursor: 'pointer', fontSize: 12,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >{showUnits ? '收起兵種' : '配置兵種'}</button>
        {Object.keys(army.unitComposition).length > 0 && (
          <span style={{ color: '#8a8070', fontSize: 11, marginLeft: 8 }}>
            {Object.entries(army.unitComposition).filter(([,v]) => v > 0).map(([k,v]) => `${UNIT_ICONS[k] || ''}${k}:${v}`).join('  ')}
          </span>
        )}
      </div>

      {showUnits && (() => {
        const currentValues: Record<string, number> = {};
        for (const unit of allowedUnits) {
          currentValues[unit] = unitValues[unit] !== undefined ? unitValues[unit] : (army.unitComposition[unit] || 0);
        }
        const totalAllocated = Object.values(currentValues).reduce((a, b) => a + b, 0);
        const remaining = army.troops - totalAllocated;
        return (
        <div style={{ background: '#111', padding: 8, borderRadius: 4, marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11 }}>
            <span style={{ color: '#c4b89a' }}>已配置：{formatK(totalAllocated)}</span>
            <span style={{ color: remaining < 0 ? '#e8654a' : '#7cc472' }}>剩餘：{formatK(remaining)} / {formatK(army.troops)}</span>
          </div>
          {allowedUnits.map(unit => {
            const otherTotal = Object.entries(currentValues).filter(([k]) => k !== unit).reduce((a, [,v]) => a + v, 0);
            const unitMax = Math.max(0, army.troops - otherTotal);
            return (
            <div key={unit} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 2 }}>
                <UnitIconSVG unit={unit} size={18} />
                <span style={{ color: '#c4b89a', fontSize: 12, flex: 1 }}>{unit}</span>
                <input
                  type="number"
                  min={0}
                  max={unitMax}
                  value={currentValues[unit]}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(unitMax, parseInt(e.target.value) || 0));
                    setUnitValues({ ...unitValues, [unit]: val });
                  }}
                  style={{
                    width: 70, padding: '2px 4px', background: '#1a1a2a', border: '1px solid #4a6a8a',
                    borderRadius: 3, color: '#e8d5b7', fontSize: 12, textAlign: 'center',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                />
                <span style={{ color: '#5a5040', fontSize: 10, minWidth: 50 }}>/{formatK(unitMax)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={unitMax}
                value={currentValues[unit]}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setUnitValues({ ...unitValues, [unit]: val });
                }}
                style={{ width: '100%', accentColor: '#4a6a8a' }}
              />
              <div style={{ color: '#6a8a6a', fontSize: 10, marginTop: 2, lineHeight: 1.3 }}>
                {UNIT_EFFECTS[unit] || ''}
              </div>
            </div>
            );
          })}
          {remaining < 0 && (
            <div style={{ color: '#e8654a', fontSize: 11, textAlign: 'center', marginBottom: 4 }}>
              超出總兵馬限制！
            </div>
          )}
          <button
            onClick={() => {
              const comp: Record<string, number> = {};
              for (const unit of allowedUnits) {
                const val = unitValues[unit] !== undefined ? unitValues[unit] : (army.unitComposition[unit] || 0);
                if (val > 0) comp[unit] = val;
              }
              dispatch({ type: 'SET_UNIT_COMPOSITION', armyId: army.id, composition: comp });
              setShowUnits(false);
              setUnitValues({});
            }}
            disabled={remaining < 0}
            style={{
              marginTop: 4, padding: '4px 10px', background: remaining < 0 ? '#333' : '#2d4a2d', border: '1px solid #4a8a44',
              borderRadius: 4, color: remaining < 0 ? '#666' : '#7cc472', cursor: remaining < 0 ? 'not-allowed' : 'pointer', fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >確認配置</button>
        </div>
        );
      })()}

      {/* 部署軍隊 */}
      <div style={{ marginBottom: 8, display: 'flex', gap: 6 }}>
        <button
          onClick={() => setShowDeploy(!showDeploy)}
          disabled={army.isTraining}
          style={{
            padding: '4px 10px',
            background: army.isTraining ? '#222' : '#1a2a3a',
            border: '1px solid #4a6a8a',
            borderRadius: 4,
            color: army.isTraining ? '#555' : '#7a9aca',
            cursor: army.isTraining ? 'not-allowed' : 'pointer',
            fontSize: 12,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >{showDeploy ? '收起部署' : '部署到城鎮'}</button>
        {army.isMoving && (
          <button
            onClick={() => dispatch({ type: 'CANCEL_MARCH', armyId: army.id })}
            style={{
              padding: '4px 10px',
              background: '#3a1a1a',
              border: '1px solid #8a4a4a',
              borderRadius: 4,
              color: '#ca7a7a',
              cursor: 'pointer',
              fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >取消行軍</button>
        )}
      </div>

      {showDeploy && (
        <div style={{ background: '#111', padding: 8, borderRadius: 4, marginBottom: 8 }}>
          <div style={{ color: '#8a8070', fontSize: 11, marginBottom: 4 }}>選擇部署城鎮：</div>
          {myCities.map(city => (
            <button
              key={city.id}
              onClick={() => {
                dispatch({ type: 'DEPLOY_ARMY', armyId: army.id, cityId: city.id });
                setShowDeploy(false);
              }}
              style={{
                width: '100%',
                padding: '4px 8px',
                margin: '2px 0',
                background: army.stationedAt === city.id ? '#3a2a1a' : 'rgba(0,0,0,0.2)',
                border: `1px solid ${army.stationedAt === city.id ? '#c4a35a' : '#333'}`,
                borderRadius: 4,
                color: army.stationedAt === city.id ? '#c4a35a' : '#e8d5b7',
                cursor: 'pointer',
                fontSize: 12,
                textAlign: 'left',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >
              {army.stationedAt === city.id ? '★ ' : ''}{city.name}{city.isCapital ? ' (首都)' : ''}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ color: '#8a8070', fontSize: 12 }}>進攻目標：</span>
        {army.targetNodeId ? (
          <>
            <span style={{ color: '#e44', fontSize: 12 }}>{state.cities[army.targetNodeId]?.name || army.targetNodeId}</span>
            <button
              onClick={() => dispatch({ type: 'SET_ARMY_TARGET', armyId: army.id, targetNodeId: null })}
              style={{
                padding: '2px 8px', background: '#333', border: '1px solid #555',
                borderRadius: 4, color: '#aaa', cursor: 'pointer', fontSize: 11,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}
            >取消</button>
          </>
        ) : (
          <span style={{ color: '#5a5040', fontSize: 11 }}>未指派</span>
        )}
      </div>
    </div>
  );
}

// ============ Academy Tab ============
function AcademyTab() {
  const { state, dispatch } = useGame();
  const visitors = state.academyVisitors;
  const playerFactionId = state.playerFactionId!;
  const talentCount = getFactionTalentCount(state, playerFactionId);
  const isTalentCapacityFull = talentCount >= TALENT_CAPACITY;

  return (
    <div>
      <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 12 }}>
        學府 — 每月有新人才到訪，可選擇接納或送走。接納後列入禮賢館，須在朝堂補入空缺職位才成為朝臣。
      </div>
      <div style={{ marginBottom: 10, padding: '7px 9px', borderRadius: 5, border: `1px solid ${isTalentCapacityFull ? '#a85e56' : '#5d5135'}`, background: isTalentCapacityFull ? 'rgba(124,51,45,.14)' : 'rgba(98,76,37,.13)', color: isTalentCapacityFull ? '#f0a398' : '#d9c58e', fontSize: 11 }}>
        禮賢館人才總容量：<strong className="num-rounded">{talentCount}/{TALENT_CAPACITY}</strong>{isTalentCapacityFull ? '　名額已滿，暫時無法接納來訪人才。' : '　朝臣、將領與禮賢館人才合計。'}
      </div>
      {visitors.length === 0 ? (
        <div style={{ color: '#5a5040', fontSize: 13, textAlign: 'center', padding: 20 }}>
          目前無人才到訪，下個月將有新人才來訪。
        </div>
      ) : (
        visitors.map(visitor => (
          <div key={visitor.id} style={{
            background: '#1a1a2e',
            border: '1px solid #333',
            borderRadius: 6,
            padding: 12,
            marginBottom: 8,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ color: '#e8d5b7', fontSize: 14, fontWeight: 'bold' }}>
                  {visitor.name}
                </span>
                {visitor.age && <span style={{ color: '#aaa', fontSize: 11, marginLeft: 6 }}>{visitor.age}歲</span>}
                <span style={{ color: '#8a8070', fontSize: 11, marginLeft: 8 }}>
                  {visitor.attrs.map(a => {
                    const color = a === '神' ? '#ffd700' : a === '兵' ? '#e44' : a === '法' ? '#4af' : '#4a9';
                    return <span key={a} style={{ color, marginLeft: 2 }}>{a}</span>;
                  })}
                </span>
                {visitor.strategy && (
                  <span style={{ color: '#ffd700', fontSize: 11, marginLeft: 8 }}>
                    智謀 {'★'.repeat(visitor.strategy)}
                  </span>
                )}
                <span style={{ color: '#5a5040', fontSize: 11, marginLeft: 8 }}>
                  到訪：公元{visitor.arrivedYear}年{visitor.arrivedMonth}月
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => dispatch({ type: 'RECRUIT_VISITOR', visitorId: visitor.id })}
                  disabled={isTalentCapacityFull}
                  style={{
                    padding: '4px 10px', background: '#2d4a2d', border: '1px solid #4a8a44',
                    borderRadius: 4, color: '#7cc472', cursor: isTalentCapacityFull ? 'not-allowed' : 'pointer', opacity: isTalentCapacityFull ? 0.42 : 1, fontSize: 12,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >接納</button>
                <button
                  onClick={() => dispatch({ type: 'DISMISS_VISITOR', visitorId: visitor.id })}
                  style={{
                    padding: '4px 10px', background: '#333', border: '1px solid #555',
                    borderRadius: 4, color: '#aaa', cursor: 'pointer', fontSize: 12,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >送走</button>
              </div>
            </div>
	            <TalentAbilityBars talent={visitor} />
	            {visitor.biography && (
              <div style={{ color: '#7a7060', fontSize: 11, marginTop: 6, lineHeight: 1.5, padding: '4px 8px', background: '#111', borderRadius: 4, borderLeft: '2px solid #555' }}>
                {visitor.biography}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ============ Bureau Tab (計府) ============
function BureauTab({ factionId }: { factionId: string }) {
  const { state, dispatch } = useGame();
  const faction = state.factions[factionId];
  if (!faction) return null;

  const factionCities = faction.cities
    .map(cid => state.cities[cid])
    .filter(Boolean);

  const factionArmies = Object.values(state.armies).filter(a => a.factionId === factionId);

  // 計算城防狀態
  const getDefenseStatus = (city: typeof factionCities[0]) => {
    const ratio = city.durability / city.maxDurability;
    if (ratio >= 0.8) return { text: '堅固', color: '#7cc472' };
    if (ratio >= 0.5) return { text: '受損', color: '#f9a825' };
    if (ratio >= 0.2) return { text: '危急', color: '#e8654a' };
    return { text: '將破', color: '#ff4444' };
  };

  // 計算人口增加速度（每年）
  const getPopGrowthPerYear = (city: typeof factionCities[0]) => {
    const multiplier = Math.pow(2, city.level - 1);
    return Math.round(GAME_CONSTANTS.CITY_BASE_TROOP_PRODUCTION * multiplier);
  };

  // 計算兵馬徵召速度（每年）
  const getTroopRecruitPerYear = (city: typeof factionCities[0]) => {
    return Math.round(getPopGrowthPerYear(city) * (city.corveeRate ?? 15) / 100);
  };

  // 找到駐守此城市的軍隊
  const getStationedArmies = (cityId: string) => {
    return factionArmies.filter(a => a.stationedAt === cityId && !a.isMoving);
  };

  // 計算國家平均穩定度
  const avgStability = factionCities.length > 0
    ? Math.round(factionCities.reduce((sum, c) => sum + (c.stability ?? 100), 0) / factionCities.length)
    : 100;

  return (
    <div style={{ maxHeight: 480, overflowY: 'auto', paddingRight: 4 }}>
      <div style={{ marginBottom: 12, textAlign: 'center' }}>
        <h3 style={{ color: '#e8d5b7', fontSize: 16, fontFamily: "'EduLishu', 'Noto Serif TC', serif", marginBottom: 4 }}>計府 — 天下政況</h3>
        <div style={{ color: '#8a8070', fontSize: 11 }}>總人口：{formatK(Math.round(factionCities.reduce((sum, c) => sum + (c.population || 0), 0)))}　總兵馬：{formatK(faction.troops)}</div>
        <div style={{ color: avgStability >= 70 ? '#7cc472' : avgStability >= 50 ? '#f9a825' : '#e8654a', fontSize: 12, fontWeight: 700, marginTop: 4 }}>
          國家穩定度：{avgStability}%
        </div>
      </div>

      {factionCities.map(city => {
        const defense = getDefenseStatus(city);
        const popGrowth = getPopGrowthPerYear(city);
        const troopRecruit = getTroopRecruitPerYear(city);
        const stationedArmies = getStationedArmies(city.nodeId);
        const currentMonthIndex = state.gameYear * 12 + state.gameMonth;
        const stabilityCooldownRemaining = Math.max(0, (city.stabilityActionCooldownUntil ?? currentMonthIndex) - currentMonthIndex);
        const stabilityActionCoolingDown = stabilityCooldownRemaining > 0;
        const cannotSuppress = stabilityActionCoolingDown || faction.troops < 500;
        const cannotPacify = stabilityActionCoolingDown || faction.food < 3000;
        return (
          <div key={city.id} style={{
            background: '#1a1a1a', borderRadius: 6, padding: 10, marginBottom: 8,
            border: '1px solid #333',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ color: '#e8d5b7', fontSize: 13, fontFamily: "'EduLishu', 'Noto Serif TC', serif", fontWeight: 700 }}>
                {city.name}{city.isCapital ? '（都城）' : ''}
              </span>
              <span style={{ fontSize: 10, color: '#8a8070' }}>Lv.{city.level}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 11, color: '#a8a090' }}>
              <div>人口：<span style={{ color: '#e8d5b7' }}>{formatK(Math.round(city.population || 0))}</span></div>
              <div>人口增長：<span style={{ color: '#7cc472' }}>+{formatK(popGrowth)}/年</span></div>
              <div>守軍：<span style={{ color: '#e8d5b7' }}>{formatK(city.garrisonTroops)}</span></div>
              <div>城防：<span style={{ color: defense.color }}>{defense.text}（{formatK(Math.round(city.durability))}/{formatK(city.maxDurability)}）</span></div>
              <div>徵兵：<span style={{ color: '#f9a825' }}>+{formatK(troopRecruit)}/年</span></div>
              <div>駐軍：<span style={{ color: stationedArmies.length > 0 ? '#7cc472' : '#666' }}>{stationedArmies.length > 0 ? stationedArmies.map(a => a.name).join(', ') : '無'}</span></div>
              <div>穩定度：<span style={{ color: (city.stability ?? 100) >= 70 ? '#7cc472' : (city.stability ?? 100) >= 50 ? '#f9a825' : '#e8654a', fontWeight: 700 }}>{city.stability ?? 100}%</span></div>
              <div>狀態：<span style={{ color: city.isConquered ? '#e8654a' : '#7cc472' }}>{city.isConquered ? '新征服' : '安定'}</span></div>
            </div>

            {/* 穩定度進度條 */}
            <div style={{ marginTop: 4, width: '100%', height: 6, background: 'rgba(0,0,0,0.5)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${city.stability ?? 100}%`,
                height: '100%',
                background: (city.stability ?? 100) >= 70 ? 'linear-gradient(90deg, #4caf50, #66bb6a)' : (city.stability ?? 100) >= 50 ? 'linear-gradient(90deg, #f9a825, #ffb74d)' : 'linear-gradient(90deg, #e8654a, #ff5722)',
                borderRadius: 3,
                transition: 'width 0.3s ease',
              }} />
            </div>

            {stabilityActionCoolingDown && <div style={{ marginTop: 5, color: '#d8b66f', fontSize: 10 }}>
              鎮撫／安撫冷卻中，尚餘 {stabilityCooldownRemaining} 個月。
            </div>}

            {/* 鎮撫與安撫按鈕 */}
            {city.isConquered && (city.stability ?? 100) < 100 && (
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <button
                  onClick={() => dispatch({ type: 'SUPPRESS_CITY', cityId: city.id, armyId: factionArmies[0]?.id || '' })}
                  disabled={cannotSuppress}
                  style={{
                    padding: '3px 8px', fontSize: 10, borderRadius: 4, cursor: cannotSuppress ? 'not-allowed' : 'pointer',
                    background: cannotSuppress ? 'rgba(100,100,100,0.3)' : 'rgba(232,101,74,0.2)',
                    border: '1px solid #c4a35a55', color: cannotSuppress ? '#555' : '#e8d5b7',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {stabilityActionCoolingDown ? `鎮撫（冷卻${stabilityCooldownRemaining}月）` : '鎮撫（-500兵馬 +10%穩定）'}
                </button>
                <button
                  onClick={() => dispatch({ type: 'PACIFY_CITY', cityId: city.id })}
                  disabled={cannotPacify}
                  style={{
                    padding: '3px 8px', fontSize: 10, borderRadius: 4, cursor: cannotPacify ? 'not-allowed' : 'pointer',
                    background: cannotPacify ? 'rgba(100,100,100,0.3)' : 'rgba(124,196,114,0.2)',
                    border: '1px solid #c4a35a55', color: cannotPacify ? '#555' : '#e8d5b7',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  {stabilityActionCoolingDown ? `安撫（冷卻${stabilityCooldownRemaining}月）` : '安撫（-3000糧草 +10%穩定）'}
                </button>
              </div>
            )}

            {/* 傜役率調整 */}
            <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid #333' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ color: '#c4b89a', fontSize: 11 }}>傜役率</span>
                <span style={{ color: city.corveeRate > 15 ? '#e8654a' : city.corveeRate < 10 ? '#7cc472' : '#f9a825', fontSize: 12, fontWeight: 700 }}>
                  {city.corveeRate ?? 15}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={city.corveeRate ?? 15}
                onChange={(e) => {
                  dispatch({ type: 'SET_CORVEE_RATE', cityId: city.id, rate: parseInt(e.target.value) });
                }}
                style={{ width: '100%', accentColor: '#4a6a8a' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#555' }}>
                <span>0%</span><span>10%</span><span>20%</span>
              </div>
              <div style={{ fontSize: 10, color: '#666', marginTop: 2 }}>
                傜役率越高徵兵越多，但人口消耗越大。預設15%。
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const POLICY_EFFECT_META: Record<string, { label: string; unit: string; tone: 'positive' | 'negative' }> = {
  popGrowthBonus: { label: '人口成長', unit: '%', tone: 'positive' },
  foodGrowthBonus: { label: '糧食成長', unit: '%', tone: 'positive' },
  stabilityBonus: { label: '穩定度', unit: '', tone: 'positive' },
  diplomacyBonus: { label: '外交成功率', unit: '%', tone: 'positive' },
  survivalRateBonus: { label: '軍隊生還率', unit: '%', tone: 'positive' },
  combatPowerBonus: { label: '軍隊戰力', unit: '%', tone: 'positive' },
  tacticBonus: { label: '謀略效果', unit: '%', tone: 'positive' },
  ministerPowerBonus: { label: '朝臣能力', unit: '%', tone: 'positive' },
  policySpeedBonus: { label: '政策與任務速度', unit: '%', tone: 'positive' },
  marchSpeedBonus: { label: '行軍速度', unit: '%', tone: 'positive' },
  cityDurabilityBonus: { label: '城池耐久', unit: '%', tone: 'positive' },
  stabilityPenalty: { label: '穩定度', unit: '', tone: 'negative' },
  combatPowerPenalty: { label: '軍隊戰力', unit: '%', tone: 'negative' },
  popGrowthPenalty: { label: '人口成長', unit: '%', tone: 'negative' },
  foodGrowthPenalty: { label: '糧食成長', unit: '%', tone: 'negative' },
};

function describePolicyEffects(policy: PolicyDef, tone: 'positive' | 'negative') {
  return Object.entries(policy.effects)
    .filter(([key, value]) => Boolean(value) && POLICY_EFFECT_META[key]?.tone === tone)
    .map(([key, value]) => `${POLICY_EFFECT_META[key].label}${tone === 'positive' ? '+' : '−'}${value}${POLICY_EFFECT_META[key].unit}`);
}

export function PolicyDetailDialog({
  policy, playerFood, activeProgress, completed, locked, ministers, busyMinisterIds = [], selectedMinisterId, onSelectMinister, onClose, onStart,
}: {
  policy: PolicyDef;
  playerFood: number;
  activeProgress?: number;
  completed: boolean;
  locked: boolean;
  ministers: Array<{ id: string; name: string; attrs: string[]; strategy: number }>;
  busyMinisterIds?: string[];
  selectedMinisterId: string | null;
  onSelectMinister: (ministerId: string | null) => void;
  onClose: () => void;
  onStart: () => void;
}) {
  const canStart = playerFood >= policy.cost && Boolean(selectedMinisterId) && !busyMinisterIds.includes(selectedMinisterId || '');
  return <div role="dialog" aria-modal="true" aria-label={`${policy.name}政策詳情`} style={{ position: 'absolute', inset: 0, zIndex: 4, padding: 20, background: 'rgba(8,6,14,.94)', backdropFilter: 'blur(8px)', overflowY: 'auto' }}>
    <div style={{ maxWidth: 520, margin: '8px auto', border: '1px solid #d6b667', borderRadius: 10, background: 'linear-gradient(160deg, rgba(48,36,24,.98), rgba(20,17,32,.99))', boxShadow: '0 16px 42px rgba(0,0,0,.58)', padding: 18 }}>
      <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
        <div><div style={{ color: '#f1d58c', fontSize: 19, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>{policy.name}</div><div style={{ color: '#b5a283', fontSize: 12, marginTop: 4 }}>{policy.description}</div></div>
        <button onClick={onClose} aria-label="關閉政策詳情" style={{ background: 'rgba(255,255,255,.06)', border: '1px solid #7b6844', borderRadius: 5, color: '#d6c19a', cursor: 'pointer', padding: '3px 8px', fontSize: 16 }}>×</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9, marginBottom: 12 }}>
        <div style={{ padding: 9, borderRadius: 6, background: 'rgba(83,126,84,.16)', border: '1px solid rgba(112,163,112,.44)' }}><div style={{ color: '#88c58a', fontSize: 11, marginBottom: 4 }}>正面效果</div><div style={{ color: '#e6eadc', fontSize: 12, lineHeight: 1.65 }}>{describePolicyEffects(policy, 'positive').join('、') || '無直接增益'}</div></div>
        <div style={{ padding: 9, borderRadius: 6, background: 'rgba(150,74,68,.16)', border: '1px solid rgba(193,104,94,.44)' }}><div style={{ color: '#e08e83', fontSize: 11, marginBottom: 4 }}>負面效果</div><div style={{ color: '#f0ddd8', fontSize: 12, lineHeight: 1.65 }}>{describePolicyEffects(policy, 'negative').join('、') || '無直接代價'}</div></div>
      </div>
      <div style={{ padding: '9px 10px', border: '1px solid rgba(196,163,90,.35)', borderRadius: 6, color: '#d7c9ab', fontSize: 12, lineHeight: 1.8 }}><div>執行門檻：需 <strong style={{ color: '#efcf7e' }}>{policy.requiredAttr}</strong> 屬性朝臣{policy.prerequisite ? `；前置政策「${POLICY_TREES.find(item => item.id === policy.prerequisite)?.name || '未知'}」` : '；無前置政策'}</div><div>消耗成本：<strong style={{ color: playerFood >= policy.cost ? '#efcf7e' : '#ef968e' }}>{policy.cost.toLocaleString()} 糧草</strong>　執行時間：{Math.round(policy.duration / 30)} 個月</div></div>
      {activeProgress !== undefined && <div style={{ marginTop: 12, color: '#e2c879', fontSize: 12 }}>目前執行進度：{Math.floor(activeProgress)}%</div>}
      {completed && <div style={{ marginTop: 12, color: '#8dca8f', fontSize: 12 }}>此政策已完成實施。</div>}
      {locked && <div style={{ marginTop: 12, color: '#d89882', fontSize: 12 }}>尚未完成前置政策，暫不可實施。</div>}
      {!completed && activeProgress === undefined && !locked && <div style={{ marginTop: 14 }}><label style={{ display: 'block', color: '#d9c498', fontSize: 12, marginBottom: 6 }}>指派朝臣（依智略排序；僅限已任官朝臣，執行期間不可處理其他任務）</label>{ministers.length === 0 ? <div style={{ padding: '8px 10px', border: '1px solid #795d48', borderRadius: 5, color: '#d8ad8d', background: 'rgba(90,58,38,.24)', fontSize: 12, lineHeight: 1.55 }}>尚無符合屬性的已任官朝臣。請先前往朝堂，從禮賢館任命人才至官職。</div> : <><select value={selectedMinisterId || ''} onChange={(event) => onSelectMinister(event.target.value || null)} style={{ width: '100%', padding: '8px 9px', background: '#1d1725', border: '1px solid #8b7140', borderRadius: 5, color: '#f0e0bf', fontSize: 13 }}><option value="">選擇符合屬性的朝臣</option>{ministers.map(talent => <option key={talent.id} value={talent.id} disabled={busyMinisterIds.includes(talent.id)}>{talent.name}（智略{talent.strategy}・{talent.attrs.join('')}）{busyMinisterIds.includes(talent.id) ? '（忙碌中）' : ''}</option>)}</select><button disabled={!canStart} onClick={onStart} style={{ width: '100%', marginTop: 10, padding: '8px 12px', background: canStart ? 'linear-gradient(180deg, #72512b, #42301e)' : '#25232a', border: `1px solid ${canStart ? '#e0bc64' : '#56515b'}`, borderRadius: 6, color: canStart ? '#ffe3a2' : '#88818f', cursor: canStart ? 'pointer' : 'not-allowed', fontFamily: "'EduLishu', 'Noto Serif TC', serif", fontSize: 14 }}>指派朝臣並施行</button></>}</div>}
    </div>
  </div>;
}

// ============ Policy Tab (政策律令) ============
function PolicyTab({ factionId, mobile = false }: { factionId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const [selectedMinisterForPolicy, setSelectedMinisterForPolicy] = useState<string | null>(null);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);
  const [mobilePolicyStep, setMobilePolicyStep] = useState(1);
  const [showPolicyConfirm, setShowPolicyConfirm] = useState(false);
  const [expandedPolicyId, setExpandedPolicyId] = useState<string | null>(null);
  const playerFaction = state.factions[factionId];
  if (!playerFaction) return null;

  const completedPolicies = state.completedPolicies[factionId] || [];
  const activePolicies = Object.values(state.activePolicies).filter(p => p.factionId === factionId);

  // 政策只能由已任官朝臣主持；禮賢館人才須先補入官職。
  const factionTalents = eraTalents.filter(t => t.faction === factionId);
  const dynamicTalents = Object.values(state.recruitedTalents).filter(t => t.faction === factionId);
  const allTalents = [...factionTalents, ...dynamicTalents];
  const assignments = state.courtTalents[factionId] || [];
  const appointedMinisterIds = new Set(assignments.filter(a => a.role === 'minister').map(a => a.talentId));
  const availableMinisters = allTalents.filter(t => appointedMinisterIds.has(t.id));
  const selectedPolicy = selectedPolicyId ? POLICY_TREES.find(policy => policy.id === selectedPolicyId) || null : null;
  const selectedPolicyActive = selectedPolicy ? activePolicies.find(policy => policy.policyId === selectedPolicy.id) : undefined;
  const selectedPolicyLocked = Boolean(selectedPolicy && !completedPolicies.includes(selectedPolicy.id) && !selectedPolicyActive && selectedPolicy.prerequisite && !completedPolicies.includes(selectedPolicy.prerequisite));
  const eligibleSelectedMinisters = selectedPolicy
    ? availableMinisters
      .filter(talent => talent.attrs.some(attr => selectedPolicy.requiredAttr.includes(attr)))
      .sort((a, b) => (b.strategy || 0) - (a.strategy || 0) || a.name.localeCompare(b.name))
      .map(talent => ({ ...talent, strategy: talent.strategy || 0 }))
    : [];

  const treeStyle: React.CSSProperties = {
    border: '1px solid #c4a35a44',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    background: 'rgba(20,15,30,0.6)',
  };

  const policyCardStyle = (completed: boolean, locked: boolean, active: boolean): React.CSSProperties => ({
    border: `1px solid ${completed ? '#4a7a4a' : active ? '#c4a35a' : locked ? '#444' : '#c4a35a66'}`,
    borderRadius: 6,
    padding: 12,
    marginBottom: 8,
    background: completed ? 'rgba(30,60,30,0.3)' : active ? 'rgba(60,50,20,0.3)' : locked ? 'rgba(20,20,20,0.3)' : 'rgba(30,25,40,0.5)',
    opacity: locked ? 0.5 : 1,
  });

  // 樹狀縮排：根據 level 和 prerequisite 計算縮排深度
  const getDepth = (policy: PolicyDef): number => {
    if (!policy.prerequisite) return 0;
    const parent = POLICY_TREES.find(p => p.id === policy.prerequisite);
    if (!parent) return 0;
    return getDepth(parent) + 1;
  };

  // 遞迴渲染政策樹節點
  const renderPolicyNode = (policy: PolicyDef, isLast: boolean, ancestors: boolean[]): React.ReactNode => {
    const completed = completedPolicies.includes(policy.id);
    const active = activePolicies.some(ap => ap.policyId === policy.id);
    const locked = !completed && !active && !!policy.prerequisite && !completedPolicies.includes(policy.prerequisite);
    const activePolicy = activePolicies.find(ap => ap.policyId === policy.id);
    const depth = getDepth(policy);
    const children = POLICY_TREES.filter(p => p.prerequisite === policy.id);

    // 樹狀圖前綴符號
    const prefix = depth === 0 ? '' : ancestors.map(a => a ? '│  ' : '   ').join('') + (isLast ? '└─ ' : '├─ ');

    return (
      <div key={policy.id}>
        <div
          style={{ ...policyCardStyle(completed, locked, active), cursor: 'pointer', transition: 'transform 160ms ease-out, border-color 160ms ease-out' }}
          onClick={() => {
            setSelectedPolicyId(policy.id);
            setSelectedMinisterForPolicy(null);
            if (mobile) setMobilePolicyStep(2);
          }}
          title="點擊查看政策詳情"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: '#555', fontSize: 13, fontFamily: 'monospace', whiteSpace: 'pre' }}>{prefix}</span>
              <span style={{ color: completed ? '#6a9a6a' : active ? '#c4a35a' : locked ? '#666' : '#c4a35a', fontSize: 14, fontWeight: 'bold' }}>
                {completed ? '✓ ' : active ? '⏳ ' : locked ? '🔒 ' : ''}{policy.name}
              </span>
              <span style={{ color: '#666', fontSize: 11, marginLeft: 8 }}>{['一', '二', '三'][policy.level - 1] || policy.level}級</span>
              <span style={{ color: '#8a7a5a', fontSize: 11, marginLeft: 8 }}>{policy.cost}糧</span>
            </div>
            <span style={{ color: '#b9a16a', fontSize: 11 }}>{completed ? '已完成' : active ? '執行中' : locked ? '未解鎖' : '查看詳情'}</span>
          </div>
          {mobile && <button className="mobile-court-detail-toggle" aria-expanded={expandedPolicyId === policy.id} onClick={(event) => { event.stopPropagation(); setExpandedPolicyId((current) => current === policy.id ? null : policy.id); }}>{expandedPolicyId === policy.id ? '收起政策詳情' : '展開政策詳情'}</button>}
          {(!mobile || expandedPolicyId === policy.id) && <div className={mobile ? 'mobile-court-detail-foldout' : undefined}>
            <div style={{ color: '#8a8070', fontSize: 11, marginTop: 4, marginLeft: depth * 24 }}>
              {policy.description}
            </div>
            <div style={{ color: '#666', fontSize: 10, marginTop: 4, marginLeft: depth * 24 }}>
              需要{policy.requiredAttr}屬性人才{policy.prerequisite ? ` · 前置：${POLICY_TREES.find(p => p.id === policy.prerequisite)?.name || ''}` : ''}
            </div>
          </div>}
          {active && activePolicy && (
            <div style={{ marginTop: 6, marginLeft: depth * 24 }}>
              <div style={{ background: '#222', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                <div style={{ width: `${activePolicy.progress}%`, background: '#c4a35a', height: '100%', transition: 'width 0.3s' }} />
              </div>
              <div style={{ color: '#8a8070', fontSize: 10, marginTop: 2 }}>
                進度：{Math.floor(activePolicy.progress)}%
              </div>
            </div>
          )}
        </div>
        {children.map((child, idx) => renderPolicyNode(child, idx === children.length - 1, [...ancestors, !isLast]))}
      </div>
    );
  };

  return (
    <div>
      {mobile && <><MobileActionSteps label="政策手機操作步驟" steps={['選擇政策', '檢視詳情', '指派施行']} activeStep={mobilePolicyStep} onSelect={setMobilePolicyStep} /><div className="mobile-subflow">目前：<b>第 {mobilePolicyStep} 步</b>　{mobilePolicyStep === 1 ? '從政策樹選擇目標。' : mobilePolicyStep === 2 ? '確認效果、前置與成本。' : '選擇符合條件的朝臣，再確認施行。'}</div></>}
      <div style={{ color: '#c4a35a', fontSize: 14, marginBottom: 12, textAlign: 'center' }}>
        政策律令 · 每級成本遞增（5000/10000/15000糧），耗時半年執行
      </div>
      <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 16, textAlign: 'center' }}>
        執行政策需指派對應屬性人才，政策執行期間朝臣無法執行其他任務。當前糧草：{Math.floor(playerFaction.food)}
      </div>

      {(['confucian', 'legalist', 'military'] as const).map(treeKey => {
        const treeNames: Record<string, { name: string; color: string }> = {
          confucian: { name: '儒家政策樹', color: '#4a7aaa' },
          legalist: { name: '法家政策樹', color: '#aa4a4a' },
          military: { name: '兵家政策樹', color: '#4a8a4a' },
        };
        const treeInfo = treeNames[treeKey];
        // 取得根節點（無 prerequisite 的政策）
        const rootPolicies = POLICY_TREES.filter((p: PolicyDef) => p.tree === treeKey && !p.prerequisite);

        return (
          <div key={treeKey} style={treeStyle}>
            <div style={{ color: treeInfo.color, fontSize: 16, fontWeight: 'bold', marginBottom: 12, textAlign: 'center' }}>
              {treeInfo.name}
            </div>
            {rootPolicies.map((root, idx) => renderPolicyNode(root, idx === rootPolicies.length - 1, []))}
          </div>
        );
      })}
      {selectedPolicy && <PolicyDetailDialog
        policy={selectedPolicy}
        playerFood={playerFaction.food}
        activeProgress={selectedPolicyActive?.progress}
        completed={completedPolicies.includes(selectedPolicy.id)}
        locked={selectedPolicyLocked}
        ministers={eligibleSelectedMinisters}
        busyMinisterIds={eligibleSelectedMinisters.filter((talent) => state.talentAssignments[talent.id]).map((talent) => talent.id)}
        selectedMinisterId={selectedMinisterForPolicy}
        onSelectMinister={(ministerId) => { setSelectedMinisterForPolicy(ministerId); if (ministerId && mobile) setMobilePolicyStep(3); }}
        onClose={() => setSelectedPolicyId(null)}
        onStart={() => {
          if (!selectedMinisterForPolicy) return;
          if (mobile) { setShowPolicyConfirm(true); return; }
          dispatch({ type: 'START_POLICY', policyId: selectedPolicy.id, ministerId: selectedMinisterForPolicy });
          setSelectedMinisterForPolicy(null);
          setSelectedPolicyId(null);
        }}
      />}
      {mobile && selectedPolicy && selectedMinisterForPolicy && showPolicyConfirm && <MobileRiskConfirm
        title={`確認施行「${selectedPolicy.name}」`}
        condition={`已選定符合「${selectedPolicy.requiredAttr}」條件的任官朝臣，且前置政策與糧草均符合規則。`}
        cost={`消耗 ${selectedPolicy.cost.toLocaleString()} 糧草，執行約 ${Math.round(selectedPolicy.duration / 30)} 個月。`}
        consequence="施政期間該朝臣不可處理其他任務；完成後將套用此政策的既有效果。"
        confirmLabel="確認施行"
        onCancel={() => setShowPolicyConfirm(false)}
        onConfirm={() => { dispatch({ type: 'START_POLICY', policyId: selectedPolicy.id, ministerId: selectedMinisterForPolicy }); setShowPolicyConfirm(false); setMobilePolicyStep(1); setSelectedMinisterForPolicy(null); setSelectedPolicyId(null); }}
      />}
    </div>
  );
}

// ============ Royal Tab (宗府) ============
function RoyalTab({ factionId, mobile = false }: { factionId: string; mobile?: boolean }) {
  const { state, dispatch } = useGame();
  const eraFactions = getEraConfig(state.era).factions;
  const faction = state.factions[factionId];
  if (!faction || !faction.royalFamily) return null;
  const rf = faction.royalFamily;
  const factionConfig = eraFactions[factionId];
  const canSearch = rf.monthsSinceLastSearch >= 1 && rf.consorts.length < 3 && !rf.pendingConsort;
  const canMarry = Boolean(rf.pendingConsort) && rf.consorts.length < 3;
  const [mobileRoyalStep, setMobileRoyalStep] = useState(rf.pendingConsort ? 2 : 1);
  const [showMarriageConfirm, setShowMarriageConfirm] = useState(false);
  const [royalDetailsOpen, setRoyalDetailsOpen] = useState(false);
  const sectionStyle: React.CSSProperties = {
    background: 'rgba(30,25,20,0.6)',
    border: '1px solid #c4a35a44',
    borderRadius: 6,
    padding: 12,
    marginBottom: 12,
  };
  const labelStyle: React.CSSProperties = {
    color: '#c4a35a',
    fontSize: 15,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
    fontWeight: 'bold',
    marginBottom: 8,
  };
  const btnStyle: React.CSSProperties = {
    padding: '6px 16px',
    background: canSearch ? '#3a2a1a' : '#222',
    border: `1px solid ${canSearch ? '#c4a35a' : '#555'}`,
    borderRadius: 4,
    color: canSearch ? '#c4a35a' : '#555',
    cursor: canSearch ? 'pointer' : 'not-allowed',
    fontSize: 14,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
  };
  return (
    <div style={{ color: '#e8d5b7' }}>
      {mobile && <><MobileActionSteps label="宗府手機操作步驟" steps={['檢視宗室', '尋訪人選', '完成任命']} activeStep={mobileRoyalStep} onSelect={setMobileRoyalStep} /><div className="mobile-subflow">目前：<b>第 {mobileRoyalStep} 步</b>　{mobileRoyalStep === 1 ? '檢視君主、子嗣與妃嬪狀態。' : mobileRoyalStep === 2 ? '進行尋訪並閱讀結果。' : '確認人選後完成迎娶或任命。'}</div></>}
      {/* 君主資訊 */}
      <div style={sectionStyle}>
        <div style={labelStyle}>君主資訊</div>
        <div style={{ fontSize: 14, lineHeight: 1.8 }}>
          <div>君主：{faction.ruler}（{faction.rulerGender === 'male' ? '男' : '女'}）</div>
          <div>年齡：{faction.rulerAge}歲</div>
          {factionConfig?.rulerDeathYear && faction.ruler === factionConfig.ruler && (
            <div style={{ color: '#aa6a6a' }}>天命預示：{factionConfig.rulerDeathYear}年</div>
          )}
          {!factionConfig?.rulerDeathYear && faction.rulerAge >= 50 && (
            <div style={{ color: '#aa6a6a' }}>年逾半百，龍體漸衰</div>
          )}
        </div>
      </div>

      {/* 尋訪 */}
      <div style={sectionStyle}>
        <div style={labelStyle}>尋訪佳人</div>
        <div style={{ fontSize: 13, color: '#8a8070', marginBottom: 8 }}>
          每月可尋訪一次，40%機率找到佳人。每次尋訪都會留下明確結果。{faction.rulerGender === 'male' ? '君主為男性，迎娶女性。' : '君主為女性，迎娶男性。'}
        </div>
        <button
          style={btnStyle}
          onClick={() => { if (canSearch) { if (mobile) setMobileRoyalStep(2); dispatch({ type: 'SEARCH_CONSORT', factionId }); } }}
          disabled={!canSearch}
        >
          {rf.pendingConsort ? '已尋獲佳人' : '尋訪'}
        </button>
        {rf.monthsSinceLastSearch < 1 && !rf.pendingConsort && (
          <span style={{ color: '#666', fontSize: 12, marginLeft: 8 }}>本月已尋訪</span>
        )}
        {rf.consorts.length >= 3 && (
          <span style={{ color: '#666', fontSize: 12, marginLeft: 8 }}>妃嬪已滿</span>
        )}
        {rf.lastSearchResult && (
          <div style={{
            marginTop: 10, padding: '7px 9px', borderRadius: 5, fontSize: 12, lineHeight: 1.55,
            color: rf.lastSearchResult.success ? '#cdb36f' : '#aaa092',
            background: rf.lastSearchResult.success ? 'rgba(76,57,24,0.42)' : 'rgba(50,48,55,0.48)',
            border: `1px solid ${rf.lastSearchResult.success ? '#856b36' : '#4d4854'}`,
          }}>
            {rf.lastSearchResult.success ? '尋訪結果：' : '尋訪回報：'}{rf.lastSearchResult.message}
          </div>
        )}
        {/* 尋訪到的佳人 */}
        {rf.pendingConsort && (
          <div style={{ marginTop: 10, padding: 10, background: 'rgba(60,50,30,0.5)', borderRadius: 6, border: '1px solid #c4a35a' }}>
            <div style={{ color: '#c4a35a', fontSize: 14, marginBottom: 4 }}>
              尋獲佳人：{rf.pendingConsort.name}（{rf.pendingConsort.gender === 'male' ? '男' : '女'}，{rf.pendingConsort.age}歲）
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <button
                style={{
                  ...btnStyle,
                  background: canMarry ? '#5a3a1a' : '#222',
                  border: `1px solid ${canMarry ? '#c4a35a' : '#555'}`,
                  color: canMarry ? '#f3d98a' : '#555',
                  cursor: canMarry ? 'pointer' : 'not-allowed',
                }}
                disabled={!canMarry}
                onClick={() => { if (!canMarry) return; if (mobile) { setMobileRoyalStep(3); setShowMarriageConfirm(true); } else dispatch({ type: 'MARRY_CONSORT', factionId }); }}
              >
                迎娶為{rf.consorts.some((consort) => consort.role === 'empress') ? '妃嬪' : '皇后'}
              </button>
            </div>
          </div>
        )}
      </div>

      {mobile && <button className="mobile-court-detail-toggle" aria-expanded={royalDetailsOpen} onClick={() => setRoyalDetailsOpen((open) => !open)}>{royalDetailsOpen ? '收起宗室名冊' : '展開宗室名冊'}</button>}
      {(!mobile || royalDetailsOpen) && <div className={mobile ? 'mobile-court-detail-foldout' : undefined}>
      {/* 妃嬪列表 */}
      <div style={sectionStyle}>
        <div style={labelStyle}>妃嬗（{rf.consorts.length}/3）</div>
        {rf.consorts.length === 0 ? (
          <div style={{ color: '#666', fontSize: 13 }}>尚無妃嬗</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rf.consorts.map((consort) => (
              <div key={consort.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'rgba(40,30,20,0.5)', borderRadius: 4 }}>
                <div>
                  <span style={{ color: consort.role === 'empress' ? '#c4a35a' : '#e8d5b7', fontWeight: consort.role === 'empress' ? 'bold' : 'normal' }}>
                    {consort.role === 'empress' ? '皇后' : '妃嬗'}：{consort.name}
                  </span>
                  <span style={{ color: '#8a8070', fontSize: 12, marginLeft: 8 }}>
                    {consort.gender === 'male' ? '男' : '女'} · {consort.age}歲
                  </span>
                </div>
                <button
                  style={{ background: 'none', border: '1px solid #aa4a4a66', color: '#aa4a4a', borderRadius: 3, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}
                  onClick={() => dispatch({ type: 'DISMISS_CONSORT', factionId, consortId: consort.id })}
                >
                  廢除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 子嗣列表 */}
      <div style={sectionStyle}>
        <div style={labelStyle}>子嗣（{rf.children.length}）</div>
        {rf.children.length === 0 ? (
          <div style={{ color: '#666', fontSize: 13 }}>尚無子嗣</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rf.children.map((child) => (
              <div key={child.id} style={{ padding: '8px 10px', background: 'rgba(40,30,20,0.5)', borderRadius: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ color: child.isHeir ? '#c4a35a' : '#e8d5b7', fontWeight: child.isHeir ? 'bold' : 'normal' }}>
                      {child.gender === 'male' ? '公子' : '公主'}：{child.name}
                    </span>
                    <span style={{ color: '#8a8070', fontSize: 12, marginLeft: 8 }}>
                      {child.age}歲 · 屬性：{child.attrs.join('')}
                    </span>
                    {child.isHeir && <span style={{ color: '#c4a35a', fontSize: 12, marginLeft: 8 }}>★儲君</span>}
                  </div>
                  {child.age >= 14 && !child.isHeir && (
                    <button
                      style={{ background: 'none', border: '1px solid #c4a35a66', color: '#c4a35a', borderRadius: 3, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}
                      onClick={() => dispatch({ type: 'SET_HEIR', factionId, childId: child.id })}
                    >
                      立為儲君
                    </button>
                  )}
                </div>
                {child.age < 14 && (
                  <div style={{ color: '#666', fontSize: 11, marginTop: 2 }}>
                    {14 - child.age}年後可任用
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      </div>}
      {mobile && rf.pendingConsort && showMarriageConfirm && <MobileRiskConfirm
        title={`確認迎娶「${rf.pendingConsort.name}」`}
        condition="尋訪已成功、待迎娶人選尚在，且妃嬪席位未滿。"
        cost="無直接糧草成本。"
        consequence={`將迎娶為${rf.consorts.some((consort) => consort.role === 'empress') ? '妃嬪' : '皇后'}，並更新宗室狀態。`}
        confirmLabel="確認迎娶"
        onCancel={() => setShowMarriageConfirm(false)}
        onConfirm={() => { dispatch({ type: 'MARRY_CONSORT', factionId }); setShowMarriageConfirm(false); }}
      />}
    </div>
  );
}
