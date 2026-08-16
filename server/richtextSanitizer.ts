/**
 * Server-side DOMPurify runtime, backed by a happy-dom window.
 *
 * `dompurify` is pinned to an exact version in package.json for this reason:
 * with happy-dom (tested up to 20.11.2), releases from 3.4.8 onward strip every
 * allowed tag AND leave `<script>` blocks intact — sanitization silently stops
 * working instead of failing loudly. Before bumping the pin, verify
 * `src/__tests__/core/sanitize.test.ts` still passes against the new version.
 */
import DOMPurify from 'dompurify'
import { GlobalWindow } from 'happy-dom'
import {
  configureRichtextSanitizer,
  type DOMPurifyRuntime,
} from '@core/sanitize'

type DOMPurifyFactory = (window: Window) => DOMPurifyRuntime

let installed = false
const serverSanitizerState: { window: GlobalWindow | null } = { window: null }

export function installServerRichtextSanitizer(): void {
  if (installed) return

  serverSanitizerState.window = new GlobalWindow({ url: 'http://localhost/' })
  const createDOMPurify = DOMPurify as unknown as DOMPurifyFactory
  const purifier = createDOMPurify(serverSanitizerState.window as unknown as Window)
  configureRichtextSanitizer(purifier)
  installed = true
}

installServerRichtextSanitizer()
