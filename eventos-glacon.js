;(() => {
  const area = document.querySelector('#eventos-glacon')
  const origem = globalThis.ListasAPI.publica
  if (!area || !origem) return
  const dinheiro = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'})
  const dia = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  function criar(tag, texto) {
    const el = document.createElement(tag)
    if (texto != null) el.textContent = texto
    return el
  }
  function lista(pessoas) {
    const ol = criar('ol')
    for (const p of pessoas) {
      const li = criar('li')
      const nome = criar('span',p.nick)
      if (p.convidado) nome.append(criar('small',' · convidado'))
      const numero = criar('small',String(p.posicao).padStart(2,'0'))
      li.append(numero)
      if (/^https:\/\/steamcommunity\.com\/profiles\/\d+$/.test(p.perfilSteam)) {
        const link = criar('a')
        link.href = p.perfilSteam
        if (/^https:\/\/avatars(?:\.fastly)?\.steamstatic\.com\//.test(p.avatar)) {
          const img = criar('img')
          img.loading = 'lazy'
          img.width = img.height = 32
          img.alt = ''
          img.src = p.avatar
          link.append(img)
        }
        link.append(nome)
        li.append(link)
      } else li.append(nome)
      ol.append(li)
    }
    return ol
  }
  function montar(e) {
    const artigo = criar('article')
    artigo.className = 'wrap'
    artigo.dataset.evento = e.id
    artigo.dataset.versao = e.versao
    const ficha = criar('div')
    ficha.append(criar('p',dia.format(new Date(e.data+'T12:00Z'))), criar('h2',e.formato),
      criar('p',e.local+' · Brasília, DF · '+e.inicio+' às '+e.fim))
    if (e.descricao) ficha.append(criar('p',e.descricao))
    const detalhes = criar('div')
    const custos = criar('dl')
    for (const [titulo,valor] of [['Inscrição',e.valorCentavos],['Premiação',e.premioCentavos]]) {
      const item = criar('div')
      item.append(criar('dt',titulo),criar('dd',valor == null ? 'A definir' : dinheiro.format(valor/100)))
      custos.append(item)
    }
    const abrir = criar('details')
    abrir.append(criar('summary',`Inscritos (${e.jogadores.length}/${e.capacidade}) · Reservas (${e.reservas.length})`),
      lista(e.jogadores))
    if (e.reservas.length) abrir.append(criar('h3','Reservas'), lista(e.reservas))
    detalhes.append(custos, abrir)
    artigo.append(ficha,detalhes)
    return artigo
  }
  let ocupado = false
  async function atualizar() {
    if (ocupado || document.hidden) return
    ocupado = true
    try {
      const resposta = await fetch(origem+'/api/listas/eventos',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(7000)})
      if (!resposta.ok) return
      const dados = await resposta.json()
      if (dados.schema !== 'ebcs-eventos-1') return
      const antigos = new Map(Array.from(area.children,el => [el.dataset.evento,el]))
      for (const e of dados.eventos) {
        const anterior = antigos.get(e.id)
        antigos.delete(e.id)
        if (anterior?.dataset.versao === String(e.versao)) continue
        const novo = montar(e)
        if (anterior) {
          novo.querySelector('details').open = anterior.querySelector('details').open
          const foco = anterior.contains(document.activeElement)
          anterior.replaceWith(novo)
          if (foco) novo.querySelector('summary').focus({preventScroll:true})
        } else {
          const seguinte = Array.from(area.children).find(el => el.dataset.inicio > e.data + e.inicio)
          area.insertBefore(novo, seguinte ?? null)
        }
        novo.dataset.inicio = e.data + e.inicio
      }
      for (const el of antigos.values()) el.remove()
      area.hidden = !area.childElementCount
    } catch { /* O site estático continua disponível sem o serviço de listas. */ }
    finally { ocupado = false }
  }
  atualizar()
  document.addEventListener('visibilitychange',atualizar)
  setInterval(atualizar,15000)
})()
