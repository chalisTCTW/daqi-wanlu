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
| 開發預覽都城：朝堂 | 正文與操作 | 面板根字級為 16px；步驟正文為 16px；返回、三步流程、名冊與底部分頁按鈕均為 44px 以上，底部分頁為 46px。 |
| 開發預覽：城池摘要 | 正文與操作 | 面板根字級為 16px，摘要說明為 16px；「展開防務細節」與「管理城池」均為 44px；關閉控制同步擴大為 44px。 |
| 開發預覽都城：稷府 | 正文與操作 | 步驟正文為 16px；「展開列國詳情」、「查看國情與外交」均為 44px；七個底部分頁均為 46px。 |
| 開發預覽：外交面板 | 正文與操作 | 面板根字級及步驟正文均為 16px；關閉、詳情收納與「國情／行動」分頁均為 44px 以上，後兩者為 46px。 |
| 開發預覽都城：政策 | 正文與操作 | 步驟正文為 16px；返回、三步流程與每項「展開政策詳情」均為 44px；展開後的政策完整資訊容器為 16px；底部分頁為 46px。 |
| 開發預覽都城：宗府 | 正文與操作 | 步驟正文及君主／尋訪／宗室名冊詳情均為 16px；返回、三步流程、尋訪與詳情收納皆為 44px，底部分頁為 46px。 |
| 開發預覽：駐守軍選取 | 觸控操作 | 地圖直接選軍按鈕改為 44 × 44px，並於真實行動地圖互動測試固定其 inline 尺寸契約。 |
| 開發預覽：政權選擇 | 原始字型與媒體 | EduLishu 可載入且主標題 computed `font-family` 為 `EduLishu, "Noto Serif TC", serif`；兩層原始背景影片均為 `readyState: 4`、播放中且無錯誤。 |
| 開發預覽：政權選擇 | 地圖與遮罩 | SVG 直接引用 `map-bg_222a82a5.webp` 與 `land_mask_proper_9ec35430.png`；無失效預載引用。 |
| 開發預覽：政權選擇橫向手機（896 × 414） | 視覺驗收 | 原始背景影片、地圖與疆域遮罩均可見；標題、兩欄政權清單與時代選擇控制未被裁切。 |
| 開發預覽：劇情序幕 | 七段場景與音訊 | 瀏覽器實際資源清單包含七段 `prologue-scene-1` 至 `prologue-scene-7` 原圖及 EduLishu；劇情音訊 `prologue-story-music_00f145b1.wav` 為 `readyState: 4` 且無錯誤。 |
| 開發預覽：遊戲教學覆蓋層 | 導師人物與字型 | 原始導師圖片 `tutorial-character_b1383674.png` 已完整載入，像素為 480 × 768；EduLishu 可載入，覆蓋層 computed `font-family` 以 EduLishu 為首；無失效預載引用。 |
| 正式網域首頁桌面（1280 × 1100） | 原始字型與媒體 | EduLishu 可載入，主標題 computed `font-family` 以 EduLishu 為首；原始背景影片為 `readyState: 4`、播放中且無錯誤；無失效預載引用。 |
| 正式網域首頁（版本 `1ba89f47`） | 發布後複驗 | EduLishu 可載入，主標題 computed `font-family` 仍以 EduLishu 為首；原始背景影片為 `readyState: 4`、播放中且無錯誤。 |
| 正式網域測試帳號流程 | 註冊後工作階段 | 使用者指定帳號註冊成功後，正式站直接進入新遊戲的劇情序幕，表示帳號建立與登入工作階段已成立；後續仍將以登出後重新登入驗證持久帳密。 |
| 正式網域測試帳號劇情序幕 | 原始音訊與字型 | EduLishu 可載入，劇情覆蓋層 computed `font-family` 以 EduLishu 為首；常態背景音樂暫停、原始劇情音訊 `readyState: 4`、播放中且無錯誤。 |
| 正式網域測試帳號時代選擇 | 原始背景與字型 | EduLishu 可載入；頁面已實際引用原始 `ukiyoe-bg_0e0476b1.png` 背景。 |
| 正式網域測試帳號教學選項 | 原始導師圖片與字型 | EduLishu 可載入，教學卡的 computed `font-family` 以 EduLishu 為首；原始導師圖 `tutorial-character_b1383674.png` 已完整載入，尺寸為 480 × 768。 |
| 正式網域測試帳號政權選擇 | EduLishu、地圖與遮罩 | EduLishu 可載入，主標題 computed `font-family` 以 EduLishu 為首；SVG `image` 同時實際引用原始 `map-bg_222a82a5.webp` 與 `land_mask_proper_9ec35430.png`，皆為 2048 × 1458。 |
| 正式網域測試帳號遊戲地圖 | 原始地圖、圖示、導師及字型 | EduLishu 可載入，地圖容器 computed `font-family` 以 EduLishu 為首；原始地圖 `map-bg_222a82a5.webp` 已完整載入（2048 × 1457），SVG 實際引用陸地遮罩、關隘、首都、城池及村落原始圖示；遊戲內導師圖亦已完整載入（480 × 768）。 |
| 正式網域測試帳號重新登入 | 帳密持久性 | 以既有程序登出後，使用同一組指定帳密重新登入成功，並再次進入劇情序幕；帳號可供後續登入與檢查。 |
| 正式網域測試帳號劇情序幕（七段） | 原始場景、音訊與字型 | 同一個正式序幕 DOM 實際掛載七個 `.prologue-scene` 節點，分別引用 `prologue-scene-1-burning-palace`、`-2-factions-divided`、`-3-tianchi-ruins`、`-4-spear-general`、`-5-wei-ying`、`-6-jiang-yi`、`-7-yin-zhen` 的原始 PNG；劇情音訊為原始 `prologue-story-music_00f145b1.wav`，`readyState: 4`、播放中且無錯誤；EduLishu 可載入並為劇情覆蓋層字型堆疊首位。 |
| 開發預覽首頁桌面 | 原始影片、字型與入口 | EduLishu 可載入，主標題 computed `font-family` 以 EduLishu 為首；原始背景影片 `readyState: 4`、播放中且無錯誤；註冊、讀檔與新存檔入口均為 57px，設定與更新快訊入口均為 44px。 |
| 開發預覽首頁橫向手機（896 × 414） | 原始影片、字型與入口 | 首頁原始背景影片與 EduLishu 正常呈現；主要入口、設定及更新快訊均完整可見，沒有裁切或重疊。 |
| 正式網域 | 逐檔可用性 | `ASSET_BASE_URL=https://dqm-game-cbkmy3rg.manus.space pnpm assets:verify`：20/20 項為 HTTP 200。 |

