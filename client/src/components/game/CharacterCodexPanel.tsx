import React from 'react';
import { JIANG_YI_CODEX } from '../../lib/characterCodex';
import type { GameState } from '../../contexts/GameContext';

interface CharacterCodexPanelProps {
  state: GameState;
  onClose: () => void;
}

const abilityLabels: Array<[keyof typeof JIANG_YI_CODEX.abilities, string]> = [
  ['farming', '農'],
  ['governance', '政'],
  ['military', '軍'],
  ['stability', '安'],
  ['diplomacy', '外'],
  ['engineering', '工'],
];

export function CharacterCodexPanel({ state, onClose }: CharacterCodexPanelProps) {
  const entry = JIANG_YI_CODEX;
  const progress = state.characterCodex?.[entry.id];
  const unlocked = Boolean(progress?.unlockedAt);

  return (
    <div className="character-codex-overlay" role="dialog" aria-modal="true" aria-label="風雲秘史錄">
      <section className="character-codex-panel">
        <header className="character-codex-header">
          <div>
            <p>人物圖鑑</p>
            <h2>風雲秘史錄</h2>
          </div>
          <button className="character-codex-close" onClick={onClose}>返回戰局</button>
        </header>

        <div className="character-codex-body">
          <aside className="character-codex-list" aria-label="已收錄人物">
            <div className={`character-codex-list-card ${unlocked ? 'is-unlocked' : ''}`}>
              <img src={entry.portraitUrl} alt="江逸原始角色肖像" />
              <div>
                <strong>{entry.name}</strong>
                <span>{unlocked ? '已收錄' : '尚未收錄'}</span>
              </div>
            </div>
            <p className="character-codex-list-hint">首版僅開放已遇見的固定人物。</p>
          </aside>

          <article className="character-codex-detail">
            {unlocked ? (
              <>
                <div className="character-codex-hero">
                  <img src={entry.portraitUrl} alt="江逸原始角色肖像" />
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
                        <div className={`character-codex-story ${storyUnlocked ? 'is-unlocked' : ''}`} key={story.id}>
                          <div>
                            <strong>{storyUnlocked ? '已解鎖' : '未解鎖'}・{story.label}</strong>
                            <p>{storyUnlocked ? story.statusText : `條件：${story.condition}`}</p>
                          </div>
                          <span aria-hidden="true">{storyUnlocked ? '閱' : '鎖'}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            ) : (
              <div className="character-codex-locked">
                <span>秘</span>
                <h3>人物尚未收錄</h3>
                <p>當本局擁有江逸後，即可解鎖其基本生平、卡牌與人物條件。</p>
              </div>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
