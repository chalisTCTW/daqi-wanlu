# 原始資產執行期驗證紀錄

本文件記錄 **2026-08-17** 對已發布網域 `https://dqm-game-cbkmy3rg.manus.space` 進行的瀏覽器實測。驗證以瀏覽器網路請求、`document.fonts` 與實際 CSS computed style 為準，不以本機快取推定。

| 頁面／範圍 | 驗證項目 | 實測結果 |
|---|---|---|
| 首頁 | EduLishu | `document.fonts.check('16px EduLishu')` 為 `true`；`h1` 的 computed `font-family` 為 `EduLishu, DaqiNotoSerif, "Noto Serif TC", STKaiti, KaiTi, serif`。 |
| 首頁 | DaqiNotoSerif 回退 | `document.fonts.check('16px DaqiNotoSerif')` 為 `true`；僅作缺字回退。 |
| 首頁 | 背景影片 | 原始 `daqigame-menu-background_6f690d21.mp4` 的 `readyState` 為 4、`paused` 為 `false`、無錯誤。 |
| 首頁 | 主要資產請求 | EduLishu、首頁靜態背景與原始背景影片均出現於實際 `/manus-storage/` 網路資源清單。 |
| 首頁 | 預載引用 | `link[rel="preload"]` 無失效舊資產引用。 |
| 登入頁 | 原始背景影片 | 已呈現原始影片背景，與首頁使用同一個已驗證來源。 |
| 開發預覽真實遊戲地圖 | EduLishu 與 DaqiNotoSerif | 兩者的 `document.fonts.check('16px …')` 均為 `true`；政權文字的 computed `font-family` 為 `EduLishu, DaqiNotoSerif, "Noto Serif TC", STKaiti, KaiTi, serif`。 |
| 開發預覽真實遊戲地圖 | 地圖底圖 | 原始 `map-bg_222a82a5.webp` 已完整載入，`naturalWidth` 為 2048、`naturalHeight` 為 1457。 |
| 開發預覽真實遊戲地圖 | SVG 陸地遮罩 | SVG `image` 實際引用 `/manus-storage/land_mask_proper_9ec35430.png`；地圖疆域未外溢至海面。 |
| 開發預覽真實遊戲地圖 | 預載引用 | `link[rel="preload"]` 無失效舊資產引用。 |
| 開發預覽橫向手機（896 × 414） | 觸控控制與地圖 | 政權入口及暫停控制均為 44 × 44px 以上；地圖、頂部資源與四鍵底部指揮列同時可見，未因尺寸修正遮蔽地圖。 |
| 正式網域 | 逐檔可用性 | `ASSET_BASE_URL=https://dqm-game-cbkmy3rg.manus.space pnpm assets:verify`：20/20 項為 HTTP 200。 |

## 仍需進行的頁面驗證

政權選擇與真實遊戲內的主要面板需要在可進入戰局的狀態下，再補一輪桌面與橫向手機驗證；此項不以首頁／登入頁的成功結果取代。
