import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,parseProfile,visible,modes} from '../shared/resident.ts'
test('existing adults default to hidden, preserve inclusive intent and independent sharing',()=>{
  const w=defaults('Both')
  assert.equal(w.discover,false)
  assert.deepEqual(w.modes,modes)
  assert.deepEqual(defaults('Friendship').modes,['Social living'])
  const profile={...w,name:'Sky',gender:'Agender',pronouns:'they',attraction:'Any',occupation:'Writer',discover:true}
  assert.deepEqual(visible('a',profile,true),{id:'a',name:'Sky'})
  assert.deepEqual(visible('a',{...profile,showPronouns:true,online:true},true),{id:'a',name:'Sky',pronouns:'they',online:true})
  assert.deepEqual(parseProfile({...profile,moderator:true,role:'admin'}),profile)
})
test('reject invalid adult preferences and unknown modes',()=>{
  const profile=defaults('Dating')
  for(const change of [{min:17},{min:20.5},{min:70,max:55},{max:121},{modes:['unknown']},{modes:[]},{discover:true},{gender:2}]){
    assert.equal(parseProfile({...profile,...change}),null)
  }
})
