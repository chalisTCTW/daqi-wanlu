# DaqiNotoSerif 字型 Token 遷移評估

## 現行結論

本輪不將全站字型改為 DaqiNotoSerif。使用者提供的 **EduLishu** 是原始視覺恢復的首要字型，已在首頁、政權選擇、遊戲地圖、教學覆蓋層與劇情序幕完成實際載入驗證。因此，`--font-ancient` 維持以下順序，將 DaqiNotoSerif 僅作原字型缺字或載入失敗時的回退。

```css
--font-ancient: 'EduLishu', 'DaqiNotoSerif', 'Noto Serif TC', 'STKaiti', 'KaiTi', serif;
```

## 未來遷移範圍

| 範圍 | 現況 | 未來處置 |
|---|---|---|
| 全域古風標題與行動版元件 | 多數使用 `--font-ancient` | 已具可集中調整的 token 邊界；不可在未重新驗收原始視覺前改變字型優先順序。 |
| 政權選擇 | 多個 inline `EduLishu, Noto Serif TC` 宣告 | 如需改為 DaqiNotoSerif，先抽為單一 token，再逐一驗收標題、政權卡、時代按鈕與確認卡。 |
| 遊戲地圖與教學 | 多個 inline `EduLishu` 宣告 | 保留 EduLishu 於城名、導師與遊戲世界觀文字；僅在讀寫資訊密集的次要說明評估 Noto 回退。 |
| 首頁與劇情 | 已使用 `--font-ancient` 或 EduLishu 直接宣告 | 屬於最具原始風格識別的頁面，不建議在不取得新視覺確認下變更。 |

## 後續若要實作的安全順序

未來若確定要提升高密度文字的可讀性，應先新增用途明確的 `--font-display-ancient` 與 `--font-reading-serif`，而非直接替換 `--font-ancient`。接著以首頁、政權選擇、地圖、都城、外交、教學與劇情逐頁比對；並在桌面及橫向手機下重新驗證字型實載、換行、裁切及 16px／44px 規格。如此可避免將本輪已恢復的 EduLishu 原始視覺意外改寫。
