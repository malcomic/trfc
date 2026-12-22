import { resolveOfferSchedule } from '../../content/finder/offerSchedule'
import { FIND_COPY } from '../../content/quiz'
import { formatKsh, type CatalogProgram } from '../../content/programs'
import { DEFAULT_COHORT_START } from '../../content/finder/goalWindow'

/** Mockup order summary value for the six December bonuses. */
export const DECEMBER_BONUS_VALUE_KSH = 40491

const inputClass =
  'w-full min-h-12 px-3.5 rounded-[10px] border-[1.5px] border-black/10 bg-white text-night font-barlow text-[16px] outline-none focus:border-cta'

export type FinderPayMethod = 'mpesa' | 'card' | 'airtel'

function cohortStartLong(): string {
  const d = new Date(`${DEFAULT_COHORT_START}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export default function FinderCheckout({
  program,
  name,
  phone,
  email,
  onNameChange,
  onPhoneChange,
  onEmailChange,
  method,
  onMethodChange,
}: {
  program: CatalogProgram
  name: string
  phone: string
  email: string
  onNameChange: (value: string) => void
  onPhoneChange: (value: string) => void
  onEmailChange: (value: string) => void
  method: FinderPayMethod
  onMethodChange: (value: FinderPayMethod) => void
}) {
  const schedule = resolveOfferSchedule(FIND_COPY.offer.schedule)
  const price = Number(program.page.price ?? 0)
  const openCount = schedule.ended ? 0 : schedule.openCount
  const starts =
    program.page.startsLabel?.trim() ||
    `Monday ${cohortStartLong().replace(/^Monday\s+/i, '')}`

  const methods: { id: FinderPayMethod; title: string; sub: string; enabled: boolean }[] = [
    { id: 'mpesa', title: 'M-PESA', sub: 'Pay from your phone, no card needed', enabled: true },
    { id: 'card', title: 'Card', sub: 'Visa or Mastercard — card details stay with Paystack', enabled: true },
    { id: 'airtel', title: 'Airtel Money', sub: 'Pay from your Airtel Money wallet', enabled: true },
  ]

  return (
    <div className="w-full space-y-3.5">
      <div className="rounded-xl bg-black/[0.06] p-3.5 space-y-2">
        <div className="flex justify-between gap-2.5 text-[15px]">
          <span className="font-semibold text-night">
            {program.name}, {program.weekCount} weeks
          </span>
          <span className="font-bold text-night shrink-0">{formatKsh(price)}</span>
        </div>
        <div className="text-[13px] text-fog leading-snug">
          Starts {starts}.
          {openCount > 0
            ? ` Includes all ${openCount} December bonuses, worth ${formatKsh(DECEMBER_BONUS_VALUE_KSH)}.`
            : ''}
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="text-[13px] text-fog">Full name</span>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          autoComplete="name"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[13px] text-fog">Phone number</span>
        <input
          className={inputClass}
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          inputMode="tel"
          autoComplete="tel"
          placeholder="07XX XXX XXX"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[13px] text-fog">Email</span>
        <input
          className={inputClass}
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          type="email"
          autoComplete="email"
          placeholder="you@email.com"
        />
      </label>

      <div className="text-[15px] font-semibold text-night pt-0.5">How would you like to pay?</div>
      <div className="space-y-2">
        {methods.map((m) => {
          const selected = method === m.id
          return (
            <button
              key={m.id}
              type="button"
              disabled={!m.enabled}
              onClick={() => m.enabled && onMethodChange(m.id)}
              className={`w-full flex items-center gap-3 min-h-[58px] px-3.5 rounded-xl box-border border-[1.5px] text-left ${
                selected
                  ? 'border-cta bg-[#fff1c9]'
                  : m.enabled
                    ? 'border-black/10 bg-white'
                    : 'border-black/10 bg-white opacity-55 cursor-not-allowed'
              }`}
            >
              <span
                className={`w-[18px] h-[18px] rounded-full border-2 inline-flex items-center justify-center shrink-0 ${
                  selected ? 'border-cta' : 'border-black/20'
                }`}
                aria-hidden="true"
              >
                {selected && <span className="w-2 h-2 rounded-full bg-cta" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[16px] font-semibold text-night">{m.title}</span>
                <span className="block text-[13px] text-fog">{m.sub}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
