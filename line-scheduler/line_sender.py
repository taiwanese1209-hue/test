"""
用「模擬鍵盤操作」的方式，讓電腦版 LINE（Windows / macOS）以你的個人帳號送出訊息。

原理：把 LINE 視窗叫到最前面 → 切到聊天分頁 → 搜尋群組名稱 → 開啟聊天室
     → 用剪貼簿貼上訊息（支援中文、表情、多行）→ 按 Enter 送出。

注意：
- 執行時電腦不能鎖定螢幕、不能睡眠，LINE 電腦版需已登入。
- 送出的那幾秒請不要動滑鼠鍵盤。
- 把滑鼠快速移到螢幕左上角可以緊急中斷（pyautogui failsafe）。
"""

import platform
import subprocess
import time

IS_MAC = platform.system() == "Darwin"
IS_WINDOWS = platform.system() == "Windows"


class SendError(Exception):
    pass


def _import_gui():
    try:
        import pyautogui
        import pyperclip
    except ImportError as e:  # pragma: no cover
        raise SendError(
            "缺少套件，請先執行：pip install -r requirements.txt"
        ) from e
    pyautogui.FAILSAFE = True
    return pyautogui, pyperclip


def _find_windows_line(cfg):
    try:
        import pygetwindow as gw
    except ImportError as e:
        raise SendError("Windows 需要 pygetwindow：python -m pip install pygetwindow") from e
    title = cfg.get("window_title", "LINE")
    wins = [w for w in gw.getWindowsWithTitle(title) if w.title.strip() == title]
    if not wins:
        raise SendError(f"找不到標題為「{title}」的視窗，請確認 LINE 電腦版已開啟並登入")
    return wins[0]


def _activate_line(cfg):
    """把 LINE 主視窗帶到最前面。"""
    if IS_MAC:
        subprocess.run(["osascript", "-e", 'tell application "LINE" to activate'], check=False)
        return
    if IS_WINDOWS:
        win = _find_windows_line(cfg)
        if win.isMinimized:
            win.restore()
        try:
            win.activate()
        except Exception:
            # Windows 有時拒絕前景切換，用最小化再還原的方式繞過
            win.minimize()
            win.restore()
        return
    raise SendError("目前只支援 Windows 與 macOS 的 LINE 電腦版")


def line_window_origin(cfg):
    """回傳 LINE 主視窗左上角的螢幕座標 (x, y)。"""
    if IS_WINDOWS:
        win = _find_windows_line(cfg)
        return win.left, win.top
    if IS_MAC:
        out = subprocess.run(
            ["osascript", "-e",
             'tell application "System Events" to tell process "LINE" to get position of front window'],
            capture_output=True, text=True,
        ).stdout.strip()
        try:
            x, y = (int(float(v)) for v in out.split(","))
            return x, y
        except ValueError:
            raise SendError("讀不到 LINE 視窗位置，請確認 LINE 已開啟，且終端機有「輔助使用」權限")
    raise SendError("目前只支援 Windows 與 macOS 的 LINE 電腦版")


def _press(pyautogui, combo):
    """combo 例如 'ctrl+f'、'command+v'、'enter'、'esc'。"""
    keys = [k.strip() for k in combo.split("+") if k.strip()]
    if len(keys) == 1:
        pyautogui.press(keys[0])
    else:
        pyautogui.hotkey(*keys)


def is_calibrated(cfg):
    return bool(cfg.get("click_search") and cfg.get("click_first_result"))


def send_message(group: str, content: str, cfg: dict, *, step_pause: float = 0,
                 final_enter: bool = True, log=None) -> None:
    """送出一則訊息到指定群組。失敗時丟出 SendError。

    step_pause / final_enter / log 給診斷工具用：每步之間多停幾秒並印出說明，
    且可以不按最後的 Enter（訊息只貼上、不送出）。
    """
    if cfg.get("dry_run") and final_enter:
        print(f"[DRY RUN] 將送出到「{group}」：\n{content}\n")
        return
    calibrated = is_calibrated(cfg)
    if not calibrated and cfg.get("require_calibration", True) and final_enter:
        raise SendError("尚未校正 LINE 的搜尋框位置，為避免發到錯的群組已停止。請先執行：python calibrate.py")

    pyautogui, pyperclip = _import_gui()
    d = float(cfg.get("delay", 0.8))
    mod = "command" if IS_MAC else "ctrl"
    keys = cfg.get("shortcuts_mac" if IS_MAC else "shortcuts_windows", {})

    def step(msg):
        if log:
            log(msg)
        if step_pause:
            time.sleep(step_pause)

    def click_at(name):
        ox, oy = line_window_origin(cfg)
        dx, dy = cfg[name]
        pyautogui.click(ox + dx, oy + dy)

    old_clip = None
    try:
        old_clip = pyperclip.paste()
    except Exception:
        pass

    try:
        step("1. 把 LINE 視窗叫到最前面")
        _activate_line(cfg)
        time.sleep(d * 1.5)
        pyautogui.press("esc")
        time.sleep(d / 2)

        if calibrated:
            step("2. 點一下搜尋框（校正過的位置）")
            click_at("click_search")
        else:
            if keys.get("chat_tab"):
                step(f"2a. 按 {keys['chat_tab']} 切到聊天列表")
                _press(pyautogui, keys["chat_tab"])
                time.sleep(d)
            step(f"2b. 按 {keys.get('search', mod + '+f')} 打開搜尋框")
            _press(pyautogui, keys.get("search", f"{mod}+f"))
        time.sleep(d)

        step(f"3. 在搜尋框輸入群組名稱「{group}」")
        _press(pyautogui, f"{mod}+a")
        pyperclip.copy(group)
        _press(pyautogui, f"{mod}+v")
        time.sleep(d * 2.5)  # 等搜尋結果出來

        if calibrated:
            step("4. 點搜尋結果的第一筆（校正過的位置）")
            click_at("click_first_result")
            if cfg.get("result_double_click"):
                time.sleep(0.1)
                click_at("click_first_result")
        else:
            if keys.get("select_first_result"):
                _press(pyautogui, keys["select_first_result"])
                time.sleep(d / 2)
            step("4. 按 Enter 開啟搜尋結果")
            pyautogui.press("enter")
        time.sleep(d * 2)

        if cfg.get("click_message_box"):
            step("5a. 點一下訊息輸入框（校正過的位置）")
            click_at("click_message_box")
            time.sleep(d / 2)

        step("5. 貼上訊息")
        pyperclip.copy(content)
        _press(pyautogui, f"{mod}+v")
        time.sleep(d)

        if final_enter:
            pyautogui.press("enter")
            time.sleep(d)
        else:
            step("6. （診斷模式）不按 Enter，訊息不會送出，請手動刪掉")
    except SendError:
        raise
    except Exception as e:
        raise SendError(f"自動操作失敗：{e}") from e
    finally:
        if old_clip is not None:
            try:
                pyperclip.copy(old_clip)
            except Exception:
                pass
