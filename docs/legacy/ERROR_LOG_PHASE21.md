# Phase 21 第三波問題修正錯誤紀錄

## 修正概覽

| 問題 | 修正內容 | 修改檔案 |
|------|---------|---------|
| 問題七：存檔系統 | 修復 cookie 設定、登入後保存 playerId 到 localStorage、遊戲中存檔按鈕也從 localStorage 讀取 playerId | server/_core/cookies.ts, client/src/pages/HomePage.tsx, client/src/components/game/TopBar.tsx |
| 問題八：軍隊滑桿限制 | 滑桿自動計算總兵馬限制，每個兵種的 max 隨其他兵種配置動態調整，超過總限制時禁止確認 | client/src/components/game/CapitalPanel.tsx |
| 問題九：計府+人口機制 | 新增計府分頁顯示各城池狀態、人口增加速度、軍隊駐守狀態、城防狀態；兵馬改為人口機制（每年按傜役率徵召）；新增傜役率調整滑桿（0-20%） | client/src/contexts/GameContext.tsx, client/src/components/game/CapitalPanel.tsx |
| 問題十：殷氏李氏初始同盟 | initGameForFaction 中設定殷氏和李氏互為同盟，好感度設為80 | client/src/contexts/GameContext.tsx |

## 修改的錯誤程式碼位置

### 1. server/_core/cookies.ts
- 修改 getSessionCookieOptions：sameSite 從 'strict' 改為 'lax'，maxAge 增加到 30 天
- 修改 encodeSession/decodeSession 錯誤處理更寬容

### 2. client/src/pages/HomePage.tsx
- 登入成功後保存 playerId 到 localStorage
- 載入存檔列表時從 localStorage 讀取 playerId
- 確保存檔功能正常保存到資料庫

### 3. client/src/components/game/TopBar.tsx
- 存檔按鈕從 localStorage 讀取 playerId
- 加入存檔成功和錯誤提示

### 4. client/src/components/game/CapitalPanel.tsx
- 行497-561：兵種配置 slider 改為動態計算 max 值
  - 每個兵種的 max = army.troops - 其他兵種已配置的總和
  - 顯示已配置/剩餘/總兵馬數量
  - 超過限制時禁用確認按鈕
- 行70-86：新增計府分頁按鈕
- 行709-810：新增 BureauTab 元件
  - 顯示各城池狀態（人口、守軍、城防、駐軍）
  - 人口增加速度（每年）
  - 兵馬徵召速度（每年，按傜役率計算）
  - 傜役率調整滑桿（0-20%）
- 行3：import 加入 GAME_CONSTANTS

### 5. client/src/contexts/GameContext.tsx
- 行6-22：CityState 介面新增 population 和 corveeRate 欄位
- 行209：capitalPanelTab 類型新增 'bureau'
- 行296-301：initGameForFaction 設定殷氏李氏初始同盟和好感度80
- 行339-341：城市初始化加入 population（每級1000）和 corveeRate（15%）
- 行473-474：GameAction 新增 SET_CORVEE_RATE
- 行610-621：reducer 新增 SET_CORVEE_RATE 處理
- 行979-996：tickGame 兵馬增加邏輯改為人口機制
  - 城池每年增加人口（每級1000人/年）
  - 兵馬按傜役率從人口中徵召（popGain * corveeRate/100）
- 行1093-1095：野村升級城鎮加入 population 和 corveeRate
- 行1841-1843：buildCity 加入 population 和 corveeRate

## 驗證結果
- TypeScript 零錯誤
- 65項測試全部通過

## 第三波追加修正（攻城守城 UI）

### 修正：攻城時無法使用計謀和查看守軍狀態
- **檔案**：`client/src/pages/GameMap.tsx` 行1330-1344
- **問題**：攻城通知彈窗只顯示耐久度，未顯示守軍數量和駐軍資訊
- **修正**：攻城通知彈窗新增守軍數量（戰力60）和駐軍列表顯示

### 修正：攻城面板缺少守軍資訊和計謀按鈕
- **檔案**：`client/src/components/game/CityPanel.tsx` 行147-270
- **問題**：攻城狀態面板只有攻方資訊和耐久度，缺少守方資訊、守軍數量、攻城計謀按鈕
- **修正**：
  1. 新增守方資訊區塊（守軍數量、耐久度、駐軍列表）
  2. 新增攻城計謀按鈕（攻方將領需神級或兵屬性）
  3. 新增耐久消耗進度條和守軍消耗進度條
  4. 守軍資訊：每級城池500守軍（戰力60），守軍耗盡才消耗耐久

