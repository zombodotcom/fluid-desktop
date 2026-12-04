"""Fluid Desktop launcher helper.

Tiny HTTP server bound to 127.0.0.1 only. The wallpaper asks it to open a desktop
item by id; it only opens items listed in launch-map.json (written by
Export-DesktopIcons.ps1) and only when the request carries the matching token.
It also re-exports icons whenever the desktop folders change.
"""
import json, os, re, shutil, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PORT = 47823
HERE = os.path.dirname(os.path.abspath(__file__))
WALLPAPER_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(HERE)
STATE = os.path.join(os.environ["LOCALAPPDATA"], "FluidDesktop")
MAP = os.path.join(STATE, "launch-map.json")
LOG = os.path.join(STATE, "launcher.log")
DESKTOPS = [os.path.join(os.environ["USERPROFILE"], "Desktop"),
            os.path.join(os.environ.get("PUBLIC", r"C:\Users\Public"), "Desktop")]
NO_WINDOW = 0x08000000


def log(msg):
    os.makedirs(STATE, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")


def export_icons():
    script = os.path.join(HERE, "Export-DesktopIcons.ps1")
    r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script,
                        "-OutDir", WALLPAPER_DIR], capture_output=True, text=True, creationflags=NO_WINDOW)
    log("export: " + (r.stdout.strip() or r.stderr.strip()[:300]))
    # The Hill + Billboards loads the icon list from its own folder (copied, never served over HTTP)
    hill = os.path.join(WALLPAPER_DIR, "hill-billboards")
    if os.path.isdir(hill):
        try:
            shutil.copyfile(os.path.join(WALLPAPER_DIR, "icons.js"), os.path.join(hill, "icons.js"))
        except OSError as e:
            log("copy icons.js to hill: " + repr(e))


def desktop_signature():
    sig = []
    for d in DESKTOPS:
        try:
            sig += sorted(os.listdir(d))
        except OSError:
            pass
    return tuple(sig)


LAYOUT = os.path.join(os.environ["LOCALAPPDATA"], "Lively Wallpaper", "WallpaperLayout.json")


def fluid_desktop_active():
    """True if Lively shows this wallpaper on the MAIN screen. Windows can only hide desktop icons on all
    screens at once, so on a side screen we leave the normal icons alone (the fluid there gets its own copy)."""
    try:
        with open(LAYOUT, encoding="utf-8-sig") as f:
            layout = json.load(f)
        here = os.path.basename(os.path.normpath(WALLPAPER_DIR)).lower()
        return any(os.path.basename(os.path.normpath(e.get("LivelyInfoPath") or "")).lower() in (here, "fluid-desktop")
                   and (e.get("LivelyScreen") or {}).get("IsPrimary", True)
                   for e in layout)
    except Exception:  # noqa: BLE001
        return None


def desktop_icons(show):
    """Show/hide the normal Windows desktop icons (same as right-click > View > Show desktop icons)."""
    import ctypes
    u = ctypes.windll.user32
    u.FindWindowW.restype = u.FindWindowExW.restype = ctypes.c_void_p
    u.FindWindowExW.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_wchar_p]
    u.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]
    u.IsWindowVisible.argtypes = [ctypes.c_void_p]
    view = u.FindWindowExW(u.FindWindowW("Progman", None), None, "SHELLDLL_DefView", None)
    w = None
    while not view:
        w = u.FindWindowExW(None, w, "WorkerW", None)
        if not w:
            return
        view = u.FindWindowExW(w, None, "SHELLDLL_DefView", None)
    visible = bool(u.IsWindowVisible(u.FindWindowExW(view, None, "SysListView32", None)))
    if visible != show:
        u.SendMessageW(view, 0x111, 0x7402, None)
        log(("showing" if show else "hiding") + " desktop icons")


def watch():
    last = desktop_signature()
    was_active = None
    while True:
        # Hide normal icons only while Fluid Desktop is on screen; act on changes only,
        # so manual toggling in between is respected.
        active = fluid_desktop_active()
        if active is not None and active != was_active:
            desktop_icons(show=not active)
            was_active = active
        time.sleep(5)
        cur = desktop_signature()
        if cur != last:
            last = cur
            time.sleep(1)  # let file copies finish
            export_icons()


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Cache-Control", "no-store")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        code, body = 404, "not found"
        if u.path == "/ping":
            code, body = 200, "ok"
        elif re.fullmatch(r"/icon/[0-9a-f]{12}\.png", u.path):
            # icon images with CORS headers so WebGL wallpapers can use them as textures
            p = os.path.join(WALLPAPER_DIR, "icons", u.path.rsplit("/", 1)[1])
            if os.path.isfile(p):
                with open(p, "rb") as f:
                    data = f.read()
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(data)
                return
        elif u.path == "/launch":
            try:
                with open(MAP, encoding="utf-8-sig") as f:
                    m = json.load(f)
                if q.get("t", [""])[0] != m["token"]:
                    code, body = 403, "bad token"
                else:
                    target = m["items"].get(q.get("id", [""])[0])
                    if not target:
                        code, body = 404, "unknown item"
                    else:
                        if target.startswith("shell:"):
                            subprocess.Popen(["explorer.exe", target])
                        else:
                            os.startfile(target)
                        log("launch " + target)
                        code, body = 200, "launched"
            except Exception as e:  # noqa: BLE001
                log("error " + repr(e))
                code, body = 500, "error"
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    export_icons()
    threading.Thread(target=watch, daemon=True).start()
    log(f"listening on 127.0.0.1:{PORT}, wallpaper dir {WALLPAPER_DIR}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
