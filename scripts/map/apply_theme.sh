set -e
cd "$(dirname "$0")/../.."
git checkout 8f4e573 -- client/src/components/game/CapitalPanel.tsx client/src/components/game/CourtPanel.tsx client/src/components/game/CityPanel.tsx client/src/components/game/DiplomacyPanel.tsx client/src/components/game/PassPanel.tsx client/src/components/game/FarmPanel.tsx client/src/components/game/BuildToolbar.tsx client/src/components/game/TopBar.tsx client/src/pages/GameMap.tsx
python3 -I scripts/map/restructure_capital.py
R="python3 -I scripts/map/recolor_panels.py"
for f in CapitalPanel CourtPanel CityPanel DiplomacyPanel PassPanel FarmPanel; do $R client/src/components/game/$f.tsx; done
$R client/src/components/game/BuildToolbar.tsx "      {/* 建造城鎮確認彈窗 */}"
$R client/src/components/game/TopBar.tsx "      {/* File Management dialog */}"
$R client/src/pages/GameMap.tsx "          {/* Army Inspection Panel */}" "          {Object.values(state.villages).map((village) => {"
$R client/src/pages/GameMap.tsx "      {/* 攻城通知彈窗 */}" '        <div className="hud-map-tools"'
sed -i 's/    opacity: locked ? 0.5 : 1,/    opacity: locked ? 0.72 : 1,/' client/src/components/game/CapitalPanel.tsx
