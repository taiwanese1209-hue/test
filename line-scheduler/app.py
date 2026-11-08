"""
LINE 排程發文器（類 Buffer）
在自己電腦上執行：python app.py，然後打開 http://127.0.0.1:5000
"""

import json
import os
import threading
import time
import uuid
from datetime import datetime, timedelta

from flask import Flask, jsonify, request, send_from_directory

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
    "shortcuts_windows": {"chat_tab": "ctrl+2", "search": "ctrl+f", "select_first_result": ""},
    "shortcuts_mac": {"chat_tab": "command+2", "search": "command+f", "select_first_result": ""},
}

app = Flask(__name__, static_folder="static")
lock = threading.Lock()
send_lock = threading.Lock()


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


# ---------- API ----------
@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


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


@app.get("/api/config")
def get_config():
    return jsonify(load_config())


@app.put("/api/config")
def put_config():
    cfg = load_config()
    body = request.get_json(force=True)
    for k in ("dry_run", "delay", "grace_minutes", "min_gap_seconds"):
        if k in body:
            cfg[k] = body[k]
    save_config(cfg)
    return jsonify(cfg)


if __name__ == "__main__":
    load_config()
    threading.Thread(target=scheduler_loop, daemon=True).start()
    print("LINE 排程器已啟動：http://127.0.0.1:5000")
    # 只綁 127.0.0.1，避免區網其他人操作你的 LINE
    app.run(host="127.0.0.1", port=5000, debug=False)
