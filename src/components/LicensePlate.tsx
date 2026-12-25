import { Popover } from '@base-ui/react/popover'
import {
  EU_BAND_EXEMPT_COUNTRIES,
  EU_COUNTRY_CODES,
  PLATE_CODES,
  PLATE_SHAPES,
  PLATE_STYLES,
  SIDE_BAND_COLORS,
  TOP_BANDS,
  getCountryName,
} from '#/lib/countries'
import { useLocale } from '#/lib/dates'

interface LicensePlateProps {
  value: string
  country: string
  size?: 'sm' | 'lg'
}

function starPoints(cx: number, cy: number, outer: number): string {
  const inner = outer * 0.382
  const points: string[] = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    points.push(
      `${(cx + radius * Math.cos(angle)).toFixed(2)},${(
        cy +
        radius * Math.sin(angle)
      ).toFixed(2)}`,
    )
  }
  return points.join(' ')
}

// Twelve upright five-pointed stars placed on a circle, as on the EU flag.
const EU_STARS = Array.from({ length: 12 }, (_, i) => {
  const angle = -Math.PI / 2 + (i * Math.PI) / 6
  return starPoints(50 + 36 * Math.cos(angle), 50 + 36 * Math.sin(angle), 9)
})

const SIZES = {
  sm: {
    box: 'h-[22px] text-[12px]',
    mediumBox: 'h-[28px] text-[14px]',
    bandBox: 'h-[30px]',
    topBand: 8,
    tallBox: 'h-[40px]',
    tallCaption: 'text-[7px]',
    tallValue: 'text-[14px]',
    strip: 16,
    stripPadding: 'px-[2.5px]',
    starClass: 'h-[11px] w-[11px]',
    codeClass: 'text-[7px]',
    textPadding: 'px-1.5',
    tallTextPadding: 'px-3',
  },
  lg: {
    box: 'h-9 text-xl',
    mediumBox: 'h-[46px] text-[22px]',
    bandBox: 'h-[48px]',
    topBand: 12,
    tallBox: 'h-[72px]',
    tallCaption: 'text-[10px]',
    tallValue: 'text-2xl',
    strip: 26,
    stripPadding: 'px-1',
    starClass: 'h-[18px] w-[18px]',
    codeClass: 'text-[8px]',
    textPadding: 'px-2',
    tallTextPadding: 'px-5',
  },
} as const

const TALL_CAPTIONS: Readonly<Record<string, string | undefined>> = {
  US: 'UNITED STATES',
}

/** A registration plate. The large one names its country on hover or tap. */
export default function LicensePlate(props: LicensePlateProps) {
  const locale = useLocale()
  const country = props.country ? getCountryName(props.country, locale) : ''
  if (props.size !== 'lg' || !country)
    return (
      <span className="inline-flex shrink-0" title={country || undefined}>
        <Plate {...props} />
      </span>
    )
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        className="inline-flex cursor-default rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Plate {...props} />
        <span className="sr-only">, {country}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} className="z-50">
          <Popover.Popup
            initialFocus={false}
            className="animate-fade-in rounded border border-border bg-popover px-2.5 py-1 text-sm text-foreground shadow-lg outline-none"
          >
            {country}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Plate({ value, country, size = 'sm' }: LicensePlateProps) {
  const s = SIZES[size]
  const code = country.toUpperCase()
  const bandCode = PLATE_CODES[code] ?? code
  const isEu = EU_COUNTRY_CODES.has(code) && !EU_BAND_EXEMPT_COUNTRIES.has(code)
  const isTall = PLATE_SHAPES[code] === 'tall'
  const isMedium = PLATE_SHAPES[code] === 'medium'
  const caption = isTall ? TALL_CAPTIONS[code] : undefined
  const bandColor = SIDE_BAND_COLORS[code]
  const showBand = isEu || Boolean(bandColor)
  const topBand = TOP_BANDS[code]
  const style = PLATE_STYLES[code]

  return (
    <span
      className={`inline-flex items-stretch overflow-hidden rounded-[3px] border-2 border-plate-frame font-bold uppercase tracking-wider text-plate-ink shadow-sm ${
        topBand ? 'flex-col' : ''
      } ${
        isTall
          ? s.tallBox
          : isMedium
            ? s.mediumBox
            : topBand
              ? s.bandBox
              : s.box
      } ${style?.background ? '' : 'bg-linear-to-b from-plate-paper to-plate-paper-shade'}`}
      style={{
        background: style?.background || undefined,
        color: style?.textColor || undefined,
        boxShadow: style?.innerBorderColor
          ? `inset 0 0 0 2px ${style.innerBorderColor}, 0 1px 2px 0 color-mix(in srgb, var(--plate-ink) 5%, transparent)`
          : undefined,
      }}
    >
      {topBand && (
        <span
          className="flex w-full shrink-0 items-center justify-center"
          style={{ height: s.topBand, backgroundColor: topBand.color }}
        >
          {size === 'lg' && (
            <span
              className={`font-bold leading-none ${s.codeClass}`}
              style={{ color: topBand.textColor || 'var(--plate-band-text)' }}
            >
              {topBand.code}
            </span>
          )}
        </span>
      )}
      {showBand && (
        <span
          className={`flex shrink-0 flex-col items-center justify-center gap-0.5 ${s.stripPadding}`}
          style={{
            width: s.strip,
            backgroundColor: isEu ? 'var(--plate-eu-blue)' : bandColor,
          }}
        >
          {isEu ? (
            <>
              <svg
                viewBox="0 0 100 100"
                aria-hidden="true"
                className={s.starClass}
              >
                {EU_STARS.map((points) => (
                  <polygon
                    key={points}
                    points={points}
                    fill="var(--plate-eu-gold)"
                  />
                ))}
              </svg>
              {size === 'lg' && (
                <span
                  className={`font-bold leading-none text-plate-band-text ${s.codeClass}`}
                >
                  {bandCode}
                </span>
              )}
            </>
          ) : (
            <span
              className={`font-bold leading-none text-plate-band-text ${s.codeClass}`}
            >
              {bandCode}
            </span>
          )}
        </span>
      )}
      {isTall ? (
        <span
          className={`flex flex-col items-center justify-center whitespace-nowrap ${s.tallTextPadding} ${caption ? 'gap-1' : ''}`}
        >
          {caption && (
            <span
              className={`font-semibold leading-none tracking-[0.18em] text-plate-caption ${s.tallCaption}`}
            >
              {caption}
            </span>
          )}
          <span className={`leading-none ${s.tallValue}`}>{value}</span>
        </span>
      ) : (
        <span
          className={`flex items-center whitespace-nowrap ${s.textPadding}`}
        >
          {value}
        </span>
      )}
    </span>
  )
}
