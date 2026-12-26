/**
 * [INPUT]: 独立种植数据与农场计算函数。
 * [OUTPUT]: 核验种植边界、季末、礼物引用与发布限制。
 * [POS]: 生成站本地测试。真实作物数据由站主核实。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {checkFarm,harvest} from '../src/lib/harvest.ts'

const crop={icon:0,grow:4,again:0,season:'Spring',seed:12,sell:30}
test('播种日不计生长，最后一天能收获，逾期不买种子',()=>{
  assert.deepEqual(harvest(crop,24,28,true),{dates:[28],seeds:1,cost:12,revenue:30,net:18})
  for(const day of [25,28]) assert.deepEqual(harvest(crop,day,28,true),{dates:[],seeds:0,cost:0,revenue:0,net:0})
})
test('重复播种逐轮扣成本，再生作物只扣一次，亏损保留',()=>{
  assert.deepEqual(harvest(crop,5,28,true),{dates:[9,13,17,21,25],seeds:5,cost:60,revenue:150,net:90})
  assert.equal(harvest(crop,5,28,false).net,18)
  const berry={...crop,grow:7,again:4,seed:50,sell:42}
  for(const repeat of [false,true]) assert.deepEqual(harvest(berry,5,28,repeat),{dates:[12,16,20,24,28],seeds:1,cost:50,revenue:210,net:160})
  assert.equal(harvest(berry,21,28,true).net,-8)
})
test('非法天数、收益、生日、引用、来源和样稿不能混入正式数据',()=>{
  for(const day of [0,1.3,29]) assert.throws(()=>harvest(crop,day,28,true))
  for(const invalid of [{again:-1},{grow:0},{sell:NaN},{seed:-9}]) assert.throws(()=>harvest({...crop,...invalid},1,28,true))
  const villager={icon:13,day:12,season:'Spring',loves:['root']}
  const base={sample:false,patch:'1',source:'https://example.org/test',seasons:['Spring'],days:28,crops:{root:crop},villagers:{sam:villager}}
  const verify=change=>checkFarm({...base,...change},['sam','root'],true)
  verify({})
  for(const invalid of [{sample:true},{source:'javascript:foo'},{days:0},{seasons:['Summer']},{villagers:{sam:{...villager,day:29}}},{villagers:{sam:{...villager,loves:['missing']}}}]) assert.throws(()=>verify(invalid))
})
