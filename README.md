# 大祁萬年錄｜風起倉見

嘉禮納世界觀的中國古代策略回合制網頁遊戲。純前端靜態網站，存檔、風雲史錄與靈蘊皆保存在玩家自己的瀏覽器，不連任何雲端服務。

## 開發

```bash
pnpm install
pnpm dev
pnpm check && pnpm test && pnpm build
```

## 發布

推送到 `main` 後，GitHub Actions 會自動檢查、測試、建置並發布到 GitHub Pages。第一次使用前，到 repo 的 Settings → Pages，把 Source 設為「GitHub Actions」。

本機預覽 Pages 子路徑：

```bash
VITE_BASE=/daqi-wanlu/ pnpm build && pnpm preview
```

## 結構

| 路徑 | 用途 |
|---|---|
| `client/src/contexts/GameContext.tsx` | 遊戲狀態與核心規則 |
| `client/src/pages/` | 首頁、政權選擇、地圖 |
| `client/src/lib/offlineStorage.ts` | 本機存檔、玩家進度、備份匯出與還原 |
| `client/src/lib/media.ts` | 原始媒體路徑 |
| `client/public/media/` | 使用者提供的 24 項原始媒體，不得以生成素材替換 |
| `shared/gameData.ts` | 時代、政權、城池等資料 |
| `docs/legacy/` | Manus 時期的交接、QA 與修復紀錄 |
