/**
 * [INPUT]: 站主绑定的 CAP_DB、CAP_OBJECTS 和经服务端核验的购买主体。
 * [OUTPUT]: 隔离读写、匿名凭据、人工授权与实时商业权益查询。
 * [POS]: 仅在服务端调用。没有公开的授予接口，不接受客户端指定主体。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { policy, access } from './policy.mjs'
const key = (value) => {
  if (typeof value !== 'string' || !/^[\w-][\w.-]{0,127}$/.test(value)) throw Error('Invalid resource key')
  return value
}
async function digest(secret) {
  const bytes = new TextEncoder().encode(secret)
  const hashed = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hashed), (b) => b.toString(16).padStart(2, '0')).join('')
}
const sizeLimit = 8 * 1024 * 1024
const features = policy.entitlements
const standalone = access === 'anonymous'

export function services({ CAP_DB: db, CAP_OBJECTS: bucket }) {
  if (policy.storage.database && !db) throw Error('CAP_DB missing')
  if (policy.storage.objects && !bucket) throw Error('CAP_OBJECTS missing')
  const query = (sql, ...values) => db.prepare(sql).bind(...values)
  function scoped(owner, paid) {
    key(owner)
    const row = (sql, name, ...rest) => query(sql, owner, key(name), ...rest)
    const path = (name) => 'private/' + owner + '/' + key(name)
    return {
      ...(policy.storage.database
        ? {
            records: {
              async get(name) {
                const value = await row('SELECT body FROM xy_records WHERE owner=? AND name=?', name).first()
                return value ? JSON.parse(value.body) : null
              },
              async put(name, value) {
                const json = JSON.stringify(value)
                if (!json || new TextEncoder().encode(json).length > 65536)
                  throw Error('Expected at most 64 KiB JSON')
                await row(
                  'INSERT INTO xy_records VALUES(?,?,?) ON CONFLICT(owner,name) DO UPDATE SET body=excluded.body',
                  name,
                  json,
                ).run()
              },
              async remove(name) {
                await row('DELETE FROM xy_records WHERE owner=? AND name=?', name).run()
              },
            },
          }
        : {}),
      ...(policy.storage.objects
        ? {
            objects: {
              async put(name, bytes) {
                if (!(bytes instanceof Uint8Array) || bytes.byteLength > sizeLimit)
                  throw Error('Expected up to 8 MiB bytes')
                await bucket.put(path(name), bytes)
              },
              async get(name) {
                const result = await bucket.get(path(name))
                return result ? new Uint8Array(await result.arrayBuffer()) : null
              },
              async remove(name) {
                await bucket.delete(path(name))
              },
            },
          }
        : {}),
      ...(features
        ? {
            async allowed(name) {
              key(name)
              if (access === 'commerce') return (await paid()).features.includes(name)
              return Boolean(
                await row(
                  'SELECT 1 FROM xy_grants WHERE owner=? AND name=? AND expires>unixepoch()',
                  name,
                ).first(),
              )
            },
          }
        : {}),
    }
  }
  async function verify(secret) {
    if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) throw Error('Unauthorized')
    const data = await query(
      'SELECT owner FROM xy_sessions WHERE fingerprint=? AND expires>unixepoch()',
      await digest(secret),
    ).first()
    if (!data) throw Error('Unauthorized')
    return data.owner
  }
  return {
    ...(standalone
      ? {
          async issue() {
            const owner = crypto.randomUUID()
            const secret = (crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '')
            await query(
              'INSERT INTO xy_sessions VALUES(?,?,unixepoch()+2592000)',
              await digest(secret),
              owner,
            ).run()
            return { owner, secret }
          },
          async resume(secret) {
            return scoped(await verify(secret))
          },
          async revoke(secret) {
            await verify(secret)
            await query('DELETE FROM xy_sessions WHERE fingerprint=?', await digest(secret)).run()
          },
        }
      : policy.auth
        ? {
            async fromVerifiedSession(resolve) {
              // resolve 只能由服务端注入，必须在每个请求内重新核对。
              if (typeof resolve !== 'function') throw Error('Missing server identity adapter')
              const { owner, paid } = await resolve()
              if (access === 'commerce' && typeof paid !== 'function') throw Error('Missing ledger')
              return scoped(owner, paid)
            },
          }
        : { forOwner: (owner) => scoped(owner) }),
    ...(features && access !== 'commerce'
      ? {
          async grant(owner, name, expires) {
            if (!Number.isSafeInteger(expires) || expires <= Date.now() / 1000)
              throw Error('Expected future epoch seconds')
            await query(
              'INSERT INTO xy_grants VALUES(?,?,?) ON CONFLICT(owner,name) DO UPDATE SET expires=excluded.expires',
              key(owner),
              key(name),
              expires,
            ).run()
          },
          async withdraw(owner, name) {
            await query('DELETE FROM xy_grants WHERE owner=? AND name=?', key(owner), key(name)).run()
          },
        }
      : {}),
  }
}
