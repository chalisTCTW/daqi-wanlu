# 全站原始媒體資產稽核

## 初始範圍

本稽核涵蓋人物誌肖像、地圖底圖與遮罩、城池／關隘／部隊圖示、首頁與政權背景、教學人物、劇情場景與音訊，以及字型。所有修復僅可使用使用者提供的 ZIP 或後續提供的原始素材。

## 已確認事項

| 類別 | 檢查結果 | 判定 |
| --- | --- | --- |
| 一般城池圖示 `icon_city_low.png` | 使用者原始 PNG 可正常讀取，為 1920 × 1920 的透明背景城郭圖示。 | 原始檔完整。 |
| 首都圖示 `icon_capital.png` | 使用者原始 PNG 可正常讀取，為 1920 × 1920 的透明背景皇城圖示。 | 原始檔完整。 |
| 已抽取程式媒體引用 | 目前找到 25 項 `/manus-storage/` 引用，涵蓋人物、地圖、圖示、首頁、教學、劇情、音訊與字型。 | 進入逐項發布端與 DOM 載入驗證。 |
| 開發站 HTTP 回應 | 25 項引用均回傳 HTTP 200；大多數圖片、音訊與字型的 MIME 合理，唯 Noto OTF 的回應 MIME 待另行確認是否影響瀏覽器字型載入。 | 破圖較可能發生於發布端資產版本、SVG 圖像載入或快取鏈路。 |

> 使用者提供的桌面戰局畫面已顯示城池與關隘圖示的破圖佔位。這與原始圖示檔完整的結果不一致，後續會優先檢查正式部署中 SVG `<image>` 的實際請求、回應與資產版本，而非以替代素材掩蓋問題。

## 地圖圖示修復

城池、關隘與村落原本以 SVG `<image>` 載入 `/manus-storage/` 的 PNG。正式站會將該路徑重新導向至媒體儲存 CDN；原始 PNG 可直接開啟，卻在戰局 SVG 圖層中出現破圖。現已保留同一批使用者原始 PNG，僅將其渲染容器改為 SVG `foreignObject` 內的 HTML `<img>`，避開 SVG 圖像重新導向的載入差異。

相應回歸測試會驗證首都、一般城池、關隘與村落皆使用 HTML 圖像容器，並禁止重新導入用於這些圖示的 SVG `<image>`。全量驗證結果為 **40 個測試檔、319 項測試通過**，正式建置通過。

## 桌面戰局圖示清冊

| 圖示類別 | 使用者原始來源 | 程式引用 | 開發站 HTTP | 正式單檔檢查 | SVG 載入影響 |
| --- | --- | --- | --- | --- | --- |
| 都城 | ZIP 的 `icon_capital.png` | `GameMap.tsx` 城池節點 | 200 PNG | 與一般城池同一儲存鏈路 | 已改為 HTML `<img>` |
| 高階城池 | ZIP 的 `icon_city_high.png` | `GameMap.tsx` 城池節點 | 200 PNG | 與一般城池同一儲存鏈路 | 已改為 HTML `<img>` |
| 一般城池 | ZIP 的 `icon_city_low.png` | `GameMap.tsx` 城池節點 | 200 PNG | 瀏覽器直接開啟正式站資產成功，顯示為 1920 × 1920 PNG | 已改為 HTML `<img>` |
| 關隘 | ZIP 的 `icon_pass.png` | `GameMap.tsx` 關隘節點 | 200 PNG | 與一般城池同一儲存鏈路 | 已改為 HTML `<img>` |
| 村落 | ZIP 的 `icon_village.png` | `GameMap.tsx` 村落節點 | 200 PNG | 與一般城池同一儲存鏈路 | 已改為 HTML `<img>` |
| 戰鬥部隊 | 程式 SVG 旗幟與文字，無外部 PNG | `GameMap.tsx` 戰鬥部隊節點 | 不適用 | 不適用 | 不受此問題影響 |
| 行動版駐守部隊 | 程式按鈕與文字，無外部 PNG | `GameMap.tsx` 行動戰略節點 | 不適用 | 不適用 | 不受此問題影響 |

## 全站媒體清冊摘要

