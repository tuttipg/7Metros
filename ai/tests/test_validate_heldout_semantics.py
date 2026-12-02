import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import patch

from validate_heldout_semantics import inspect_holdout, SCHEMA


BASE = Path("/validation")


def reviewed(hash_digit, kind=None):
    events = [{"frame_index": 11, "kind": kind}] if kind else []
    return {
        "schema_version": "sevenmetros.semantic-gt/v1", "status": "HUMAN_REVIEW_COMPLETE",
        "human_review": {"status": "CONFIRMED"}, "source": {"video_sha256": hash_digit * 64},
        "sequence": {"start_frame": 10, "end_frame_exclusive": 12},
        "frames": [
            {"frame_index": 10, "ball_state": "visible", "possession_state": "free"},
            {"frame_index": 11, "ball_state": "visible", "possession_state": "controlled", "possessor_ref": "human_2"},
        ],
        "events": events,
    }


def sample(*docs):
    entries = []
    files = {}
    for i, doc in enumerate(docs):
        path = f"clip{i}.json"
        data = json.dumps(doc).encode()
        entries.append({"gt": path, "gt_sha256": hashlib.sha256(data).hexdigest()})
        files[BASE / path] = data
    return {"schema": SCHEMA, "clips": entries}, files


def evaluate(doc, files, excluded=()):
    with patch.object(Path, "read_bytes", lambda p: files[p]):
        return inspect_holdout(doc, BASE, set(excluded))


class HoldoutTests(unittest.TestCase):
    def test_three_reviewed_independent_sources_are_ready_not_approved(self):
        doc, files = sample(reviewed("1", "same_team_control_change"),
                            reviewed("2", "opponent_control_change"), reviewed("3"))
        result = evaluate(doc, files)
        self.assertEqual(result["status"], "READY_FOR_SCORING")
        self.assertEqual(result["source_videos"], 3)
        self.assertEqual(result["coverage"]["confirmed_no_event_windows"], 1)
        self.assertFalse(result["model_evaluated"])
        self.assertFalse(result["production_approved"])

    def test_development_and_duplicate_sources_are_rejected(self):
        doc, files = sample(reviewed("1", "same_team_control_change"),
                            reviewed("2", "opponent_control_change"),
                            reviewed("2"))
        result = evaluate(doc, files, ["1" * 64])
        self.assertEqual(result["status"], "BLOCKED")
        self.assertEqual(result["source_videos"], 1)
        self.assertIn("development", result["rejected_clips"][0]["reason"])
        self.assertIn("duplicate source", result["rejected_clips"][1]["reason"])

    def test_gt_must_match_bytes_and_stay_inside_manifest_directory(self):
        doc, files = sample(reviewed("1"), reviewed("2"))
        doc["clips"][0]["gt_sha256"] = "0" * 64
        doc["clips"][1]["gt"] = "../elsewhere.json"
        result = evaluate(doc, files)
        self.assertEqual([x["reason"] for x in result["rejected_clips"]],
                         ["GT hash mismatch", "GT path escapes the manifest directory"])

    def test_unconfirmed_gt_and_uncertain_negative_window_do_not_count(self):
        unconfirmed = reviewed("1")
        unconfirmed["human_review"]["status"] = "PENDING"
        uncertain = reviewed("2")
        uncertain["frames"][0].update(ball_state="occluded", possession_state="unknown")
        doc, files = sample(unconfirmed, uncertain)
        result = evaluate(doc, files)
        self.assertEqual(result["coverage"]["confirmed_no_event_windows"], 0)
        self.assertIn("human GT not confirmed", result["rejected_clips"][0]["reason"])

    def test_empty_manifest_reports_missing_evidence(self):
        doc, files = sample()
        result = evaluate(doc, files)
        self.assertEqual(result["status"], "BLOCKED")
        self.assertIn("at_least_3_independent_source_videos", result["missing_coverage"])


if __name__ == "__main__":
    unittest.main()
