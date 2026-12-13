const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

// A amostra é gerada em memória. Nenhum arquivo ou perfil da comunidade entra nos testes.
function fixture() {
  const blank = Object.fromEntries(('kills deaths assists damage adr kast first_kills ' +
    'opening_deaths clutches k2 k3 k4 k5 hs hs_pct rating').split(' ').map(k=>[k,null]));
  const players = Array.from({length:34},(_,id)=>{
    const name=String(id);
    const rating=id===33 ? null : 1;
    const reports=rating ? [{...blank,nick:name,fotos:[1,2],relatorio:1,linha:id+1,
      rating,kd_fonte:null,observacao:null}] : [];
    return {id,name,rating:rating ? 1750 : null,aliases:[name],provisional:false,boxes:[],reports,
      summary:{...blank,kd:null,rating,tabelas:reports.length,amostras_rating:reports.length,amostras_hs:0}};
  });
  return {schema:'ebcs-1',fingerprint:'0123456789abcdef',players};
}

function openTab(store=new Map(), embedded=null, ebcsPublic=null){
  const tab = vm.createContext({
    ebcsPublic,
    document:{getElementById:()=>embedded && {textContent:JSON.stringify(embedded)}},
    sessionStorage:{
      getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)
    },
    location:{reload(){}}
  });
  for(const file of ['central-local.js','central-engine.js']){
    vm.runInContext(readFileSync(require.resolve('../'+file),'utf8'),tab);
  }
  return tab;
}
const file = data=>({size:1000,text:async()=>JSON.stringify(data)});

test('Pages abre o ranking publicado e preserva a prioridade dos arquivos locais',async()=>{
  const store=new Map();
  const data=fixture();
  const first=openTab(store,null,data).mixLocal;
  assert.equal(first.published,true);
  assert.equal(first.base.players.length,34);
  await first.load(file(data));
  const imported=openTab(store,null,data).mixLocal;
  assert.equal(imported.published,false);
  assert.notEqual(first.stateKey,imported.stateKey);
  imported.remove();
  assert.equal(openTab(store,null,data).mixLocal.published,true);
  assert.equal(openTab(store,data,data).mixLocal.published,false);
});

test('Importação e simulações ficam na aba e o fechamento limpa só o histórico local',async()=>{
  const store=new Map([['outro','ok']]);
  const initial=openTab(store);
  assert.equal(initial.mixLocal.base,null);
  await initial.mixLocal.load(file(fixture()));
  const {mixLocal,MixEngine}=openTab(store);
  assert.equal(MixEngine.players.length,34);
  assert.equal(openTab().mixLocal.base,null);
  assert.notEqual(initial.mixLocal.stateKey,mixLocal.stateKey);
  store.set(mixLocal.stateKey,'{}');
  mixLocal.remove();
  assert.deepEqual([...store],[['outro','ok']]);
});

test('Arquivos inválidos, campos inseguros e listas sem reservas elegíveis são recusados',async()=>{
  const store=new Map();
  const {mixLocal}=openTab(store);
  for(const change of [
    p=>p.name='<b>1</b>', p=>p.aliases=['<svg>'], p=>p.id=15,
    p=>p.reports[0].fotos=[], p=>p.summary.tabelas++, p=>p.rating=null
  ]){
    const data=fixture();
    change(data.players[0]);
    await assert.rejects(mixLocal.load(file(data)));
  }
  await assert.rejects(mixLocal.load({size:5*1024*1024}));
  assert.equal(store.size,0);
});

test('Arquivo incorporado permite sortear sem funções e deixa perfis sem rating fora do mix',()=>{
  const {MixEngine:m}=openTab(undefined,fixture());
  assert.equal(m.category(33),-1);
  assert.equal(m.impact(33),null);
  for(const size of [20,30]){
    const ids=m.players.slice(0,size).map(p=>p.id);
    assert.throws(()=>m.boxes([...ids.slice(1),33]));
    const rows=m.boxes(ids);
    const teams=m.draw(rows,0);
    assert.deepEqual(teams,m.draw(rows,0));
    assert.equal(m.stats(teams).balance,100);
    assert.equal(new Set(teams.flat()).size,size);
    for(const team of teams) assert(team.every((id,i)=>rows[i].includes(id)));
  }
});
