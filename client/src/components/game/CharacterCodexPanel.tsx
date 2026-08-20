import React from 'react';
import { createPortal } from 'react-dom';
import { CHARACTER_CODEX_ENTRIES, getCodexEntry, type CharacterCodexEntry } from '../../lib/characterCodex';
import type { GameState } from '../../contexts/GameContext';

interface CharacterCodexPanelProps {
  state: GameState;
  onClose: () => void;
  onSummonSpirit?: (entryId: string) => void;
}

const abilityLabels: Array<[keyof CharacterCodexEntry['abilities'], string]> = [
  ['farming', '農'],
  ['governance', '政'],
  ['military', '軍'],
  ['stability', '安'],
  ['diplomacy', '外'],
  ['engineering', '工'],
];

export function CharacterCodexPanel({ state, onClose, onSummonSpirit }: CharacterCodexPanelProps) {
  const notifiedEntryId = state.pendingCodexNotification?.entryId;
  const initialEntryId = (notifiedEntryId && state.characterCodex?.[notifiedEntryId]?.unlockedAt
    ? notifiedEntryId
    : CHARACTER_CODEX_ENTRIES.find((candidate) => state.characterCodex?.[candidate.id]?.unlockedAt)?.id)
    || CHARACTER_CODEX_ENTRIES[0]?.id;
  const [selectedEntryId, setSelectedEntryId] = React.useState(initialEntryId);
  const entry = getCodexEntry(selectedEntryId) || CHARACTER_CODEX_ENTRIES[0];
  const progress = state.characterCodex?.[entry.id];
  const unlocked = Boolean(progress?.unlockedAt);
  const [selectedStoryId, setSelectedStoryId] = React.useState<string | null>(null);
  const selectedStory = entry.stories.find((story) => story.id === selectedStoryId);
  const selectedStoryUnlocked = Boolean(selectedStory && progress?.stories?.[selectedStory.id]);
  const spiritUnlocked = Boolean(progress?.spiritUnlockedAt);
  const spiritSummoned = Boolean(state.summonedSpirits?.[entry.id]);
  const [summonConfirmation, setSummonConfirmation] = React.useState(false);

  React.useEffect(() => {
    const currentEntry = getCodexEntry(selectedEntryId);
    if (!currentEntry) {
      setSelectedEntryId(initialEntryId);
      setSelectedStoryId(null);
    }
  }, [initialEntryId, selectedEntryId]);

  const dialog = (
    <div className="character-codex-overlay" role="dialog" aria-modal="true" aria-label="風雲史錄">
      <section className="character-codex-panel">
        <header className="character-codex-header">
          <div>
            <p>人物圖鑑</p>
            <h2>風雲史錄</h2>
          </div>
          <button className="character-codex-close" onClick={onClose}>返回戰局</button>
        </header>

        <div className="character-codex-body">
          <aside className="character-codex-list" aria-label="人物圖鑑列表">
            {CHARACTER_CODEX_ENTRIES.map((candidate) => {
              const candidateUnlocked = Boolean(state.characterCodex?.[candidate.id]?.unlockedAt);
              const selected = candidate.id === entry.id;
              return (
                <button
                  type="button"
                  key={candidate.id}
                  className={`character-codex-list-card ${candidateUnlocked ? 'is-unlocked' : ''} ${selected ? 'is-selected' : ''}`}
                  onClick={() => { setSelectedEntryId(candidate.id); setSelectedStoryId(null); }}
                  aria-label={`查看人物圖鑑：${candidate.name}${candidateUnlocked ? '，已收錄' : '，尚未收錄'}`}
                >
                  <img src={candidate.portraitUrl} alt={`${candidate.name}原始角色肖像`} />
                  <div>
                    <strong>{candidate.name}</strong>
                    <span>{candidateUnlocked ? '已收錄' : '尚未收錄'}</span>
                  </div>
                </button>
              );
            })}
            <p className="character-codex-list-hint">擁有固定人物後，即可收錄其史傳與人物篇條件。</p>
          </aside>

          <article className="character-codex-detail">
            {unlocked ? (
              <>
                <div className="character-codex-hero">
                  <img src={entry.portraitUrl} alt={`${entry.name}原始角色肖像`} />
                  <div className="character-codex-identity">
                    <p>{entry.factionName}</p>
                    <h3>{entry.name}</h3>
                    <div className="character-codex-tags">
                      {entry.attributes.map((attribute) => <span key={attribute}>{attribute}</span>)}
                      <span>智謀 {entry.strategy}</span>
                    </div>
                    <p className="character-codex-birth">{entry.birthYear} 年生</p>
                  </div>
                </div>

                <section className="character-codex-section">
                  <h4>史傳</h4>
                  <p>{entry.biography}</p>
                </section>

                <section className="character-codex-section">
                  <h4>六維</h4>
                  <div className="character-codex-abilities">
                    {abilityLabels.map(([key, label]) => (
                      <div key={key}><span>{label}</span><strong>{entry.abilities[key]}</strong></div>
                    ))}
                  </div>
                </section>

                <section className="character-codex-section">
                  <h4>人物篇</h4>
                  <div className="character-codex-stories">
                    {entry.stories.map((story) => {
                      const storyUnlocked = Boolean(progress?.stories?.[story.id]);
                      return (
                        <button
                          type="button"
                          className={`character-codex-story ${storyUnlocked ? 'is-unlocked' : ''}`}
                          key={story.id}
                          onClick={() => setSelectedStoryId(story.id)}
                          aria-label={`${storyUnlocked ? '閱讀' : '查看解鎖條件'}人物篇：${story.label}`}
                        >
                          <div>
                            <strong>{storyUnlocked ? '已解鎖' : '待解鎖'}・{story.label}</strong>
                            <p>{storyUnlocked ? '點擊閱讀史事箋' : story.statusText}</p>
                          </div>
                          <span aria-hidden="true">{storyUnlocked ? '閱' : '鎖'}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="character-codex-section character-codex-spirit-section">
                  <h4>靈蘊</h4>
                  {spiritUnlocked ? (
                    <div className="character-codex-spirit-card">
                      <div>
                        <p>靈蘊朝臣</p>
                        <h5>{entry.spirit.name}</h5>
                      </div>
                      <div className="character-codex-tags">
                        <span>靈</span>
                        <span>年歲未知</span>
                        <span>智謀 {entry.strategy}</span>
                      </div>
                      <p>{entry.spirit.biography}</p>
                      <p className="character-codex-spirit-inheritance">六維、專長與智謀完整承接{entry.name}；每一份存檔限召喚一次。</p>
                      {spiritSummoned ? (
                        <strong className="character-codex-spirit-used">本存檔已召喚</strong>
                      ) : (
                        <button type="button" className="character-codex-spirit-summon" onClick={() => setSummonConfirmation(true)}>召喚{entry.spirit.name}</button>
                      )}
                    </div>
                  ) : (
                    <p className="character-codex-spirit-locked">完成{entry.name}的全部人物篇後，可獲得{entry.spirit.name}靈蘊，並於任一存檔召喚一次。</p>
                  )}
                </section>
              </>
            ) : (
              <div className="character-codex-locked">
                <span>秘</span>
                <h3>人物尚未收錄</h3>
                <p>當帳號於任一戰局持有{entry.name}後，即可永久收錄其基本生平、卡牌與人物篇條件。</p>
              </div>
            )}
          </article>
        </div>
      </section>
      {selectedStory && (
        <div className="character-codex-story-dialog-backdrop" role="presentation" onClick={() => setSelectedStoryId(null)}>
          <section className="character-codex-story-dialog" role="dialog" aria-modal="true" aria-label={`${selectedStory.label}人物篇`} onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <p>{selectedStoryUnlocked ? '已解鎖人物篇' : '人物篇待解鎖'}</p>
                <h3>{selectedStory.label}</h3>
              </div>
              <button type="button" onClick={() => setSelectedStoryId(null)}>返回圖鑑</button>
            </header>
            {selectedStoryUnlocked ? (
              <article className="character-codex-story-content">
                {selectedStory.content.split('\n').map((paragraph, index) => paragraph ? <p key={`${selectedStory.id}-${index}`}>{paragraph}</p> : <div key={`${selectedStory.id}-${index}`} className="character-codex-story-break" />)}
              </article>
            ) : (
              <div className="character-codex-story-requirement">
                <span>鎖</span>
                <h4>尚待解鎖</h4>
                <p>解鎖條件：{selectedStory.condition}</p>
              </div>
            )}
          </section>
        </div>
      )}
      {summonConfirmation && spiritUnlocked && !spiritSummoned && (
        <div className="character-codex-story-dialog-backdrop" role="presentation" onClick={() => setSummonConfirmation(false)}>
          <section className="character-codex-story-dialog character-codex-spirit-confirm" role="dialog" aria-modal="true" aria-label={`召喚${entry.spirit.name}確認`} onClick={(event) => event.stopPropagation()}>
            <header>
              <div><p>靈蘊召喚</p><h3>{entry.spirit.name}</h3></div>
              <button type="button" onClick={() => setSummonConfirmation(false)}>返回圖鑑</button>
            </header>
            <div className="character-codex-story-requirement">
              <span>靈</span>
              <h4>確認召喚靈蘊朝臣</h4>
              <p>{entry.spirit.name}將列入本存檔的禮賢館，年歲顯示為未知，並完整繼承{entry.name}的六維、專長與智謀。</p>
              <p>召喚後，即使卸任或離開名冊，本存檔也不能再次召喚同一靈蘊。</p>
              <div className="character-codex-spirit-confirm-actions">
                <button type="button" onClick={() => setSummonConfirmation(false)}>取消</button>
                <button type="button" onClick={() => { onSummonSpirit?.(entry.id); setSummonConfirmation(false); }}>確認召喚</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );

  // 地圖容器在縮放時會建立 fixed positioning containing block。
  // 將詳情傳送至 document.body，才能與都城同樣以真正的瀏覽器視窗置中。
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}
