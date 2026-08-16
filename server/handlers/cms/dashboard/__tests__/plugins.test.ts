import { describe, expect, it, beforeEach } from 'bun:test'
import type { DbClient } from '../../../../db/client'
import { readPluginsStats } from '../plugins'
import { createDashboardTestDb, seedPlugin } from './dashboardTestDb'

describe('readPluginsStats', () => {
  let db: DbClient

  beforeEach(async () => {
    db = await createDashboardTestDb()
  })

  it('reports zeroes when nothing is installed', async () => {
    expect(await readPluginsStats(db)).toEqual({
      total: 0,
      active: 0,
      disabled: 0,
      errored: 0,
      rows: [],
    })
  })

  it('collapses enabled × lifecycle_status into the widget state', async () => {
    await seedPlugin(db, { id: 'live', enabled: true, lifecycleStatus: 'active' })
    await seedPlugin(db, { id: 'off', enabled: false, lifecycleStatus: 'disabled' })
    // Enabled but not yet activated — the widget shows this as disabled.
    await seedPlugin(db, { id: 'pending', enabled: true, lifecycleStatus: 'installed' })
    // A lifecycle error wins over the enabled flag.
    await seedPlugin(db, { id: 'broken', enabled: true, lifecycleStatus: 'error' })
    // Disabled flag with an 'active' lifecycle still reads as disabled.
    await seedPlugin(db, { id: 'flagged-off', enabled: false, lifecycleStatus: 'active' })

    const stats = await readPluginsStats(db)
    expect(stats).toMatchObject({ total: 5, active: 1, disabled: 3, errored: 1 })
    expect(new Map(stats.rows.map((r) => [r.id, r.state]))).toEqual(
      new Map([
        ['live', 'active'],
        ['off', 'disabled'],
        ['pending', 'disabled'],
        ['broken', 'error'],
        ['flagged-off', 'disabled'],
      ]),
    )
  })

  it('lists the 8 most-recently-installed plugins while counting them all', async () => {
    for (let i = 0; i < 11; i++) {
      await seedPlugin(db, {
        id: `plugin-${String(i).padStart(2, '0')}`,
        installedAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      })
    }

    const stats = await readPluginsStats(db)
    expect(stats.total).toBe(11)
    expect(stats.active).toBe(11)
    expect(stats.rows).toHaveLength(8)
    expect(stats.rows[0].id).toBe('plugin-10')
    expect(stats.rows[7].id).toBe('plugin-03')
  })

  it('resolves the manifest icon against the plugin asset base path', async () => {
    await seedPlugin(db, {
      id: 'iconed',
      manifest: { icon: 'icon.svg', assetBasePath: '/plugin-assets/iconed' },
    })
    await seedPlugin(db, {
      id: 'slashy',
      manifest: { icon: '/icon.svg', assetBasePath: '/plugin-assets/slashy/' },
    })

    const byId = new Map((await readPluginsStats(db)).rows.map((r) => [r.id, r.iconUrl]))
    expect(byId.get('iconed')).toBe('/plugin-assets/iconed/icon.svg')
    expect(byId.get('slashy')).toBe('/plugin-assets/slashy/icon.svg')
  })

  it('returns a null icon for manifests that cannot produce one', async () => {
    await seedPlugin(db, { id: 'no-icon', manifest: { assetBasePath: '/plugin-assets/no-icon' } })
    await seedPlugin(db, { id: 'no-base', manifest: { icon: 'icon.svg' } })
    await seedPlugin(db, { id: 'blank-icon', manifest: { icon: '   ', assetBasePath: '/a' } })
    await seedPlugin(db, { id: 'array-manifest', manifest: [] })
    await seedPlugin(db, { id: 'corrupt-manifest', manifest: 'not json at all' })

    for (const row of (await readPluginsStats(db)).rows) {
      expect(row.iconUrl).toBeNull()
    }
  })

  it('parses a manifest that arrives as a JSON string rather than an object', async () => {
    // Double-encoded on purpose: the SQLite adapter parses `*_json` columns on
    // read, so the reader only sees a string when the stored value itself is a
    // JSON string — the corrupted-row case its defensive JSON.parse covers.
    await seedPlugin(db, {
      id: 'stringified',
      manifest: JSON.stringify(JSON.stringify({ icon: 'icon.svg', assetBasePath: '/plugin-assets/stringified' })),
    })

    const [row] = (await readPluginsStats(db)).rows
    expect(row.iconUrl).toBe('/plugin-assets/stringified/icon.svg')
  })

  it('trims the row payload to what the widget renders', async () => {
    await seedPlugin(db, { id: 'seo', name: 'SEO Tools', version: '2.1.0', manifest: { permissions: ['content'] } })

    expect((await readPluginsStats(db)).rows).toEqual([
      { id: 'seo', name: 'SEO Tools', version: '2.1.0', state: 'active', iconUrl: null },
    ])
  })
})
