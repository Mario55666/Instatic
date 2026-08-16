import { describe, expect, it, beforeEach, afterEach } from 'bun:test'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DbClient } from '../../../../db/client'
import { readStorageStats } from '../storage'
import { createDashboardTestDb, seedMedia } from './dashboardTestDb'

describe('readStorageStats', () => {
  let db: DbClient
  let workDir: string

  beforeEach(async () => {
    db = await createDashboardTestDb()
    workDir = await mkdtemp(join(tmpdir(), 'dashboard-storage-'))
  })

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true })
  })

  it('reports zeroes and the dialect for an empty install with no uploads dir', async () => {
    expect(await readStorageStats(db, {})).toEqual({
      imageBytes: 0,
      videoBytes: 0,
      documentBytes: 0,
      pluginBytes: 0,
      databaseBytes: 0,
      totalBytes: 0,
      dialect: 'sqlite',
    })
  })

  it('buckets media bytes by mime type, with everything unmatched counted as documents', async () => {
    await seedMedia(db, { id: 'png', mimeType: 'image/png', sizeBytes: 10 })
    await seedMedia(db, { id: 'jpg', mimeType: 'image/jpeg', sizeBytes: 5 })
    await seedMedia(db, { id: 'mp4', mimeType: 'video/mp4', sizeBytes: 100 })
    await seedMedia(db, { id: 'pdf', mimeType: 'application/pdf', sizeBytes: 1000 })
    await seedMedia(db, { id: 'mp3', mimeType: 'audio/mpeg', sizeBytes: 2000 })

    const stats = await readStorageStats(db, {})
    expect(stats.imageBytes).toBe(15)
    expect(stats.videoBytes).toBe(100)
    expect(stats.documentBytes).toBe(3000)
    expect(stats.totalBytes).toBe(3115)
  })

  it('excludes soft-deleted assets', async () => {
    await seedMedia(db, { id: 'live', mimeType: 'image/png', sizeBytes: 10 })
    await seedMedia(db, { id: 'gone', mimeType: 'image/png', sizeBytes: 900, deletedAt: '2026-02-01T00:00:00.000Z' })

    expect((await readStorageStats(db, {})).imageBytes).toBe(10)
  })

  it('sums the plugin tree on disk recursively', async () => {
    const pluginsDir = join(workDir, 'uploads', 'plugins')
    await mkdir(join(pluginsDir, 'seo', 'assets'), { recursive: true })
    await writeFile(join(pluginsDir, 'seo', 'plugin.json'), 'x'.repeat(40))
    await writeFile(join(pluginsDir, 'seo', 'assets', 'icon.svg'), 'y'.repeat(2))
    // A file outside `plugins/` must not be counted.
    await writeFile(join(workDir, 'uploads', 'unrelated.bin'), 'z'.repeat(500))

    const stats = await readStorageStats(db, { uploadsDir: join(workDir, 'uploads') })
    expect(stats.pluginBytes).toBe(42)
    expect(stats.totalBytes).toBe(42)
  })

  it('treats a missing plugins directory as zero bytes', async () => {
    expect((await readStorageStats(db, { uploadsDir: join(workDir, 'nope') })).pluginBytes).toBe(0)
  })

  it('stats the SQLite database file plus its sidecars', async () => {
    const dbPath = join(workDir, 'cms.db')
    await writeFile(dbPath, 'a'.repeat(120))
    await writeFile(`${dbPath}-wal`, 'b'.repeat(30))

    const stats = await readStorageStats(db, { databaseUrl: `sqlite:${dbPath}` })
    // 120 (main) + 30 (wal); the absent -shm sidecar contributes nothing.
    expect(stats.databaseBytes).toBe(150)
    expect(stats.totalBytes).toBe(150)
  })

  it('reports zero database bytes for a non-SQLite or missing DATABASE_URL', async () => {
    expect((await readStorageStats(db, {})).databaseBytes).toBe(0)
    expect((await readStorageStats(db, { databaseUrl: 'postgres://localhost/cms' })).databaseBytes).toBe(0)
    expect((await readStorageStats(db, { databaseUrl: `sqlite:${join(workDir, 'absent.db')}` })).databaseBytes).toBe(0)
  })

  it('uses pg_database_size on Postgres and survives the query failing', async () => {
    const pgOk = asDialect(db, 'postgres', async () => ({ rows: [{ size: '4096' }], rowCount: 1 }))
    expect((await readStorageStats(pgOk, {})).databaseBytes).toBe(4096)

    const pgBroken = asDialect(db, 'postgres', () => Promise.reject(new Error('no such function')))
    expect((await readStorageStats(pgBroken, {})).databaseBytes).toBe(0)
  })
})

/**
 * Re-dialect a real client so the Postgres branch of `readDatabaseBytes` is
 * exercised: media queries still hit SQLite, while the single
 * `pg_database_size` round-trip is served by `sizeQuery`.
 */
function asDialect(
  inner: DbClient,
  dialect: 'postgres' | 'sqlite',
  sizeQuery: () => Promise<{ rows: Array<{ size: string }>; rowCount: number }>,
): DbClient {
  const wrapped = ((strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.join('').includes('pg_database_size')
      ? sizeQuery()
      : inner(strings, ...values)) as DbClient
  wrapped.unsafe = (sql, params) => inner.unsafe(sql, params)
  wrapped.transaction = (cb) => inner.transaction(cb)
  return Object.assign(wrapped, { dialect })
}
