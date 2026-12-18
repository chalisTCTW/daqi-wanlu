import { useState, useEffect, useRef } from 'react';
import React from 'react';
import { useGame } from '../contexts/GameContext';
import { ERA_CONFIGS, GAME_CONSTANTS, MAP_NODES, MAP_WIDTH, MAP_HEIGHT, MAP_IMAGE, ROADS, PASSES, getEraConfig, getRoadWaypoints, TERRITORY_POLYGONS, type FactionConfig } from '../../../shared/gameData';
import { formatK } from '../lib/utils';
import { media } from '../lib/media';

// 與遊戲內相同的去飽和色函數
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

// 陸地遮罩 PNG（與遊戲內相同）
const LAND_MASK_URL = media('land_mask_proper_9ec35430.png');
const MENU_BACKGROUND_VIDEO = media('daqigame-menu-background_6f690d21.mp4');

export default function FactionSelect() {
  const { state, dispatch } = useGame();
  const [selectedFaction, setSelectedFaction] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedEra, setSelectedEra] = useState<string>(() => getEraConfig(state.era).id);
  const [flashOn, setFlashOn] = useState(true);
  const isTutorial = state.tutorialEnabled;
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const eraConfig = getEraConfig(selectedEra);
  const eraFactions = eraConfig.factions;

  // 閃爍動畫
  useEffect(() => {
    if (!selectedFaction) return;
    const interval = setInterval(() => {
      setFlashOn(prev => !prev);
    }, 500);
    return () => clearInterval(interval);
  }, [selectedFaction]);

  const handleConfirm = () => {
    if (selectedFaction) {
      dispatch({ type: 'START_GAME', factionId: selectedFaction, era: selectedEra });
    }
  };

  const backgroundImageUrl = media('ukiyoe-bg_0e0476b1.webp');

  const renderStars = (difficulty: number) => {
    return '★'.repeat(difficulty) + '☆'.repeat(Math.max(0, 5 - difficulty));
  };

  const calcFoodPerSec = (faction: FactionConfig) => {
    const cityCount = faction.cities.length;
    const farmCount = cityCount;
    const cityFood = cityCount * GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION;
    const farmFood = farmCount * GAME_CONSTANTS.FARM_BASE_PRODUCTION;
    return Math.round((cityFood + farmFood) / 12);
  };

  // 取得政權首都座標
  const getFactionCapital = (factionId: string) => {
    const faction = eraFactions[factionId];
    if (!faction) return null;
    return MAP_NODES[eraConfig.capitalNodeIds[factionId] || faction.capital] || null;
  };

  // 判斷城池是否屬於選中的政權（用於閃爍）
  const isCitySelected = (factionId: string) => selectedFaction === factionId;

  return (
    <div
      className="fixed inset-0 w-screen h-screen flex flex-col items-center justify-center overflow-hidden"
      style={{
        background: '#0a1224',
        padding: 'clamp(8px, 1.5vh, 16px) clamp(12px, 2vw, 24px)',
      }}
    >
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
      {/* 古風邊框 */}
      <div className="fixed inset-0 pointer-events-none" style={{ border: '3px solid #c4a35a', boxShadow: 'inset 0 0 0 1px rgba(196,163,90,0.3), inset 0 0 30px rgba(196,163,90,0.1)', zIndex: 9998 }} />
      {/* Semi-transparent overlay */}
      <div className="fixed inset-0" style={{ background: 'rgba(15, 25, 50, 0.30)', zIndex: 1 }} />

      {/* Content */}
      <div className="relative z-10 flex h-full min-h-0 flex-col items-center justify-center w-full" style={{ maxWidth: '1400px', gap: 'clamp(5px, 1vh, 10px)' }}>
        {/* Title Section */}
        <div className="text-center" style={{ marginBottom: 'clamp(0px, 0.8vh, 6px)' }}>
          <h1
            className="mb-1"
            style={{
              fontSize: 'clamp(24px, 4.3vh, 46px)',
              color: '#e8d5b7',
              textShadow: '0 0 20px rgba(232, 213, 183, 0.3), 2px 2px 4px rgba(0,0,0,0.8)',
              letterSpacing: '0.18em',
              paddingLeft: '0.18em',
              fontWeight: 700,
              background: 'linear-gradient(180deg, #fff4bd 0%, #eac866 48%, #ab762a 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            大祁萬年錄 風起倉見
          </h1>
          <p className="tracking-[0.3em]"
            style={{ fontSize: 'clamp(13px, 2.2vh, 18px)', color: '#c4a35a', textShadow: '1px 1px 3px rgba(0,0,0,0.8)', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}
          >
            千帆競逐 · 萬象更新
          </p>
          <div className="text-xs tracking-widest" style={{ marginTop: 'clamp(0px, 0.5vh, 4px)', color: '#8a8070' }}>
            公元 {eraConfig.startYear} 年 · 天下紛爭
          </div>
        </div>

        {/* 左地圖 + 右條列 */}
        <div className="w-full flex flex-row gap-4" style={{ height: 'clamp(135px, 44vh, 460px)', flexShrink: 1 }}>
          {/* 左半邊：遊戲地圖（與遊戲內完全相同的疆域渲染方式，只移除城池圖示/道路線/野村） */}
          <div
            ref={mapContainerRef}
            style={{
              flex: '1 1 50%',
              borderRadius: 12,
              overflow: 'hidden',
              border: '2px solid rgba(196,163,90,0.4)',
              boxShadow: '0 0 20px rgba(0,0,0,0.5)',
              position: 'relative',
              background: '#1a1a2a',
            }}
          >
            <svg
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              style={{ width: '100%', height: '100%', display: 'block' }}
            >
              <defs>
                {/* 陸地遮罩：與遊戲內相同 */}
                <mask id="faction-select-land-mask">
                  <image
                    href={LAND_MASK_URL}
                    width={MAP_WIDTH}
                    height={MAP_HEIGHT}
                    preserveAspectRatio="none"
                  />
                </mask>
              </defs>

              {/* 遊戲背景地圖 */}
              <image
                href={MAP_IMAGE}
                x={0}
                y={0}
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                opacity={0.85}
              />

              {/* 疆域漸層上色（套用陸地遮罩，與遊戲內完全相同） */}
              <g mask="url(#faction-select-land-mask)">
                {/* 每個城鎮的圓形漸層（與遊戲內相同） */}
                {Object.entries(eraFactions).map(([factionId, faction]) => {
                  const isSelected = isCitySelected(factionId);
                  const color = faction.color;
                  const desatColor = desaturateColor(color, 0.45);
                  return faction.cities.map((cityId) => {
                    const node = MAP_NODES[cityId];
                    if (!node) return null;
                    const radius = isSelected ? (flashOn ? 240 : 200) : 200;
                    const baseOpacity = isSelected ? (flashOn ? 0.75 : 0.45) : 0.35;
                    const gradId = `fs-city-grad-${cityId}`;
                    return (
                      <g key={`fs-city-${cityId}`} style={{ mixBlendMode: 'screen' }}>
                        <defs>
                          <radialGradient id={gradId} cx={node.x} cy={node.y} r={radius} gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor={desatColor} stopOpacity={baseOpacity * 0.60} />
                            <stop offset="30%" stopColor={desatColor} stopOpacity={baseOpacity * 0.42} />
                            <stop offset="60%" stopColor={desatColor} stopOpacity={baseOpacity * 0.22} />
                            <stop offset="85%" stopColor={desatColor} stopOpacity={baseOpacity * 0.06} />
                            <stop offset="100%" stopColor={desatColor} stopOpacity={0} />
                          </radialGradient>
                        </defs>
                        <circle cx={node.x} cy={node.y} r={radius} fill={`url(#${gradId})`} />
                      </g>
                    );
                  });
                })}

                {/* 關隘的圓形漸層（與遊戲內相同） */}
                {PASSES.map((passData, idx) => {
                  const fromNode = MAP_NODES[passData.from];
                  const toNode = MAP_NODES[passData.to];
                  if (!fromNode || !toNode) return null;
                  // 判斷關隘所屬政權
                  const fromFaction = Object.values(eraFactions).find(f => f.cities.includes(passData.from));
                  if (!fromFaction) return null;
                  const isSelected = isCitySelected(fromFaction.id);
                  const color = fromFaction.color;
                  const desatColor = desaturateColor(color, 0.45);
                  const cx = (fromNode.x + toNode.x) / 2;
                  const cy = (fromNode.y + toNode.y) / 2;
                  const radius = isSelected ? (flashOn ? 160 : 130) : 130;
                  const baseOpacity = isSelected ? (flashOn ? 0.65 : 0.40) : 0.30;
                  const gradId = `fs-pass-grad-${idx}`;
                  return (
                    <g key={`fs-pass-${idx}`} style={{ mixBlendMode: 'screen' }}>
                      <defs>
                        <radialGradient id={gradId} cx={cx} cy={cy} r={radius} gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor={desatColor} stopOpacity={baseOpacity * 0.50} />
                          <stop offset="50%" stopColor={desatColor} stopOpacity={baseOpacity * 0.25} />
                          <stop offset="85%" stopColor={desatColor} stopOpacity={baseOpacity * 0.04} />
                          <stop offset="100%" stopColor={desatColor} stopOpacity={0} />
                        </radialGradient>
                      </defs>
                      <circle cx={cx} cy={cy} r={radius} fill={`url(#${gradId})`} />
                    </g>
                  );
                })}

                {/* 沿道路的漸層帶（與遊戲內相同） */}
                {ROADS.map((road, idx) => {
                  const [roadFrom, roadTo] = road;
                  const fromFaction = Object.values(eraFactions).find(f => f.cities.includes(roadFrom));
                  const toFaction = Object.values(eraFactions).find(f => f.cities.includes(roadTo));
                  if (!fromFaction || !toFaction) return null;
                  // 只在兩端屬於同陣營時渲染道路漸層
                  if (fromFaction.id !== toFaction.id) return null;
                  const isSelected = isCitySelected(fromFaction.id);
                  const color = fromFaction.color;
                  const desatColor = desaturateColor(color, 0.45);
                  const fromNode = MAP_NODES[roadFrom];
                  const toNode = MAP_NODES[roadTo];
                  if (!fromNode || !toNode) return null;
                  const waypoints = getRoadWaypoints(roadFrom, roadTo);
                  const allCoords: [number, number][] = [
                    [fromNode.x, fromNode.y],
                    ...waypoints,
                    [toNode.x, toNode.y],
                  ];
                  const pathD = allCoords.map(([x, y], i) => {
                    return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
                  }).join(' ');
                  const gradId = `fs-road-grad-${idx}`;
                  const baseOpacity = isSelected ? (flashOn ? 0.65 : 0.40) : 0.35;
                  return (
                    <g key={`fs-road-${idx}`}>
                      <defs>
                        <linearGradient id={gradId} gradientUnits="userSpaceOnUse"
                          x1={fromNode.x} y1={fromNode.y}
                          x2={toNode.x} y2={toNode.y}>
                          <stop offset="0%" stopColor={desatColor} stopOpacity={baseOpacity * 0.35} />
                          <stop offset="50%" stopColor={desatColor} stopOpacity={baseOpacity * 0.25} />
                          <stop offset="100%" stopColor={desatColor} stopOpacity={baseOpacity * 0.35} />
                        </linearGradient>
                      </defs>
                      <path d={pathD} stroke={`url(#${gradId})`} strokeWidth={70} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={baseOpacity * 0.5} style={{ mixBlendMode: 'screen' }} />
                    </g>
                  );
                })}
              </g>

              {/* 各政權首都標記（保留，與遊戲內類似但簡化） */}
              {Object.entries(eraFactions).map(([factionId, faction]) => {
                const capital = getFactionCapital(factionId);
                if (!capital) return null;
                const isSelected = isCitySelected(factionId);
                const isHighlighted = isSelected && flashOn;
                return (
                  <g key={`fs-capital-${factionId}`}>
                    {/* 首都星標外圈（閃爍時放大） */}
                    {isSelected && (
                      <circle
                        cx={capital.x}
                        cy={capital.y}
                        r={isHighlighted ? 22 : 16}
                        fill="none"
                        stroke={faction.color}
                        strokeWidth={2}
                        opacity={isHighlighted ? 0.8 : 0.4}
                        style={{ transition: 'r 0.3s ease, opacity 0.3s ease' }}
                      />
                    )}
                    {/* 首都星標 */}
                    <circle
                      cx={capital.x}
                      cy={capital.y}
                      r={isHighlighted ? 14 : 10}
                      fill={faction.color}
                      stroke="#e8d5b7"
                      strokeWidth={2}
                      style={{ transition: 'r 0.3s ease' }}
                    />
                    {/* 首都名 */}
                    <text
                      x={capital.x}
                      y={capital.y - 16}
                      textAnchor="middle"
                      fill={isSelected ? '#ffcc00' : '#ffffff'}
                      fontSize={isSelected ? 16 : 13}
                      fontWeight="bold"
                      style={{
                        textShadow: '1px 1px 3px rgba(0,0,0,0.9), 0 0 6px rgba(0,0,0,0.6)',
                        fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                        opacity: 0.95,
                      }}
                    >
                      {capital.name}
                    </text>
                    {/* 政權名 */}
                    <text
                      x={capital.x}
                      y={capital.y + 22}
                      textAnchor="middle"
                      fill={'#ffffff'}
                      fontSize={11}
                      fontWeight="bold"
                      style={{
                        textShadow: '0 0 4px rgba(0,0,0,0.9), 0 0 6px rgba(0,0,0,0.6)',
                        fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                        opacity: 0.9,
                      }}
                    >
                      {faction.shortName}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* 地圖標題 */}
            <div style={{
              position: 'absolute',
              top: 8,
              left: 12,
              color: '#c4a35a',
              fontSize: 14,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
              textShadow: '1px 1px 3px rgba(0,0,0,0.8)',
              pointerEvents: 'none',
            }}>
              天下輿圖
            </div>
          </div>

          {/* 右半邊：政權條列 */}
          <div style={{
            flex: '1 1 50%',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            overflowY: 'auto',
            maxHeight: '600px',
          }}>
            {isTutorial && (
              <div style={{ textAlign: 'center', marginBottom: 4, padding: '6px 12px', background: 'rgba(26, 35, 126, 0.3)', border: '1px solid rgba(26, 35, 126, 0.5)', borderRadius: 8, color: '#a0b0f0', fontSize: 13, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
                ※ 新手教學支援本時代所有政權；外交任務會依所選政權調整目標
              </div>
            )}
            {Object.values(eraFactions).map((faction) => {
              const isSelected = selectedFaction === faction.id;
              const foodPerSec = calcFoodPerSec(faction);
              const isRecommended = isTutorial && faction.id === 'xiao';
              return (
                <div
                  key={faction.id}
                  onClick={() => { setSelectedFaction(faction.id); setFlashOn(true); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    background: isSelected
                      ? `linear-gradient(135deg, ${faction.color}22, rgba(20,20,30,0.92))`
                      : 'rgba(20,20,30,0.85)',
                    border: isSelected
                      ? `2px solid ${faction.color}`
                      : isRecommended
                      ? '2px solid rgba(26, 35, 126, 0.6)'
                      : '1px solid rgba(200,200,200,0.15)',
                    borderRadius: 8,
                    cursor: 'pointer',
                    transition: 'all 0.25s cubic-bezier(0.23, 1, 0.32, 1)',
                    transform: isSelected ? 'translateX(4px)' : 'translateX(0)',
                    boxShadow: isSelected ? `0 0 12px ${faction.color}44` : isRecommended ? '0 0 8px rgba(26, 35, 126, 0.3)' : 'none',
                    position: 'relative' as const,
                  }}
                >
                  {/* Faction icon */}
                  <div
                    style={{
                      minWidth: 42,
                      height: 42,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      fontWeight: 'bold',
                      borderRadius: 6,
                      background: faction.color,
                      color: 'white',
                      textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
                      border: '2px solid rgba(196,163,90,0.4)',
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    {faction.shortName}
                  </div>

                  {/* Faction info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                      <span
                        style={{
                          fontSize: 15,
                          fontWeight: 'bold',
                          color: '#ffffff',
                          textShadow: '0 0 4px rgba(0,0,0,0.6), 0 0 2px rgba(0,0,0,0.4)',
                          fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                        }}
                      >
                        {faction.name}
                        {isRecommended && (
                          <span style={{ fontSize: 10, color: '#a0b0f0', background: 'rgba(26, 35, 126, 0.4)', padding: '1px 6px', borderRadius: 4, marginLeft: 4, fontWeight: 'normal' }}>推薦</span>
                        )}
                      </span>
                      <span style={{ fontSize: 12, color: '#c4a35a' }}>
                        {renderStars(faction.difficulty)}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '2px 10px',
                      fontSize: 11,
                      color: '#b0a890',
                    }}>
                      <span>君主：<span style={{ color: '#e8d5b7' }}>{faction.ruler}</span></span>
                      <span>人口：<span style={{ color: '#e8d5b7' }}>{faction.population}</span></span>
                      <span>糧草：<span style={{ color: '#7cc472' }}>{formatK(faction.initialFood)}</span></span>
                      <span>兵馬：<span style={{ color: '#c4a35a' }}>{formatK(faction.initialTroops)}</span></span>
                      <span>糧草/秒：<span style={{ color: '#7cc472' }}>+{foodPerSec}</span></span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Era selection */}
        <div className="max-w-2xl w-full" style={{ margin: 0, flexShrink: 0 }}>
          <h3 className="text-center" style={{ margin: '2px 0', color: '#c4a35a', fontSize: 12, lineHeight: 1.2, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
            選擇時代
          </h3>
          <div className="grid grid-cols-2 gap-1">
            {Object.values(ERA_CONFIGS).map((era) => (
              <button
                key={era.id}
                onClick={() => {
                  setSelectedEra(era.id);
                  setSelectedFaction(null);
                }}
                disabled={!era.available}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  cursor: era.available ? 'pointer' : 'not-allowed',
                  fontSize: 12,
                  fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                  background: selectedEra === era.id ? '#7a5a20' : 'rgba(40,40,50,0.8)',
                  color: selectedEra === era.id ? '#ffcc00' : '#8a8070',
                  border: selectedEra === era.id ? '1px solid #c4a35a' : '1px solid rgba(200,200,200,0.1)',
                  opacity: era.available ? 1 : 0.5,
                }}
              >
                {era.name}
              </button>
            ))}
          </div>
        </div>

        {/* Confirmation dialog */}
        {showConfirm && selectedFaction && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[10000] p-4">
            <div style={{
              maxWidth: 400,
              width: '100%',
              padding: 24,
              background: 'rgba(20,20,30,0.95)',
                border: `1px solid ${eraFactions[selectedFaction].color}`,
              borderRadius: 12,
              position: 'relative',
              overflow: 'hidden',
            }}>
              <div className="relative z-10">
                <h2 className="text-xl font-bold mb-4" style={{ color: '#c4a35a', fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
                  確認選擇
                </h2>
                <div className="space-y-3 mb-6">
                  <div>
                    <p className="text-sm" style={{ color: '#8a8070' }}>政權</p>
                    <p className="text-lg font-bold" style={{ color: eraFactions[selectedFaction].color, fontFamily: "'EduLishu', 'Noto Serif TC', serif" }}>
                      {eraFactions[selectedFaction].name}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm" style={{ color: '#8a8070' }}>君主</p>
                    <p className="text-lg font-bold" style={{ color: '#e8d5b7' }}>{eraFactions[selectedFaction].ruler}</p>
                  </div>
                  <div>
                    <p className="text-sm" style={{ color: '#8a8070' }}>語錄</p>
                    <p className="text-sm italic" style={{ color: '#b0a890' }}>「{eraFactions[selectedFaction].rulerQuote}」</p>
                  </div>
                  <div>
                    <p className="text-sm" style={{ color: '#8a8070' }}>人口</p>
                    <p className="text-lg font-bold" style={{ color: '#e8d5b7' }}>{eraFactions[selectedFaction].population}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowConfirm(false)}
                    style={{
                      flex: 1,
                      padding: '10px 16px',
                      background: 'rgba(60,60,70,0.8)',
                      border: '1px solid rgba(200,200,200,0.2)',
                      borderRadius: 6,
                      color: '#b0a890',
                      cursor: 'pointer',
                      fontSize: 14,
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    返回
                  </button>
                  <button
                    onClick={handleConfirm}
                    style={{
                      flex: 1,
                      padding: '10px 16px',
                      background: '#7a5a20',
                      border: '1px solid #c4a35a',
                      borderRadius: 6,
                      color: '#ffcc00',
                      cursor: 'pointer',
                      fontSize: 14,
                      fontWeight: 'bold',
                      fontFamily: "'EduLishu', 'Noto Serif TC', serif",
                    }}
                  >
                    確認開始
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-4" style={{ marginTop: 'clamp(2px, 0.8vh, 8px)', flexShrink: 0 }}>
          <button
            onClick={() => setShowConfirm(true)}
            disabled={!selectedFaction}
            style={{
              padding: '7px 28px',
              background: selectedFaction ? '#7a5a20' : 'rgba(40,40,50,0.6)',
              border: selectedFaction ? '1px solid #c4a35a' : '1px solid rgba(200,200,200,0.1)',
              borderRadius: 6,
              color: selectedFaction ? '#ffcc00' : '#555',
              cursor: selectedFaction ? 'pointer' : 'not-allowed',
              fontSize: 15,
              fontWeight: 'bold',
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            確認選擇
          </button>
          <button
            onClick={() => dispatch({ type: 'RETURN_TO_MENU' })}
            style={{
              padding: '7px 28px',
              background: 'rgba(60,60,70,0.8)',
              border: '1px solid rgba(200,200,200,0.2)',
              borderRadius: 6,
              color: '#b0a890',
              cursor: 'pointer',
              fontSize: 15,
              fontFamily: "'EduLishu', 'Noto Serif TC', serif",
            }}
          >
            返回首頁
          </button>
        </div>
      </div>
    </div>
  );
}
