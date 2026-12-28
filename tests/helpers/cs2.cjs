// Dados sintéticos restritos aos testes de integração em loopback.
const matchStart='World triggered "Match_Start" on "de_mirage"'
const announcement='"Console<0>" say ">>> LIVE LIVE LIVE <<<"'
module.exports={
  fields:{action:'server',name:'Teste isolado',ip:'192.168.10.20',port:27015,active:true,organization:'Teste',baseUrl:'http://localhost'},
  game:{action:'bind',championship:'Teste local',reference:'Rodada de teste',mode:'live',delay:0,format:1,
    teams:[{name:'Equipe A'},{name:'Equipe B'}],ct:0,map:'de_mirage'},
  matchStart,announcement,
  start:[announcement,'World triggered "Restart_Round_(1_second)"',matchStart].join('\n'),
  frag:'"Teste<1><STEAM_ID_LAN><CT>" killed "Teste<2><STEAM_ID_LAN><TERRORIST>" with "ak47" (headshot)',
  win:'Team "CT" triggered "SFUI_Notice_CTs_Win" (CT "1") (T "0")',
  over:'Game Over: competitive de_mirage score 1:0 after 2 min'
}
