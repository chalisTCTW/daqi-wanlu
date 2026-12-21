import React, { useRef, useState, useEffect, useCallback, useMemo, type CSSProperties } from 'react';
import { useGame, type TutorialId } from '../contexts/GameContext';
import { MAP_NODES, ROADS, PASSES, FACTIONS, GAME_CONSTANTS, getEraConfig, getEraTalents, getRoadWaypoints, TERRITORY_POLYGONS, VILLAGE_POSITIONS } from '../../../shared/gameData';
import { formatK } from '../lib/utils';
import { CityPanel } from '../components/game/CityPanel';
import { FarmPanel } from '../components/game/FarmPanel';
import { PassPanel } from '../components/game/PassPanel';
import { DiplomacyPanel } from '../components/game/DiplomacyPanel';
import { TopBar } from '../components/game/TopBar';
import { SidePanels, NationInfoPanel } from '../components/game/SidePanels';
import { BuildToolbar } from '../components/game/BuildToolbar';
import { CourtPanel } from '../components/game/CourtPanel';
import { CapitalPanel } from '../components/game/CapitalPanel';
import { MobileStrategicHud } from '../components/game/MobileStrategicHud';
import { MobileCitySummary } from '../components/game/MobileCitySummary';
import { useStrategicLayout } from '../hooks/useStrategicLayout';
import { MOBILE_UI_SCALE_STORAGE_KEY, readMobileUiScale, saveNumberPreference } from '../lib/mobilePreferences';
import { media } from '../lib/media';
import { routeInformationalNotice } from '../lib/informationalNotices';
import { cityStores } from '../lib/siege';
import { DISPLAY_HEIGHT, DISPLAY_WIDTH, displayOf, toDisplay, toGame } from '../lib/mapProjection';
import { MAP_PALETTE, PoliticalOverlay, mapColorFor, placePlates, sealTextColor } from '../components/game/MapLayers';

/** 將既有使用者的舊版介面縮放偏好遷移至目前的 150% 可讀性基準。 */
export const GAME_UI_SCALE_STORAGE_KEY = 'ui-scale-v2';
export function resolveGameUiScale(savedValue: string | null): number {
  const saved = Number(savedValue);
  return [80, 90, 100, 110, 125, 150].includes(saved) ? saved : 100;
}

