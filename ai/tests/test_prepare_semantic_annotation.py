import hashlib
import io
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from prepare_semantic_annotation import annotation_entry, draft_labels


SOURCE = Path("/validation/original.mp4")
ANNOTATION = Path("/validation/labels/clip.json")
VIDEO_BYTES = b"original-source-test-bytes"


def draft():
    with patch.object(Path, "is_file", return_value=True), patch.object(
            Path, "stat", return_value=SimpleNamespace(st_size=len(VIDEO_BYTES))
    ), patch.object(Path, "open", return_value=io.BytesIO(VIDEO_BYTES)):
        return draft_labels(SOURCE, 200, 100, 3, 5)


def confirmed():
    document = draft()
    document["status"] = "HUMAN_REVIEW_COMPLETE"
    document["human_review"]["status"] = "CONFIRMED"
    document["events"] = []
    document["frames"][0].update(ball_state="visible", possession_state="free")
    document["frames"][1].update(ball_state="occluded", possession_state="unknown")
    return document


class PrepareSemanticAnnotationTests(unittest.TestCase):
    def test_draft_has_source_provenance_but_no_labels_or_events(self):
        d = draft()
        self.assertEqual(d["source"]["video_sha256"], hashlib.sha256(VIDEO_BYTES).hexdigest())
        self.assertEqual(d["source"]["fixture_offset_frames"], 100)
        self.assertEqual(d["status"], "HUMAN_REVIEW_PENDING")
        self.assertEqual(d["human_review"]["status"], "PENDING")
        self.assertEqual([row["frame_index"] for row in d["frames"]], [3, 4])
        self.assertTrue(all(row["ball_state"] is None and row["possession_state"] is None for row in d["frames"]))
        self.assertIsNone(d["events"])

    def test_bad_range_is_rejected_before_reading_source(self):
        for args in ((200, 196, 3, 5), (200, -1, 3, 5), (3000, 0, 0, 2000)):
            with self.subTest(args=args), self.assertRaises(ValueError):
                draft_labels(SOURCE, *args)

    def test_pending_or_incomplete_reviews_are_not_eligible(self):
        incomplete = confirmed()
        incomplete["events"] = None
        for d in (draft(), incomplete):
            with self.subTest(status=d["status"]), patch.object(Path, "read_bytes", return_value=json.dumps(d).encode()):
                with self.assertRaises(ValueError):
                    annotation_entry(ANNOTATION, Path("/validation"))

    def test_valid_annotation_creates_relative_entry_with_byte_hash(self):
        raw = json.dumps(confirmed()).encode()
        with patch.object(Path, "read_bytes", return_value=raw), patch.object(
                Path, "open", return_value=io.BytesIO(VIDEO_BYTES)):
            result = annotation_entry(ANNOTATION, Path("/validation"), SOURCE)
        self.assertTrue(result["source_bytes_verified"])
        self.assertEqual(result["manifest_entry"], {"gt": "labels/clip.json", "gt_sha256": hashlib.sha256(raw).hexdigest()})

    def test_wrong_source_or_manifest_root_rejected(self):
        with patch.object(Path, "read_bytes", return_value=json.dumps(confirmed()).encode()), patch.object(
                Path, "open", return_value=io.BytesIO(b"different video")):
            with self.assertRaisesRegex(ValueError, "does not match"):
                annotation_entry(ANNOTATION, Path("/validation"), SOURCE)
        with self.assertRaisesRegex(ValueError, "inside the manifest directory"):
            annotation_entry(ANNOTATION, Path("/unrelated"))


if __name__ == "__main__":
    unittest.main()
