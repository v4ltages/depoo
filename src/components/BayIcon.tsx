/**
 * The Depoo bay: a depot door whose state shows a vehicle's status. It is the
 * same shape as the logo symbol (see docs/DESIGN.md, "Logo").
 *
 * Geometry on a 24-unit square, taken from the logo: frame stroke = 20.3% of
 * the height, three slats inset from the jambs, slat gap = 0.42 × stroke.
 *
 * License: AGPL-3.0, with the additional terms in BRANDING.md.
 */
export type BayState =
  | 'ok' // closed door: in the depot, nothing due
  | 'soon' // a deadline within 30 days: oxide bottom slat (the logo)
  | 'overdue' // a deadline has passed: all three slats oxide
  | 'issue' // an open issue: oxide middle slat
  | 'service' // an issue is being worked on: door half open
  | 'open' // empty bay: no dates set

const S = 4.87 // frame stroke
const G = 2.04 // gap between slats and around them
const H = 3.65 // slat height
const SLAT_X = S + G
const SLAT_W = 24 - 2 * SLAT_X
const slatY = (index: number) => S + G + index * (H + G)

/** Which slats (0 = top) are oxide. One accent colour: shape carries the urgency. */
const oxideSlats: Partial<Record<BayState, number[]>> = {
  soon: [2],
  issue: [1],
  overdue: [0, 1, 2],
}

const slatCount: Record<BayState, number> = {
  ok: 3,
  soon: 3,
  overdue: 3,
  issue: 3,
  service: 1,
  open: 0,
}

export default function BayIcon({
  state = 'ok',
  className = 'size-5',
  title,
}: {
  state?: BayState
  className?: string
  title?: string
}) {
  const slats = slatCount[state]
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 fill-current ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d={`M0 0H24V24H${24 - S}V${S}H${S}V24H0Z`} />
      {Array.from({ length: slats }, (_, index) => (
        <rect
          key={index}
          x={SLAT_X}
          y={slatY(index)}
          width={SLAT_W}
          height={H}
          className={
            oxideSlats[state]?.includes(index) ? 'fill-brand' : undefined
          }
        />
      ))}
    </svg>
  )
}
