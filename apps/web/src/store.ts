import { create } from 'zustand'
import type { AnswerResponse, OptionId, PublicQuestion } from '@game/shared'
import { api } from './api'

type Phase = 'home' | 'loading' | 'question' | 'result' | 'error'

interface GameState {
  phase: Phase
  roundId: string | null
  index: number
  total: number
  question: PublicQuestion | null
  chosen: OptionId | null
  feedback: AnswerResponse | null
  score: number
  /** 載入畫面用：題目預計出現的時間與總等待時間 */
  readyAt: number
  delayMs: number
  error: string | null
  start: () => Promise<void>
  choose: (optionId: OptionId) => Promise<void>
  next: () => Promise<void>
  goHome: () => void
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 每次開新局或回首頁就換一個，讓舊的輪詢自動停止 */
let session = 0

export const useGame = create<GameState>((set, get) => {
  const fail = (err: unknown) =>
    set({ phase: 'error', error: err instanceof Error ? err.message : String(err) })

  async function loadQuestion(mySession: number) {
    const { roundId, index } = get()
    if (!roundId) return
    set({ phase: 'loading', question: null, chosen: null, feedback: null })
    while (mySession === session) {
      const res = await api.nextQuestion(roundId, index)
      if (mySession !== session) return
      if (res.status === 'ready') {
        set({ phase: 'question', question: res.question, total: res.total })
        return
      }
      set({ readyAt: Date.now() + res.waitMs, delayMs: res.delayMs })
      await sleep(Math.min(res.waitMs, 2000))
    }
  }

  return {
    phase: 'home',
    roundId: null,
    index: 0,
    total: 5,
    question: null,
    chosen: null,
    feedback: null,
    score: 0,
    readyAt: 0,
    delayMs: 0,
    error: null,

    async start() {
      const mySession = ++session
      set({ phase: 'loading', readyAt: 0, delayMs: 0, score: 0, index: 0, error: null })
      try {
        const { roundId, total } = await api.createRound()
        if (mySession !== session) return
        set({ roundId, total })
        await loadQuestion(mySession)
      } catch (err) {
        if (mySession === session) fail(err)
      }
    },

    async choose(optionId) {
      const { roundId, index, chosen } = get()
      if (!roundId || chosen) return
      set({ chosen: optionId })
      try {
        const feedback = await api.answer(roundId, index, optionId)
        set({ feedback, score: feedback.score })
      } catch (err) {
        fail(err)
      }
    },

    async next() {
      const { feedback, index } = get()
      if (!feedback) return
      if (feedback.answered >= feedback.total) {
        set({ phase: 'result' })
        return
      }
      set({ index: index + 1 })
      try {
        await loadQuestion(session)
      } catch (err) {
        fail(err)
      }
    },

    goHome() {
      session++
      set({ phase: 'home', roundId: null, question: null, feedback: null, chosen: null })
    },
  }
})
