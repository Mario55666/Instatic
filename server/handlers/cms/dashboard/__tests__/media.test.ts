import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { readMediaStats } from '../media'
import { createDashboardTestDb, seedMedia } from './dashboardTestDb'

describe('readMediaStats', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
  })

  it('returns an empty library without error', async () => {
    expect(await readMediaStats(db)).toEqual({ count: 0, totalBytes: 0, latestThumbs: [] })
  })

  it('counts and sums every live asset regardless of type', async () => {
    await seedMedia(db, { id: 'img', mimeType: 'image/png', sizeBytes: 100 })
    await seedMedia(db, { id: 'clip', mimeType: 'video/mp4', sizeBytes: 900 })
    await seedMedia(db, { id: 'pdf', mimeType: 'application/pdf', sizeBytes: 1 })

    const stats = await readMediaStats(db)
    expect(stats.count).toBe(3)
    expect(stats.totalBytes).toBe(1001)
  })

  it('excludes soft-deleted assets from the totals and the thumbs', async () => {
    await seedMedia(db, { id: 'live', sizeBytes: 10 })
    await seedMedia(db, { id: 'trashed', sizeBytes: 999, deletedAt: '2026-02-01T00:00:00.000Z' })

    const stats = await readMediaStats(db)
    expect(stats.count).toBe(1)
    expect(stats.totalBytes).toBe(10)
    expect(stats.latestThumbs.map((t) => t.id)).toEqual(['live'])
  })

  it('returns only image thumbs, newest first, capped at 16', async () => {
    await seedMedia(db, { id: 'movie', mimeType: 'video/mp4', createdAt: '2026-03-01T00:00:00.000Z' })
    for (let i = 0; i < 18; i++) {
      await seedMedia(db, {
        id: `img-${String(i).padStart(2, '0')}`,
        mimeType: 'image/webp',
        createdAt: `2026-02-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      })
    }

    const { latestThumbs, count } = await readMediaStats(db)
    expect(count).toBe(19)
    expect(latestThumbs).toHaveLength(16)
    expect(latestThumbs[0].id).toBe('img-17')
    expect(latestThumbs.some((t) => t.id === 'movie')).toBe(false)
  })

  it('projects the thumb payload the widget renders', async () => {
    await seedMedia(db, {
      id: 'hero',
      mimeType: 'image/jpeg',
      publicPath: '/uploads/hero.jpg',
      altText: 'A hero',
      width: 1600,
      height: 900,
      variants: [{ width: 800, height: 450, format: 'webp', path: '/uploads/hero-800.webp' }],
    })

    const [thumb] = (await readMediaStats(db)).latestThumbs
    expect(thumb).toEqual({
      id: 'hero',
      publicPath: '/uploads/hero.jpg',
      altText: 'A hero',
      mimeType: 'image/jpeg',
      width: 1600,
      height: 900,
      variants: [{ width: 800, height: 450, format: 'webp', path: '/uploads/hero-800.webp' }],
    })
  })

  it('drops malformed variant entries instead of shipping them to the client', async () => {
    await seedMedia(db, {
      id: 'mixed',
      variants: [
        { width: 400, height: 300, format: 'webp', path: '/uploads/mixed-400.webp' },
        { width: '400', height: 300, format: 'webp', path: '/uploads/bad.webp' },
        { width: 400, height: 300, format: 'webp' },
        null,
        'nonsense',
      ],
    })
    await seedMedia(db, { id: 'not-an-array', variants: { width: 1 } })

    const thumbs = (await readMediaStats(db)).latestThumbs
    const mixed = thumbs.find((t) => t.id === 'mixed')
    const notAnArray = thumbs.find((t) => t.id === 'not-an-array')
    expect(mixed?.variants).toEqual([{ width: 400, height: 300, format: 'webp', path: '/uploads/mixed-400.webp' }])
    expect(notAnArray?.variants).toEqual([])
  })
})
