# 《大祁萬年錄｜風起倉見》交接文件

> 交接基準：`32fb22927de4e0c86cb0b967555408e9ea7635ff`（簡稱 `32fb2292`）  
> 交接日期：2026-11-25  
> 語言要求：所有玩家可見 UI、文件與後續溝通維持繁體中文。

## 1. 專案定位

這是一款以 React + TypeScript + Vite 製作的中國古代策略回合制網頁遊戲，正式名稱為「大祁萬年錄｜風起倉見」。目前同一套遊戲核心同時支援：

1. 桌面版佈局。
2. 橫向手機的「行動戰略佈局」。
3. Capacitor 完整離線 Android 測試封裝。
4. 可供 macOS + Xcode 重建的 iOS 測試封裝流程（本次 Linux 工作樹不包含可直接簽章的 IPA）。

核心原則是：戰局資料、存檔格式、城池、軍隊、外交、霸主、人才、政策、戰爭與勝利規則只保留一套來源；手機端只改變畫面排列與操作流程，不得另寫一套規則。

## 2. 本版本已完成的主要功能

### 行動戰略佈局

- 橫向手機優先，地圖約占可視區域 65–75%。
- 可在設定中手動切換「桌面佈局」與「行動戰略佈局」，不以寬度強制切換。
- 單指拖曳地圖、雙指縮放、點選城池／部隊與選取外框。
- 行軍流程為「選軍隊 → 點選目的地 → 確認命令」。
- 城池採摘要卡 → 詳細管理頁兩層流程。
- 選取我方部隊後顯示底部戰場指揮列，提供移動、駐守、撤退、補給等大按鈕。
- 都城、朝堂、政策、宗府、外交等低頻資訊採全螢幕／置中視窗與底部分頁。
- 宣戰、出征、僭越、重大外交、驅逐與靈蘊召喚均有二段式確認。
- 戰爭、外交、霸主、附庸、朝臣、宗府與子嗣通知採戰報卡；次要資訊可展開。
- 行動端 UI 縮放控制為 80–110%，並保存於本機設定；主要觸控目標至少 44px，正文目標至少 16px。

### 核心遊戲規則

- 君主 40 歲以上生子機率減半，50 歲以上降至 5%；單一君主最多 12 位子嗣；壽命 65–70 歲隨機。
- 年滿 14 歲的子嗣可任用為儲君或朝臣，且不與禮賢館／學府一般人才上限合併。
- 儲君即位後從朝臣／將領／其他官職名單移除，成為君主。
- 政權滅亡後從 UI 與外交清單移除；原都城與鄰近我方城池在半年內有復國暴動風險。
- 勝利條件包含「霸道」：成為霸主並使所有在場國家成為附庸；「皇道」：消滅所有政權。
- 既有戰爭、首都攻破、遷都、計謀、國力、霸主、附庸、同盟與 AI 發展規則均由 `GameContext.tsx`／共用資料來源管理。

### 風雲史錄

目前已加入四位固定人物，人物故事與解鎖進度屬於帳號級／離線本機玩家級收藏，不因新存檔、讀取舊檔或切換政權而回退：

| 人物 | 政權 | 故事一 | 故事二 | 完整解鎖後靈蘊 |
|---|---|---|---|---|
| 江逸 | 蕭氏大祁 | 致君上 | 大井川戰報 | 管仲 |
| 魏英 | 安氏丹陽 | 朝會記事 | 風疾 | 吳起 |
| 李重葛 | 蕭氏大祁 | 破廟 | 抗田 | 衛鞅 |
| 白靜伊 | 安氏丹陽 | 丹陽府，寒雨 | 天武 | 平陽公主 |

每位人物均有原始肖像、基本資料、史傳、能力、故事條件、待解鎖狀態、條件視窗、通知與解鎖後全文重看。

### 靈蘊

- 同一帳號／本機玩家完成一位人物的全部故事後永久取得對應靈蘊。
- 靈蘊人物完整繼承原人物六維、專長與智謀，年齡顯示「未知」，身分標示「靈」。
- 每一個存檔對同一靈蘊只能召喚一次；靈蘊不占一般人才容量且不可驅逐。
- 離線模式仍保留此資料，但只保存於該裝置的本機資料容器，不與雲端帳號同步。

