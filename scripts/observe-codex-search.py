"""Repeat the six-question citation observation using a local ChatGPT Codex login."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from search_measurements import QUESTIONS

INSTRUCTION = "Use live web search, answer in the language of the question in at most 150 words, and link directly to the sources you used."
MODEL = "gpt-6.2-sol"
URL = re.compile(r'https?://(?:[^\s<>()\[\]{}"「」《》。，；]+|\([^\s()]*\))+')


def extract_evidence(events, answer):
    retrieved = {}
    search_calls = 0
    for event in events:
        item = event.get("item", {})
        if event.get("type") == "item.completed" and item.get("type") == "web_search":
            for result in item.get("results", []):
                if result.get("url"):
                    retrieved[result.get("ref_id") or result["url"]] = result["url"]
            search_calls += 1
    if not (search_calls and retrieved and answer.strip() and any(e.get("type") == "turn.completed" for e in events)):
        raise ValueError("No completed answer with live web-search results")
    # The tool's retrieved URLs and the sources linked in the answer are distinct populations.
    links = [url.rstrip('.,;!?') for url in URL.findall(answer)]
    for ref in re.findall(r"turn\d+(?:search|view|news|open|fetch)\d+", answer):
        if ref in retrieved:
            links.append(retrieved[ref])
    if not links:
        raise ValueError("No source URL or resolvable citation in the final answer")
    citations = list(dict.fromkeys(links))
    return {"answer": answer.strip(), "citations": citations, "accuracy": "unreviewed",
            "completed_web_search_calls": search_calls,
            "cited_urls_in_search_results": [url for url in citations if url in retrieved.values()]}


def ask(lang, model, env):
    with TemporaryDirectory(prefix="formosa-query-") as temp:
        empty = Path(temp) / "empty"
        empty.mkdir()
        answer = Path(temp) / "answer.txt"
        command = ["codex", "--search", "exec", "--json", "--ignore-user-config", "--ephemeral",
                   "--skip-git-repo-check", "-c", "project_doc_max_bytes=0", "-s", "read-only",
                   "-C", str(empty), "-m", model,
                   "-o", str(answer), QUESTIONS[lang] + "\n" + INSTRUCTION]
        result = subprocess.run(command, cwd=empty, env=env, stdin=subprocess.DEVNULL, capture_output=True,
                                text=True, timeout=210)
        if result.returncode != 0 or not answer.is_file():
            raise ValueError(f"Codex did not complete (exit {result.returncode})")
        events = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
        return {"id": f"ha-tinh.{lang}", **extract_evidence(events, answer.read_text())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="New JSON observation file")
    parser.add_argument("--model", default=MODEL, help="Explicit CLI model selector recorded in the report")
    args = parser.parse_args()
    if args.out.exists():
        parser.error("Choose a new output path; the file already exists")
    # Pass only normal process and ChatGPT login settings. API-key credentials are excluded.
    names = ("PATH", "HOME", "CODEX_HOME", "TMPDIR", "LANG", "LC_ALL", "SSL_CERT_FILE",
             "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "SystemRoot")
    env = {k: os.environ[k] for k in names if k in os.environ}
    with TemporaryDirectory(prefix="formosa-auth-") as empty:
        login = subprocess.run(["codex", "login", "status"], cwd=empty, env=env, capture_output=True, text=True, timeout=20)
    if login.returncode or "logged in using chatgpt" not in (login.stdout + login.stderr).lower():
        parser.error("A local Codex CLI logged in using ChatGPT is required")
    observed = datetime.now(timezone.utc).isoformat()
    answers, errors = [], []
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {lang: pool.submit(ask, lang, args.model, env) for lang in QUESTIONS}
        for lang, future in futures.items():
            try:
                answers.append(future.result())
            except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
                # TimeoutExpired includes the full command. Keep only the category and bounded reason.
                error = "Timed out" if isinstance(exc, subprocess.TimeoutExpired) else str(exc)
                errors.append({"id": f"ha-tinh.{lang}", "error": error})
    observation = {"engine": "Codex CLI with live web search", "model": args.model, "observed_at": observed,
                   "method": "Explicit CLI model selector, isolated ephemeral read-only sessions; " + INSTRUCTION,
                   "answers": answers, "errors": errors}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x") as output:
        json.dump(observation, output, ensure_ascii=False, indent=2)
        output.write("\n")
    print(f"{len(answers)}/{len(QUESTIONS)} measured. Output: {args.out}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
