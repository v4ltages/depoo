import { useBlocker } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from './ConfirmDialog'

/**
 * Asks before a tab change, link, Back or reload throws away typed text.
 * Moves that keep the same page and tab open are let through.
 */
export default function LeaveGuard({ dirty }: { dirty: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty &&
      !(
        current.pathname === next.pathname &&
        (current.search as { tab?: string }).tab ===
          (next.search as { tab?: string }).tab
      ),
    enableBeforeUnload: () => dirty,
    withResolver: true,
  })
  if (blocker.status !== 'blocked') return null
  return <DiscardDialog onConfirm={blocker.proceed} onCancel={blocker.reset} />
}

export function DiscardDialog({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      title={t('common.confirmTitle')}
      message={t('vehicleForm.leave')}
      confirmLabel={t('vehicleForm.leaveAction')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