### 原始媒體

目前以使用者提供的原始媒體為準，不得使用 AI 生成素材替換：

- 地圖底圖、陸地遮罩、城池／關隘／村落圖示。
- 首頁／政權選擇背景圖與背景影片。
- 教學導師肖像。
- 序章七張場景圖、序章音樂、常態背景音樂。
- EduLishu 原始 TrueType 字型。
- 江逸、魏英、李重葛、白靜伊四張人物肖像。

資產對照與來源：`docs/asset-restore-map.md`、`docs/restored-assets.manifest.json`、`docs/site-media-asset-audit.md`。

## 3. 重要檔案索引

| 路徑 | 用途 |
|---|---|
| `client/src/contexts/GameContext.tsx` | 遊戲狀態、reducer、核心規則、存檔相容性 |
| `client/src/pages/GameMap.tsx` | 桌面／行動地圖、城池、關隘、村落、部隊與互動 |
| `client/src/pages/HomePage.tsx` | 首頁、設定、更新快訊、序章入口 |
| `client/src/pages/FactionSelect.tsx` | 時代／政權選擇與地圖遮罩 |
| `client/src/components/PrologueSequence.tsx` | 序章七幕、原始場景、音訊與略過流程 |
| `client/src/components/game/CharacterCodexPanel.tsx` | 風雲史錄中央獨立視窗、人物卡、故事與靈蘊召喚 |
| `client/src/lib/characterCodex.ts` | 四位人物、故事全文、條件與靈蘊映射 |
| `client/src/lib/offlineStorage.ts` | 離線版本化 localStorage、玩家進度、存檔、收藏與備份 |
| `client/src/lib/mobilePreferences.ts` | 行動版佈局與 80–110% UI 縮放偏好 |
| `client/src/index.css` | 全域字體、行動佈局、觸控尺寸、視窗與立體按鈕樣式 |
| `scripts/build-offline-web.mjs` | 將建置網站與 24 項原始媒體組成離線 WebView 資產 |
| `scripts/verify-restored-assets.mjs` | 逐項限速驗證資產 HTTP／MIME，避免 Rate exceeded |
| `docs/offline-apk-build.md` | Android 離線建置與驗收說明 |
| `docs/offline-apk-design.md` | 離線資料、資產與封裝設計 |
| `todo.md` | 全歷史待辦與已完成／未完成驗收狀態 |

## 4. 本地開發與驗證

在專案根目錄執行：

```bash
pnpm install
pnpm check
pnpm test
pnpm build
```

資產檢查：

```bash
ASSET_BASE_URL=https://dqm-game-cbkmy3rg.manus.space pnpm assets:verify
```

注意：資產驗證腳本已由平行請求改為逐項限速，預設間隔 750ms。不要自行改回 `Promise.all`，也不要用大量重新整理測試正式網域。

開發伺服器：

```bash
pnpm dev
```

## 5. 離線 Android 重建

`daqi-offline-apk/` 與 APK 是建置產物，不是核心原始碼的一部分。重建前先確保 `/home/ubuntu/webdev-static-assets/` 具備腳本內 `assetMap` 指定的檔案。

```bash
VITE_DAQI_OFFLINE_BUILD=1 pnpm build
pnpm offline:web

export ANDROID_HOME=/home/ubuntu/android-sdk
export ANDROID_SDK_ROOT=/home/ubuntu/android-sdk
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
cd /home/ubuntu/daqi-offline-apk
pnpm exec cap sync android
cd android
./gradlew --no-daemon assembleDebug
```

APK 輸出：

```text
/home/ubuntu/daqi-offline-apk/android/app/build/outputs/apk/debug/app-debug.apk
```

離線版特性：

- Android 橫向鎖定。
- package id：`com.daqiwanlu.offline`。
- 不宣告 `INTERNET` 權限。
- 玩家、手動／自動存檔、風雲史錄與靈蘊使用版本化 `localStorage`。
- 管理檔案提供 JSON 匯出與二段式還原。
- 不讀取、不寫入雲端帳號、雲端存檔與帳號收藏 API。
- 目前是 debug APK，只適合側載測試；正式上架必須另建 release signing key 並產出 release APK／AAB。

