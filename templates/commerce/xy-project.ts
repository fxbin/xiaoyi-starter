/**
 * [INPUT]: 通过来源、环境与限流检查的同源请求。
 * [OUTPUT]: 创建或恢复单个匿名项目，查询权益或下单。
 * [POS]: 恢复码只授权本项目。内部短会话不交给客户端。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { assertUserActive, type AccountContext } from './accounts.ts'
import { entitlements, type Adapters, type BillingEnv } from './billing.ts'
import { CommerceError, digest, sql, token, validToken, type Database } from './db.ts'
import { offers, purchase, type Policy } from './xy-checkout.ts'

async function create(db: Database) {
  const project = crypto.randomUUID()
  const user = crypto.randomUUID()
  const recovery = token()
  await db.batch([
    sql(db, 'INSERT INTO starter_users(id,login_hash) VALUES (?,?)', user, 'project:' + user),
    sql(db, "INSERT INTO starter_accounts VALUES (?,'personal',?)", project, user),
    sql(db, "INSERT INTO starter_members VALUES (?,?,'owner')", project, user),
    sql(
      db,
      'INSERT INTO app_projects(account_id,recovery_hash) VALUES (?,?)',
      project,
      await digest(recovery),
    ),
  ])
  return { project, recovery }
}

export async function projectContext(
  db: Database,
  project: unknown,
  recovery: unknown,
): Promise<AccountContext> {
  if (typeof project !== 'string' || !validToken(recovery)) throw new CommerceError('invalid_recovery', 403)
  const credential = await digest('xy-session:' + recovery)
  const row = await sql(
    db,
    `INSERT INTO starter_sessions(token_hash,user_id,account_id,expires)
    SELECT ?,a.personal_user,a.id,unixepoch()+300
    FROM app_projects p JOIN starter_accounts a ON p.account_id=a.id
    WHERE p.account_id=? AND p.recovery_hash=? AND p.revoked=0
    ON CONFLICT(token_hash) DO UPDATE SET expires=excluded.expires
    RETURNING user_id,revision`,
    credential,
    project,
    await digest(recovery),
  ).first<{ user_id: string; revision: number }>()
  if (!row) throw new CommerceError('invalid_recovery', 403)
  await assertUserActive(db, row.user_id)
  return {
    accountId: project,
    userId: row.user_id,
    scopeVersion: row.revision,
    role: 'owner',
    kind: 'personal',
    source: 'session',
    credential,
  }
}

export async function projectAction(
  db: Database,
  env: BillingEnv,
  channels: Adapters,
  policy: Policy,
  action: string,
  data: Record<string, unknown>,
) {
  if (action === 'project/create') return create(db)
  const context = await projectContext(db, data.project, data.recovery)
  if (action === 'project/checkout') return purchase(db, env, channels, policy, context, data)
  if (action === 'project/restore') {
    const access = await entitlements(db, context)
    const catalog = await offers(db, env, channels, policy, context)
    return {
      project: context.accountId,
      ...access,
      products: catalog.products.map(({ sku, amount, currency, provider }) => ({
        sku,
        amount,
        currency,
        provider,
      })),
    }
  }
  throw new CommerceError('not_found', 404)
}
