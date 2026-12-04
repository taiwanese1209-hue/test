import { useGame } from './store'
import { HomeScreen } from './components/HomeScreen'
import { LoadingScreen } from './components/LoadingScreen'
import { QuestionScreen } from './components/QuestionScreen'
import { ResultScreen } from './components/ResultScreen'
import { HotlinePage } from './components/Hotline165'

export default function App() {
  const phase = useGame((s) => s.phase)
  const error = useGame((s) => s.error)
  const goHome = useGame((s) => s.goHome)
  const hotlineOpen = useGame((s) => s.hotlineOpen)

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white shadow-sm">
      {phase === 'home' && <HomeScreen />}
      {phase === 'loading' && <LoadingScreen />}
      {phase === 'question' && <QuestionScreen />}
      {phase === 'result' && <ResultScreen />}
      {phase === 'error' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <p className="text-5xl">😵</p>
          <p className="text-lg font-bold">糟糕，出了點問題</p>
          <p className="text-slate-500">{error}</p>
          <button onClick={goHome} className="rounded-xl bg-teal-700 px-6 py-3 text-lg font-bold text-white">
            回到首頁
          </button>
        </div>
      )}
      {hotlineOpen && <HotlinePage />}
    </div>
  )
}
