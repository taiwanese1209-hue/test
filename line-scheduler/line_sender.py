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


def _activate_line(cfg):
    """把 LINE 視窗帶到最前面。"""
    if IS_MAC:
        subprocess.run(
            ["osascript", "-e", 'tell application "LINE" to activate'],
            check=False,
        )
        return

    if IS_WINDOWS:
        try:
            import pygetwindow as gw
        except ImportError as e:
            raise SendError("Windows 需要 pygetwindow：pip install pygetwindow") from e

        title = cfg.get("window_title", "LINE")
        wins = [w for w in gw.getWindowsWithTitle(title) if w.title.strip() == title]
        if not wins:
            wins = gw.getWindowsWithTitle(title)
        if not wins:
            raise SendError(f"找不到標題為「{title}」的視窗，請確認 LINE 電腦版已開啟並登入")
        win = wins[0]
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


def _press(pyautogui, combo):
    """combo 例如 'ctrl+f'、'command+v'、'enter'、'esc'。"""
    keys = [k.strip() for k in combo.split("+") if k.strip()]
    if len(keys) == 1:
        pyautogui.press(keys[0])
    else:
        pyautogui.hotkey(*keys)


def send_message(group: str, content: str, cfg: dict) -> None:
    """送出一則訊息到指定群組。失敗時丟出 SendError。"""
    if cfg.get("dry_run"):
        print(f"[DRY RUN] 將送出到「{group}」：\n{content}\n")
        return

    pyautogui, pyperclip = _import_gui()
    d = float(cfg.get("delay", 0.8))
    mod = "command" if IS_MAC else "ctrl"
    keys = cfg.get("shortcuts_mac" if IS_MAC else "shortcuts_windows", {})

    old_clip = None
    try:
        old_clip = pyperclip.paste()
    except Exception:
        pass

    try:
        _activate_line(cfg)
        time.sleep(d * 1.5)

        # 先按 Esc 關掉可能開著的視窗/選單
        pyautogui.press("esc")
        time.sleep(d / 2)

        # 切到「聊天」分頁
        if keys.get("chat_tab"):
            _press(pyautogui, keys["chat_tab"])
            time.sleep(d)

        # 打開搜尋框
        _press(pyautogui, keys.get("search", f"{mod}+f"))
        time.sleep(d)

        # 清空搜尋框並貼上群組名稱
        _press(pyautogui, f"{mod}+a")
        pyperclip.copy(group)
        _press(pyautogui, f"{mod}+v")
        time.sleep(d * 2)  # 等搜尋結果出來

        # 開啟第一筆搜尋結果
        if keys.get("select_first_result"):
            _press(pyautogui, keys["select_first_result"])
            time.sleep(d / 2)
        pyautogui.press("enter")
        time.sleep(d * 2)

        # 貼上訊息並送出
        pyperclip.copy(content)
        _press(pyautogui, f"{mod}+v")
        time.sleep(d)
        pyautogui.press("enter")
        time.sleep(d)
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
