"""Prepare blank handball semantic GT and check human-completed annotations offline."""
import argparse
import hashlib
import json
from pathlib import Path

from sevenmetros_ai.semantic_ground_truth import SCHEMA
from validate_heldout_semantics import load_reviewed_gt


MAX_DRAFT_FRAMES = 1800


def hash_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def validate_window(frame_count, offset, start, end):
    if any(type(v) is not int for v in (frame_count, offset, start, end)):
        raise ValueError("frame count, clip offset and annotation range must be integers")
    if frame_count <= 0 or offset < 0 or not 0 <= start < end:
        raise ValueError("invalid frame count, clip offset or annotation range")
    if offset + end > frame_count:
        raise ValueError("annotation range extends beyond the supplied original frame count")
    if end - start > MAX_DRAFT_FRAMES:
        raise ValueError(f"limit each annotation draft to {MAX_DRAFT_FRAMES} frames")


def draft_labels(source, frame_count, offset, start, end):
    validate_window(frame_count, offset, start, end)
    if not source.is_file() or source.stat().st_size == 0:
        raise ValueError("source must be a non-empty local file")
    return {
        "schema_version": SCHEMA,
        "status": "HUMAN_REVIEW_PENDING",
        "source": {
            "video_name": source.name, "video_sha256": hash_file(source),
            "fixture_offset_frames": offset, "original_frame_count": frame_count,
        },
        "sequence": {"start_frame": start, "end_frame_exclusive": end},
        "frames": [
            {"frame_index": i, "ball_state": None, "possession_state": None, "possessor_ref": None}
            for i in range(start, end)
        ],
        "events": None,
        "human_review": {"status": "PENDING"},
    }


def annotation_entry(annotation, manifest_dir, source=None):
    path = annotation.resolve()
    base = manifest_dir.resolve()
    if not path.is_relative_to(base):
        raise ValueError("annotation file must be inside the manifest directory")
    raw = path.read_bytes()
    document = json.loads(raw)
    gt = load_reviewed_gt(document)
    metadata = document["source"]
    validate_window(metadata.get("original_frame_count"), metadata.get("fixture_offset_frames"),
                    gt.start_frame, gt.end_frame_exclusive)
    if source is not None and hash_file(source) != gt.video_sha256:
        raise ValueError("the supplied video does not match the annotation's original source hash")
    return {
        "status": "REVIEWED_ANNOTATION_CHECKED",
        "source_bytes_verified": source is not None,
        "manifest_entry": {
            "gt": path.relative_to(base).as_posix(),
            "gt_sha256": hashlib.sha256(raw).hexdigest(),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    create = actions.add_parser("create", help="Make a blank annotation draft, never ground truth.")
    create.add_argument("--source-video", type=Path, required=True, help="Local original video (not a re-encoded clip).")
    create.add_argument("--original-frame-count", type=int, required=True)
    create.add_argument("--clip-offset", type=int, default=0, help="Original frame index of frame zero in the clip.")
    create.add_argument("--start-frame", type=int, required=True, help="First frame in clip coordinates.")
    create.add_argument("--end-frame-exclusive", type=int, required=True, help="Stop frame in clip coordinates.")
    create.add_argument("--output", type=Path, help="New output file; default standard output.")
    check = actions.add_parser("check", help="Check human-confirmed labels and print a holdout manifest entry.")
    check.add_argument("annotation", type=Path)
    check.add_argument("--manifest-dir", type=Path, help="Manifest parent; default annotation file parent.")
    check.add_argument("--source-video", type=Path, help="Re-check the original video SHA-256.")
    args = parser.parse_args()
    try:
        if args.action == "create":
            result = draft_labels(args.source_video, args.original_frame_count, args.clip_offset,
                                  args.start_frame, args.end_frame_exclusive)
            payload = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
            if args.output:
                with args.output.open("x", encoding="utf-8") as out:
                    out.write(payload)
            else:
                print(payload, end="")
        else:
            result = annotation_entry(args.annotation, args.manifest_dir or args.annotation.parent,
                                      args.source_video)
            print(json.dumps(result, ensure_ascii=False, indent=2))
    except (OSError, TypeError, ValueError) as error:
        parser.exit(2, f"annotation error: {error}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
