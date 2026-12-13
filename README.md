# EBCS — Elite Brasiliense de Counter-Strike

[Conheça a comunidade](https://faegod.github.io/EBCS/)

Apresentação pública dos mixes de CS2 da Glacon em Brasília. Abra `index.html` no navegador para testar localmente. O GitHub Pages publica a raiz da branch `main`. Os caminhos são relativos para funcionar em `/EBCS/`.

A página inicial inclui a trajetória de um mix, uma demonstração da distribuição das caixas e a comparação entre quadrangular e sextangular. A área do jogador é uma página de apresentação, sem autenticação ou coleta de dados.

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
