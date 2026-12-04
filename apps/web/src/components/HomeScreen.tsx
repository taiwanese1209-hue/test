import { useGame } from '../store'
import { Hotline165Button } from './Hotline165'

export function HomeScreen() {
  const start = useGame((s) => s.start)
  return (
    <main className="flex flex-1 flex-col bg-gradient-to-b from-teal-700 to-teal-900 px-6 py-10 text-white">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <p className="text-7xl">🕵️</p>
        <h1 className="text-4xl font-black tracking-wide">識破詐騙大作戰</h1>
        <p className="text-lg leading-relaxed text-teal-50">
          等待叫號的空檔，來挑戰 5 道題目！
          <br />
          看看你能不能識破詐騙集團的套路。
        </p>
        <ul className="w-full space-y-2 rounded-2xl bg-white/10 p-5 text-left text-base">
          <li>📱 模擬真實的訊息、簡訊和來電</li>
          <li>🤖 AI 為你設計情境</li>
          <li>⏱️ 一局約 5 分鐘</li>
        </ul>
      </div>
      <button
        onClick={start}
        className="mt-8 w-full rounded-2xl bg-amber-400 py-5 text-2xl font-black text-teal-950 shadow-lg active:scale-95"
      >
        開始挑戰
      </button>
      <p className="mt-6 text-center text-sm text-teal-100">
        遇到可疑狀況，請撥打 <Hotline165Button variant="link" />
      </p>
    </main>
  )
}
