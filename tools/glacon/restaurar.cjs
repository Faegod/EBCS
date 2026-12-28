'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {randomUUID}=require('node:crypto')
const {copiar,banco}=require('./backup.cjs')

function validate(file,isolado=false) {
  const db=new DatabaseSync(file,{readOnly:true})
  try {
    db.exec('PRAGMA trusted_schema=OFF')
    const teste=db.prepare('PRAGMA application_id').get().application_id===1161970516
    if(teste!==isolado)
      throw Object.assign(Error('Use um banco da mesma versão do programa. Testes e campeonato são separados.'),{status:400})
    if(db.prepare('PRAGMA user_version').get().user_version!==1 ||
      db.prepare("SELECT 1 FROM sqlite_schema WHERE type IN ('trigger','view')").get())
      throw Error('Formato de banco incompatível.')
    for(const table of ['matches','servers','events','versions','replay','draft_revisions','draft_captains'])
      if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? AND type='table'").get(table))
        throw Error('O arquivo não contém o banco completo da Glacon.')
    const {data}=db.prepare("SELECT data FROM draft_revisions WHERE owner='glacon' ORDER BY version DESC LIMIT 1").get()
    const {games,teams}=JSON.parse(data)
    if(!Array.isArray(teams) || ![4,6].includes(teams.length) || !Array.isArray(games) ||
      games.length!==teams.length*(teams.length-1)/2 ||
      teams.some((t,i)=>t.id!==i+1 || !Array.isArray(t.players) || !t.name) ||
      new Set(games.map(g=>g.id)).size!==games.length ||
      games.some(g=>!Number.isInteger(g.id) || !teams[g.a-1] || !teams[g.b-1] || g.a===g.b ||
        !Array.isArray(g.stats) || !Number.isInteger(g.round)))
      throw Error('Edição inválida.')
  } finally {db.close()}
}

// Uma base ilegível não pode bloquear a recuperação. Preserve também os arquivos WAL.
function quarantine(db,folder) {
  fs.mkdirSync(folder)
  const moved=[]
  try {
    for(const suffix of ['','-wal','-shm','-journal']) {
      const file=db+suffix
      if(!fs.existsSync(file)) continue
      const dest=path.join(folder,path.basename(file))
      fs.renameSync(file,dest)
      moved.push([file,dest])
    }
  } catch(error) {
    for(const [file,dest] of moved.reverse()) fs.renameSync(dest,file)
    throw error
  }
  return ()=>{for(const [file,dest] of moved) fs.copyFileSync(dest,file,fs.constants.COPYFILE_EXCL)}
}

function checkEdition(file) {
  const {Store}=require('./live/store.cjs')
  const {Draft,publicDraft}=require('./live/draft.cjs')
  const store=new Store(file,90000,true)
  try {
    const draft=new Draft(store,true)
    draft.read('glacon')
    publicDraft(store,'glacon')
    store.db.exec('PRAGMA journal_mode=DELETE')
  } finally {store.db.close()}
}

// Só trocar com o receptor parado. A cópia preventiva é independente dos backups rotativos.
async function restore(root,source,reopen,isolado=false) {
  const db=path.join(root,'dados',banco)
  const backup=path.join(root,'backups','Antes-de-restaurar-'+randomUUID()+'.sqlite')
  const staged=db+'.'+randomUUID()+'.tmp'
  if(!path.isAbsolute(source) || !/\.sqlite$/i.test(source) ||
    path.resolve(source).toLowerCase()===db.toLowerCase()) throw Error('Selecione uma cópia .sqlite.')
  fs.mkdirSync(path.dirname(backup),{recursive:true})
  try {
    validate(source,isolado)
    await copiar(source,staged)
    validate(staged,isolado)
    checkEdition(staged)
    let previous=backup
    let rollback
    try {
      await copiar(db,backup)
    } catch(error) {
      if(fs.existsSync(db) && !/NOTADB|CORRUPT|not a database|malformed|integridade|não contém|no such table/.test(error.message+' '+error.code))
        throw error
      previous=path.join(root,'backups','Recuperacao-'+randomUUID())
      rollback=quarantine(db,previous)
    }
    if(!rollback) {
      const current=new DatabaseSync(db)
      try {
        current.exec('PRAGMA busy_timeout=2500')
        if(current.prepare('PRAGMA journal_mode=DELETE').get().journal_mode!=='delete')
          throw Error('Feche as outras instâncias antes de restaurar.')
      } finally {current.close()}
      rollback=()=>fs.copyFileSync(backup,db,fs.constants.COPYFILE_EXCL)
    }
    try {
      fs.renameSync(staged,db)
      await reopen()
    } catch(error) {
      if(!fs.existsSync(staged)) quarantine(db,path.join(root,'backups','Recusado-'+randomUUID()))
      if(!fs.existsSync(db)) rollback()
      throw error
    }
    return previous
  } finally {fs.rmSync(staged,{force:true})}
}

module.exports={validate,restore}
