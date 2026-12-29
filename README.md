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

## Replay em 3D e 2D

O Acervo mostra os eventos em caixas, do mais novo ao mais antigo. Um campeonato abre as rodadas, a semifinal e a grande final. Um mix abre as partidas direto. As tabelas sem data ficam em **Stats de mix antigos**. Cada tela tem endereço próprio, como `draft.html#acervo/2026-12-27-bootcamp-natalino/rodada-1`.

As cenas do Acervo (`assets/acervo/`) usam agentes e comemorações do próprio CS2, que pertencem à Valve. A taça, a mesa e a iluminação são da EBCS. Para refazer, entre em `tools/acervo-3d` e rode, nesta ordem, `node exporta.mjs "D:\Replay CS2"`, `python converte.py`, `blender -b -P final.py`, `blender -b -P mix.py` e `blender -b -P filme.py -- final 132 final.mp4`. A leitura não altera a pasta do jogo. Os vídeos rodam só à vista e ficam parados com movimento reduzido ou economia de dados.

Abra o [Acervo](draft.html#acervo), escolha uma partida e selecione **Assistir em 3D** ou **Assistir em 2D**. As mesmas opções aparecem na súmula do jogo. O player funciona no computador e no celular, sem programa auxiliar, em Ancient, Anubis, Cache, Dust II, Inferno, Mirage e Nuke.

- **3D e 2D completos:** partidas com demo publicada em `replay/partidas/`. As posições, a mira, os tiros, as granadas e a C4 vêm da demo. As poses são recriadas a partir dos movimentos.
- **Só 2D:** partidas que têm apenas o log do servidor. O log registra posições em ações de combate. Entre registros próximos o caminho é interpolado por até quatro segundos, e a posição antiga aparece apagada.
- **Arquivo próprio:** **Abrir demo ou log** aceita `.dem` de até 768 MB e `.log` de até 12 MB. A leitura acontece no dispositivo, sem upload e sem mudar a classificação. Demos grandes podem exigir mais de 1 GB de memória. Prefira um computador.

No celular, arraste para girar, use dois dedos para aproximar e toque em um jogador para segui-lo. O mapa 3D só é baixado quando alguém pede o 3D (16 a 41 MB, conforme o mapa). Sem WebGL 2, a partida continua em 2D.

### Publicar uma partida

1. No [Replay CS2](http://127.0.0.1:3217) local, importe a demo. Ela recebe um ID de 16 caracteres, visível no endereço da partida.
2. Na raiz deste repositório, rode o comando abaixo. Para ligar a demo a um jogo do campeonato, acrescente `--jogo` com o número do jogo e use a data do evento.

```powershell
python tools/replay-web/partida.py "D:\Replay CS2" 20d3fba6dbf12ca2 --data 2026-06-22 --titulo "Mix na Glacon"
```

3. Confira o Acervo e publique `replay/partidas/` e `replay-partidas.js`. Só saem dados de jogo e nicks. O arquivo original, Steam IDs, chat e endereços ficam de fora.

### Mapas, armas e agentes

`tools/replay-web/` converte os arquivos extraídos pelo Replay CS2 local para versões menores: geometria reduzida, texturas WebP de até 512 px e luz em 2048 px. Rode `node tools/replay-web/geometria.mjs "D:\Replay CS2" de_nuke replay/maps/de_nuke` e depois `python tools/replay-web/texturas.py` com os mesmos argumentos. `itens.py` faz o mesmo com armas e agentes.

Mapas, armas, agentes, ícones e radares pertencem à Valve (Counter-Strike 2) e estão aqui apenas para o replay da comunidade, sem fins comerciais. O player usa Three.js 0.188.0 e o leitor `@counterstrat/demoparser@0.2.0`, com as licenças em `replay/`.

### Log do servidor

O replay por log começa no anúncio LIVE ou BOA SORTE e no início oficial da partida. O receptor prepara a projeção ao encontrar um log compatível em uma súmula encerrada. Apenas eventos de jogo, nomes de equipes e nicks cadastrados entram na projeção pública. Jogadores sem vínculo aparecem numerados. Logs brutos e registros antigos da LAN continuam privados. Na LAN e no Supabase, a projeção compactada acompanha a súmula. No GitHub, a branch `draft-dados` recebe cada arquivo em `replays/` antes de atualizar a referência na agenda.

Para reconstruir o catálogo estático de uma edição anterior ao receptor atualizado, use `node tools/exportar-replays.cjs CAMINHO_DA_SUMULA_PUBLICA ID CAMINHO_DO_LOG` com todos os pares de IDs e arquivos da edição. O comando substitui `replay-catalog.js` e gera apenas dados de jogo em `assets/replays/`.

As páginas da LAN abrem o player publicado no GitHub Pages, portanto o replay precisa de internet. O conteúdo do log não sai do navegador. Valide com `node --test tests/replay.cjs tests/browser/replay.cjs`.

## Acesso e gestão da Glacon

Para testar o site completo com Node 26, execute `node agente/servidor.cjs` e abra [a EBCS local](http://127.0.0.1:8765/EBCS/). Abra `login.html` e escolha **Continuar como visitante** para explorar a simulação sem conta ou use `admin` como usuário e senha para abrir o painel. O controle de acesso por aba é provisório. Não exponha o protótipo à internet.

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
- `partida.js` mostra a tela **Partida encontrada** toda vez que a página inicial abre. São cinco segundos para aceitar; sem resposta, ela aceita sozinha. Nove vagas entram logo e a décima espera a página carregar, por no máximo 12 segundos. Depois vêm a confirmação, a roda de mapas e a página. Enter aceita e Esc pula. Com as animações do sistema desligadas ela aparece com menos movimento.
- Os sons da tela (`assets/partida.mp3`) são do próprio CS2, da Valve, na ordem e no volume do jogo. O som vem ligado, mas o navegador só libera áudio depois de um toque, clique ou tecla. O botão no canto silencia.
- A página inicial não tem entrada para a Central. A organização abre `login.html` direto.
- `inicio.css` e `inicio.js` cuidam das boas-vindas: brasas da abertura, luz nos cartões e confete. As partículas param fora da tela, em segundo plano, com movimento reduzido e com economia de dados.
- `glacon.css` e `glacon.js` cuidam da seção A Glacon: abas da arena e das regras, fichas de cada item e controles do 3D. As fichas ficam em `index.html`, dentro de `.fichas`, e o painel do 3D lê os textos de lá. Para mudar uma especificação ou regra, edite só o HTML.
- `glacon/` guarda o 3D interativo. `cena.js` só é baixado quando a seção chega perto da tela. Com economia de dados, espera um toque. Sem WebGL, ficam a imagem e a ficha em texto.
- Celular, tela estreita e vídeo integrado antigo recebem a versão leve da arena (`glacon/leve.js`): modelos menores, luz por vértice, poucas ordens de desenho e nenhum efeito em tela cheia. As peças detalhadas chegam depois, em segundo plano. O teste da página limita a cena leve a 30 desenhos e 200 mil triângulos por quadro.
- Os vídeos 3D da página (`assets/inicio/` e `assets/acervo/mix.mp4`) rodam sem som enquanto estiverem visíveis na aba ativa. Cada uma tem seu botão de pausa. Com movimento reduzido ou economia de dados, só começam por solicitação do visitante. Se o vídeo falhar, a página exibe a capa.
- `mix.css` e `mix.js` controlam as caixas e a comparação dos formatos.
- `assets/` contém a logo da EBCS e versões WebP, ilustrações criadas para o projeto e fontes locais. As ilustrações são conceituais.
- As fontes Barlow Condensed, Inter e Anton usam a SIL Open Font License. Veja `OFL.txt` e os arquivos de licença em `assets/`.

## Animações 3D

Os vídeos, as capas e os retratos usam os agentes do CS2 e ficam em `assets/`. Os vídeos não usam o Three.js. As cenas são feitas no Blender com `tools/acervo-3d/`, a partir dos arquivos da própria instalação do jogo, que é apenas lida. Os modelos pertencem à Valve.

1. `node exporta.mjs <pasta do Replay CS2>` e `node exporta-armas.mjs <pasta do Replay CS2>` extraem agentes, armas e animações para `dados/`, que não vai para o Git. `node exporta-gestos.mjs <pasta do Replay CS2>` extrai as caminhadas e os gestos da chegada e da mesa. `DADOS=<pasta>` usa dados que estão em outro lugar.
2. `python converte.py` e `python converte-armas.py` convertem as texturas.
3. `blender -b -P inicio.py` com `CENA=versus`, `ataque`, `defesa` (fora da página atual), `chegada`, `premio` ou `retratos` gera os quadros. `TEMPOS=1,2` tira fotos para conferir e `PARTE=0/2` divide o trabalho. `mix.py` e `final.py` fazem as cenas do Acervo. `RES=40 AM=6` faz uma prévia rápida. `gestos.py` reúne andar, olhar, cumprimentar e fechar a mão por cima da captura de movimento do jogo.
4. `blender -b -P filme.py -- <quadros> <quadro inicial> <saída.mp4> [quantidade]` junta os quadros. `python capas.py` monta as capas em WebP e a folha de retratos.

`assets/acervo/mix.mp4` é a cena de `mix.py` a partir do quadro 146, o mesmo da capa. `assets/mix.mp4` parte do quadro 222, com 210 quadros, para a comemoração cair junto com o fim da partida na etapa da final. Nela, os quadros 145 a 191 vêm de `FINAL=1`, que alonga a comemoração: copie os demais de `mix/` para `mix-final/` antes de renderizar.

## Arena em 3D

A arena da Glacon e seus itens são modelos próprios, feitos em código no Blender com `tools/glacon-3d/`, a partir de fotos do local e das especificações dos fabricantes. É uma ilustração, não uma planta.

1. `blender -b -P gera.py` monta as peças, calcula sombras e luz e grava `glacon/modelo.bin`, usado no computador. O mapa de luz leva alguns minutos. `ASSA=0` reaproveita o que já existe, se a sala não mudou.
2. `LEVE=2` grava `modelo-arena.bin` e `LEVE=1` grava `modelo-leve.bin`: a arena e as peças para celular. Rode os três sempre que mudar um modelo.
3. `python luz.py` grava o mapa de luz em `glacon/luz.webp` e `glacon/luz-leve.webp`.
4. `glacon/capa.webp` e `glacon/capa-cel.webp` são fotos da própria cena, usadas enquanto o 3D carrega.

Medidas, posições e móveis ficam em `sala.py`, o computador em `maquina.py` e os periféricos em `perifericos.py`. O Three.js em `replay/three/` (versão 188, compactada) e os complementos em `glacon/three/` seguem a licença MIT, junto dos arquivos.

Valide a página com `node --test tests/browser/inicio.cjs`. Os bonecos anteriores continuam disponíveis em `tools/lan/`, que também guarda o Playwright usado nos testes.
