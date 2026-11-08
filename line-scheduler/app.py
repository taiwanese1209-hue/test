"""
LINE 排程發文器（類 Buffer）
在自己電腦上執行：python app.py，然後打開 http://127.0.0.1:5000
手機可透過 Tailscale 連線（見 README）。
"""

import getpass
import ipaddress
import json
import os
import secrets
import shutil
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime, timedelta

from flask import Flask, jsonify, redirect, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

from line_sender import SendError, send_message

BASE = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE, "data.json")
CONFIG_FILE = os.path.join(BASE, "config.json")
TIME_FMT = "%Y-%m-%dT%H:%M"

DEFAULT_CONFIG = {
    "dry_run": True,          # 先用測試模式，確認沒問題再改成 false
    "delay": 0.8,             # 每個步驟間隔秒數，電腦慢就調大
    "grace_minutes": 10,      # 程式沒開時錯過的排程，在幾分鐘內仍補發
    "min_gap_seconds": 5,     # 連續兩則之間至少間隔幾秒
    "window_title": "LINE",
    "port": 5000,
    "allow_tailscale": True,  # 允許 Tailscale 網路內的裝置（你的手機）連線
    "allow_lan": False,       # 允許同一個 Wi-Fi 的裝置連線（不建議，除非你知道自己在做什麼）
    "password_hash": "",      # 第一次啟動時在終端機設定，不要手動填明碼
    "require_calibration": True,  # 沒校正前不真的送出，避免發錯群組
    "click_search": None,         # 由 calibrate.py 寫入
    "click_first_result": None,
    "click_message_box": None,
    "result_double_click": False, # 點一下打不開聊天室時改成 true
    "shortcuts_windows": {"chat_tab": "ctrl+2", "search": "ctrl+f", "select_first_result": ""},
    "shortcuts_mac": {"chat_tab": "command+2", "search": "command+f", "select_first_result": ""},
}

app = Flask(__name__, static_folder="static")
lock = threading.Lock()
send_lock = threading.Lock()

TAILSCALE_NETS = [ipaddress.ip_network("100.64.0.0/10"), ipaddress.ip_network("fd7a:115c:a1e0::/48")]
login_fails = {}  # ip -> [失敗次數, 解鎖時間]


# ---------- 儲存 ----------
def load_config():
    cfg = dict(DEFAULT_CONFIG)
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, encoding="utf-8") as f:
            cfg.update(json.load(f))
    else:
        save_config(cfg)
    return cfg


def save_config(cfg):
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)


def load_posts():
    if not os.path.exists(DATA_FILE):
        return []
    with open(DATA_FILE, encoding="utf-8") as f:
        return json.load(f)


def save_posts(posts):
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(posts, f, ensure_ascii=False, indent=2)
    os.replace(tmp, DATA_FILE)


def now_str():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def next_time(send_at: str, repeat: str):
    t = datetime.strptime(send_at, TIME_FMT)
    step = {"daily": timedelta(days=1), "weekly": timedelta(weeks=1)}.get(repeat)
    if not step:
        return None
    now = datetime.now()
    t += step
    while t <= now:
        t += step
    return t.strftime(TIME_FMT)


def validate(body):
    group = (body.get("group") or "").strip()
    content = (body.get("content") or "").strip("\n")
    send_at = (body.get("send_at") or "").strip()
    repeat = body.get("repeat") or "none"
    if not group:
        return None, "請填寫群組名稱"
    if not content.strip():
        return None, "請填寫訊息內容"
    if len(content) > 5000:
        return None, "訊息超過 5000 字"
    try:
        datetime.strptime(send_at, TIME_FMT)
    except ValueError:
        return None, "時間格式錯誤"
    if repeat not in ("none", "daily", "weekly"):
        return None, "重複設定錯誤"
    return {"group": group, "content": content, "send_at": send_at, "repeat": repeat}, None


# ---------- 發送 ----------
def do_send(post_id):
    """送出一則；回傳 (ok, error)。"""
    with lock:
        posts = load_posts()
        post = next((p for p in posts if p["id"] == post_id), None)
        if not post:
            return False, "找不到這則排程"
        group, content = post["group"], post["content"]

    cfg = load_config()
    with send_lock:  # 同時間只操作一次 LINE
        try:
            send_message(group, content, cfg)
            ok, err = True, None
        except SendError as e:
            ok, err = False, str(e)
        time.sleep(float(cfg.get("min_gap_seconds", 5)))

    with lock:
        posts = load_posts()
        post = next((p for p in posts if p["id"] == post_id), None)
        if post:
            post.setdefault("history", []).append(
                {"at": now_str(), "ok": ok, "error": err, "dry_run": bool(cfg.get("dry_run"))}
            )
            if ok and post["repeat"] != "none":
                post["send_at"] = next_time(post["send_at"], post["repeat"])
                post["status"] = "pending"
            else:
                post["status"] = "sent" if ok else "failed"
            post["last_error"] = err
            save_posts(posts)
    return ok, err


