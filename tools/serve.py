# Local preview server that resolves paths like GitHub Pages (/shop -> shop.html). Usage: python3 tools/serve.py site 8000
import http.server, os, sys, functools
ROOT = os.path.abspath(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = super().translate_path(path)
        if not os.path.exists(p) and os.path.isfile(p + '.html'): return p + '.html'
        return p
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), functools.partial(H, directory=ROOT)).serve_forever()
