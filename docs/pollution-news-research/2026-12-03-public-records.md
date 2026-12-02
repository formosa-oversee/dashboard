# 2026 年 12 月 3 日新增公開資料

## 美國廠區逐年排放

化學物質採用 [EPA 全國 TRI Basic CSV](https://www.epa.gov/toxics-release-inventory-tri-program/tri-basic-data-files-calendar-years-1987-present)，申報年度 1987 至 2024；[EPA 更新紀錄](https://www.epa.gov/toxics-release-inventory-tri-program/current-status-and-planned-updates-tri-tools)載明本版處理至 2025 年 11 月 5 日。全國檔下載方式記於輸出檔的 `triFile`。每年保留原檔 SHA-256 與選入份數。

溫室氣體使用 [EPA 2023 GHGRP summary spreadsheets](https://www.epa.gov/ghgreporting/data-sets) 的 `ghgp_data_by_year_2023.xlsx`，讀取 Direct Point Emitters 分頁的年度直接排放量（2010 至 2023，公噸 CO₂e）。空欄、未報與數值零分開處理。GHGRP 只涵蓋其申報對象。

以 ECHO 既有跨計畫對照表匹配 TRI 或 GHGRP 的設施識別碼，原檔有 FRS 的紀錄另須與之吻合。只取已確認持有關係的完整曆年，以 FRS 將同址多張許可合併列示。空白 FRS 可經確切計畫識別碼回連既有廠區。TRI 以文件號辨識每份申報，保留化學品原名、代碼、單位與表別。Form A 代表符合簡式申報條件，不提供排放量。戴奧辛類的公克與其他物質的磅各自呈現。

- 台積電亞利桑那子公司於 2020 年 11 月成立，為全資子公司；2024 年 TRI 表所載公司、城市及台灣母公司名稱相符。[SEC 公開說明書](https://www.sec.gov/Archives/edgar/data/1046179/000119312522108080/d257631d424b5.htm)
- 南亞美國公司自 1989 年設立即由台灣南亞全資投資，企業資料列有 Batchelor 廠。只採完整年度且原表列名南亞的申報。[南亞美國公司沿革](https://nanyaamericasc.com/about_nanya_america.html)
- EPA 確認台塑經營 Delaware City 廠至 2018 年，全年金額收至 2017。[EPA Superfund 廠區史](https://cumulis.epa.gov/supercpad/SiteProfiles/index.cfm?fuseaction=second.cleanup&id=0300091)

用含 openpyxl 的 Python 執行 `python3 scripts/build-annual-emissions.py --dir <資料目錄> --eu <歐盟原始工作簿>`。美國原始檔以 `tri-YYYY.csv`、`ghg.zip` 命名。建站直接讀取產出的 JSON。

## 義大利

歐盟排放交易登錄系統的國別 IT、設施 73、許可 IT-A-92 對應 Aosta 製鋼廠。義大利主管機關文件對上營運者 Cogne Acciai Speciali，華新麗華的收購於 2022 年 12 月 1 日完成。只使用 EU 的 VERIFIED_EMISSIONS 年度欄，自 2023 年開始。工作簿的資料抽取日為 2026 年 4 月 1 日。[歐盟原表](https://climate.ec.europa.eu/document/download/53018483-62b3-499e-9ab9-b4a831cc44f4_en?filename=verified_emissions_2025_en.xlsx)、[義大利環境部清冊第 5 頁](https://www.mase.gov.it/sites/default/files/archivio/allegati/emission_trading/deliberazioni_2024/deliberazione_57_2024.pdf#page=5)、[Cogne 交割公告](https://www.cogne.com/en/post/press-release-2)

同廠另有環境空氣測站的鎳濃度資料。2025 年報告第 22 頁圖 23 列出 Via I Maggio 測站 2024 年為 21.8、2025 年為 13.4 ng/m³。這是 PM10 中的環境空氣濃度。原 2024 年報告曾以整數 22 表示，歷年趨勢採來源的小數精度。[大區環保署 2025 年報](https://www.arpa.vda.it/images/stories/ARPA/aria/datiQA/relazioniannuali/2025_relazione_annuale_QA.pdf#page=22)

## 日本

[熊本市坪井川監測](https://www.city.kumamoto.jp/kiji00351285/index.html)的六份採樣報告時間從 2023 年 7 月到 2026 年 1 月。依原表固定順序核對測項、單位、髙橋（上游）及上代橋（下游）。PFOS 與 PFOA 合計直接引用市府數值，保留低於報告下限、不檢出與無測值各自的意義。2023 年第一期另有兩項農藥於 8 月 28 日採樣，2025 年 1 月的下游站分兩日採樣。站點結果描述河水水質，不用以推定單一排放源。將六份 PDF 按原檔名存入一個目錄，再執行 `python3 scripts/build-kumamoto-water.py <目錄>`，需有 Poppler 的 pdftotext。

## 事件

- **Delaware City（2005）**。聯邦與州共同處理 PVC 廠過量排放氯乙烯等指控，和解包含 45 萬美元民事罰款。較晚時間點的財報比例只用來交代公司沿革。類型為已和解的環境執法。[美國司法部公告](https://www.justice.gov/archive/opa/pr/2005/June/05_enrd_345.htm)
- **Continental Carbon 三廠（2015）**。同一訴訟涵蓋三個設施，合併為一次事件。65 萬美元民事罰款與 55 萬美元環境改善經費分開。2015 年 3 月 23 日公告，當年 5 月 7 日核准同意判決。[EPA 案件資料](https://www.epa.gov/enforcement/continental-carbon-company-clean-air-act-settlement)、[法院修正同意判決第 3 頁](https://www.epa.gov/sites/default/files/2017-12/documents/firstamendmentcontinental-cd.pdf)
- **河靜 Kỳ Trinh 掩埋案（2016–2017）**。掩埋地點、官方調查和省政府處分均與同年海域污染案不同，兩案互連。鋼廠和清運業者分別受處分。依可查證的農場行政區收錄，資料未精細至經緯度。[越南政府電子報](https://baochinhphu.vn/khoi-to-vu-an-chon-lap-chat-thai-nguy-hai-cua-formosa-102206900.htm)、[越南通訊社](https://www.vietnamplus.vn/phat-tren-1-ty-dong-vu-chon-lap-chat-thai-nguy-hai-tu-formosa-ha-tinh/479987.vnp)
