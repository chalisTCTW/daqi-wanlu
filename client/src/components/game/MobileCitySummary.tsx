import React, { useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { formatK } from '../../lib/utils';

export function MobileCitySummary({ cityId, onOpenDetail }: { cityId: string; onOpenDetail: () => void }) {
  const { state, dispatch } = useGame();
  const [showDetails, setShowDetails] = useState(false);
  const city = state.cities[cityId];
  if (!city) return null;

  const faction = state.factions[city.factionId];
  const isPlayerCity = city.factionId === state.playerFactionId;
  const playerFaction = state.playerFactionId ? state.factions[state.playerFactionId] : null;
  const isAtWar = Boolean(playerFaction?.atWarWith.includes(city.factionId));
  const stationedArmies = Object.values(state.armies).filter((army) => army.factionId === city.factionId && army.stationedAt === cityId && !army.isMoving);
  const stationedTroops = stationedArmies.reduce((sum, army) => sum + army.troops, 0);
  const durabilityRatio = city.maxDurability > 0 ? Math.round((city.durability / city.maxDurability) * 100) : 0;

  return (
    <section className="mobile-city-summary" aria-label={`${city.name} 城池摘要`}>
      <header>
        <div>
          <small style={{ color: faction?.color || '#d6c198' }}>{faction?.name || '未知政權'} · {city.isCapital ? '首都' : '城池'}</small>
          <h2>{city.name}</h2>
        </div>
        <button className="mobile-icon-close" onClick={() => dispatch({ type: 'SELECT_NODE', nodeId: null })} aria-label="關閉城池摘要">×</button>
      </header>
      <div className="mobile-city-stat-grid">
        <div><span>穩定度</span><strong className={city.stability >= 70 ? 'is-good' : city.stability >= 40 ? 'is-warning' : 'is-danger'}>{city.stability ?? 100}%</strong></div>
        <div><span>城防</span><strong>{durabilityRatio}%</strong></div>
        <div><span>守軍</span><strong>{formatK(Math.floor(city.garrisonTroops || 0))}</strong></div>
        <div><span>駐軍</span><strong>{formatK(Math.floor(stationedTroops))}</strong></div>
      </div>
      <p className="mobile-city-note">{isPlayerCity ? '可進入詳細頁進行農田、建設與城防管理。' : isAtWar ? '已進入交戰狀態，可在詳細頁選擇我方軍隊出征。' : '非交戰狀態；可前往外交頁查看關係與交涉選項。'}</p>
      <button className="mobile-city-detail-toggle" style={{ minHeight: 44 }} aria-expanded={showDetails} onClick={() => setShowDetails((open) => !open)}>{showDetails ? '收起防務細節' : '展開防務細節'}</button>
      {showDetails && <div className="mobile-city-detail-foldout">
        <p>城防耐久：{formatK(Math.floor(city.durability))}／{formatK(Math.floor(city.maxDurability))}</p>
        <p>城內守軍：{formatK(Math.floor(city.garrisonTroops || 0))} 人</p>
        <p>駐軍編制：{stationedArmies.length > 0 ? stationedArmies.map((army) => `${army.name || '駐軍'} ${formatK(Math.floor(army.troops))}人`).join('、') : '目前沒有機動部隊駐守'}</p>
      </div>}
      <div className="mobile-city-actions">
        <button className="mobile-primary-action" onClick={onOpenDetail}>{isPlayerCity ? '管理城池' : isAtWar ? '軍事詳情' : '查看城情'}</button>
        {isPlayerCity && city.isCapital && <button className="mobile-secondary-action" onClick={() => dispatch({ type: 'OPEN_CAPITAL_PANEL', tab: 'court' })}>進入都城</button>}
        {!isPlayerCity && city.isCapital && <button className="mobile-secondary-action" onClick={() => dispatch({ type: 'SELECT_FACTION_CAPITAL', nodeId: cityId })}>外交</button>}
      </div>
    </section>
  );
}
