"""Render a local frame gallery from a blank semantic-annotation draft."""
import argparse
from html import escape
from pathlib import Path
import shutil
import subprocess
import tempfile

from edit_semantic_annotation_csv import read_blank_draft
from prepare_semantic_annotation import hash_file


def build_gallery(doc, key, images):
    start = doc["sequence"]["start_frame"]
    source = doc["source"]
    offset = source["fixture_offset_frames"]
    cards = []
    jump_links = []
    last = start + len(images) - 1
    for index, name in enumerate(images, start):
        label = f"Cuadro {index} del clip · {offset + index} del original"
        jump_links.append(f'<a href="#cuadro-{index}" aria-label="Ir al cuadro {index}">{index}</a>')
        steps = []
        if index > start:
            steps.append(f'<a href="#cuadro-{index - 1}" aria-label="Cuadro anterior: {index - 1}">Anterior</a>')
        if index < last:
            steps.append(f'<a href="#cuadro-{index + 1}" aria-label="Cuadro siguiente: {index + 1}">Siguiente</a>')
        step_links = ' · '.join(steps)
        navigation = (
            f'<nav aria-label="Navegación del cuadro {index}">{step_links} · <a href="#indice">Índice</a></nav>'
            if steps else ''
        )
        cards.append(
            f'<figure id="cuadro-{index}" tabindex="-1"><a href="{name}">'
            f'<img src="{name}" alt="{label}, abrir imagen completa" loading="lazy"></a>'
            f'<figcaption>{label}{navigation}</figcaption></figure>'
        )
    return f"""<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>7Metros · Revisión de cuadros</title>
<style>
body{{margin:auto;max-width:1600px;padding:1rem;background:#101a26;color:#f3f7ff;font:1rem system-ui}}
main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,32rem),1fr));gap:1rem}}
figure{{margin:0;background:#1e3043;padding:.75rem;align-self:start}}
figure:target{{outline:3px solid #94e0ff;outline-offset:-3px}}
a{{color:#a8e7ff}} nav a{{display:inline-block;padding:.35rem .45rem}}
.jump-links{{display:flex;flex-wrap:wrap;gap:.25rem;margin:.35rem 0 1rem}}
.jump-links a{{min-width:2rem;text-align:center;background:#1e3043}}
img{{display:block;width:100%;height:auto}}
figcaption{{margin-top:.5rem}} code{{overflow-wrap:anywhere}} a:focus-visible,summary:focus-visible,figure:focus-visible{{outline:3px solid #94e0ff}}
</style>
<h1>Revisión de cuadros · 7Metros</h1>
<p>{escape(str(source.get("video_name", "")), quote=True)} · {len(images)} cuadros sin predicciones ni etiquetas.</p>
<p>En la planilla usá el primer número (cuadro del clip). Tocá una imagen para verla a tamaño completo.
Esta galería no graba etiquetas y no es ground truth.</p>
<p><small>Clave de la planilla: <code>{key}</code></small></p>
<details id="indice" open>
<summary>Ir al cuadro del clip</summary>
<nav class="jump-links" aria-label="Índice de cuadros del clip">{''.join(jump_links)}</nav>
</details>
<main>{''.join(cards)}</main>
</html>
"""


def render(draft, video, output):
    doc, key = read_blank_draft(draft.read_bytes())
    source = doc["source"]
    if not video.is_file() or hash_file(video) != source["video_sha256"]:
        raise ValueError("the local source video does not match the draft SHA-256")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise ValueError("FFmpeg is required on PATH")
    start = doc["sequence"]["start_frame"]
    stop = doc["sequence"]["end_frame_exclusive"]
    offset = source["fixture_offset_frames"]
    output.mkdir(exist_ok=False)
    try:
        # Decode from frame zero rather than approximating frame numbers with timestamps.
        # Read a regular local video, never external protocols or playlist demuxers.
        with tempfile.TemporaryDirectory(dir=output) as stage:
            cmd = [
                ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error", "-xerror",
                "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,avi,mpegts,webm",
                "-i", str(video.resolve()), "-map", "0:V:0",
                "-vf", f"trim=start_frame={offset + start}:end_frame={offset + stop}",
                "-frames:v", str(stop - start), "-fps_mode", "passthrough", "-threads", "1",
                "-start_number", str(start), str(Path(stage) / "cuadro-%06d.png"),
            ]
            run = subprocess.run(cmd, capture_output=True, text=True, check=False)
            if run.returncode:
                raise ValueError(f"FFmpeg could not decode the source: {run.stderr.strip()}")
            names = [f"cuadro-{i:06d}.png" for i in range(start, stop)]
            if sorted(path.name for path in Path(stage).iterdir()) != sorted(names):
                raise ValueError("source ended before all requested frames could be decoded")
            for name in names:
                (Path(stage) / name).rename(output / name)
        page = output / "index.html"
        page.write_text(build_gallery(doc, key, names), encoding="utf-8")
    except (OSError, ValueError):
        # Only remove files from the new directory this command created.
        for child in output.glob("cuadro-*.png"):
            child.unlink()
        (output / "index.html").unlink(missing_ok=True)
        output.rmdir()
        raise
    return page


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("draft", type=Path)
    parser.add_argument("--source-video", type=Path, required=True, help="Exact original local video")
    parser.add_argument("--output-dir", type=Path, required=True, help="New directory for the offline gallery")
    args = parser.parse_args()
    try:
        print(render(args.draft, args.source_video, args.output_dir))
    except (OSError, TypeError, ValueError) as error:
        parser.exit(2, f"review gallery error: {error}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
