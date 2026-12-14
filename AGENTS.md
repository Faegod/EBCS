# EBCS

Use português brasileiro. O site público é estático e roda em /EBCS/ no GitHub Pages.
Preserve caminhos relativos. Pode publicar nicks, avatares e links públicos da Steam
vinculados aos cadastros, além das estatísticas reais da EBCS. Não publique resultados fictícios.

## Fluxo com agentes

Em funcionalidades e mudanças de interface, delegue o plano ao ebcs_planner,
a implementação ao ebcs_frontend e a revisão independente ao ebcs_reviewer.
Se esses perfis ainda não estiverem carregados, delegue com as instruções dos
respectivos arquivos em .codex/agents. O agente principal integra e valida o resultado.

## Interface

Use $unslop nas revisões visuais. Preserve a identidade de Brasília e da Glacon.
Priorize dia, local, formato e premiação. Mantenha a ilustração do Congresso como
assinatura. Evite repetir cor de destaque e itálico em todos os níveis.
Verifique a navegação por teclado, a troca de formatos nos dois sentidos e o
layout sem rolagem horizontal em 320, 390, 768 e 1440 px.

## Origem das ferramentas

- ECC 2.2.3, Affaan Mustafa, MIT. Os guias locais em .codex/ecc complementam o plugin ECC.
- Unslop de Damir Sokolovsky, CC BY 4.0, https://github.com/heydamir/unslop
  revisão 896748a3220f50b16070b065941d9abba9e9b4f3, em .agents/skills/unslop.
