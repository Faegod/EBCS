'use strict'
;(() => {
  if (!globalThis.EBCSAcesso?.admin()) return
  const $ = id => document.getElementById(id)
  const api = globalThis.ListasAPI
  const perfis = [...globalThis.ebcsPublic.players].sort((a,b) => a.name.localeCompare(b.name,'pt-BR'))
  const moeda = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'})
  const valor = centavos => centavos == null ? 'a definir' : moeda.format(centavos/100)
  const horario = new Intl.DateTimeFormat('pt-BR', {
    timeZone:'America/Sao_Paulo', dateStyle:'short', timeStyle:'medium'
  })
  let ocupado = false
  let alterado = false

  function criar(tag, texto) {
    const el = document.createElement(tag)
    if (texto != null) el.textContent = texto
    return el
  }
  function botao(titulo, acao) {
    const el = criar('button',titulo)
    el.type = 'button'
    el.onclick = acao
    return el
  }
  function avisar(texto, erro = false) {
    const el = $('mensagem')
    el.textContent = texto
    el.classList.toggle('erro',erro)
    if (erro) el.scrollIntoView({block:'nearest'})
  }
  async function executar(tarefa, mensagem) {
    if (ocupado) return
    ocupado = true
    $('conteudo').setAttribute('aria-busy','true')
    avisar('Consultando o serviço de listas…')
    try {
      const sucesso = await tarefa()
      avisar(sucesso || mensagem)
    } catch (erro) {
      avisar(erro.message || 'Confira a conexão com o serviço de listas.', true)
    } finally {
      ocupado = false
      $('conteudo').removeAttribute('aria-busy')
    }
  }

  function adicionar(nick = '', id = null) {
    const linha = criar('div')
    linha.className = 'vinculo'
    const nome = criar('label','Apelido na lista')
    const input = criar('input')
    input.required = true
    input.maxLength = 80
    input.value = nick
    nome.append(input)
    const perfil = criar('label','Cadastro da EBCS')
    const select = criar('select')
    select.required = true
    select.add(new Option('Escolher perfil',''))
    for (const p of perfis) select.add(new Option(p.name + ' · ID ' + p.id,p.id))
    select.value = id ?? ''
    perfil.append(select)
    linha.append(nome,perfil,botao('Remover',() => {
      linha.remove()
      alterado = true
      $('adicionar').focus()
    }))
    $('apelidos').append(linha)
    return input
  }
  $('adicionar').onclick = () => {
    alterado = true
    adicionar().focus()
  }
  $('configurar').oninput = () => { alterado = true }
  $('configurar').onsubmit = event => {
    event.preventDefault()
    executar(async () => {
      const apelidos = Object.create(null)
      for (const linha of $('apelidos').children) {
        const nome = linha.querySelector('input').value.normalize().trim().replace(/\s+/g,' ').toLowerCase()
        if (!nome || Object.hasOwn(apelidos,nome)) throw new Error('Use um apelido diferente em cada linha.')
        apelidos[nome] = Number(linha.querySelector('select').value)
      }
      const dados = await api.executar({acao:'configurar', grupo:$('grupo').value.trim(),
        organizadores:$('organizadores').value.split('\n').map(id => id.trim()).filter(Boolean),
        apelidos, pausado:$('pausado').checked})
      alterado = false
      exibir(dados)
      $('opcoes').open = false
      $('opcoes').querySelector('summary').focus()
    }, 'Configurações salvas')
  }

  function inscritos(evento) {
    const lista = criar('details')
    lista.append(criar('summary', `Jogadores (${evento.jogadores.length}/${evento.capacidade}) · Reservas (${evento.reservas.length})`))
    for (const [titulo, jogadores] of [['Jogadores',evento.jogadores],['Reservas',evento.reservas]]) {
      lista.append(criar('p', titulo))
      if (!jogadores.length) lista.append(criar('p','Sem inscrições'))
      const ol = criar('ol')
      for (const item of jogadores) {
        const li = criar('li')
        const cadastro = item.playerId == null ? 'Sem vínculo' : item.nomeCadastro || 'ID ' + item.playerId
        li.append(criar('span',item.posicao), criar('div',item.nick + (item.convidado ? ' (convidado)' : '')),criar('span',cadastro))
        ol.append(li)
      }
      lista.append(ol)
    }
    return lista
  }
  function resumo(e) {
    return `${e.formato === 'quadrangular' ? 'Quadrangular' : 'Sextangular'} · ${e.data.split('-').reverse().join('/')} · ${e.inicio} às ${e.fim}`
  }
  function detalhes(e, elemento) {
    elemento.append(criar('h3',resumo(e)),criar('p','Glacon · Premiação ' + valor(e.premioCentavos) + ' · Inscrição ' + valor(e.valorCentavos)))
    if (e.descricao) elemento.append(criar('p',e.descricao))
    elemento.append(inscritos(e))
  }
  function montarEvento(e) {
    const artigo = criar('article')
    detalhes(e,artigo)
    artigo.append(criar('p',`${e.publicado ? 'Publicado' : 'Privado'} · ${e.vagas} vagas livres · Versão ${e.versao}`),
      criar('time','Atualizado em ' + horario.format(new Date(e.atualizadoEm))))
    const acoes = criar('div')
    acoes.className = 'linha'
    const destino = api.origem === api.publica ? 'site' : 'serviço de listas'
    const publicar = botao(e.publicado ? 'Retirar do '+destino : 'Publicar no '+destino, () => {
      if (!e.publicado && !confirm('Confira a descrição e os nomes. Publicar este evento e as próximas atualizações da lista no '+destino+'?')) return
      executar(async () => {
        exibir(await api.executar({acao:'publicar',id:e.id,versao:e.versao,publicado:!e.publicado}))
        document.getElementById('publicar-' + e.id)?.focus()
      },e.publicado ? 'Evento retirado do '+destino : 'Evento publicado no '+destino)
    })
    publicar.id = 'publicar-' + e.id
    const versoes = criar('div')
    versoes.className = 'versoes'
    versoes.hidden = true
    const historico = botao('Histórico',() => {
      if (!versoes.hidden) {
        versoes.hidden = true
        historico.setAttribute('aria-expanded','false')
        return
      }
      executar(async () => {
        const dados = await api.executar({acao:'historico',id:e.id})
        versoes.replaceChildren()
        for (const item of dados.historico.slice().reverse()) {
          const linha = criar('details')
          linha.append(criar('summary',`Versão ${item.versao} · ${horario.format(new Date(item.atualizadoEm))}`))
          detalhes(item,linha)
          versoes.append(linha)
        }
        versoes.hidden = false
        historico.setAttribute('aria-expanded','true')
      },'Histórico carregado')
    })
    historico.setAttribute('aria-expanded','false')
    acoes.append(publicar,historico)
    artigo.append(acoes,versoes)
    return artigo
  }
  function exibir({config,eventos,atividade,conectorConfigurado}) {
    $('conector').textContent = !conectorConfigurado ? 'Conector do WhatsApp ainda não configurado' :
      !atividade ? 'Conector habilitado. Aguardando a primeira lista.' :
      'Última lista do conector em ' + horario.format(new Date(atividade.instante)) + ' · ' +
        (atividade.motivo || (atividade.status === 'criado' ? 'Evento criado' : 'Lista atualizada'))
    $('destino').textContent = api.origem === api.publica ? '' :
      'Esta página inicial não usa a API conectada. A publicação ficará disponível na API. Configure EBCS_LISTAS_PUBLICA em listas-api.js para exibi-la no site.'
    $('gestao').hidden = false
    $('estado').textContent = 'Conectada'
    $('situacao').textContent = config.pausado ? 'Leitura pausada' : 'Leitura ativa'
    if (!alterado) {
      $('grupo').value = config.grupo
      $('organizadores').value = config.organizadores.join('\n')
      $('pausado').checked = config.pausado
      $('apelidos').replaceChildren()
      for (const [nick,id] of Object.entries(config.apelidos)) adicionar(nick,id)
    }
    $('eventos').replaceChildren(...eventos.slice().reverse().map(montarEvento))
    if (!eventos.length) $('eventos').append(criar('p','Nenhum evento neste grupo. Cole a lista da Glacon para abrir o primeiro mix.'))
    $('enviar').disabled = config.pausado
    $('enviar').textContent = config.pausado ? 'Leitura pausada' : 'Importar lista'
  }
  $('importar').onsubmit = event => {
    event.preventDefault()
    const modo = $('modo').value
    if (modo === 'corrigir' && !confirm('Substituir a lista completa? Quem estiver ausente nesta versão será removido.')) return
    executar(async () => {
      if (alterado) throw new Error('Salve as configurações do bot antes de importar a lista.')
      const instante = $('instante').value
      const dados = await api.executar({acao:'importar',modo,texto:$('texto').value,
        instante: instante ? instante + '-03:00' : undefined})
      exibir(dados)
      const {status,motivo} = dados.resultado
      if (status === 'revisao' || status === 'ignorado') throw new Error(motivo || 'Confira a lista.')
      $('importar').reset()
      $('atualizar').focus()
      return status === 'criado' ? 'Evento criado. Revise os dados antes de publicar.' : 'Lista atualizada'
    })
  }
  $('atualizar').onclick = () => executar(async () => {
    exibir(await api.consultar())
  },'Eventos atualizados')
  function conectar(inicial) {
    executar(async () => {
      const origem = $('origem').value.trim()
      const chave = $('chave').value.trim() || (origem === api.origem ? api.chave : '')
      try {
        const dados = inicial ? await api.consultar() : await api.conectar(origem,chave)
        alterado = false
        exibir(dados)
        $('origem').value = api.origem
        $('aviso-chave').textContent = api.chave ? 'Chave em uso nesta aba' : ''
        $('conexao').open = false
        if (!inicial) $('conexao').querySelector('summary').focus()
      } catch (erro) {
        $('conexao').open = true
        $('gestao').hidden = true
        $('estado').textContent = 'Sem conexão'
        throw erro
      } finally {
        $('chave').value = ''
      }
    },'')
  }
  $('conectar').onsubmit = event => {
    event.preventDefault()
    conectar(false)
  }
  $('painel').hidden = false
  $('origem').value = api.origem || ''
  conectar(true)
})()
