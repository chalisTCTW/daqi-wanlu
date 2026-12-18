import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../contexts/GameContext';
import { ERA_CONFIGS, GAME_CONSTANTS, getEraConfig, type FactionConfig } from '../../../shared/gameData';
import { formatK } from '../lib/utils';
import { media } from '../lib/media';
import { DISPLAY_HEIGHT, DISPLAY_WIDTH, displayOf } from '../lib/mapProjection';
import { PoliticalOverlay, mapColorFor, sealTextColor } from '../components/game/MapLayers';
import { MAP_NODES } from '../../../shared/gameData';

const MUTED = '#b9ad92';

export default function FactionSelect() {
  const { state, dispatch } = useGame();
  const [selectedFaction, setSelectedFaction] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedEra, setSelectedEra] = useState<string>(() => getEraConfig(state.era).id);
  const isTutorial = state.tutorialEnabled;
  const eraConfig = getEraConfig(selectedEra);
  const eraFactions = eraConfig.factions;
  const mapBoxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = mapBoxRef.current;
    if (!el) return;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, []);

  const scale = box.w && box.h ? Math.min(box.w / DISPLAY_WIDTH, box.h / DISPLAY_HEIGHT) : 0.3;

  const owners = useMemo(() => {
    const out: Record<string, string> = {};
    Object.values(eraFactions).forEach((f) => f.cities.forEach((id) => { out[id] = f.id; }));
    return out;
  }, [eraFactions]);
  const names = useMemo(() => Object.fromEntries(Object.values(eraFactions).map((f) => [f.id, f.name])), [eraFactions]);
  const colors = useMemo(() => Object.fromEntries(Object.values(eraFactions).map((f) => [
    f.id,
    !selectedFaction || selectedFaction === f.id ? mapColorFor(f.id, f.color) : MUTED,
  ])), [eraFactions, selectedFaction]);

  const handleConfirm = () => {
    if (selectedFaction) dispatch({ type: 'START_GAME', factionId: selectedFaction, era: selectedEra });
  };

  const renderStars = (difficulty: number) => '★'.repeat(difficulty) + '☆'.repeat(Math.max(0, 5 - difficulty));

  const calcFoodPerSec = (faction: FactionConfig) => {
    const cityCount = faction.cities.length;
    const farmCount = cityCount;
    const cityFood = cityCount * GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION;
    const farmFood = farmCount * GAME_CONSTANTS.FARM_BASE_PRODUCTION;
    return Math.round((cityFood + farmFood) / 12);
  };

  const capitalOf = (factionId: string) => {
    const faction = eraFactions[factionId];
    if (!faction) return null;
    const nodeId = eraConfig.capitalNodeIds[factionId] || faction.capital;
    const node = MAP_NODES[nodeId];
    if (!node) return null;
    const d = displayOf(node.x, node.y);
    return { name: node.name, x: d.x, y: d.y };
  };

  const selected = selectedFaction ? eraFactions[selectedFaction] : null;

  return (
    <div className="paper-home faction-select">
      <figure className="faction-map-frame">
        <div className="faction-map-box" ref={mapBoxRef}>
          <div className="faction-map-canvas" style={{ width: DISPLAY_WIDTH * scale, height: DISPLAY_HEIGHT * scale }}>
            <img src={media('map-terrain_v1.webp')} alt="天下輿圖" draggable={false} />
            <PoliticalOverlay owners={owners} names={names} colors={colors} scale={scale} />
            {Object.values(eraFactions).map((faction) => {
              const capital = capitalOf(faction.id);
              if (!capital) return null;
              const active = !selectedFaction || selectedFaction === faction.id;
              const color = active ? mapColorFor(faction.id, faction.color) : MUTED;
              return (
                <button
                  key={faction.id}
                  className={`faction-capital${selectedFaction === faction.id ? ' is-selected' : ''}`}
                  style={{ left: capital.x * scale, top: capital.y * scale }}
                  onClick={() => setSelectedFaction(faction.id)}
                  aria-label={`${faction.name}首都${capital.name}`}
                >
                  <b style={{ background: color, color: active ? sealTextColor(faction.id) : '#2b241b' }}>{faction.shortName}</b>
                  <span>{capital.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </figure>

      <section className="faction-side">
        <button className="paper-back" onClick={() => dispatch({ type: 'RETURN_TO_MENU' })}>← 返回首頁</button>
        <h1 className="paper-heading">選擇政權</h1>
        <div className="faction-era-row">
          <div className="faction-era-tabs" role="group" aria-label="選擇時代">
            {Object.values(ERA_CONFIGS).filter((era) => era.available).map((era) => (
              <button
                key={era.id}
                aria-pressed={selectedEra === era.id}
                onClick={() => { setSelectedEra(era.id); setSelectedFaction(null); }}
              >{era.name}</button>
            ))}
          </div>
          <span className="faction-era-year">公元 {eraConfig.startYear} 年 · 天下紛爭</span>
        </div>
        {isTutorial && <p className="paper-note">新手教學支援本時代所有政權；外交任務會依所選政權調整目標。</p>}
        <div className="paper-list faction-list">
          {Object.values(eraFactions).map((faction) => {
            const isSelected = selectedFaction === faction.id;
            const color = mapColorFor(faction.id, faction.color);
            const isRecommended = isTutorial && faction.id === 'xiao';
            return (
              <button
                key={faction.id}
                className={`faction-card${isSelected ? ' is-selected' : ''}`}
                style={{ '--faction-color': color } as React.CSSProperties}
                aria-pressed={isSelected}
                onClick={() => setSelectedFaction(faction.id)}
              >
                <b className="faction-card-seal" style={{ background: color, color: sealTextColor(faction.id) }}>{faction.shortName}</b>
                <span className="faction-card-main">
                  <span className="faction-card-title">
                    <span>{faction.name}</span>
                    {isRecommended && <em>推薦</em>}
                    <small title={`難度 ${faction.difficulty}`}>{renderStars(faction.difficulty)}</small>
                  </span>
                  <span className="faction-card-stats">
                    <span>君主 <i>{faction.ruler}</i></span>
                    <span>城池 <i>{faction.cities.length}</i></span>
                    <span>人口 <i>{faction.population}</i></span>
                    <span>糧草 <i>{formatK(faction.initialFood)}</i></span>
                    <span>兵馬 <i>{formatK(faction.initialTroops)}</i></span>
                    <span>每秒糧 <i>+{calcFoodPerSec(faction)}</i></span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="faction-actions">
          <span>{selected ? `已選：${selected.name}` : '點選政權或地圖上的都城'}</span>
          <button className="faction-confirm" disabled={!selectedFaction} onClick={() => setShowConfirm(true)}>確認選擇</button>
        </div>
      </section>

      {showConfirm && selected && (
        <div className="home-utility-scrim" onClick={() => setShowConfirm(false)}>
          <section className="home-utility-panel faction-confirm-panel" role="dialog" aria-modal="true" aria-labelledby="faction-confirm-title" onClick={(event) => event.stopPropagation()}>
            <header>
              <div><small>{eraConfig.name} · 公元 {eraConfig.startYear} 年</small><h2 id="faction-confirm-title">確認選擇</h2></div>
            </header>
            <div className="faction-confirm-body">
              <b className="faction-card-seal is-large" style={{ background: mapColorFor(selected.id, selected.color), color: sealTextColor(selected.id) }}>{selected.shortName}</b>
              <div>
                <div className="faction-confirm-name">{selected.name}</div>
                <div className="faction-confirm-meta">君主 {selected.ruler} · 人口 {selected.population}</div>
                <p>「{selected.rulerQuote}」</p>
              </div>
            </div>
            <div className="faction-confirm-actions">
              <button onClick={() => setShowConfirm(false)}>返回</button>
              <button className="is-primary" onClick={handleConfirm}>確認開始</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
