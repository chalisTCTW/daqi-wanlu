import React, { useState, useEffect, useCallback } from 'react';
import { useGame } from '../contexts/GameContext';
import { ERAS, getEraConfig } from '../../../shared/gameData';
import FactionSelect from './FactionSelect';
import PrologueSequence from '../components/PrologueSequence';
import { clearPendingSaveLoad, consumeInterruptedSaveLoad, LOAD_FAILURE_MESSAGE, markPendingSaveLoad, parseLoadableGameSnapshot } from '../lib/saveLoadGuard';
import { FONT_SCALE_STORAGE_KEY, MOBILE_UI_SCALE_STORAGE_KEY, MUSIC_VOLUME_CHANGE_EVENT, MUSIC_VOLUME_STORAGE_KEY, readFontScale, readMobileUiScale, readMusicVolume, saveNumberPreference } from '../lib/mobilePreferences';
import { getOfflineProfile, listOfflineSaves, loadOfflineGame, saveOfflineProfile, type OfflineSaveRecord } from '../lib/offlineStorage';
import { useStrategicLayout } from '../hooks/useStrategicLayout';
import { media } from '../lib/media';

const DEFAULT_NICKNAME = '本機玩家';
const MENU_BACKGROUND_VIDEO = media('daqigame-menu-background_6f690d21.mp4');

function Seal({ text = '風起倉見' }: { text?: string }) {
  return <span className="paper-seal" aria-hidden="true">{text.split('').map((char, index) => <span key={index}>{char}</span>)}</span>;
}

function PaperShell({ children, cloud, footer, wide = false }: { children: React.ReactNode; cloud?: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`paper-home${wide ? ' is-wide' : ''}`}>
      <figure className="paper-scroll" aria-hidden="true">
        <div className="paper-scroll-inner">
          <video src={MENU_BACKGROUND_VIDEO} autoPlay loop muted playsInline />
        </div>
      </figure>
      {cloud}
      <div className="paper-side"><div className="paper-side-inner panel-fade-in">{children}</div></div>
      {footer}
    </div>
  );
}

const TIANMING_NARRATIVE = [
  '「當鐵騎踏遍天下的時候，僭越便算不得什麼」',
  '1390年，安氏依託富庶的丹陽崛起，此後迅速挾持朝廷；諸侯中，有野心勃勃者、閒停信步者，亦有隔岸觀火者……',
  '然而，天下卻傳起了天命青龍重整山河的預言；更有甚者，天命青龍或許還是一介女流？',
  '轉眼間，安氏霸權亦開始險象環生……',
];

type View = 'home' | 'prologue' | 'era-select' | 'faction-select' | 'load-save' | 'tutorial-prompt';

