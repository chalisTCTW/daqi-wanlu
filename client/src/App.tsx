import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Router as WouterRouter, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { GameProvider, useGame } from "./contexts/GameContext";
import HomePage from "./pages/HomePage";
import GameMap, { TutorialOverlay } from "./pages/GameMap";
import FactionSelect from "./pages/FactionSelect";
import PrologueSequence from "./components/PrologueSequence";
import React, { useEffect, useRef, useState } from "react";
import { clearPendingSaveLoad } from "./lib/saveLoadGuard";
import { MUSIC_VOLUME_CHANGE_EVENT, readMusicVolume } from "./lib/mobilePreferences";
import { STRATEGIC_LAYOUT_STORAGE_KEY } from "./hooks/useStrategicLayout";
import { media } from './lib/media';

const GAME_BACKGROUND_MUSIC = media('daqigame-bgm-xinyou-taixuan_81239f4e.mp3');
export const PROLOGUE_MUSIC_STATE_EVENT = 'daqi:prologue-music-state';
const GAME_MUSIC_VOLUME = 0.5;

export function BackgroundMusic() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [prologueMusicActive, setPrologueMusicActive] = useState(false);
  const [musicVolume, setMusicVolume] = useState(readMusicVolume);

  useEffect(() => {
    const syncPrologueMusicState = (event: Event) => {
      setPrologueMusicActive(Boolean((event as CustomEvent<{ active?: boolean }>).detail?.active));
    };
    window.addEventListener(PROLOGUE_MUSIC_STATE_EVENT, syncPrologueMusicState);
    return () => {
      window.removeEventListener(PROLOGUE_MUSIC_STATE_EVENT, syncPrologueMusicState);
    };
  }, []);

  useEffect(() => {
    const syncMusicVolume = (event: Event) => {
      const requestedVolume = Number((event as CustomEvent<{ volume?: number }>).detail?.volume);
      setMusicVolume(Number.isFinite(requestedVolume) ? Math.min(1, Math.max(0, requestedVolume)) : readMusicVolume());
    };
    window.addEventListener(MUSIC_VOLUME_CHANGE_EVENT, syncMusicVolume);
    return () => window.removeEventListener(MUSIC_VOLUME_CHANGE_EVENT, syncMusicVolume);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = musicVolume;
    if (prologueMusicActive) {
      audio.pause();
      return;
    }
    const beginPlayback = () => { void audio.play().catch(() => undefined); };
    beginPlayback();
    window.addEventListener('pointerdown', beginPlayback, { once: true });
    window.addEventListener('keydown', beginPlayback, { once: true });
    return () => {
      window.removeEventListener('pointerdown', beginPlayback);
      window.removeEventListener('keydown', beginPlayback);
    };
  }, [musicVolume, prologueMusicActive]);

  return <audio ref={audioRef} src={GAME_BACKGROUND_MUSIC} loop preload="auto" aria-hidden="true" data-testid="game-background-music" style={{ display: 'none' }} />;
}

function GameRouter() {
  const { state } = useGame();

  useEffect(() => {
    if (state.phase !== 'menu') clearPendingSaveLoad();
  }, [state.phase]);

  return <>
    <BackgroundMusic />
    {state.phase === 'menu' ? <HomePage /> : <GameMap />}
  </>;
}

/** 僅供本機 UI 驗證；production build 不掛載此路由。 */
function DevMobileStrategicPreview() {
  const { state, dispatch } = useGame();

  useEffect(() => {
    window.localStorage.setItem(STRATEGIC_LAYOUT_STORAGE_KEY, 'mobile');
    if (state.phase === 'menu') dispatch({ type: 'START_GAME', factionId: 'xiao', era: 'tianming' });
  }, [dispatch, state.phase]);

  return state.phase === 'menu' ? null : <GameMap />;
}

/** 僅供本機政權選擇頁的視覺與資產驗證；production build 不掛載此路由。 */
function DevFactionPreview() {
  return <FactionSelect />;
}

/** 僅供本機劇情媒體驗證；production build 不掛載此路由。 */
function DevProloguePreview() {
  return <PrologueSequence onComplete={() => undefined} />;
}

/** 僅供本機教學導師資產驗證；production build 不掛載此路由。 */
function DevTutorialPreview() {
  const { state, dispatch } = useGame();

  useEffect(() => {
    if (!state.tutorialEnabled || !state.tutorialVisible) dispatch({ type: 'SET_TUTORIAL_ENABLED', enabled: true });
  }, [dispatch, state.tutorialEnabled, state.tutorialVisible]);

  return state.tutorialEnabled && state.tutorialVisible ? <TutorialOverlay /> : null;
}

function Router() {
  return (
    <Switch>
      {import.meta.env.DEV && <Route path={"/__mobile-preview"} component={() => (
        <GameProvider>
          <DevMobileStrategicPreview />
        </GameProvider>
      )} />}
      {import.meta.env.DEV && <Route path={"/__faction-preview"} component={() => (
        <GameProvider>
          <DevFactionPreview />
        </GameProvider>
      )} />}
      {import.meta.env.DEV && <Route path={"/__prologue-preview"} component={DevProloguePreview} />}
      {import.meta.env.DEV && <Route path={"/__tutorial-preview"} component={() => (
        <GameProvider>
          <DevTutorialPreview />
        </GameProvider>
      )} />}
      <Route path={"/"} component={() => (
        <GameProvider>
          <GameRouter />
        </GameProvider>
      )} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