## 十六類手機戰報：逐類尺寸驗證

`GameMap.mobileInteraction.test.tsx` 以每類真實通知資料渲染戰報、展開／收合詳情，並逐類確認主要行動按鈕都掛載在 `.mobile-battle-report-card` 內。`mobileLayoutStyleContract.test.ts` 則直接檢查實際 CSS 中該共用卡的結果正文為 **16px**、主要按鈕最小高度為 **44px**，以防止樣式回退。因 JSDOM 不會可靠解析此專案的 `!important` 最小高度規則，尺寸數值以 CSS 契約及開發預覽瀏覽器量測為準；下表每一項皆具有**實際元件掛載**及**共用樣式契約**證據。

| 通知狀態 | 戰報類型 | 主要行動 |
|---|---|---|
| `pendingSiegeNotification` | 攻城決策 | 發起攻城 | 戰報 16px；行動 44px |
| `pendingAmbushNotification` | 和平後突襲 | 發起突襲 | 戰報 16px；行動 44px |
| `pendingEncounterResultNotification` | 野戰結算 | 確認 | 戰報 16px；行動 44px |
| `pendingSiegeResultNotification` | 攻城結算 | 確認戰果 | 戰報 16px；行動 44px |
| `pendingArmyArrivalNotification` | 行軍到達 | 確認 | 戰報 16px；行動 44px |
| `pendingDefenseNotification` | 守城來敵 | 開啟守城介面 | 戰報 16px；行動 44px |
| `pendingDiplomacyNotification` | 外交來函 | 確認 | 戰報 16px；行動 44px |
| `pendingAllianceWarNotification` | 同盟參戰 | 以同盟名義參戰 | 戰報 16px；行動 44px |
| `pendingHegemonyProclamationNotification` | 僭越稱霸 | 詔告天下 | 戰報 16px；行動 44px |
| `pendingHegemonChangeNotification` | 霸主交接 | 謹記天下大勢 | 戰報 16px；行動 44px |
| `pendingHegemonTakeoverNotification` | AI 取代霸主 | 立即宣戰 | 戰報 16px；行動 44px |
| `pendingVassalBreakawayNotification` | 邦屬脫離 | 知悉 | 戰報 16px；行動 44px |
| `pendingMediationNotification` | 霸主調停 | 遵從調停 | 戰報 16px；行動 44px |
| `pendingVassalCallToArmsNotification` | 徵召附庸 | 徵召附庸 | 戰報 16px；行動 44px |
| `pendingMinisterDeathNotification` | 朝臣逝世 | 前往任命 | 戰報 16px；行動 44px |
| `pendingRoyalBirthNotification` | 子嗣誕生 | 確認喜訊 | 戰報 16px；行動 44px |

## 仍需進行的頁面驗證

政權選擇與真實遊戲內的主要面板需要在可進入戰局的狀態下，再補一輪桌面與橫向手機驗證；此項不以首頁／登入頁的成功結果取代。
