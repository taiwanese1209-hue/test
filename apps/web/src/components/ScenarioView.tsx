import type { Message, PublicQuestion, RedFlag } from '@game/shared'

interface Props {
  question: PublicQuestion
  redFlags?: RedFlag[]
}

/** 依題目格式呈現情境：聊天、簡訊或來電逐字稿。答題後傳入 redFlags 會標出破綻。 */
export function ScenarioView({ question, redFlags }: Props) {
  const flagOf = (i: number) => redFlags?.find((f) => f.messageIndex === i)
  return (
    <section>
      <p className="mb-3 rounded-xl bg-slate-100 p-3 text-base leading-relaxed text-slate-700">{question.intro}</p>
      {question.format === 'chat' && <ChatView q={question} flagOf={flagOf} />}
      {question.format === 'sms' && <SmsView q={question} flagOf={flagOf} />}
      {question.format === 'call' && <CallView q={question} flagOf={flagOf} />}
    </section>
  )
}

type ViewProps = { q: PublicQuestion; flagOf: (i: number) => RedFlag | undefined }

function FlagNote({ flag }: { flag?: RedFlag }) {
  if (!flag) return null
  return <p className="mt-1 rounded-lg bg-red-50 px-2 py-1 text-sm font-medium text-red-700">🚩 {flag.reason}</p>
}

function SystemLine({ m, flag }: { m: Message; flag?: RedFlag }) {
  return (
    <div className="my-2 text-center">
      <span className={`inline-block rounded-full bg-black/10 px-3 py-1 text-sm text-slate-700 ${flag ? 'ring-2 ring-red-500' : ''}`}>
        {m.text}
      </span>
      <FlagNote flag={flag} />
    </div>
  )
}

function ChatView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <header className="flex items-center gap-3 bg-emerald-600 px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 font-bold">
          {q.contactName.slice(0, 1)}
        </span>
        <div>
          <p className="font-bold leading-tight">{q.contactName}</p>
          {q.contactDetail && <p className="text-xs text-emerald-50">{q.contactDetail}</p>}
        </div>
      </header>
      <div className="space-y-3 bg-sky-100/70 p-3">
        {q.messages.map((m, i) =>
          m.sender === 'system' ? (
            <SystemLine key={i} m={m} flag={flagOf(i)} />
          ) : (
            <div key={i} className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}>
              <p
                className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-base leading-relaxed shadow-sm ${
                  m.sender === 'me' ? 'rounded-tr-sm bg-lime-300' : 'rounded-tl-sm bg-white'
                } ${flagOf(i) ? 'ring-2 ring-red-500' : ''}`}
              >
                {m.text}
              </p>
              <div className="max-w-[85%]">
                <FlagNote flag={flagOf(i)} />
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function SmsView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <header className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-center">
        <p className="font-bold">{q.contactName}</p>
        {q.contactDetail && <p className="text-xs text-slate-500">{q.contactDetail}</p>}
      </header>
      <div className="space-y-3 p-3">
        {q.messages.map((m, i) =>
          m.sender === 'system' ? (
            <SystemLine key={i} m={m} flag={flagOf(i)} />
          ) : (
            <div key={i} className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}>
              <p
                className={`max-w-[85%] whitespace-pre-wrap break-all rounded-2xl px-3 py-2 text-base leading-relaxed ${
                  m.sender === 'me' ? 'bg-blue-500 text-white' : 'bg-slate-200'
                } ${flagOf(i) ? 'ring-2 ring-red-500' : ''}`}
              >
                {m.text}
              </p>
              <div className="max-w-[85%]">
                <FlagNote flag={flagOf(i)} />
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function CallView({ q, flagOf }: ViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-slate-800 text-white">
      <header className="flex flex-col items-center gap-1 bg-slate-900 px-4 py-5">
        <span className="text-3xl">📞</span>
        <p className="text-lg font-bold">{q.contactName}</p>
        {q.contactDetail && <p className="text-sm text-slate-400">{q.contactDetail}</p>}
        <p className="text-xs text-emerald-400">通話中</p>
      </header>
      <div className="space-y-3 p-4">
        {q.messages.map((m, i) =>
          m.sender === 'system' ? (
            <p key={i} className="text-center text-sm text-slate-400">
              {m.text}
              <FlagNote flag={flagOf(i)} />
            </p>
          ) : (
            <div key={i}>
              <p className={`rounded-xl p-2 text-base leading-relaxed ${flagOf(i) ? 'ring-2 ring-red-400' : ''}`}>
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
