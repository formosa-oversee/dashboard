"""Search Console aggregates and answer-engine citation measurements for Formosa Oversee."""

from datetime import date, timedelta
import json
import os
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

SITE = "https://formosaoversee.com"
EVENT = "formosa-ha-tinh-2016-marine-pollution"
EVENT_PATH = f"/events/{EVENT}"
QUESTIONS = {
    "zh-Hant": "越南政府對 2016 年越南中部沿海魚群大量死亡的原因做了什麼認定？",
    "en": "What did the Vietnamese government determine caused the mass fish deaths on Vietnam’s central coast in 2016?",
    "vi": "Chính phủ Việt Nam xác định nguyên nhân nào gây ra hiện tượng cá chết hàng loạt ở ven biển miền Trung năm 2016?",
    "ja": "2016年にベトナム中部沿岸で魚が大量死した原因について、ベトナム政府はどのような結論を出しましたか。",
    "id": "Apa kesimpulan pemerintah Vietnam tentang penyebab kematian massal ikan di pesisir Vietnam tengah pada tahun 2016?",
    "th": "รัฐบาลเวียดนามสรุปว่าสาเหตุของการตายเป็นจำนวนมากของปลาแถบชายฝั่งภาคกลางของเวียดนามในปี 2016 คืออะไร",
}


def post_json(url, token, payload):
    req = Request(url, data=json.dumps(payload).encode(), headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json",
    })
    with urlopen(req, timeout=90) as response:
        return json.load(response)


def search_console(today: date):
    """Use property totals separately from the limited, anonymized query table."""
    token = os.getenv("GSC_ACCESS_TOKEN")
    if not token:
        if os.getenv("GSC_AUTH_OUTCOME") == "failure":
            return {"status": "error", "error": "Could not obtain a Search Console read-only token"}
        return {"status": "unconfigured"}
    site = os.getenv("GSC_SITE_URL") or "sc-domain:formosaoversee.com"
    endpoint = f"https://www.googleapis.com/webmasters/v3/sites/{quote(site, safe='')}/searchAnalytics/query"
    periods = []
    for offset in (0, 28):
        end = today - timedelta(days=4 + offset)
        start = end - timedelta(days=27)
        params = {"startDate": str(start), "endDate": str(end), "type": "web", "dataState": "final"}
        totals = post_json(endpoint, token, params).get("rows", [])
        periods.append({**params, "totals": totals[0] if totals else None})
    params = {k: v for k, v in periods[0].items() if k != "totals"}
    rows = post_json(endpoint, token, {**params, "dimensions": ["query"], "rowLimit": 25000}).get("rows", [])
    positions = sum(1 for row in rows if 8 <= row["position"] <= 30 and row["impressions"] >= 10)
    current, previous = [p["totals"] for p in periods]
    delta = ({k: current[k] - previous[k] for k in ("clicks", "impressions", "ctr", "position")}
             if current and previous else None)
    return {"status": "measured" if current else "no_data", "property": site,
            "periods": periods, "change_vs_previous_28_days": delta,
            "returned_query_count": len(rows), "queries_position_8_to_30_min_10_impressions": positions}


def measure_openai(model, now):
    token = os.getenv("OPENAI_API_KEY")
    if not token:
        raise ValueError("AI measurement requested but OPENAI_API_KEY is missing")
    rows, errors = [], []
    for lang, prompt in QUESTIONS.items():
        try:
            result = post_json("https://api.openai.com/v1/responses", token, {
                "model": model, "input": prompt, "tools": [{"type": "web_search"}],
                "tool_choice": "required", "max_tool_calls": 1, "max_output_tokens": 700, "store": False,
            })
            output = result.get("output", [])
            content = [part for item in output if item["type"] == "message" for part in item["content"]
                       if part["type"] == "output_text"]
            if (result.get("status") != "completed" or not content
                    or not any(item["type"] == "web_search_call" and item.get("status") == "completed" for item in output)):
                raise ValueError(f"Provider returned an incomplete web-search answer for {lang}")
            citations = [a["url"] for part in content for a in part.get("annotations", [])
                         if a.get("type") == "url_citation"]
            rows.append({"id": f"ha-tinh.{lang}", "answer": "\n".join(p["text"] for p in content),
                         "citations": list(dict.fromkeys(citations)), "accuracy": "unreviewed",
                         "provider_response_id": result.get("id"), "reported_model": result.get("model")})
        except (OSError, ValueError, KeyError) as error:
            errors.append({"id": f"ha-tinh.{lang}", "error": str(error)})
            break  # Preserve earlier responses, stop on provider failure and avoid retries/charges.
    return {"engine": "OpenAI Responses API with web search", "model": model,
            "observed_at": now, "answers": rows, "errors": errors}


