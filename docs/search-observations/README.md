# 搜尋與 AI 引用觀測

每週一台灣時間 10:23 排程檢查正式站。每次執行的 Summary 顯示結果，`search-observation` artifact 保存完整 JSON 與摘要 90 天，可下載延長保存。每份 artifact 的 `history.csv` 會從上一期帶入累積數列，匯入試算表即可看趨勢。空欄代表未測量。第一次與改版前的實測比較，之後與前一次觀測比較。[GitHub Actions 執行紀錄](https://github.com/formosa-oversee/dashboard/actions/workflows/search-observation.yml)

| 資料 | 量什麼 | 怎麼讀 |
| --- | --- | --- |
| 正式站 HTML | robots.txt 所公布的 sitemap、Googlebot／Bingbot／OAI-SearchBot 對抽樣網址的讀取規則，及 sitemap 收錄的網址數、同一筆河靜事件六語頁面的語言、標題、canonical、六語互鏈、x-default、官方來源連結和 sitemap 收錄情形 | 六頁皆通過會顯示 6/6。這能發現對訪客與爬蟲可見的退步。Google 索引與搜尋曝光須另查 Search Console。 |
| Google Search Console | 最近兩個完整 28 天區間的曝光、點擊、CTR、平均排名與變化。區間留四天等待 Google 完成資料。另計被回傳的查詢中，曝光 ≥10、排名 8–30 的筆數。 | 查詢表最多取 25,000 列，另有匿名化限制。整站總量取自單獨的 property 總計。平均排名的差值下降代表數字變小。 |
| AI 引用 | 同一題用六語各問一次，保留引擎、模型、日期、逐題回答、實際引用網址、是否引本站／對應事件／收錄的官方原文，以及有證據支持的答案數。 | 分母是實際回答數。逐題正確性用原始來源複核，保留理由。單次樣本描述該引擎當次結果。跨期比較請固定題字、模型、介面與搜尋設定。 |

本機檢查只需 Python 3.9+。輸出會放在指定目錄。

```sh
python3 scripts/track-search.py --out /tmp/formosa-search
python3 scripts/track-search.py --out /tmp/formosa-search --ai-observations docs/search-observations/2026-12-07.json
```

**Search Console**　可把效能報表的單一期間 ZIP 或解開的資料夾傳給 `--gsc-export`。支援繁中與英文 CSV；有日期表才加總曝光與點擊，平均排名按曝光數加權各日已取位的排名。有查詢表會計算可優先檢查的查詢筆數。原始檔留在本機，輸出僅有統計數字。啟用自動讀取時，將 Search Console property 的讀取權限授予 service account，於 GitHub repository variables 設定 `GSC_IDENTITY_PROVIDER`（限定這個 repo 與 main 的 Google Workload Identity Provider）和 `GSC_SERVICE_ACCOUNT`，並為該身分配置可取得 service account token 的權限。Google Cloud 專案需啟用 Search Console API。預設讀取 `sc-domain:formosaoversee.com`，網址前置字元資源可改 `GSC_SITE_URL`。本機也可提供範圍為 `webmasters.readonly` 的 `GSC_ACCESS_TOKEN`。工作流程會將聚合數字放進公開 repo 的 Actions 紀錄，保留原始查詢字串於 Google。[API 欄位與資料限制](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) · [Google OIDC 設定](https://github.com/google-github-actions/auth#setup) · [Kitful 的 Search Console 方法](https://github.com/Kitful/seo-skills/blob/main/skills/search-console-wins/SKILL.md)

**AI 實測**　題意是「越南政府對 2016 年中部沿海魚群大量死亡的原因做了什麼認定？」六語固定題目在 `scripts/search_measurements.py` 的 `QUESTIONS`。採全新對話、開啟搜尋，使用原題，保存回答與引擎真正顯示的引用。來源列有本站的對應事件或其官方來源才計入各該指標。尚待判讀的正確性標 `unreviewed`。可依首次樣本新增一份 JSON；每次手動執行 workflow 的 `observation_file` 指向該檔，就能重現實測後的統計。檔案與 artifact 均公開。[首次六語答案與查核紀錄](2026-12-07.json) · [Canonry 的引用量測方法](https://github.com/Canonry/canonry/blob/main/docs/query-visibility.md)

也可設定 repository secret `SEARCH_MONITOR_OPENAI_KEY`，於手動執行勾選 `run_ai`，測試 OpenAI Responses API 的網搜答案。每次最多六筆 API 請求，各限一次內建 web search；中途出錯會保留已取得的答覆並停止。模型預設 `gpt-4.1-mini`，可用 `SEO_AI_MODEL` 指定支援該工具的模型版本。只有在同意每週 API 費用後才設定 repository variable `SEO_AI_SCHEDULE_ENABLED=true`。排程預設僅量公開頁面與已連上的 Search Console。未執行 AI 觀測顯示 `unmeasured`，未提供 Search Console 憑證顯示 `unconfigured`。已連上而沒有期間資料則顯示 `no_data`。[OpenAI Web Search API](https://developers.openai.com/api/docs/guides/tools-web-search)

**沿用已登入 ChatGPT 的本機 Codex CLI**　需要支援 `--search`、`--ignore-user-config` 和 JSONL 網搜事件的 Codex CLI；`codex login status` 須顯示使用 ChatGPT 帳號。手動執行以下指令即可重跑首次六語實驗，使用該帳號的 Codex 額度。每題都在新的空目錄、唯讀、無工作區歷史的獨立工作階段，預設明確指定首次使用的 `gpt-6.2-sol`。腳本確認成功回合確實取得網搜結果，收錄最終回答的引用，並保留可對回搜尋工具的引用網址。無可驗證回答的題目保留未測原因，已量到的題目仍會寫入檔案。逐題比對官方文件後可補上 `accuracy` 與 `review_note`；輸出檔預設留在本機。

```sh
python3 scripts/observe-codex-search.py --out /tmp/formosa-codex-observation.json
python3 scripts/track-search.py --out /tmp/formosa-codex-report --ai-observations /tmp/formosa-codex-observation.json
```
