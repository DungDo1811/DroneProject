from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os

ROOT = os.path.dirname(os.path.abspath(__file__))

class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.startswith("/data/"):
            return os.path.join(ROOT, path.lstrip("/"))
        return os.path.join(ROOT, "webgis", path.lstrip("/"))

server = ThreadingHTTPServer(("127.0.0.1", 5500), Handler)

print("Drone WebGIS: http://localhost:5500")
server.serve_forever()