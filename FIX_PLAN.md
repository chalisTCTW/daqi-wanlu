# 修正計畫 - 第四輪回饋（10項問題）

## 問題1：攻城守城介面無法正常操作
- **根因**：軍隊到達目標後直接進入attacking狀態，沒有暫停詢問玩家，也沒有守城介面
- **修正**：
  - tickGame中軍隊到達目標時，設定 `pendingSiege` 旗標並自動暫停
  - GameMap.tsx顯示攻城詢問對話框
  - 被攻擊方顯示守城詢問對話框
  - CityPanel增強攻城/守城UI

## 問題2：軍隊沒有行軍動畫與訓練
- **根因**：行軍動畫存在但可能速度問題；訓練沒有進度條UI
- **修正**：
  - 確認行軍動畫正常（marching狀態）
  - 軍隊首次編制生成在首都
  - 訓練加入進度條UI（每10戰力需1個月）
  - 可在任何我方城鎮訓練

## 問題3：軍隊編制UI
- **根因**：assignTroops函數邏輯正確但UI可能不完善
- **修正**：加入兵種圖示和UI量表

## 問題4：軍隊跨過別國領土
- **根因**：startAttack不檢查路徑是否經過非盟友領土
- **修正**：加入借道外交選項（送糧食、機率性）

## 問題5：學府任用後不出現在朝臣介面
- **根因**：recruitVisitor使用動態ID `dyn-xxx`，但TALENTS是const陣列，UI查找TALENTS時找不到
- **修正**：在GameState加入 `dynamicTalents` 欄位，recruitVisitor時加入動態人才，UI同時查找TALENTS和dynamicTalents

## 問題6：史傳和年齡沒有顯示
- **根因**：CapitalPanel中沒有顯示age和biography欄位
- **修正**：在人才卡片中加入年齡和史傳顯示

## 問題7：行政區亂塗
- **根因**：TERRITORY_POLYGONS多邊形不精確
- **修正**：放棄多邊形系統，改為以城池為中心的徑向漸層

## 問題8：建造沒有進度條
- **修正**：加入建造進度系統（ConstructionState）

## 問題9：城鎮ICON太小
- **修正**：非首都城鎮和野村ICON放大2倍

## 問題10：教學功能沒有作用
- **根因**：TutorialOverlay可能state管理問題
- **修正**：檢查並修復教學觸發邏輯

## 修正順序
1. GameContext.tsx - 核心邏輯（攻城到達暫停、借道、學府任用、動態人才）
2. CityPanel.tsx - 攻城守城UI
3. CapitalPanel.tsx - 軍隊訓練UI、人才顯示、學府任用
4. DiplomacyPanel.tsx - 借道外交
5. GameMap.tsx - 領土漸層、城池ICON、教學修復
6. gameData.ts - 確認人才資料
