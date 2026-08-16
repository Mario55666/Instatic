/**
 * Seeding helpers for the dashboard widget reader tests.
 *
 * Every reader in `server/handlers/cms/dashboard/` is a thin projection over
 * SQL, so the tests run against a real in-memory SQLite database with the
 * production migrations applied — a stubbed `DbClient` would only assert the
 * query strings we already wrote, not the rows they return.
 */
import { createSqliteClient } from '../../../../db/sqlite'
import { sqliteMigrations } from '../../../../db/migrations-sqlite'
import { runMigrations } from '../../../../db/runMigrations'
import type { DbClient } from '../../../../db/client'

/** Migrated, empty database. The `pages` / `posts` system tables are seeded by the migrations. */
export async function createDashboardTestDb(): Promise<DbClient> {
  const db = createSqliteClient(':memory:')
  await runMigrations(db, sqliteMigrations)
  return db
}

export interface SeedUserOptions {
  id: string
  email?: string
  displayName?: string
  avatarMediaId?: string | null
  /** Defaults to `admin`: only one active `owner` may exist per install. */
  roleId?: string
}

export async function seedUser(db: DbClient, options: SeedUserOptions): Promise<void> {
  const email = options.email ?? `${options.id}@example.com`
  await db`
    insert into users (id, email, email_normalized, display_name, password_hash, status, role_id, avatar_media_id)
    values (
      ${options.id},
      ${email},
      ${email.toLowerCase()},
      ${options.displayName ?? ''},
      ${'hash'},
      ${'active'},
      ${options.roleId ?? 'admin'},
      ${options.avatarMediaId ?? null}
    )
  `
}

export interface SeedTableOptions {
  id: string
  kind?: 'postType' | 'data' | 'page' | 'component'
  routeBase?: string
  name?: string
  slug?: string
  deletedAt?: string | null
}

export async function seedTable(db: DbClient, options: SeedTableOptions): Promise<void> {
  await db`
    insert into data_tables (id, name, slug, kind, route_base, singular_label, plural_label, deleted_at)
    values (
      ${options.id},
      ${options.name ?? options.id},
      ${options.slug ?? options.id},
      ${options.kind ?? 'data'},
      ${options.routeBase ?? ''},
      ${options.id},
      ${options.id},
      ${options.deletedAt ?? null}
    )
  `
}

export interface SeedRowOptions {
  id: string
  tableId: string
  slug?: string
  status?: 'draft' | 'published' | 'unpublished' | 'scheduled'
  publishedAt?: string | null
  scheduledPublishAt?: string | null
  updatedAt?: string
  createdAt?: string
  authorUserId?: string | null
  createdByUserId?: string | null
  deletedAt?: string | null
}

export async function seedRow(db: DbClient, options: SeedRowOptions): Promise<void> {
  const timestamp = options.updatedAt ?? '2026-01-01T00:00:00.000Z'
  await db`
    insert into data_rows (
      id, table_id, cells_json, slug, status, scheduled_publish_at, published_at,
      author_user_id, created_by_user_id, created_at, updated_at, deleted_at
    )
    values (
      ${options.id},
      ${options.tableId},
      ${{}},
      ${options.slug ?? options.id},
      ${options.status ?? 'draft'},
      ${options.scheduledPublishAt ?? null},
      ${options.publishedAt ?? null},
      ${options.authorUserId ?? null},
      ${options.createdByUserId ?? null},
      ${options.createdAt ?? timestamp},
      ${timestamp},
      ${options.deletedAt ?? null}
    )
  `
}

export interface SeedMediaOptions {
  id: string
  mimeType?: string
  sizeBytes?: number
  publicPath?: string
  altText?: string
  width?: number | null
  height?: number | null
  variants?: unknown
  createdAt?: string
  deletedAt?: string | null
}

export async function seedMedia(db: DbClient, options: SeedMediaOptions): Promise<void> {
  await db`
    insert into media_assets (
      id, filename, mime_type, size_bytes, storage_path, public_path, alt_text,
      width, height, variants_json, created_at, deleted_at
    )
    values (
      ${options.id},
      ${`${options.id}.bin`},
      ${options.mimeType ?? 'image/png'},
      ${options.sizeBytes ?? 0},
      ${`/storage/${options.id}`},
      ${options.publicPath ?? `/uploads/${options.id}`},
      ${options.altText ?? ''},
      ${options.width ?? null},
      ${options.height ?? null},
      ${options.variants ?? []},
      ${options.createdAt ?? '2026-01-01T00:00:00.000Z'},
      ${options.deletedAt ?? null}
    )
  `
}

export interface SeedPluginOptions {
  id: string
  name?: string
  version?: string
  enabled?: boolean
  lifecycleStatus?: 'installed' | 'active' | 'disabled' | 'error'
  manifest?: unknown
  installedAt?: string
}

export async function seedPlugin(db: DbClient, options: SeedPluginOptions): Promise<void> {
  await db`
    insert into installed_plugins (
      id, name, version, enabled, manifest_json, lifecycle_status, installed_at
    )
    values (
      ${options.id},
      ${options.name ?? options.id},
      ${options.version ?? '1.0.0'},
      ${options.enabled === false ? 0 : 1},
      ${options.manifest ?? {}},
      ${options.lifecycleStatus ?? 'active'},
      ${options.installedAt ?? '2026-01-01T00:00:00.000Z'}
    )
  `
}

export interface SeedAuditOptions {
  id: string
  action: string
  actorUserId?: string | null
  targetType?: string | null
  targetId?: string | null
  metadata?: Record<string, unknown>
  createdAt?: string
}

export async function seedAuditEvent(db: DbClient, options: SeedAuditOptions): Promise<void> {
  await db`
    insert into audit_events (id, actor_user_id, action, target_type, target_id, metadata_json, created_at)
    values (
      ${options.id},
      ${options.actorUserId ?? null},
      ${options.action},
      ${options.targetType ?? null},
      ${options.targetId ?? null},
      ${options.metadata ?? {}},
      ${options.createdAt ?? '2026-01-01T00:00:00.000Z'}
    )
  `
}
