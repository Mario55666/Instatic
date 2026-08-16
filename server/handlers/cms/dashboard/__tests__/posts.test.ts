import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { readPostsStats } from '../posts'
import { createDashboardTestDb, seedRow, seedTable } from './dashboardTestDb'

const DAY_MS = 24 * 60 * 60 * 1000
const UTC = { timeZone: 'UTC' }

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString()
}

describe('readPostsStats', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
  })

  it('returns a dense 28-day histogram of zeroes when nothing is published', async () => {
    const stats = await readPostsStats(db, {}, UTC)
    expect(stats.total).toBe(0)
    expect(stats.scheduled).toBe(0)
    // The migrations seed one post-type table (`posts`).
    expect(stats.categories).toBe(1)
    expect(stats.daily28).toHaveLength(28)
    expect(stats.daily28.every((n) => n === 0)).toBe(true)
  })

  it('aggregates totals across every post-type table', async () => {
    await seedTable(db, { id: 'notes', kind: 'postType' })
    await seedTable(db, { id: 'products', kind: 'data' })
    await seedRow(db, { id: 'p1', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(1) })
    await seedRow(db, { id: 'n1', tableId: 'notes', status: 'draft' })
    await seedRow(db, { id: 'n2', tableId: 'notes', status: 'scheduled', scheduledPublishAt: isoDaysAgo(-1) })
    // A non-postType table must not contribute to any counter.
    await seedRow(db, { id: 'prod', tableId: 'products', status: 'published', publishedAt: isoDaysAgo(1) })

    const stats = await readPostsStats(db, {}, UTC)
    expect(stats.categories).toBe(2)
    expect(stats.total).toBe(3)
    expect(stats.scheduled).toBe(1)
  })

  it('bins publishes into the histogram day, oldest bucket first', async () => {
    await seedRow(db, { id: 'today', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(0) })
    await seedRow(db, { id: 'today-2', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(0) })
    await seedRow(db, { id: 'yesterday', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(1) })

    const { daily28 } = await readPostsStats(db, {}, UTC)
    expect(daily28[27]).toBe(2)
    expect(daily28[26]).toBe(1)
    expect(daily28.slice(0, 26).every((n) => n === 0)).toBe(true)
  })

  it('excludes publishes older than the 28-day window and non-published rows', async () => {
    await seedRow(db, { id: 'ancient', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(40) })
    await seedRow(db, { id: 'draft', tableId: 'posts', status: 'draft', publishedAt: isoDaysAgo(1) })
    await seedRow(db, { id: 'no-date', tableId: 'posts', status: 'published', publishedAt: null })
    await seedRow(db, {
      id: 'deleted',
      tableId: 'posts',
      status: 'published',
      publishedAt: isoDaysAgo(1),
      deletedAt: isoDaysAgo(0),
    })

    const { daily28, total } = await readPostsStats(db, {}, UTC)
    expect(daily28.every((n) => n === 0)).toBe(true)
    // Soft-deleted rows drop out of the totals too; the rest still count.
    expect(total).toBe(3)
  })

  it('buckets by the viewer timezone, not UTC', async () => {
    // 23:30 UTC is already the next calendar day in Asia/Tokyo (+09:00), so the
    // same timestamp belongs to a different calendar day per zone.
    const publishedAt = new Date(Date.now() - 2 * DAY_MS)
    publishedAt.setUTCHours(23, 30, 0, 0)
    await seedRow(db, { id: 'late', tableId: 'posts', status: 'published', publishedAt: publishedAt.toISOString() })

    const dayKey = (zone: string, at: Date): string =>
      new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
    // The bucket the reader must land on: the offset of the row's local
    // calendar day within the trailing 28 local days, per zone.
    const expectedIndex = (zone: string): number =>
      Array.from({ length: 28 }, (_, i) => dayKey(zone, new Date(Date.now() - (27 - i) * DAY_MS)))
        .indexOf(dayKey(zone, publishedAt))

    expect(dayKey('Asia/Tokyo', publishedAt)).not.toBe(dayKey('UTC', publishedAt))

    const utc = await readPostsStats(db, {}, UTC)
    const tokyo = await readPostsStats(db, {}, { timeZone: 'Asia/Tokyo' })

    expect(utc.daily28.indexOf(1)).toBe(expectedIndex('UTC'))
    expect(tokyo.daily28.indexOf(1)).toBe(expectedIndex('Asia/Tokyo'))
  })

  it('ignores post-type tables that have been soft-deleted', async () => {
    await seedTable(db, { id: 'archive', kind: 'postType', deletedAt: '2026-01-02T00:00:00.000Z' })
    await seedRow(db, { id: 'a1', tableId: 'archive', status: 'published', publishedAt: isoDaysAgo(1) })

    const stats = await readPostsStats(db, {}, UTC)
    expect(stats.categories).toBe(1)
    expect(stats.total).toBe(0)
    expect(stats.daily28.every((n) => n === 0)).toBe(true)
  })
})
