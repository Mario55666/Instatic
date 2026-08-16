import { describe, expect, it, beforeEach } from 'bun:test'
import { createHash } from 'node:crypto'
import type { DbClient } from '../../../../db/client'
import { readRecentActivity } from '../activity'
import { createDashboardTestDb, seedAuditEvent, seedMedia, seedTable, seedUser } from './dashboardTestDb'

const ACTOR = 'user-editor'

describe('readRecentActivity', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
    await seedUser(db, { id: ACTOR, email: 'Editor@Example.com', displayName: 'Ed Editor' })
    await seedTable(db, { id: 'blog', kind: 'postType', routeBase: '/blog', name: 'Blog' })
  })

  it('returns an empty feed when nothing has happened', async () => {
    expect(await readRecentActivity(db)).toEqual({ rows: [] })
  })

  it('returns the newest events first, capped at 10', async () => {
    for (let i = 0; i < 12; i++) {
      await seedAuditEvent(db, {
        id: `e-${String(i).padStart(2, '0')}`,
        action: 'publish',
        actorUserId: ACTOR,
        createdAt: `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      })
    }

    const { rows } = await readRecentActivity(db)
    expect(rows).toHaveLength(10)
    expect(rows[0].id).toBe('e-11')
    expect(rows[9].id).toBe('e-02')
  })

  it('drops sign-in noise so operational events still fill the widget', async () => {
    await seedAuditEvent(db, { id: 'login', action: 'login.success', actorUserId: ACTOR, createdAt: '2026-03-05T00:00:00.000Z' })
    await seedAuditEvent(db, { id: 'failure', action: 'login.failure', createdAt: '2026-03-04T00:00:00.000Z' })
    await seedAuditEvent(db, { id: 'logout', action: 'logout', actorUserId: ACTOR, createdAt: '2026-03-03T00:00:00.000Z' })
    await seedAuditEvent(db, { id: 'publish', action: 'publish', actorUserId: ACTOR, createdAt: '2026-03-01T00:00:00.000Z' })

    const { rows } = await readRecentActivity(db)
    expect(rows.map((r) => r.id)).toEqual(['publish'])
  })

  it('resolves the actor for the shared avatar primitive', async () => {
    await seedMedia(db, { id: 'avatar', publicPath: '/uploads/avatar.png' })
    await db`update users set avatar_media_id = ${'avatar'} where id = ${ACTOR}`
    await seedAuditEvent(db, { id: 'e1', action: 'publish', actorUserId: ACTOR })

    const [row] = (await readRecentActivity(db)).rows
    expect(row.actor).toEqual({
      displayName: 'Ed Editor',
      email: 'Editor@Example.com',
      avatarUrl: '/uploads/avatar.png',
      // Gravatar hashes the normalized (lowercased) email, never the raw one.
      gravatarHash: createHash('sha256').update('editor@example.com').digest('hex'),
    })
    expect(row.createdAt).toBe('2026-01-01T00:00:00.000Z')
  })

  it('reports a system event (no actor) as a null actor', async () => {
    await seedAuditEvent(db, { id: 'e1', action: 'publish', actorUserId: null })

    const [row] = (await readRecentActivity(db)).rows
    expect(row.actor).toBeNull()
    expect(row).toMatchObject({ action: 'publish', targetCode: null, targetText: null })
  })

  it('renders data-row events as the public path of the row', async () => {
    await seedAuditEvent(db, {
      id: 'row-edit',
      action: 'data.row.update',
      actorUserId: ACTOR,
      metadata: { tableId: 'blog', slug: 'launching-instatic' },
      createdAt: '2026-03-03T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'author-assign',
      action: 'data.author.assign',
      actorUserId: ACTOR,
      metadata: { tableId: 'unknown-table', slug: 'orphan' },
      createdAt: '2026-03-02T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'no-metadata',
      action: 'data.row.delete',
      actorUserId: ACTOR,
      metadata: {},
      createdAt: '2026-03-01T00:00:00.000Z',
    })

    const byId = new Map((await readRecentActivity(db)).rows.map((r) => [r.id, r]))
    expect(byId.get('row-edit')).toMatchObject({ targetCode: '/blog/launching-instatic', targetText: null })
    // Unknown table → the `/${tableId}/${slug}` fallback path.
    expect(byId.get('author-assign')).toMatchObject({ targetCode: '/unknown-table/orphan' })
    expect(byId.get('no-metadata')).toMatchObject({ targetCode: null, targetText: null })
  })

  it('batches the route-base lookup instead of querying per row', async () => {
    for (let i = 0; i < 4; i++) {
      await seedAuditEvent(db, {
        id: `e-${i}`,
        action: 'data.row.update',
        actorUserId: ACTOR,
        metadata: { tableId: 'blog', slug: `post-${i}` },
        createdAt: `2026-03-0${i + 1}T00:00:00.000Z`,
      })
    }

    const counted = countingDb(db)
    const { rows } = await readRecentActivity(counted.db)
    expect(rows).toHaveLength(4)
    // One feed query + exactly one route_base lookup for the single table.
    expect(counted.counts.queries).toBe(2)
  })

  it('prefers the human label for table, user and role events', async () => {
    await seedUser(db, { id: 'user-target', email: 'target@example.com', displayName: 'Tara Target' })
    await seedAuditEvent(db, {
      id: 'table-named',
      action: 'data.table.create',
      actorUserId: ACTOR,
      targetId: 'blog',
      metadata: { name: 'Blog' },
      createdAt: '2026-03-06T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'table-unnamed',
      action: 'data.table.delete',
      actorUserId: ACTOR,
      targetId: 'blog',
      createdAt: '2026-03-05T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'user-live',
      action: 'user.update',
      actorUserId: ACTOR,
      targetType: 'user',
      targetId: 'user-target',
      createdAt: '2026-03-04T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'user-deleted',
      action: 'user.delete',
      actorUserId: ACTOR,
      targetType: 'user',
      targetId: 'user-vanished',
      metadata: { email: 'vanished@example.com' },
      createdAt: '2026-03-03T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'password',
      action: 'password.change',
      actorUserId: ACTOR,
      targetType: 'user',
      targetId: 'user-nowhere',
      createdAt: '2026-03-02T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'role',
      action: 'role.assign',
      actorUserId: ACTOR,
      targetId: 'role-owner',
      metadata: { name: 'Owner' },
      createdAt: '2026-03-01T00:00:00.000Z',
    })

    const byId = new Map((await readRecentActivity(db)).rows.map((r) => [r.id, r]))
    expect(byId.get('table-named')).toMatchObject({ targetCode: null, targetText: 'Blog' })
    expect(byId.get('table-unnamed')).toMatchObject({ targetCode: 'blog', targetText: null })
    expect(byId.get('user-live')).toMatchObject({ targetCode: null, targetText: 'Tara Target' })
    expect(byId.get('user-deleted')).toMatchObject({ targetCode: null, targetText: 'vanished@example.com' })
    expect(byId.get('password')).toMatchObject({ targetCode: null, targetText: 'user-nowhere' })
    expect(byId.get('role')).toMatchObject({ targetCode: null, targetText: 'Owner' })
  })

  it('falls back to the joined email when a target user has no display name', async () => {
    await seedUser(db, { id: 'user-nameless', email: 'nameless@example.com', displayName: '   ' })
    await seedAuditEvent(db, {
      id: 'e1',
      action: 'user.suspend',
      actorUserId: ACTOR,
      targetType: 'user',
      targetId: 'user-nameless',
    })

    expect((await readRecentActivity(db)).rows[0]).toMatchObject({ targetText: 'nameless@example.com' })
  })

  it('renders plugin ids as code, from metadata or the target id', async () => {
    await seedAuditEvent(db, {
      id: 'from-metadata',
      action: 'plugin.install',
      actorUserId: ACTOR,
      targetId: 'ignored',
      metadata: { pluginId: 'seo-tools' },
      createdAt: '2026-03-02T00:00:00.000Z',
    })
    await seedAuditEvent(db, {
      id: 'from-target',
      action: 'plugin.disable',
      actorUserId: ACTOR,
      targetId: 'forms',
      createdAt: '2026-03-01T00:00:00.000Z',
    })

    const byId = new Map((await readRecentActivity(db)).rows.map((r) => [r.id, r.targetCode]))
    expect(byId.get('from-metadata')).toBe('seo-tools')
    expect(byId.get('from-target')).toBe('forms')
  })
})

/** Count tagged-template round-trips so the N+1 guard above is meaningful. */
function countingDb(inner: DbClient): { db: DbClient; counts: { queries: number } } {
  const counts = { queries: 0 }
  const wrapped = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    counts.queries++
    return inner(strings, ...values)
  }) as DbClient
  wrapped.unsafe = (sql, params) => inner.unsafe(sql, params)
  wrapped.transaction = (cb) => inner.transaction(cb)
  return { db: Object.assign(wrapped, { dialect: inner.dialect }), counts }
}
