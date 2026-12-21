"""Regression checks for the USB-only static preview allowlist."""
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import urlopen

from preview_safe import Handler


class PreviewSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def request(self, path):
        try:
            with urlopen(self.base + path, timeout=5) as response:
                return response.status, response.read(), response.headers
        except HTTPError as error:
            return error.code, error.read(), error.headers

    def test_home_and_assets(self):
        for path in ("/", "/index.html", "/style.css", "/script.js", "/favicon.svg", "/match-result-core.mjs", "/match-freshness-core.mjs"):
            with self.subTest(path=path):
                status, body, headers = self.request(path)
                self.assertEqual(status, 200)
                self.assertTrue(body)
                self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
                self.assertEqual(headers["Cache-Control"], "no-store")

    def test_offline_mode_blocks_external_connections_and_removes_preconnect(self):
        from unittest.mock import patch
        with patch('preview_safe.OFFLINE', True):
            status, body, headers = self.request('/')
            self.assertEqual(status, 200)
            self.assertIn(b'Vista aislada sin datos en vivo', body)
            self.assertNotIn(b'rel="preconnect"', body)
            self.assertIn("connect-src 'none'", headers['Content-Security-Policy'])
            status, _, asset_headers = self.request('/script.js')
            self.assertEqual(status, 200)
            self.assertIn("connect-src 'none'", asset_headers['Content-Security-Policy'])

    def test_demo_uses_only_synthetic_reads_without_changing_normal_assets(self):
        from unittest.mock import patch

        status, normal_bootstrap, _ = self.request('/script.js')
        self.assertEqual(status, 200)
        self.assertIn(b"import('./api.js')", normal_bootstrap)
        self.assertEqual(self.request('/preview-demo.mjs')[0], 404)
        with patch('preview_safe.DEMO', True):
            status, home, headers = self.request('/')
            self.assertEqual(status, 200)
            self.assertIn(b'data-preview-mode="demo"', home)
            self.assertIn(b'resultados ficticios', home)
            self.assertNotIn(b'rel="preconnect"', home)
            self.assertIn("connect-src 'none'", headers['Content-Security-Policy'])
            status, bootstrap, _ = self.request('/script.js?v=fixture')
            self.assertEqual(status, 200)
            self.assertIn(b"import('./preview-demo.mjs')", bootstrap)
            self.assertNotIn(b'.supabase.co', bootstrap)
            self.assertNotIn(b'sb_publishable_', bootstrap)
            status, store, _ = self.request('/store.js')
            self.assertEqual(status, 200)
            self.assertIn(b"from './preview-demo.mjs'", store)
            status, demo, _ = self.request('/preview-demo.mjs')
            self.assertEqual(status, 200)
            self.assertIn(b'Club Demo Horizonte', demo)
        self.assertEqual(self.request('/script.js')[1], normal_bootstrap)

    def test_internal_files_and_directories_are_unavailable(self):
        for path in (
            "/.git/config", "/.github/workflows/validate.yml",
            "/docs/web-v1-mobile-preview-gate.md", "/preview_safe.py",
            "/README.md", "/.env", "/n8n/importer-core.mjs",
            "/%2e%67it/config", "/index.html/anything", "/%5c.git",
        ):
            with self.subTest(path=path):
                status, _, _ = self.request(path)
                self.assertEqual(status, 404)

    def test_symlink_outside_root_is_unavailable(self):
        import tempfile
        from pathlib import Path
        from unittest.mock import patch

        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            root = parent / "web"
            root.mkdir()
            outside = parent / "private.js"
            outside.write_text("SECRET_OUTSIDE_ROOT", encoding="utf-8")
            (root / "leak.js").symlink_to(outside)
            with patch("preview_safe.ROOT", root):
                status, body, _ = self.request("/leak.js")
            self.assertEqual(status, 404)
            self.assertNotIn(b"SECRET_OUTSIDE_ROOT", body)


if __name__ == "__main__":
    unittest.main()