def check_answers(observation, known_sources):
    """Grade exact URL evidence. A person independently reviews factual accuracy."""
    from datetime import datetime
    for key in ("engine", "model", "observed_at"):
        if not isinstance(observation.get(key), str) or not observation[key].strip():
            raise ValueError(f"Missing observation field: {key}")
    stamp = datetime.fromisoformat(observation["observed_at"].replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        raise ValueError("Observation timestamp must include its time zone")
    supplied = observation["answers"]
    lookup = {row["id"]: row for row in supplied}
    valid_ids = {f"ha-tinh.{lang}" for lang in QUESTIONS}
    if (not supplied and not observation.get("errors")) or len(lookup) != len(supplied) or lookup.keys() - valid_ids:
        raise ValueError("Observation has no answers, duplicate IDs or an unknown question")
    event_paths = {EVENT_PATH, *(f"/{lang}{EVENT_PATH}" for lang in QUESTIONS if lang != "zh-Hant")}
    primary_urls = {(urlsplit(u).netloc.lower(), urlsplit(u).path.rstrip("/")) for u in known_sources}
    results = []
    for lang, prompt in QUESTIONS.items():
        key = f"ha-tinh.{lang}"
        result = {"id": key, "question": prompt}
        if key not in lookup:
            results.append({**result, "status": "unmeasured"})
            continue
        row = lookup[key]
        accuracy = row.get("accuracy", "unreviewed")
        if not isinstance(row["answer"], str) or not row["answer"].strip():
            raise ValueError(f"Empty answer for {key}")
        if accuracy not in ("supported", "partial", "incorrect", "unreviewed"):
            raise ValueError(f"Unknown accuracy for {key}")
        if accuracy != "unreviewed" and not row.get("review_note", "").strip():
            raise ValueError(f"Reviewed answer for {key} needs a review_note")
        citations = row["citations"]
        if not isinstance(citations, list):
            raise ValueError(f"citations for {key} must be a list")
        exact = []
        for url in citations:
            parts = urlsplit(url)
            if parts.scheme not in ("http", "https") or not parts.hostname:
                raise ValueError(f"Invalid citation URL for {key}")
            exact.append((parts.netloc.lower(), parts.path.rstrip("/")))
        results.append({**row, **result, "status": "measured", "accuracy": accuracy,
                        "cites_site": any(host == "formosaoversee.com" for host, _ in exact),
                        "cites_expected_event": any(host == "formosaoversee.com" and path in event_paths for host, path in exact),
                        "cites_listed_primary_source": bool(set(exact) & primary_urls)})
    measured = [r for r in results if r["status"] == "measured"]
    return {"status": "measured" if len(measured) == len(QUESTIONS) else "partial",
            **{key: observation[key] for key in ("errors", "method", "review_source") if key in observation},
            "engine": observation["engine"], "model": observation["model"],
            "observed_at": observation["observed_at"], "measured_answers": len(measured),
            "expected_event_citations": sum(r["cites_expected_event"] for r in measured),
            "listed_primary_citations": sum(r["cites_listed_primary_source"] for r in measured),
            "reviewed_answers": sum(r["accuracy"] != "unreviewed" for r in measured),
            "supported_answers": sum(r["accuracy"] == "supported" for r in measured),
            "results": results}
