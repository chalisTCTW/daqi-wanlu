import React, { useState, useEffect, useCallback } from 'react';
import { useGame } from '../contexts/GameContext';
import { trpc } from '../lib/trpc';
import { ERAS, getEraConfig } from '../../../shared/gameData';
import FactionSelect from './FactionSelect';
import PrologueSequence from '../components/PrologueSequence';
import { clearPendingSaveLoad, consumeInterruptedSaveLoad, LOAD_FAILURE_MESSAGE, markPendingSaveLoad, parseLoadableGameSnapshot } from '../lib/saveLoadGuard';
import { FONT_SCALE_STORAGE_KEY, MOBILE_UI_SCALE_STORAGE_KEY, MUSIC_VOLUME_CHANGE_EVENT, MUSIC_VOLUME_STORAGE_KEY, readFontScale, readMobileUiScale, readMusicVolume, saveNumberPreference } from '../lib/mobilePreferences';
import { OFFLINE_BUILD, listOfflineSaves, loadOfflineGame, saveOfflineProfile, type OfflineSaveRecord } from '../lib/offlineStorage';
import { useStrategicLayout } from '../hooks/useStrategicLayout';

const BG_IMAGE = '/manus-storage/ukiyoe-bg_0e0476b1.png';
const MENU_BACKGROUND_VIDEO = '/manus-storage/daqigame-menu-background_6f690d21.mp4';