| 類別 | 已納入可重跑 manifest 的項目 | 開發端可達性 |
| --- | --- | --- |
| 地圖與遮罩 | 底圖、陸地遮罩、都城／高階／一般城池／關隘／村落圖示 | 7/7 為 HTTP 200 |
| 人物誌 | 江逸、魏英、李重葛、白靜伊原始肖像 | 4/4 為 HTTP 200 |
| 首頁與政權 | 靜態背景與背景影片 | 2/2 為 HTTP 200 |
| 教學 | 教學導師人物圖 | 1/1 為 HTTP 200 |
| 劇情 | 七張原始場景與劇情音樂 | 8/8 為 HTTP 200 |
| 音訊 | 常態背景音樂 | 1/1 為 HTTP 200 |
| 字型 | 使用者提供的 EduLishu | 1/1 為 HTTP 200 |

`ASSET_BASE_URL=<網域> pnpm assets:verify` 現已可重跑檢查以上 **24 項**使用者提供的原始資產。Noto Serif 為非原始的缺字回退字型，另在瀏覽器字型載入驗收中追蹤，不作為 ZIP／使用者原始素材替代。

## 逐檔程式引用清冊

| 分類 | 原始資產 | 程式引用（頁面／元件） | 使用者來源 |
| --- | --- | --- | --- |
| 地圖 | `map-bg_222a82a5.webp` | `shared/gameData.ts` 的 `MAP_IMAGE`；地圖與政權選擇 | ZIP |
| 地圖 | `land_mask_proper_9ec35430.png` | `GameMap.tsx`、`FactionSelect.tsx` 的陸地遮罩 | 使用者單獨提供 |
| 城市圖示 | `icon_capital_30187e87.png` | `GameMap.tsx` 城池 HTML 圖像容器 | ZIP |
| 城市圖示 | `icon_city_high_d205ffe3.png` | `GameMap.tsx` 城池 HTML 圖像容器 | ZIP |
| 城市圖示 | `icon_city_low_dae327a8.png` | `GameMap.tsx` 城池 HTML 圖像容器 | ZIP |
| 城市圖示 | `icon_pass_471bf4bb.png` | `GameMap.tsx` 關隘 HTML 圖像容器 | ZIP |
| 城市圖示 | `icon_village_6f85d293.png` | `GameMap.tsx` 村落 HTML 圖像容器 | ZIP |
| 人物誌 | `jiangyi-character-01_4295c9ce.jpg` | `lib/characterCodex.ts`、`CharacterCodexPanel.tsx` | 使用者單獨提供 |
| 人物誌 | `wei-ying-character-02_1f3e9e42.jpg` | `lib/characterCodex.ts`、`CharacterCodexPanel.tsx` | 使用者單獨提供 |
| 人物誌 | `li-zhongge-character-03_c5921636.jpg` | `lib/characterCodex.ts`、`CharacterCodexPanel.tsx` | 使用者單獨提供 |
| 人物誌 | `bai-jingyi-character-04_f93a9925.jpg` | `lib/characterCodex.ts`、`CharacterCodexPanel.tsx` | 使用者單獨提供 |
| 首頁／政權 | `ukiyoe-bg_0e0476b1.png` | `HomePage.tsx`、`FactionSelect.tsx` 背景後備圖 | ZIP |
| 首頁／政權 | `daqigame-menu-background_6f690d21.mp4` | `HomePage.tsx`、`FactionSelect.tsx` 背景影片 | ZIP |
| 教學 | `tutorial-character_b1383674.png` | `HomePage.tsx`、`GameMap.tsx` 教學導師 | ZIP |
| 劇情 | `prologue-scene-1-burning-palace_6904b744.png` | `PrologueSequence.tsx` 場景 1 | ZIP |
| 劇情 | `prologue-scene-2-factions-divided_938a9d86.png` | `PrologueSequence.tsx` 場景 2 | ZIP |
| 劇情 | `prologue-scene-3-tianchi-ruins_1b8c7d3e.png` | `PrologueSequence.tsx` 場景 3 | ZIP |
| 劇情 | `prologue-scene-4-spear-general_24504c3d.png` | `PrologueSequence.tsx` 場景 4 | ZIP |
| 劇情 | `prologue-scene-5-wei-ying_c2031107.png` | `PrologueSequence.tsx` 場景 5 | ZIP |
| 劇情 | `prologue-scene-6-jiang-yi_b201deec.png` | `PrologueSequence.tsx` 場景 6 | ZIP |
| 劇情 | `prologue-scene-7-yin-zhen_9546a8a5.png` | `PrologueSequence.tsx` 場景 7 | ZIP |
| 音訊 | `daqigame-bgm-xinyou-taixuan_81239f4e.mp3` | 全站常態背景音樂入口 | ZIP |
| 音訊 | `prologue-story-music_00f145b1.wav` | `PrologueSequence.tsx` 劇情音樂 | ZIP |
| 字型 | `edu-lishu_c73fd8be.ttf` | `index.css` 的 EduLishu | 使用者單獨提供 |

