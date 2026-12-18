# 大祁萬年錄完整離線 APK 設計

## 目標與邊界

完整離線版以 `VITE_DAQI_OFFLINE_BUILD=1` 建置為獨立 Android 封裝。既有網頁版仍維持目前的帳號與雲端存檔行為；離線版不讀取、不寫入雲端玩家、存檔或圖鑑 API，因此不會覆寫或刪除任何既有雲端資料。

| 資料範圍 | 離線版唯一來源 | 保護策略 |
|---|---|---|
| 玩家名稱 | `localStorage` 的本機玩家設定 | 首次輸入後保留於裝置；可由本機備份還原 |
| 戰局存檔與自動存檔 | `localStorage` 的版本化存檔索引 | 每次寫入前完成 JSON 序列化；損毀資料隔離，不覆寫有效存檔 |
| 風雲史錄與靈蘊 | 本機玩家設定內的帳號級圖鑑進度 | 與單一戰局分離保存；保留既有聯集合併語義 |
| 原始圖片、影片、音訊與字型 | APK 內 `assets/original/` | 由既有已驗證資產清單複製；以本地 URL 取代 `/manus-storage/` |

## 本機存檔格式

本機儲存使用 `daqi-offline:v1` 前綴，並把存檔內容和本機玩家資料分開保存。存檔項目含 UUID、名稱、時代、政權、建立及更新時間與完整 `GameState` JSON；自動存檔使用固定邏輯鍵，不覆蓋玩家手動檔。

舊雲端資料不會自動刪除。離線版僅接受使用者在裝置中主動匯入的 JSON 備份；匯入前先驗證資料結構，再寫入新的本機項目。匯出則建立含格式版本與建立時間的 JSON 檔案，以供換機或損毀恢復。

## 媒體映射

離線打包清單以 `docs/restored-assets.manifest.json` 為基準，並包含序章旗幟與終局衝鋒圖等原始使用資產。離線建置腳本會只從 `/home/ubuntu/webdev-static-assets/` 複製對應來源，不生成或替換任何視覺素材。

## Android 封裝

封裝採 Capacitor。Vite 先產出離線靜態網站，接著同步至 Capacitor Android 專案；Android 設為橫向畫面，且 WebView 讀取 APK 內資產。Capacitor 的 Android 執行環境支援 Android API 24 以上，並透過 Android Studio 或命令列建置原生二進位。[1] [2]

## 驗收標準

離線驗收時應封鎖網路並確認首頁背景影片、序章七幕、背景音樂、字型、教學導師、地圖、城池與關隘圖示、四位人物肖像、存讀檔、圖鑑與靈蘊皆可正常使用。任何缺檔均應顯示可理解的本機錯誤，不可退回雲端 URL。

## 參考資料

[1]: https://capacitorjs.com/docs/android "Capacitor Android Documentation"
[2]: https://capacitorjs.com/docs/basics/workflow "Capacitor Workflow"
