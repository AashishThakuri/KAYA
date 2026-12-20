"""Serve the KAYA folder on loopback and save storefront edits in this folder."""
import argparse
import base64
import binascii
import hashlib
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from threading import Lock
from uuid import uuid4

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "page-content.json"
PAGES = {"index", "products", "product", "account", "login", "signup", "reset-password", "help", "policies"}
FIELDS = {"text", "src", "alt", "href", "placeholder", "label", "target", "hidden",
          "color", "backgroundColor", "fontSize", "fontWeight", "textAlign",
          "paddingBlock", "paddingInline", "borderRadius", "objectFit", "objectPosition",
          "email", "title", "description"}
LOCK = Lock()
MAX_REQUEST = 32 * 1024 * 1024


def image_asset(value):
    match = re.match(r"data:image/(png|jpeg|webp|gif);base64,", value)
    if not match:
        raise ValueError("Choose a PNG, JPG, WebP or GIF image.")
    kind = match[1]
    data = base64.b64decode(value[match.end():], validate=True)
    signatures = {"png": b"\x89PNG\r\n\x1a\n", "jpeg": b"\xff\xd8\xff",
                  "webp": b"RIFF", "gif": b"GIF8"}
    if (not data.startswith(signatures[kind]) or
            (kind == "webp" and data[8:12] != b"WEBP") or len(data) > 8 * 1024 * 1024):
        raise ValueError("Use a valid image up to 8 MB.")
    filename = "page-image-" + hashlib.sha256(data).hexdigest()[:32] + "." + kind
    return filename, data


def check_changes(changes):
    if not isinstance(changes, dict) or len(changes) > 600:
        raise ValueError("Invalid page changes.")
    files = {}
    for key, attributes in changes.items():
        if (not re.fullmatch(r"[#a-zA-Z0-9_.:/-]{1,256}", key)
                or not isinstance(attributes, dict)):
            raise ValueError("Invalid page element.")
        for field, value in attributes.items():
            if field not in FIELDS or not isinstance(value, str):
                raise ValueError("Invalid page field.")
            if field == "src" and value.startswith("data:"):
                name, image = image_asset(value)
                files[name] = image
                attributes[field] = name
            elif len(value) > 24000:
                raise ValueError("Shorten the text or link before saving.")
    return files


def write_file(path, data):
    temp = ROOT / (".kaya-" + uuid4().hex + ".tmp")
    try:
        temp.write_bytes(data)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


class Store(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)

    def reply(self, code, result):
        raw = json.dumps(result, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self):
        host = self.headers.get("Host", "")
        port = self.server.server_port
        if (self.path != "/_kaya/pages" or host not in (f"localhost:{port}", f"127.0.0.1:{port}")
                or self.headers.get("Origin") != "http://" + host
                or self.headers.get_content_type() != "application/json"):
            return self.reply(403, {"error": "Use the local KAYA editor to save."})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= MAX_REQUEST:
                return self.reply(413, {"error": "Save a smaller batch of images at a time."})
            data = json.loads(self.rfile.read(size))
            page, changes = data["page"], data["changes"]
            if page not in PAGES:
                raise ValueError("Select a storefront page.")
            assets = check_changes(changes)
            with LOCK:
                content = json.loads(CONTENT.read_text(encoding="utf-8"))
                if data.get("revision") != content.get(page, {}).get("revision", 0):
                    return self.reply(409, {"error": "This page changed in another window. Reload it before saving."})
                saved = {"revision": uuid4().hex, "changes": changes}
                content[page] = saved
                for name, image in assets.items():
                    if not (ROOT / name).exists():
                        write_file(ROOT / name, image)
                write_file(CONTENT, (json.dumps(content, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
            self.reply(200, saved)
        except (KeyError, TypeError, ValueError, binascii.Error) as error:
            self.reply(400, {"error": str(error) or "Invalid page changes."})
        except OSError:
            self.reply(500, {"error": "Could not write to the KAYA folder. Your draft is still open."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=3000)
    args = parser.parse_args()
    os.chdir(ROOT)
    with ThreadingHTTPServer(("127.0.0.1", args.port), Store) as server:
        print(f"KAYA is running at http://localhost:{args.port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

