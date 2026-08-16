import { parseValue } from '@core/utils/typeboxHelpers'
import {
  SiteBundleSchema,
  type BundleImportSelection,
  type SiteBundle,
  type TableSelection,
} from './bundleSchema'

interface BundleSelectionSource {
  site?: unknown
  tables: SiteBundle['tables']
  rows: SiteBundle['rows']
  media?: Array<{ id: string }>
  mediaFolders?: readonly unknown[]
  redirects?: SiteBundle['redirects']
}

export function makeFullBundleImportSelection(bundle: BundleSelectionSource): BundleImportSelection {
  return {
    includeSite: bundle.site !== undefined,
    tables: bundle.tables.map((table) => ({ tableId: table.id })),
    includeMedia: (bundle.media?.length ?? 0) > 0,
    includeMediaFolders: (bundle.mediaFolders?.length ?? 0) > 0,
    includeRedirects: (bundle.redirects?.length ?? 0) > 0,
  }
}

export function isFullBundleImportSelection(
  bundle: BundleSelectionSource,
  selection: BundleImportSelection,
): boolean {
  const full = makeFullBundleImportSelection(bundle)
  return (
    selection.includeSite === full.includeSite &&
    selection.includeMedia === full.includeMedia &&
    selection.mediaIds === undefined &&
    selection.includeMediaFolders === full.includeMediaFolders &&
    selection.includeRedirects === full.includeRedirects &&
    selection.rowSlugOverrides === undefined &&
    selection.tables.length === full.tables.length &&
    selection.tables.every((entry) => entry.rowIds === undefined && full.tables.some((table) => table.tableId === entry.tableId))
  )
}

/**
 * A bundle document a selection can be applied to: the embedded-byte
 * `SiteBundle` and the ZIP archive manifest share every field the selection
 * touches, so both ride `selectBundleDocument`.
 */
export interface SelectableBundleDocument {
  schemaVersion: number
  exportedAt: string
  sourceSiteName?: string
  site?: unknown
  tables: readonly { id: string }[]
  rows: readonly SelectableBundleRow[]
  media?: readonly { id: string }[]
  mediaFolders?: readonly unknown[]
  redirects?: readonly { targetRowId: string }[]
}

interface SelectableBundleRow {
  id: string
  tableId: string
  slug: string
  cells: Record<string, unknown>
}

/**
 * Trim a bundle document down to what the selection includes: selected tables,
 * their selected rows (with slug overrides applied), selected media, and the
 * redirects whose target row survived.
 *
 * The result is unvalidated on purpose — the two bundle documents carry
 * different media element schemas, so each caller parses the result with its
 * own schema.
 */
export function selectBundleDocument(
  document: SelectableBundleDocument,
  selection: BundleImportSelection,
): unknown {
  const tablesById = new Map(selection.tables.map((entry) => [entry.tableId, entry]))
  const slugOverrides = rowSlugOverrideMap(selection)
  const tables = document.tables.filter((table) => tablesById.has(table.id))
  const rows = document.rows
    .filter((row) => rowSelected(row, tablesById.get(row.tableId)))
    .map((row) => applyRowSlugOverride(row, slugOverrides.get(rowOverrideKey(row.tableId, row.id))))
  const selectedRowIds = new Set(rows.map((row) => row.id))
  const media = filterMedia(document.media, selection)
  const redirects = selection.includeRedirects && document.redirects
    ? document.redirects.filter((redirect) => selectedRowIds.has(redirect.targetRowId))
    : undefined

  return {
    schemaVersion: document.schemaVersion,
    exportedAt: document.exportedAt,
    ...(document.sourceSiteName !== undefined ? { sourceSiteName: document.sourceSiteName } : {}),
    ...(selection.includeSite && document.site ? { site: document.site } : {}),
    tables,
    rows,
    ...(media ? { media } : {}),
    ...(selection.includeMediaFolders && document.mediaFolders ? { mediaFolders: document.mediaFolders } : {}),
    ...(redirects ? { redirects } : {}),
  }
}

export function filterSiteBundleForImportSelection(
  bundle: SiteBundle,
  selection: BundleImportSelection,
): SiteBundle {
  return parseValue(SiteBundleSchema, selectBundleDocument(bundle, selection))
}

function rowSlugOverrideMap(selection: BundleImportSelection): Map<string, string> {
  return new Map((selection.rowSlugOverrides ?? []).map((override) => [
    rowOverrideKey(override.tableId, override.rowId),
    override.slug,
  ]))
}

function rowOverrideKey(tableId: string, rowId: string): string {
  return `${tableId}:${rowId}`
}

function applyRowSlugOverride<TRow extends SelectableBundleRow>(
  row: TRow,
  slug: string | undefined,
): TRow {
  if (!slug) return row
  return {
    ...row,
    slug,
    cells: typeof row.cells.slug === 'string'
      ? { ...row.cells, slug }
      : row.cells,
  }
}

function rowSelected(
  row: SelectableBundleRow,
  tableSelection: TableSelection | undefined,
): boolean {
  if (!tableSelection) return false
  if (tableSelection.rowIds === undefined) return true
  return tableSelection.rowIds.includes(row.id)
}

function filterMedia<TAsset extends { id: string }>(
  media: readonly TAsset[] | undefined,
  selection: BundleImportSelection,
): readonly TAsset[] | undefined {
  if (!selection.includeMedia || !media) return undefined
  if (selection.mediaIds === undefined) return media
  const selectedIds = new Set(selection.mediaIds)
  return media.filter((asset) => selectedIds.has(asset.id))
}
