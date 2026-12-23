"""Optional local source launcher. Python 3.8+, no third-party packages."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import webbrowser

SRC = Path(__file__).resolve().parents[1] / "src"

class StaticFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".wasm": "application/wasm",
                      ".onnx": "application/octet-stream", ".mid": "audio/midi",
                      ".webp": "image/webp", ".svg": "image/svg+xml", ".wav": "audio/wav"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SRC), **kwargs)

    def send_head(self):
        if self.headers.get("Host") != "127.0.0.1:%d" % self.server.server_port:
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/":
            self.path = "/index.html"
        elif path.count("/") != 1 or not (SRC / path[1:]).is_file():
            self.send_error(404)
            return
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",0), StaticFiles) as httpd:
        url = "http://127.0.0.1:%d/" % httpd.server_port
        print(url,flush=True)
        print("OIIA local server running. Press Ctrl+C to stop.",flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
