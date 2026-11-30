import type { Fare } from '../tripTypes'
import { formatNights, nightsBetweenDates } from '../lib/format'
import FlightLeg from './FlightLeg'
import DrillLink from './DrillLink'
import ShareButton from './ShareButton'
import PriceAge from './PriceAge'
import InfoTip from './InfoTip'
import { makeSubId, withSubId, type LinkPage } from '../lib/subId'

type Props = {
  fare: Fare
  isCheapest?: boolean
  /** The words on the cheapest badge, when plain "Cheapest" would claim more than is true (e.g. "Cheapest on your dates"). */
  cheapestLabel?: string
  /** Opens the full trip detail screen. When set, the whole card is a link to it. */
  detailsHref?: string
  /** Called when the card is hovered or focused (lets the page preview its cost). */
  onPreview?: () => void
  /** One-way flight: where "Find a flight back" opens (searches return flights to all home airports). */
  findBackHref?: string
  /** Highlight this card (e.g. it is the one the cost panel is showing). */
  isPreviewed?: boolean
  /** One line with the fare plus the stay, e.g. "≈ €328 with 5 days of stay costs". */
  stayLine?: string | null
  /** Budget line (badge + hint), shown under the stay line when a budget is set. */
  budgetNote?: React.ReactNode
  /** A title shown at the top of the card (e.g. the destination's name). */
  heading?: React.ReactNode
  /** Where a "Share" button sends people (defaults to the trip details). No address, no button. */
  shareHref?: string
  /** Name used in the share sheet, e.g. "Rome". */
  shareTitle?: string
  /** The screen this card is on: becomes the Travelpayouts SubID of its booking links (lib/subId.ts). */
  linkPage?: LinkPage
}

/** One cached fare. A round-trip fare shows BOTH flights; its single price
 * covers them together, which the card says plainly. */
export default function FareCard({ fare, isCheapest = false, cheapestLabel = 'Cheapest', detailsHref, onPreview, isPreviewed = false, stayLine, budgetNote, findBackHref, heading, shareHref, shareTitle, linkPage }: Props) {
  const shareTarget = shareHref ?? detailsHref
  const isRoundTrip = fare.kind === 'round-trip' && fare.inbound
  const nights = fare.inbound ? nightsBetweenDates(fare.outbound.date, fare.inbound.date) : 0
  const bookHref = linkPage ? withSubId(fare.bookingUrl, makeSubId(linkPage, isRoundTrip ? 'rt' : 'ow', fare.outbound.origin)) : fare.bookingUrl
  const returnOnlyHref = fare.inbound && linkPage ? withSubId(fare.inbound.bookingUrl, makeSubId(linkPage, 'ow', fare.inbound.destination)) : fare.inbound?.bookingUrl
  // Nothing about the flights themselves is known: say it once for the whole fare.
  const detailsUnknown = [fare.outbound, fare.inbound].every(
    (leg) => !leg || (!leg.time && !leg.airlineName && !leg.airlineCode)
  )

  // Fine print: what matters is said in a few plain words next to the price age; the details sit under the "i".
  const notes: string[] = []
  if (fare.returnMatchesRequest === false) notes.push('Different return date than you asked for.')
  if (detailsUnknown) notes.push('Airline and times: see the booking site.')
  const details: string[] = []
  if (isRoundTrip) details.push('One price for both flights together, not split per flight.')
  if (fare.gate) details.push(`Price found via ${fare.gate}.`)
  if (detailsUnknown) details.push('The airline and flight times are not in our cached data; the booking site shows them.')
  details.push('Prices are cached, so they can change on the booking site.')

  const body = (
    <div className="px-4 pt-4 pb-2 sm:px-5">
      {heading && <div className="mb-2 text-lg font-semibold text-ink">{heading}</div>}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {isCheapest && (
            <span className="rounded-full bg-amber px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-deep">
              {cheapestLabel}
            </span>
          )}
          <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wide text-slate">
            {isRoundTrip ? `Round trip · ${nights === 0 ? 'same day' : formatNights(nights)}` : 'One way'}
          </span>
        </div>
        <div className="whitespace-nowrap text-right">
          <p className={`font-mono text-3xl font-semibold leading-none tabular-nums text-ink ${isCheapest ? 'underline decoration-amber decoration-[3px] underline-offset-[6px]' : ''}`}>€{fare.price}</p>
          <p className="mt-1.5 text-xs text-slate">{isRoundTrip ? 'both flights' : 'per person'}</p>
        </div>
      </div>

      <div className="mt-2 divide-y divide-line">
        <FlightLeg label="Outbound" leg={fare.outbound} hideMissing={detailsUnknown} />
        {fare.inbound && <FlightLeg label="Return" leg={fare.inbound} hideMissing={detailsUnknown} />}
      </div>

    </div>
  )

  // Outside the card's link: the "i" is a button, and a button inside a link would open the link.
  const fine = (
    <div className="space-y-1 px-4 text-xs text-slate sm:px-5">
      <InfoTip info={details.join(' ')} label="About this price">
        <span className="inline-block first-letter:uppercase">
          <PriceAge seenAt={fare.seenAt} />
        </span>
        {notes.length > 0 && <> · {notes.join(' ')}</>}
      </InfoTip>
      {stayLine && <p className="font-medium text-ink">{stayLine}</p>}
      {budgetNote}
    </div>
  )

  return (
    <li
      onMouseEnter={onPreview}
      onFocus={onPreview}
      className={`relative overflow-hidden rounded-lg border shadow-card transition duration-200 motion-reduce:transition-none ${
        isPreviewed
          ? 'border-amber bg-surface shadow-lift'
          : isCheapest
          ? 'border-amber/70 bg-gradient-to-br from-amber-soft to-surface'
          : 'border-line bg-surface hover:border-ink/25 hover:shadow-lift'
      }`}
    >
      {isCheapest && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-amber" />}
      {detailsHref ? (
        <DrillLink
          href={detailsHref}
          className="block transition-colors hover:bg-paper/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
        >
          {body}
        </DrillLink>
      ) : (
        body
      )}
      {fine}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-4 pt-1 sm:px-5">
        <a
          href={bookHref}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="btn btn-amber"
        >
          {isRoundTrip ? 'Book round trip →' : 'Book on Aviasales →'}
        </a>
        {detailsHref && (
          <DrillLink
            href={detailsHref}
            className="btn btn-outline"
          >
            Trip details →
          </DrillLink>
        )}
        {findBackHref && (
          <DrillLink href={findBackHref} className="btn btn-outline">
            Find a flight back →
          </DrillLink>
        )}
        {shareTarget && (
          <ShareButton
            href={shareTarget}
            title={shareTitle ?? 'this flight'}
            text={`${shareTitle ?? 'Flight'} from €${fare.price}${isRoundTrip ? ' round trip' : ''} — found on cheapflights`}
          />
        )}
        {fare.inbound && (
          <a
            href={returnOnlyHref}
            target="_blank"
            rel="noopener noreferrer sponsored"
            title="Opens a one-way search for just the flight back"
            className="inline-flex min-h-10 items-center rounded-sm text-xs font-medium text-slate underline decoration-line decoration-2 underline-offset-4 hover:text-ink hover:decoration-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Only the flight back →
          </a>
        )}
      </div>
    </li>
  )
}
