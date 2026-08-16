/**
 * copyToClipboard — one place for "copy this value" affordances in the admin.
 *
 * Every copy is user-triggered, so a failure is never acceptable to drop on the
 * floor: the user pastes stale content and blames the app. Callers that already
 * own a richer surface for the outcome (an inline error, a "Copied!" state)
 * should keep using `navigator.clipboard` directly and report there; this helper
 * is for the plain affordances whose only feedback channel is the toast bus.
 *
 * Both real failure modes end in the same place — a toast plus a console entry:
 *   • no Clipboard API (non-secure context, old browser)
 *   • a rejected `writeText` (permission denied, document not focused)
 */
import { getErrorMessage } from '@core/utils/errorMessage'
import { pushToast } from '@ui/components/Toast'

interface CopyToClipboardOptions {
  /** Names the copied value in the failure toast, e.g. "type scale step". */
  label: string
  /** Free-form origin tag for the toast, e.g. "typography-panel". */
  location: string
}

export async function copyToClipboard(
  value: string,
  { label, location }: CopyToClipboardOptions,
): Promise<boolean> {
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
  if (!clipboard?.writeText) {
    console.error(`[${location}] clipboard unavailable; could not copy ${label}`)
    pushToast({
      kind: 'error',
      title: `Could not copy the ${label}`,
      body: 'The clipboard is unavailable in this browser or over plain HTTP.',
      location,
    })
    return false
  }

  try {
    await clipboard.writeText(value)
    return true
  } catch (err) {
    console.error(`[${location}] copying ${label} failed:`, err)
    pushToast({
      kind: 'error',
      title: `Could not copy the ${label}`,
      body: getErrorMessage(err, 'The browser denied access to the clipboard.'),
      location,
    })
    return false
  }
}
