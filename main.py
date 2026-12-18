"""Run the Parkside UI locally with: python main.py."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


if __name__ == "__main__":
    handler = partial(
        SimpleHTTPRequestHandler,
        directory=str(Path(__file__).resolve().parent / "public"),
    )
    with ThreadingHTTPServer(("127.0.0.1", 8000), handler) as server:
        print("Parkside is available at http://localhost:8000. Press Ctrl+C to stop.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
