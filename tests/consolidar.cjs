const {test}=require('node:test');
const assert=require('node:assert/strict');
const compile=require('../tools/consolidar.cjs');

const base={fingerprint:'test',players:[0,1,2].map(id=>({id,provisional:false}))};
function input(){
  return {fingerprint:base.fingerprint,events:[0,1].map(i=>({
    id:'e'+i,official:true,date:'2025-01-0'+(i+1),
    champion:{team:'A',roster:[0,1]},
    matches:[0,1,2].map(j=>({
      id:'m'+i+j,confirmed:true,rows:base.players.map(({id})=>({
        playerId:id,won:id!==2,rating:1.4-id/5,team:id===2?'B':'A',kills:10
      }))
    }))
  }))};
}
const run=(data,old={},day='2026-01-02')=>compile(data,base,old,day);
test('Campeões recebem uma medalha por encontro e nenhum ponto extra',()=>{
  const data=input();
  const first=run(data);
  assert.equal(first.medals.filter(m=>m.type==='mix').length,4);
  assert.equal(first.medals.filter(m=>m.type==='month').length,3);
  assert.equal(first.medals.filter(m=>m.type==='year').length,0);
  assert.deepEqual(run(data,first),first);
  assert.equal(run(data,{},'2025-01-31').medals.length,4);
  for(const event of data.events) delete event.champion;
  assert.deepEqual(run(data).closed,first.closed);
});
test('Rejeita campeões adversários e escalação incompleta',()=>{
  for(const roster of [[0,1,2],[1],[0,0]]){
    const data=input();
    data.events[0].champion.roster=roster;
    assert.throws(()=>run(data));
  }
});
test('Alteração de estatística sem impacto na pontuação também exige correção auditável',()=>{
  const data=input();
  const first=run(data);
  data.events[0].matches[0].rows[0].kills++;
  assert.throws(()=>run(data,first),/correction/);
  data.correction='Revisão do placar';
  const corrected=run(data,first);
  assert.equal(corrected.audit.length,1);
  assert.equal(first.audit.length,0);
  assert.deepEqual(run(data,corrected),corrected);
});
test('Ignora campos privados, rejeita duplicatas, simulações e vínculo sem confirmação',()=>{
  const data=input();
  data.events[0].matches[0].rows[0].private='segredo';
  assert(!JSON.stringify(run(data)).includes('segredo'));
  data.links=[{playerId:0,steamId:'76560000000000000'}];
  assert.throws(()=>run(data));
  data.links[0].confirmed=true;
  data.events[0].simulated=true;
  assert.throws(()=>run(data));
  data.events[0].simulated=false;
  data.events[0].matches[1].id=data.events[0].matches[0].id;
  assert.throws(()=>run(data));
});
