# EBCS — Elite Brasiliense de Counter-Strike

## Testar o aplicativo sem alterar o campeonato

Na branch `testes/glacon`, execute `node tools/gerar-glacon.cjs --teste` com Node 26 no Windows x64 e o compilador do .NET Framework. O gerador salva um **executável completo** na área de trabalho. Leve só esse arquivo para a Glacon. Abra com dois cliques, crie um PIN de quatro números e clique em **Salvar e iniciar** e **Abrir painel da organização**.

O executável prepara os componentes em `%LOCALAPPDATA%\EBCS-Glacon-Teste` na conta do Windows que o abriu. Ao reabrir, ele repara os arquivos do programa e mantém os dados, o PIN, as chaves e os backups da conta.

O gerador também cria uma pasta portátil e um ZIP. Se usar essa opção, extraia tudo e mantenha o executável de **app** junto dos demais arquivos. Essa cópia guarda os dados na pasta extraída. Para transferir dados entre as duas versões de teste, use **Backups → Salvar cópia** na antiga e **Carregar backup** na nova após criar o PIN. Para conferir cada formato em um ambiente descartável, rode `node tools/testar-glacon-portatil.cjs caminho-do-arquivo` com o EXE completo ou o ZIP.

O teste usa a porta local 18770, uma cópia dos cadastros públicos de `draft.json` e um banco novo sem placares. PIN, chaves, rascunhos e backups ficam separados. A recepção das arenas e a publicação no GitHub e Supabase ficam bloqueadas. Para testar estatísticas, use a importação de logs ou preencha uma súmula na cópia de teste. Mantenha os arquivos privados fora do repositório.

O instalador, o gerador sem `--teste` e os scripts de operação da Glacon são destinados ao ambiente oficial. Use apenas as versões de teste durante o campeonato.

