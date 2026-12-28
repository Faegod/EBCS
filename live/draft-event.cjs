'use strict'

// Os vínculos anteriores à mudança de nome continuam na mesma edição.
const title='BootCamp Natalino'
const titles=[title,'Draft EBCS']
const teamName=nick=>'Time '+nick.toUpperCase()

// Vínculos manuais antigos guardam "Time 1" etc. em vez do ID do time.
function teamId(teams,name) {
  return teams.find(t=>t.name===name)?.id
    ?? teams.find(t=>'Time '+t.id===name)?.id
    ?? teams.find(t=>t.players.length && teamName(t.players[0].nick)===name)?.id
}

module.exports={title,titles,teamName,teamId}
