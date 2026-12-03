import { useState } from 'react'
import { useGame } from '../store'

function rank(score: number, total: number) {
  if (score === total) return { emoji: '🏆', title: '防詐達人', text: '全部答對！詐騙集團完全騙不了你。' }
  if (score >= total - 2) return { emoji: '🛡️', title: '防詐高手', text: '很不錯！再多留意一些細節就更完美了。' }
  if (score >= 1) return { emoji: '💪', title: '防詐見習生', text: '有些手法很難分辨，多練習幾次就會越來越熟悉。' }
  return { emoji: '📚', title: '需要加強', text: '別擔心，現在學會總比真的被騙好！再挑戰一次吧。' }
}

export function ResultScreen() {
  const { score, total, start, goHome } = useGame()
  const [copied, setCopied] = useState(false)
  const r = rank(score, total)

  async function share() {
    const text = `我在「識破詐騙大作戰」答對了 ${score}/${total} 題，獲得「${r.title}」稱號！你也來挑戰看看：`
    const url = window.location.origin
    if (navigator.share) {
      await navigator.share({ title: '識破詐騙大作戰', text, url }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(`${text}${url}`)
      setCopied(true)
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center gap-6 px-6 py-10 text-center">
      <p className="text-7xl">{r.emoji}</p>
      <div>
        <p className="text-lg text-slate-500">你答對了</p>
        <p className="text-6xl font-black text-teal-700">
          {score}
          <span className="text-3xl text-slate-400"> / {total}</span>
        </p>
      </div>
      <div>
        <p className="text-2xl font-black">{r.title}</p>
        <p className="mt-2 text-lg text-slate-600">{r.text}</p>
      </div>

      <div className="w-full rounded-2xl border-2 border-red-200 bg-red-50 p-5 text-left">
        <p className="font-bold text-red-800">記住三個口訣</p>
        <ul className="mt-2 space-y-1 text-lg">
          <li>① 不聽：不聽信陌生來電、訊息</li>
          <li>② 不信：保證獲利、監管帳戶都是假的</li>
          <li>③ 不轉帳：先查證，再處理</li>
        </ul>
        <a
          href="tel:165"
          className="mt-4 block rounded-xl bg-red-600 py-3 text-center text-xl font-bold text-white active:scale-95"
        >
          📞 撥打 165 反詐騙專線
        </a>
      </div>

      <div className="mt-auto flex w-full flex-col gap-3">
        <button onClick={start} className="w-full rounded-2xl bg-teal-700 py-4 text-xl font-bold text-white active:scale-95">
          再玩一局
        </button>
        <button
          onClick={share}
          className="w-full rounded-2xl border-2 border-teal-700 py-4 text-xl font-bold text-teal-700 active:scale-95"
        >
          {copied ? '已複製連結！' : '分享給家人朋友'}
        </button>
        <button onClick={goHome} className="py-2 text-slate-500 underline">
          回到首頁
        </button>
      </div>
    </main>
  )
}
