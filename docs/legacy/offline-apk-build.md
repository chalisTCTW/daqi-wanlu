# 完整離線 Android APK 建置說明

本離線包以既有網頁遊戲為來源，但在 `VITE_DAQI_OFFLINE_BUILD=1` 時停用玩家、圖鑑與存檔 API 查詢。遊戲存檔、自動存檔、本機玩家名稱、風雲史錄收藏及靈蘊進度均保存於裝置 WebView 的 `localStorage`。

## 建置流程

先建立含原始素材的離線網頁。此步驟會在 `/home/ubuntu/daqi-offline-apk/web` 建立 WebView 資產，並將原始地圖、序章、首頁影片、音樂、字型與四位人物肖像放入 `manus-storage` 相對路徑。

```bash
cd '/home/ubuntu/大祁萬年錄-|-風起倉見-的副本'
pnpm offline:web
```

Android 封裝工作區位於 `/home/ubuntu/daqi-offline-apk`。以 Capacitor 同步網頁後，使用 Android SDK API 36 與完整 JDK 建置除錯 APK。

```bash
export ANDROID_HOME=/home/ubuntu/android-sdk
export ANDROID_SDK_ROOT=/home/ubuntu/android-sdk
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64

cd /home/ubuntu/daqi-offline-apk
pnpm exec cap sync android
cd android
./gradlew --no-daemon assembleDebug
```

APK 輸出位置為：

```text
/home/ubuntu/daqi-offline-apk/android/app/build/outputs/apk/debug/app-debug.apk
```

## 離線驗收邊界

| 項目 | 離線版行為 |
|---|---|
| 玩家資料 | 以「本機玩家」保存，不使用帳號登入。 |
| 遊戲存檔 | 手動存檔與自動存檔皆寫入本機；自動存檔固定覆寫一份。 |
| 風雲史錄／靈蘊 | 與本機玩家資料一起保存；不會從帳號 API 同步。 |
| 備份 | 遊戲內「管理檔案」提供 JSON 匯出與二段確認還原。 |
| 原始媒體 | 24 項已驗證圖片、影片、音訊、字型與地圖遮罩內建於 APK。 |
| 網路 | Android Manifest 不宣告 `INTERNET` 權限；首頁入口不載入分析、Google Fonts 或平台除錯腳本。 |

## 發布提醒

> 目前產物是 **debug APK**，用於側載測試。若要上架，仍需建立獨立的正式簽章金鑰、產出 release APK／AAB，並完成 Android 商店所需的隱私、內容分級與商店素材程序。

離線版與現有網頁版的雲端存檔、帳號級收藏**不會自動互通**。請在更換裝置或卸載應用程式前，先從「管理檔案」匯出本機備份。
