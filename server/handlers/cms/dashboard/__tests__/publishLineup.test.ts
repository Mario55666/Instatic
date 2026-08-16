import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { readPublishLineup } from '../publishLineup'
import { createDashboardTestDb, seedRow, seedTable } from './dashboardTestDb'

describe('readPublishLineup', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
    await seedTable(db, { id: 'blog', kind: 'postType', routeBase: '/blog' })
  })

  it('returns an empty lineup when there is no content', async () => {
    expect(await readPublishLineup(db)).toEqual({ rows: [] })
  })

  it('orders scheduled soonest-first, then published newest-first, then drafts', async () => {
    await seedRow(db, { id: 's-late', tableId: 'blog', status: 'scheduled', scheduledPublishAt: '2026-06-03T00:00:00.000Z' })
    await seedRow(db, { id: 's-soon', tableId: 'blog', status: 'scheduled', scheduledPublishAt: '2026-06-01T00:00:00.000Z' })
    await seedRow(db, { id: 'p-old', tableId: 'blog', status: 'published', publishedAt: '2026-05-01T00:00:00.000Z' })
    await seedRow(db, { id: 'p-new', tableId: 'blog', status: 'published', publishedAt: '2026-05-20T00:00:00.000Z' })
    await seedRow(db, { id: 'd-stale', tableId: 'blog', status: 'draft', updatedAt: '2026-04-01T00:00:00.000Z' })
    await seedRow(db, { id: 'd-fresh', tableId: 'blog', status: 'draft', updatedAt: '2026-04-20T00:00:00.000Z' })

    const { rows } = await readPublishLineup(db)
    expect(rows.map((r) => r.id)).toEqual(['s-soon', 's-late', 'p-new', 'p-old', 'd-fresh', 'd-stale'])
    expect(rows.map((r) => r.status)).toEqual([
      'scheduled',
      'scheduled',
      'published',
      'published',
      'draft',
      'draft',
    ])
  })

  it('caps each slice independently (3 scheduled / 2 published / 2 drafts)', async () => {
    for (let i = 0; i < 5; i++) {
      await seedRow(db, {
        id: `s-${i}`,
        tableId: 'blog',
        status: 'scheduled',
        scheduledPublishAt: `2026-06-0${i + 1}T00:00:00.000Z`,
      })
      await seedRow(db, {
        id: `p-${i}`,
        tableId: 'blog',
        status: 'published',
        publishedAt: `2026-05-0${i + 1}T00:00:00.000Z`,
      })
      await seedRow(db, { id: `d-${i}`, tableId: 'blog', status: 'draft', updatedAt: `2026-04-0${i + 1}T00:00:00.000Z` })
    }

    const { rows } = await readPublishLineup(db)
    expect(rows.filter((r) => r.status === 'scheduled').map((r) => r.id)).toEqual(['s-0', 's-1', 's-2'])
    expect(rows.filter((r) => r.status === 'published').map((r) => r.id)).toEqual(['p-4', 'p-3'])
    expect(rows.filter((r) => r.status === 'draft').map((r) => r.id)).toEqual(['d-4', 'd-3'])
  })

  it('carries the status-relevant timestamp and nulls it for drafts', async () => {
    await seedRow(db, {
      id: 'sched',
      tableId: 'blog',
      status: 'scheduled',
      scheduledPublishAt: '2026-06-01T09:30:00.000Z',
      publishedAt: '2026-01-01T00:00:00.000Z',
    })
    await seedRow(db, { id: 'live', tableId: 'blog', status: 'published', publishedAt: '2026-05-20T08:00:00.000Z' })
    await seedRow(db, { id: 'wip', tableId: 'blog', status: 'draft' })

    const byId = new Map((await readPublishLineup(db)).rows.map((r) => [r.id, r.at]))
    expect(byId.get('sched')).toBe('2026-06-01T09:30:00.000Z')
    expect(byId.get('live')).toBe('2026-05-20T08:00:00.000Z')
    expect(byId.get('wip')).toBeNull()
  })

  it('builds the public path from the row table route base', async () => {
    await seedTable(db, { id: 'notes', routeBase: '' })
    await seedRow(db, { id: 'a', tableId: 'blog', slug: 'launch-day', status: 'draft', updatedAt: '2026-04-02T00:00:00.000Z' })
    await seedRow(db, { id: 'b', tableId: 'notes', slug: 'scratch', status: 'draft', updatedAt: '2026-04-01T00:00:00.000Z' })

    const byId = new Map((await readPublishLineup(db)).rows.map((r) => [r.id, r.path]))
    expect(byId.get('a')).toBe('/blog/launch-day')
    expect(byId.get('b')).toBe('/notes/scratch')
  })

  it('skips soft-deleted rows and scheduled rows with no scheduled_publish_at', async () => {
    await seedRow(db, {
      id: 'deleted',
      tableId: 'blog',
      status: 'published',
      publishedAt: '2026-05-20T00:00:00.000Z',
      deletedAt: '2026-05-21T00:00:00.000Z',
    })
    await seedRow(db, { id: 'dateless', tableId: 'blog', status: 'scheduled', scheduledPublishAt: null })
    await seedRow(db, { id: 'unpublished', tableId: 'blog', status: 'unpublished' })

    expect(await readPublishLineup(db)).toEqual({ rows: [] })
  })
})
