/**
 * Footer for a dialog whose body is a form: a cancel button plus a submit
 * button wired to the body form by id.
 *
 * The `form` attribute is what makes the submit button work across the
 * dialog's portal boundary — standard HTML, no extra plumbing.
 */
import type { ReactNode } from 'react'
import { Button } from '@ui/components/Button'

interface DialogFormFooterProps {
  /** `id` of the `<form>` rendered in the dialog body. */
  formId: string
  submitLabel: ReactNode
  submitDisabled?: boolean
  onCancel: () => void
  cancelLabel?: ReactNode
  cancelDisabled?: boolean
  /** Cancel button style — `secondary` unless the dialog is a light-weight sheet. */
  cancelVariant?: 'secondary' | 'ghost'
}

export function DialogFormFooter({
  formId,
  submitLabel,
  submitDisabled = false,
  onCancel,
  cancelLabel = 'Cancel',
  cancelDisabled = false,
  cancelVariant = 'secondary',
}: DialogFormFooterProps) {
  return (
    <>
      <Button
        variant={cancelVariant}
        size="sm"
        type="button"
        onClick={onCancel}
        disabled={cancelDisabled}
      >
        {cancelLabel}
      </Button>
      <Button
        variant="primary"
        size="sm"
        type="submit"
        form={formId}
        disabled={submitDisabled}
      >
        {submitLabel}
      </Button>
    </>
  )
}
