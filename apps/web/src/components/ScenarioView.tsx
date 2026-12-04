import { createContext, useContext } from 'react'
import type { Message, PublicQuestion, RedFlag } from '@game/shared'

interface Props {
  question: PublicQuestion
  redFlags?: RedFlag[]
  /** 答題後才知道：false 代表正常情境，redFlags 改用綠色 ✅ 標出可以放心的地方 */
  isScam?: boolean
}

/** 標記的語氣：詐騙題用紅色 🚩，正常情境用綠色 ✅ */
const ToneContext = createContext<'scam' | 'legit'>('scam')

type ViewProps = {
  q: PublicQuestion
  /** messageIndex 對應的破綻；-1 代表標題列（名稱、電話、寄件地址、網址） */
  flagOf: (i: number) => RedFlag | undefined
}

/** 依題目格式呈現情境。答題後傳入 redFlags 會標出破綻。 */
export function ScenarioView({ question, redFlags, isScam = true }: Props) {
  const flagOf = (i: number) => redFlags?.find((f) => f.messageIndex === i)
  const View = VIEWS[question.format]
  return (
    <ToneContext.Provider value={isScam ? 'scam' : 'legit'}>
      <section style={{ '--flag': isScam ? '#ef4444' : '#10b981' } as React.CSSProperties}>
        <p className="mb-3 rounded-xl bg-slate-100 p-3 text-base leading-relaxed text-slate-700">{question.intro}</p>
        <View q={question} flagOf={flagOf} />
      </section>
    </ToneContext.Provider>
  )
}

const VIEWS: Record<PublicQuestion['format'], (p: ViewProps) => React.JSX.Element> = {
  chat: ChatView,
  sms: SmsView,
  call: CallView,
  email: EmailView,
  social: SocialView,
  web: WebView,
}

/** 被標記的區塊加上外框；顏色由 CSS 變數 --flag 決定（詐騙紅、正常綠） */
const ring = (flag?: RedFlag, extra = '') => (flag ? `ring-2 ring-[var(--flag)] ${extra}` : '')

function FlagNote({ flag }: { flag?: RedFlag }) {
  const tone = useContext(ToneContext)
  if (!flag) return null
  return tone === 'scam' ? (
    <p className="mt-1 rounded-lg bg-red-50 px-2 py-1 text-left text-sm font-medium text-red-700">🚩 {flag.reason}</p>
  ) : (
    <p className="mt-1 rounded-lg bg-emerald-50 px-2 py-1 text-left text-sm font-medium text-emerald-800">✅ {flag.reason}</p>
  )
}

function SystemLine({ m, flag }: { m: Message; flag?: RedFlag }) {
  return (
    <div className="my-2 text-center">
      <span className={`inline-block rounded-full bg-black/10 px-3 py-1 text-sm text-slate-700 ${ring(flag)}`}>{m.text}</span>
      <FlagNote flag={flag} />
    </div>
  )
}

/** 聊天、簡訊共用的訊息泡泡 */
function Bubbles({ q, flagOf, them, me }: ViewProps & { them: string; me: string }) {
  return (
    <>
      {q.messages.map((m, i) =>
        m.sender === 'system' ? (
          <SystemLine key={i} m={m} flag={flagOf(i)} />
        ) : (
          <div key={i} className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}>
            <p
              className={`max-w-[85%] whitespace-pre-wrap break-all rounded-2xl px-3 py-2 text-base leading-relaxed ${
                m.sender === 'me' ? me : them
              } ${ring(flagOf(i))}`}
            >
              {m.text}
            </p>
            <div className="max-w-[85%]">
              <FlagNote flag={flagOf(i)} />
            </div>
          </div>
        ),
      )}
    </>
  )
}

function ChatView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <header className={`flex items-center gap-3 bg-emerald-600 px-4 py-3 text-white ${ring(flagOf(-1), 'ring-inset')}`}>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 font-bold">{q.contactName.slice(0, 1)}</span>
        <div>
          <p className="font-bold leading-tight">{q.contactName}</p>
          {q.contactDetail && <p className="text-xs text-emerald-50">{q.contactDetail}</p>}
        </div>
      </header>
      {flagOf(-1) && <div className="px-3 pt-2"><FlagNote flag={flagOf(-1)} /></div>}
      <div className="space-y-3 bg-sky-100/70 p-3">
        <Bubbles q={q} flagOf={flagOf} them="rounded-tl-sm bg-white shadow-sm" me="rounded-tr-sm bg-lime-300 shadow-sm" />
      </div>
    </div>
  )
}

function SmsView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <header className={`border-b border-slate-200 bg-slate-50 px-4 py-3 text-center ${ring(flagOf(-1), 'ring-inset')}`}>
        <p className="font-bold">{q.contactName}</p>
        {q.contactDetail && <p className="text-xs text-slate-500">{q.contactDetail}</p>}
      </header>
      {flagOf(-1) && <div className="px-3 pt-2"><FlagNote flag={flagOf(-1)} /></div>}
      <div className="space-y-3 p-3">
        <Bubbles q={q} flagOf={flagOf} them="bg-slate-200" me="bg-blue-500 text-white" />
      </div>
    </div>
  )
}

