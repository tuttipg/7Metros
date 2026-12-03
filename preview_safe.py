"""Local-only static preview for Chrome Android through adb reverse."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import argparse
import re

ROOT = Path(__file__).resolve().parent
ALLOWED = {'.html', '.css', '.js', '.mjs', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff', '.woff2'}

OFFLINE = False
DEMO = False
DEMO_MODULE = 'preview-demo.mjs'
DEMO_ASSETS = {DEMO_MODULE, 'preview-club-demo.svg'}
MODE_BANNER = {
    'offline': 'Vista aislada sin datos en vivo: navegación y diseño solamente.',
    'demo': 'Modo demo: clubes, jugadores y resultados ficticios. Sin conexión a producción.',
}


def demo_script(name, source):
    old = "'./api.js'"
    if source.count(old) != 1:
        raise ValueError('No se encontró la única importación de datos esperada.')
    source = source.replace(old, f"'./{DEMO_MODULE}'", 1)
    if name == 'script.js':
        for key, replacement in (
            ('supabaseUrl', ''), ('supabaseKey', ''),
            ('seasonLabel', 'TEMPORADA FICTICIA'), ('dataSourceLabel', 'Datos ficticios de demostración'),
        ):
            source, count = re.subn(rf"^(\s*{key}: )'[^'\r\n]*'", rf"\g<1>'{replacement}'", source, flags=re.M)
            if count != 1:
                raise ValueError(f'No se encontró la configuración esperada: {key}.')
    return source


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.serve_preview_override(include_body=True):
            super().do_GET()

    def do_HEAD(self):
        if not self.serve_preview_override(include_body=False):
            super().do_HEAD()

    def serve_preview_override(self, include_body):
        if not (DEMO or OFFLINE):
            return False
        path = urlsplit(self.path).path
        target = Path(self.translate_path(self.path))
        if not target.is_file():
            return False

        if path.lower().endswith(('.html', '/')) and target.suffix == '.html':
            page = target.read_text(encoding='utf-8')
            # Remove the speculative production connection as well as blocking fetch.
            page = re.sub(r"<link\b[^>]*\brel=['\"](?:preconnect|dns-prefetch)['\"][^>]*>", '', page, flags=re.I)
            mode = 'demo' if DEMO else 'offline'
            banner = '<div role="status" data-preview-mode="' + mode + '" style="padding:12px;background:#fff3cd;color:#332800;text-align:center">' + MODE_BANNER[mode] + '</div>'
            if DEMO:
                page = page.replace('>FEMEBAL 2026</span>', '>TEMPORADA FICTICIA</span>')
            page = re.sub(r'(<body\b[^>]*>)', lambda m: m.group(1) + banner, page, count=1, flags=re.I)
            content, media_type = page, 'text/html; charset=utf-8'
        elif DEMO and target.name in ('script.js', 'store.js'):
            try:
                content = demo_script(target.name, target.read_text(encoding='utf-8'))
            except ValueError as error:
                self.send_error(500, str(error))
                return True
            media_type = 'text/javascript; charset=utf-8'
        else:
            return False

        payload = content.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', media_type)
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        if include_body:
            self.wfile.write(payload)
        return True

    def translate_path(self, path):
        name = unquote(urlsplit(path).path)
        if name == '/':
            name = '/index.html'
        if name.count('/') != 1 or '\\' in name or name[1:].startswith('.'):
            return str(ROOT / '__denied__')
        target = ROOT / name[1:]
        # Resolve links before checking containment to avoid serving files outside ROOT.
        if (target.name in DEMO_ASSETS and not DEMO) or not target.resolve().is_relative_to(ROOT) or target.suffix.lower() not in ALLOWED or not target.is_file():
            return str(ROOT / '__denied__')
        return str(target)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        if OFFLINE or DEMO:
            self.send_header('Content-Security-Policy', "default-src 'self' data:; connect-src 'none'; img-src 'self' data:; font-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'none'; base-uri 'self'")
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--demo', action='store_true', help='Use fictional data only, with network data requests blocked')
    modes.add_argument('--offline', action='store_true', help='Block remote data requests and mark the preview as offline')
    args = parser.parse_args()
    OFFLINE, DEMO = args.offline, args.demo
    mode = 'DEMO (fictional data)' if DEMO else 'OFFLINE' if OFFLINE else 'public read-only data'
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        print(f'Local-only preview ({mode}): http://127.0.0.1:{args.port}/', flush=True)
        server.serve_forever()
