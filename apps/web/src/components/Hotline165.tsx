import { useEffect } from 'react'
import { useGame } from '../store'

/**
 * 165 反詐騙專線按鈕。全站所有提到 165 的按鈕都用這個元件，
 * 點下去開啟 165 資訊頁，不會直接撥出電話。
 */
export function Hotline165Button({ variant = 'primary' }: { variant?: 'primary' | 'link' }) {
  const openHotline = useGame((s) => s.openHotline)
  if (variant === 'link') {
    return (
      <button onClick={openHotline} className="font-bold underline">
        165 反詐騙專線
      </button>
    )
  }
  return (
    <button
      onClick={openHotline}
      className="mt-4 block w-full rounded-xl bg-red-600 py-3 text-center text-xl font-bold text-white active:scale-95"
    >
      📞 165 反詐騙專線
    </button>
  )
}

/** 165 反詐騙專線資訊頁：只顯示號碼與返回鍵 */
export function HotlinePage() {
  const closeHotline = useGame((s) => s.closeHotline)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-white">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10 text-center">
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          <p className="text-6xl">📞</p>
          <p className="text-xl font-bold text-slate-600">反詐騙諮詢專線</p>
          <p className="text-8xl font-black tracking-wider text-red-600">165</p>
          <div className="w-full rounded-2xl bg-red-50 p-5 text-left text-lg leading-relaxed">
            <p>懷疑自己遇到詐騙、或不確定對方是不是詐騙集團時，請撥打 <b>165</b> 查證。</p>
            <p className="mt-3">正在銀行辦理匯款的話，也可以直接詢問<b>櫃台行員</b>。</p>
          </div>
        </div>
        <button
          onClick={closeHotline}
          className="mt-8 w-full rounded-2xl bg-teal-700 py-4 text-xl font-bold text-white active:scale-95"
        >
          ← 返回
        </button>
      </main>
    </div>
  )
}
