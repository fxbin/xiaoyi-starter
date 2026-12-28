/**
 * [INPUT]: 站内 Worker 请求、已合并的 A7s 环境与匿名项目凭证。
 * [OUTPUT]: serverIdentity 返回受账户约束的主体和实时查权函数。
 * [POS]: 由业务路由在同源检查后调用。禁止将结果作为浏览器授权依据。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
// AUTH_IMPORT
import { entitlements, type BillingEnv } from './billing.ts'
import { bindEnvironment } from './worker.ts'
import { CommerceError } from './db.ts'
export async function serverIdentity(request: Request, env: BillingEnv, _credentials?: { project: unknown; recovery: unknown }) {
  const { db }=await bindEnvironment(request,env)
  if(request.headers.get('origin')!==new URL(request.url).origin || request.method!=='POST')throw new CommerceError('forbidden',403)
  // AUTH_CONTEXT
  return { owner: context.accountId, paid: () => entitlements(db, context) }
}