function CallView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-slate-800 text-white">
      <header className={`flex flex-col items-center gap-1 bg-slate-900 px-4 py-5 ${ring(flagOf(-1), 'ring-inset')}`}>
        <span className="text-3xl">📞</span>
        <p className="text-lg font-bold">{q.contactName}</p>
        {q.contactDetail && <p className="text-sm text-slate-400">{q.contactDetail}</p>}
        <p className="text-xs text-emerald-400">通話中</p>
      </header>
      {flagOf(-1) && <div className="px-4 pt-3"><FlagNote flag={flagOf(-1)} /></div>}
      <div className="space-y-3 p-4">
        {q.messages.map((m, i) =>
          m.sender === 'system' ? (
            <div key={i} className="text-center text-sm text-slate-400">
              {m.text}
              <FlagNote flag={flagOf(i)} />
            </div>
          ) : (
            <div key={i}>
              <p className={`rounded-xl p-2 text-base leading-relaxed ${ring(flagOf(i))}`}>
                <span className={`mr-2 font-bold ${m.sender === 'me' ? 'text-sky-300' : 'text-amber-300'}`}>
                  {m.sender === 'me' ? '你：' : '對方：'}
                </span>
                {m.text}
              </p>
              <FlagNote flag={flagOf(i)} />
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function EmailView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-500">
        <span>✉️</span>
        <span>收件匣</span>
      </div>
      <div className="px-4 pt-4">
        <h3 className="text-lg font-bold leading-snug">{q.title}</h3>
        <div className={`mt-3 flex items-center gap-3 rounded-lg p-1 ${ring(flagOf(-1))}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
            {q.contactName.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <p className="font-bold leading-tight">{q.contactName}</p>
            {q.contactDetail && <p className="break-all text-xs text-slate-500">&lt;{q.contactDetail}&gt;</p>}
            <p className="text-xs text-slate-400">寄給：我</p>
          </div>
        </div>
        <FlagNote flag={flagOf(-1)} />
      </div>
      <div className="space-y-3 p-4">
        {q.messages.map((m, i) => (
          <div key={i}>
            <p
              className={`whitespace-pre-wrap break-all rounded-lg p-1 text-base leading-relaxed ${
                m.sender === 'them' ? '' : 'bg-slate-100 px-2 text-slate-600'
              } ${ring(flagOf(i))}`}
            >
              {m.sender === 'me' ? `你：${m.text}` : m.text}
            </p>
            <FlagNote flag={flagOf(i)} />
          </div>
        ))}
      </div>
    </div>
  )
}

function SocialView({ q, flagOf }: ViewProps) {
  const post = q.messages.map((m, i) => ({ m, i })).filter(({ m }) => m.sender === 'them')
  const comments = q.messages.map((m, i) => ({ m, i })).filter(({ m }) => m.sender !== 'them')
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <header className={`m-2 flex items-center gap-3 rounded-lg p-2 ${ring(flagOf(-1))}`}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 font-bold text-white">
          {q.contactName.slice(0, 1)}
        </span>
        <div>
          <p className="font-bold leading-tight">{q.contactName}</p>
          {q.contactDetail && <p className="text-xs text-slate-500">{q.contactDetail}</p>}
        </div>
      </header>
      {flagOf(-1) && <div className="px-3"><FlagNote flag={flagOf(-1)} /></div>}
      <div className="space-y-2 px-4 pb-3">
        {post.map(({ m, i }) => (
          <div key={i}>
            <p className={`whitespace-pre-wrap break-all rounded-lg p-1 text-base leading-relaxed ${ring(flagOf(i))}`}>{m.text}</p>
            <FlagNote flag={flagOf(i)} />
          </div>
        ))}
      </div>
      <div className="flex justify-around border-y border-slate-200 py-2 text-sm text-slate-500">
        <span>👍 讚</span>
        <span>💬 留言</span>
        <span>↗️ 分享</span>
      </div>
      {comments.length > 0 && (
        <div className="space-y-2 bg-slate-50 p-3">
          {comments.map(({ m, i }) => {
            const [name, ...rest] = m.sender === 'me' ? ['你', m.text] : m.text.split('：')
            const text = rest.length ? rest.join('：') : name
            return (
              <div key={i}>
                <div className={`rounded-2xl bg-white px-3 py-2 shadow-sm ${ring(flagOf(i))}`}>
                  {rest.length > 0 && <p className="text-sm font-bold">{name}</p>}
                  <p className="whitespace-pre-wrap break-all text-base leading-relaxed">{text}</p>
                </div>
                <FlagNote flag={flagOf(i)} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function WebView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white">
      <div className="bg-slate-200 p-2">
        <div className={`flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm ${ring(flagOf(-1))}`}>
          <span>🔒</span>
          <span className="truncate text-slate-700">{q.contactDetail}</span>
        </div>
      </div>
      {flagOf(-1) && <div className="px-3 pt-2"><FlagNote flag={flagOf(-1)} /></div>}
      <div className="border-b border-slate-200 bg-orange-500 px-4 py-3 font-bold text-white">{q.contactName}</div>
      <div className="space-y-3 p-4">
        {q.title && <h3 className="text-xl font-bold">{q.title}</h3>}
        {q.messages.map((m, i) => (
          <div key={i}>
            {m.sender === 'system' ? <WebControl text={m.text} flag={flagOf(i)} /> : (
              <p className={`whitespace-pre-wrap break-all rounded-lg p-1 text-base leading-relaxed ${ring(flagOf(i))}`}>
                {m.text}
              </p>
            )}
            <FlagNote flag={flagOf(i)} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** 網頁上的輸入欄位或按鈕，例如「輸入欄位：信用卡號」「按鈕：確認付款」 */
function WebControl({ text, flag }: { text: string; flag?: RedFlag }) {
  const [kind, ...rest] = text.split('：')
  const label = rest.join('：') || text
  if (kind?.includes('按鈕')) {
    return <div className={`rounded-lg bg-orange-500 py-3 text-center font-bold text-white ${ring(flag, 'ring-offset-2')}`}>{label}</div>
  }
  return (
    <div className={`rounded-lg p-1 ${ring(flag)}`}>
      <p className="mb-1 text-sm text-slate-600">{label}</p>
      <div className="h-10 rounded-md border border-slate-300 bg-slate-50" />
    </div>
  )
}
