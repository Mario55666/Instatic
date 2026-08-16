import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { buildRowPath, coerceBytes, coerceCount, readPublishedSinceCount, readStatusCounts } from '../shared'
import { createDashboardTestDb, seedRow, seedTable } from './dashboardTestDb'

describe('coerceCount', () => {
  it('passes numbers through untouched', () => {
    expect(coerceCount(0)).toBe(0)
    expect(coerceCount(42)).toBe(42)
  })

  it('parses the string counts Postgres returns for BIGINT', () => {
    expect(coerceCount('42')).toBe(42)
  })

  it('collapses null, undefined and unparseable strings to 0', () => {
    expect(coerceCount(null)).toBe(0)
    expect(coerceCount(undefined)).toBe(0)
    expect(coerceCount('not-a-number')).toBe(0)
  })

  it('aliases coerceBytes to the same coercion', () => {
    expect(coerceBytes).toBe(coerceCount)
  })
})

describe('buildRowPath', () => {
  it('joins the table route base with the row slug', () => {
    expect(buildRowPath('/blog', 'posts', 'hello-world')).toBe('/blog/hello-world')
  })

  it('falls back to /<tableId> when the table has no route base', () => {
    expect(buildRowPath(null, 'posts', 'hello')).toBe('/posts/hello')
    expect(buildRowPath('   ', 'posts', 'hello')).toBe('/posts/hello')
  })

  it('normalizes a route base that is missing its leading slash', () => {
    expect(buildRowPath('blog', 'posts', 'hello')).toBe('/blog/hello')
  })

  it('does not double up on a trailing slash in the route base', () => {
    expect(buildRowPath('/blog/', 'posts', 'hello')).toBe('/blog/hello')
  })

  it('renders an empty slug as a visible placeholder instead of a trailing slash', () => {
    expect(buildRowPath('/blog', 'posts', '')).toBe('/blog/(no slug)')
  })
})

describe('readStatusCounts', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
  })

  it('groups the live rows of one table by status', async () => {
    await seedRow(db, { id: 'p1', tableId: 'pages', status: 'published' })
    await seedRow(db, { id: 'p2', tableId: 'pages', status: 'published' })
    await seedRow(db, { id: 'd1', tableId: 'pages', status: 'draft' })
    await seedRow(db, { id: 's1', tableId: 'pages', status: 'scheduled' })

    expect(await readStatusCounts(db, 'pages')).toEqual({
      total: 4,
      published: 2,
      drafts: 1,
      scheduled: 1,
    })
  })

  it('ignores other tables, soft-deleted rows, and statuses outside the three counters', async () => {
    await seedRow(db, { id: 'other', tableId: 'posts', status: 'published' })
    await seedRow(db, { id: 'gone', tableId: 'pages', status: 'published', deletedAt: '2026-01-02T00:00:00.000Z' })
    await seedRow(db, { id: 'unpub', tableId: 'pages', status: 'unpublished' })
    await seedRow(db, { id: 'live', tableId: 'pages', status: 'published' })

    expect(await readStatusCounts(db, 'pages')).toEqual({
      total: 1,
      published: 1,
      drafts: 0,
      scheduled: 0,
    })
  })

  it('returns all-zero counts for a table with no rows', async () => {
    expect(await readStatusCounts(db, 'pages')).toEqual({
      total: 0,
      published: 0,
      drafts: 0,
      scheduled: 0,
    })
  })
})

describe('readPublishedSinceCount', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
    await seedTable(db, { id: 'docs' })
  })

  it('counts only published rows whose published_at is inside the window', async () => {
    await seedRow(db, { id: 'inside', tableId: 'pages', status: 'published', publishedAt: '2026-01-10T00:00:00.000Z' })
    await seedRow(db, { id: 'boundary', tableId: 'pages', status: 'published', publishedAt: '2026-01-05T00:00:00.000Z' })
    await seedRow(db, { id: 'before', tableId: 'pages', status: 'published', publishedAt: '2026-01-01T00:00:00.000Z' })

    expect(await readPublishedSinceCount(db, 'pages', '2026-01-05T00:00:00.000Z')).toBe(2)
  })

  it('skips drafts, rows with no published_at, other tables and soft-deleted rows', async () => {
    await seedRow(db, { id: 'draft', tableId: 'pages', status: 'draft', publishedAt: '2026-01-10T00:00:00.000Z' })
    await seedRow(db, { id: 'no-date', tableId: 'pages', status: 'published', publishedAt: null })
    await seedRow(db, { id: 'other-table', tableId: 'docs', status: 'published', publishedAt: '2026-01-10T00:00:00.000Z' })
    await seedRow(db, {
      id: 'deleted',
      tableId: 'pages',
      status: 'published',
      publishedAt: '2026-01-10T00:00:00.000Z',
      deletedAt: '2026-01-11T00:00:00.000Z',
    })

    expect(await readPublishedSinceCount(db, 'pages', '2026-01-05T00:00:00.000Z')).toBe(0)
  })
})
