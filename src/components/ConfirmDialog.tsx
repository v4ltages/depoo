import { AlertDialog } from '@base-ui/react/alert-dialog'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { Button } from './ui/button'
import { backdropClass, popupClass, viewportClass } from './ui/dialog'

interface ConfirmDialogProps {
  title: string
  message: string
  onConfirm: () => void
  onCancel: () => void
  confirmLabel?: string
  destructive?: boolean
}

export default function ConfirmDialog({
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel,
  destructive = true,
}: ConfirmDialogProps) {
  const { t } = useTranslation()

  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={backdropClass} />
        <AlertDialog.Viewport className={viewportClass}>
          <AlertDialog.Popup className={cn(popupClass, 'max-w-sm p-5')}>
            <AlertDialog.Title className="text-lg">{title}</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 max-h-[50vh] overflow-y-auto text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
              {message}
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={onCancel}>
                {t('common.cancel')}
              </Button>
              <Button
                variant={destructive ? 'destructive' : 'default'}
                onClick={onConfirm}
              >
                {confirmLabel ?? t('common.delete')}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