## 6. iOS 交接界線

iOS 版本的正確交付形式是 macOS + Xcode 可開啟的 Capacitor 專案；Linux 不能產出可安裝的已簽章 IPA。若接手者取得 `daqi-offline-apk/ios/`，建議流程：

```bash
cd /path/to/daqi-offline-apk
pnpm exec cap sync ios
open ios/App/App.xcworkspace
```

在 Xcode 設定 Apple Team、Bundle Identifier、簽章與 iPad 橫向方向後，於飛航模式測試首頁、序章、地圖、風雲史錄、靈蘊、存檔與備份還原。

本次 Linux 工作樹恢復後，`daqi-offline-apk/ios/` 不在檔案系統內，因此不可把本次交接封包宣稱為已包含 IPA 或已簽章 iOS 工程；如需 iOS 產物，應在 macOS 端由離線 Web 資產重新同步產生。

## 7. 已知待驗收與風險

`todo.md` 仍保留部分「需要正式站／實機」的未完成項目，不能只因單元測試通過就標為完成，主要包括：

- 正式桌面與橫向手機實機的城池、關隘、部隊圖示覆驗。
- 正式站首頁 → 序章 → 教學 → 地圖的完整媒體載入流程覆驗。
- 正式站 Rate exceeded 恢復後的低密度實測紀錄。
- P1 宗府妃嬪、子嗣、儲君冊立、君主繼承與出生檢查點實機驗收。
- 劇情媒體與音訊的完整瀏覽器／實機回歸測試。
- 風雲史錄在 1920×913、桌面與橫向手機的中央視窗覆驗。
- 最新正式站是否仍殘留「風雲秘史錄」舊名稱的實機檢查。

若遇到破圖，先檢查：

1. 是否誤用舊的 hash 資產路徑。
2. 是否把原始 PNG 放回 SVG `<image>` 而非保留目前的 HTML `<img>`／`foreignObject` 避免重新導向問題。
3. 是否把使用者提供的原始資產換成生成或臨時替代物。
4. 是否在媒體稽核時平行大量請求，重新造成限流。
5. 是否將離線模式重新接回帳號／雲端 API。

## 8. 不可違反的接手規則

- 不要建立第二套遊戲規則或第二套存檔格式。
- 不要移除舊存檔補正與版本化資料遷移。
- 不要把帳號級風雲史錄進度放回單一戰局狀態，也不要讓讀檔覆蓋已永久解鎖故事。
- 不要把離線版重新連回雲端 API；離線版只能使用本機保存。
- 不要移除使用者原始媒體或用 AI 生成圖像替代。
- 不要取消行動端 80–110% 縮放、44px 觸控目標、橫向安全區與中央視窗捲動。
- 高風險操作必須維持二段確認。
- 所有修改完成後至少執行 `pnpm check`、`pnpm test`、`pnpm build`，並在交接紀錄寫明結果。

## 9. 建議接手順序

1. 先閱讀本文件、`docs/offline-apk-design.md`、`docs/offline-apk-build.md`、`docs/asset-restore-map.md`。
2. 執行 `git status` 並確認基準 commit 為 `32fb2292`。
3. 執行 `pnpm check && pnpm test && pnpm build`，確認環境可重建。
4. 若做手機 UI 修改，先閱讀 `GameMap.tsx`、`MobileStrategicHud.tsx`、`mobilePreferences.ts` 與對應測試。
5. 若做風雲史錄／靈蘊修改，先閱讀 `characterCodex.ts`、`CharacterCodexPanel.tsx`、`offlineStorage.ts` 與 `GameContext.codex.test.ts`。
6. 若做資產／離線修改，先補齊 `/home/ubuntu/webdev-static-assets/`，再重跑 `pnpm offline:web`，最後檢查 APK 是否仍無 `INTERNET` 權限。
7. 完成後更新 `todo.md` 與本交接文件的版本、測試結果及已知限制。
