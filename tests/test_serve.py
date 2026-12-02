import http.client
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.serve import DOCS, LabHandler


class LocalLabServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(LabHandler, directory=str(DOCS)))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.port = cls.server.server_address[1]

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def test_module_and_data_assets_have_explicit_browser_mime_types(self):
        for path, expected in (
            ("/app.mjs", "text/javascript"),
            ("/assets/frontier.svg", "image/svg+xml"),
            ("/results.json", "application/json"),
        ):
            with self.subTest(path=path):
                connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
                connection.request("GET", path)
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                self.assertTrue(response.getheader("Content-Type", "").startswith(expected))
                response.read()
                connection.close()


if __name__ == "__main__":
    unittest.main()
