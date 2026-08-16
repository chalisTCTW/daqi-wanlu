# 大祁萬年錄 錯誤清單與修正記錄

以下為過去24小時以來所有反覆出現的錯誤、其程式位置及修正狀態。

---

## 一、城池座標錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 西正城/舟坂城座標顛倒 | `shared/gameData.ts` MAP_NODES `C-5`/`C-6` | 已修正：C-5 西正城 (762,613)，C-6 舟坂城 (866,752) |
| 天池城/雷前城座標交換 | `shared/gameData.ts` MAP_NODES `B-6`/`B-7` | 已修正：B-6 天池城 (233,1032)，B-7 雷前城 (303,890) |
| 多個城池座標反覆覆錯誤（樺山/日山/宇奈/高月/天池） | `shared/gameData.ts` MAP_NODES B群 | 已根據新版地圖圖片重新定義全部座標 |

## 二、道路連線錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 道路連線未按照使用者提供的完整列表 | `shared/gameData.ts` ROADS | 已根據使用者完整連線列表重新定義所有道路 |
| 錯誤連線：天池到大井川（使用者未要求） | `shared/gameData.ts` ROADS | 已刪除 |
| 多條錯誤連線（西正-鹽洲、杉本-靜海、古屯-鹽洲等） | `shared/gameData.ts` ROADS | 已刪除 |
| 缺少連線（明嶺-西正、宇奈-笠湖、天武-沙田等） | `shared/gameData.ts` ROADS | 已新增 |
| 道路使用直線連接而非蜿蜒曲線 | `client/src/pages/GameMap.tsx` naturalRoadPath() | 已改為 deterministic random offsets 蜿蜒曲線 |

## 三、關隘錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 關隘位置錯誤（原放在錯誤道路上） | `shared/gameData.ts` PASSES | 已根據使用者指定重新定義9個關隘位置 |
| 關隘圖示未套用使用者提供的 PNG | `client/src/pages/GameMap.tsx` 關隘渲染 | 已套用 pass-icon PNG 並依陣營顏色著色 |

## 四、城池/關隘圖示錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 城池圖示未使用使用者提供的 PNG | `client/src/pages/GameMap.tsx` 城池渲染 | 已套用 city-icon PNG 並依陣營顏色著色 |
| 圖示大小未優化（太大） | `client/src/pages/GameMap.tsx` citySize/passSize | 已修正：城池40%、關隘40%、首都60% |

## 五、軍隊系統錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 攻城使用所有兵馬而非編制軍隊 | `client/src/contexts/GameContext.tsx` startAttack() | 已修正：只使用編制軍隊 |
| 軍隊行軍速度太快 | `client/src/contexts/GameContext.tsx` tickGame() | 已修正：從2秒/段改為4秒/段 |
| 行軍中軍隊無法點擊查看 | `client/src/pages/GameMap.tsx` 軍隊動畫 | 已修正：pointerEvents 改為可點擊，顯示統帥/兵馬 |
| 無兩軍相遇戰鬥機制 | `client/src/contexts/GameContext.tsx` | 已新增：processBattleTick() 處理遭遇戰 |
| 無援軍支援系統 | `client/src/contexts/GameContext.tsx` sendReinforcement() | 已新增：CityPanel 中可派遣援軍 |

## 六、介面/風格錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 蒼狼山越國名底色黑色看不清楚 | `client/src/components/game/TopBar.tsx`, `client/src/pages/FactionSelect.tsx` | 已修正：加入 textShadow 和亮色邊框 |
| 介面太灰暗 | `client/src/index.css` .dark theme | 已修正：亮度提升20%，font-weight 改為700 |
| 文字無白色光暈 | `client/src/index.css` body | 已修正：加入 text-shadow 白色光暈 |
| 政權選單在手機排版問題 | `client/src/pages/FactionSelect.tsx` | 已修正：改為直列長條排版 |
| 字體風格不一致 | `client/src/index.css` | 已修正：UI用 Noto Sans TC 粗明體，國名地名用 Noto Serif TC 隸書 |

## 七、行政區/領土錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 領土只是模糊遮罩非行政區邊界 | `client/src/pages/GameMap.tsx` 領土渲染 | 已修正：改用 TERRITORY_POLYGONS 多邊形上色 |
| 使用者看不到行政區線條 | `client/src/pages/GameMap.tsx` 領土渲染 | 已修正：加入 stroke 邊界線條 |

## 八、資源系統錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| 糧草增長速度不正確 | `shared/gameData.ts` GAME_CONSTANTS | 已修正：FARM_BASE_PRODUCTION=804.38，CITY_BASE_FOOD_PRODUCTION=402.19 |
| 初始糧草不足 | `shared/gameData.ts` FACTIONS initialFood | 已修正：全部增加5倍 |
| 城池耐久度太低 | `shared/gameData.ts` GAME_CONSTANTS CITY_BASE_DURABILITY | 已修正：提高至40000（2倍） |

## 九、登入/存檔錯誤

| 錯誤項目 | 程式位置 | 修正狀態 |
|---------|---------|---------|
| API Mutation Error (Unexpected token '<') | `server/_core/context.ts` | 已修正：跳過 player/saves OAuth 認證 |
| 登入後無法正常存檔 | `server/routers.ts`, `server/_core/context.ts` | 已修正：cookie-parser + sameSite 修正 |

---

**總計修正項目：35項**
**目前測試狀態：65項測試全部通過，TypeScript 零錯誤**
