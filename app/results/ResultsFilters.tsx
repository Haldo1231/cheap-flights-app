'use client'

import { useId, useState } from 'react'
import WeekdayFilterPanel from '../components/WeekdayFilterPanel'
import BudgetPanel from '../components/BudgetPanel'
import ReturnAirportSwitch from '../components/ReturnAirportSwitch'
import { ALL_WEEKDAYS } from '../weekdays'
import { DEFAULT_LEVEL } from '../budgetConfig'
import { levelLabel } from '../lib/budget'
import type { ResultsParams } from './useResultsParams'

const DEFAULT_MIN_NIGHTS = 1
const DEFAULT_MAX_NIGHTS = 14

/** The settings of a results screen that narrow or widen it, and are switched on: what the "Filters · 2" count says. */
export function activeFilters(p: ResultsParams): string[] {
  const on: string[] = []
  const weekdays = p.dateMode === 'month' || p.dateMode === 'range'
  if (p.openJaw) on.push('Different airport back')
  if (weekdays && (p.outDays.length < ALL_WEEKDAYS.length || (!p.oneWay && p.backDays.length < ALL_WEEKDAYS.length))) on.push('Weekdays')
  if (p.dateMode === 'month' && !p.oneWay && (p.minNights !== DEFAULT_MIN_NIGHTS || p.maxNights !== DEFAULT_MAX_NIGHTS))
    on.push(`${p.minNights}–${p.maxNights} nights`)
  if (!p.oneWay && p.budget !== null) on.push(`Max €${p.budget}${p.withinOnly ? ', only within' : ''}`)
  if (!p.oneWay && p.level !== DEFAULT_LEVEL) on.push(`${levelLabel(p.level)} style`)
  return on
}

/** ONE "Filters" button above the results instead of three or four boxes, so the prices come first on a phone. It opens the
 * switch "Fly back to a different airport", the weekday (and nights) filters and the budget with its spending style. Every
 * setting lives in the address (as before), so a shared link keeps them; the button counts what is on ("Filters · 2"). */
export default function ResultsFilters({ p, switchDescription }: { p: ResultsParams; switchDescription?: string }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const on = activeFilters(p)
  const weekdays = p.dateMode === 'month' || p.dateMode === 'range'
  const budget = !p.oneWay
  const jaw = p.openJawAllowed
  if (!weekdays && !budget && !jaw) return null

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className={`btn btn-outline min-h-11 ${on.length > 0 ? 'border-amber' : ''}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          <span>
            Filters
            {on.length > 0 && (
              <>
                {' '}
                · <span className="num">{on.length}</span>
                <span className="sr-only"> on: {on.join(', ')}</span>
              </>
            )}
          </span>
          <span aria-hidden="true" className={`text-slate transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
      </div>

      <div id={panelId} hidden={!open} className="surface mt-3 space-y-6 px-4 py-4 sm:px-5">
        {jaw && <ReturnAirportSwitch on={p.openJaw} onChange={(next) => p.setParams({ openJaw: next ? 'true' : null })} description={switchDescription} />}
        {weekdays && (
          <section aria-label={p.dateMode === 'month' ? 'Weekdays and nights' : 'Weekdays'}>
            <p className="mb-1 text-sm font-semibold text-ink">{p.dateMode === 'month' ? 'Weekdays and nights' : 'Weekdays'}</p>
            <WeekdayFilterPanel
              bare
              showNights={p.dateMode === 'month'}
              outDays={p.outDays}
              backDays={p.backDays}
              oneWay={p.oneWay}
              minNights={p.minNights}
              maxNights={p.maxNights}
              onChangeOutDays={p.setOutDays}
              onChangeBackDays={p.setBackDays}
              onChangeMinNights={(v) => p.setParams({ minNights: v })}
              onChangeMaxNights={(v) => p.setParams({ maxNights: v })}
            />
          </section>
        )}
        {budget && (
          <section aria-label="Budget">
            <p className="mb-2 text-sm font-semibold text-ink">Budget and spending style</p>
            <BudgetPanel bare budget={p.budget} level={p.level} onChange={p.setBudget} withinOnly={p.withinOnly} onWithinOnly={p.setWithinOnly} />
          </section>
        )}
        <button type="button" onClick={() => setOpen(false)} className="btn btn-primary w-full sm:w-auto">
          Show results
        </button>
      </div>
    </div>
  )
}
