import type { ReactNode } from 'react'

/** Heading of a page or form section; `legend` inside a fieldset. */
export function SectionTitle({
  as: Tag = 'h2',
  icon,
  children,
}: {
  as?: 'h2' | 'legend'
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <Tag className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-foreground [&>svg]:size-4 [&>svg]:text-muted-foreground">
      {icon}
      {children}
    </Tag>
  )
}
