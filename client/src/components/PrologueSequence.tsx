import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MUSIC_VOLUME_CHANGE_EVENT, readMusicVolume } from '../lib/mobilePreferences';

type PrologueSequenceProps = {
  onComplete: () => void;
};

type PrologueText = {
  id: string;
  start: number;
  end: number;
  content?: string;
  tone?: 'title' | 'whisper' | 'resolve';
  character?: {
    name: string;
    quote: string;
  };
};

type PrologueScene = {
  id: string;
  start: number;
  end: number;
  image?: string;
  label: string;
  motion?: 'embers' | 'banners' | 'dragon' | 'ink';
};

const STORY_MUSIC = '/manus-storage/prologue-story-music_00f145b1.wav';
const TOTAL_DURATION = 51_000;
export const PROLOGUE_COPY_SCALE = 0.75;
export const PROLOGUE_MUSIC_STATE_EVENT = 'daqi:prologue-music-state';
const CHAPTER_TITLE_START = 48_000;
const NEXT_CUE_POINTS = [2_000, 8_000, 10_000, 18_000, 19_000, 20_000, 22_000, 23_000, 25_000, 35_000, 36_000, 39_000, 40_000, 44_000, CHAPTER_TITLE_START, TOTAL_DURATION];

const PROLOGUE_SCENES: PrologueScene[] = [
  {
    id: 'burning-palace',
    start: 0,
    end: 8_000,
    image: '/manus-storage/prologue-scene-1-burning-palace_6904b744.png',
    label: '燃燒中的日式宮殿與年幼君主的黑色剪影',
    motion: 'embers',
  },
  {
    id: 'factions-divided',
    start: 10_000,
    end: 18_000,
    image: '/manus-storage/prologue-scene-2-factions-divided_938a9d86.png',
    label: '暗紅騎兵與深綠步兵相對而立的分裂戰場',
    motion: 'banners',
  },
  {
    id: 'tianchi-ruins',
    start: 20_000,
    end: 25_000,
    image: '/manus-storage/prologue-scene-3-tianchi-ruins_1b8c7d3e.png',
    label: '深藍廢墟中走出的女孩與火光映出的龍紋煙影',
    motion: 'dragon',
  },
  {
    id: 'spear-general',
    start: 23_000,
    end: 35_000,
    image: '/manus-storage/prologue-scene-4-spear-general_24504c3d.png',
    label: '深藍與深綠戰場中揮舞長矛的女將軍剪影',
    motion: 'dragon',
  },
  {
    id: 'wei-ying',
    start: 35_000,
    end: 39_000,
    image: '/manus-storage/prologue-scene-5-wei-ying_c2031107.png',
    label: '赤色森林中騎馬搭弓的魏英剪影',
    motion: 'embers',
  },
  {
    id: 'jiang-yi',
    start: 40_000,
    end: 44_000,
    image: '/manus-storage/prologue-scene-6-jiang-yi_b201deec.png',
    label: '湛藍宮殿中持竹簡揮毫的江逸剪影',
    motion: 'ink',
  },
  {
    id: 'yin-zhen',
    start: 44_000,
    end: 48_000,
    image: '/manus-storage/prologue-scene-7-yin-zhen_9546a8a5.png',
    label: '深綠宮殿中端坐王位沉思的殷禎剪影',
    motion: 'banners',
  },
];

const PROLOGUE_TEXT: PrologueText[] = [
  { id: 'world-in-chaos', start: 0, end: 8_000, content: '1389年，尹末天下大亂', tone: 'title' },
  { id: 'officials-ambition', start: 8_000, end: 18_000, content: '各地駐臣各個心懷鬼胎…', tone: 'whisper' },
  { id: 'division', start: 10_000, end: 18_000, content: '有人選擇恪守本分……有人選擇了……割據自立……', tone: 'whisper' },
  { id: 'tianchi-year', start: 19_000, end: 25_000, content: '1403年，天池城', tone: 'title' },
  { id: 'broken-childhood', start: 22_000, end: 25_000, content: '一個被鐵蹄踏碎的童年', tone: 'whisper' },
  { id: 'wildfire', start: 25_000, end: 35_000, content: '將在未來化為燎原之火，席捲天下…', tone: 'resolve' },
  {
    id: 'wei-ying-quote',
    start: 35_000,
    end: 39_000,
    character: { name: '安氏丹陽－魏英', quote: '我用千軍萬馬踏碎長夜，不是為了守護黎明，而是為了讓整個世界，跪伏在我的旌旗之下。' },
  },
  {
    id: 'jiang-yi-quote',
    start: 40_000,
    end: 44_000,
    character: { name: '蕭氏大祁－江逸', quote: '權力的頂點是孤獨，而安撫這天下蒼生的飢寒與苦難，才是智者最艱鉅的征途。' },
  },
  {
    id: 'yin-zhen-quote',
    start: 44_000,
    end: 48_000,
    character: { name: '殷氏鶴島－殷禎', quote: '歷史的真實誰會在意？做不得治世能臣，不妨做個亂世奸雄！' },
  },
];

