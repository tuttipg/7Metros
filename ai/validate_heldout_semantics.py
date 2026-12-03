"""Gate whether independent reviewed clips are ready for semantic scoring."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

from sevenmetros_ai.semantic_ground_truth import validate_semantic_gt

SCHEMA = "sevenmetros.semantic-holdout-manifest/v1"
PILOT_GT = (Path(__file__).resolve().parent /
            "evidence/semantic/ferro_lujan_semantic_pilot_145_164_2026-10-06.json")
MIN_SOURCES = 3


def checked_digest(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{64}", value):
        raise ValueError(f"{label} must be a lowercase SHA-256 digest")
    return value


def load_reviewed_gt(document):
    if not isinstance(document, dict):
        raise ValueError("GT must be a JSON object")
    review = document.get("human_review")
    if (document.get("status") != "HUMAN_REVIEW_COMPLETE" or not isinstance(review, dict)
            or review.get("status") != "CONFIRMED"):
        raise ValueError("human GT not confirmed")
    gt = validate_semantic_gt(document)
    checked_digest(gt.video_sha256, "source video SHA-256")
    if gt.start_frame < 0:
        raise ValueError("reviewed range cannot start before frame zero")
    return gt


def inspect_holdout(manifest, base, development_source_hashes):
    """Check set isolation and coverage; this deliberately computes no model metrics."""
    if not isinstance(manifest, dict) or manifest.get("schema") != SCHEMA:
        raise ValueError(f"manifest schema must be {SCHEMA}")
    entries = manifest.get("clips")
    if not isinstance(entries, list):
        raise ValueError("manifest clips must be a list")
    base = base.resolve()
    accepted = []
    rejected = []
    seen_sources = set()
    totals = Counter()
    for index, entry in enumerate(entries):
        try:
            if not isinstance(entry, dict):
                raise ValueError("clip entry must be an object")
            rel = entry.get("gt")
            if not isinstance(rel, str) or not rel or Path(rel).is_absolute():
                raise ValueError("GT must be a relative path")
            path = (base / rel).resolve()
            if not path.is_relative_to(base):
                raise ValueError("GT path escapes the manifest directory")
            digest = checked_digest(entry.get("gt_sha256"), "GT SHA-256")
            raw = path.read_bytes()
            if hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("GT hash mismatch")
            gt = load_reviewed_gt(json.loads(raw))
            if gt.video_sha256 in development_source_hashes:
                raise ValueError("source was used for development or pilot review")
            if gt.video_sha256 in seen_sources:
                raise ValueError("duplicate source video; use one clip per original")
            frames = Counter(row["possession_state"] for row in gt.frames)
            events = Counter(row["kind"] for row in gt.events)
            # A negative window needs confirmed play labels, not just no event.
            negative_window = not gt.events and all(
                row["possession_state"] in {"controlled", "free"} for row in gt.frames
            )
            accepted.append({
                "gt": rel, "gt_sha256": digest, "source_video_sha256": gt.video_sha256,
                "start_frame": gt.start_frame, "end_frame_exclusive": gt.end_frame_exclusive,
                "controlled_frames": frames["controlled"], "free_frames": frames["free"],
                "same_team_control_changes": events["same_team_control_change"],
                "opponent_control_changes": events["opponent_control_change"],
                "confirmed_no_event_window": negative_window,
            })
            seen_sources.add(gt.video_sha256)
            totals.update(controlled_frames=frames["controlled"], free_frames=frames["free"],
                          same_team_control_changes=events["same_team_control_change"],
                          opponent_control_changes=events["opponent_control_change"],
                          confirmed_no_event_windows=int(negative_window))
        except (OSError, ValueError, TypeError) as error:
            # Keep absolute host paths out of reports.
            reason = "unable to read GT artifact" if isinstance(error, OSError) else str(error)
            rejected.append({"entry_index": index, "reason": reason})

    counts = {k: totals[k] for k in ("controlled_frames", "free_frames",
              "same_team_control_changes", "opponent_control_changes", "confirmed_no_event_windows")}
    missing = [name for name, count in counts.items() if count == 0]
    if len(seen_sources) < MIN_SOURCES:
        missing.insert(0, f"at_least_{MIN_SOURCES}_independent_source_videos")
    return {
        "schema": "sevenmetros.semantic-holdout-readiness/v1",
        "status": "BLOCKED" if rejected or missing else "READY_FOR_SCORING",
        "source_videos": len(seen_sources), "coverage": counts, "missing_coverage": missing,
        "accepted_clips": accepted, "rejected_clips": rejected,
        "model_evaluated": False, "production_approved": False,
        "provenance_limit": "Checks declared original source hashes and GT bytes, not original video files or review chronology.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--exclude-gt", type=Path, action="append", default=[],
                        help="Additional GT from clips used for development (repeatable).")
    args = parser.parse_args()
    try:
        excluded = set()
        for path in [PILOT_GT, *args.exclude_gt]:
            document = json.loads(path.read_bytes())
            source = document.get("source", {}) if isinstance(document, dict) else {}
            if not isinstance(source, dict):
                raise ValueError("development GT source must be an object")
            excluded.add(checked_digest(source.get("video_sha256"), "development source SHA-256"))
        report = inspect_holdout(json.loads(args.manifest.read_bytes()), args.manifest.parent, excluded)
    except (OSError, ValueError, TypeError) as error:
        parser.exit(2, f"unable to validate holdout: {error}\n")
    print(json.dumps(report, indent=2))
    return int(report["status"] == "BLOCKED")


if __name__ == "__main__":
    raise SystemExit(main())
