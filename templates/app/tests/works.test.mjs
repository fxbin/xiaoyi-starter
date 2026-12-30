/**
 * [INPUT]: 生成器下发的应用服务、临时内存 SQLite 与虚构内容。
 * [OUTPUT]: 验证 UTF-8 JSON、凭证隔离、定时封存、限长、撤销与关闭协作的行为。
 * [POS]: 不依赖浏览器或真实云端数据库。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {openStore} from '../server/local.mjs'
import {handleWork} from '../server/works.mjs'
import config from '../site.config.json' with { type:'json' }

test('separate read, note and revocation capabilities',async t=>{
  const db=openStore(true)
  t.after(()=>db.close())
  const origin='http://127.0.0.1:5000'
  const flags={...config.studio,collaboration:true,scheduledUnlock:true}
  const post=(path,data,host=origin,type='application/json')=>handleWork(new Request(origin+'/api/works'+path,{
    method:'POST',headers:{origin:host,'content-type':type},body:data instanceof Uint8Array?data:JSON.stringify(data)
  }),db,flags,origin)
  const work={title:'Example title',detail:'Private address',slug:flags.pages[0].slug,palette:'iris'}
  for(const invalid of [{...work,title:' '},{...work,opens:1},{...work,role:'owner'},{...work,detail:'x'.repeat(6000)}]){
    assert.equal((await post('',invalid)).status,400)
  }
  assert.equal((await post('',work,'https://other.invalid')).status,400)
  for(const type of ['Application/JSON','application/json ; charset=utf-8']){
    assert.equal((await post('',work,origin,type)).status,201)
  }
  assert.equal((await post('',work,origin,'text/plain')).status,400)
  const invalidBytes=new TextEncoder().encode(JSON.stringify(work))
  invalidBytes[invalidBytes.indexOf('E'.charCodeAt(0))]=255
  assert.equal((await post('',invalidBytes)).status,400)
  const result=await post('',{...work,opens:Date.now()+60000})
  assert.equal(result.status,201)
  const {path,owner,invite}=await result.json()
  const guest=invite.split('#')[1], viewer=path.split('#')[1]
  for(const token of [viewer,guest,owner]){
    assert(!JSON.stringify(db.prepare('SELECT * FROM works').first()).includes(token))
    if(token!==owner)assert.equal((await post('/revoke',{token})).status,404)
    if(token!==viewer)assert.equal((await post('/read',{token})).status,404)
    if(token!==guest)assert.equal((await post('/note',{token,note:'hello'})).status,404)
  }
  assert.equal((await post('/note',{token:guest,note:'A wish'})).status,201)
  const locked=await post('/read',{token:viewer})
  assert.equal(locked.status,423)
  assert.deepEqual(Object.keys(await locked.json()),['opens'])
  db.prepare('UPDATE works SET opens=0').run()
  const view=await post('/read',{token:viewer})
  assert.match(view.headers.get('cache-control'),/no-store/)
  assert.match(view.headers.get('x-robots-tag'),/noindex/)
  assert.deepEqual(await view.json(),{work,notes:['A wish']})
  assert.equal((await post('/revoke',{token:owner})).status,200)
  assert.equal((await post('/read',{token:viewer})).status,404)
  assert.equal((await post('/note',{token:guest,note:'again'})).status,404)
  flags.collaboration=false
  flags.scheduledUnlock=false
  assert.equal((await post('',{...work,opens:Date.now()+10000})).status,400)
  assert.equal((await (await post('',work)).json()).invite,null)
})
