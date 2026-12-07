"""Offline evidence-contract test for the Codex CLI JSONL adapter."""

import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("adapter", Path(__file__).with_name("observe-codex-search.py"))
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)


class Citations(unittest.TestCase):
    def test_only_sources_used_in_completed_answer_are_counted(self):
        used = "https://source.example/statement"
        unused = "https://source.example/unused"
        result = {"id": "1", "type": "web_search", "results": [
            {"url": used, "ref_id": "turn0search1"}, {"url": unused, "ref_id": "turn0search2"}]}
        answer = "A conclusion. [Source](" + used + ") citeturn0search1"
        events = [{"type": "item.completed", "item": result}, {"type": "turn.completed"}]
        evidence = adapter.extract_evidence(events, answer)
        self.assertEqual(evidence["citations"], [used])
        self.assertEqual(evidence["accuracy"], "unreviewed")
        with self.assertRaises(ValueError):
            adapter.extract_evidence(events[:1], answer)
        with self.assertRaises(ValueError):
            adapter.extract_evidence(events[1:], answer)
        with self.assertRaises(ValueError):
            adapter.extract_evidence(events, "No verifiable citation.")


if __name__ == "__main__":
    unittest.main()
