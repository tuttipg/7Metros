import csv
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from edit_semantic_annotation_csv import check_csv, export_csv, import_csv
from sevenmetros_ai.semantic_ground_truth import SCHEMA


def blank(video_hash="a" * 64):
    return json.dumps({
        "schema_version": SCHEMA, "status": "HUMAN_REVIEW_PENDING",
        "human_review": {"status": "PENDING"},
        "source": {"video_sha256": video_hash, "original_frame_count": 100, "fixture_offset_frames": 25},
        "sequence": {"start_frame": 10, "end_frame_exclusive": 12},
        "frames": [{"frame_index": i, "ball_state": None, "possession_state": None,
                    "possessor_ref": None} for i in (10, 11)],
        "events": None,
    }).encode()


def reviewed(raw):
    rows = list(csv.reader(io.StringIO(export_csv(raw))))
    rows[1][1:5] = ["visible", "free", "", "none"]
    rows[2][1:5] = ["visible", "controlled", "human_7", "same_team_control_change"]
    return rows


def as_csv(rows, separator=","):
    stream = io.StringIO(newline="")
    csv.writer(stream, delimiter=separator).writerows(rows)
    return stream.getvalue()


class EditAnnotationCSVTests(unittest.TestCase):
    def test_export_is_empty_and_binds_every_row(self):
        rows = list(csv.reader(io.StringIO(export_csv(blank()))))
        self.assertEqual([r[0] for r in rows[1:]], ["10", "11"])
        self.assertEqual(rows[1][1:5], ["", "", "", ""])
        self.assertEqual(rows[2][1:5], ["", "", "", ""])
        self.assertTrue(rows[1][5].startswith("draft:"))
        self.assertEqual(rows[1][5], rows[2][5])

    def test_roundtrip_preserves_provenance_and_does_not_confirm_review(self):
        raw = blank()
        for prefix, separator in (("", ","), ("\ufeff", ";")):
            with self.subTest(separator=separator):
                result = import_csv(raw, prefix + as_csv(reviewed(raw), separator))
                self.assertEqual(result["status"], "HUMAN_REVIEW_PENDING")
                self.assertEqual(result["human_review"], {"status": "PENDING"})
                self.assertEqual(result["source"], json.loads(raw)["source"])
                self.assertEqual(result["events"], [{"frame_index": 11, "kind": "same_team_control_change",
                                                    "target_possessor_ref": "human_7"}])

    def test_reviewers_mark_no_event_explicitly(self):
        raw = blank()
        rows = reviewed(raw)
        rows[2][4] = "none"
        self.assertEqual(import_csv(raw, as_csv(rows))["events"], [])
        rows[2][4] = ""
        with self.assertRaisesRegex(ValueError, "must be reviewed"):
            import_csv(raw, as_csv(rows))

    def test_wrong_draft_and_missing_or_reordered_frames_fail(self):
        raw = blank()
        rows = reviewed(raw)
        with self.assertRaisesRegex(ValueError, "supplied draft"):
            import_csv(blank("b" * 64), as_csv(rows))
        with self.assertRaisesRegex(ValueError, "missing row"):
            import_csv(raw, as_csv(rows[:-1]))
        with self.assertRaisesRegex(ValueError, "draft order"):
            import_csv(raw, as_csv([rows[0], rows[2], rows[1]]))

    def test_shared_specialized_label_validation_still_applies(self):
        raw = blank()
        rows = reviewed(raw)
        rows[2][1] = "occluded"
        with self.assertRaisesRegex(ValueError, "controlled/free possession requires visible ball"):
            import_csv(raw, as_csv(rows))
        rows = reviewed(raw)
        rows[2][2] = "free"
        with self.assertRaisesRegex(ValueError, "only when control is confirmed"):
            import_csv(raw, as_csv(rows))
        rows = reviewed(raw)
        rows[2][3] = "=1+1"
        with self.assertRaisesRegex(ValueError, "not spreadsheet syntax"):
            import_csv(raw, as_csv(rows))

    def test_progress_separates_pending_fields_from_invalid_labels(self):
        raw = blank()
        report = check_csv(raw, export_csv(raw))
        self.assertIn("0/2 completos; 2 pendientes; 0 inválidos", report)
        self.assertIn("Cuadro 10: faltan ball_state, possession_state, control_change", report)

        rows = reviewed(raw)
        rows[1][1:5] = ["occluded", "free", "", "none"]
        rows[2][3] = ""
        report = check_csv(raw, as_csv(rows))
        self.assertIn("0/2 completos; 1 pendientes; 1 inválidos", report)
        self.assertIn("Cuadro 10: corregir (frame 10: controlled/free possession requires visible ball)", report)
        self.assertIn("Cuadro 11: faltan possessor_ref", report)
        with self.assertRaisesRegex(ValueError, "requires possessor_ref"):
            valid = reviewed(raw)
            valid[2][3] = ""
            import_csv(raw, as_csv(valid))

    def test_explicit_uncertainty_and_no_event_are_complete(self):
        raw = blank()
        rows = reviewed(raw)
        rows[1][1:5] = ["out_of_frame", "unknown", "", "none"]
        self.assertIn("2/2 completos; 0 pendientes; 0 inválidos", check_csv(raw, as_csv(rows)))

    def test_check_keeps_strict_csv_binding_and_frame_coverage(self):
        raw = blank()
        rows = reviewed(raw)
        for text, reason in (
            (as_csv(rows[:-1]), "missing row"),
            (as_csv([rows[0], rows[2], rows[1]]), "draft order"),
            (as_csv([*rows, rows[-1]]), "more rows"),
            (as_csv(reviewed(blank("b" * 64))), "supplied draft"),
        ):
            with self.subTest(reason=reason):
                with self.assertRaisesRegex(ValueError, reason):
                    check_csv(raw, text)

    def test_check_cli_on_partly_filled_spreadsheet_does_not_write_files(self):
        raw = blank()
        rows = reviewed(raw)
        rows[1][4] = ""
        csv_raw = ("\ufeff" + as_csv(rows, ";")).encode()
        script = Path(__file__).resolve().parents[1] / "edit_semantic_annotation_csv.py"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            draft, sheet = root / "clip.json", root / "clip.csv"
            draft.write_bytes(raw)
            sheet.write_bytes(csv_raw)
            result = subprocess.run([sys.executable, str(script), "check", str(draft), str(sheet)],
                                    cwd=root, capture_output=True, text=True, check=True)
            self.assertIn("1/2 completos; 1 pendientes; 0 inválidos", result.stdout)
            self.assertIn("Cuadro 10: faltan control_change", result.stdout)
            self.assertEqual(sorted(path.name for path in root.iterdir()), ["clip.csv", "clip.json"])
            self.assertEqual(draft.read_bytes(), raw)
            self.assertEqual(sheet.read_bytes(), csv_raw)


if __name__ == "__main__":
    unittest.main()