## 第三波追加修正 2（守城計謀+兵員資訊+軍隊UI美化）

### 修正1：守城計謀效果改為對敵軍造成傷亡
- **檔案**: `client/src/contexts/GameContext.tsx`
- **修改**: BattleState 介面加入 `defenseTactics: string[]` 欄位
- **修改**: 新增 `USE_DEFENSE_TACTIC` action 類型和 reducer 處理
- **修改**: `processBattleTick` 中守城計謀對攻方軍隊造成傷亡（不降低自己城防）
- **問題**: 原本守城計謀會破壞自己城防，改為對敵軍造成傷亡

### 修正2：兵員查看包含將領資訊
- **檔案**: `client/src/components/game/CityPanel.tsx`
- **修改**: 攻城面板加入攻方將領資訊（姓名、屬性、智謀星級）
- **修改**: 守城面板加入守方將領資訊和攻方將領資訊
- **修改**: 守城計謀改用 `USE_DEFENSE_TACTIC` action

### 修正3：軍隊UI美化
- **檔案**: `client/src/pages/GameMap.tsx`
- **修改**: 軍隊 SVG 尺寸從 40x50 放大為 48x56
- **修改**: 加入盾牌背景（path 元素）
- **修改**: 旗幟加入內框線和文字陰影
- **修改**: 旗桿頂端金球加入邊框
- **修改**: 兵力徽章加大並改用金色邊框
- **修改**: 軍隊檢查面板加入將領完整資訊（姓名、屬性、智謀星級、年齡、史傳摘要）
- **修改**: 軍隊檢查面板加入兵種配置顯示
- **修改**: 軍隊 tooltip 加入將領資訊和兵種配置
- **修改**: 字體改為 Noto Serif TC（明體）

## 第三波追加修正3（五個嚴重問題）

### 修正1：疆域漸層範圍太小
- **檔案**：`client/src/pages/GameMap.tsx`
- **修正**：擴大 radialGradient 半徑（r=160→220），中心不透明度提高到60%，道路漸層帶加寬
- **行號**：約510-580

### 修正2：初始人才不足12位
- **檔案**：`client/src/contexts/GameContext.tsx`
- **修正**：initGameForFaction 中自帶人才加入朝臣，不足12位時隨機生成補足
- **行號**：約298-340

### 修正3：攻城守城介面缺少兵種配置與損傷
- **檔案**：`client/src/components/game/CityPanel.tsx`
- **修正**：攻方資訊加入兵種配置和損傷，守方駐軍加入兵種配置和損傷
- **行號**：約150-270

### 修正4：政策進度欄位位置+暫停功能
- **檔案**：`client/src/components/game/TopBar.tsx`
- **修正**：政策進度面板改為左下角固定位置，使用 state.phase 替代 isPaused，加入暫停/繼續按鈕
- **行號**：約260-290

### 修正5：軍隊人數小數點
- **檔案**：`client/src/pages/GameMap.tsx`
- **修正**：所有軍隊人數顯示改為 Math.floor() 取整數
- **行號**：約1111, 1150, 1166

## 第三波追加修正5（四個錯誤修正）

### 錯誤一：疆域漸層破圖
- **檔案**：`client/src/pages/GameMap.tsx`
- **問題**：地圖縮放時漸層出現破圖（無顏色）或塗層重疊
- **修正**：擴大 radialGradient 半徑，邊緣透明度歸零避免破圖，加入 mix-blend-mode 避免重疊加深

### 錯誤二：城防軍數量未顯示
- **檔案**：`client/src/components/game/CityPanel.tsx`
- **問題**：我方城池介面沒有顯示城防軍（garrisonTroops）的數量與狀態
- **修正**：在城池一般資訊區域加入城防軍數量顯示

### 錯誤三：斷交邏輯錯誤
- **檔案**：`client/src/contexts/GameContext.tsx`
- **問題**：declareWar 要求必須先斷交才能宣戰，但除非結盟否則不須斷交
- **修正**：修改 declareWar 邏輯，只有在雙方結盟時才需要先斷交，否則可直接宣戰

### 錯誤四：部屬軍隊沒有行軍進度
- **檔案**：`client/src/contexts/GameContext.tsx`
- **問題**：DEPLOY_ARMY 直接設定 stationedAt，沒有行軍過程
- **修正**：DEPLOY_ARMY 改為使用 findShortestPath 計算路徑，設定 isMoving=true、marchPath、marchStep=0、marchProgress=0、marchTotalTime=4，軍隊按路徑逐城移動，行軍進度納入政策進度面板
