# EBCS Live

O serviço recebe somente logs. Não acessa o console remoto, não muda regras, portas, senhas ou aliases do CS2 e não precisa de plugins. O servidor da LAN inicia as requisições HTTP. O perfil Organizador da demonstração continua local. O Live Control exige uma chave que o backend reconhece.

## Testar o Original no GitHub Pages

Na raiz do projeto em um computador privado com Node.js 26, execute em PowerShell:

```powershell
.\tools\testar-pages.ps1
```

O script serve apenas em loopback, habilita `EBCS_ORIGINS=https://faegod.github.io` e copia uma nova chave administrativa temporária para a área de transferência. Deixe a janela aberta. Em [Original](https://faegod.github.io/EBCS/original.html), digite a origem mostrada no terminal (por padrão `http://127.0.0.1:8765`), clique em **Usar nesta aba** e permita o acesso à rede local quando o navegador pedir. A origem fica na sessão da aba. Abra **Live Control** nessa mesma aba, confira o endereço de destino, cole a chave e limpe a área de transferência. Se o navegador bloquear a conexão, abra o [Original local](http://127.0.0.1:8765/EBCS/original.html) ou use uma API HTTPS. Para servidor CS2 em outra máquina use as instruções de rede abaixo.

O Original começa com um banco independente em `<EBCS_DB>.original.sqlite`. Preserve também esse arquivo nos backups. Os dados recebidos continuam disponíveis ao reiniciar com o mesmo identificador de organização. A chave administrativa é comum aos dois ambientes, mas os servidores e suas credenciais de ingestão ficam separados. O Original usa `/api/original/admin`, `/api/original/live` e `/api/original/cs2/ingest/<credencial>`. Sempre use o CFG gerado no ambiente correto. Para o emissor de sandbox, defina também `$env:EBCS_MODO = 'original'`.

Preencha os confrontos manualmente no Original. Sua Central lista apenas partidas Live real, inclusive no histórico. Sandbox é privado e replays importados explicitamente ficam identificados no placar. Os vínculos com o cadastro da Glacon e a agenda simulada descritos abaixo pertencem à Demonstração. Os dois ambientes seguem o mesmo procedimento para instalar o CFG.

## Início rápido no Windows

Na raiz do projeto, com Node.js 26 (testado em 26.13.1), execute em PowerShell. O backend usa só bibliotecas do Node, inclusive [node:sqlite](https://nodejs.org/api/sqlite.html).

```powershell
$chave = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
$env:EBCS_ADMINS = @{glacon=$chave} | ConvertTo-Json -Compress
$chave | Set-Clipboard
node live/server.cjs
```

Abra [Live Control local](http://127.0.0.1:8765/EBCS/controle.html), cole a chave e entre. Limpe a área de transferência e não use sincronização de clipboard em computador compartilhado. O exemplo é para desenvolvimento em máquina privada. Em ambiente compartilhado gere e guarde a chave no gerenciador de segredos. Entre novamente após recarregar. Para parar use Ctrl+C. Para reiniciar na mesma sessão basta `node live/server.cjs`. Recriar a chave com o mesmo identificador de organização mantém os cadastros.

Abra o [placar local](http://127.0.0.1:8765/EBCS/placar.html) em outra janela. A [Central](http://127.0.0.1:8765/EBCS/jogador.html#live) mantém sua simulação separada. Abrir o HTML diretamente via `file:` não inicializa o serviço.

| Variável | Valor e função |
| --- | --- |
| `EBCS_ADMINS` | Obrigatória. Objeto JSON com identificadores estáveis de organização e chaves distintas de 32 a 128 caracteres base64url. Cada chave autoriza uma organização inteira. Para rotacionar, substitua o valor e reinicie. |
| `EBCS_HOST` | Padrão `127.0.0.1`. Para duas máquinas, use o IP privado da placa da LAN e acesse o painel pelo mesmo IP. |
| `PORT` | Porta HTTP local. Padrão `8765`. |
| `EBCS_DB` | Caminho de arquivo fora do repositório, por padrão `~/.ebcs/live.sqlite`. Use armazenamento persistente. |
| `EBCS_STALE_SECONDS` | Padrão 90 segundos sem eventos até o aviso de dados desatualizados. |
| `EBCS_ORIGINS` | Origens exatas separadas por vírgula, sem caminho, para CORS quando a interface usa outro domínio. Vazio para a mesma origem. |
| `EBCS_PROXY` | Use `1` no deploy com proxy HTTPS na mesma máquina. Exige loopback e `X-Forwarded-Proto: https`. |

## Configurar uma arena

1. Em **Cadastrar servidor**, informe nome, LAN house, IP e porta do CS2, descrição e origem da API **vista pelo servidor dedicado**. O IP e a porta cadastrados são metadados. A organização de segurança vem da chave administrativa. Deixe a integração ativa.
2. Escolha a partida em **Vincular partida**. A Central oferece a agenda de quadrangular e sextangular. Depois de sortear mapas, o Organizador pode abrir o controle pelo sorteio para preencher a edição e os mapas. Para outra competição preencha o confronto manualmente. Dê nomes distintos às edições e uma referência única a cada confronto real. A primeira vinculação cria o registro persistente, pois a agenda original existe só no navegador. Para transferir a partida, desvincule na primeira arena, selecione o registro na outra e use **Retomar** quando necessário.
3. Confira os nomes, escudos em `assets/` ou HTTPS, mapa, MD1/MD3/MD5 e a equipe que começa CT na fase válida. Escolha o atraso em segundos (0 a 86400) antes de iniciar. O servidor aplica o atraso à partida inteira, inclusive o primeiro placar. O administrador acompanha sem atraso.
4. Em **Credencial e configuração do CS2**, confira a origem antes de gerar. Copie os comandos ou baixe `ebcs_live.cfg`. A credencial aleatória de 256 bits aparece só na emissão. Guarde o arquivo em local privado. O banco conserva apenas seu hash SHA-256. Se perder o endereço, gere outro e substitua o anterior. A troca de modo revoga o token anterior.
5. Cole o que o painel gerou no console dedicado. O modelo abaixo usa marcadores, sem chave real.

```text
log on
logaddress_add_http "<ORIGEM_DA_API>/api/cs2/ingest/<CREDENCIAL>"
logaddress_list_http
```

Alternativamente, salve o arquivo em `game/csgo/cfg/` e execute `exec ebcs_live.cfg`. Para persistir, adicione essa linha à configuração de inicialização já usada pelo servidor. Faça isso apenas depois de testar. Ao trocar a origem regenere a configuração. A listagem exibe a URL secreta, portanto não projete o console nem publique capturas.

Confira a URL listada, gere um evento e procure o horário e o texto no painel. O receptor aceita dados antes do vínculo para diagnóstico. Somente eventos recebidos com a partida vinculada atualizam o placar. Não há aplicação retroativa de eventos anteriores. Em MD3/MD5 abra o próximo mapa no painel **antes** de o CS2 iniciar o mapa seguinte e confirme novamente o CT inicial. A série contabiliza vitórias em mapas finalizados. Um empate não dá vitória.

Para retirar apenas a EBCS, execute `logaddress_del_http "URL_EXATA_ANTERIOR"` e confira `logaddress_list_http`. Tire a linha `exec ebcs_live.cfg` da inicialização, se tiver sido adicionada, e revogue a credencial. A desativação, exclusão e revogação no painel afetam só a API. Não use remoção global.

A instalação local 1.42.0.1 contém os comandos de inclusão, remoção por URL e listagem. O [catálogo de cvars](https://github.com/ArmynC/ArminC-CS2-Cvars/blob/main/cvars/cvarlist.md?plain=1) também descreve `logaddress_token_secret`. A presença dessa variável e do cabeçalho `X-Server-Instance-Token` não comprova como validar uma assinatura. Sem protocolo confirmado, a API não usa essa variável nem trata cabeçalhos de metadados como autenticação.

## Frags do dia

No placar público, abra **Frags do dia** para ver os abates da edição selecionada. Use o mesmo nome de campeonato para todas as arenas da edição. Cada mapa pertence ao dia em que o serviço recebeu o início da partida ou a primeira atividade válida, no horário de Brasília. Se o jogo atravessar a meia-noite, os abates continuam no dia de início do mapa.

Cada partida em `GET /api/live` inclui `fragsDay` (AAAA-MM-DD) e `frags` (linhas com `rank`, `nick`, `kills` e `playerId`). A soma considera o mapa atual e os anteriores de todas as partidas liberadas daquela organização, edição e dia, com o atraso de cada transmissão. Empates dividem posição. Entram apenas jogadores com contagem informada, inclusive zero. O serviço usa o cadastro EBCS ou a identidade Steam. Contas LAN sem vínculo ficam separadas por mapa, mesmo com nicks iguais. Vincule cada conta temporária ao cadastro correto antes de avançar o mapa.

Cada replay mostra só seus próprios frags. A simulação da Central soma por time e posição na escalação e fica no navegador. Nenhum desses totais altera o ranking oficial.

## Modos e privacidade

- **Live real** recebe POSTs do CS2. O placar é público após o atraso. A validação de confronto, equipes iniciais e resultado oficial continua com a organização.
- **Replay** é público e identificado como demonstração. Crie uma partida nesse modo, importe um `.log` de até 16 MiB e use Iniciar, Pausar, Avançar, Reiniciar e 1×, 2×, 5× ou 10×. Avançar consome o próximo grupo de linhas do mesmo horário, em lotes de até 512. O relógio segue os timestamps e preserva a ordem do arquivo, inclusive intervalos sem eventos. Reiniciar volta à primeira linha em pausa e remove associações manuais do replay. Após reiniciar o serviço o replay fica pausado na última posição processada. Use um arquivo por mapa. Linhas após o encerramento ficam no histórico sem reabrir o resultado.
- **Sandbox** recebe POSTs e mostra o placar e as estatísticas somente no controle. É a opção para ensaiar com dados privados. Nunca envie fixtures a uma partida real.
- Nenhum modo grava no ranking, no histórico consolidado nem no sorteio. Na publicação automática aparecem apenas os campos do placar. Os nicks e identificadores de participantes são públicos em live e replay. O painel lista os últimos 30 lotes do modo atual, até 4000 caracteres finais de cada um. Os textos persistidos passam por filtros de cvars, endereços e credenciais, mas ainda podem conter conversas e outros dados privados. Restrinja banco, cópias, arquivos de origem e configuração.
- SteamID válido é convertido em SteamID64 e comparado com os vínculos confirmados de `ranking-data.js`. Para LAN ou conta zero, o motor cria um identificador temporário por sessão/slot. Em **Participantes e vínculos manuais**, confira a identidade com o jogador e associe ao cadastro. Nicks iguais não são prova de identidade. O vínculo é da partida, sem editar o cadastro oficial.

## Arquitetura, recuperação e API

`live/server.cjs` serve o frontend em `/EBCS/` e a API na raiz. O Pages pode servir o mesmo frontend. `live/input.cjs` valida campos, filtra logs e monta a cronologia. `live/engine.cjs` interpreta eventos e reconcilia `round_stats` com as colunas CSV reais das arenas, inclusive as vírgulas ausentes entre registros. `live/store.cjs` grava SQLite em WAL, executa controles e libera versões públicas. O painel e o placar consultam a API a cada 1,5 segundo e tentam de novo automaticamente.

| Rota | Uso |
| --- | --- |
| `POST /api/cs2/ingest/<credencial>` | Texto UTF-8 bruto, uma ou mais linhas, até 256 KiB. O jogo não precisa enviar cabeçalhos personalizados. |
| `GET /api/live` | Última versão liberada de cada partida pública. Nenhum IP do cadastro, token, log ou snapshot privado. |
| `GET /api/admin` | Servidores, partidas, jogadores e eventos recentes da organização. |
| `POST /api/admin` | JSON com `action`. Operações `server`, `delete`, `rotate`, `revoke`, `bind`, `detach`, `interrupt`, `resume`, `finish`, `next`, `link`, `import` e `replay`. Corpo até 20 MiB. |

Ambas as rotas administrativas usam `Authorization: Bearer <chave>`. Limites por janela de dez segundos por IP são 300 leituras públicas, 120 requisições administrativas e 3000 envios. Cada arena tem limite adicional de 600 lotes. HTTP 401 indica credencial ausente, inválida ou inativa, 403 exige HTTPS no proxy, 409 indica vínculo incompatível, 413 indica corpo excessivo e 429 indica limite de tráfego. Ao diagnosticar, nunca registre o caminho completo de ingestão.

A migração inicial automática cria `servers`, `matches`, `events`, `versions` e `replay`, com `user_version=1`. As partidas guardam configuração, times, mapas, jogadores, rounds, estatísticas, checkpoints e o bloco JSON parcial. Cada lote é processado em ordem de chegada por servidor e confirmado após uma transação com estado e histórico. Quando disponíveis, instância e offsets nativos participam do hash do lote, inclusive entre partidas. Sem esses cabeçalhos a deduplicação cobre corpos idênticos na mesma partida. Não há garantia de recuperar lacunas, reordenar tráfego já recebido fora da sequência ou reconhecer linhas repartidas em lotes diferentes como reenvios. O snapshot seguinte pode corrigir totais. Dados ausentes aparecem como traço.

O último round usa eventos individuais e `Game Over`. Uma volta ao aquecimento nas prorrogações observadas sem encerramento fica como interrompida. Não deduza um vencedor do silêncio. Restauração exige marcador identificável ou recuo de placar com checkpoint disponível. Pausa, faca e reinício dependem dos marcadores recebidos. MVP ou outras estatísticas não informadas após o último snapshot podem ficar incompletas. Confira a súmula antes da consolidação oficial.

Use **uma instância escritora** com volume local persistente. Para backup consistente pare o serviço antes de copiar o banco e arquivos auxiliares existentes, ou use backup online próprio do SQLite. Teste a restauração fora da produção. Não há expurgo automático do histórico privado. Monitore espaço, faça retenção conforme a organização e teste carga antes de aumentar a escala. Não há fila distribuída nem alta disponibilidade. A importação de arquivos grandes usa transação síncrona, portanto faça-a antes das partidas oficiais.

## Publicação HTTPS

1. Em uma máquina pública com Node, copie o projeto, mantenha o banco fora da árvore publicada e use conta de serviço sem privilégios. Defina `EBCS_ADMINS` no gerenciador de segredos, `EBCS_DB` em volume persistente, `EBCS_HOST=127.0.0.1`, `PORT` e `EBCS_PROXY=1`. Configure o supervisor para executar `node live/server.cjs` na raiz e reiniciar em falhas.
2. Configure DNS e certificado TLS válido. Exponha apenas o proxy HTTPS. O exemplo para Nginx em Linux vai dentro do servidor virtual TLS dedicado. Ajuste a porta ao valor de `PORT`. Evite qualquer intermediário que registre o caminho secreto. Desative coleta de URL, corpo e cabeçalhos no proxy, CDN, WAF, APM e analytics dessas rotas. Veja as referências de [logs do Nginx](https://nginx.org/en/docs/http/ngx_http_log_module.html), [proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) e [proteção de segredos nos logs](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

```nginx
access_log off;
error_log /dev/null;
client_max_body_size 20m;
location / {
    proxy_pass http://127.0.0.1:8765;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_request_buffering off;
    proxy_cache off;
}
```

3. Para servir tudo pelo próprio serviço deixe `globalThis.EBCS_API = ''` em `live-config.js`. Para GitHub Pages, coloque nessa variável somente a origem HTTPS da API, sem caminho ou segredos. Defina `EBCS_ORIGINS=https://faegod.github.io` no serviço para a origem atual do Pages. A API continua em `/api`, fora de `/EBCS/`. Restrinja as origens a sites confiáveis. Publique os arquivos estáticos no fluxo existente da branch main. O Pages sozinho não executa o backend.
4. Teste `GET /api/live`, autenticação do painel e um POST em sandbox de fora da hospedagem. Confira ausência do caminho secreto nos logs de todos os intermediários, inclusive em erros. Na LAN use a origem HTTPS pública no cadastro. Basta saída HTTPS do servidor para a API, sem abrir portas de entrada no roteador da LAN.

## Ensaio presencial

1. Anote versão do CS2, mapa, horário e configurações existentes. Para API local em outro PC use o endereço privado desse PC em `EBCS_HOST` e no cadastro. Libere a porta TCP da API apenas aos computadores de teste no firewall local. `127.0.0.1` só funciona na própria máquina. HTTP local transmite a chave e os logs sem criptografia. Prefira HTTPS numa LAN compartilhada.
2. Cadastre Arena1 e Arena2 separadamente. Vincule dois confrontos **sandbox**, gere uma credencial por arena, instale os comandos no servidor correto e confirme que os outros receptores continuam listados.
3. Entre com jogadores, faça aquecimento, faca se usada, início válido e dois rounds com eliminações e assistências. Confira último evento, lado CT e placar por arena, inclusive enquanto as duas emitem. Compare um jogador de cada lado com o placar do jogo. Confira uso de identidade temporária para contas LAN. Nenhuma das duas deve aparecer no placar público.
4. Execute o ensaio de transmissão pública apenas com autorização para divulgar esses dados. Use **Live real** para uma partida real, gere novas credenciais, remova as anteriores e instale as novas. Configure atraso conhecido. Em outro dispositivo abra o link da partida, confirme que não sai informação antes do prazo e observe a atualização automática.
5. Confira troca de lados com os times na mesma ordem, prorrogação quando houver e último round. Em ensaio controlado, retire apenas o receptor de uma arena, aguarde o aviso de comunicação antiga e confirme que a outra continua. Reinstale o receptor. Não conte com reenvio. Teste recarregar e reiniciar o serviço fora de um round. Verifique persistência do placar e da súmula e compare com `Game Over`.
6. Guarde os arquivos originais em local privado. Importe um mapa autorizado no modo Replay, confira pausa, avanço, reinício e velocidades. Confirme que ranking e simulação não mudaram. Remova as URLs de teste, revogue as credenciais e descarte os CFGs antigos.

## Testes reproduzíveis

Deixe os logs privados fora da publicação. A suíte opcional espera os 12 nomes originais de `manha.rar`.

```powershell
New-Item -ItemType Directory -Force .qa/manha
tar -xf CAMINHO_DO_ARQUIVO.rar -C .qa/manha
$env:EBCS_LOG_DIR = (Resolve-Path .qa/manha).Path
node --test tests/*.cjs
npm ci --prefix tools/lan
node --test tests/browser/*.cjs
```

Sem `EBCS_LOG_DIR`, os testes que precisam dos arquivos privados ficam de fora. O teste de navegador usa Chrome instalado, Playwright do projeto e banco em memória. Os dados sintéticos de testes ficam restritos ao loopback e não criam resultados no site.

Para exercitar o emissor, configure `EBCS_API` com a origem da API no terminal e `EBCS_TOKEN` com uma credencial exclusiva de sandbox via ambiente seguro. Execute `node tools/enviar-log.cjs .qa/manha/2026_12_13_105856.log`. O script filtra campos sensíveis e envia até 100 linhas por POST. `EBCS_INTERVAL_MS` controla o intervalo, por padrão 100 ms. Um cabeçalho de teste obriga a API a recusar o envio fora de sandbox. O replay do painel é o modo que respeita os horários originais.
