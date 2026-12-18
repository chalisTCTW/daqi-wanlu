# 劇情序幕素材清單

## 視覺方向

全螢幕 16:9 的**二次元漫畫／三國無雙式歷史戲劇風格**，服裝與建築設定於 1400 年代古代日本。畫面以強烈墨線、賽璐珞明暗、深紅／深綠／深藍主色構成；每張背景中央保留深色文字安全區，前端再以淡入淡出、火焰、餘燼與旗幟微動畫補足動態感。

| 幕次 | 資產用途 | 網站素材網址 |
| --- | --- | --- |
| 第一幕：尹末亂世 | 暗紅燃燒日式宮殿、年幼君主黑色剪影 | `/manus-storage/prologue-scene-1-burning-palace_8d48fc86.png` |
| 第二幕：駐臣分裂 | 對角切分的暗紅蛇紋騎兵與深綠虎紋步兵 | `/manus-storage/prologue-scene-2-factions-divided_12aa020b.png` |
| 第三幕：天池城 | 深藍廢墟、女孩黑色剪影與飛散龍紋煙影 | `/manus-storage/prologue-scene-3-tianchi-ruins_f6f327fb.png` |
| 第四幕：女將軍戰鬥 | 深藍／深綠斜向戰場中的女將軍揮矛剪影 | `/manus-storage/prologue-scene-4-spear-general_d5d641c5.png` |
| 第五幕：魏英 | 暗紅森林中騎馬搭弓的男性將領剪影 | `/manus-storage/prologue-scene-5-wei-ying_57b79348.png` |
| 第六幕：江逸 | 深藍宮殿中持竹簡揮毫的文官剪影 | `/manus-storage/prologue-scene-6-jiang-yi_3c5ea7c6.png` |
| 第七幕：殷禎 | 深綠宮殿中端坐王位沉思的君主剪影 | `/manus-storage/prologue-scene-7-yin-zhen_e17e194d.png` |
| 序幕音樂 | 使用者提供的劇情音樂，序幕播放時以 50% 音量使用 | `/manus-storage/prologue-story-music_067cf15e.wav` |
| 首頁音樂 | 心遊太玄首頁背景音樂，統一以 50% 音量播放 | `/manus-storage/daqigame-bgm-xinyou-taixuan_1658e6e4.mp3` |
| 旗幟一：安氏丹陽 | 暗紅軍旗、黑色蛇紋與「安」字 | `/manus-storage/prologue-flag-v2-01-an_3374f8de.png` |
| 旗幟二：蕭氏大祁 | 湛藍軍旗、金色龍紋與「祁」字 | `/manus-storage/prologue-flag-v2-02-qi_f94d356f.png` |
| 旗幟三：瞿氏滇南 | 深綠軍旗、白色虎紋與「滇」字 | `/manus-storage/prologue-flag-v2-03-dian_ca7606b6.png` |
| 旗幟四：韓氏汐州 | 金黃軍旗、黑色「韓」字 | `/manus-storage/prologue-flag-v2-04-han_d24ca99c.png` |
| 旗幟五：無名鳳凰軍 | 深黑軍旗、白邊與白色鳳凰紋，沒有字體 | `/manus-storage/prologue-flag-v2-05-phoenix_7ca6f512.png` |

## 第八幕素材可見性檢查

已檢查安、祁兩張第二版旗幟：兩者皆為 2560×1440 全幅素材，中央的蛇紋／龍紋和「安」／「祁」字均清楚可辨。前端另以可存取的中央文字覆層固定顯示指定字樣，避免短暫輪播時文字被布料折痕遮蔽。

滇與韓兩張第二版旗幟亦已檢查：白虎與「滇」字、黑色「韓」字皆使用高對比的畫面中央構圖，可於 600ms 的閃現時間內辨識。

## 使用規則

圖片僅用於新遊戲序幕的全螢幕背景，不含任何文字或介面。所有中文字將由 React 置於畫面中心，確保可讀性、可及性與內容精確性。素材以 `/manus-storage/` 網址直接引用，不將大型圖片存放於專案目錄。
