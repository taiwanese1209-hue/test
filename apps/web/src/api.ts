import type {
  AnswerResponse,
  CreateRoundResponse,
  NextQuestionResponse,
  OptionId,
} from '@game/shared'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `連線失敗（${res.status}）`)
  return data as T
}

export const api = {
  createRound: () => request<CreateRoundResponse>('/api/rounds', { method: 'POST' }),
  nextQuestion: (roundId: string, index: number) =>
    request<NextQuestionResponse>(`/api/rounds/${roundId}/questions/${index}`),
  answer: (roundId: string, index: number, optionId: OptionId) =>
    request<AnswerResponse>(`/api/rounds/${roundId}/questions/${index}/answer`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    }),
}