def scheduler_loop():
    while True:
        try:
            cfg = load_config()
            grace = timedelta(minutes=float(cfg.get("grace_minutes", 10)))
            now = datetime.now()
            due = []
            with lock:
                posts = load_posts()
                changed = False
                for p in posts:
                    if p["status"] != "pending":
                        continue
                    t = datetime.strptime(p["send_at"], TIME_FMT)
                    if t > now:
                        continue
                    if now - t > grace:
                        p.setdefault("history", []).append(
                            {"at": now_str(), "ok": False, "error": "錯過發送時間（程式未開或電腦睡眠）"}
                        )
                        if p["repeat"] != "none":
                            p["send_at"] = next_time(p["send_at"], p["repeat"])
                        else:
                            p["status"] = "missed"
                        changed = True
                    else:
                        due.append((p["send_at"], p["id"]))
                if changed:
                    save_posts(posts)
            for _, pid in sorted(due):
                do_send(pid)
        except Exception as e:  # 不讓排程執行緒死掉
            print("scheduler error:", e)
        time.sleep(10)


# ---------- 連線控制與登入 ----------
def client_ip():
    ip = ipaddress.ip_address(request.remote_addr or "0.0.0.0")
    if getattr(ip, "ipv4_mapped", None):
        ip = ip.ipv4_mapped
    return ip


def is_local(ip):
    # 也檢查 Host，避免經由本機代理（例如 tailscale serve）轉進來的連線被當成本機而免登入
    host = request.host.rsplit(":", 1)[0].strip("[]")
    return ip.is_loopback and host in ("127.0.0.1", "localhost", "::1")


def network_allowed(ip, cfg):
    if ip.is_loopback:
        return True
    if cfg.get("allow_tailscale", True) and any(ip in n for n in TAILSCALE_NETS):
        return True
    if cfg.get("allow_lan") and ip.is_private:
        return True
    return False


PUBLIC_PATHS = {"/login", "/manifest.webmanifest", "/icon.png", "/icon.svg"}


@app.before_request
def guard():
    cfg = load_config()
    ip = client_ip()
    if not network_allowed(ip, cfg):
        return "Forbidden: 只允許本機或 Tailscale 連線", 403
    if is_local(ip) or request.path in PUBLIC_PATHS:
        return None  # 本機免登入
    if session.get("auth"):
        return None
    if request.path.startswith("/api/"):
        return jsonify({"error": "請重新登入"}), 401
    return redirect("/login")


@app.route("/login", methods=["GET", "POST"])
def login():
    error = ""
    ip = str(client_ip())
    if request.method == "POST":
        fails, until = login_fails.get(ip, [0, 0])
        if time.time() < until:
            error = "嘗試次數過多，請 5 分鐘後再試"
        elif check_password_hash(load_config().get("password_hash", ""), request.form.get("password", "")):
            login_fails.pop(ip, None)
            session.permanent = True
            session["auth"] = True
            return redirect("/")
        else:
            fails += 1
            login_fails[ip] = [0, time.time() + 300] if fails >= 5 else [fails, 0]
            error = "密碼錯誤"
    html = open(os.path.join(app.static_folder, "login.html"), encoding="utf-8").read()
    return html.replace("{{ERROR}}", error)


@app.post("/logout")
def logout():
    session.clear()
    return redirect("/login")


# ---------- API ----------
@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/manifest.webmanifest")
def manifest():
    return send_from_directory(app.static_folder, "manifest.webmanifest", mimetype="application/manifest+json")


@app.get("/icon.png")
def icon_png():
    return send_from_directory(app.static_folder, "icon.png")


@app.get("/api/posts")
def list_posts():
    with lock:
        return jsonify(load_posts())


@app.post("/api/posts")
def create_post():
    data, err = validate(request.get_json(force=True))
    if err:
        return jsonify({"error": err}), 400
    data.update(id=uuid.uuid4().hex[:10], status="pending", created_at=now_str(), history=[])
    with lock:
        posts = load_posts()
        posts.append(data)
        save_posts(posts)
    return jsonify(data), 201


