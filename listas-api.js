// Preencha com a origem HTTPS do serviço de listas quando o Pages estiver conectado.
globalThis.EBCS_LISTAS_PUBLICA = ''

;(() => {
  const publica = globalThis.EBCS_LISTAS_PUBLICA ||
    (location.hostname.endsWith('.github.io') || location.protocol === 'file:' ? '' : location.origin)
  function validar(valor) {
    const url = URL.canParse(valor) && new URL(valor)
    if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' &&
        ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) {
      throw new Error('Use a origem HTTPS da API ou HTTP local, sem caminho nem credenciais.')
    }
    return url.origin
  }
  async function requisitar(origem, chave, dados) {
    const destino = validar(origem)
    let resposta
    try {
      resposta = await fetch(destino + '/api/listas/admin', {
        method:dados ? 'POST' : 'GET', cache:'no-store', redirect:'error', credentials:'omit',
        referrerPolicy:'no-referrer', signal:AbortSignal.timeout(8000),
        headers:{...(chave && {Authorization:'Bearer ' + chave}), ...(dados && {'Content-Type':'application/json'})},
        body:dados ? JSON.stringify(dados) : undefined
      })
    } catch { throw new Error('Não foi possível acessar a API. Confira o endereço e o serviço de listas.') }
    const json = await resposta.json().catch(() => null)
    if (!resposta.ok || !json?.config || !Array.isArray(json.eventos)) {
      throw new Error(json?.error || 'Serviço de listas indisponível neste endereço.')
    }
    return json
  }
  globalThis.ListasAPI = {
    publica,
    get origem() { return sessionStorage.getItem('ebcs.listas.origem') || publica },
    get chave() { return sessionStorage.getItem('ebcs.listas.chave') || '' },
    async conectar(origem, chave) {
      const dados = await requisitar(origem, chave)
      sessionStorage.setItem('ebcs.listas.origem', validar(origem))
      sessionStorage.setItem('ebcs.listas.chave', chave)
      return dados
    },
    consultar() { return requisitar(this.origem, this.chave) },
    executar(dados) { return requisitar(this.origem, this.chave, dados) }
  }
})()
