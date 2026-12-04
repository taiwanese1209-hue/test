import { useEffect } from 'react'
import { useGame } from '../store'
import { ScenarioView } from './ScenarioView'

export function QuestionScreen() {
  const { question, index, total, chosen, feedback, choose, next } = useGame()

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [index])

  if (!question) return null
  const isLast = index + 1 >= total

  return (
    <main className="flex flex-1 flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between text-sm font-bold text-teal-700">
        <span>
          第 {index + 1} / {total} 題
        </span>
        <span className="flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2 w-6 rounded-full ${i <= index ? 'bg-teal-600' : 'bg-slate-200'}`} />
          ))}
        </span>
      </div>

      <ScenarioView question={question} redFlags={feedback?.redFlags} isScam={feedback?.isScam ?? true} />

      <h2 className="mt-2 text-xl font-bold">{question.question}</h2>
      <div className="flex flex-col gap-3">
        {question.options.map((o) => {
          const isAnswer = feedback?.answerId === o.id
          const isChosen = chosen === o.id
          let style = 'border-slate-300 bg-white active:bg-slate-100'
          if (feedback && isAnswer) style = 'border-emerald-500 bg-emerald-50'
          else if (feedback && isChosen) style = 'border-red-400 bg-red-50'
          else if (feedback) style = 'border-slate-200 bg-white opacity-60'
          else if (isChosen) style = 'border-teal-600 bg-teal-50'
          return (
            <button
              key={o.id}
              disabled={!!chosen}
              onClick={() => choose(o.id)}
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left text-lg leading-snug transition ${style}`}
            >
              <span className="font-black text-teal-700">{o.id}</span>
              <span className="flex-1">{o.text}</span>
              {feedback && isAnswer && <span>✅</span>}
              {feedback && isChosen && !isAnswer && <span>❌</span>}
            </button>
          )
        })}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-5 ${feedback.correct ? 'bg-emerald-50 text-emerald-950' : 'bg-red-50 text-red-950'}`}
        >
          <p className="text-2xl font-black">{feedback.correct ? '🎉 答對了！' : '😮 差一點！'}</p>
          <p
            className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-bold ${
              feedback.isScam ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {feedback.isScam ? '🚩 這是詐騙' : '✅ 這是正常的情境，不是詐騙'}
          </p>
          {!feedback.correct && <p className="mt-2 font-bold">正確答案是 {feedback.answerId}</p>}
          <p className="mt-3 text-lg leading-relaxed">{feedback.explanation}</p>
          <p className="mt-3 text-sm text-slate-600">
            {feedback.isScam ? '上方情境中的 🚩 是這題的破綻。' : '上方情境中的 ✅ 是讓你可以放心的地方。'}
          </p>
        </div>
      )}

      {feedback && (
        <button
          onClick={next}
          className="mt-2 mb-4 w-full rounded-2xl bg-teal-700 py-4 text-xl font-bold text-white shadow-lg active:scale-95"
        >
          {isLast ? '看結果' : '下一題'}
        </button>
      )}
    </main>
  )
}
