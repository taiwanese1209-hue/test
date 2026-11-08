"""
診斷工具：一步一步、放慢速度操作 LINE，並在終端機顯示正在做哪一步。
最後只把測試訊息「貼上」，**不會按 Enter 送出**，可以安全地看它有沒有打開正確的群組。

用法：python diagnose.py 群組名稱
"""

import sys

from app import load_config
from line_sender import SendError, is_calibrated, send_message


def main():
    if len(sys.argv) < 2:
        print('用法：python diagnose.py 群組名稱    （名稱有空格請加引號，例如 "家族 群組"）')
        return
    group = " ".join(sys.argv[1:])
    cfg = load_config()
    print(f"目標群組：「{group}」")
    print("模式：" + ("使用校正過的點擊位置" if is_calibrated(cfg) else "使用鍵盤快捷鍵（尚未校正）"))
    print("接下來每一步會停 3 秒，請看著 LINE 畫面，不要動滑鼠鍵盤。")
    input("準備好按 Enter 開始… ")
    try:
        send_message(group, "（排程器診斷測試，不會送出，請手動刪除）", cfg,
                     step_pause=3, final_enter=False, log=lambda m: print("  →", m))
    except SendError as e:
        print("失敗：", e)
        return
    print("\n完成。請檢查：")
    print("  1. LINE 打開的是不是「" + group + "」？")
    print("  2. 測試文字是不是出現在它的輸入框裡（沒有送出）？")
    print("都正確的話，就可以關掉測試模式正式使用。請記得手動刪掉輸入框裡的測試文字。")
    print("不正確的話，請告訴我卡在第幾步，或重新執行 python calibrate.py。")


if __name__ == "__main__":
    main()