資產驗證腳本現在會逐項輸出：原始請求 URL、HTTP 狀態、`Content-Type`、manifest 預期 MIME、最終重新導向 URL 與通過狀態。任何非 2xx、缺少 MIME 或 MIME 不符皆會使檢查失敗並列於異常輸出中。

在正式網域 `https://dqm-game-cbkmy3rg.manus.space` 執行新版稽核後，24／24 項資產均為 HTTP 200，所有實際 `Content-Type` 與 manifest 期望 MIME 相符，且 `/manus-storage/` 均能成功重新導向至簽名儲存 CDN URL；本輪未發現非 2xx、MIME 不符或錯誤路徑。

補充字型稽核時發現本機儲存的 `NotoSerifCJKtc-Regular` OTF 無論原路徑或重新上傳後均回應為非字型 MIME。為避免這個非使用者原始的回退檔阻礙載入，現已移除其 `@font-face` 宣告；使用者提供的 EduLishu 仍為第一優先，缺字則交由標準 Noto／裝置系統中文字型回退。

最新全量驗證為 **40 個測試檔、319 項測試通過**；TypeScript 檢查與正式建置通過。Vitest 中兩筆 `HTMLMediaElement.play()` 的 jsdom 提示屬測試環境未實作音訊播放，並非瀏覽器端資產失效；資產 manifest 的 HTTP／MIME 稽核則已通過。

## 正式站限流防護

使用者回報 `Rate exceeded.` 時，開發網路紀錄顯示讀檔 API 仍回應 200，表示限流未造成存檔資料損毀或既有讀檔 API 失效。稽核腳本原本以 `Promise.all` 對 24 項媒體同時發出 `HEAD` 請求，會在短時間內集中經過 `/manus-storage/` 重新導向與 CDN；這是最可能的觸發來源。

腳本現改為**逐項**檢查，預設每筆間隔 750 毫秒；可透過 `ASSET_VERIFY_INTERVAL_MS` 調整。低密度模式已在開發端完成 24／24 項 HTTP／MIME 驗證；之後的正式站稽核應沿用這個節奏，勿以平行重載或大量同時資產請求驗證。

## 修正後畫面驗證

在 1280 × 720 的開發桌面戰略預覽中，地圖已同時顯示首都、一般城池、關隘與村落的原始圖示，不再出現使用者截圖中的破圖佔位。最新正式網域亦以 `ASSET_BASE_URL=https://dqm-game-cbkmy3rg.manus.space pnpm assets:verify` 驗證 24／24 項原始媒體為 HTTP 200。正式桌面與橫向手機的互動戰局畫面覆驗仍保留為發布後待辦。

同批 1280 × 720 預覽亦確認：首頁背景圖已載入；政權選擇的底圖、陸地遮罩與政權標示已載入；戰略地圖的城池、關隘、村落與首都圖示皆無破圖；教學導師肖像正常可見；劇情序幕第一張原始場景正常可見。劇情音樂按鈕在靜態截圖中可見；音訊檔可達性由正式站 24 項 MIME 稽核覆蓋，實際聽覺播放仍須於具聲音輸出的使用者瀏覽器確認。

在 896 × 414 橫向手機預覽中，上述五個入口亦未出現破圖：首頁背景、政權地圖、行動戰略地圖的城池／關隘／村落、教學導師以及劇情首幕均完整可見。行動戰略地圖的既有圖示已由破圖佔位恢復為原始首都、城池、關隘與村落素材。
