# Formosa Oversee - 台資企業海外永續資訊揭露平台

Formosa Oversee 整理台灣上市公司海外據點的環境紀錄：污染事件、罰款紀錄，以及美國 EPA 的違規與執法資料，讓公眾可以查詢、比較。網站：https://formosaoversee.com 。本專案是用 Next.js 14 與 Chakra UI 建構的靜態網站。

## 功能

- **企業列表**：可依污染事件或罰款紀錄排序，搜尋公司名稱、產業或地區
- **公司頁**：美國 EPA 廠區與違規紀錄、污染事件、罰款紀錄
- **污染地圖**可從地點清單帶入搜尋條件，查看事件及 EPA 廠區。同址的多筆登記可分別開啟。
- **專題報導**

## 資料來源

- 美國環保署 EPA ECHO：水污染、空污、有害廢棄物違規與聯邦執法案件
- 污染事件：各國主管機關與法院的公開文件、公司自行揭露的文件與媒體報導，收錄規則見 [`docs/pollution-news-spec.md`](docs/pollution-news-spec.md)
- 罰款紀錄：Violation Tracker（Good Jobs First）。各筆來源與快照日期見紀錄頁。
- 持股與公司基本資料：公開資訊觀測站（MOPS）

資料在 build 時轉成 `data/epa-data.json`，前端不打 API。管線說明見 [`CLAUDE.md`](CLAUDE.md)。

## 技術棧

- **前端框架**: Next.js 14（靜態匯出，部署在 GitHub Pages）
- **UI 庫**: Chakra UI
- **圖標**: React Icons
- **地圖**使用 OpenLayers，區域底圖隨網站提供，詳見 [Natural Earth 1:50m](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/)。放大到街道層級時載入 CARTO 或 OpenStreetMap 圖磚。
- **多語內容**在建置時輸出六種語言的 HTML。繁中用原網址，其他語言用 `/en`、`/ja`、`/id`、`/vi`、`/th` 前綴。各語言共用自己的字典檔。外文來源的中文譯文在 `lib/zh-source-text.json`，動態筆數與分頁格式在 `lib/locale-templates.js`。建置後可用 `npm run review:locales` 核對公開文字及案件欄位。

搜尋索引在建置時產生，`npm run build:search-index` 會核對每個可索引網址的六語版本、標題與事件來源。正式站每週追蹤與 AI 引用實測見[搜尋觀測說明](docs/search-observations/README.md)。

## 開始使用

### 安裝

1. 克隆此專案
   ```
   git clone https://github.com/formosa-oversee/dashboard.git
   cd dashboard
   ```

2. 安裝依賴
   ```
   npm install
   ```

3. 啟動開發服務器
   ```
   npm run dev
   ```

4. 在瀏覽器中訪問 [http://localhost:3000](http://localhost:3000)

## 專案結構

- `/pages`: 網站頁面 (首頁、企業列表、企業詳情)
- `/components`: 可重用組件
- `/lib`: 工具函數、API 接口和主題設置
- `/styles`: 全局樣式
- `/public`: 靜態文件

## 貢獻

歡迎對本專案進行貢獻！請隨時提交 Issue 或 Pull Request。

## 許可證

MIT 許可證