function MenuBackground() {
  return (
    <>
      <video
        src={MENU_BACKGROUND_VIDEO}
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', zIndex: 0, filter: 'brightness(1.15) contrast(0.85) saturate(0.85) blur(7px)', transform: 'scale(1.018)' }}
      />
      <video
        src={MENU_BACKGROUND_VIDEO}
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', zIndex: 0, filter: 'brightness(1.15) contrast(0.85) saturate(0.85)', WebkitMaskImage: 'radial-gradient(ellipse 72% 82% at 96% 96%, #000 25%, rgba(0,0,0,0.8) 47%, transparent 78%)', maskImage: 'radial-gradient(ellipse 72% 82% at 96% 96%, #000 25%, rgba(0,0,0,0.8) 47%, transparent 78%)' }}
      />
    </>
  );
}

const TIANMING_NARRATIVE = [
  '「當鐵騎踏遍天下的時候，僭越便算不得什麼」',
  '1390年，安氏依託富庶的丹陽崛起，此後迅速挾持朝廷；諸侯中，有野心勃勃者、閒停信步者，亦有隔岸觀火者……',
  '然而，天下卻傳起了天命青龍重整山河的預言；更有甚者，天命青龍或許還是一介女流？',
  '轉眼間，安氏霸權亦開始險象環生……',
];

type View = 'home' | 'login' | 'register' | 'login-for-load' | 'prologue' | 'era-select' | 'faction-select' | 'load-save' | 'tutorial-prompt';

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
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const [fontScale, setFontScale] = useState(readFontScale);
  const [mobileUiScale, setMobileUiScale] = useState(readMobileUiScale);
  const [musicVolume, setMusicVolume] = useState(readMusicVolume);
  const [offlineSaves, setOfflineSaves] = useState<OfflineSaveRecord[]>(() => OFFLINE_BUILD ? listOfflineSaves() : []);

  const loginMutation = trpc.player.login.useMutation();
  const registerMutation = trpc.player.register.useMutation();
  const playerMeQuery = trpc.player.me.useQuery(undefined, { retry: false, staleTime: 60_000, enabled: !OFFLINE_BUILD });
  // saves.list uses game_session cookie for auth, not playerId
  // Always enable so saves show up after login
  const savesQuery = trpc.saves.list.useQuery(undefined, { refetchOnMount: true, staleTime: 0, enabled: !OFFLINE_BUILD });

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
      if (OFFLINE_BUILD) setOfflineSaves(listOfflineSaves());
      else void savesQuery.refetch();
    }
  }, [savesQuery]);

  const handleRegister = async () => {
    setError('');
    if (!nickname.trim() || (!OFFLINE_BUILD && !password.trim())) {
      setError(OFFLINE_BUILD ? '請輸入本機玩家名稱' : '請輸入暱稱與密碼');
      return;
    }
    try {
      if (OFFLINE_BUILD) {
        if (!saveOfflineProfile({ nickname: nickname.trim() })) throw new Error('無法寫入本機玩家資料。');
        dispatch({ type: 'SET_PLAYER', nickname: nickname.trim() });
        transitionTo('prologue');
        return;
      }
      const result = await registerMutation.mutateAsync({ nickname: nickname.trim(), password });
      dispatch({ type: 'SET_PLAYER', nickname: result.nickname });
      transitionTo('prologue');
    } catch (e: any) {
      setError(e.message || '註冊失敗，暱稱可能已存在');
    }
  };

  const handleLogin = async (destination: 'prologue' | 'load-save' = 'prologue') => {
    setError('');
    if (!nickname.trim() || (!OFFLINE_BUILD && !password.trim())) {
      setError(OFFLINE_BUILD ? '請輸入本機玩家名稱' : '請輸入暱稱與密碼');
      return;
    }
    try {
      if (OFFLINE_BUILD) {
        if (!saveOfflineProfile({ nickname: nickname.trim() })) throw new Error('無法寫入本機玩家資料。');
        dispatch({ type: 'SET_PLAYER', nickname: nickname.trim() });
        if (destination === 'load-save') setOfflineSaves(listOfflineSaves());
        transitionTo(destination);
        return;
      }
      const result = await loginMutation.mutateAsync({ nickname: nickname.trim(), password, rememberMe });
      dispatch({ type: 'SET_PLAYER', nickname: result.nickname });
      transitionTo(destination);
    } catch (e: any) {
      setError(e.message || '登入失敗，暱稱或密碼錯誤');
    }
  };

  const loadSaveMutation = trpc.saves.load.useMutation();
  const handleLoadSave = async (saveId: string | number) => {
    setError('');
    try {
      const save = OFFLINE_BUILD
        ? loadOfflineGame(String(saveId))
        : await loadSaveMutation.mutateAsync({ id: Number(saveId) });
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

  // Background style
  const bgStyle: React.CSSProperties = {
    backgroundImage: BG_IMAGE ? `url(${BG_IMAGE})` : 'radial-gradient(circle at 58% 34%, #5f7186 0%, #273549 44%, #111a2a 100%)',
    backgroundSize: '100% 100%',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
    height: '100dvh',
    minHeight: '100dvh',
    width: '100vw',
    overflow: 'hidden',
    position: 'relative',
    fontFamily: "'EduLishu', 'DaqiNotoSerif', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
  };

  // 古風邊框
  const borderStyle: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    pointerEvents: 'none',
    border: '3px solid #c4a35a',
    boxShadow: 'inset 0 0 0 1px rgba(196,163,90,0.3), inset 0 0 30px rgba(196,163,90,0.1)',
    zIndex: 9998,
  };

  const overlayStyle: React.CSSProperties = {
    background: 'rgba(15, 25, 50, 0.28)',
    height: '100%',
    minHeight: '100%',
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    padding: 24,
    overflowY: 'auto',
  };

  const titleStyle: React.CSSProperties = {
    color: '#f0d060',
    textShadow: '0 0 30px rgba(240, 208, 96, 0.5), 2px 2px 8px rgba(0,0,0,0.8)',
    letterSpacing: '0.5em',
    fontWeight: 700,
  };

  const buttonStyle: React.CSSProperties = {
    background: 'rgba(20, 35, 70, 0.75)',
    border: '1px solid rgba(240, 208, 96, 0.6)',
    color: '#f0d060',
    padding: '14px 48px',
    fontSize: 18,
    letterSpacing: '0.3em',
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.23, 1, 0.32, 1)',
    borderRadius: 4,
    fontFamily: "'EduLishu', 'DaqiNotoSerif', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    backdropFilter: 'blur(4px)',
  };

  const inputStyle: React.CSSProperties = {
    background: 'rgba(20, 35, 70, 0.8)',
    border: '1px solid rgba(240, 208, 96, 0.5)',
    color: '#f0d060',
    padding: '12px 16px',
    fontSize: 16,
    borderRadius: 4,
    width: '100%',
    fontFamily: "'EduLishu', 'DaqiNotoSerif', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif",
    outline: 'none',
  };

  // ===== HOME VIEW =====
  if (view === 'home') {
    return (
      <div style={bgStyle}>
        <MenuBackground />
        <div style={borderStyle} />
        {cloudVisible && <div className="cloud-overlay" style={{ animation: cloudVisible && pendingView === null ? 'cloudOpen 0.8s cubic-bezier(0.23, 1, 0.32, 1) forwards' : 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} />}
        <div style={overlayStyle} className="panel-fade-in">
          <div className="home-title-block" style={{ textAlign: 'center', marginBottom: 60, padding: '18px 36px 14px', borderTop: '1px solid rgba(240,208,96,0.45)', borderBottom: '1px solid rgba(240,208,96,0.35)', boxShadow: '0 0 28px rgba(15,25,50,0.36)' }}>
            <div style={{ fontSize: 11, color: '#d5bb72', letterSpacing: '0.5em', marginBottom: 8, paddingLeft: '0.5em' }}>卷 一 · 天 命 青 龍</div>
            <h1 style={{ ...titleStyle, fontSize: 'clamp(37px, 5vw, 64px)', lineHeight: 1.12, letterSpacing: '0.2em', paddingLeft: '0.2em', margin: 0, background: 'linear-gradient(180deg, #fffde2 0%, #fff08c 48%, #d6a845 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: 'brightness(1.2)', textShadow: 'none' }}>大祁萬年錄 風起倉見</h1>
            <div style={{ marginTop: 12, fontSize: 13, color: '#d7c18a', letterSpacing: '0.34em', paddingLeft: '0.34em', fontFamily: "'EduLishu', 'DaqiNotoSerif', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif" }}>
              天 下 紛 爭　·　六 雄 並 起
            </div>
          </div>
          <div className="home-primary-actions" style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
            <button
              style={buttonStyle}
              className="ancient-button"
              onClick={() => transitionTo('register')}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(60, 50, 35, 0.9)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(40, 35, 28, 0.85)'; e.currentTarget.style.transform = 'scale(1)'; }}
            >
              {OFFLINE_BUILD ? '設定本機玩家' : '註冊帳號'}
            </button>
            <button
              style={buttonStyle}
              className="ancient-button"
              onClick={() => {
                if (OFFLINE_BUILD) {
                  setOfflineSaves(listOfflineSaves());
                  transitionTo('load-save');
                  return;
                }
                transitionTo(playerMeQuery.data ? 'load-save' : 'login-for-load');
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(60, 50, 35, 0.9)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(40, 35, 28, 0.85)'; e.currentTarget.style.transform = 'scale(1)'; }}
            >
              讀取存檔
            </button>
            <button
              style={buttonStyle}
              className="ancient-button"
              onClick={() => transitionTo(OFFLINE_BUILD || playerMeQuery.data ? 'prologue' : 'login')}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(60, 50, 35, 0.9)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(40, 35, 28, 0.85)'; e.currentTarget.style.transform = 'scale(1)'; }}
            >
              開始新存檔
            </button>
          </div>
          <div className="home-mobile-utility-links" aria-label="手機版輔助入口">
            <button onClick={() => setShowSettings(true)}>設定</button>
            <button onClick={() => setShowNews(true)}>更新快訊</button>
          </div>
          {showSettings && (
            <div className="home-utility-scrim" onClick={() => setShowSettings(false)}>
              <section className="home-utility-panel" role="dialog" aria-modal="true" aria-labelledby="mobile-settings-title" onClick={(event) => event.stopPropagation()}>
                <header>
                  <div><small>行動遊戲偏好</small><h2 id="mobile-settings-title">設定</h2></div>
                  <button className="home-utility-close" onClick={() => setShowSettings(false)} aria-label="關閉設定">×</button>
                </header>
                <label className="home-setting-field">
                  <span>字體大小 <b>{fontScale}%</b></span>
                  <input type="range" min="85" max="130" step="5" value={fontScale} onChange={(event) => setFontScale(Number(event.target.value))} />
                  <small>此設定會保留在目前裝置，讓行動版文字能依閱讀需求調整。</small>
                </label>
                <label className="home-setting-field">
                  <span>行動介面大小 <b>{mobileUiScale}%</b></span>
                  <input aria-label="調整行動介面大小" type="range" min="80" max="110" step="5" value={mobileUiScale} onChange={(event) => setMobileUiScale(Number(event.target.value))} />
                  <small>縮小時會保留地圖手勢範圍，僅提高橫向控制列、彈窗與按鈕的可視空間。預設為 100%。</small>
                </label>
                <label className="home-setting-field">
                  <span>音樂音量 <b>{Math.round(musicVolume * 100)}%</b></span>
                  <input type="range" min="0" max="1" step="0.05" value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} />
                  <small>會立即套用至首頁、序幕與遊戲內背景音樂。</small>
                </label>
                <fieldset className="home-setting-field">
                  <legend>介面佈局</legend>
                  <div className="home-layout-options">
                    <label><input type="radio" name="strategic-layout" checked={preference === 'auto'} onChange={() => setPreference('auto')} /> 自動建議</label>
                    <label><input type="radio" name="strategic-layout" checked={preference === 'mobile'} onChange={() => setPreference('mobile')} /> 行動戰略佈局</label>
                    <label><input type="radio" name="strategic-layout" checked={preference === 'desktop'} onChange={() => setPreference('desktop')} /> 桌面佈局</label>
                  </div>
                  <small>自動建議僅在約 640–1023px 的橫向可視區域採用行動戰略佈局；您可隨時手動覆寫。</small>
                </fieldset>
                <section className="home-account-binding-status" aria-label="帳號綁定狀態">
                  <div><strong>Google 帳號</strong><span>尚未設定 OAuth 連結</span></div>
                  <div><strong>Facebook 帳號</strong><span>尚未設定 OAuth 連結</span></div>
                  <p>此副本目前只提供既有的玩家帳號登入。Google 與 Facebook 綁定必須先完成供應商 OAuth、隱私政策與上架設定，尚未將未設定的帳號誤示為已綁定。</p>
                </section>
              </section>
            </div>
          )}
          {showNews && (
            <div className="home-utility-scrim" onClick={() => setShowNews(false)}>
              <section className="home-utility-panel" role="dialog" aria-modal="true" aria-labelledby="update-news-title" onClick={(event) => event.stopPropagation()}>
                <header>
                  <div><small>版本與公告</small><h2 id="update-news-title">更新快訊</h2></div>
                  <button className="home-utility-close" onClick={() => setShowNews(false)} aria-label="關閉更新快訊">×</button>
                </header>
                <article className="home-news-empty">
                  <strong>公告欄已準備就緒</strong>
                  <p>未來將在此集中呈現版本更新、平衡調整、活動資訊與維護通知。目前尚無新的手機版公告。</p>
                </article>
              </section>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ===== LOGIN / REGISTER / LOGIN-FOR-LOAD VIEW =====
  if (view === 'login' || view === 'register' || view === 'login-for-load') {
    const isRegister = view === 'register';
    const isForLoad = view === 'login-for-load';
    const handleAuth = isRegister ? handleRegister : () => handleLogin(isForLoad ? 'load-save' : 'prologue');
    return (
      <div style={bgStyle}>
        <MenuBackground />
        <div style={borderStyle} />
        {cloudVisible && <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} />}
        <div style={overlayStyle} className="panel-fade-in">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <h1 style={{ ...titleStyle, fontSize: 36, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
              {OFFLINE_BUILD ? '設定本機玩家' : isRegister ? '註冊新帳號' : isForLoad ? '登入以讀取存檔' : '登入帳號'}
            </h1>
          </div>
          <div style={{ width: 360, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <input
              style={inputStyle}
              type="text"
              placeholder={OFFLINE_BUILD ? '本機玩家名稱' : '玩家暱稱'}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAuth(); }}
            />
            {!OFFLINE_BUILD && <input
              style={inputStyle}
              type="password"
              placeholder="密碼"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAuth(); }}
            />}
            {!OFFLINE_BUILD && !isRegister && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#d7c18a', fontSize: 14, cursor: 'pointer', fontFamily: "'Noto Sans TC', sans-serif" }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                記住我（僅限此裝置，保留登入 30 天）
              </label>
            )}
            {error && <div style={{ color: '#e8654a', fontSize: 14, textAlign: 'center' }}>{error}</div>}
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                style={{ ...buttonStyle, flex: 1, padding: '12px', fontSize: 16 }}
                className="ancient-button"
                onClick={() => { transitionTo('home'); setError(''); }}
              >
                返回
              </button>
              <button
                style={{
                  ...buttonStyle,
                  flex: 2,
                  padding: '12px',
                  fontSize: 16,
                  background: 'rgba(80, 60, 30, 0.9)',
                  borderColor: 'rgba(196, 163, 90, 0.7)',
                }}
                className="ancient-button"
                onClick={handleAuth}
                disabled={!OFFLINE_BUILD && (loginMutation.isPending || registerMutation.isPending)}
              >
                {OFFLINE_BUILD ? '使用本機資料開始' : isRegister ? '註冊並開始' : '登入'}
              </button>
            </div>
            {!OFFLINE_BUILD && isRegister && (
              <p style={{ fontSize: 12, color: '#8a8070', textAlign: 'center' }}>
                註冊後即可開始新遊戲，遊戲進度可隨時保存
              </p>
            )}
            {!OFFLINE_BUILD && !isRegister && !isForLoad && (
              <p style={{ fontSize: 12, color: '#8a8070', textAlign: 'center', cursor: 'pointer' }}
                onClick={() => { transitionTo('register'); setError(''); }}
              >
                沒有帳號？點此註冊
              </p>
            )}
            {isForLoad && (
              <p style={{ fontSize: 12, color: '#8a8070', textAlign: 'center', cursor: 'pointer' }}
                onClick={() => { transitionTo('register'); setError(''); }}
              >
                沒有帳號？點此註冊
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ===== NEW GAME PROLOGUE =====
  if (view === 'prologue') {
    return <PrologueSequence onComplete={() => transitionTo('era-select')} />;
  }

  // ===== ERA SELECT VIEW =====
  if (view === 'era-select') {
    return (
      <div style={bgStyle}>
        <MenuBackground />
        <div style={borderStyle} />
        {cloudVisible && <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} />}
        <div style={overlayStyle} className="panel-fade-in">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <h1 style={{ ...titleStyle, fontSize: 36, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>選擇時代</h1>
            <p style={{ color: '#8a8070', fontSize: 14, marginTop: 8, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>當前可用時代：天命青龍、決戰丹江</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: 'min(700px, calc(100vw - 48px))' }}>
            {ERAS.map((era) => (
              <div
                key={era.id}
                style={{
                  background: era.available ? 'rgba(50, 42, 30, 0.9)' : 'rgba(30, 28, 22, 0.7)',
                  border: `1px solid ${era.available ? 'rgba(196, 163, 90, 0.6)' : 'rgba(100, 90, 70, 0.3)'}`,
                  borderRadius: 6,
                  padding: '20px 24px',
                  cursor: era.available ? 'pointer' : 'not-allowed',
                  opacity: era.available ? 1 : 0.5,
                  transition: 'all 0.3s',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
                onClick={() => {
                  if (era.available) {
                    dispatch({ type: 'SET_ERA', era: era.name });
                    transitionTo('tutorial-prompt');
                  }
                }}
                onMouseEnter={(e) => {
                  if (era.available) {
                    e.currentTarget.style.background = 'rgba(70, 55, 35, 0.9)';
                    e.currentTarget.style.transform = 'translateX(4px)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (era.available) {
                    e.currentTarget.style.background = 'rgba(50, 42, 30, 0.9)';
                    e.currentTarget.style.transform = 'translateX(0)';
                  }
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 20, color: era.available ? '#e8d5b7' : '#6a6050', fontWeight: 600 }}>
                      {era.name}
                    </div>
                    {era.id === 'tianming' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, color: '#d8c89e', fontSize: 14, lineHeight: 1.75, marginTop: 12, maxWidth: 610 }}>
                        {TIANMING_NARRATIVE.map((paragraph, index) => (
                          <p key={index} style={{ margin: 0, textAlign: index === 0 ? 'center' : 'left', color: index === 0 ? '#efd889' : '#d8c89e', letterSpacing: index === 0 ? '0.08em' : '0.03em' }}>{paragraph}</p>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, color: '#d8c89e', marginTop: 12, lineHeight: 1.75, whiteSpace: 'pre-line', maxWidth: 610 }}>{era.description}</div>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: era.available ? '#c4a35a' : '#5a5040' }}>
                    {era.available ? '可遊玩' : '敬請期待'}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button
            style={{ ...buttonStyle, marginTop: 24, padding: '10px 32px', fontSize: 14 }}
            className="ancient-button"
            onClick={() => transitionTo('home')}
          >
            返回首頁
          </button>
        </div>
      </div>
    );
  }

  // ===== TUTORIAL PROMPT VIEW =====
  if (view === 'tutorial-prompt') {
    const tutorialCharImg = '/manus-storage/tutorial-character_b1383674.png';
    return (
      <div style={bgStyle}>
        <MenuBackground />
        <div style={borderStyle} />
        {cloudVisible && <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} />}
        <div style={overlayStyle} className="panel-fade-in">
          <div style={{ display: 'flex', gap: 40, alignItems: 'center', maxWidth: 800 }}>
            {/* 教學引導者立繪 */}
            <div style={{ flexShrink: 0 }}>
              <img
                src={tutorialCharImg}
                alt="教學引導者"
                style={{
                  width: 200,
                  height: 320,
                  objectFit: 'cover',
                  borderRadius: 8,
                  border: '2px solid rgba(240, 208, 96, 0.5)',
                  boxShadow: '0 0 30px rgba(26, 35, 126, 0.5)',
                }}
              />
            </div>
            {/* 教學詢問文字 */}
            <div style={{ flex: 1 }}>
              <h2 style={{ ...titleStyle, fontSize: 28, marginBottom: 16, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>倉見引路人</h2>
              <p style={{
                color: '#e8d5b7',
                fontSize: 16,
                lineHeight: 1.8,
                marginBottom: 24,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>
                「歡迎來到倉見之地。無論您選擇哪一個時代，農田、城鎮、朝臣任命與軍隊編制，皆是安邦定國之基。若您初次到訪，是否需要新手教學？」
              </p>
              <p style={{
                color: '#8a8070',
                fontSize: 13,
                marginBottom: 24,
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>
                ※ 新手教學支援任何政權；外交教學目標會依所選政權動態調整。教學可隨時關閉與喚出。
              </p>
              <div style={{ display: 'flex', gap: 16 }}>
                <button
                  style={{ ...buttonStyle, flex: 1 }}
                  className="ancient-button"
                  onClick={() => {
                    dispatch({ type: 'SET_TUTORIAL_ENABLED', enabled: true });
                    transitionTo('faction-select');
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(60, 50, 35, 0.9)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(20, 35, 70, 0.75)'; e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  是，需要教學
                </button>
                <button
                  style={{ ...buttonStyle, flex: 1 }}
                  className="ancient-button"
                  onClick={() => {
                    dispatch({ type: 'SET_TUTORIAL_ENABLED', enabled: false });
                    transitionTo('faction-select');
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(60, 50, 35, 0.9)'; e.currentTarget.style.transform = 'scale(1.03)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(20, 35, 70, 0.75)'; e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  否，直接開始
                </button>
              </div>
            </div>
          </div>
          <button
            style={{ ...buttonStyle, marginTop: 24, padding: '10px 32px', fontSize: 14 }}
            className="ancient-button"
            onClick={() => transitionTo('era-select')}
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  // ===== FACTION SELECT VIEW =====
  if (view === 'faction-select') {
    return <FactionSelect />;
  }

  // ===== LOAD SAVE VIEW =====
  if (view === 'load-save') {
    const displayedSaves = OFFLINE_BUILD ? offlineSaves : (savesQuery.data || []);
    const savesLoading = OFFLINE_BUILD ? false : savesQuery.isLoading;
    return (
      <div style={bgStyle}>
        <MenuBackground />
        <div style={borderStyle} />
        {cloudVisible && <div className="cloud-overlay" style={{ animation: 'cloudFadeIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) forwards' }} />}
        <div style={overlayStyle} className="panel-fade-in">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <h1 style={{ ...titleStyle, fontSize: 36, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>讀取存檔</h1>
          </div>
          <div style={{ width: 500, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {savesLoading && <div style={{ color: '#8a8070', textAlign: 'center' }}>載入中...</div>}
            {displayedSaves.length === 0 && (
              <div style={{ color: '#8a8070', textAlign: 'center' }}>暫無存檔</div>
            )}
            {displayedSaves.map((save: any) => {
              const saveEra = getEraConfig(save.era);
              return (
              <div
                key={save.id}
                style={{
                  background: 'rgba(50, 42, 30, 0.9)',
                  border: '1px solid rgba(196, 163, 90, 0.4)',
                  borderRadius: 6,
                  padding: '16px 20px',
                  cursor: 'pointer',
                  transition: 'all 0.3s',
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
                onClick={() => handleLoadSave(save.id)}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(70, 55, 35, 0.9)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(50, 42, 30, 0.9)'; }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 18, color: '#e8d5b7' }}>{save.saveName}</div>
                    <div style={{ fontSize: 12, color: '#8a8070', marginTop: 4 }}>
                      {saveEra.name} · {saveEra.factions[save.factionId]?.name || save.factionId}
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: '#6a6050' }}>
                    {new Date(save.updatedAt).toLocaleString()}
                  </div>
                </div>
              </div>
              );
            })}
            {error && <div style={{ color: '#e8654a', fontSize: 14, textAlign: 'center' }}>{error}</div>}
          </div>
          <button
            style={{ ...buttonStyle, marginTop: 24, padding: '10px 32px', fontSize: 14 }}
            className="ancient-button"
            onClick={() => transitionTo('home')}
          >
            返回首頁
          </button>
        </div>
      </div>
    );
  }

  return null;
}
