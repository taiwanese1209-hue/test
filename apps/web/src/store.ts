import { create } from 'zustand'
import type { AnswerResponse, OptionId, PublicQuestion } from '@game/shared'
import { api } from './api'

type Phase = 'home' | 'loading' | 'question' | 'result' | 'error'

interface GameState {
  phase: Phase
  roundId: string | null
  index: number
  total: number
  questions: PublicQuestion[]
  question: PublicQuestion | null
  chosen: OptionId | null
  feedback: AnswerResponse | null
  score: number
  /** 載入畫面用：題目預計準備好的時間與總等待時間 */
  readyAt: number
  delayMs: number
  error: string | null
  /** 是否顯示 165 反詐騙專線頁（蓋在目前畫面上，關閉後回到原本的進度） */
  hotlineOpen: boolean
  start: () => Promise<void>
  choose: (optionId: OptionId) => Promise<void>
  next: () => void
  goHome: () => void
  openHotline: () => void
  closeHotline: () => void
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 每次開新局或回首頁就換一個，讓舊的輪詢自動停止 */
let session = 0

export const useGame = create<GameState>((set, get) => ({
  phase: 'home',
  roundId: null,
  index: 0,
  total: 5,
  questions: [],
  question: null,
  chosen: null,
  feedback: null,
  score: 0,
  readyAt: 0,
  delayMs: 0,
  error: null,
  hotlineOpen: false,

  async start() {
    const mySession = ++session
    set({
      phase: 'loading',
      readyAt: 0,
      delayMs: 0,
      score: 0,
      index: 0,
      questions: [],
      question: null,
      chosen: null,
      feedback: null,
      error: null,
    })
    try {
      const { roundId, total } = await api.createRound()
      if (mySession !== session) return
      set({ roundId, total })
      // 只在開局等一次：準備好後一次拿到整局的題目
      while (mySession === session) {
        const res = await api.getQuestions(roundId)
        if (mySession !== session) return
        if (res.status === 'ready') {
          set({ phase: 'question', questions: res.questions, total: res.questions.length, question: res.questions[0] ?? null })
          return
        }
        set({ readyAt: Date.now() + res.waitMs, delayMs: res.delayMs })
        await sleep(Math.min(res.waitMs, 2000))
      }
    } catch (err) {
      if (mySession === session) set({ phase: 'error', error: err instanceof Error ? err.message : String(err) })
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
      set({ phase: 'error', error: err instanceof Error ? err.message : String(err) })
    }
  },

  next() {
    const { feedback, index, questions } = get()
    if (!feedback) return
    if (feedback.answered >= feedback.total) {
      set({ phase: 'result' })
      return
    }
    set({ index: index + 1, question: questions[index + 1] ?? null, chosen: null, feedback: null })
  },

  goHome() {
    session++
    set({ phase: 'home', roundId: null, questions: [], question: null, feedback: null, chosen: null })
  },

  openHotline() {
    if (get().hotlineOpen) return
    // 加一筆瀏覽紀錄，讓手機的「返回」也能關閉這一頁，而不是離開網站
    window.history.pushState({ hotline: true }, '')
    set({ hotlineOpen: true })
  },

  closeHotline() {
    if (!get().hotlineOpen) return
    if (window.history.state?.hotline) window.history.back()
    else set({ hotlineOpen: false })
  },
}))

// 使用者按下瀏覽器或手機的返回時，關閉 165 頁面
window.addEventListener('popstate', () => {
  if (useGame.getState().hotlineOpen) useGame.setState({ hotlineOpen: false })
})