[Conheça a comunidade](https://faegod.github.io/EBCS/)

Apresentação pública dos mixes de CS2 da Glacon em Brasília. Abra `index.html` no navegador para testar localmente. O GitHub Pages publica a raiz da branch `main`. Os caminhos são relativos para funcionar em `/EBCS/`.

## Aplicativo da organização

Para operar jogos reais, use o [EBCS Glacon para Windows](tools/glacon/LEIA-ME.txt). O executável administra o receptor, rede, PIN, chaves locais e cópias do SQLite. O painel da organização cria competições, confirma equipes por Steam, acompanha partidas e oferece o Acervo. A publicação é opcional e inicia desligada.

Para montar o instalador em Windows x64 com Node 26, compilador do .NET Framework e GitHub CLI portátil, use `node tools/gerar-glacon.cjs` com a base inicial em `%USERPROFILE%\.ebcs\draft`. A pasta e o ZIP ficam fora da raiz pública. Confira o ZIP com `node tools/testar-glacon.cjs caminho-do-zip`. Para incluir logs privados antigos, use `node tools/gerar-glacon.cjs pasta-de-saida pasta-dos-logs`. O segundo argumento é opcional e aceita arquivos de uma partida no padrão `AAAA_MM_DD_HHMMSS.log`. Eles ficam disponíveis apenas no acervo local autenticado. Uma atualização preserva o banco instalado. Não use o pacote para distribuir o banco de um evento em andamento.

## Mirage em 3D no navegador

Abra a [prévia da Mirage](draft.html?mirage=1#acervo) ou selecione **Ver Mirage em 3D** no Acervo. O celular e o computador carregam uma partida real de 23 rounds, com jogadores numerados e equipes anônimas, separada da classificação. A prévia começa no sexto round. Escolha o round 1 para assistir desde o início.

O visualizador usa a maquete do Ângulo simplificada (1,90 MB), personagens geométricos e poses recriadas. As câmeras Diretor, Seguir, Olhos e Livre compartilham o relógio e as estatísticas com o 2D. Toque no número de um jogador para segui-lo, arraste para girar a câmera e use a pinça para ajustar a distância. Na câmera Livre, arraste para deslocar a vista. Se o navegador não conseguir iniciar o WebGL, a partida continua disponível em 2D.

Em **Assistir em 3D** na súmula da Mirage, selecione a demo daquela partida. O leitor confere mapa, placar e os dez pares de abates e mortes agrupados por equipe. A prévia anônima é independente das súmulas. Esta versão do site não hospeda as demos originais nem os arquivos extraídos do CS2.

### Preparação da versão web

- `tools/otimizar-mirage.mjs` usa `meshoptimizer@1.3.0` no Node para reduzir a malha do GLB da Mirage do projeto Ângulo, quantizar e comprimir o mapa.
- `node tools/previa-mirage.mjs "D:\Replay CS2" "pasta da partida importada"` lê o Replay local, recorta a fase de compra e gera apenas os campos de jogo necessários em `assets/mirage/preview.bin` (1,79 MB). Selecione uma partida autorizada para demonstração e confira o conteúdo antes de publicar.
- A pasta `assets/mirage` contém um pacote reduzido de Three.js 0.188.0 e o leitor WebAssembly de `@counterstrat/demoparser@0.2.0`, com suas licenças. O WebAssembly só é carregado ao escolher uma demo local. A prévia usa amostras a 16 Hz e o leitor local a 8 Hz, com interpolação entre posições próximas.

## Replay em 3D nos outros mapas

O [patch de integração do Replay CS2](tools/replay-cs2/integracao.patch) contém as mudanças no código do player local, incluindo os testes e o utilitário de compactação. Ele se aplica à versão anterior à integração com a EBCS. Quem já tem o player atualizado pode pular esta etapa. Para atualizar outra cópia da mesma versão, faça um backup, abra o PowerShell na pasta do player e substitua o caminho abaixo pelo local do patch. Execute a aplicação somente se a conferência passar.

```powershell
$patch = 'C:\caminho\EBCS\tools\replay-cs2\integracao.patch'
git apply --check $patch
if ($LASTEXITCODE -eq 0) { git apply $patch }
npm test
```

No computador que contém o Replay CS2 atualizado, execute `Abrir Replay CS2.cmd` e selecione **Assistir em 3D** no histórico ou no [Acervo](draft.html#acervo). O navegador pode pedir acesso ao player local em `http://127.0.0.1:3217`.

O 3D usa exclusivamente gravações `.dem` do CS2. Se a demo ainda não estiver na biblioteca, clique em **Escolher arquivo .dem**. O player copia o arquivo para a pasta local de demos e prepara os dados. Para um arquivo já listado, use **Preparar**. Confirme a gravação depois da conferência do mapa, do placar e dos dez pares de abates e mortes por equipe. Sem estatísticas completas ou sem uma demo correspondente, a partida não abre em 3D.

As câmeras Livre, Seguir, Olhos e Diretor usam o mesmo relógio do radar 2D do player. As posições e os eventos vêm da demo. As poses são recriadas a partir dos movimentos e ações. **P** abre o placar no player incorporado e **Tab** navega pelos controles.

Nos outros mapas, o celular exibe orientações para usar o computador que contém o player. **Assistir em 2D** continua disponível separadamente.

## Replay em 2D

Abra o [Acervo](draft.html#acervo), escolha uma partida encerrada e selecione **Assistir em 2D**. A mesma opção aparece na súmula do mapa no histórico. Os jogos 5, 11, 12 e 13 do BootCamp Natalino têm replays estáticos conferidos com as súmulas. Para arquivos avulsos, use **Abrir .log ou .dem em 2D**. A leitura acontece no dispositivo, sem upload e sem mudar a classificação. Logs da Glacon têm limite de 12 MB. Ao abrir um log pela súmula com os dados de referência, o leitor verifica a data, o mapa, os elencos e o placar.

O leitor de demos aceita arquivos de CS2 descompactados de até 768 MB em Ancient, Anubis, Cache, Dust II, Inferno, Mirage e Nuke. O processamento de uma demo grande pode exigir mais de 1 GB de memória disponível. Em celulares com pouca memória, prefira a prévia processada ou abra o arquivo em um computador. Uma demo da Mirage também habilita a troca para 3D.

Use a barra de tempo, as setas, a velocidade ou a lista de rounds. **Ir à primeira ação** avança até a primeira posição de combate. **Estatísticas** alterna os dois times. Selecione um jogador para acompanhar vida, última arma conhecida, C4 e cegueira. Na Nuke, as setas junto aos nicks identificam o andar da última posição. O modo automático segue o jogador selecionado ou a ação mais recente. Também é possível fixar um piso.

O replay usa os eventos do servidor da Glacon a partir do anúncio LIVE ou BOA SORTE e do início oficial da partida. O relógio exclui a compra antes de cada round. O log registra posições em ações de combate e a coordenada de detonação das granadas. Entre duas amostras próximas, o radar interpola o movimento por até quatro segundos. Depois disso o marcador perde opacidade. Antes da primeira posição, o jogador aparece apenas nas estatísticas. A duração da cegueira vem do log. Os outros efeitos usam tempos aproximados. Trajetórias contínuas exigem uma demo `.dem`.

Os seis radares enviados para a EBCS estão em `assets/radar/` junto à vista superior da maquete da Mirage do Ângulo. O módulo `replay-fx.js` vem de `public/map/grenade-effects.js` do mesmo projeto. A Nuke usa o limite de altitude do CS2, com piso inferior para Z abaixo de −495.

O receptor atualizado prepara o replay ao encontrar um log compatível em uma súmula encerrada. Apenas eventos de jogo, nomes de equipes e nicks cadastrados entram na projeção pública. Jogadores sem vínculo aparecem numerados. Logs brutos e registros antigos da LAN continuam privados. A publicação permanece opcional. Na LAN e no Supabase, a projeção compactada acompanha a súmula. Se o Supabase já tiver a mesma versão sem replays, eles entram na próxima revisão. No GitHub, a branch `draft-dados` recebe cada arquivo em `replays/` antes de atualizar a referência na agenda.

Para reconstruir o catálogo estático de uma edição anterior ao receptor atualizado, use `node tools/exportar-replays.cjs CAMINHO_DA_SUMULA_PUBLICA ID CAMINHO_DO_LOG` com todos os pares de IDs e arquivos da edição. O comando substitui `replay-catalog.js` e gera apenas dados de jogo em `assets/replays/`. Confira o diff e os arquivos antigos antes de publicar. Valide com `node --test tests/replay.cjs tests/browser/replay.cjs`.

## Acesso e gestão da Glacon

Para testar o site completo com Node 26, execute `node agente/servidor.cjs` e abra [a EBCS local](http://127.0.0.1:8765/EBCS/). Em **Entrar**, escolha **Continuar como visitante** para explorar a simulação sem conta ou use `admin` como usuário e senha para abrir o painel. O controle de acesso por aba é provisório. Não exponha o protótipo à internet.

O painel reúne as listas do WhatsApp, a configuração de partidas ao vivo, a transmissão e os controles da simulação. No protótipo padrão, o login ativa a gestão local de listas e partidas. Serviços externos ou iniciados com chaves próprias continuam exigindo essas credenciais. O [guia do agente](agente/README.md) explica o conector, as regras e a publicação. O [guia da transmissão](live/README.md) detalha a API das partidas.

## Apresentar a Central do mix

1. Na simulação, procure o nick de um participante e escolha **Esse sou eu**. A inscrição de R$ 57 inclui R$ 40 da Glacon, R$ 15 para a premiação e R$ 2 para a organização. Confirmar presença não registra pagamento.
2. Entre pelo painel e abra **Simulação** e escolha quadrangular ou sextangular. Cada edição mantém sua própria lista e seu histórico. Use **Reiniciar** para limpar apenas a edição exibida.
3. Abra o perfil de um inscrito para chamar o primeiro reserva ou mudar uma confirmação. Simule o lembrete e as respostas do WhatsApp. A lista só fecha depois de todos confirmarem.
4. Gere as caixas, confira os nomes e faça os ajustes necessários. Aprove e sorteie os times, depois as arenas e os mapas. O **Modo TV** também permite avançar durante a apresentação.
5. Para demonstrar o histórico, troque dois jogadores da mesma caixa, confira o efeito previsto e informe um motivo. Em **Histórico**, compare versões e confira o cálculo de um sorteio pela semente salva.
6. Use **Gerar imagem** para baixar a escalação simulada em PNG.

### Apresentar a LIVE

Abra [LIVE](jogador.html#live) logo abaixo de **Sorteio**. Escolha **Quadrangular** ou **Sextangular** na própria LIVE. Cada formato usa seus mapas sorteados, quando disponíveis. A troca pausa a simulação e mantém o progresso de cada formato sem alterar a edição na Central.

O quadrangular abre no fim da primeira rodada. O sextangular abre na segunda, com a primeira já computada. A faixa vermelha marca o 5º e o 6º lugares. Quem terminar nessas posições após a quinta rodada sai da disputa. Em ambos os formatos, o saldo de rounds (SR) aparece em verde quando positivo e vermelho quando negativo. O zero fica neutro.

Escolha uma partida e clique em **Próximo round** para ver um placar fechar e os pontos entrarem na tabela. **Iniciar simulação** avança a cada três segundos. **Encerrar rodada** leva ao próximo mapa. O **Histórico de partidas** destaca o vencedor de cada mapa em verde e o campeão em dourado. O placar decisivo de cada semifinal indica quem avançou e por quantos mapas. Abra um placar para rever as estatísticas.

Na fase de pontos, a partida termina com 13 rounds vencidos ou empate em 12 a 12. Só partidas encerradas entram na classificação. Vitória vale 3 pontos, empate vale 1 e derrota vale 0. O saldo de rounds desempata.

Para apresentar o mata-mata, use **Simular fase de pontos** ou deixe a reprodução seguir até a última rodada. A classificação fica congelada e o chaveamento recebe os quatro primeiros. O 1º enfrenta o 4º e o 2º enfrenta o 3º. Cada semifinal termina quando um time vence dois mapas. Assim que uma série termina, o vencedor ocupa sua vaga na final. Um único mapa decide o título.

Use **Encerrar mapa** para acelerar a apresentação. A demonstração define os mapas automaticamente e usa o mesmo mapa nas duas semifinais simultâneas. Em caso de 12 a 12 no mata-mata, a simulação usa prorrogações de até seis rounds. Vence quem ganhar quatro rounds no bloco. Em caso de 3 a 3, começa outro bloco.

Os jogadores da simulação são anônimos e os resultados ficam apenas na memória da página, sem alterar o ranking ou o histórico. Recarregar a página reinicia a apresentação.

### Transmissões reais de CS2

A aba LIVE também abre o [placar](placar.html) e o [Live Control](controle.html). Esses dois recursos usam o serviço HTTP separado, com autenticação da organização, logs nativos, SQLite, atraso de publicação, sandbox e replay. O GitHub Pages hospeda só a interface. Veja o [guia de instalação, implantação e teste na LAN](live/README.md) antes de conectar uma arena. A divulgação dos resultados no ranking continua dependendo da consolidação revisada.

A Central usa o histórico da Glacon, horários simulados e três arenas ilustradas com bancadas A e B. Os comandos de gestão ficam disponíveis ao entrar pelo painel. As mensagens, a autorização de acesso, a sincronização entre dispositivos e a auditoria independente ficam fora da demonstração. O estado salvo no navegador é editável. Use o **Modo TV** na própria aba da simulação.

## Histórico de jogadores

A aba **Jogadores** carrega automaticamente os nicks e as estatísticas da Glacon de `central-dados.js`. As fotos originais e o banco SQLite ficam fora do site. As presenças e os sorteios são simulados por aba.

Para substituir a base apenas nesta aba, abra **Simulação** pelo painel e, em **Jogadores → Abrir histórico local**, selecione a exportação privada `estatisticas.json` (formato `ebcs-1`). A Central lê o arquivo no navegador. A aba guarda a importação e suas simulações em `sessionStorage`, separadas da demonstração pública. Use **Fechar histórico local** ao terminar. Não inclua as fontes, o banco, o JSON, o HTML privado ou as imagens de equipes no repositório.

A busca inclui as variações de nick. O perfil mostra um aviso para associações prováveis, o histórico das caixas e a referência da foto e da linha de cada placar. A quantidade de tabelas não representa partidas. Uma tabela pode consolidar várias partidas e aparecer em mais de uma foto.

A estimativa experimental usada no sorteio é independente do ranking oficial. Com `n` valores disponíveis, a estimativa é `1750 + 2500 × (média − 1) × n / (n + 2)`, arredondada ao inteiro mais próximo, com piso de 500. Sem rating, o perfil permanece acessível e fica fora do sorteio. A lista de demonstração usa os primeiros 20 ou 30 perfis da exportação, com os perfis 31 a 33 como reservas. A composição, as confirmações e os horários são simulados.

Os placares não informam funções ou forma recente. Nesse modo, o cálculo compara o impacto total (80%) e o impacto da dupla mais forte (20%). A consulta de versões fica na aba, sem links de compartilhamento. Um PNG baixado inclui os nicks.

## MVP

[MVP](draft.html#mvp) classifica somente jogadores com estatísticas em mapas encerrados do BootCamp Natalino. Até a primeira súmula com dados, a aba fica em espera. O resultado não altera o ranking da temporada.

- No BootCamp Natalino, o rating por mapa é ponderado pelos rounds. Se faltar rating e todas as súmulas tiverem abates, mortes e assistências, a estimativa marcada com asterisco usa `1 + (abates − mortes + assistências ÷ 4) ÷ rounds`. Se ninguém tiver rating, a classificação provisória usa abates.
- Para carregar as fotos no Draft, salve o perfil Steam de cada jogador em **Equipes**. O servidor consulta [GetPlayerSummaries](https://partner.steamgames.com/doc/webapi/ISteamUser#GetPlayerSummaries) com a variável de ambiente local `STEAM_WEB_API_KEY`. Sem chave ou sem foto na resposta, tenta o perfil público da Steam Community. Se a consulta falhar, preserva a última foto da mesma conta. Sem foto, a aba exibe as iniciais. Nunca inclua a chave nos arquivos do site.

## Ranking e conquistas

No histórico, `node tools/consolidar.cjs --avatares` atualiza as fotos dos vínculos já confirmados em `ranking-data.js`. Com a chave configurada, a consolidação da temporada também consulta as fotos. Revise o arquivo gerado antes de publicar.

Abra `jogador.html#jogadores`. A busca inclui aliases e cada perfil possui um endereço `#perfil/ID`. O ID é o SteamID64 quando o vínculo está confirmado. Sem vínculo, vale o índice da base atual. Os placares da Glacon sem data continuam no arquivo do perfil. Importações privadas e simulações não entram no ranking.

O ranking vale até 700 pontos individuais, 200 coletivos e 100 de presença. A aba explica a fórmula e exibe a amostra. Os mínimos anuais são 2 encontros e 6 partidas em janeiro, 4 e 12 em fevereiro, 6 e 18 a partir de março. A data de referência segue Brasília. O título de um mix gera uma medalha por integrante, sem bônus.

### Consolidação fora do navegador

Mantenha o JSON completo na pasta ignorada `fontes/`. Execute `node tools/consolidar.cjs fontes/temporada.json` na raiz depois de confirmar eventos e na virada de cada período. Revise o diff de `ranking-data.js` antes da publicação. O Pages lê esse arquivo estático. A data do navegador muda o período atual, mas o fechamento e a emissão de medalhas de ranking dependem da execução do gerador.

O JSON de entrada contém os seguintes campos.

- `fingerprint` deve coincidir com `central-dados.js`. Se a exportação mudar, confira e remapeie todos os índices antes de gerar novamente. O site ignora uma temporada de outra versão da base.
- `events` é a lista completa de encontros, incluindo anos anteriores. Cada item traz `id` textual único, `date` no formato AAAA-MM-DD, `official: true`, `format` opcional e `matches` em ordem de realização. Cada partida tem `id` textual globalmente único, `confirmed: true`, `map` opcional e `rows`.
- Cada linha de `rows` exige `playerId` numérico da base, `won` booleano e `rating` numérico. Campos opcionais incluem `team`, `opponent`, `score` textual, `rounds`, `kills`, `deaths`, `assists`, `damage`, `hs`, `hs_pct`, `adr`, `kast`, `first_kills`, `opening_deaths`, `clutches` e `k2` até `k5`. Percentuais vão de 0 a 100. Omita métricas desconhecidas.
- O campo opcional `champion` do encontro traz `team`, `roster` com os IDs confirmados da equipe campeã e `score` opcional da final.
- `links` é uma lista opcional de vínculos revisados com `playerId`, `confirmed: true`, `steamId` como texto de 17 dígitos e, opcionalmente, `nick` e `avatar` da CDN da Steam. Omitir a lista mantém os vínculos da mesma versão da base. Enviar `links: []` remove todos. Preserve os nicks anteriores em `aliases` na base.
- `config` pode substituir os parâmetros de `RankingEngine.defaults`. Em `config.offered`, informe o número de encontros disponíveis por ano ou mês, com chaves AAAA ou AAAA-MM, para limitar a meta de presença.
- Uma revisão de resultados fechados ou de títulos já emitidos exige `correction` com motivo público. O gerador registra a data, os períodos ou eventos afetados e a assinatura da versão anterior em `audit`. Mantenha as versões de `ranking-data.js` no Git para recuperar o histórico.

Execute `node --test tests/*.cjs` para conferir o cálculo, a consolidação e o sorteio.

## Motor da demonstração de reserva sem histórico

- `central-engine.js` distribui os participantes por rating. A organização pode rever as caixas da noite. Cada time recebe uma pessoa por caixa e o capitão vem da alta.
- O impacto individual é o inteiro mais próximo de `1000 × (rating ÷ 1000)^1,5`. O motor evita repetir AWPers. A comparação usa impacto total (55%), funções (20%), dupla mais forte (15%) e forma recente (10%). As funções alternativas contribuem para a cobertura.
- Para cada semente, o motor melhora 48 distribuições por trocas dentro das caixas, elimina duplicatas e sorteia entre as opções próximas do melhor custo encontrado. Dá preferência a pelo menos 97% de equilíbrio dentro desse grupo. O indicador exibido é a razão entre menor e maior impacto total. Os pesos são experimentais e não estimam a chance de vitória.
- `central-state.js` mantém as etapas, as cópias do sorteio e os links. `central-maps.js` organiza os confrontos e define os sete mapas da [Active Duty Map Pool do CS2](https://liquipedia.net/counterstrike/Portal:Maps/CS2). As fotos em `assets/maps/` são recortes da captura de tela da Liquipedia fornecida ao projeto. Links antigos com Overpass mantêm o nome do mapa. `central-poster.js` monta o PNG no navegador. `central.js` e `central.css` controlam a interface.

Execute `node --test tests/engine.cjs tests/state.cjs tests/local.cjs` na raiz para validar o motor, os dois formatos, as trocas, a reprodução do histórico, a importação local e os links. Não é necessário instalar pacotes.

## Da lista à final

O [exemplo animado de um quadrangular](https://faegod.github.io/EBCS/#mix) acompanha Nox da inscrição à premiação. O sorteio mostra dois dos quatro times. As cenas seguintes usam os quatro para explicar os pontos e os confrontos. Os nomes, as pontuações e os placares servem apenas para demonstrar as regras.

É possível escolher uma das oito etapas, pausar e repetir. A reprodução para quando a cena sai da tela ou a aba fica em segundo plano. Com movimento reduzido, cada etapa abre em um quadro estático. Sem JavaScript, as oito explicações continuam disponíveis em texto.

## Caixas e CS Rating

Na [explicação das caixas](https://faegod.github.io/EBCS/#caixas), o CS Rating do Premier serve de referência para os cinco níveis da EBCS. Cada limite inferior pertence à faixa que começa nele.

| Caixa | Pontos |
| --- | ---: |
| Alta | 30.000 ou mais |
| Média alta | 25.000 a 29.999 |
| Média | 20.000 a 24.999 |
| Média baixa | 15.000 a 19.999 |
| Baixa | 5.000 a 14.999 |

O exemplo do quadrangular distribui uma pessoa de cada caixa por equipe. Cada coluna soma 108.000 pontos, com média de 21.600 por jogador. Os valores são ilustrativos. Os organizadores definem as caixas dos participantes.

## Arquivos

- `style.css` e `main.js` controlam a interface, o menu e a apresentação do mix.
- `journey.css` e `journey.js` controlam a navegação e a reprodução das etapas. `scenes.js` desenha a lista, a distribuição das caixas, o sorteio e a premiação. `tournament.js` anima os pontos, as semifinais e a final.
- A animação 3D da comunidade (`assets/mix.mp4`) roda sem som enquanto estiver visível na aba ativa. O botão pausa e retoma a cena. Com a preferência de movimento reduzido, o vídeo só começa por solicitação do visitante. Se o vídeo falhar, a página exibe `assets/mix-poster.webp`.
- `mix.css` e `mix.js` controlam as caixas e a comparação dos formatos.
- `assets/` contém a logo da EBCS e versões WebP, ilustrações criadas para o projeto e fontes locais. As ilustrações são conceituais.
- As fontes Barlow Condensed, Inter e Anton usam a SIL Open Font License. Veja `OFL.txt` e os arquivos de licença em `assets/`.

## Animações 3D

O vídeo de 12 segundos e sua imagem de capa ficam em `assets/`. A página não carrega o Three.js. Para editar a cena, use `tools/lan/scene.mjs`. O renderizador local utiliza Node.js, Chrome com WebGL 2 e codificação H.264 via WebCodecs.

Dentro de `tools/lan/`, execute `npm ci --ignore-scripts` e `npm run render -- 0 3.7 8.12` para conferir os quadros da bancada, do microfone e da comemoração. Execute `npm run render` sem argumentos para produzir o vídeo e a capa nessa pasta. Após revisar, copie `mix.mp4` e `mix-poster.webp` para `assets/`.

Os personagens e a iluminação ficam em `studio.mjs`. Para editar a recepção e a premiação, veja `journey.mjs`. Execute `npm run render -- chegada`, `npm run render -- taca` e `npm run render -- avatares` para gerar os dois vídeos, as capas e os retratos. Copie os arquivos MP4 e WebP revisados para `assets/`.