// Encounter Tactics Panel - allows player to choose up to 2 tactics
function EncounterTacticsPanel({ availableTactics, onResolve }: {
  availableTactics: string[];
  onResolve: (tactics: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (tactic: string) => {
    if (selected.includes(tactic)) {
      setSelected(selected.filter(t => t !== tactic));
    } else if (selected.length < 2) {
      setSelected([...selected, tactic]);
    }
  };
  return (
    <div>
      <div style={{ fontSize: 12, color: '#c4b89a', marginBottom: 8 }}>選擇謀略（最多2個，每個隨機降低2-10%敵方兵力）：</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {availableTactics.map(tactic => (
          <button
            key={tactic}
            onClick={() => toggle(tactic)}
            style={{
              padding: '6px 14px',
              background: selected.includes(tactic) ? '#5a3a1a' : '#1a1a2e',
              border: selected.includes(tactic) ? '1px solid #c4a35a' : '1px solid #3a3a4a',
              borderRadius: 4,
              color: selected.includes(tactic) ? '#ffcc00' : '#c4b89a',
              cursor: 'pointer',
              fontSize: 13,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            {tactic}
          </button>
        ))}
      </div>
      <div style={{ textAlign: 'center' }}>
        <button
          onClick={() => onResolve(selected)}
          style={{
            padding: '8px 24px',
            background: '#5a2d2d',
            border: '1px solid #c4a35a',
            borderRadius: 4,
            color: '#ff6b4a',
            cursor: 'pointer',
            fontSize: 14,
            fontWeight: 'bold',
          }}
        >{selected.length > 0 ? `使用${selected.length}個謀略並交戰` : '直接交戰'}</button>
      </div>
    </div>
  );
}

export function MobileEventActions({ actions, details }: { actions: Array<{ label: string; onClick: () => void; tone?: 'primary' | 'secondary' }>; details?: { summary: string; content: React.ReactNode } }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  return <div>
    {details && <div className="mobile-report-detail">
      <button className="mobile-report-detail-toggle" aria-expanded={detailsOpen} onClick={() => setDetailsOpen((open) => !open)}>{detailsOpen ? '收起戰報細節' : details.summary}</button>
      {detailsOpen && <div className="mobile-report-detail-foldout">{details.content}</div>}
    </div>}
    {actions.length > 0 && <div className="mobile-event-actions" role="group" aria-label="戰報可用行動">
      {actions.map((action) => <button key={action.label} className={action.tone === 'secondary' ? 'is-secondary' : undefined} onClick={action.onClick}>{action.label}</button>)}
    </div>}
  </div>;
}

// 新手教學覆蓋層元件
// 教學選單
const TUTORIAL_MENU: { id: TutorialId; title: string; text: string }[] = [
  { id: 'development', title: '發展城鎮', text: '寡人引你從計府掌握城鎮狀態，並完成一次農田建設與一次城池升級。' },
  { id: 'minister', title: '任命朝臣', text: '寡人引你在朝堂查看禮賢館，並為第一個空缺官職任命合適人才。' },
  { id: 'army', title: '整理兵馬', text: '寡人引你於軍府整編、配置、任命、訓練並將軍隊配屬至城鎮。' },
  { id: 'policy', title: '執行政策', text: '寡人引你了解政策律令，並實際指派朝臣施行第一項政策。' },
  { id: 'diplomacy', title: '外交出使', text: '寡人引你前往稷府了解外交，並派出使臣對指定政權示好。' },
];

// 引導式教學步驟（每個教學類型對應的步驟）
const TUTORIAL_GUIDES: Record<TutorialId, { title: string; summary: string; steps: { title: string; text: string }[] }> = {
  development: {
    title: '發展城鎮',
    summary: '寡人要你先由計府掌握城鎮資訊，再以農田與城池建設穩固國本。',
    steps: [
      { title: '進入計府', text: '先進入都城，開啟「內閣」中的計府；寡人要你查看城池人口、糧食與建設資訊。' },
      { title: '查看都城', text: '現在請在地圖上點擊自己的都城，城池面板會顯示等級、耐久與可建設土地。' },
      { title: '新建農田', text: '請在都城的可建設土地新增一座農田。農田是糧草、建設與行軍的根基。' },
      { title: '升級城池', text: '最後請將都城升級一次；城池等級會影響人口承載、產出與防守能力。' },
    ],
  },
  minister: {
    title: '任命朝臣',
    summary: '寡人要你由朝堂任用禮賢館人才，使國政、軍政與律令各得其人。',
    steps: [
      { title: '查看禮賢館', text: '進入都城的「朝堂」，查看「禮賢館」分頁。寡人提醒你，人才尚未任職前不會佔用朝臣位置。' },
      { title: '任命首位官員', text: '請為朝堂第一個可任命的空缺指派一名官員。人才可流動，也會隨年齡生老病死；缺員時可至學府接納新人才。' },
    ],
  },
  army: {
    title: '整理兵馬',
    summary: '寡人要你在軍府建立、配置、訓練並部署一支可作戰的中央軍。',
    steps: [
      { title: '進入軍府', text: '進入都城，開啟「內閣」中的軍府。寡人的中央軍、預備兵與現有編制都在此管理。' },
      { title: '整編軍隊', text: '請整編一支軍隊，先決定兵力規模；未納入中央軍的兵馬會保留在預備兵池。' },
      { title: '配置兵種', text: '請為這支軍隊配置兵種。不同兵種會改變攻防、速度與適用戰場。' },
      { title: '任命將領', text: '請任命一名將領統率軍隊。將領屬性與智謀會影響作戰與可用計謀。' },
      { title: '訓練軍隊', text: '請啟動訓練，提高軍隊戰力；訓練期間將領不能接下其他任務。' },
      { title: '配屬城鎮', text: '請將軍隊配屬到一座我方城鎮。完成後可用於駐防、行軍或進攻。' },
    ],
  },
  policy: {
    title: '執行政策',
    summary: '寡人要你明白：政策律令需指定合適朝臣、支付成本並等待執行完成。',
    steps: [
      { title: '查看政策律令', text: '進入都城的「政策律令」，依寡人的指引查看樹狀關係、前置門檻與正負效果。' },
      { title: '實施第一項政策', text: '請選擇第一項可執行政策，指派符合屬性的朝臣並確認實施。執行期間該朝臣無法承接其他任務。' },
    ],
  },
  diplomacy: {
    title: '外交出使',
    summary: '寡人要你透過稷府統一檢視諸國狀態，並由朝臣擔任使節進行外交。',
    steps: [
      { title: '進入稷府', text: '進入都城的「內閣」並點擊稷府；寡人要你在此查看各國國情、關係與全部外交選項。' },
      { title: '派遣使臣示好', text: '若您選擇蕭氏大祁，請向安氏丹陽示好；選擇其他政權時，請向蕭氏大祁示好。指派一名朝臣作為使節，使節出使期間不能承接其他任務。' },
    ],
  },
};

const TUTORIAL_CONTEXT_GUIDES = {
  war: { title: '戰爭功能說明', text: '戰爭已開始。請先確認軍隊已整編、配屬與補給；再選擇敵方城池行軍。軍隊抵達後將進入遭遇戰或攻城，戰果、城池與兵力損失都會影響求和條件。' },
  hegemony: { title: '霸主功能說明', text: '天下已出現霸主或您已具僭越資格。請於稷府查看國力排名、附庸關係與邦屬外交；稱霸、入朝、威服與調停都會在此統一處理。' },
} as const;

function TutorialCharacterImage({ src }: { src: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const imageSrc = attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`;

  return (
    <div
      style={{
        position: 'relative', width: 64, height: 100, borderRadius: 6, flexShrink: 0,
        overflow: 'hidden', background: 'rgba(8, 12, 27, 0.86)', border: '1px solid rgba(160,176,240,0.32)',
      }}
      data-media-status={status}
    >
      <img
        src={imageSrc}
        alt="祁君 蕭雲霽"
        loading="eager"
        decoding="async"
        onLoad={() => setStatus('ready')}
        onError={() => setStatus('failed')}
        style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: status === 'failed' ? 0 : 1, transition: 'opacity 160ms ease-out' }}
      />
      {status === 'loading' && (
        <span role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 6, textAlign: 'center', color: '#c8d2ff', fontSize: 10, lineHeight: 1.35 }}>
          載入導師…
        </span>
      )}
      {status === 'failed' && (
        <button
          type="button"
          onClick={() => { setStatus('loading'); setAttempt((value) => value + 1); }}
          style={{ position: 'absolute', inset: 0, padding: 6, border: 'none', background: 'rgba(20, 25, 47, 0.96)', color: '#f0d27b', cursor: 'pointer', fontSize: 10, lineHeight: 1.35 }}
        >
          導師圖片未載入
          <br />點此重試
        </button>
      )}
    </div>
  );
}

export function ResilientMapImage({ src, label }: { src: string; label: string }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const imageSrc = attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`;

  const retry = (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.stopPropagation();
    setStatus('loading');
    setAttempt((value) => value + 1);
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }} data-media-status={status}>
      <img
        src={imageSrc}
        alt=""
        draggable={false}
        loading="eager"
        decoding="async"
        onError={() => {
          if (attempt === 0) retry();
          else setStatus('failed');
        }}
        onLoad={() => setStatus('ready')}
        style={{ width: '100%', height: '100%', display: status === 'failed' ? 'none' : 'block', objectFit: 'contain' }}
      />
      {status === 'loading' && (
        <span
          role="status"
          aria-label={`${label}圖示載入中`}
          style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'rgba(255, 238, 184, 0.92)', fontSize: '0.75em', lineHeight: 1, textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
        >
          …
        </span>
      )}
      {status === 'failed' && (
        <button
          type="button"
          aria-label={`${label}圖示未載入，點擊重試`}
          onClick={retry}
          style={{ position: 'absolute', inset: 0, padding: 0, border: 'none', background: 'rgba(12, 15, 28, 0.88)', color: '#f0d27b', cursor: 'pointer', fontSize: '0.55em', lineHeight: 1.1 }}
        >
          重試
        </button>
      )}
    </div>
  );
}

export function TutorialOverlay() {
  const { state, dispatch } = useGame();
  if (!state.tutorialEnabled || !state.tutorialVisible) return null;
  const tutorialCharImg = media('tutorial-character_b1383674.png');
  const handleClose = () => {
    dispatch({ type: 'TOGGLE_TUTORIAL_VISIBLE' });
  };
  const shellStyle: React.CSSProperties = {
    // 固定在上緣，避免 150% 介面縮放時遮擋都城內的閃爍操作按鈕。
    position: 'absolute', top: 0, left: 20, width: 370, background: 'rgba(15, 20, 40, 0.97)',
    border: '1px solid rgba(160, 176, 240, 0.5)', borderRadius: 10, padding: 16, zIndex: 220,
    fontFamily: "'EduLishu', 'Noto Serif TC', serif", boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
  };
  const completed = state.tutorialCompleted || [];
  const activeTutorial = state.activeTutorial || null;
  const contextGuide = state.tutorialContextPrompt ? TUTORIAL_CONTEXT_GUIDES[state.tutorialContextPrompt] : null;

  if (contextGuide) {
    return (
      <div style={shellStyle}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <TutorialCharacterImage src={tutorialCharImg} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 14, color: '#ffd36b', fontWeight: 600 }}>祁君 蕭雲霽｜{contextGuide.title}</span>
              <button onClick={() => dispatch({ type: 'DISMISS_TUTORIAL_CONTEXT' })} style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 14 }}>✕</button>
            </div>
            <p style={{ fontSize: 12, color: '#e8d5b7', lineHeight: 1.65, marginBottom: 12 }}>寡人提醒：{contextGuide.text}</p>
            <button onClick={() => dispatch({ type: 'DISMISS_TUTORIAL_CONTEXT' })} style={{ padding: '5px 12px', background: 'rgba(26,35,126,0.6)', border: '1px solid rgba(160,176,240,0.4)', color: '#dbe3ff', borderRadius: 4, cursor: 'pointer', fontSize: 11 }}>了解了</button>
          </div>
        </div>
      </div>
    );
  }
  if (activeTutorial) {
    const guide = TUTORIAL_GUIDES[activeTutorial];
    const currentStep = state.tutorialProgress?.[activeTutorial] || 0;
    const step = guide.steps[currentStep] || guide.steps[guide.steps.length - 1];
    return (
      <div style={shellStyle}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <TutorialCharacterImage src={tutorialCharImg} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 14, color: '#a0b0f0', fontWeight: 600 }}>祁君 蕭雲霽｜{guide.title}・{step.title}</span>
              <button onClick={handleClose} style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 14 }}>✕</button>
            </div>
            <p id="tutorial-current-instruction" role="status" aria-live="polite" style={{ fontSize: 12, color: '#e8d5b7', lineHeight: 1.65, marginBottom: 10 }}>寡人指引：{step.text}</p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 10, color: '#9fa8c9' }}>金色閃爍按鈕是目前目標；完成真實操作後會自動前往下一步</span>
              <span style={{ fontSize: 10, color: '#6a6070' }}>{currentStep + 1} / {guide.steps.length}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div style={shellStyle}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <TutorialCharacterImage src={tutorialCharImg} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 14, color: '#a0b0f0', fontWeight: 600 }}>祁君 蕭雲霽｜治理引導</span>
            <button onClick={handleClose} style={{ background: 'none', border: 'none', color: '#8a8070', cursor: 'pointer', fontSize: 14 }}>✕</button>
          </div>
          <p style={{ fontSize: 11, color: '#e8d5b7', lineHeight: 1.6, marginBottom: 12 }}>寡人可為你逐一引路。每一項都須完成實際操作才會結束；完成後，寡人會再提示尚未完成的引導。</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {TUTORIAL_MENU.map((item) => {
              const isDone = completed.includes(item.id);
              return <button key={item.id} disabled={isDone} onClick={() => dispatch({ type: 'START_GUIDED_TUTORIAL', tutorialType: item.id })} className="tutorial-menu-btn" style={{ padding: '8px 12px', background: isDone ? 'rgba(70, 88, 74, 0.45)' : 'rgba(26,35,126,0.4)', border: '1px solid rgba(160,176,240,0.3)', color: isDone ? '#9ab39c' : '#d5dcff', borderRadius: 4, cursor: isDone ? 'default' : 'pointer', fontSize: 12, fontFamily: "'EduLishu', serif", textAlign: 'left', opacity: isDone ? 0.72 : 1 }}>
                {isDone ? '✓ ' : ''}{item.title}{isDone ? '（已完成）' : ''}
              </button>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// Desaturate a hex color by mixing it with gray (factor 0-1, lower = more desaturated)
const DISPLAY_NODES: typeof MAP_NODES = Object.fromEntries(
  Object.entries(MAP_NODES).map(([id, node]) => [id, { ...node, ...toDisplay(node.x, node.y) }]),
) as typeof MAP_NODES;

function dX(c?: { x?: number; y?: number } | null): number | undefined {
  return c && typeof c.x === 'number' && typeof c.y === 'number' ? displayOf(c.x, c.y).x : undefined;
}
function dY(c?: { x?: number; y?: number } | null): number | undefined {
  return c && typeof c.x === 'number' && typeof c.y === 'number' ? displayOf(c.x, c.y).y : undefined;
}
function displayWaypoints(from: string, to: string): [number, number][] {
  return getRoadWaypoints(from, to).map(([wx, wy]) => { const p = displayOf(wx, wy); return [p.x, p.y] as [number, number]; });
}

function desaturateColor(hex: string, factor: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const gray = (r + g + b) / 3;
  const nr = Math.round(r * factor + gray * (1 - factor));
  const ng = Math.round(g * factor + gray * (1 - factor));
  const nb = Math.round(b * factor + gray * (1 - factor));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

// Generate a natural ancient dirt road path with terrain-following winding curves
function naturalRoadPath(x1: number, y1: number, x2: number, y2: number, waypoints: [number, number][] = []): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;

  // If we have custom waypoints, use them with Catmull-Rom smoothing
  if (waypoints.length > 0) {
    const points: [number, number][] = [[x1, y1], ...waypoints, [x2, y2]];
    let path = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return path;
  }

  // No custom waypoints: generate natural winding path with deterministic random offsets
  // Use a seed based on coordinates so each road is unique but stable
  const seed = Math.abs(x1 * 31 + y1 * 17 + x2 * 13 + y2 * 7) % 10000;
  const rng = (n: number) => {
    const s = Math.sin(seed * 0.001 + n * 1.7) * 10000;
    return s - Math.floor(s);
  };

  // Generate 3-6 intermediate points with perpendicular offsets for natural winding
  const numSegments = Math.max(3, Math.min(7, Math.floor(dist / 120)));
  const perpX = -dy / dist;
  const perpY = dx / dist;
  const maxOffset = dist * 0.08; // 8% of distance as max wander

  const points: [number, number][] = [[x1, y1]];
  for (let i = 1; i < numSegments; i++) {
    const t = i / numSegments;
    const baseX = x1 + dx * t;
    const baseY = y1 + dy * t;
    // Edge factor: 0 at endpoints, 1 in middle (sin curve)
    const edgeFactor = Math.sin(t * Math.PI);
    // Deterministic random offset for this segment
    const offset = (rng(i) - 0.5) * 2 * maxOffset * edgeFactor;
    // Add slight secondary wiggle
    const wiggle = (rng(i + 100) - 0.5) * 2 * maxOffset * 0.3 * edgeFactor;
    points.push([baseX + perpX * (offset + wiggle), baseY + perpY * (offset + wiggle)]);
  }
  points.push([x2, y2]);

  // Smooth the path using Catmull-Rom spline through generated points
  let path = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return path;
}

// Get midpoint along a natural road path (approximate)
function roadMidpoint(x1: number, y1: number, x2: number, y2: number): { x: number; y: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const segments = Math.max(2, Math.min(5, Math.floor(dist / 150)));
  const seed = (x1 * 31 + y1 * 17 + x2 * 13 + y2 * 7) % 1000;
  const rng = (n: number) => {
    const s = Math.sin(seed * 0.1 + n * 1.7) * 10000;
    return s - Math.floor(s);
  };
  const midSeg = Math.floor(segments / 2);
  const t = midSeg / segments;
  const baseX = x1 + dx * t;
  const baseY = y1 + dy * t;
  const perpX = -dy / dist;
  const perpY = dx / dist;
  const edgeFactor = Math.sin(t * Math.PI);
  const maxOffset = dist * 0.06;
  const offset = (rng(midSeg) - 0.5) * 2 * maxOffset * edgeFactor;
  return {
    x: baseX + perpX * offset,
    y: baseY + perpY * offset,
  };
}

// Compute midpoint for pass placement (same as roadMidpoint)
function controlPoint(x1: number, y1: number, x2: number, y2: number): { cpX: number; cpY: number } {
  const mid = roadMidpoint(x1, y1, x2, y2);
  return { cpX: mid.x, cpY: mid.y };
}

// Keep bezierMidpoint for backward compatibility
function bezierMidpoint(x1: number, y1: number, cpX: number, cpY: number, x2: number, y2: number): { x: number; y: number } {
  return {
    x: 0.25 * x1 + 0.5 * cpX + 0.25 * x2,
    y: 0.25 * y1 + 0.5 * cpY + 0.25 * y2,
  };
}

export default function GameMap() {
  const { state, dispatch } = useGame();
  const { isStrategicLayout } = useStrategicLayout();
  const routedNoticeRef = useRef<string>('');
  const [mobileArmyGroup, setMobileArmyGroup] = useState<string | null>(null);
  const informationalRoute = routeInformationalNotice(state);
  const informationalKey = informationalRoute ? `${informationalRoute.dismiss.type}:${informationalRoute.text}` : '';
  useEffect(() => {
    if (!informationalRoute || routedNoticeRef.current === informationalKey) return;
    routedNoticeRef.current = informationalKey;
    if (!state.logs.slice(-6).some((log) => log.text === informationalRoute.text)) {
      dispatch({ type: 'ADD_LOG', text: informationalRoute.text, logType: informationalRoute.logType });
    }
    dispatch(informationalRoute.dismiss);
  }, [informationalKey]);
  const eraFactions = getEraConfig(state.era).factions;
  const eraTalents = getEraTalents(state.era);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'terrain' | 'political'>('terrain');
  const [buildOpen, setBuildOpen] = useState(false);
  const changeUiScale = (value: number) => { setUiScale(value); try { localStorage.setItem(GAME_UI_SCALE_STORAGE_KEY, String(value)); } catch {} };
  const [selectedVillageId, setSelectedVillageId] = useState<string | null>(null);
  const [mobileCommandTargetId, setMobileCommandTargetId] = useState<string | null>(null);
  const [mobileCityDetailOpen, setMobileCityDetailOpen] = useState(false);
  const [uiScale, setUiScale] = useState<number>(() => {
    try {
      // 既有預設為 75%，會使天下大事與都城等全域操作文字過小。
      // 保留玩家手動選擇的放大值，同時將舊版與預設的小於 150% 設定升級到新基準。
      return resolveGameUiScale(localStorage.getItem(GAME_UI_SCALE_STORAGE_KEY));
    } catch {
      return 100;
    }
  });
  const [mobileUiScale, setMobileUiScale] = useState(readMobileUiScale);
  // 觸控縮放狀態
  const [touchState, setTouchState] = useState<{ distance: number; scale: number; midX: number; midY: number } | null>(null);

  // Auto-fit map to container
  useEffect(() => {
    const fitMap = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const scaleX = rect.width / DISPLAY_WIDTH;
      const scaleY = rect.height / DISPLAY_HEIGHT;
      const fitScale = Math.min(scaleX, scaleY) * 0.95;
      // 橫向手機不以「看見完整正方形底圖」為目標；預設放大至地圖約占七成可視寬度，
      // 讓城池、道路、部隊與戰線可讀，玩家仍可雙指縮放至完整天下圖。
      const strategicInitialScale = Math.max(fitScale, scaleX * 0.72);
      const initialScale = isStrategicLayout ? strategicInitialScale : fitScale;
      setScale(initialScale);
      setOffset({
        x: (rect.width - DISPLAY_WIDTH * initialScale) / 2,
        y: (rect.height - DISPLAY_HEIGHT * initialScale) / 2,
      });
    };
    fitMap();
    window.addEventListener('resize', fitMap);
    return () => window.removeEventListener('resize', fitMap);
  }, [isStrategicLayout]);

  useEffect(() => {
    setMobileCityDetailOpen(false);
  }, [state.selectedNodeId]);

  useEffect(() => {
    const normalizedScale = Math.min(110, Math.max(80, mobileUiScale));
    document.documentElement.style.setProperty('--daqi-mobile-ui-scale', String(normalizedScale / 100));
    saveNumberPreference(MOBILE_UI_SCALE_STORAGE_KEY, normalizedScale);
  }, [mobileUiScale]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const mapW = DISPLAY_WIDTH * scale;
      const mapH = DISPLAY_HEIGHT * scale;
      // 限制偏移量：地圖不超出容器邊界
      const minX = rect.width - mapW;
      const minY = rect.height - mapH;
      const maxX = 0;
      const maxY = 0;
      let newX = e.clientX - dragStart.x;
      let newY = e.clientY - dragStart.y;
      // 如果地圖比容器小，置中不允許拖動
      if (mapW <= rect.width) { newX = (rect.width - mapW) / 2; }
      else { newX = Math.max(minX, Math.min(maxX, newX)); }
      if (mapH <= rect.height) { newY = (rect.height - mapH) / 2; }
      else { newY = Math.max(minY, Math.min(maxY, newY)); }
      setOffset({ x: newX, y: newY });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // 觸控手勢：雙指縮放地圖
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const distance = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      setTouchState({ distance, scale, midX, midY });
      setIsDragging(false);
    } else if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({ x: e.touches[0].clientX - offset.x, y: e.touches[0].clientY - offset.y });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchState && containerRef.current) {
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const newDistance = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const delta = newDistance / touchState.distance;
      const rect = containerRef.current.getBoundingClientRect();
      const fitScale = Math.min(rect.width / DISPLAY_WIDTH, rect.height / DISPLAY_HEIGHT) * 0.95;
      const newScale = Math.max(fitScale, Math.min(3, touchState.scale * delta));
      const mapW = DISPLAY_WIDTH * newScale;
      const mapH = DISPLAY_HEIGHT * newScale;
      const minX = rect.width - mapW;
      const minY = rect.height - mapH;
      let newX = offset.x;
      let newY = offset.y;
      if (mapW <= rect.width) { newX = (rect.width - mapW) / 2; }
      else { newX = Math.max(minX, Math.min(0, newX)); }
      if (mapH <= rect.height) { newY = (rect.height - mapH) / 2; }
      else { newY = Math.max(minY, Math.min(0, newY)); }
      setScale(newScale);
      setOffset({ x: newX, y: newY });
      setTouchState({ distance: newDistance, scale: newScale, midX: (t1.clientX + t2.clientX) / 2, midY: (t1.clientY + t2.clientY) / 2 });
    } else if (e.touches.length === 1 && isDragging && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const mapW = DISPLAY_WIDTH * scale;
      const mapH = DISPLAY_HEIGHT * scale;
      const minX = rect.width - mapW;
      const minY = rect.height - mapH;
      let newX = e.touches[0].clientX - dragStart.x;
      let newY = e.touches[0].clientY - dragStart.y;
      if (mapW <= rect.width) { newX = (rect.width - mapW) / 2; }
      else { newX = Math.max(minX, Math.min(0, newX)); }
      if (mapH <= rect.height) { newY = (rect.height - mapH) / 2; }
      else { newY = Math.max(minY, Math.min(0, newY)); }
      setOffset({ x: newX, y: newY });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      setTouchState(null);
    }
    if (e.touches.length === 0) {
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    // 縮放極限：最小不能小於 fitScale（整個地圖可見），最大 3 倍
    const fitScale = Math.min(rect.width / DISPLAY_WIDTH, rect.height / DISPLAY_HEIGHT) * 0.95;
    const newScale = Math.max(fitScale, Math.min(3, scale * delta));
    // 縮放後重新計算偏移，確保不出黑邊
    const mapW = DISPLAY_WIDTH * newScale;
    const mapH = DISPLAY_HEIGHT * newScale;
    const minX = rect.width - mapW;
    const minY = rect.height - mapH;
    const maxX = 0;
    const maxY = 0;
    let newX = offset.x;
    let newY = offset.y;
    if (mapW <= rect.width) { newX = (rect.width - mapW) / 2; }
    else { newX = Math.max(minX, Math.min(maxX, newX)); }
    if (mapH <= rect.height) { newY = (rect.height - mapH) / 2; }
    else { newY = Math.max(minY, Math.min(maxY, newY)); }
    setScale(newScale);
    setOffset({ x: newX, y: newY });
  };

  const handleNodeClick = useCallback((nodeId: string) => {
    const buildHandler = (window as any).__buildModeHandler;
    if (buildHandler) {
      buildHandler(nodeId);
      return;
    }
    const city = state.cities[nodeId];
    if (city) {
      const selectedArmy = state.selectedArmyId ? state.armies[state.selectedArmyId] : null;
      if (isStrategicLayout && selectedArmy?.factionId === state.playerFactionId) {
        setMobileCommandTargetId(nodeId);
        return;
      }
      // 一律先開啟城池面板：首都與一般城池享有一致的攻城功能。
      // 國情與外交仍可由城池面板的「查看國情與外交」入口進入。
      dispatch({ type: 'SELECT_NODE', nodeId });
    }
  }, [state.cities, state.factions, state.playerFactionId, state.selectedArmyId, state.armies, isStrategicLayout, dispatch]);

  const territoryOwners = useMemo(() => Object.fromEntries(Object.values(state.cities).map((c) => [c.nodeId || c.id, c.factionId])), [state.cities]);
  const territoryNames = useMemo(() => Object.fromEntries(Object.values(state.factions).map((f) => [f.id, f.name])), [state.factions]);
  const territoryColors = useMemo(() => Object.fromEntries(Object.values(state.factions).map((f) => [f.id, mapColorFor(f.id, eraFactions[f.id]?.color || f.color)])), [state.factions, eraFactions]);
  const mapK = Math.max(0.55, Math.min(1.4, scale / 0.6));
  const cityIconSize = (city: { isCapital?: boolean; level: number }) => Math.round((city.isCapital ? 46 : city.level >= 6 ? 38 : 28) * mapK * (mapMode === 'political' ? 0.75 : 1));
  const platePlacements = useMemo(() => {
    const items = Object.values(state.cities).flatMap((city) => {
      const node = DISPLAY_NODES[city.nodeId];
      const x = node?.x ?? dX(city), y = node?.y ?? dY(city);
      if (x === undefined || y === undefined) return [];
      if (mapMode === 'political' && !city.isCapital) return [];
      return [{ id: city.id, x: x * scale, y: y * scale, iconSize: cityIconSize(city), name: city.name, isCapital: Boolean(city.isCapital) }];
    });
    return placePlates(items, mapK);
  }, [state.cities, scale, mapMode]);

  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const activeTutorialStep = state.activeTutorial
    ? state.tutorialProgress?.[state.activeTutorial] || 0
    : null;
  const tutorialNeedsCapitalSelection = state.tutorialMode === 'guided'
    && Boolean(state.activeTutorial)
    && activeTutorialStep === 0;
  const playerCapitalId = state.playerFactionId
    ? Object.values(state.cities).find(city => city.factionId === state.playerFactionId && city.isCapital)?.id
    : undefined;

  return (
    <div className="fixed inset-0 overflow-hidden map-container" style={{ background: '#a0b4ac', fontFamily: "'EduLishu', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif" }}>
      {/* 手機直向提示 */}
      <div className="landscape-notice">
        <div>
          <div style={{ fontSize: 24, marginBottom: 12 }}>⟲</div>
          <div>請將裝置轉為橫向以獲得最佳遊戲體驗</div>
        </div>
      </div>
      <div
        ref={containerRef}
        data-testid="strategic-map-canvas"
        data-map-scale={scale.toFixed(3)}
        data-map-offset={`${Math.round(offset.x)},${Math.round(offset.y)}`}
        data-mobile-command-target={mobileCommandTargetId || ''}
        className="absolute inset-0 overflow-hidden cursor-grab"
        style={{
          cursor: isDragging ? 'grabbing' : 'grab',
          inset: 0,
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          // 如果在建造城鎮模式，點擊空白處取得座標
          const mapClickHandler = (window as any).__buildModeMapClickHandler;
          if (mapClickHandler && !isDragging) {
            const rect = containerRef.current?.getBoundingClientRect();
            if (rect) {
              const clickX = (e.clientX - rect.left - offset.x) / scale;
              const clickY = (e.clientY - rect.top - offset.y) / scale;
              if (clickX >= 0 && clickX <= DISPLAY_WIDTH && clickY >= 0 && clickY <= DISPLAY_HEIGHT) {
                const gamePoint = toGame(clickX, clickY);
                mapClickHandler(gamePoint.x, gamePoint.y);
              }
            }
          }
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: offset.x,
            top: offset.y,
            width: DISPLAY_WIDTH * scale,
            height: DISPLAY_HEIGHT * scale,
          }}
        >
          <img
            src={media('map-terrain_v1.webp')}
            alt="嘉禮納全島地圖"
            className="map-base-image"
            draggable={false}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', userSelect: 'none' }}
          />

          {mapMode === 'political' && (
            <PoliticalOverlay owners={territoryOwners} names={territoryNames} colors={territoryColors} scale={scale} />
          )}

          {/* Roads - curved dashed lines following terrain */}
          <svg
            width={DISPLAY_WIDTH * scale}
            height={DISPLAY_HEIGHT * scale}
            style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
          >
            <defs>
              <filter id="road-glow">
                <feGaussianBlur stdDeviation="1.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {Object.values(state.roads).map(road => {
              const fromNode = DISPLAY_NODES[road.from];
              const toNode = DISPLAY_NODES[road.to];
              const fromCity = state.cities[road.from];
              const toCity = state.cities[road.to];
              const x1 = (fromNode?.x ?? dX(fromCity) ?? 0) * scale;
              const y1 = (fromNode?.y ?? dY(fromCity) ?? 0) * scale;
              const x2 = (toNode?.x ?? dX(toCity) ?? 0) * scale;
              const y2 = (toNode?.y ?? dY(toCity) ?? 0) * scale;
              if (x1 === 0 && y1 === 0 && !fromNode && !fromCity) return null;
              if (x2 === 0 && y2 === 0 && !toNode && !toCity) return null;
              const faction = state.factions[road.factionId];
              const color = faction?.color || '#888';
              const wps = displayWaypoints(road.from, road.to).map(([wx, wy]) => [wx * scale, wy * scale] as [number, number]);
              const path = naturalRoadPath(x1, y1, x2, y2, wps);

              if (!road.isBuilt) {
                const mid = roadMidpoint(x1, y1, x2, y2);
                const progress = road.buildProgress / 100;
                const endX = x1 + (mid.x - x1) * progress * 2;
                const endY = y1 + (mid.y - y1) * progress * 2;
                return (
                  <g key={road.id}>
                    <path d={path} fill="none" stroke="#3a3020" strokeWidth={1.5} strokeDasharray="3 5" opacity={0.25} />
                    <path d={`M ${x1} ${y1} L ${endX} ${endY}`} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="3 5" opacity={0.5} />
                    {/* 建設進度圖示 */}
                    <circle cx={mid.x} cy={mid.y} r={8} fill="rgba(0,0,0,0.7)" stroke={color} strokeWidth={1} />
                    <text x={mid.x} y={mid.y + 3} textAnchor="middle" fontSize={7} fill="white" fontWeight="bold" style={{ fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>建</text>
                    {/* 進度條 */}
                    <rect x={mid.x - 12} y={mid.y + 10} width={24} height={3} rx={1.5} fill="rgba(0,0,0,0.6)" />
                    <rect x={mid.x - 12} y={mid.y + 10} width={24 * progress} height={3} rx={1.5} fill="#fbbf24" />
                  </g>
                );
              }

              // Ancient dirt road style: warm earthy tone with subtle texture
              return (
                <g key={road.id}>
                  {/* Road shadow/base layer - darker earth */}
                  <path d={path} fill="none" stroke="#5a4a30" strokeWidth={3.3} opacity={0.36} strokeLinecap="round" />
                  {/* Road surface - warm dirt path (亮度+20%) */}
                  <path d={path} fill="none" stroke="#a08565" strokeWidth={2.2} opacity={0.72} strokeLinecap="round" />
                  {/* Road highlight - lighter center line (亮度+20%) */}
                  <path d={path} fill="none" stroke="#c0a890" strokeWidth={0.9} opacity={0.48} strokeLinecap="round" />
                </g>
              );
            })}
          </svg>

          {Object.values(state.passes).map(pass => {
            const fromNode = DISPLAY_NODES[pass.from];
            const toNode = DISPLAY_NODES[pass.to];
            const fromCity = state.cities[pass.from];
            const toCity = state.cities[pass.to];
            const x1 = (fromNode?.x ?? dX(fromCity) ?? 0) * scale;
            const y1 = (fromNode?.y ?? dY(fromCity) ?? 0) * scale;
            const x2 = (toNode?.x ?? dX(toCity) ?? 0) * scale;
            const y2 = (toNode?.y ?? dY(toCity) ?? 0) * scale;
            if (x1 === 0 && y1 === 0 && !fromNode && !fromCity) return null;
            if (x2 === 0 && y2 === 0 && !toNode && !toCity) return null;
            const mid = roadMidpoint(x1, y1, x2, y2);
            const durabilityRatio = pass.durability / pass.maxDurability;
            const size = Math.round(24 * mapK);
            return (
              <div
                key={pass.id}
                className="map-pass"
                aria-label={`${pass.name}，${state.factions[pass.factionId]?.name || '無主'}`}
                title={pass.name}
                style={{ left: mid.x - size / 2, top: mid.y - size / 2, width: size }}
                onClick={(e) => { e.stopPropagation(); dispatch({ type: 'SELECT_PASS', passId: pass.id }); }}
              >
                <span className="map-pass-flag" style={{ background: mapColorFor(pass.factionId, state.factions[pass.factionId]?.color) }} />
                <ResilientMapImage src={media('icon_pass_471bf4bb.webp')} label={pass.name} />
                {durabilityRatio < 1 && (
                  <div className="map-city-durability" aria-hidden="true"><div style={{ width: `${Math.max(0, durabilityRatio) * 100}%`, background: durabilityRatio > 0.5 ? '#4e7a45' : durabilityRatio > 0.25 ? '#c3922c' : '#a8362a' }} /></div>
                )}
                {mapMode !== 'political' && <div className="map-pass-name" style={{ fontSize: Math.round(10.5 * Math.max(0.9, mapK)) }}>{pass.name}</div>}
              </div>
            );
          })}

          {Object.values(state.cities).map(city => {
            const node = DISPLAY_NODES[city.nodeId];
            const cityX = node?.x ?? dX(city) ?? 0;
            const cityY = node?.y ?? dY(city) ?? 0;
            if (cityX === 0 && cityY === 0 && !node) return null;
            const x = cityX * scale;
            const y = cityY * scale;
            const faction = state.factions[city.factionId];
            const sealColor = mapColorFor(city.factionId, faction?.color);
            const shortName = faction ? (FACTIONS as any)[faction.id]?.shortName || faction.name?.[0] || '?' : '?';
            const isHovered = hoveredNodeId === city.id;
            const isSelected = state.selectedNodeId === city.id;
            const isTutorialCapitalTarget = tutorialNeedsCapitalSelection && city.id === playerCapitalId;
            const durabilityRatio = city.durability / city.maxDurability;
            const size = cityIconSize(city);
            const plate = platePlacements[city.id];
            const activate = (e: React.MouseEvent) => {
              e.stopPropagation();
              if (isTutorialCapitalTarget) {
                dispatch({ type: 'OPEN_CAPITAL_PANEL' });
                return;
              }
              handleNodeClick(city.id);
            };

            return (
              <React.Fragment key={city.id}>
                <div
                  className={isTutorialCapitalTarget ? 'tutorial-highlight tutorial-map-target' : undefined}
                  data-tutorial-target={isTutorialCapitalTarget ? 'player-capital' : undefined}
                  aria-describedby={isTutorialCapitalTarget ? 'tutorial-current-instruction' : undefined}
                  aria-label={isTutorialCapitalTarget ? `教學目標：點擊${city.name}開啟都城` : city.name}
                  title={`${city.name}（${city.level} 級）`}
                  style={{
                    position: 'absolute',
                    left: x - size / 2,
                    top: y - size * 0.8,
                    width: size,
                    height: size,
                    cursor: 'pointer',
                    zIndex: isHovered || isSelected ? 20 : 10,
                  }}
                  onClick={activate}
                  onMouseEnter={() => setHoveredNodeId(city.id)}
                  onMouseLeave={() => setHoveredNodeId(null)}
                >
                  {isSelected && <div className="map-city-selected-ring" />}
                  <ResilientMapImage
                    src={city.isCapital
                      ? media('icon_capital_30187e87.webp')
                      : city.level >= 6
                        ? media('icon_city_high_d205ffe3.webp')
                        : media('icon_city_low_dae327a8.webp')}
                    label={city.name}
                  />
                  {(isHovered || isSelected || durabilityRatio < 1) && (
                    <div className="map-city-durability" aria-hidden="true">
                      <div style={{ width: `${Math.max(0, Math.min(1, durabilityRatio)) * 100}%`, background: durabilityRatio > 0.5 ? '#4e7a45' : durabilityRatio > 0.25 ? '#c3922c' : '#a8362a' }} />
                    </div>
                  )}
                  {city.isUpgrading && city.buildProgress !== undefined && city.buildProgress < 100 && (
                    <div className="map-city-build" aria-label={`${city.name}建設進度 ${Math.round(city.buildProgress)}%`}>
                      <div style={{ width: `${city.buildProgress}%` }} />
                    </div>
                  )}
                </div>
                {plate && (
                  <div
                    className={`map-city-plate${city.isCapital ? ' is-capital' : ''}${isSelected ? ' is-selected' : ''}`}
                    style={{ left: plate.left, top: plate.top, fontSize: plate.fontSize, zIndex: isHovered || isSelected ? 21 : 11 }}
                    onClick={activate}
                    onMouseEnter={() => setHoveredNodeId(city.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                  >
                    <span className="map-city-seal" style={{ background: sealColor, color: sealTextColor(city.factionId), width: plate.fontSize + 2, height: plate.fontSize + 2, fontSize: plate.fontSize - 3 }}>{shortName}</span>
                    <span>{city.name}</span>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* Battle armies - visualizing active attacks and marching on the map */}
          {Object.values(state.battles).map(battle => {
            const attackerFaction = state.factions[battle.attackerFaction];
            const targetNode = DISPLAY_NODES[battle.targetNodeId];
            if (!attackerFaction || !targetNode) return null;
            const battleArmy = battle.armyId ? state.armies[battle.armyId] : null;

            // Calculate army position along the path
            const pathNodes = battle.path.map(id => DISPLAY_NODES[id]).filter(Boolean);
            if (pathNodes.length === 0) return null;

            let armyX: number, armyY: number;
            let isMarching = false;
            if (battle.status === 'marching' && battle.currentStep < pathNodes.length - 1) {
              // Moving between path nodes - use naturalRoadPath for curved movement
              const fromNode = pathNodes[battle.currentStep];
              const toNode = pathNodes[Math.min(battle.currentStep + 1, pathNodes.length - 1)];
              const t = battle.progress / 100;
              // Use slight curve for more natural movement
              const midX = (fromNode.x + toNode.x) / 2;
              const midY = (fromNode.y + toNode.y) / 2;
              const dx = toNode.x - fromNode.x;
              const dy = toNode.y - fromNode.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              const perpX = dist > 0 ? -dy / dist * 5 : 0;
              const perpY = dist > 0 ? dx / dist * 5 : 0;
              // Bezier-like interpolation for natural movement
              const u = 1 - t;
              armyX = (u * u * fromNode.x + 2 * u * t * (midX + perpX) + t * t * toNode.x) * scale;
              armyY = (u * u * fromNode.y + 2 * u * t * (midY + perpY) + t * t * toNode.y) * scale;
              isMarching = true;
            } else if (battle.status === 'retreating') {
              // Retreating - move backwards along path
              if (battle.currentStep > 0) {
                const fromNode = pathNodes[battle.currentStep];
                const toNode = pathNodes[Math.max(battle.currentStep - 1, 0)];
                const t = battle.progress / 100;
                armyX = (fromNode.x + (toNode.x - fromNode.x) * t) * scale;
                armyY = (fromNode.y + (toNode.y - fromNode.y) * t) * scale;
              } else {
                armyX = pathNodes[0].x * scale;
                armyY = pathNodes[0].y * scale;
              }
              isMarching = true;
            } else if (battle.status === 'arrived') {
              // Arrived at target - waiting for player confirmation
              armyX = targetNode.x * scale;
              armyY = targetNode.y * scale - 30;
            } else {
              // At target - attacking
              armyX = targetNode.x * scale;
              armyY = targetNode.y * scale - 30;
            }

            const color = attackerFaction.color;
            const isAttacking = battle.status === 'attacking';
            const factionConfig = eraFactions[battle.attackerFaction];
            const shortName = factionConfig?.shortName || '兵';

            const isSelected = state.selectedArmyId === battle.armyId;

            return (
              <div
                key={battle.id}
                onClick={() => dispatch({ type: 'SELECT_ARMY', armyId: battle.armyId })}
                style={{
                  position: 'absolute',
                  left: armyX - 24,
                  top: armyY - 26,
                  width: 48,
                  height: 56,
                  zIndex: 30,
                  pointerEvents: 'auto',
                  cursor: 'pointer',
                  transition: isMarching ? 'left 0.1s linear, top 0.1s linear' : 'none',
                  filter: isSelected ? 'drop-shadow(0 0 8px #ffcc00)' : 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))',
                }}
              >
                {/* Encounter icon - crossed swords */}
                {battle.status === 'encounter' && (
                  <div style={{
                    position: 'absolute',
                    top: -15,
                    left: -10,
                    width: 60,
                    height: 60,
                    zIndex: 35,
                  }}>
                    <svg width={60} height={60} viewBox="0 0 60 60">
                      <circle cx={30} cy={30} r={25} fill="rgba(255,0,0,0.3)" stroke="#ff4444" strokeWidth={2}>
                        <animate attributeName="r" values="22;28;22" dur="1s" repeatCount="indefinite" />
                      </circle>
                      <text x={30} y={36} textAnchor="middle" fontSize={20} fill="#ff4444" fontWeight="bold">戰</text>
                    </svg>
                  </div>
                )}
                {/* Selected army info tooltip */}
                {isSelected && battleArmy && (() => {
                  const gen = battleArmy.generalTalentId ? eraTalents.find(t => t.id === battleArmy.generalTalentId) : null;
                  const uc = battleArmy.unitComposition || {};
                  return (
                  <div style={{
                    position: 'absolute',
                    bottom: 62,
                    left: -60,
                    width: 170,
                    background: 'rgba(8,12,24,0.97)',
                    border: `1px solid ${color}`,
                    borderRadius: 8,
                    padding: 10,
                    fontSize: 11,
                    color: '#e8d5b7',
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    zIndex: 40,
                    pointerEvents: 'none',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
                  }}>
                    <div style={{ fontWeight: 'bold', color, marginBottom: 6, fontSize: 13, borderBottom: `1px solid ${color}40`, paddingBottom: 4 }}>{battleArmy.name}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={{ color: '#8a8070' }}>兵力</span>
                      <span style={{ color: '#e8d5b7', fontWeight: 'bold' }}>{formatK(battle.troops)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={{ color: '#8a8070' }}>戰力</span>
                      <span style={{ color: '#ffcc00', fontWeight: 'bold' }}>{battleArmy.power}</span>
                    </div>
                    {gen && (
                      <div style={{ marginTop: 4, paddingTop: 4, borderTop: '1px solid #333' }}>
                        <div style={{ color: '#c4a35a', fontWeight: 'bold' }}>{gen.name}</div>
                        <div style={{ fontSize: 10, color: '#8a8070' }}>{gen.attrs.join('、')} · 智謀{gen.strategy}</div>
                      </div>
                    )}
                    {Object.keys(uc).length > 0 && (
                      <div style={{ fontSize: 10, color: '#8a8070', marginTop: 4 }}>
                        {Object.entries(uc).map(([k, v]) => `${k}: ${v}`).join(' / ')}
                      </div>
                    )}
                    <div style={{ fontSize: 10, color: '#6a6070', marginTop: 4, fontStyle: 'italic' }}>
                      {battle.status === 'marching' ? '行軍中' :
                       battle.status === 'arrived' ? '已到達目標' :
                       battle.status === 'attacking' ? '攻城中' :
                       battle.status === 'encounter' ? '遭遇戰' :
                       battle.status === 'retreating' ? '撤退中' : ''}
                    </div>
                  </div>
                  );
                })()}
                <svg width={48} height={56} viewBox="0 0 48 56">
                  {/* Marching dust trail */}
                  {isMarching && (
                    <g opacity={0.35}>
                      <circle cx={24} cy={48} r={3.5} fill="#9a8a7a">
                        <animate attributeName="cy" values="48;43;48" dur="0.5s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.35;0.1;0.35" dur="0.5s" repeatCount="indefinite" />
                      </circle>
                      <circle cx={17} cy={50} r={2.5} fill="#9a8a7a">
                        <animate attributeName="cy" values="50;45;50" dur="0.7s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.25;0.05;0.25" dur="0.7s" repeatCount="indefinite" />
                      </circle>
                      <circle cx={31} cy={50} r={2.5} fill="#9a8a7a">
                        <animate attributeName="cy" values="50;45;50" dur="0.6s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.25;0.05;0.25" dur="0.6s" repeatCount="indefinite" />
                      </circle>
                    </g>
                  )}
                  {/* Pulsing outer ring for active attack */}
                  {isAttacking && (
                    <circle cx={24} cy={28} r={20} fill="none" stroke="#ff4444" strokeWidth={2.5} opacity={0.7}>
                      <animate attributeName="r" values="17;22;17" dur="0.8s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.7;0.2;0.7" dur="0.8s" repeatCount="indefinite" />
                    </circle>
                  )}
                  {/* Attack flash effect */}
                  {isAttacking && (
                    <g opacity={0.6}>
                      <path d="M 24 10 L 26 20 L 34 17 L 28 25 L 32 34 L 24 27 L 16 34 L 20 25 L 14 17 L 22 20 Z" fill="#ff6600" opacity={0.4}>
                        <animate attributeName="opacity" values="0.4;0;0.4" dur="0.5s" repeatCount="indefinite" />
                      </path>
                    </g>
                  )}
                  {/* Shield background */}
                  <path d="M 24 6 L 40 12 L 40 32 Q 40 44 24 50 Q 8 44 8 32 L 8 12 Z" fill="rgba(0,0,0,0.4)" stroke={color} strokeWidth={1.5} opacity={0.8} />
                  {/* 旗桿 */}
                  <rect x={23} y={4} width={2} height={46} fill="#6a5a4a" rx={1} />
                  <circle cx={24} cy={5} r={3} fill="#d4b36a" stroke="rgba(255,255,255,0.4)" strokeWidth={0.5} />
                  {/* 旗幟 - waving animation */}
                  <g style={{ transformOrigin: '24px 9px' }}>
                    <path d="M 10 9 L 38 9 L 38 30 L 24 37 L 10 30 Z" fill={color} stroke="rgba(255,255,255,0.6)" strokeWidth={1.2}>
                      <animate attributeName="d" values="M 10 9 L 38 9 L 38 30 L 24 37 L 10 30 Z;M 10 9 L 38 7 L 39 30 L 24 37 L 10 30 Z;M 10 9 L 38 9 L 38 30 L 24 37 L 10 30 Z" dur="1.5s" repeatCount="indefinite" />
                    </path>
                    {/* 旗幟內框 */}
                    <path d="M 13 12 L 35 12 L 35 28 L 24 33 L 13 28 Z" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={0.8} />
                    {/* 旗幟文字 */}
                    <text x={24} y={24} textAnchor="middle" fontSize={13} fill="white" fontWeight="bold" style={{ fontFamily: "'EduLishu', 'Noto Serif TC', serif", textShadow: '0 0 3px rgba(0,0,0,0.8)' }}>{shortName}</text>
                  </g>
                  {/* Troop count badge */}
                  <rect x={5} y={-2} width={38} height={14} rx={7} fill="rgba(0,0,0,0.8)" stroke="#d4b36a" strokeWidth={0.8} />
                  <text x={24} y={7} textAnchor="middle" fontSize={10} fill="#ffcc44" fontWeight="bold" style={{ fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
                    {formatK(Math.floor(battle.troops))}
                  </text>
                </svg>
              </div>
            );
          })}

          {/* 駐守中的我方部隊：行動戰略佈局讓玩家可直接點選後下令。 */}
          {isStrategicLayout && (() => {
            const groups = new Map<string, typeof state.armies[string][]>();
            Object.values(state.armies)
              .filter((army) => army.factionId === state.playerFactionId && !army.isMoving && army.stationedAt && !Object.values(state.battles).some((battle) => battle.armyId === army.id && battle.status !== 'retreating'))
              .forEach((army) => { const list = groups.get(army.stationedAt!) || []; list.push(army); groups.set(army.stationedAt!, list); });
            const factionColor = state.playerFactionId ? mapColorFor(state.playerFactionId, state.factions[state.playerFactionId]?.color) : '#2f4a7a';
            return Array.from(groups.entries()).map(([nodeId, armies]) => {
              const stationPass = state.passes[nodeId];
              const node = DISPLAY_NODES[nodeId] || (stationPass && DISPLAY_NODES[stationPass.from] && DISPLAY_NODES[stationPass.to]
                ? { x: (DISPLAY_NODES[stationPass.from].x + DISPLAY_NODES[stationPass.to].x) / 2, y: (DISPLAY_NODES[stationPass.from].y + DISPLAY_NODES[stationPass.to].y) / 2 }
                : undefined);
              if (!node) return null;
              const total = armies.reduce((sum, army) => sum + army.troops, 0);
              const open = mobileArmyGroup === nodeId;
              const hasSelected = armies.some((army) => army.id === state.selectedArmyId);
              return (
                <div key={`mobile-army-group-${nodeId}`} className="mobile-army-group" style={{ left: node.x * scale, top: node.y * scale }}>
                  <button
                    className={`mobile-army-flag${hasSelected || open ? ' is-active' : ''}`}
                    style={{ '--flag-color': factionColor } as CSSProperties}
                    aria-expanded={open}
                    aria-label={armies.length === 1 ? `選取${armies[0].name}` : `${state.cities[nodeId]?.name || stationPass?.name || ''}駐軍 ${armies.length} 支`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (armies.length === 1) {
                        setMobileArmyGroup(null);
                        setMobileCommandTargetId(null);
                        dispatch({ type: 'SELECT_ARMY', armyId: armies[0].id });
                      } else {
                        setMobileArmyGroup(open ? null : nodeId);
                      }
                    }}
                  >
                    <b>軍</b><span>{armies.length > 1 ? `${armies.length}支 · ` : ''}{formatK(Math.floor(total))}</span>
                  </button>
                  {open && (
                    <div className="mobile-army-picker" role="menu">
                      {armies.map((army) => (
                        <button
                          key={army.id}
                          role="menuitem"
                          className={state.selectedArmyId === army.id ? 'is-active' : undefined}
                          aria-label={`選取${army.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setMobileArmyGroup(null);
                            setMobileCommandTargetId(null);
                            dispatch({ type: 'SELECT_ARMY', armyId: army.id });
                          }}
                        >{army.name}<small>{formatK(Math.floor(army.troops))}</small></button>
                      ))}
                    </div>
                  )}
                </div>
              );
            });
          })()}

          {/* Army Inspection Panel */}
          {!isStrategicLayout && state.selectedArmyId && (() => {
            const army = state.armies[state.selectedArmyId];
            if (!army) return null;
            // Find the battle associated with this army
            const armyBattle = Object.values(state.battles).find(b => b.armyId === army.id);
            const armyFaction = state.factions[army.factionId];
            if (!armyFaction) return null;
            const general = army.generalTalentId ? eraTalents.find(t => t.id === army.generalTalentId) : null;
            return (
              <div style={{
                position: 'absolute',
                right: 96,
                top: 96,
                width: 280,
                background: '#f2e8cf',
                border: `1px solid ${armyFaction.color}`,
                borderRadius: 10,
                padding: 16,
                zIndex: 50,
                backdropFilter: 'none',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                boxShadow: '0 4px 20px rgba(43,36,27,0.2)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, borderBottom: `1px solid ${armyFaction.color}40`, paddingBottom: 8 }}>
                  <h3 style={{ color: '#2b241b', fontSize: 17, fontWeight: 'bold', margin: 0, textShadow: 'none' }}>{army.name}</h3>
                  <button onClick={() => dispatch({ type: 'SELECT_ARMY', armyId: null })} style={{ background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ fontSize: 12, color: '#7a5216', marginBottom: 8 }}>所屬：<span style={{ color: '#2b241b', fontWeight: 'bold', textShadow: 'none' }}>{armyFaction.name}</span></div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                  <div style={{ background: 'rgba(43,36,27,0.18)', padding: 8, borderRadius: 6, border: '1px solid rgba(138,106,68,0.55)' }}>
                    <div style={{ color: '#5a4a36', fontSize: 10 }}>兵力</div>
                    <div style={{ color: '#7a5216', fontSize: 15, fontWeight: 'bold' }}>{formatK(Math.floor(armyBattle?.troops || army.troops))}</div>
                  </div>
                  <div style={{ background: 'rgba(43,36,27,0.18)', padding: 8, borderRadius: 6, border: '1px solid rgba(138,106,68,0.55)' }}>
                    <div style={{ color: '#5a4a36', fontSize: 10 }}>戰力</div>
                    <div style={{ color: '#7a5216', fontSize: 15, fontWeight: 'bold' }}>{army.power}</div>
                  </div>
                </div>
                {general && (
                  <div style={{ background: 'rgba(43,36,27,0.12)', padding: 8, borderRadius: 6, marginBottom: 8, border: '1px solid rgba(138,106,68,0.55)' }}>
                    <div style={{ color: '#7a5216', fontSize: 13, fontWeight: 'bold' }}>{general.name}</div>
                    <div style={{ fontSize: 10, color: '#5a4a36' }}>{general.attrs.join('、')} · 智謀{'★'.repeat(general.strategy || 0)}{general.age ? ` · ${general.age}歲` : ''}</div>
                    {general.biography && <div style={{ fontSize: 10, color: '#7d6c55', marginTop: 4, lineHeight: 1.4 }}>{general.biography.slice(0, 60)}...</div>}
                  </div>
                )}
                {army.unitComposition && Object.keys(army.unitComposition).length > 0 && (
                  <div style={{ fontSize: 10, color: '#5a4a36', marginBottom: 8 }}>
                    {Object.entries(army.unitComposition).map(([k, v]) => `${k}:${Math.floor(v)}`).join(' / ')}
                  </div>
                )}
                {army.isTraining && (
                  <div style={{ fontSize: 11, color: '#3f6b35', marginBottom: 6 }}>
                    訓練中... {Math.floor(army.trainingProgress / 30 * 100)}%
                  </div>
                )}
                {armyBattle && (
                  <div style={{ fontSize: 11, color: '#5a4a36' }}>
                    狀態：{armyBattle.status === 'marching' ? '行軍中' :
                      armyBattle.status === 'attacking' ? '攻城中' :
                      armyBattle.status === 'encounter' ? '遭遇戰' :
                      armyBattle.status === 'retreating' ? '撤退中' : ''}
                    {armyBattle.status === 'marching' && armyBattle.path.length > 1 && (
                      <span> ({armyBattle.currentStep + 1}/{armyBattle.path.length - 1})</span>
                    )}
                  </div>
                )}
                {army.stationedAt && !armyBattle && (
                  <div style={{ fontSize: 11, color: '#5a4a36' }}>駐守：{state.cities[army.stationedAt]?.name || army.stationedAt}</div>
                )}
              </div>
            );
          })()}

          {/* Encounter Resolution Panel */}
          {state.encounterData && state.encounterData.playerSide !== 0 && (() => {
            const enc = state.encounterData;
            const f1 = state.factions[enc.faction1Id];
            const f2 = state.factions[enc.faction2Id];
            const playerSide = enc.playerSide;
            const playerFaction = playerSide === 1 ? f1 : f2;
            const enemyFaction = playerSide === 1 ? f2 : f1;
            const playerTroops = playerSide === 1 ? enc.troops1 : enc.troops2;
            const enemyTroops = playerSide === 1 ? enc.troops2 : enc.troops1;
            const playerPower = playerSide === 1 ? enc.power1 : enc.power2;
            const enemyPower = playerSide === 1 ? enc.power2 : enc.power1;
            const playerGeneralId = playerSide === 1 ? enc.general1Id : enc.general2Id;
            const playerGeneral = playerGeneralId ? (eraTalents.find(t => t.id === playerGeneralId) || state.recruitedTalents[playerGeneralId]) : null;
            const canUseTactics = playerGeneral && (playerGeneral.attrs.includes('神') || playerGeneral.attrs.includes('兵'));
            const availableTactics = ['勸降', '水淹', '火攻'];
            return (
              <div style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 360,
                background: '#f2e8cf',
                border: '2px solid #a8362a',
                borderRadius: 10,
                padding: 20,
                zIndex: 100,
                backdropFilter: 'none',
                boxShadow: '0 0 40px rgba(255,68,68,0.3)',
                fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>
                <div style={{ textAlign: 'center', marginBottom: 16 }}>
                  <div style={{ fontSize: 24, color: '#a8362a', fontWeight: 'bold', marginBottom: 8 }}>兩軍相遇</div>
                  <div style={{ fontSize: 13, color: '#7a5216' }}><span style={{ color: '#2b241b', textShadow: 'none' }}>{playerFaction?.name}</span> vs <span style={{ color: '#2b241b', textShadow: 'none' }}>{enemyFaction?.name}</span></div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  <div style={{ background: 'rgba(43,36,27,0.09)', padding: 10, borderRadius: 6, border: `1px solid ${playerFaction?.color}` }}>
                    <div style={{ color: '#2b241b', fontSize: 12, fontWeight: 'bold', marginBottom: 4, textShadow: 'none' }}>我方</div>
                    <div style={{ color: '#7a5216', fontSize: 13 }}>兵力：{formatK(playerTroops)}</div>
                    <div style={{ color: '#7a5216', fontSize: 13 }}>戰力：{playerPower}</div>
                    {playerGeneral && <div style={{ color: '#7a5216', fontSize: 11 }}>將領：{playerGeneral.name}</div>}
                  </div>
                  <div style={{ background: 'rgba(43,36,27,0.09)', padding: 10, borderRadius: 6, border: `1px solid ${enemyFaction?.color}` }}>
                    <div style={{ color: '#2b241b', fontSize: 12, fontWeight: 'bold', marginBottom: 4, textShadow: 'none' }}>敵方</div>
                    <div style={{ color: '#7a5216', fontSize: 13 }}>兵力：{formatK(enemyTroops)}</div>
                    <div style={{ color: '#7a5216', fontSize: 13 }}>戰力：{enemyPower}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 12 }}>
                  <button
                    onClick={() => dispatch({ type: 'RETREAT_FROM_ENCOUNTER' })}
                    style={{
                      padding: '8px 20px',
                      background: '#d9e2e6',
                      border: '1px solid #2f4a7a',
                      borderRadius: 4,
                      color: '#2f4a7a',
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 'bold',
                      fontFamily: "'EduLishu', serif",
                    }}
                  >撤退</button>
                </div>
                {canUseTactics ? (
                  <EncounterTacticsPanel
                    availableTactics={availableTactics}
                    onResolve={(tactics) => dispatch({ type: 'RESOLVE_ENCOUNTER', tactics })}
                  />
                ) : (
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: '#5a4a36', marginBottom: 8 }}>將領需為神級或兵屬性才能使用謀略</div>
                    <button
                      onClick={() => dispatch({ type: 'RESOLVE_ENCOUNTER', tactics: [] })}
                      style={{
                        padding: '8px 24px',
                        background: '#f0d9cf',
                        border: '1px solid #8a6a44',
                        borderRadius: 4,
                        color: '#a8362a',
                        cursor: 'pointer',
                        fontSize: 14,
                        fontWeight: 'bold',
                      }}
                    >直接交戰</button>
                  </div>
                )}
              </div>
            );
          })()}

          {Object.values(state.villages).map((village) => {
            const owner = village.ownerFactionId;
            const vp = displayOf(village.x, village.y);
            const size = Math.round(18 * mapK);
            return (
              <div
                key={village.id}
                className="map-village"
                aria-label={`${village.name}，${village.level} 級${owner ? `，${state.factions[owner]?.name || ''}` : '，無主'}`}
                title={`${village.name}（${village.level} 級）`}
                onClick={(e) => { e.stopPropagation(); setSelectedVillageId(village.id); }}
                style={{ left: vp.x * scale - size / 2, top: vp.y * scale - size / 2, width: size }}
              >
                {owner && <span className="map-pass-flag" style={{ background: mapColorFor(owner, state.factions[owner]?.color) }} />}
                <ResilientMapImage src={media('icon_village_6f85d293.webp')} label={village.name} />
                {scale >= 0.9 && mapMode !== 'political' && <div className="map-village-name">{village.name}</div>}
                {village.isUpgrading && village.upgradeProgress !== undefined && village.upgradeProgress < 100 && (
                  <div className="map-city-build"><div style={{ width: `${village.upgradeProgress}%` }} /></div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className={`game-ui-scale-layer${isStrategicLayout ? ' game-ui-scale-layer--mobile' : ''}`}
        style={{
          '--game-ui-scale': isStrategicLayout ? mobileUiScale / 100 : uiScale / 100,
          width: `calc(100% / ${isStrategicLayout ? mobileUiScale / 100 : uiScale / 100})`,
          height: `calc(100% / ${isStrategicLayout ? mobileUiScale / 100 : uiScale / 100})`,
        } as CSSProperties}
      >
      {isStrategicLayout ? (
        <MobileStrategicHud commandTargetId={mobileCommandTargetId} onClearCommandTarget={() => setMobileCommandTargetId(null)} interfaceScale={mobileUiScale} onInterfaceScaleChange={setMobileUiScale} />
      ) : (
        <TopBar uiScale={uiScale} onUiScaleChange={changeUiScale} />
      )}

      <div className={isStrategicLayout ? 'mobile-event-layer' : undefined}>
      {/* 攻城通知彈窗 */}
      {state.pendingSiegeNotification && (() => {
        const notif = state.pendingSiegeNotification;
        const targetFaction = state.factions[state.cities[notif.targetNodeId]?.factionId || ''];
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 380,
            background: '#f2e8cf',
            border: '2px solid #a8362a',
            borderRadius: 10,
            padding: 20,
            zIndex: 200,
            backdropFilter: 'none',
            boxShadow: '0 0 40px rgba(255,68,68,0.3)',
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#a8362a', fontWeight: 'bold', marginBottom: 8 }}>軍隊到達</div>
              <div style={{ fontSize: 14, color: '#7a5216' }}>
                我方「{notif.armyName}」到達「{notif.targetName}」，需要展開攻城嗎？
              </div>
            </div>
            {/* 顯示目標城市資訊 */}
            {!isStrategicLayout && targetFaction && state.cities[notif.targetNodeId] && (
              <div style={{ background: 'rgba(43,36,27,0.09)', padding: 10, borderRadius: 6, marginBottom: 16, border: `1px solid ${targetFaction.color}` }}>
                <div style={{ color: '#2b241b', fontSize: 12, fontWeight: 'bold', marginBottom: 4, textShadow: 'none' }}>{notif.targetName}</div>
                <div style={{ color: '#7a5216', fontSize: 12 }}>所屬：<span style={{ color: '#2b241b', textShadow: 'none' }}>{targetFaction.name}</span></div>
                <div style={{ color: '#7a5216', fontSize: 12 }}>
                  耐久：{formatK(Math.floor(state.cities[notif.targetNodeId].durability))} / {formatK(Math.floor(state.cities[notif.targetNodeId].maxDurability))}
                </div>
                <div style={{ color: '#a8362a', fontSize: 12, marginTop: 4 }}>
                  守軍：{formatK(state.cities[notif.targetNodeId].garrisonTroops)}（戰力60）
                </div>
                {(() => {
                  const stationedArmies = Object.values(state.armies).filter(a =>
                    a.factionId === state.cities[notif.targetNodeId].factionId &&
                    a.stationedAt === notif.targetNodeId && !a.isMoving
                  );
                  if (stationedArmies.length === 0) return null;
                  return (
                    <div style={{ color: '#7a5216', fontSize: 12, marginTop: 4 }}>
                      駐軍：{stationedArmies.map(a => `${a.name}(${formatK(a.troops)}兵)`).join('、')}
                    </div>
                  );
                })()}
              </div>
            )}
            {isStrategicLayout && targetFaction && state.cities[notif.targetNodeId] && <MobileEventActions details={{ summary: '展開目標城防細節', content: <>
              所屬：{targetFaction.name}<br />耐久：{formatK(Math.floor(state.cities[notif.targetNodeId].durability))}／{formatK(Math.floor(state.cities[notif.targetNodeId].maxDurability))}<br />守軍：{formatK(state.cities[notif.targetNodeId].garrisonTroops)}（戰力60）
              {(() => { const stationed = Object.values(state.armies).filter(a => a.factionId === state.cities[notif.targetNodeId].factionId && a.stationedAt === notif.targetNodeId && !a.isMoving); return stationed.length > 0 ? <><br />駐軍：{stationed.map(a => `${a.name}(${formatK(a.troops)}兵)`).join('、')}</> : null; })()}
            </> }} actions={[]} />}
            {(() => {
              const siegeBattle = state.battles[notif.battleId];
              const siegeCity = state.cities[notif.targetNodeId];
              return siegeBattle && siegeCity ? (
                <div style={{ fontSize: 12, color: '#5a4a36', lineHeight: 1.7, marginBottom: 10 }}>
                  我軍軍糧 {(siegeBattle.attackerSupply ?? 0).toFixed(0)} 月 · 城內存糧約 {cityStores(siegeCity).toFixed(0)} 月<br />
                  圍城：不攻城牆、幾乎無傷亡，耗盡城內存糧使其開城；強攻：破牆接戰，快但折損重。
                </div>
              ) : null;
            })()}
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                onClick={() => dispatch({ type: 'CONFIRM_SIEGE', battleId: notif.battleId, mode: 'blockade' })}
                style={{
                  flex: 1, padding: '10px 16px',
                  background: '#dde6cf', border: '1px solid #4e7a45',
                  borderRadius: 6, color: '#3f6b35', cursor: 'pointer',
                  fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >圍城</button>
              <button
                onClick={() => dispatch({ type: 'CONFIRM_SIEGE', battleId: notif.battleId, mode: 'storm' })}
                style={{
                  flex: 1, padding: '10px 16px',
                  background: '#f0d9cf', border: '1px solid #8a6a44',
                  borderRadius: 6, color: '#a8362a', cursor: 'pointer',
                  fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >強攻</button>
              <button
                onClick={() => dispatch({ type: 'DISMISS_SIEGE_NOTIFICATION' })}
                style={{
                  flex: 1, padding: '10px 16px',
                  background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)',
                  borderRadius: 6, color: '#5a4a36', cursor: 'pointer',
                  fontSize: 14, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >撤軍</button>
            </div>
          </div>
        );
      })()}

      {/* 和談後抵達敵城：玩家可決定是否進行一次性突襲 */}
      {state.pendingAmbushNotification && (() => {
        const notif = state.pendingAmbushNotification;
        const city = state.cities[notif.targetNodeId];
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 410, background: '#f2e8cf', border: '2px solid #8a6a44', borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none', boxShadow: '0 0 40px rgba(217,164,65,0.3)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>和談後的抉擇</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.6 }}>
                我方「{notif.armyName}」到達「{notif.targetName}」。由於我國已接受對方和談，是否要發起突襲？
              </div>
              {!isStrategicLayout && <div style={{ fontSize: 12, color: '#7a5216', marginTop: 8 }}>
                突襲若成功可攻下此城；戰後雙方仍立即維持和平，不會重新宣戰。
              </div>}
              {!isStrategicLayout && city && <div style={{ color: '#7a5216', fontSize: 12, marginTop: 10 }}>守軍：{formatK(city.garrisonTroops)}　耐久：{formatK(Math.floor(city.durability))}</div>}
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開突襲細節', content: <>守軍：{city ? formatK(city.garrisonTroops) : '未知'}；耐久：{city ? formatK(Math.floor(city.durability)) : '未知'}。突襲成功後雙方仍立即維持和平，不會重新宣戰。</> }} actions={[]} />}
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => dispatch({ type: 'CONFIRM_AMBUSH', battleId: notif.battleId })} style={{ flex: 1, padding: '10px 16px', background: '#e3cf9c', border: '1px solid #8a6a44', borderRadius: 6, color: '#7a5216', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>發起突襲</button>
              <button onClick={() => dispatch({ type: 'DISMISS_AMBUSH_NOTIFICATION' })} style={{ flex: 1, padding: '10px 16px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6, color: '#5a4a36', cursor: 'pointer', fontSize: 14, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>撤回軍隊</button>
            </div>
          </div>
        );
      })()}

      {/* 野外交戰結果 */}
      {state.pendingEncounterResultNotification && (() => {
        const notif = state.pendingEncounterResultNotification;
        const victory = notif.outcome === 'victory';
        const color = victory ? '#3f6b35' : '#a8362a';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 390, background: '#f2e8cf', border: `2px solid ${color}`, borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none', boxShadow: `0 0 40px ${color}44`, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color, fontWeight: 'bold', marginBottom: 8 }}>{victory ? '野外交戰勝利' : '野外交戰失利'}</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.7 }}>我方「{notif.armyName}」{victory ? '擊退敵軍' : '遭敵軍擊退'}。</div>
              {!isStrategicLayout && <><div style={{ fontSize: 14, color: '#7a5216', marginTop: 8 }}>本次損傷：{formatK(notif.losses)} 人</div>
              <div style={{ fontSize: 13, color: '#7a5216', marginTop: 8 }}>{victory ? '部隊將繼續前往' : '部隊將安全撤往'}「{notif.destinationName}」</div></>}
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開野戰細節', content: <>本次損傷：{formatK(notif.losses)} 人。{victory ? '部隊將繼續前往' : '部隊將安全撤往'}「{notif.destinationName}」。</> }} actions={[]} />}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button onClick={() => dispatch({ type: 'DISMISS_ENCOUNTER_RESULT_NOTIFICATION' })} style={{ padding: '10px 32px', background: '#d9e2e6', border: `1px solid ${color}`, borderRadius: 6, color, cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>確認</button>
            </div>
          </div>
        );
      })()}

      {/* 攻城與關隘攻防結果 */}
      {state.pendingSiegeResultNotification && (() => {
        const notif = state.pendingSiegeResultNotification;
        const attacker = state.factions[notif.attackerFactionId];
        const defender = state.factions[notif.defenderFactionId];
        const victory = notif.outcome === 'victory';
        const color = victory ? '#7a5216' : '#a8362a';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 400, background: '#f2e8cf', border: `2px solid ${color}`, borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none', boxShadow: `0 0 40px ${color}44`, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color, fontWeight: 'bold', marginBottom: 8 }}>{victory ? '攻城告捷' : '攻城受挫'}</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.7 }}>{attacker?.name || '攻方'}的「{notif.attackerArmyName}」{victory ? '攻下' : '未能攻下'}{defender?.name || '守方'}的「{notif.targetName}」{notif.targetKind === 'pass' ? '關隘' : '城池'}。</div>
            </div>
            <MobileEventActions details={{ summary: '展開攻城細節', content: <>攻守雙方：{attacker?.name || '攻方'}／{defender?.name || '守方'}；目標：{notif.targetName}。</> }} actions={[{ label: '確認戰果', onClick: () => dispatch({ type: 'DISMISS_SIEGE_RESULT_NOTIFICATION' }) }]} />
          </div>
        );
      })()}

      {/* 玩家行軍／調派／撤退完成 */}
      {state.pendingArmyArrivalNotification && (() => {
        const notif = state.pendingArmyArrivalNotification;
        const verb = notif.kind === 'retreat' ? '已撤退至' : notif.kind === 'deployment' ? '已調派駐守至' : '已抵達';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 360, background: '#f2e8cf', border: '2px solid #2f4a7a', borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none', boxShadow: '0 0 40px rgba(106,164,202,0.28)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#2f4a7a', fontWeight: 'bold', marginBottom: 8 }}>兵馬抵達</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.7 }}>我方「{notif.armyName}」{verb}「{notif.cityName}」。</div>
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開行軍細節', content: <>本次行動類型：{notif.kind === 'retreat' ? '撤退' : notif.kind === 'deployment' ? '調派駐守' : '一般行軍'}。部隊已依既有行軍規則完成移動。</> }} actions={[]} />}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button onClick={() => dispatch({ type: 'DISMISS_ARMY_ARRIVAL_NOTIFICATION' })} style={{ padding: '10px 32px', background: '#d9e2e6', border: '1px solid #2f4a7a', borderRadius: 6, color: '#2f4a7a', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>確認</button>
            </div>
          </div>
        );
      })()}

      {/* 守城通知彈窗 */}
      {state.pendingDefenseNotification && (() => {
        const notif = state.pendingDefenseNotification;
        const attackerFaction = state.factions[notif.attackerFactionId];
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 380,
            background: '#f2e8cf',
            border: '2px solid #a8362a',
            borderRadius: 10,
            padding: 20,
            zIndex: 200,
            backdropFilter: 'none',
            boxShadow: '0 0 40px rgba(255,68,68,0.3)',
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#a8362a', fontWeight: 'bold', marginBottom: 8 }}>城池受襲</div>
              <div style={{ fontSize: 14, color: '#7a5216' }}>
                我方「{notif.targetName}」遭到{attackerFaction?.name || '敵方'}「{notif.attackerArmyName}」攻擊，需要開啟守城介面嗎？
              </div>
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開守城細節', content: <>來襲方：{attackerFaction?.name || '敵方'}；來襲部隊：{notif.attackerArmyName}；目標城池：{notif.targetName}。可進入守城介面檢視城防與駐軍。</> }} actions={[]} />}
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                onClick={() => {
                  dispatch({ type: 'SELECT_NODE', nodeId: notif.targetNodeId });
                  dispatch({ type: 'DISMISS_DEFENSE_NOTIFICATION' });
                }}
                style={{
                  flex: 1, padding: '10px 16px',
                  background: '#d9e2e6', border: '1px solid #2f4a7a',
                  borderRadius: 6, color: '#2f4a7a', cursor: 'pointer',
                  fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >開啟守城介面</button>
              <button
                onClick={() => dispatch({ type: 'DISMISS_DEFENSE_NOTIFICATION' })}
                style={{
                  flex: 1, padding: '10px 16px',
                  background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)',
                  borderRadius: 6, color: '#5a4a36', cursor: 'pointer',
                  fontSize: 14, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                }}
              >稍後處理</button>
            </div>
          </div>
        );
            })()}
      {/* 被動外交通知 */}
      {state.pendingDiplomacyNotification && (() => {
        const notif = state.pendingDiplomacyNotification;
        const diploColors: Record<string, string> = {
          war: '#ff4444', alliance: '#44ff88', peace: '#44aaff', befriend: '#ffaa44', break: '#aa44ff',
        };
        const diploTitles: Record<string, string> = {
          war: '宣戰', alliance: '結盟', peace: '求和', befriend: '示好', break: '斷交',
        };
        const color = diploColors[notif.diploType] || '#7a5216';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 400, background: '#f2e8cf', border: `2px solid ${color}`,
            borderRadius: 10, padding: 20, zIndex: 200, backdropFilter: 'none',
            boxShadow: `0 0 40px ${color}33`, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color, fontWeight: 'bold', marginBottom: 8 }}>
                {diploTitles[notif.diploType] || '外交'}
              </div>
              <div style={{ fontSize: 14, color: '#7a5216' }}>{notif.message}</div>
            </div>
            <MobileEventActions details={{ summary: '展開外交細節', content: <>此函已依既有外交規則結算；可至稷府檢視列國關係與後續選項。</> }} actions={[{ label: '確認', onClick: () => dispatch({ type: 'DISMISS_DIPLOMACY_NOTIFICATION' }) }]} />
          </div>
        );
      })()}
      {/* 同盟遭宣戰：請玩家決定是否以同盟名義參戰 */}
      {state.pendingAllianceWarNotification && (() => {
        const notif = state.pendingAllianceWarNotification;
        const ally = state.factions[notif.allyFactionId];
        const enemy = state.factions[notif.enemyFactionId];
        if (!ally || !enemy) return null;
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 440, background: '#f2e8cf', border: '2px solid #8a6a44',
            borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none',
            boxShadow: '0 0 40px rgba(196,163,90,0.25)', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>同盟告急</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.8 }}>
                我方同盟<strong style={{ color: '#7a5216' }}>「{ally.name}」</strong>與<strong style={{ color: '#a8362a' }}>「{enemy.name}」</strong>發生戰事。<br />
                是否以同盟名義向「{enemy.name}」宣戰？
              </div>
              <div style={{ color: '#5a4a36', fontSize: 11, marginTop: 8 }}>參戰後，雙方佔城與損兵成果將合併判定戰爭結束。</div>
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開同盟戰事細節', content: <>參戰後，玩家與同盟的佔城及損兵成果會合併判定此戰結束；拒絕則不會加入本次同盟防衛。</> }} actions={[]} />}
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => dispatch({ type: 'RESPOND_ALLIANCE_WAR', participate: true })} style={{
                flex: 1, padding: '10px 12px', background: '#f0d9cf', border: '1px solid #a8362a', borderRadius: 6,
                color: '#a8362a', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>以同盟名義參戰</button>
              <button onClick={() => dispatch({ type: 'RESPOND_ALLIANCE_WAR', participate: false })} style={{
                flex: 1, padding: '10px 12px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6,
                color: '#5a4a36', cursor: 'pointer', fontSize: 14, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>暫不參戰</button>
            </div>
          </div>
        );
      })()}
      {/* 玩家國力第一時的主動稱霸決策 */}
      {state.pendingHegemonyProclamationNotification && (() => {
        const notif = state.pendingHegemonyProclamationNotification;
        const candidate = state.factions[notif.candidateFactionId];
        const current = notif.currentHegemonId ? state.factions[notif.currentHegemonId] : null;
        if (!candidate) return null;
        return <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 440, background: '#f2e8cf', border: '2px solid #8a6a44', borderRadius: 10, padding: 21, zIndex: 240, boxShadow: '0 0 48px rgba(224,182,90,.30)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 24, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>國力冠絕天下</div><div style={{ color: '#7a5216', fontSize: 14, lineHeight: 1.85 }}>我國<strong style={{ color: candidate.color }}>「{candidate.name}」</strong>國力已躍居列國第一。{current ? <>現任霸主為<strong style={{ color: '#7a5216' }}>「{current.name}」</strong>；</> : ''}是否詔告天下，正式僭越為霸？</div></div>
          {isStrategicLayout && <MobileEventActions details={{ summary: '展開稱霸影響', content: <>稱霸後，原霸主的附庸將恢復獨立；既有同盟不受影響。</> }} actions={[]} />}
          <div style={{ display: 'flex', gap: 10 }}><button onClick={() => dispatch({ type: 'PROCLAIM_HEGEMONY' })} style={{ flex: 1, padding: '10px 12px', background: '#e3cf9c', border: '1px solid #8a6a44', borderRadius: 6, color: '#7a5216', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>詔告天下</button><button onClick={() => dispatch({ type: 'DISMISS_HEGEMONY_PROCLAMATION' })} style={{ flex: 1, padding: '10px 12px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6, color: '#2b241b', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>暫緩，前往稷府</button></div>
        </div>;
      })()}
      {/* 霸主易主通知 */}
      {state.pendingHegemonChangeNotification && (() => {
        const notif = state.pendingHegemonChangeNotification;
        const newHegemon = state.factions[notif.newHegemonId];
        const oldHegemon = notif.oldHegemonId ? state.factions[notif.oldHegemonId] : null;
        if (!newHegemon) return null;
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 420, background: '#f2e8cf', border: '2px solid #8a6a44', borderRadius: 10, padding: 20, zIndex: 230, boxShadow: '0 0 40px rgba(209,173,85,.25)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 23, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>天下易主</div><div style={{ color: '#7a5216', fontSize: 14, lineHeight: 1.8 }}>{oldHegemon ? <>原霸主<strong style={{ color: '#7a5216' }}>「{oldHegemon.name}」</strong>國力已不及群雄。</> : '列國國力評比已定。'}<br /><strong style={{ color: newHegemon.color }}>「{newHegemon.name}」</strong>以國力 <strong style={{ color: '#7a5216' }}>{(newHegemon.nationalPower || 0).toFixed(1)}</strong> 成為新任霸主。{(notif.forcedWarFactionIds || []).length > 0 && <><br /><span style={{ color: '#a8362a', fontSize: 12 }}>原霸主及其前附庸已就此向我國宣戰。</span></>}</div></div>
            <MobileEventActions details={{ summary: '展開國力評比細節', content: <>國力評比依城池、人口、糧草、中央軍與政策完成度計算；可至稷府查看完整列國排名。</> }} actions={[{ label: '謹記天下大勢', onClick: () => dispatch({ type: 'DISMISS_HEGEMON_CHANGE_NOTIFICATION' }) }]} />
          </div>
        );
      })()}
      {/* AI 取代玩家霸主時的獨立宣戰裁決 */}
      {state.pendingHegemonTakeoverNotification && (() => {
        const notif = state.pendingHegemonTakeoverNotification;
        const newHegemon = state.factions[notif.newHegemonId];
        const player = state.factions[notif.oldHegemonId];
        if (!newHegemon || !player) return null;
        return <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 440, background: '#f2e8cf', border: '2px solid #a8362a', borderRadius: 10, padding: 21, zIndex: 245, boxShadow: '0 0 48px rgba(199,107,82,.30)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 23, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>霸業受挫</div><div style={{ color: '#7a5216', fontSize: 14, lineHeight: 1.85 }}><strong style={{ color: newHegemon.color }}>「{newHegemon.name}」</strong>已取代我國，成為新任霸主。<br />是否立即向其宣戰，爭奪天下正統？</div></div>
          {isStrategicLayout && <MobileEventActions details={{ summary: '展開宣戰後果', content: <>若選擇宣戰，兩國既有同盟將立即解除。</> }} actions={[]} />}
          <div style={{ display: 'flex', gap: 10 }}><button onClick={() => dispatch({ type: 'DISMISS_HEGEMON_TAKEOVER_NOTIFICATION', declareWar: true })} style={{ flex: 1, padding: '10px 12px', background: '#f0d9cf', border: '1px solid #a8362a', borderRadius: 6, color: '#a8362a', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>立即宣戰</button><button onClick={() => dispatch({ type: 'DISMISS_HEGEMON_TAKEOVER_NOTIFICATION', declareWar: false })} style={{ flex: 1, padding: '10px 12px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6, color: '#2b241b', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>暫不宣戰</button></div>
        </div>;
      })()}
      {/* 附庸因國力或霸主易主而脫離 */}
      {state.pendingVassalBreakawayNotification && (() => {
        const notif = state.pendingVassalBreakawayNotification;
        const faction = state.factions[notif.factionId];
        const former = state.factions[notif.formerHegemonId];
        if (!faction || !former) return null;
        const text = notif.reason === 'outgrew'
          ? `${faction.name}的國力已超越原霸主，依制脫離附庸關係。`
          : `${former.name}失去霸主地位，${faction.name}與其所有附庸關係均告解除。`;
        return <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 410, background: '#f2e8cf', border: '2px solid #6a4a7a', borderRadius: 10, padding: 20, zIndex: 230, boxShadow: '0 0 40px rgba(169,139,208,.20)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 21, color: '#6a4a7a', fontWeight: 'bold', marginBottom: 8 }}>邦屬關係變動</div><div style={{ color: '#6a4a7a', fontSize: 14, lineHeight: 1.8 }}>{text}{!isStrategicLayout && <><br /><span style={{ color: '#5a4a36', fontSize: 11 }}>此變動不會直接引發戰爭，既有同盟亦維持有效。</span></>}</div></div>
          {isStrategicLayout && <MobileEventActions details={{ summary: '展開邦屬影響', content: <>此變動不會直接引發戰爭，既有同盟亦維持有效。</> }} actions={[]} />}
          <button onClick={() => dispatch({ type: 'DISMISS_VASSAL_BREAKAWAY_NOTIFICATION' })} style={{ width: '100%', padding: '10px 16px', background: '#e4d9e6', border: '1px solid #6a4a7a', borderRadius: 6, color: '#6a4a7a', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>知悉</button>
        </div>;
      })()}
      {/* 霸主調停與反擊決斷 */}
      {state.pendingMediationNotification && (() => {
        const notif = state.pendingMediationNotification;
        const hegemon = state.factions[notif.hegemonId];
        const attacker = state.factions[notif.attackerFactionId];
        const defender = state.factions[notif.defenderFactionId];
        const isPlayerAttacker = state.playerFactionId === notif.attackerFactionId;
        if (!hegemon || !attacker || !defender) return null;
        const isConflict = notif.mode === 'vassalConflict';
        const title = notif.mode === 'retaliate' ? '霸主問罪' : '霸主調停';
        const body = notif.mode === 'retaliate'
          ? `${attacker.name}拒絕接受調停。是否以霸主「${hegemon.name}」之名向其宣戰？`
          : isConflict
            ? `${attacker.name}與${defender.name}同為${hegemon.name}附庸。霸主要求停止戰事。`
            : `${attacker.name}正在進攻我方附庸「${defender.name}」。是否派員調停？`;
        const acceptLabel = notif.mode === 'retaliate' ? '對其宣戰' : isConflict ? (isPlayerAttacker ? '接受調停' : '遵從調停') : '嘗試調停';
        const rejectLabel = notif.mode === 'retaliate' ? '暫不宣戰' : isConflict ? (isPlayerAttacker ? '拒絕，脫離附庸' : '確認停戰') : '暫不介入';
        return <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 430, background: '#f2e8cf', border: '2px solid #6a4a7a', borderRadius: 10, padding: 20, zIndex: 235, boxShadow: '0 0 42px rgba(181,139,221,.24)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 22, color: '#6a4a7a', fontWeight: 'bold', marginBottom: 8 }}>{title}</div><div style={{ color: '#6a4a7a', fontSize: 14, lineHeight: 1.8 }}>{body}{!isStrategicLayout && isConflict && isPlayerAttacker && <><br /><span style={{ color: '#a8362a', fontSize: 11 }}>拒絕即脫離附庸，並視為向霸主及其餘附庸開戰。</span></>}</div></div>
          {isStrategicLayout && <MobileEventActions details={{ summary: '展開調停後果', content: <>{isConflict && isPlayerAttacker ? '拒絕即脫離附庸，並視為向霸主及其餘附庸開戰。' : '本次回應將依既有霸主、附庸與戰爭規則結算。'}</> }} actions={[]} />}
          <div style={{ display: 'flex', gap: 10 }}><button onClick={() => dispatch({ type: 'RESPOND_MEDIATION', accept: true })} style={{ flex: 1, padding: '10px 12px', background: '#e4d9e6', border: '1px solid #6a4a7a', borderRadius: 6, color: '#6a4a7a', cursor: 'pointer', fontSize: 13, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>{acceptLabel}</button><button onClick={() => dispatch({ type: 'RESPOND_MEDIATION', accept: isConflict && !isPlayerAttacker })} style={{ flex: 1, padding: '10px 12px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6, color: '#2b241b', cursor: 'pointer', fontSize: 13, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>{rejectLabel}</button></div>
        </div>;
      })()}
      {/* 霸主遭襲時的附庸徵召 */}
      {state.pendingVassalCallToArmsNotification && (() => {
        const notif = state.pendingVassalCallToArmsNotification;
        const hegemon = state.factions[notif.hegemonId];
        const attacker = state.factions[notif.attackerFactionId];
        if (!hegemon || !attacker) return null;
        return <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 430, background: '#f2e8cf', border: '2px solid #8a6a44', borderRadius: 10, padding: 20, zIndex: 235, boxShadow: '0 0 42px rgba(196,145,84,.24)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}><div style={{ fontSize: 22, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>霸主徵召</div><div style={{ color: '#7a5216', fontSize: 14, lineHeight: 1.8 }}>{attacker.name}已向我國宣戰。是否向 {hegemon.vassals?.length || 0} 個附庸發出參戰徵召？{!isStrategicLayout && <><br /><span style={{ color: '#5a4a36', fontSize: 11 }}>各附庸依對我方好感度獨立判定，成功率最高 20%。</span></>}</div></div>
          {isStrategicLayout && <MobileEventActions details={{ summary: '展開徵召細節', content: <>各附庸依對我方好感度獨立判定，成功率最高 20%。</> }} actions={[]} />}
          <div style={{ display: 'flex', gap: 10 }}><button onClick={() => dispatch({ type: 'RESPOND_CALL_TO_ARMS', participate: true })} style={{ flex: 1, padding: '10px 12px', background: '#e3cf9c', border: '1px solid #8a6a44', borderRadius: 6, color: '#7a5216', cursor: 'pointer', fontSize: 13, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>徵召附庸</button><button onClick={() => dispatch({ type: 'RESPOND_CALL_TO_ARMS', participate: false })} style={{ flex: 1, padding: '10px 12px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)', borderRadius: 6, color: '#2b241b', cursor: 'pointer', fontSize: 13, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>{'暫不徵召'}</button></div>
        </div>;
      })()}
      {/* 朝臣逝世通知 */}
      {state.pendingMinisterDeathNotification && (() => {
        const notif = state.pendingMinisterDeathNotification;
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 400, background: '#f2e8cf', border: '2px solid #8a6a44',
            borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none',
            boxShadow: '0 0 40px rgba(184,145,88,0.30)', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>朝臣逝世</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.7 }}>
                我國<strong style={{ color: '#7a5216' }}>「{notif.officeName}」</strong><strong style={{ color: '#7a5216' }}>「{notif.talentName}」</strong>逝世，請問是否要任命新朝臣？
              </div>
            </div>
            {isStrategicLayout && <MobileEventActions details={{ summary: '展開職位處理細節', content: <>「{notif.officeName}」已出現空缺。前往任命會開啟朝堂，玩家可依既有官職與人才規則安排繼任者。</> }} actions={[]} />}
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => {
                dispatch({ type: 'DISMISS_MINISTER_DEATH_NOTIFICATION' });
                dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'court' });
              }} style={{
                flex: 1, padding: '10px 16px', background: '#e3cf9c', border: '1px solid #8a6a44',
                borderRadius: 6, color: '#7a5216', cursor: 'pointer', fontSize: 14, fontWeight: 'bold', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>前往任命</button>
              <button onClick={() => dispatch({ type: 'DISMISS_MINISTER_DEATH_NOTIFICATION' })} style={{
                flex: 1, padding: '10px 16px', background: '#f2e8cf', border: '1px solid rgba(138,106,68,0.55)',
                borderRadius: 6, color: '#5a4a36', cursor: 'pointer', fontSize: 14, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              }}>稍後處理</button>
            </div>
          </div>
        );
      })()}
      {/* 宗府子嗣出生通知 */}
      {state.pendingRoyalBirthNotification && (() => {
        const notif = state.pendingRoyalBirthNotification;
        const faction = state.factions[notif.factionId];
        if (!faction) return null;
        const title = notif.gender === 'male' ? '宗府誕下公子' : '宗府誕下公主';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 400, background: '#f2e8cf', border: '2px solid #8a6a44',
            borderRadius: 10, padding: 20, zIndex: 220, backdropFilter: 'none',
            boxShadow: '0 0 40px rgba(210,142,112,0.30)', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>{title}</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.7 }}>
                {faction.name}宗府傳來喜訊，<strong style={{ color: '#7a5216' }}>{notif.childName}</strong>平安誕生。此子日後年滿十四歲，即可由宗府任命為儲君或朝臣。
              </div>
            </div>
            <MobileEventActions details={{ summary: '展開宗府細節', content: <>可至宗府查看子嗣與宗室狀態，並進行後續宗府管理。</> }} actions={[{ label: '確認喜訊', onClick: () => dispatch({ type: 'DISMISS_ROYAL_BIRTH_NOTIFICATION' }) }]} />
          </div>
        );
      })()}
      {/* 已滅政權的復國暴動戰報 */}
      {state.pendingRestorationRebellionNotification && (() => {
        const notif = state.pendingRestorationRebellionNotification;
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 420, background: '#f2e8cf', border: '2px solid #a8362a',
            borderRadius: 10, padding: 20, zIndex: 240, backdropFilter: 'none',
            boxShadow: '0 0 42px rgba(200,103,88,.30)', fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 22, color: '#a8362a', fontWeight: 'bold', marginBottom: 8 }}>復國暴動</div>
              <div style={{ fontSize: 14, color: '#a8362a', lineHeight: 1.75 }}>
                <strong style={{ color: '#7a5216' }}>{notif.factionName}</strong>殘部於<strong style={{ color: '#7a5216' }}>{notif.capitalName}</strong>起事，並奪取相鄰的<strong style={{ color: '#7a5216' }}>{notif.adjacentCityName}</strong>；復國軍已向我國宣戰。
              </div>
            </div>
            <MobileEventActions details={{ summary: '展開戰局細節', content: <>復國軍已重新取得兩座相鄰城池，外交關係已重設為直接交戰。可關閉戰報後調遣中央軍應戰。</> }} actions={[{ label: '整軍應戰', onClick: () => dispatch({ type: 'DISMISS_RESTORATION_REBELLION_NOTIFICATION' }) }]} />
          </div>
        );
      })()}
      {/* 霸道／皇道終局結算 */}
      {state.pendingVictoryNotification && (() => {
        const notif = state.pendingVictoryNotification;
        const isHuang = notif.path === 'huang';
        return (
          <div className={isStrategicLayout ? 'mobile-battle-report-card' : undefined} style={{
            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: 430, background: '#f2e8cf', border: `2px solid ${isHuang ? '#8a6a44' : '#8a6a44'}`,
            borderRadius: 10, padding: 20, zIndex: 245, backdropFilter: 'none',
            boxShadow: `0 0 48px ${isHuang ? 'rgba(226,188,88,.34)' : 'rgba(185,131,89,.30)'}`, fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 24, color: isHuang ? '#7a5216' : '#7a5216', fontWeight: 'bold', marginBottom: 8 }}>{notif.title}</div>
              <div style={{ fontSize: 14, color: '#7a5216', lineHeight: 1.8 }}>{notif.message}</div>
            </div>
            <MobileEventActions details={{ summary: '展開終局條件', content: <>{isHuang ? '皇道條件：所有其他政權均已滅亡。' : '霸道條件：我國為正式霸主，且所有仍在場政權皆為我國附庸。'}</> }} actions={[{ label: '記錄功業', onClick: () => dispatch({ type: 'DISMISS_VICTORY_NOTIFICATION' }) }]} />
          </div>
        );
      })()}
      </div>
      {/* Side panels */}
      {state.selectedNodeId && state.cities[state.selectedNodeId] && (
        isStrategicLayout && !mobileCityDetailOpen ? (
          <MobileCitySummary cityId={state.selectedNodeId} onOpenDetail={() => setMobileCityDetailOpen(true)} />
        ) : (
          <CityPanel cityId={state.selectedNodeId} mobile={isStrategicLayout} />
        )
      )}
      {state.selectedFarmId && state.farms[state.selectedFarmId] && (
        <FarmPanel farmId={state.selectedFarmId} />
      )}
      {state.selectedPassId && state.passes[state.selectedPassId] && (
        <PassPanel passId={state.selectedPassId} />
      )}
      {state.selectedFactionCapital && (
        <DiplomacyPanel capitalNodeId={state.selectedFactionCapital} mobile={isStrategicLayout} />
      )}

      {state.showCourtPanel && <CourtPanel />}
      {state.showCapitalPanel && <CapitalPanel mobile={isStrategicLayout} />}

      {!isStrategicLayout && <SidePanels />}
      {!isStrategicLayout && <NationInfoPanel />}
      <BuildToolbar visible={buildOpen} mobile={isStrategicLayout} />

      {/* 野村面板 */}
      {selectedVillageId && state.villages[selectedVillageId] && (
        (() => {
          const village = state.villages[selectedVillageId];
          const isPlayerOwned = village.ownerFactionId === state.playerFactionId;
          const playerCities = state.playerFactionId
            ? Object.values(state.cities).filter(c => c.factionId === state.playerFactionId)
            : [];
          return (
            <div style={{
              position: 'absolute',
              right: 96,
              top: 96,
              width: 280,
              background: '#f2e8cf',
              border: '1px solid rgba(138,106,68,0.45)',
              borderRadius: 8,
              padding: 16,
              zIndex: 50,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              color: '#7a5216',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 16, color: '#7a5216', margin: 0 }}>{village.name}</h3>
                <button onClick={() => setSelectedVillageId(null)} style={{ background: 'none', border: 'none', color: '#5a4a36', cursor: 'pointer', fontSize: 16 }}>✕</button>
              </div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>等級：{village.level} / 3</div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                  所屬：{village.ownerFactionId ? eraFactions[village.ownerFactionId]?.name : '無主野村'}
              </div>
              {!village.ownerFactionId && state.playerFactionId && (
                <>
                  <div style={{ fontSize: 12, color: '#5a4a36', marginBottom: 8 }}>連接至我方城池以歸屬：</div>
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        dispatch({ type: 'CONNECT_VILLAGE', villageId: village.id, cityId: e.target.value });
                      }
                    }}
                    style={{ width: '100%', padding: '6px', background: '#f2e8cf', color: '#7a5216', border: '1px solid rgba(138,106,68,0.45)', borderRadius: 4, fontSize: 12 }}
                  >
                    <option value="">選擇城池...</option>
                    {playerCities.map((city) => (
                      <option key={city.id} value={city.id}>{city.name}</option>
                    ))}
                  </select>
                  <div style={{ fontSize: 11, color: '#5a4a36', marginTop: 4 }}>消耗：500糧草</div>
                </>
              )}
              {isPlayerOwned && village.level < 3 && (
                <button
                  onClick={() => dispatch({ type: 'UPGRADE_VILLAGE', villageId: village.id })}
                  style={{
                    width: '100%',
                    padding: '8px',
                    marginTop: 8,
                    background: '#dde6cf',
                    border: '1px solid rgba(138,106,68,0.45)',
                    color: '#7a5216',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 13,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  升級（消耗{300 * village.level}糧草）
                </button>
              )}
              {isPlayerOwned && village.level >= 3 && (
                <button
                  onClick={() => dispatch({ type: 'UPGRADE_VILLAGE', villageId: village.id })}
                  style={{
                    width: '100%',
                    padding: '8px',
                    marginTop: 8,
                    background: '#e3cf9c',
                    border: '1px solid rgba(138,106,68,0.45)',
                    color: '#7a5216',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 13,
                    fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  }}
                >
                  升格為城鎮
                </button>
              )}
              {village.level >= 3 && !isPlayerOwned && (
                <div style={{ fontSize: 12, color: '#5a4a36', marginTop: 8 }}>已達最高等級</div>
              )}
            </div>
          );
        })()
      )}

      {/* 新手教學覆蓋層 */}
      {state.tutorialEnabled && state.tutorialVisible && (
        <TutorialOverlay />
      )}

      {/* 教學喚出按鈕 */}
      {state.tutorialEnabled && !state.tutorialVisible && (
        <button
          onClick={() => dispatch({ type: 'TOGGLE_TUTORIAL_VISIBLE' })}
          style={{
            position: 'absolute',
            bottom: 20,
            left: 20,
            padding: '8px 16px',
            background: '#d9e2e6',
            border: '1px solid rgba(138,106,68,0.45)',
            color: '#2f4a7a',
            borderRadius: 6,
            cursor: 'pointer',
            fontSize: 13,
            zIndex: 100,
            fontFamily: "'EduLishu', 'Noto Serif TC', serif",
          }}
        >
          教學
        </button>
      )}

      {(
        <div className={`hud-map-tools${isStrategicLayout ? ' is-mobile' : ''}`} aria-label="地圖工具">
          <div className="hud-plate hud-segment" role="group" aria-label="地圖模式">
            <button type="button" aria-pressed={mapMode === 'terrain'} onClick={() => setMapMode('terrain')}>地形</button>
            <button type="button" aria-pressed={mapMode === 'political'} onClick={() => setMapMode('political')}>列國</button>
          </div>
          <button type="button" className="hud-plate hud-tool-button" aria-pressed={buildOpen} onClick={() => setBuildOpen((v) => !v)}>營建</button>
        </div>
      )}
      {!isStrategicLayout && (
        <div className="hud-time" aria-label="時間">
          <div className="hud-plate hud-segment" role="group" aria-label="倍速">
            <button type="button" aria-pressed={state.gameSpeed === 1} onClick={() => { dispatch({ type: 'SET_GAME_SPEED', speed: 1 }); dispatch({ type: 'RESUME' }); }}>1×</button>
            <button type="button" aria-pressed={state.gameSpeed === 3} onClick={() => { dispatch({ type: 'SET_GAME_SPEED', speed: 3 }); dispatch({ type: 'RESUME' }); }}>3×</button>
          </div>
          <button
            type="button"
            className="hud-time-main"
            aria-label={state.phase === 'paused' ? '繼續推演' : '暫停推演'}
            onClick={() => dispatch({ type: state.phase === 'paused' ? 'RESUME' : 'PAUSE' })}
          >
            {state.phase === 'paused'
              ? <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
              : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>}
            <span>{state.phase === 'paused' ? '推演' : '暫停'}</span>
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
