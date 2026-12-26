/**
 * [INPUT]: 当前生成站的行业校验器和独立的最小样本。
 * [OUTPUT]: 验证演示发布拦截、版本更新和配方完整性。
 * [POS]: 生成站离线测试，不访问引用页面。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkCatalog } from '../src/render/profile.ts'

function fixture() {
  const base={place:'Hill',patch:'1',icon:'ore',source:'https://example.org/notes'}
  return {sample:false,patch:'1',platform:'Desktop',featured:['sword'],items:{
    ore:{...base},sword:{...base,icon:'sword',recipe:{station:'Camp',needs:{ore:2}}}
  }}
}
const check=(data,live=true)=>checkCatalog(data,['ore','sword'],live)
test('拒绝演示上线、未核版本及无出处',()=>{
  const g=fixture()
  check(g)
  g.sample=true
  check(g,false)
  assert.throws(()=>check(g),/Demo/)
  g.sample=false
  g.items.ore.patch='0'
  check(g,false)
  assert.throws(()=>check(g),/Recheck/)
  g.items.ore.patch='1'
  g.items.ore.source='javascript:alert(1)'
  assert.throws(()=>check(g),/HTTPS/)
})
test('拒绝不存在的物品、错误用量、缺少条目与未知图标',()=>{
  const g=fixture()
  for(const needs of [{ore:0},{ore:1.1},{missing:1},{sword:1},{ore:100000},{}]){
    g.items.sword.recipe.needs=needs
    assert.throws(()=>check(g),/ingredient|recipe/)
  }
  g.items.sword.recipe.needs={ore:1}
  g.items.ore.icon='constructor'
  assert.throws(()=>check(g),/icon/)
  delete g.items.ore
  assert.throws(()=>check(g),/index mismatch/)
})
