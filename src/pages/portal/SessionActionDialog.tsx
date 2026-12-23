import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'

interface Props {
  label: string
  ariaLabel: string
  title: string
  children: ReactNode
  confirmLabel: string
  disabled: boolean
  onConfirm: () => void
}

export function SessionActionDialog({ label, ariaLabel, title, children, confirmLabel, disabled, onConfirm }: Props) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button type="button" className="btn btn-outline btn-sm" aria-label={ariaLabel} disabled={disabled}>
          {label}
        </button>
      </Dialog.Trigger>
      <Dialog.Overlay className="p-overlay">
        <Dialog.Content className="p-dialog">
          <div className="dialog-header">
            <Dialog.Title asChild><h3 className="dialog-title">{title}</h3></Dialog.Title>
            <Dialog.Description className="dialog-desc">{children}</Dialog.Description>
          </div>
          <div className="dialog-footer wrap-flex">
            <Dialog.Close className="btn btn-ghost">Cancel</Dialog.Close>
            <Dialog.Close className="btn btn-default" disabled={disabled} onClick={onConfirm}>{confirmLabel}</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Root>
  )
}
