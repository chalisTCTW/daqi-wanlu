# Phase 20 錯誤紀錄與修正清單

## 修正概覽

本文件記錄第二波問題修正（Phase 20）中所有修改的檔案與錯誤位置。

---

## 問題四：行軍尋路系統

### 修改檔案
- `client/src/contexts/GameContext.tsx`
- `client/src/components/game/TopBar.tsx`

### 修正內容
1. **新增 BFS 尋路函數** (`findShortestPath`)
   - 位置：GameContext.tsx，tickGame 函數之前
   - 功能：使用 BFS 演算法計算最短路徑，只允許經過己方城市或有借道許可的城市
   - 參數：from, to, roads, cities, playerFactionId, passagePermissions
   - 返回：節點ID陣列（含起點和終點），或 null（無法到達）

2. **修改 `startAttack` 函數**
   - 位置：GameContext.tsx 約 line 2386
   - 修改：使用 `findShortestPath` 計算路徑，若路徑為 null 則返回錯誤
   - 將計算出的路徑存入 army.path，軍隊按路徑逐節點移動

3. **TopBar.tsx 政策進度面板新增行軍進度**
   - 位置：TopBar.tsx 政策進度面板區域
   - 新增：行軍中的軍隊進度條（顯示當前位置→目標）
   - 新增：攻城進度條（顯示攻城狀態和耐久度）

---

## 問題五：戰爭系統

### 修改檔案
- `client/src/contexts/GameContext.tsx`
- `client/src/game/aiLogic.ts`

### 修正內容
1. **CityState 介面新增 `garrisonTroops` 欄位**
   - 位置：GameContext.tsx line 6
   - 用途：每級城池生成500守軍，守軍戰力60

2. **initGameForFaction 初始化守軍**
   - 位置：GameContext.tsx 約 line 261
   - 修改：根據城池等級計算守軍數量（level × 500）

3. **upgradeCity 完成時增加守軍**
   - 位置：GameContext.tsx tickGame 中城池升級完成處理
   - 修改：升級完成時增加500守軍

4. **processBattleTick 修改攻城邏輯**
   - 位置：GameContext.tsx 約 line 1541
   - 修改：先消耗 garrisonTroops（守軍），守軍歸零後才消耗城池耐久度
   - 攻城勝利後城市轉手時更新 garrisonTroops

5. **buildCity 新增守軍**
   - 位置：GameContext.tsx 約 line 1650
   - 修改：新建城鎮時初始化 garrisonTroops = 500

6. **野村升級為城鎮時加入守軍**
   - 位置：GameContext.tsx tickGame 中野村升級完成處理
   - 修改：升級為城鎮時初始化 garrisonTroops = 500

7. **AI 邏輯大幅強化**
   - 位置：`client/src/game/aiLogic.ts`（全文重寫）
   - 新增：AI 軍隊派兵邏輯（assign troops to idle armies）
   - 新增：AI 軍隊部署邏輯（deploy to border cities）
   - 新增：AI 軍隊訓練邏輯（train idle armies with low power）
   - 新增：AI 攻擊邏輯（使用軍隊攻擊道路連接的敵方城市）
   - 新增：AI 使用好感度系統進行外交決策

---

## 問題六：外交系統

### 修改檔案
- `client/src/contexts/GameContext.tsx`
- `client/src/components/game/DiplomacyPanel.tsx`

### 修正內容
1. **FactionState 介面新增 `relations` 欄位**
   - 位置：GameContext.tsx line 54
   - 用途：Record<string, number>，好感度（初始20）

2. **DiplomacyAction 介面擴展**
   - 位置：GameContext.tsx line 114
   - 新增 type 欄位：'befriend' | 'alliance' | 'peace' | 'passage' | 'break' | 'war'
   - 新增 progress, totalMonths, ministerId 欄位

3. **GameAction 新增 BEFRIEND 和 BREAK_RELATIONS**
   - 位置：GameContext.tsx GameAction 定義
   - 新增：BEFRIEND action（示好，贈2000糧食，隨機提高20-80好感度）
   - 新增：BREAK_RELATIONS action（斷交，好感度歸零）

4. **declareWar 修改**
   - 位置：GameContext.tsx 約 line 2086
   - 修改：必須先斷交（好感度=0）才能宣戰

5. **formAlliance 修改**
   - 位置：GameContext.tsx 約 line 2105
   - 修改：好感度60以上才能結盟，加入外交進度（2-3個月）

6. **requestPeace 修改**
   - 位置：GameContext.tsx 約 line 2135
   - 修改：加入外交進度（2-3個月，距離越遠越久）

7. **breakAlliance 修改**
   - 位置：GameContext.tsx 約 line 2169
   - 修改：好感度歸零，加入外交進度

8. **新增 befriend 和 breakRelations 函數**
   - 位置：GameContext.tsx breakAlliance 函數之後
   - befriend：消耗2000糧食，創建外交進度
   - breakRelations：好感度歸零，創建外交進度

9. **tickGame 中外交進度完成處理**
   - 位置：GameContext.tsx 約 line 1147
   - 修改：處理所有外交類型的完成邏輯
   - befriend 完成：隨機提高20-80好感度
   - alliance 完成：加入盟友列表
   - peace 完成：機率性成功
   - break 完成：好感度歸零
   - passage 完成：機率性成功

10. **DiplomacyPanel.tsx 完全重寫**
    - 位置：`client/src/components/game/DiplomacyPanel.tsx`
    - 新增：好感度顯示（數值+等級+進度條）
    - 新增：友好外交分類（示好/結盟/求和/借道）
    - 新增：敵對外交分類（斷交/宣戰）
    - 新增：外交進度條顯示
    - 新增：好感度限制提示（結盟需60+，宣戰需先斷交）

---

## UI 改善

### 修改檔案
- `client/src/pages/GameMap.tsx`

### 修正內容
1. **領土漸層不透明度+20%**
   - 位置：GameMap.tsx 約 line 526 和 line 554
   - 修改：城池漸層 stopOpacity 從 0.35/0.25/0.05 提升至 0.55/0.40/0.20/0.08
   - 修改：關隘漸層 stopOpacity 從 0.25/0.05 提升至 0.45/0.25/0.08
   - 新增：中間過渡色階（40%, 75%）使漸層更圓滑

---

## 測試結果

- TypeScript：零錯誤
- Vitest：65項測試全部通過
- 測試檔案：`client/src/game/game.test.ts`（64項）+ `server/auth.logout.test.ts`（1項）

---

## 修改檔案總覽

| 檔案 | 修改類型 | 修正問題 |
|------|---------|---------|
| `client/src/contexts/GameContext.tsx` | 介面修改+函數修改+新增函數 | 問題四、五、六 |
| `client/src/game/aiLogic.ts` | 全文重寫 | 問題五（AI） |
| `client/src/components/game/DiplomacyPanel.tsx` | 全文重寫 | 問題六 |
| `client/src/components/game/TopBar.tsx` | 新增進度條 | 問題四（行軍進度） |
| `client/src/pages/GameMap.tsx` | 不透明度修改 | UI改善 |
