import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from prepare_semantic_annotation import draft_labels
from render_semantic_review import render


@unittest.skipUnless(shutil.which("ffmpeg"), "FFmpeg is required for the integration fixture")
class RenderSemanticReviewTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.base = Path(directory.name)
        self.video = self.base / "synthetic.mp4"
        self.draft = self.base / "draft.json"
        self.target = self.base / "gallery"
        # Six original frames: red, red, blue, blue, green, green.
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
            "color=red:size=32x32:rate=2:duration=1[r];color=blue:size=32x32:rate=2:duration=1[b];"
            "color=lime:size=32x32:rate=2:duration=1[g];[r][b][g]concat=n=3:v=1:a=0",
            "-c:v", "mpeg4", str(self.video),
        ], check=True, capture_output=True)

    def save_draft(self, count=6, offset=2, start=1, stop=3):
        doc = draft_labels(self.video, count, offset, start, stop)
        doc["source"]["video_name"] = "<Una etiqueta>"
        self.draft.write_text(json.dumps(doc), encoding="utf-8")

    def pixel(self, name):
        result = subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(self.target / name),
            "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
        ], check=True, capture_output=True)
        return tuple(result.stdout[:3])

    def test_frames_use_original_offset_and_keep_clip_number(self):
        self.save_draft()
        before = self.draft.read_bytes()
        page = render(self.draft, self.video, self.target).read_text(encoding="utf-8")
        self.assertEqual(sorted(p.name for p in self.target.iterdir()),
                         ["cuadro-000001.png", "cuadro-000002.png", "index.html"])
        blue, green = self.pixel("cuadro-000001.png"), self.pixel("cuadro-000002.png")
        self.assertGreater(blue[2], 240)
        self.assertLess(blue[1], 10)
        self.assertGreater(green[1], 240)
        self.assertLess(green[2], 10)
        self.assertIn("Cuadro 1 del clip · 3 del original", page)
        self.assertIn("Cuadro 2 del clip · 4 del original", page)
        self.assertIn("&lt;Una etiqueta&gt;", page)
        self.assertNotIn("<Una etiqueta>", page)
        self.assertEqual(self.draft.read_bytes(), before)
        with self.assertRaises(FileExistsError):
            render(self.draft, self.video, self.target)

    def test_gallery_navigation_preserves_clip_frame_numbers_and_bounds(self):
        self.save_draft(start=1, stop=4)
        page = render(self.draft, self.video, self.target).read_text(encoding="utf-8")
        for index in range(1, 4):
            self.assertIn(f'<a href="#cuadro-{index}" aria-label="Ir al cuadro {index}">{index}</a>', page)
            self.assertIn(f'<figure id="cuadro-{index}" tabindex="-1">', page)
        self.assertIn('href="#cuadro-2" aria-label="Cuadro siguiente: 2"', page)
        self.assertIn('href="#cuadro-2" aria-label="Cuadro anterior: 2"', page)
        self.assertIn('href="#indice">Índice</a>', page)
        self.assertNotIn('href="#cuadro-0"', page)
        self.assertNotIn('href="#cuadro-4"', page)
        self.assertNotIn('<script', page)

    def test_single_frame_has_index_but_no_previous_or_next(self):
        self.save_draft(start=2, stop=3)
        page = render(self.draft, self.video, self.target).read_text(encoding="utf-8")
        self.assertIn('href="#cuadro-2" aria-label="Ir al cuadro 2"', page)
        self.assertNotIn('Cuadro anterior', page)
        self.assertNotIn('Cuadro siguiente', page)

    def test_wrong_original_rejected_before_output(self):
        self.save_draft()
        bad = self.base / "wrong.mp4"
        bad.write_bytes(b"not the same video")
        with self.assertRaisesRegex(ValueError, "does not match"):
            render(self.draft, bad, self.target)
        self.assertFalse(self.target.exists())

    def test_out_of_range_does_not_leave_partial_gallery(self):
        self.save_draft(count=10, offset=4, start=1, stop=4)
        with self.assertRaisesRegex(ValueError, "source ended"):
            render(self.draft, self.video, self.target)
        self.assertFalse(self.target.exists())
