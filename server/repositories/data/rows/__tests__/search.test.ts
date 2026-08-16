import { describe, expect, it, beforeEach } from 'bun:test'
import { createSqliteClient } from '../../../../db/sqlite'
import { sqliteMigrations } from '../../../../db/migrations-sqlite'
import { runMigrations } from '../../../../db/runMigrations'
import type { DbClient } from '../../../../db/client'
import { searchDataRows } from '../search'

interface SeedRowOptions {
  id: string
  tableId?: string
  slug?: string
  status?: 'draft' | 'published' | 'unpublished'
  updatedAt?: string
  authorUserId?: string | null
  createdByUserId?: string | null
  deletedAt?: string | null
}

async function seedRow(db: DbClient, options: SeedRowOptions): Promise<void> {
  const updatedAt = options.updatedAt ?? '2026-01-01T00:00:00.000Z'
  await db`
    insert into data_rows (
      id, table_id, cells_json, slug, status,
      author_user_id, created_by_user_id, created_at, updated_at, deleted_at
    )
    values (
      ${options.id},
      ${options.tableId ?? 'posts'},
      ${{}},
      ${options.slug ?? options.id},
      ${options.status ?? 'published'},
      ${options.authorUserId ?? null},
      ${options.createdByUserId ?? null},
      ${updatedAt},
      ${updatedAt},
      ${options.deletedAt ?? null}
    )
  `
}

async function seedTable(db: DbClient, id: string, deletedAt: string | null = null): Promise<void> {
  await db`
    insert into data_tables (id, name, slug, kind, route_base, singular_label, plural_label, deleted_at)
    values (${id}, ${`${id} table`}, ${id}, ${'data'}, ${`/${id}`}, ${id}, ${id}, ${deletedAt})
  `
}

async function seedUser(db: DbClient, id: string): Promise<void> {
  await db`
    insert into users (id, email, email_normalized, display_name, password_hash, status, role_id)
    values (${id}, ${`${id}@example.com`}, ${`${id}@example.com`}, ${id}, ${'x'}, ${'active'}, ${'admin'})
  `
}

describe('searchDataRows', () => {
  let db: DbClient

  beforeEach(async () => {
    db = createSqliteClient(':memory:')
    await runMigrations(db, sqliteMigrations)
    await seedUser(db, 'user-me')
    await seedUser(db, 'user-other')
  })

  it('returns nothing when no slug matches', async () => {
    await seedRow(db, { id: 'r1', slug: 'hello-world' })
    expect(await searchDataRows(db, 'nothing-here', 10)).toEqual([])
  })

  it('matches a slug fragment case-insensitively and projects the table metadata', async () => {
    await seedRow(db, { id: 'r1', slug: 'Launching-Instatic', status: 'draft', updatedAt: '2026-02-03T04:05:06.000Z' })

    expect(await searchDataRows(db, 'INSTAtic', 10)).toEqual([
      {
        id: 'r1',
        tableId: 'posts',
        tableSlug: 'posts',
        tableName: 'Posts',
        slug: 'Launching-Instatic',
        status: 'draft',
        updatedAt: '2026-02-03T04:05:06.000Z',
      },
    ])
  })

  it('searches across every live table, newest first', async () => {
    await seedTable(db, 'recipes')
    await seedRow(db, { id: 'post', slug: 'summer-notes', updatedAt: '2026-01-01T00:00:00.000Z' })
    await seedRow(db, { id: 'recipe', tableId: 'recipes', slug: 'summer-salad', updatedAt: '2026-05-01T00:00:00.000Z' })

    const results = await searchDataRows(db, 'summer', 10)
    expect(results.map((r) => [r.id, r.tableSlug])).toEqual([
      ['recipe', 'recipes'],
      ['post', 'posts'],
    ])
  })

  it('honours the limit while keeping the newest rows', async () => {
    for (let i = 0; i < 5; i++) {
      await seedRow(db, { id: `r-${i}`, slug: `note-${i}`, updatedAt: `2026-01-0${i + 1}T00:00:00.000Z` })
    }

    expect((await searchDataRows(db, 'note', 2)).map((r) => r.id)).toEqual(['r-4', 'r-3'])
  })

  it('hides soft-deleted rows and rows belonging to a soft-deleted table', async () => {
    await seedTable(db, 'archive', '2026-01-01T00:00:00.000Z')
    await seedRow(db, { id: 'live', slug: 'note-live' })
    await seedRow(db, { id: 'deleted-row', slug: 'note-deleted', deletedAt: '2026-01-02T00:00:00.000Z' })
    await seedRow(db, { id: 'orphan', tableId: 'archive', slug: 'note-archived' })

    expect((await searchDataRows(db, 'note', 10)).map((r) => r.id)).toEqual(['live'])
  })

  it('restricts results to the caller when ownerUserId is set', async () => {
    await seedRow(db, { id: 'mine-author', slug: 'note-a', authorUserId: 'user-me', updatedAt: '2026-01-04T00:00:00.000Z' })
    await seedRow(db, { id: 'mine-creator', slug: 'note-b', createdByUserId: 'user-me', updatedAt: '2026-01-03T00:00:00.000Z' })
    // An explicit author overrides the creator, so this row is not the caller's.
    await seedRow(db, {
      id: 'reassigned',
      slug: 'note-c',
      authorUserId: 'user-other',
      createdByUserId: 'user-me',
      updatedAt: '2026-01-02T00:00:00.000Z',
    })
    await seedRow(db, { id: 'unowned', slug: 'note-d', updatedAt: '2026-01-01T00:00:00.000Z' })

    expect((await searchDataRows(db, 'note', 10, { ownerUserId: 'user-me' })).map((r) => r.id))
      .toEqual(['mine-author', 'mine-creator'])
  })

  it('treats a null or omitted ownerUserId as unrestricted visibility', async () => {
    await seedRow(db, { id: 'theirs', slug: 'note-a', authorUserId: 'user-other' })

    expect((await searchDataRows(db, 'note', 10, { ownerUserId: null })).map((r) => r.id)).toEqual(['theirs'])
    expect((await searchDataRows(db, 'note', 10)).map((r) => r.id)).toEqual(['theirs'])
  })

  it('applies the limit before the ownership filter', async () => {
    await seedRow(db, { id: 'theirs', slug: 'note-new', authorUserId: 'user-other', updatedAt: '2026-01-02T00:00:00.000Z' })
    await seedRow(db, { id: 'mine', slug: 'note-old', authorUserId: 'user-me', updatedAt: '2026-01-01T00:00:00.000Z' })

    expect(await searchDataRows(db, 'note', 1, { ownerUserId: 'user-me' })).toEqual([])
  })
})