export default function HomePage() {
  const { state, dispatch } = useGame();
  const { preference, setPreference } = useStrategicLayout();
  const [view, setView] = useState<View>('home');
  const [cloudVisible, setCloudVisible] = useState(false);
  const [pendingView, setPendingView] = useState<View | null>(null);

  // 雲霧轉場函數
  const transitionTo = useCallback((newView: View) => {
    if (newView === view) return;
    setCloudVisible(true);
    setPendingView(newView);
    setTimeout(() => {
      setView(newView);
      setCloudVisible(false);
    }, 400);
  }, [view]);

  // 頁面載入時雲霧打開動畫
  useEffect(() => {
    setCloudVisible(true);
    const timer = setTimeout(() => setCloudVisible(false), 800);
    return () => clearTimeout(timer);
  }, []);
  const storedNickname = getOfflineProfile().nickname;
  const initialNickname = storedNickname && storedNickname !== DEFAULT_NICKNAME ? storedNickname : '';
  const [nickname, setNickname] = useState(initialNickname);
  const [savedNickname, setSavedNickname] = useState(initialNickname);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [fontScale, setFontScale] = useState(readFontScale);
  const [mobileUiScale, setMobileUiScale] = useState(readMobileUiScale);
  const [musicVolume, setMusicVolume] = useState(readMusicVolume);
  const [offlineSaves, setOfflineSaves] = useState<OfflineSaveRecord[]>(() => listOfflineSaves());

  useEffect(() => {
    const normalizedScale = Math.min(130, Math.max(85, fontScale));
    document.documentElement.style.setProperty('--daqi-font-scale', String(normalizedScale / 100));
    saveNumberPreference(FONT_SCALE_STORAGE_KEY, normalizedScale);
  }, [fontScale]);

  useEffect(() => {
    const normalizedScale = Math.min(110, Math.max(80, mobileUiScale));
    document.documentElement.style.setProperty('--daqi-mobile-ui-scale', String(normalizedScale / 100));
    saveNumberPreference(MOBILE_UI_SCALE_STORAGE_KEY, normalizedScale);
  }, [mobileUiScale]);

  useEffect(() => {
    const normalizedVolume = Math.min(1, Math.max(0, musicVolume));
    saveNumberPreference(MUSIC_VOLUME_STORAGE_KEY, normalizedVolume);
    window.dispatchEvent(new CustomEvent(MUSIC_VOLUME_CHANGE_EVENT, { detail: { volume: normalizedVolume } }));
  }, [musicVolume]);

  // 讀檔 dispatch 後若工作階段意外重載，回到可恢復的選檔畫面而非靜默首頁。
  useEffect(() => {
    if (consumeInterruptedSaveLoad()) {
      setView('load-save');
      setError(LOAD_FAILURE_MESSAGE);
      setOfflineSaves(listOfflineSaves());
    }
  }, []);

  const handleSaveNickname = () => {
    setError('');
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('請輸入本機玩家名稱');
      return;
    }
    if (!saveOfflineProfile({ nickname: trimmed })) {
      setError('無法寫入本機玩家資料。');
      return;
    }
    dispatch({ type: 'SET_PLAYER', nickname: trimmed });
    setSavedNickname(trimmed);
    setShowSettings(false);
  };

  const [lastVolume, setLastVolume] = useState(() => readMusicVolume() || 0.6);
  const toggleMusic = () => {
    if (musicVolume > 0) { setLastVolume(musicVolume); setMusicVolume(0); }
    else setMusicVolume(lastVolume || 0.6);
  };

  const handleLoadSave = async (saveId: string | number) => {
    setError('');
    try {
      const save = loadOfflineGame(String(saveId));
      if (!save?.gameData) throw new Error(LOAD_FAILURE_MESSAGE);
      const gameState = parseLoadableGameSnapshot(save.gameData);
      markPendingSaveLoad();
      dispatch({ type: 'LOAD_GAME', savedState: gameState as any });
    } catch (e: any) {
      clearPendingSaveLoad();
      setError(LOAD_FAILURE_MESSAGE);
      setView('load-save');
    }
  };

  const back = (label: string, to: View) => (
    <button className="paper-back" onClick={() => { setError(''); transitionTo(to); }}>← {label}</button>
  );

  // ===== HOME VIEW =====
  if (view === 'home') {
    return (
      <PaperShell footer={(<>
        <footer className="paper-foot">
          <span>{savedNickname ? `本機玩家：${savedNickname} · ` : ''}存檔只保存在這台裝置的瀏覽器</span>
          <button onClick={toggleMusic} aria-pressed={musicVolume > 0}>音樂：{musicVolume > 0 ? '開' : '關'}</button>
        </footer>
        {showSettings && (
            <div className="home-utility-scrim" onClick={() => setShowSettings(false)}>
              <section className="home-utility-panel" role="dialog" aria-modal="true" aria-labelledby="mobile-settings-title" onClick={(event) => event.stopPropagation()}>
                <header>
                  <div><small>本機偏好</small><h2 id="mobile-settings-title">設定</h2></div>
                  <button className="home-utility-close" onClick={() => setShowSettings(false)} aria-label="關閉設定">×</button>
                </header>
                <div className="home-setting-field">
                  <span>本機玩家名稱</span>
                  <div className="paper-name-row">
                    <input type="text" placeholder="本機玩家名稱" value={nickname} onChange={(e) => setNickname(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleSaveNickname(); }} />
                    <button onClick={handleSaveNickname}>保存名稱</button>
                  </div>
                  {error && <small className="paper-error">{error}</small>}
                </div>
                <label className="home-setting-field">
                  <span>音樂音量 <b>{Math.round(musicVolume * 100)}%</b></span>
                  <input type="range" min="0" max="1" step="0.05" value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} />
                </label>
                <label className="home-setting-field">
                  <span>字體大小 <b>{fontScale}%</b></span>
                  <input type="range" min="85" max="130" step="5" value={fontScale} onChange={(event) => setFontScale(Number(event.target.value))} />
                </label>
                <label className="home-setting-field">
                  <span>行動介面大小 <b>{mobileUiScale}%</b></span>
                  <input aria-label="調整行動介面大小" type="range" min="80" max="110" step="5" value={mobileUiScale} onChange={(event) => setMobileUiScale(Number(event.target.value))} />
                </label>
                <fieldset className="home-setting-field">
                  <legend>介面佈局</legend>
                  <div className="home-layout-options">
                    <label><input type="radio" name="strategic-layout" checked={preference === 'auto'} onChange={() => setPreference('auto')} /> 自動</label>
                    <label><input type="radio" name="strategic-layout" checked={preference === 'mobile'} onChange={() => setPreference('mobile')} /> 手機</label>
                    <label><input type="radio" name="strategic-layout" checked={preference === 'desktop'} onChange={() => setPreference('desktop')} /> 桌面</label>
                  </div>
                  <small>自動：寬約 640–1023px 的橫向畫面採用手機佈局。</small>
                </fieldset>
              </section>
            </div>
          )}
      </>)} cloud={cloudVisible ? <div className="cloud-overlay" style={{ animation: pendingView === null ? 'cloudOpen 0.8s cubic-bezier(0.23, 1, 0.32, 1) forwards' : 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} /> : null}>
        <div className="paper-kicker">卷一 · 天命青龍</div>
        <h1 className="paper-title">大祁萬年錄</h1>
        <div className="paper-sub"><Seal /><p>天下紛爭 · 六雄並起</p></div>
        <ul className="paper-menu home-primary-actions">
          <li><button className="is-primary" aria-label="開始新存檔" onClick={() => transitionTo('prologue')}>開始新局<small>選擇時代與政權</small></button></li>
          <li><button aria-label="讀取存檔" onClick={() => { setOfflineSaves(listOfflineSaves()); transitionTo('load-save'); }}>讀取存檔<small>{offlineSaves.length > 0 ? `本機 ${offlineSaves.length} 份` : '尚無存檔'}</small></button></li>
          <li><button aria-label="設定" onClick={() => { setError(''); setShowSettings(true); }}>設定<small>玩家名稱 · 音樂 · 介面</small></button></li>
        </ul>
      </PaperShell>
    );
  }

  // ===== NEW GAME PROLOGUE =====
  if (view === 'prologue') {
    return <PrologueSequence onComplete={() => transitionTo('era-select')} />;
  }

  // ===== ERA SELECT VIEW =====
  if (view === 'era-select') {
    return (
      <PaperShell wide cloud={cloudVisible ? <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} /> : null}>
        {back('首頁', 'home')}
        <h1 className="paper-heading">選擇時代</h1>
        <div className="paper-list">
          {ERAS.map((era) => (
            <button
              key={era.id}
              className="paper-card"
              disabled={!era.available}
              onClick={() => {
                if (!era.available) return;
                dispatch({ type: 'SET_ERA', era: era.name });
                transitionTo('tutorial-prompt');
              }}
            >
              <span className="paper-card-head"><b>{era.name}</b><small>{era.available ? '可遊玩' : '敬請期待'}</small></span>
              {era.id === 'tianming' ? (
                <span className="paper-card-body">
                  {TIANMING_NARRATIVE.map((paragraph, index) => <span key={index} className={index === 0 ? 'paper-quote' : undefined}>{paragraph}</span>)}
                </span>
              ) : (
                <span className="paper-card-body" style={{ whiteSpace: 'pre-line' }}>{era.description}</span>
              )}
            </button>
          ))}
        </div>
      </PaperShell>
    );
  }

  // ===== TUTORIAL PROMPT VIEW =====
  if (view === 'tutorial-prompt') {
    const tutorialCharImg = media('tutorial-character_b1383674.png');
    return (
      <PaperShell cloud={cloudVisible ? <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} /> : null}>
        {back('選擇時代', 'era-select')}
        <div className="paper-guide">
          <img src={tutorialCharImg} alt="教學引導者" />
          <div>
            <h2 className="paper-heading">倉見引路人</h2>
            <p>「歡迎來到倉見之地。無論您選擇哪一個時代，農田、城鎮、朝臣任命與軍隊編制，皆是安邦定國之基。若您初次到訪，是否需要新手教學？」</p>
          </div>
        </div>
        <small className="paper-note">新手教學支援任何政權，外交教學目標會依所選政權調整；遊戲中可隨時關閉或喚出。</small>
        <ul className="paper-menu">
          <li><button className="is-primary" onClick={() => { dispatch({ type: 'SET_TUTORIAL_ENABLED', enabled: true }); transitionTo('faction-select'); }}>是，需要教學</button></li>
          <li><button onClick={() => { dispatch({ type: 'SET_TUTORIAL_ENABLED', enabled: false }); transitionTo('faction-select'); }}>否，直接開始</button></li>
        </ul>
      </PaperShell>
    );
  }

  // ===== FACTION SELECT VIEW =====
  if (view === 'faction-select') {
    return <FactionSelect />;
  }

  // ===== LOAD SAVE VIEW =====
  if (view === 'load-save') {
    return (
      <PaperShell wide cloud={cloudVisible ? <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} /> : null}>
        {back('首頁', 'home')}
        <h1 className="paper-heading">讀取存檔</h1>
        {error && <div className="paper-error" role="alert">{error}</div>}
        <div className="paper-list">
          {offlineSaves.length === 0 && <div className="paper-empty">這台裝置的瀏覽器裡還沒有存檔。</div>}
          {offlineSaves.map((save) => {
            const saveEra = getEraConfig(save.era);
            return (
              <button key={save.id} className="paper-card" onClick={() => handleLoadSave(save.id)}>
                <span className="paper-card-head"><b>{save.saveName}</b><small>{new Date(save.updatedAt).toLocaleString()}</small></span>
                <span className="paper-card-body">{saveEra.name} · {saveEra.factions[save.factionId]?.name || save.factionId}</span>
              </button>
            );
          })}
        </div>
      </PaperShell>
    );
  }

  return null;
}
