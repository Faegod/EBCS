# EBCS — Elite Brasiliense de Counter-Strike

[Conheça a comunidade](https://faegod.github.io/EBCS/)

Apresentação pública dos mixes de CS2 da Glacon em Brasília. Abra `index.html` no navegador para testar localmente. O GitHub Pages publica a raiz da branch `main`. Os caminhos são relativos para funcionar em `/EBCS/`.

A página inicial inclui a trajetória de um mix, uma demonstração da distribuição das caixas e a comparação entre quadrangular e sextangular. O botão **Já sou jogador** abre a [Central do mix](https://faegod.github.io/EBCS/jogador.html).

## Apresentar a Central do mix

1. Na visão **Jogador**, procure o nick de um participante e escolha **Esse sou eu**. A inscrição de R$ 57 inclui R$ 40 da Glacon, R$ 15 para a premiação e R$ 2 para a organização. Confirmar presença não registra pagamento.
2. Mude para **Organizador** e escolha quadrangular ou sextangular. Cada edição mantém sua própria lista e seu histórico. Use **Reiniciar** para limpar apenas a edição exibida.
3. Abra o perfil de um inscrito para chamar o primeiro reserva ou mudar uma confirmação. Simule o lembrete e as respostas do WhatsApp. A lista só fecha depois de todos confirmarem.
4. Gere as caixas, confira os nomes e faça os ajustes necessários. Aprove e sorteie os times, depois as arenas e os mapas. O **Modo TV** também permite avançar durante a apresentação.
5. Para demonstrar o histórico, troque dois jogadores da mesma caixa, confira o efeito previsto e informe um motivo. Em **Histórico**, compare versões e confira o cálculo de um sorteio pela semente salva.
6. Use **Gerar imagem** para baixar a escalação simulada em PNG.

A Central usa o histórico da Glacon, horários simulados e três arenas ilustradas com bancadas A e B. O botão de organizador não exige senha. As mensagens, a autorização de acesso, a sincronização entre dispositivos e a auditoria independente ficam fora da demonstração. O estado salvo no navegador é editável. Use o **Modo TV** na própria aba da simulação.

## Histórico de jogadores

A aba **Jogadores** carrega automaticamente os nicks e as estatísticas da Glacon de `central-dados.js`. As fotos originais e o banco SQLite ficam fora do site. As presenças e os sorteios são simulados por aba.

Para substituir a base apenas nesta aba, em **Jogadores → Abrir histórico local**, selecione a exportação privada `estatisticas.json` (formato `ebcs-1`). A Central lê o arquivo no navegador. A aba guarda a importação e suas simulações em `sessionStorage`, separadas da demonstração pública. Use **Fechar histórico local** ao terminar. Não inclua as fontes, o banco, o JSON, o HTML privado ou as imagens de equipes no repositório.

A busca inclui as variações de nick. O perfil mostra um aviso para associações prováveis, o histórico das caixas e a referência da foto e da linha de cada placar. A quantidade de tabelas não representa partidas. Uma tabela pode consolidar várias partidas e aparecer em mais de uma foto.

O ranking distingue a média dos ratings visíveis da estimativa experimental da EBCS. Com `n` valores disponíveis, a estimativa é `1750 + 2500 × (média − 1) × n / (n + 2)`, arredondada ao inteiro mais próximo, com piso de 500. Sem rating, o perfil permanece acessível e fica fora do sorteio. A lista de demonstração usa os primeiros 20 ou 30 perfis da exportação, com os perfis 31 a 33 como reservas. A composição, as confirmações e os horários são simulados.

Os placares não informam funções ou forma recente. Nesse modo, o cálculo compara o impacto total (80%) e o impacto da dupla mais forte (20%). A consulta de versões fica na aba, sem links de compartilhamento. Um PNG baixado inclui os nicks.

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