@app.put("/api/posts/<pid>")
def update_post(pid):
    data, err = validate(request.get_json(force=True))
    if err:
        return jsonify({"error": err}), 400
    with lock:
        posts = load_posts()
        post = next((p for p in posts if p["id"] == pid), None)
        if not post:
            return jsonify({"error": "not found"}), 404
        post.update(data, status="pending", last_error=None)
        save_posts(posts)
    return jsonify(post)


@app.delete("/api/posts/<pid>")
def delete_post(pid):
    with lock:
        posts = [p for p in load_posts() if p["id"] != pid]
        save_posts(posts)
    return jsonify({"ok": True})


@app.post("/api/posts/<pid>/send")
def send_now(pid):
    ok, err = do_send(pid)
    return jsonify({"ok": ok, "error": err}), (200 if ok else 500)


PRIVATE_KEYS = ("password_hash", "secret_key")


def public_config(cfg):
    return {k: v for k, v in cfg.items() if k not in PRIVATE_KEYS}


@app.get("/api/config")
def get_config():
    return jsonify(public_config(load_config()))


@app.put("/api/config")
def put_config():
    cfg = load_config()
    body = request.get_json(force=True)
    for k in ("dry_run", "delay", "grace_minutes", "min_gap_seconds"):
        if k in body:
            cfg[k] = body[k]
    save_config(cfg)
    return jsonify(public_config(cfg))


def find_tailscale():
    candidates = [
        shutil.which("tailscale"),
        r"C:\Program Files\Tailscale\tailscale.exe",
        "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
    ]
    return next((c for c in candidates if c and os.path.exists(c)), None)


def tailscale_info():
    """回傳 (IPv4, MagicDNS 名稱)；沒裝或沒登入則回傳 (None, None)。"""
    exe = find_tailscale()
    if not exe:
        return None, None
    try:
        out = subprocess.run([exe, "status", "--json"], capture_output=True, text=True, timeout=5).stdout
        me = json.loads(out).get("Self", {})
        ip = next((a for a in me.get("TailscaleIPs", []) if "." in a), None)
        dns = (me.get("DNSName") or "").rstrip(".") or None
        return ip, dns
    except Exception:
        return None, None


def ensure_password(cfg):
    if cfg.get("password_hash"):
        return
    if not sys.stdin.isatty():
        print("尚未設定密碼：請在終端機直接執行 python app.py 來設定。手機將無法登入。")
        return
    print("第一次使用，請設定手機登入用的密碼（至少 6 個字元，輸入時不會顯示）")
    while True:
        pw = getpass.getpass("密碼：")
        if len(pw) < 6:
            print("太短了，至少 6 個字元")
            continue
        if getpass.getpass("再輸入一次：") != pw:
            print("兩次不一樣，請重來")
            continue
        break
    cfg["password_hash"] = generate_password_hash(pw)
    save_config(cfg)
    print("密碼已設定。要更改密碼：python app.py --reset-password\n")


def main():
    cfg = load_config()
    if "--reset-password" in sys.argv:
        cfg["password_hash"] = ""
        save_config(cfg)
    ensure_password(cfg)
    if not cfg.get("secret_key"):
        cfg["secret_key"] = secrets.token_hex(32)
        save_config(cfg)
    app.secret_key = cfg["secret_key"]
    app.config.update(
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        PERMANENT_SESSION_LIFETIME=timedelta(days=30),
    )

    port = int(cfg.get("port", 5000))
    remote = cfg.get("allow_tailscale", True) or cfg.get("allow_lan")
    host = "0.0.0.0" if remote else "127.0.0.1"

    threading.Thread(target=scheduler_loop, daemon=True).start()

    print("=" * 50)
    print("LINE 排程器已啟動")
    print(f"  電腦上開：http://127.0.0.1:{port}")
    if cfg.get("allow_tailscale", True):
        ts_ip, ts_dns = tailscale_info()
        if ts_ip:
            print(f"  手機上開（需開啟 Tailscale）：")
            if ts_dns:
                print(f"    http://{ts_dns.split('.')[0]}:{port}")
            print(f"    http://{ts_ip}:{port}  ← 上面打不開就用這個")
        else:
            print("  找不到 Tailscale：請確認已安裝並登入，手機才連得到")
    print("  這個視窗不要關，關掉就不會發送了")
    print("=" * 50)
    # 隱藏 Flask 預設的啟動訊息與每次請求的紀錄，避免顯示會被拒絕的區網位址造成混淆
    import logging
    import flask.cli
    flask.cli.show_server_banner = lambda *a, **k: None
    logging.getLogger("werkzeug").setLevel(logging.WARNING)
    app.run(host=host, port=port, debug=False)


if __name__ == "__main__":
    main()
