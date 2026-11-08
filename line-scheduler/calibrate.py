"""
校正工具：告訴程式 LINE 電腦版的「搜尋框」和「第一筆搜尋結果」在畫面上的位置。
用法：python calibrate.py

位置是以「LINE 視窗左上角」為基準記錄的，所以之後移動 LINE 視窗沒關係，
但如果改變視窗大小、或切換成全螢幕/最大化，就要重新校正。
"""

import time

from app import load_config, save_config
from line_sender import SendError, _activate_line, _import_gui, line_window_origin


def countdown(pyautogui, cfg, prompt):
    input(f"\n{prompt}\n準備好後按 Enter，然後在 5 秒內把滑鼠移到該位置（不要點擊）… ")
    for i in range(5, 0, -1):
        print(f"  {i}…", end="", flush=True)
        time.sleep(1)
    x, y = pyautogui.position()
    ox, oy = line_window_origin(cfg)
    print(f"  已記錄（相對 LINE 視窗：{x - ox}, {y - oy}）")
    return [x - ox, y - oy]


def main():
    pyautogui, _ = _import_gui()  # 先載入，Windows 高解析度螢幕座標才會一致
    cfg = load_config()
    print("=== LINE 位置校正 ===")
    print("請先打開 LINE 電腦版，切到「聊天」列表，視窗大小調整成你平常使用的樣子。")
    try:
        line_window_origin(cfg)
    except SendError as e:
        print("錯誤：", e)
        return

    pos_search = countdown(
        pyautogui, cfg,
        "【第 1 步】把滑鼠移到聊天列表上方的「搜尋框」上。")

    print("\n請手動在 LINE 的搜尋框輸入你要發送的群組名稱，讓搜尋結果出現（不要點開）。")
    pos_result = countdown(
        pyautogui, cfg,
        "【第 2 步】把滑鼠移到「搜尋結果的第一筆」上（群組名稱那一列）。")

    ans = input("\n【第 3 步，可略過】要校正訊息輸入框嗎？先手動點開任一聊天室。"
                "\n如果之前訊息有貼上但沒送出才需要。輸入 y 校正，直接按 Enter 略過：").strip().lower()
    pos_box = countdown(pyautogui, cfg, "把滑鼠移到聊天室下方的「訊息輸入框」上。") if ans == "y" else None

    cfg = load_config()
    cfg["click_search"] = pos_search
    cfg["click_first_result"] = pos_result
    cfg["click_message_box"] = pos_box
    save_config(cfg)
    print("\n校正完成，已存到 config.json。")
    print("建議接著執行：python diagnose.py 你的測試群組名稱")

    try:
        _activate_line(cfg)
        pyautogui.press("esc")
    except Exception:
        pass


if __name__ == "__main__":
    main()