function isActive(elapsed: number, start: number, end: number) {
  return elapsed >= start && elapsed < end;
}

export default function PrologueSequence({ onComplete }: PrologueSequenceProps) {
  const [elapsed, setElapsed] = useState(0);
  const [requiresMusicGesture, setRequiresMusicGesture] = useState(false);
  const [timelineStarted, setTimelineStarted] = useState(false);
  const [openingSceneStatus, setOpeningSceneStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const startedAt = useRef(0);
  const completed = useRef(false);
  const musicRef = useRef<HTMLAudioElement | null>(null);

  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    onComplete();
  }, [onComplete]);

  const startTimeline = useCallback(() => {
    if (startedAt.current) return;
    startedAt.current = Date.now();
    setTimelineStarted(true);
  }, []);

  const seek = useCallback((nextElapsed: number) => {
    startedAt.current = Date.now() - nextElapsed;
    setElapsed(nextElapsed);
    if (nextElapsed >= TOTAL_DURATION) finish();
  }, [finish]);

  const playStoryMusic = useCallback(async () => {
    const music = musicRef.current;
    if (!music) return;
    try {
      await music.play();
      setRequiresMusicGesture(false);
    } catch {
      setRequiresMusicGesture(true);
    }
  }, []);

  useEffect(() => {
    const music = musicRef.current;
    const syncMusicVolume = (event?: Event) => {
      if (!music) return;
      const requestedVolume = Number((event as CustomEvent<{ volume?: number }> | undefined)?.detail?.volume);
      music.volume = Number.isFinite(requestedVolume) ? Math.min(1, Math.max(0, requestedVolume)) : readMusicVolume();
    };
    syncMusicVolume();
    void playStoryMusic();
    const resumeMusicOnFirstGesture = () => {
      void playStoryMusic();
    };
    window.addEventListener(MUSIC_VOLUME_CHANGE_EVENT, syncMusicVolume);
    window.addEventListener('pointerdown', resumeMusicOnFirstGesture, { once: true });
    window.addEventListener('keydown', resumeMusicOnFirstGesture, { once: true });
    window.dispatchEvent(new CustomEvent(PROLOGUE_MUSIC_STATE_EVENT, { detail: { active: true } }));
    return () => {
      window.removeEventListener(MUSIC_VOLUME_CHANGE_EVENT, syncMusicVolume);
      window.removeEventListener('pointerdown', resumeMusicOnFirstGesture);
      window.removeEventListener('keydown', resumeMusicOnFirstGesture);
      if (music) {
        music.pause();
        music.currentTime = 0;
      }
      window.dispatchEvent(new CustomEvent(PROLOGUE_MUSIC_STATE_EVENT, { detail: { active: false } }));
    };
  }, [playStoryMusic]);

  useEffect(() => {
    const fallbackStart = window.setTimeout(startTimeline, 4_000);
    return () => window.clearTimeout(fallbackStart);
  }, [startTimeline]);

  useEffect(() => {
    if (!timelineStarted) return;
    const timer = window.setInterval(() => {
      const nextElapsed = Math.min(Date.now() - startedAt.current, TOTAL_DURATION);
      setElapsed(nextElapsed);
      if (nextElapsed >= TOTAL_DURATION) finish();
    }, 100);
    return () => window.clearInterval(timer);
  }, [finish, timelineStarted]);

  const handleNext = () => {
    const nextPoint = NEXT_CUE_POINTS.find((point) => point > elapsed + 100);
    seek(nextPoint ?? TOTAL_DURATION);
  };

  const visibleScene = PROLOGUE_SCENES.find((scene) => isActive(elapsed, scene.start, scene.end));
  const activeNarration = PROLOGUE_TEXT.filter((line) => !line.character && isActive(elapsed, line.start, line.end));
  const activeCharacter = PROLOGUE_TEXT.find((line) => line.character && isActive(elapsed, line.start, line.end));
  const isBlueFireTransition = isActive(elapsed, 35_000, 36_000);
  const chapterTitleActive = elapsed >= CHAPTER_TITLE_START && elapsed < TOTAL_DURATION;
  const seconds = Math.min(Math.floor(elapsed / 1_000), 51);

  return (
    <main className="prologue-sequence" aria-label="大祁萬年錄劇情序幕" data-prologue-duration={TOTAL_DURATION}>
      <audio ref={musicRef} src={STORY_MUSIC} autoPlay preload="auto" data-testid="prologue-story-music" />
      <div className="prologue-vignette" aria-hidden="true" />
      {PROLOGUE_SCENES.map((scene) => {
        const active = isActive(elapsed, scene.start, scene.end);
        return (
          <section
            key={scene.id}
            className={`prologue-scene ${active ? 'is-active' : ''}`}
            aria-hidden={!active}
            aria-label={scene.label}
            data-scene-load-status={scene.id === 'burning-palace' ? openingSceneStatus : undefined}
          >
            {scene.image && (
              <img
                className="prologue-scene-media"
                src={scene.image}
                alt=""
                aria-hidden="true"
                loading="eager"
                decoding="async"
                fetchPriority={scene.id === 'burning-palace' ? 'high' : 'auto'}
                onLoad={() => {
                  if (scene.id === 'burning-palace') {
                    setOpeningSceneStatus('ready');
                    startTimeline();
                  }
                }}
                onError={() => {
                  if (scene.id === 'burning-palace') {
                    setOpeningSceneStatus('failed');
                    startTimeline();
                  }
                }}
              />
            )}
            {scene.motion === 'embers' && <div className="prologue-embers" aria-hidden="true" />}
            {scene.motion === 'banners' && <div className="prologue-banner-wind" aria-hidden="true" />}
            {scene.motion === 'dragon' && <div className="prologue-dragon-smoke" aria-hidden="true" />}
            {scene.motion === 'ink' && <div className="prologue-ink-splashes" aria-hidden="true" />}
          </section>
        );
      })}

      {chapterTitleActive && (
        <section
          className="prologue-chapter-title"
          aria-label="第一章：風起倉見"
          data-chapter-title="active"
        >
          <p>第一章</p>
          <h1>風起倉見</h1>
        </section>
      )}

      <div className={`prologue-blue-fire ${isBlueFireTransition ? 'is-active' : ''}`} aria-hidden="true" />

      <div className="prologue-copy-layer" aria-live="polite">
        {PROLOGUE_TEXT.filter((line) => !line.character).map((line) => {
          const active = isActive(elapsed, line.start, line.end);
          const order = activeNarration.findIndex((activeLine) => activeLine.id === line.id);
          const midpoint = (activeNarration.length - 1) / 2;
          const position = !active || activeNarration.length === 1
            ? 'center'
            : order < midpoint ? 'above' : order > midpoint ? 'below' : 'center';
          return (
            <p
              key={line.id}
              data-copy-position={position}
              data-copy-scale={PROLOGUE_COPY_SCALE * 100}
              className={`prologue-copy prologue-copy--${line.tone ?? 'title'} prologue-copy--${position} ${active ? 'is-active' : ''}`}
            >
              {line.content}
            </p>
          );
        })}
      </div>

      {activeCharacter?.character && (
        <aside className="prologue-character-card" aria-live="polite" data-character={activeCharacter.id}>
          <strong>{activeCharacter.character.name}</strong>
          <q>{activeCharacter.character.quote}</q>
        </aside>
      )}

      <div className="prologue-controls">
        {!timelineStarted && (
          <span className="prologue-loading-state" role="status">
            {openingSceneStatus === 'failed' ? '序章場景載入失敗，仍可略過' : '正在載入序章…'}
          </span>
        )}
        <div className="prologue-progress" aria-label={`劇情進度：第 ${seconds} 秒，共 51 秒`}>
          <span style={{ transform: `scaleX(${elapsed / TOTAL_DURATION})` }} />
        </div>
        <div className="prologue-actions">
          {requiresMusicGesture && (
            <button
              type="button"
              className="prologue-control prologue-control--audio"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => void playStoryMusic()}
            >
              開啟劇情音樂
            </button>
          )}
          <button type="button" className="prologue-control" onClick={handleNext}>
            {visibleScene ? '快轉下一段' : '快轉劇情'}
          </button>
          <button type="button" className="prologue-control prologue-control--skip" onClick={finish}>
            略過序章
          </button>
        </div>
      </div>
    </main>
  );
}
