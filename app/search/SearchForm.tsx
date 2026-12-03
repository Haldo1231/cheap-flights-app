'use client'

import { useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import AirportPicker from '../components/AirportPicker'
import Flag from '../components/Flag'
import { CloseIcon, PlaneIcon } from '../components/Icons'
import WeekdayFilterPanel from '../components/WeekdayFilterPanel'
import BudgetPanel from '../components/BudgetPanel'
import ReturnAirportSwitch from '../components/ReturnAirportSwitch'
import { DEFAULT_LEVEL, type LevelKey } from '../budgetConfig'
import { budgetParams, parseBudget, parseLevel } from '../lib/budget'
import { AIRPORTS, airportCountryCode } from '../airportsList'
import { HOME_AIRPORTS } from '../homeAirports'
import { ALL_WEEKDAYS, parseDays, serializeDays } from '../weekdays'
import { formatMonth } from '../lib/format'
import { validateSearch, todayString, MAX_NIGHTS, MAX_RANGE_DAYS, type SearchErrors } from '../lib/searchValidation'
import { trackEvent } from '../lib/siteEvents'

const CARD = 'surface mb-5 p-4 sm:p-5'
const INPUT = 'field'

function getNext12Months() {
  const months = []
  const now = new Date()
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return months
}

/** A pill that is really a radio button or checkbox, so keyboard and screen readers just work. */
function Chip({
  type,
  name,
  checked,
  onChange,
  children,
  tone = 'navy',
}: {
  type: 'radio' | 'checkbox'
  name: string
  checked: boolean
  onChange: () => void
  children: React.ReactNode
  tone?: 'navy' | 'amber'
}) {
  return (
    <label className="relative inline-flex">
      <input type={type} name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={`pill min-h-11 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${
          tone === 'navy'
            ? 'border-line bg-surface text-ink hover:border-ink peer-checked:border-ink peer-checked:bg-navy peer-checked:text-white'
            : 'border-line bg-surface text-ink hover:border-ink peer-checked:border-amber peer-checked:bg-amber-soft'
        }`}
      >
        {children}
      </span>
    </label>
  )
}

function Heading({ n, id, children }: { n: number; id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-3 text-base font-semibold">
      <span className="num inline-flex h-6 w-6 items-center justify-center rounded-full bg-navy text-xs text-white">{n}</span>
      {children}
    </h2>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1 text-sm text-danger">
      {message}
    </p>
  )
}

function DateField({
  id,
  label,
  value,
  onChange,
  min,
  error,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  min: string
  error?: string
  hint?: string
}) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1 block text-sm text-slate">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        suppressHydrationWarning
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={INPUT}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

function NumberField({
  id,
  label,
  value,
  onChange,
  min,
  max,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-slate">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
        className={`${INPUT} w-24`}
      />
    </div>
  )
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/

/** A whole number from the address within [min, max], or the fallback. */
function intParam(raw: string | null, fallback: number, min: number, max: number): number {
  const n = raw === null ? NaN : Number(raw)
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback
}

/** What a link to the form already sets (the same keys as /results): the form starts from it, so nothing chosen in the
 * link is lost. Anything missing or malformed falls back to the usual empty form. */
function readPrefill(q: URLSearchParams) {
  const toParam = (q.get('to') || q.get('destination') || '').toUpperCase()
  const anywhere = toParam === 'ANYWHERE' || q.get('anywhere') === 'true'
  const dest = AIRPORTS.find((a) => a.code === toParam)
  const origins = (q.get('origins') || q.get('from') || '')
    .toUpperCase()
    .split(',')
    .filter((c, i, all) => /^[A-Z]{3}$/.test(c) && all.indexOf(c) === i)
  const oneWay = q.get('oneWay') === 'true'
  const mode = q.get('dateMode')
  const day = (key: string) => (DAY.test(q.get(key) ?? '') ? (q.get(key) as string) : '')
  const month = (key: string) => (MONTH.test(q.get(key) ?? '') ? (q.get(key) as string) : '')
  return {
    destinationCode: anywhere ? 'ANYWHERE' : dest?.code ?? '',
    destinationCity: anywhere ? 'Anywhere' : dest?.city ?? '',
    homeOrigins: origins.length > 0 ? HOME_AIRPORTS.filter((c) => origins.includes(c)) : HOME_AIRPORTS,
    extraOrigins: origins
      .filter((c) => !HOME_AIRPORTS.includes(c))
      .map((c) => AIRPORTS.find((a) => a.code === c))
      .filter((a): a is (typeof AIRPORTS)[number] => !!a)
      .map((a) => ({ code: a.code, city: a.city })),
    oneWay,
    openJaw: !oneWay && q.get('openJaw') === 'true',
    dateMode: (mode === 'month' || mode === 'range' ? mode : 'exact') as 'exact' | 'month' | 'range',
    departDate: day('departDate'),
    returnDate: day('returnDate'),
    month: month('month'),
    returnMonth: month('returnMonth'),
    rangeStart: day('rangeStart'),
    rangeEnd: day('rangeEnd'),
    minDays: intParam(q.get('minDays'), 2, 1, MAX_RANGE_DAYS),
    maxDays: intParam(q.get('maxDays'), 8, 1, MAX_RANGE_DAYS),
    outDays: parseDays(q.get('outDays')),
    backDays: parseDays(q.get('backDays')),
    minNights: intParam(q.get('minNights'), 1, 1, MAX_NIGHTS),
    maxNights: intParam(q.get('maxNights'), 14, 1, MAX_NIGHTS),
    budget: oneWay ? null : parseBudget(q.get('budget')),
    level: oneWay ? DEFAULT_LEVEL : parseLevel(q.get('level')),
  }
}

export default function SearchForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  // Read once: the form owns its state after the first render.
  const [prefill] = useState(() => readPrefill(new URLSearchParams(searchParams.toString())))

  const [selectedAirports, setSelectedAirports] = useState<string[]>(prefill.homeOrigins)
  const [extraOrigins, setExtraOrigins] = useState<{ code: string; city: string }[]>(prefill.extraOrigins)

  const [destinationCode, setDestinationCode] = useState(prefill.destinationCode)
  const [destinationCity, setDestinationCity] = useState(prefill.destinationCity)

  const [oneWay, setOneWay] = useState(prefill.oneWay)
  // Off by default (the normal round trips are what most people want first); the switch turns on trips that come back
  // to a different one of the home airports.
  const [openJaw, setOpenJaw] = useState(prefill.openJaw)
  const [dateMode, setDateMode] = useState<'exact' | 'month' | 'range'>(prefill.dateMode)

  const [departDate, setDepartDate] = useState(prefill.departDate)
  const [returnDate, setReturnDate] = useState(prefill.returnDate)
  const [month, setMonth] = useState(prefill.month)
  const [returnMonth, setReturnMonth] = useState(prefill.returnMonth)
  const [rangeStart, setRangeStart] = useState(prefill.rangeStart)
  const [rangeEnd, setRangeEnd] = useState(prefill.rangeEnd)
  const [minDays, setMinDays] = useState(prefill.minDays)
  const [maxDays, setMaxDays] = useState(prefill.maxDays)

  const [outDays, setOutDays] = useState<number[]>(prefill.outDays)
  const [backDays, setBackDays] = useState<number[]>(prefill.backDays)
  const [minNights, setMinNights] = useState(prefill.minNights)
  const [maxNights, setMaxNights] = useState(prefill.maxNights)

  const [budget, setBudget] = useState<number | null>(prefill.budget)
  const [level, setLevel] = useState<LevelKey>(prefill.level)

  // "More options" (different airport back, weekdays, budget, spending style): folded away so a first-time visitor sees
  // only From, To and Dates; open from the start when the link already sets one of them, so nothing set is hidden.
  const [moreOpen, setMoreOpen] = useState(
    () =>
      prefill.openJaw ||
      prefill.budget !== null ||
      prefill.level !== DEFAULT_LEVEL ||
      prefill.outDays.length < ALL_WEEKDAYS.length ||
      prefill.backDays.length < ALL_WEEKDAYS.length ||
      (prefill.dateMode === 'month' && (prefill.minNights !== 1 || prefill.maxNights !== 14))
  )

  const [errors, setErrors] = useState<SearchErrors>({})
  const summaryRef = useRef<HTMLDivElement>(null)

  const today = todayString()
  const months = getNext12Months()
  const isAnywhere = destinationCode === 'ANYWHERE'
  const errorList = Object.values(errors)

  const moreSet = [
    !oneWay && openJaw && !(isAnywhere && dateMode === 'month') ? 'different airport back' : null,
    dateMode !== 'exact' && (outDays.length < ALL_WEEKDAYS.length || (!oneWay && backDays.length < ALL_WEEKDAYS.length)) ? 'weekdays' : null,
    !oneWay && budget !== null ? `budget €${budget}` : null,
    !oneWay && level !== DEFAULT_LEVEL ? 'spending style' : null,
  ].filter(Boolean)
  const moreSummary = moreSet.length > 0 ? moreSet.join(', ') : 'Return airport, weekdays, budget'

  function toggleAirport(code: string) {
    setSelectedAirports((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  function addExtraOrigin(code: string, city: string) {
    if (extraOrigins.find((o) => o.code === code) || selectedAirports.includes(code)) return
    setExtraOrigins((prev) => [...prev, { code, city }])
  }

  function chooseMonth(value: string) {
    setMonth(value)
    // Most trips return in the same month: start there, the traveller can change it.
    setReturnMonth((prev) => (!prev || prev < value ? value : prev))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const allOrigins = [...selectedAirports, ...extraOrigins.map((o) => o.code)]

    const found = validateSearch({
      origins: allOrigins,
      destination: destinationCode,
      oneWay,
      dateMode,
      departDate,
      returnDate,
      month,
      returnMonth,
      rangeStart,
      rangeEnd,
      minDays,
      maxDays,
      outDays,
      backDays,
      minNights,
      maxNights,
      today,
    })
    setErrors(found)
    if (found.outDays || found.backDays || found.nights) setMoreOpen(true)
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => {
        summaryRef.current?.focus()
        summaryRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
      return
    }

    // Back to a different airport: every round trip search except Anywhere over a whole month (that one only looks at
    // same-airport round trips; the way to another airport there is the button on a picked trip).
    const useOpenJaw = !oneWay && !(isAnywhere && dateMode === 'month') && openJaw

    const params = new URLSearchParams({
      origins: allOrigins.join(','),
      oneWay: String(oneWay),
      dateMode,
      openJaw: String(useOpenJaw),
    })
    if (isAnywhere) params.set('anywhere', 'true')
    else params.set('destination', destinationCode)

    if (dateMode === 'exact') {
      params.set('departDate', departDate)
      if (!oneWay && returnDate) params.set('returnDate', returnDate)
    } else if (dateMode === 'month') {
      params.set('month', month)
      if (!oneWay) params.set('returnMonth', returnMonth || month)
      // Weekday limits are only written when the person chose some; no limit = any day.
      if (outDays.length < ALL_WEEKDAYS.length) params.set('outDays', serializeDays(outDays))
      if (!oneWay) {
        if (backDays.length < ALL_WEEKDAYS.length) params.set('backDays', serializeDays(backDays))
        params.set('minNights', String(minNights))
        params.set('maxNights', String(maxNights))
      }
    } else {
      params.set('rangeStart', rangeStart)
      params.set('rangeEnd', rangeEnd)
      params.set('minDays', String(minDays))
      params.set('maxDays', String(maxDays))
      // Same weekday limits as Whole Month: only written when the person chose some.
      if (outDays.length < ALL_WEEKDAYS.length) params.set('outDays', serializeDays(outDays))
      if (!oneWay && backDays.length < ALL_WEEKDAYS.length) params.set('backDays', serializeDays(backDays))
    }

    // Budget (optional): only written when set, and the spending style only when it is not the usual one.
    if (!oneWay) for (const [key, value] of Object.entries(budgetParams(budget, level))) if (value !== null) params.set(key, value)

    trackEvent({ name: 'search', mode: dateMode, trip: oneWay ? 'ow' : 'rt', anywhere: isAnywhere })
    router.push(`/results?${params.toString()}`)
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-8 sm:px-6">
      {errorList.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="mb-5 rounded-sm border border-danger-line bg-danger-bg p-4 text-sm text-ink"
        >
          <p className="mb-1 font-semibold">
            {errorList.length === 1 ? 'One thing to fix before searching:' : `${errorList.length} things to fix before searching:`}
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {errorList.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <section className={CARD} aria-labelledby="h-from">
          <Heading n={1} id="h-from">
            Flying from
          </Heading>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Home airports">
            {HOME_AIRPORTS.map((code) => {
              const a = AIRPORTS.find((x) => x.code === code)
              return (
                <Chip key={code} type="checkbox" name="origin" checked={selectedAirports.includes(code)} onChange={() => toggleAirport(code)}>
                  <Flag code={a?.countryCode} size="xs" className="mr-2" eager />
                  <span className="num">{code}</span>
                  <span className="ml-2">{a?.city}</span>
                </Chip>
              )
            })}
            {extraOrigins.map((o) => (
              <button
                key={o.code}
                type="button"
                onClick={() => setExtraOrigins((prev) => prev.filter((x) => x.code !== o.code))}
                aria-label={`Remove ${o.city}`}
                className="pill min-h-11 border-amber bg-amber-soft text-ink hover:bg-amber-soft-hover"
              >
                <Flag code={airportCountryCode(o.code)} size="xs" className="mr-2" eager />
                <span className="num">{o.code}</span>
                <span className="ml-2">{o.city}</span>
                <CloseIcon className="ml-2 h-3.5 w-3.5" />
              </button>
            ))}
          </div>
          <AirportPicker label="Add another airport to fly from" placeholder="Add another airport, e.g. Barcelona" onSelect={addExtraOrigin} />
          <FieldError id="origins-error" message={errors.origins} />
        </section>

        <section className={CARD} aria-labelledby="h-to">
          <Heading n={2} id="h-to">
            Flying to
          </Heading>
          {destinationCode ? (
            <button
              type="button"
              onClick={() => {
                setDestinationCode('')
                setDestinationCity('')
              }}
              className="pill min-h-11 border-amber bg-amber-soft text-ink hover:bg-amber-soft-hover"
            >
              {/* No aria-label on purpose: the name is the words on screen (so it can never leave one out,
                  like the airport code), then the hidden words say what the button does. */}
              {isAnywhere ? (
                <>
                  <PlaneIcon className="h-4 w-4 text-amber-ink" />
                  <span className="ml-2">Anywhere</span>
                </>
              ) : (
                <>
                  <Flag code={airportCountryCode(destinationCode)} size="xs" className="mr-2" eager />
                  <span className="num">{destinationCode}</span>
                  <span className="ml-2">{destinationCity}</span>
                </>
              )}
              <CloseIcon className="ml-2 h-3.5 w-3.5" />
              <span className="sr-only">, change destination</span>
            </button>
          ) : (
            <AirportPicker
              label="Destination"
              placeholder="Type a city, e.g. Rome"
              onSelect={(code, city) => {
                setDestinationCode(code)
                setDestinationCity(city)
              }}
              onSelectAnywhere={() => {
                setDestinationCode('ANYWHERE')
                setDestinationCity('Anywhere')
              }}
            />
          )}
          {isAnywhere && (
            <p className="mt-2 text-sm text-slate">
              Searches every destination we have cached flight data for, grouped by country, cheapest first.
            </p>
          )}
          <FieldError id="destination-error" message={errors.destination} />
        </section>

        <section className={CARD} aria-labelledby="h-dates">
          <Heading n={3} id="h-dates">
            Dates
          </Heading>
          <div className="mb-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Trip type">
            <Chip type="radio" name="trip" checked={!oneWay} onChange={() => setOneWay(false)}>
              Round trip
            </Chip>
            <Chip
              type="radio"
              name="trip"
              checked={oneWay}
              onChange={() => {
                setOneWay(true)
                setOpenJaw(false)
                // A budget only applies to a trip with a return: clear it so it cannot silently filter a one-way search.
                setBudget(null)
                setLevel(DEFAULT_LEVEL)
              }}
            >
              One way
            </Chip>
          </div>
          <div className="mb-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Date mode">
            <Chip type="radio" name="mode" checked={dateMode === 'exact'} onChange={() => setDateMode('exact')}>
              Exact dates
            </Chip>
            <Chip type="radio" name="mode" checked={dateMode === 'month'} onChange={() => setDateMode('month')}>
              Whole month
            </Chip>
            <Chip type="radio" name="mode" checked={dateMode === 'range'} onChange={() => setDateMode('range')}>
              Date range
            </Chip>
          </div>

          {dateMode === 'exact' && (
            <div className="flex flex-col gap-3 sm:flex-row">
              <DateField id="departDate" label="Departure" value={departDate} onChange={setDepartDate} min={today} error={errors.departDate} />
              {!oneWay && (
                <DateField
                  id="returnDate"
                  label="Return (optional)"
                  value={returnDate}
                  onChange={setReturnDate}
                  min={departDate || today}
                  error={errors.returnDate}
                  hint="Leave empty to see every return date."
                />
              )}
            </div>
          )}

          {dateMode === 'month' && (
            <div>
              <div role="radiogroup" aria-label={oneWay ? 'Month' : 'Departure month'} className="mb-1">
                <p className="mb-2 text-sm text-slate">{oneWay ? 'Month' : 'Departure month'}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {months.map((m) => (
                    <Chip key={m} type="radio" name="month" checked={month === m} onChange={() => chooseMonth(m)}>
                      {formatMonth(m)}
                    </Chip>
                  ))}
                </div>
              </div>
              <FieldError id="month-error" message={errors.month} />

              {!oneWay && (
                <div role="radiogroup" aria-label="Return month" className="mt-4">
                  <p className="mb-2 text-sm text-slate">Return month</p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {months.map((m) => (
                      <Chip key={m} type="radio" name="returnMonth" checked={returnMonth === m} onChange={() => setReturnMonth(m)}>
                        {formatMonth(m)}
                      </Chip>
                    ))}
                  </div>
                  <FieldError id="returnMonth-error" message={errors.returnMonth} />
                </div>
              )}

            </div>
          )}

          {dateMode === 'range' && (
            <div>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row">
                <DateField id="rangeStart" label="Leave from" value={rangeStart} onChange={setRangeStart} min={today} error={errors.rangeStart} />
                <DateField id="rangeEnd" label="Leave until" value={rangeEnd} onChange={setRangeEnd} min={rangeStart || today} error={errors.rangeEnd} />
              </div>
              {!oneWay && (
                <div className="flex flex-wrap items-end gap-3">
                  <NumberField id="minDays" label="Min days away" value={minDays} onChange={setMinDays} min={1} max={MAX_RANGE_DAYS} />
                  <NumberField id="maxDays" label="Max days away" value={maxDays} onChange={setMaxDays} min={1} max={MAX_RANGE_DAYS} />
                </div>
              )}
              <FieldError id="days-error" message={errors.days} />
              <p className="mt-3 text-xs text-slate">
                Experimental — fewer cached results may be available than the other two modes.
              </p>
            </div>
          )}
        </section>

        <section className="surface mb-5" aria-labelledby="h-more">
          <h2 id="h-more" className="text-base font-semibold">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="more-options"
              onClick={() => setMoreOpen((v) => !v)}
              className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left sm:px-5"
            >
              <span className="min-w-0">
                More options
                <span className="ml-2 text-sm font-normal text-slate">{moreSummary}</span>
              </span>
              <span aria-hidden="true" className={`shrink-0 text-slate transition-transform motion-reduce:transition-none ${moreOpen ? 'rotate-180' : ''}`}>
                ▾
              </span>
            </button>
          </h2>
          <div id="more-options" hidden={!moreOpen} className="space-y-6 border-t border-line px-4 pb-5 pt-4 sm:px-5">
            {!oneWay && !(isAnywhere && dateMode === 'month') && (
              <ReturnAirportSwitch
                on={openJaw}
                onChange={setOpenJaw}
                description={
                  dateMode === 'month'
                    ? 'In the return calendar, show the cheapest flight back to any of BTS, VIE, BUD, KSC or PRG for every day (two one-way tickets), with the price difference.'
                    : isAnywhere
                    ? 'Also look at trips that come back to another of BTS, VIE, BUD, KSC or PRG (two one-way tickets). Each country and city shows its cheaper trip, round trip or not, and says which it is. These trips load after the round trips.'
                    : 'Keep the normal round-trip price, and add a line with the cheapest trip that comes back to another of BTS, VIE, BUD, KSC or PRG (two one-way tickets).'
                }
              />
            )}
            {!oneWay && isAnywhere && dateMode === 'month' && (
              <p className="text-sm text-slate">
                Anywhere with a whole month looks at round trips from the same airport. Once you pick a trip, a button lets you fly back to a different airport.
              </p>
            )}

            {dateMode === 'exact' && (
              <div>
                <p className="mb-1 font-semibold">Weekdays</p>
                <p className="text-sm text-slate">With exact dates you already picked the days. Weekday filters work with Whole month and Date range.</p>
              </div>
            )}
            {dateMode === 'month' && (
              <div>
                <p className="mb-1 font-semibold">Weekdays and nights</p>
                <p className="mb-1 text-sm text-slate">Optional: only look at certain weekdays.</p>
                <WeekdayFilterPanel
                  outDays={outDays}
                  backDays={backDays}
                  oneWay={oneWay}
                  minNights={minNights}
                  maxNights={maxNights}
                  onChangeOutDays={setOutDays}
                  onChangeBackDays={setBackDays}
                  onChangeMinNights={(v) => setMinNights(v === '' ? NaN : Number(v))}
                  onChangeMaxNights={(v) => setMaxNights(v === '' ? NaN : Number(v))}
                />
                <FieldError id="outDays-error" message={errors.outDays} />
                <FieldError id="backDays-error" message={errors.backDays} />
                <FieldError id="nights-error" message={errors.nights} />
                <p className="mt-1 text-xs text-slate">Nights can be 1 to {MAX_NIGHTS}.</p>
              </div>
            )}
            {dateMode === 'range' && (
              <div>
                <p className="mb-1 font-semibold">Weekdays</p>
                <p className="mb-1 text-sm text-slate">Optional: only fly on certain weekdays.</p>
                <WeekdayFilterPanel
                  bare
                  showNights={false}
                  outDays={outDays}
                  backDays={backDays}
                  oneWay={oneWay}
                  minNights={minNights}
                  maxNights={maxNights}
                  onChangeOutDays={setOutDays}
                  onChangeBackDays={setBackDays}
                  onChangeMinNights={() => {}}
                  onChangeMaxNights={() => {}}
                />
                <FieldError id="range-outDays-error" message={errors.outDays} />
                <FieldError id="range-backDays-error" message={errors.backDays} />
              </div>
            )}

            {!oneWay && (
              <div>
                <p className="mb-3 font-semibold">
                  Budget and spending style <span className="text-sm font-normal text-slate">(optional)</span>
                </p>
            <BudgetPanel
              bare
              delay={0}
              budget={budget}
              level={level}
              onChange={(nextBudget, nextLevel) => {
                setBudget(nextBudget)
                setLevel(nextLevel)
              }}
            />
            <p className="mt-3 text-xs text-slate">
              With a budget, results show an estimated total (flight plus what you spend there) and which trips fit. Flight prices are
              cached; the rest are estimates.
            </p>
              </div>
            )}
          </div>
        </section>

        {/* On phones the main button stays at the bottom of the screen while you scroll the form. */}
        <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-paper/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <button type="submit" className="btn btn-amber btn-lg w-full sm:w-auto">
            Search flights
          </button>
        </div>
      </form>
    </div>
  )
}
