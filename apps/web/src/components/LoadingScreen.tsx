import { useEffect, useState } from 'react'
import { useGame } from '../store'
import { TIPS } from '../tips'

const STEPS = ['分析常見詐騙手法…', '設計對話情境…', '安排可疑的細節…', '準備選項…', '最後檢查…']

export function LoadingScreen() {
  const { readyAt, delayMs, index, total } = useGame()
  const [now, setNow] = useState(Date.now())
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length))

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200)
    const tipTimer = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 6000)
    return () => {
      clearInterval(t)
      clearInterval(tipTimer)
    }
  }, [])

  const progress = delayMs > 0 ? Math.min(0.99, Math.max(0, 1 - (readyAt - now) / delayMs)) : 0
  const step = STEPS[Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length))]

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-10">
      <p className="text-sm font-bold text-teal-700">
        第 {index + 1} / {total} 題
      </p>
      <div className="relative flex h-28 w-28 items-center justify-center">
        <div className="absolute inset-0 animate-spin rounded-full border-8 border-teal-100 border-t-teal-600" />
        <span className="text-5xl">🤖</span>
      </div>
      <div className="w-full text-center">
        <p className="text-xl font-bold">AI 正在為你設計新的情境</p>
        <p className="mt-1 h-6 text-slate-500">{step}</p>
        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-teal-600 transition-all duration-200" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      <div className="w-full rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
        <p className="text-sm font-bold text-amber-700">💡 防詐小知識</p>
        <p className="mt-2 text-lg leading-relaxed">{TIPS[tip]}</p>
      </div>
    </main>
  )
}
