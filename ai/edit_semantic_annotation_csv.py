"""Round-trip blank semantic annotation drafts through a local spreadsheet."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re

from prepare_semantic_annotation import validate_window
from sevenmetros_ai.semantic_ground_truth import SCHEMA, VALID_EVENT_KINDS, validate_semantic_gt
from validate_heldout_semantics import checked_digest

COLUMNS = ("frame_index", "ball_state", "possession_state", "possessor_ref", "control_change", "draft_key")


def read_blank_draft(raw):
    doc = json.loads(raw)
    if (not isinstance(doc, dict) or doc.get("schema_version") != SCHEMA
            or doc.get("status") != "HUMAN_REVIEW_PENDING" or doc.get("human_review") != {"status": "PENDING"}):
        raise ValueError("expected a blank, pending annotation draft")
    source, sequence = doc.get("source"), doc.get("sequence")
    if not isinstance(source, dict) or not isinstance(sequence, dict):
        raise ValueError("semantic draft source and sequence are required")
    checked_digest(source.get("video_sha256"), "source video SHA-256")
    start, end = sequence.get("start_frame"), sequence.get("end_frame_exclusive")
    validate_window(source.get("original_frame_count"), source.get("fixture_offset_frames"), start, end)
    frames = doc.get("frames")
    if not isinstance(frames, list) or len(frames) != end - start or doc.get("events") is not None:
        raise ValueError("expected a blank draft with exact frame coverage and no labels")
    for expected, row in zip(range(start, end), frames, strict=True):
        if (not isinstance(row, dict) or type(row.get("frame_index")) is not int
                or row["frame_index"] != expected
                or any(row.get(field) is not None for field in COLUMNS[1:4])):
            raise ValueError("expected a blank draft with exact frame coverage and no labels")
    return doc, "draft:" + hashlib.sha256(raw).hexdigest()


def export_csv(raw):
    doc, key = read_blank_draft(raw)
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(COLUMNS)
    for row in doc["frames"]:
        writer.writerow((row["frame_index"], "", "", "", "", key))
    return stream.getvalue()


def read_csv_rows(doc, key, csv_text):
    for delimiter in (",", ";"):
        reader = csv.reader(io.StringIO(csv_text.removeprefix("\ufeff"), newline=""),
                            delimiter=delimiter, strict=True)
        try:
            header = tuple(next(reader, ()))
        except csv.Error:
            continue
        if header == COLUMNS:
            break
    else:
        raise ValueError("unexpected CSV columns; use a fresh export from this draft")
    for row in doc["frames"]:
        frame = row["frame_index"]
        cells = next(reader, None)
        if cells is None or len(cells) != len(COLUMNS):
            raise ValueError(f"frame {frame}: missing row or wrong column count")
        index, ball, possession, owner, control_change, csv_key = (cell.strip() for cell in cells)
        if csv_key != key:
            raise ValueError(f"frame {frame}: CSV is not bound to the supplied draft")
        if index != str(frame):
            raise ValueError(f"frame {frame}: rows must contain each frame in draft order")
        yield frame, ball, possession, owner, control_change
    if next(reader, None) is not None:
        raise ValueError("CSV contains more rows than the draft")


def missing_fields(ball, possession, owner, control_change):
    fields = [name for name, value in zip(
        ("ball_state", "possession_state", "control_change"), (ball, possession, control_change), strict=True
    ) if not value]
    if possession == "controlled" and not owner:
        fields.append("possessor_ref")
    return fields


def apply_csv_row(row, events, frame, ball, possession, owner, control_change):
    if not ball or not possession or not control_change:
        raise ValueError(f"frame {frame}: ball, possession, and control_change must be reviewed")
    if owner and not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}", owner):
        raise ValueError(f"frame {frame}: use a simple human player ID, not spreadsheet syntax")
    if control_change not in VALID_EVENT_KINDS:
        raise ValueError(f"frame {frame}: invalid control_change")
    if control_change != "none":
        if possession != "controlled":
            raise ValueError(f"frame {frame}: mark a control change only when control is confirmed")
        events.append({"frame_index": frame, "kind": control_change, "target_possessor_ref": owner})
    row.update(ball_state=ball, possession_state=possession, possessor_ref=owner or None)


def import_csv(raw, csv_text):
    doc, key = read_blank_draft(raw)
    events = []
    for row, labels in zip(doc["frames"], read_csv_rows(doc, key, csv_text), strict=True):
        apply_csv_row(row, events, *labels)
    doc["events"] = events
    validate_semantic_gt(doc)
    return doc


def check_csv(raw, csv_text):
    doc, key = read_blank_draft(raw)
    complete = pending = invalid = 0
    details = []
    for frame, ball, possession, owner, change in read_csv_rows(doc, key, csv_text):
        fields = missing_fields(ball, possession, owner, change)
        if fields:
            pending += 1
            details.append(f"Cuadro {frame}: faltan {', '.join(fields)}")
            continue
        row, events = {"frame_index": frame}, []
        try:
            apply_csv_row(row, events, frame, ball, possession, owner, change)
            validate_semantic_gt({**doc, "sequence": {"start_frame": frame, "end_frame_exclusive": frame + 1},
                                  "frames": [row], "events": events})
        except ValueError as error:
            invalid += 1
            details.append(f"Cuadro {frame}: corregir ({error})")
        else:
            complete += 1
    return '\n'.join([f"Cuadros: {complete}/{len(doc['frames'])} completos; {pending} pendientes; {invalid} inválidos.",
                      *details, "Solo lectura: no importa ni confirma etiquetas."])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    export = actions.add_parser("export", help="Export an untouched draft as CSV.")
    export.add_argument("draft", type=Path)
    export.add_argument("--output", type=Path, required=True)
    check = actions.add_parser("check", help="Report draft CSV progress without writing labels.")
    check.add_argument("draft", type=Path)
    check.add_argument("csv", type=Path)
    restore = actions.add_parser("import", help="Validate filled CSV and write a new, still pending JSON.")
    restore.add_argument("draft", type=Path)
    restore.add_argument("csv", type=Path)
    restore.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        raw = args.draft.read_bytes()
        if args.action == "export":
            result = export_csv(raw)
        else:
            with args.csv.open("r", encoding="utf-8-sig", newline="") as stream:
                csv_text = stream.read()
                if args.action == "check":
                    print(check_csv(raw, csv_text))
                    return 0
                result = json.dumps(import_csv(raw, csv_text), ensure_ascii=False, indent=2) + "\n"
        with args.output.open("x", encoding="utf-8", newline="") as output:
            output.write(result)
    except (OSError, ValueError, TypeError, csv.Error) as error:
        parser.exit(2, f"annotation CSV error: {error}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
