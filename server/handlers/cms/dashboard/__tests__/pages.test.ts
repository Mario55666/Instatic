import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { readPagesStats } from '../pages'
import { createDashboardTestDb, seedRow } from './dashboardTestDb'

const DAY_MS = 24 * 60 * 60 * 1000

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString()
}

describe('readPagesStats', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
  })

  it('reports zeroes for a fresh install', async () => {
    expect(await readPagesStats(db)).toEqual({
      total: 0,
      published: 0,
      drafts: 0,
      scheduled: 0,
      deltaPublishedThisWeek: 0,
    })
  })

  it('splits the pages table by status', async () => {
    await seedRow(db, { id: 'home', tableId: 'pages', status: 'published', publishedAt: isoDaysAgo(30) })
    await seedRow(db, { id: 'about', tableId: 'pages', status: 'published', publishedAt: isoDaysAgo(30) })
    await seedRow(db, { id: 'wip', tableId: 'pages', status: 'draft' })
    await seedRow(db, { id: 'later', tableId: 'pages', status: 'scheduled', scheduledPublishAt: isoDaysAgo(-2) })

    expect(await readPagesStats(db)).toEqual({
      total: 4,
      published: 2,
      drafts: 1,
      scheduled: 1,
      deltaPublishedThisWeek: 0,
    })
  })

  it('counts only the trailing 7 days in the weekly delta', async () => {
    await seedRow(db, { id: 'fresh', tableId: 'pages', status: 'published', publishedAt: isoDaysAgo(1) })
    await seedRow(db, { id: 'recent', tableId: 'pages', status: 'published', publishedAt: isoDaysAgo(6) })
    await seedRow(db, { id: 'stale', tableId: 'pages', status: 'published', publishedAt: isoDaysAgo(20) })

    const stats = await readPagesStats(db)
    expect(stats.published).toBe(3)
    expect(stats.deltaPublishedThisWeek).toBe(2)
  })

  it('ignores rows belonging to other collections', async () => {
    await seedRow(db, { id: 'post', tableId: 'posts', status: 'published', publishedAt: isoDaysAgo(1) })

    expect(await readPagesStats(db)).toEqual({
      total: 0,
      published: 0,
      drafts: 0,
      scheduled: 0,
      deltaPublishedThisWeek: 0,
    })
  })
})
