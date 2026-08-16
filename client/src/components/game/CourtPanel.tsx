import { useState } from 'react';
import { useGame, type ArmyState } from '../../contexts/GameContext';
import { ARMY_TIERS, FACTION_UNITS, getEraConfig, getEraTalents } from '../../../../shared/gameData';

export function CourtPanel() {
  const { state, dispatch } = useGame();
  const eraFactions = getEraConfig(state.era).factions;
  const eraTalents = getEraTalents(state.era);
  const [tab, setTab] = useState<'talents' | 'armies'>('talents');

  const playerFactionId = state.playerFactionId;
  if (!playerFactionId) return null;
  const playerFaction = state.factions[playerFactionId];
  if (!playerFaction) return null;

  const factionConfig = eraFactions[playerFactionId];
  const shortName = factionConfig?.shortName || playerFaction.name[0];

  // 取得該政權的所有人才
  const factionTalents = eraTalents.filter(t => t.faction === playerFactionId);
  const assignments = state.courtTalents[playerFactionId] || [];
  const assignedTalentIds = assignments.map(a => a.talentId);

  // 取得該政權的軍隊
  const factionArmies = Object.values(state.armies).filter(a => a.factionId === playerFactionId);
  const allowedUnits = FACTION_UNITS[playerFactionId] || [];

  // 計算人才加成
  const bonusText = (attrs: string[]) => {
    const parts: string[] = [];
    if (attrs.includes('兵')) parts.push('兵馬增速+2.1%');
    if (attrs.includes('法')) parts.push('城池耐久+2.5%');
    if (attrs.includes('儒')) parts.push('糧產+2.5%');
    if (attrs.includes('神')) parts.push('聖人級額外+5%');
    return parts.join('、');
  };

  const panelStyle: React.CSSProperties = {
    position: 'absolute',
    top: 60,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 560,
    maxHeight: '70vh',
    background: 'rgba(10,10,20,0.97)',
    border: '1px solid #c4a35a66',
    borderRadius: 8,
    padding: 20,
    zIndex: 200,
    backdropFilter: 'blur(12px)',
    fontFamily: "'Noto Serif TC', 'STKaiti', serif",
    overflowY: 'auto',
    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '6px 16px',
    background: active ? '#3a2a1a' : 'transparent',
    border: `1px solid ${active ? '#c4a35a' : '#c4a35a44'}`,
    borderRadius: 4,
    color: active ? '#c4a35a' : '#8a8070',
    cursor: 'pointer',
    fontSize: 14,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
  });

  return (
    <div style={panelStyle}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: playerFaction.color, border: '2px solid #c4a35a',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, color: 'white', fontWeight: 'bold',
          }}>{shortName}</div>
          <div>
            <div style={{ color: '#c4a35a', fontSize: 16, fontWeight: 'bold' }}>
              {playerFaction.name} · 朝廷
            </div>
            <div style={{ color: '#8a8070', fontSize: 11 }}>
              君主：{playerFaction.ruler}
            </div>
          </div>
        </div>
        <button
          onClick={() => dispatch({ type: 'TOGGLE_COURT_PANEL' })}
          style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 18 }}
        >✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button style={tabStyle(tab === 'talents')} onClick={() => setTab('talents')}>朝臣</button>
        <button style={tabStyle(tab === 'armies')} onClick={() => setTab('armies')}>軍隊</button>
      </div>

      {/* Talents Tab */}
      {tab === 'talents' && (
        <div>
          <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 12 }}>
            人才屬性加成 — 兵：兵馬增速+2.1%、戰爭生還+10%｜法：城池耐久+2.5%、糧產+2.5%｜儒：糧產+2.5%、兵馬增速+2.1%｜神：聖人級額外+5%
          </div>
          {factionTalents.map(talent => {
            const isAssigned = assignedTalentIds.includes(talent.id);
            const isLocked = talent.unlockYear && state.gameYear < talent.unlockYear;
            const assignment = assignments.find(a => a.talentId === talent.id);

            return (
              <div key={talent.id} style={{
                background: isLocked ? '#111' : '#1a1a2e',
                border: `1px solid ${isAssigned ? '#c4a35a88' : '#333'}`,
                borderRadius: 6,
                padding: 12,
                marginBottom: 8,
                opacity: isLocked ? 0.5 : 1,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ color: '#e8d5b7', fontSize: 14, fontWeight: 'bold' }}>
                      {talent.name}
                    </span>
                    <span style={{ color: '#8a8070', fontSize: 11, marginLeft: 8 }}>
                      {talent.attrs.map(a => {
                        const color = a === '神' ? '#ffd700' : a === '兵' ? '#e44' : a === '法' ? '#4af' : '#4a9';
                        return <span key={a} style={{ color, marginLeft: 2 }}>{a}</span>;
                      })}
                    </span>
                    {isLocked && (
                      <span style={{ color: '#e44', fontSize: 11, marginLeft: 8 }}>
                        ({talent.unlockYear}年解鎖)
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {!isAssigned && !isLocked && (
                      <>
                        <button
                          onClick={() => dispatch({ type: 'ASSIGN_TALENT', factionId: playerFactionId, talentId: talent.id, role: 'minister' })}
                          style={{
                            padding: '4px 10px', background: '#2d4a2d', border: '1px solid #4a8a44',
                            borderRadius: 4, color: '#7cc472', cursor: 'pointer', fontSize: 12,
                            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                          }}
                        >任朝臣</button>
                        <button
                          onClick={() => dispatch({ type: 'ASSIGN_TALENT', factionId: playerFactionId, talentId: talent.id, role: 'general' })}
                          style={{
                            padding: '4px 10px', background: '#4a2d2d', border: '1px solid #8a4444',
                            borderRadius: 4, color: '#c47272', cursor: 'pointer', fontSize: 12,
                            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                          }}
                        >任將領</button>
                      </>
                    )}
                    {isAssigned && (
                      <>
                        <span style={{ color: '#c4a35a', fontSize: 12 }}>
                          {assignment?.role === 'minister' ? '朝臣' : '將領'}
                        </span>
                        <button
                          onClick={() => dispatch({ type: 'UNASSIGN_TALENT', factionId: playerFactionId, talentId: talent.id })}
                          style={{
                            padding: '4px 10px', background: '#333', border: '1px solid #555',
                            borderRadius: 4, color: '#aaa', cursor: 'pointer', fontSize: 12,
                            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                          }}
                        >卸任</button>
                      </>
                    )}
                  </div>
                </div>
                <div style={{ color: '#5a8050', fontSize: 11, marginTop: 4 }}>
                  {bonusText(talent.attrs)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Armies Tab */}
      {tab === 'armies' && (
        <div>
          <div style={{ color: '#8a8070', fontSize: 12, marginBottom: 12 }}>
            六軍編制 — 一階1萬、二階3萬、三階7.5萬（上限）｜可獨立指派進攻目標｜兵種依國家限制配置
          </div>
          {factionArmies.map(army => (
            <ArmyCard key={army.id} army={army} allowedUnits={allowedUnits} />
          ))}
        </div>
      )}
    </div>
  );
}

function ArmyCard({ army, allowedUnits }: { army: ArmyState; allowedUnits: string[] }) {
  const { state, dispatch } = useGame();
  const eraTalents = getEraTalents(state.era);
  const [showUnits, setShowUnits] = useState(false);
  const [unitInputs, setUnitInputs] = useState<Record<string, string>>({});

  const tierInfo = ARMY_TIERS[army.tier - 1];
  const maxTroops = tierInfo.soldiers;
  const faction = state.factions[army.factionId];
  const availableTroops = faction?.troops || 0;
  const canUpgrade = army.tier < ARMY_TIERS.length;
  const upgradeCost = (army.tier + 1) * 2000;

  // 找到對應的將領
  const assignments = state.courtTalents[army.factionId] || [];
  const generalAssignment = assignments.find(a => a.role === 'general' && a.armyId === army.id);
  const generalTalent = generalAssignment ? eraTalents.find(t => t.id === generalAssignment.talentId) : null;

  // 可任命為將領的人才
  const factionTalents = eraTalents.filter(t => t.faction === army.factionId);
  const availableGenerals = factionTalents.filter(t => {
    if (t.unlockYear && state.gameYear < t.unlockYear) return false;
    const isAssigned = assignments.some(a => a.talentId === t.id);
    return !isAssigned || (generalAssignment?.talentId === t.id);
  });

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
            {army.tier}階 · {army.troops.toLocaleString()}/{maxTroops.toLocaleString()}人
          </span>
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

      {/* Troops assignment */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <span style={{ color: '#8a8070', fontSize: 12 }}>兵力：</span>
        <input
          type="number"
          placeholder="0"
          min={0}
          max={Math.min(maxTroops - army.troops, availableTroops)}
          style={{
            width: 80, padding: '4px 8px', background: '#111', border: '1px solid #444',
            borderRadius: 4, color: '#e8d5b7', fontSize: 12,
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const val = parseInt((e.target as HTMLInputElement).value) || 0;
              if (val > 0) dispatch({ type: 'ASSIGN_TROOPS', armyId: army.id, troops: val });
              (e.target as HTMLInputElement).value = '';
            }
          }}
        />
        <span style={{ color: '#5a5040', fontSize: 11 }}>
          (可分配：{Math.min(maxTroops - army.troops, availableTroops).toLocaleString()})
        </span>
      </div>

      {/* General assignment */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <span style={{ color: '#8a8070', fontSize: 12 }}>將領：</span>
        {generalTalent ? (
          <>
            <span style={{ color: '#c4a35a', fontSize: 12 }}>{generalTalent.name}</span>
            <span style={{ color: '#8a8070', fontSize: 11 }}>
              ({generalTalent.attrs.join('·')})
            </span>
            <button
              onClick={() => dispatch({ type: 'UNASSIGN_TALENT', factionId: army.factionId, talentId: generalTalent.id })}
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

      {/* Unit composition */}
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
            {Object.entries(army.unitComposition).filter(([,v]) => v > 0).map(([k,v]) => `${k}:${v}`).join('、')}
          </span>
        )}
      </div>

      {showUnits && (
        <div style={{ background: '#111', padding: 8, borderRadius: 4, marginBottom: 8 }}>
          {allowedUnits.map(unit => (
            <div key={unit} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
              <span style={{ color: '#8a8070', fontSize: 12, width: 60 }}>{unit}</span>
              <input
                type="number"
                placeholder="0"
                min={0}
                value={unitInputs[unit] || army.unitComposition[unit] || ''}
                onChange={(e) => setUnitInputs({ ...unitInputs, [unit]: e.target.value })}
                style={{
                  width: 60, padding: '2px 4px', background: '#1a1a2e', border: '1px solid #444',
                  borderRadius: 4, color: '#e8d5b7', fontSize: 12,
                }}
              />
            </div>
          ))}
          <button
            onClick={() => {
              const comp: Record<string, number> = {};
              for (const unit of allowedUnits) {
                const val = parseInt(unitInputs[unit] || '0') || 0;
                if (val > 0) comp[unit] = val;
              }
              dispatch({ type: 'SET_UNIT_COMPOSITION', armyId: army.id, composition: comp });
              setShowUnits(false);
            }}
            style={{
              marginTop: 4, padding: '4px 10px', background: '#2d4a2d', border: '1px solid #4a8a44',
              borderRadius: 4, color: '#7cc472', cursor: 'pointer', fontSize: 12,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >確認配置</button>
        </div>
      )}

      {/* Target assignment */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ color: '#8a8070', fontSize: 12 }}>進攻目標：</span>
        {army.targetNodeId ? (
          <>
            <span style={{ color: '#e44', fontSize: 12 }}>{army.targetNodeId}</span>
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
