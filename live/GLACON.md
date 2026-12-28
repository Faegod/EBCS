# EBCS Glacon · Operação no Windows

Use o [guia do aplicativo](../tools/glacon/LEIA-ME.txt) para instalar, configurar e operar as edições. Abra **Instalar EBCS.exe** na pasta extraída e depois o atalho **EBCS Glacon**. Rede, PIN, chaves e backups ficam na janela do programa. A publicação começa desligada. A integração com o Supabase para novas competições exige a versão atual da função em `tools/glacon/CONFIGURAR-SUPABASE.sql`. O script completo troca o código de publicação.

As instruções a seguir documentam o fluxo técnico anterior, específico do BootCamp Natalino e dos antigos pacotes de suporte. A data, o número de jogos e o mínimo de contas descritos ali são do formato legado. Para competições com todos os perfis cadastrados, o receptor aguarda cinco titulares de cada lado. A importação aceita o dia da competição e o dia seguinte.

## Arquivo técnico do BootCamp Natalino

Na instalação Windows, abra **EBCS Glacon**. Escolha o IP da rede privada no primeiro uso. O atalho reutiliza a escolha e inicia localmente. Para trocar a rede, feche o programa e execute `ABRIR.cmd --configurar` na pasta `app`. Se mudar o IP do receptor, atualize os CFGs. A opção `--publicar` exige uma escolha explícita e um token temporário. O procedimento abaixo com Node é para execução direta pelo projeto.

Use o computador da organização com o projeto local, o banco do evento, o PIN e o GitHub CLI já autenticado. A organização precisa de internet e acesso à rede privada dos servidores. A publicação no Pages é automática quando o sinalizador `$HOME\.ebcs\draft\publicar-pages` existe.

## 1. Antes de abrir a LAN

- Peça ao técnico o IPv4 privado do computador que hospeda cada servidor CS2, a porta de jogo e acesso ao console dedicado. Várias instâncias podem usar o mesmo IP com portas diferentes.
- Peça o link do perfil Steam de cada jogador e confirme que vai usar essa conta no CS2. Confira se o primeiro jogador de cada elenco continua sendo o capitão.
- Reserve o IPv4 do computador da organização. Mantenha a comunicação HTTP em uma rede privada confiável. Restrinja a entrada TCP 8772 aos IPs dos servidores da Glacon. Nenhuma porta precisa ser aberta para a internet.

## 2. Ligar o receptor

Se a versão anterior já estiver aberta, encerre o processo com Ctrl+C na janela em que foi iniciado. Evite rodar dois painéis oficiais. No PowerShell do computador da organização, rode `ipconfig` e procure o IPv4 na rede da Glacon. Substitua o endereço de exemplo abaixo.

```powershell
Set-Location 'C:\Users\faego\Desktop\EBCS'
$env:EBCS_DRAFT_LAN = '192.168.1.50'
$env:EBCS_DRAFT_INGEST = '1'
node .\tools\draft-local.cjs
```

Mantenha o terminal aberto. Confira o endereço do receptor na porta 8772 e o estado de publicação. No Windows do servidor de jogos, o técnico pode testar a conexão com `Test-NetConnection 192.168.1.50 -Port 8772`. Espere `TcpTestSucceeded` igual a `True`. Esse teste verifica apenas a rede.

## 3. Configurar o evento com o PIN

Abra o [painel oficial local](http://127.0.0.1:8770/EBCS/draft-admin.html) no mesmo computador. Entre e selecione **Ao vivo**. Não use uma prévia para emitir os arquivos do evento.

1. Em **Equipes**, associe os perfis Steam dos jogadores. Cadastre os cinco por time para importar as estatísticas de todos. **Capitães** é opcional.
2. Em **Servidores**, confira se o receptor mostra o IP privado da organização. Clique em **Cadastrar servidor**, defina o nome público da arena, o IPv4 do servidor de jogos e a porta de jogo. Mantenha a integração ativa. Repita para as três instâncias.
3. Clique em **Gerar CFG** e baixe o arquivo de cada arena. Guarde também o comando de remoção em **Ver comandos privados**. Só essa tela mostra a credencial. Não compartilhe a tela, não envie os arquivos para o GitHub e não os guarde na pasta do site. Uma nova emissão invalida a anterior.
4. Copie cada arquivo para `game/csgo/cfg/` do servidor correspondente. Se várias instâncias usam a mesma pasta, mantenha os nomes diferentes.

### Vincular o elenco à Steam

Em **Equipes**, abra o time e cole o link no campo **Perfil Steam** ao lado de cada nick. Salve a equipe. O serviço aceita links `https://steamcommunity.com/id/apelido`, links `https://steamcommunity.com/profiles/SteamID64` e IDs numéricos. Um perfil só pode estar associado a um participante. Para desfazer o vínculo público, apague o campo e salve.

O link numérico e a foto ficam públicos no Draft. Salvar a equipe consulta as fotos novamente. Se não houver internet, use o SteamID64. A página mostra a última foto disponível para essa conta ou as iniciais. O perfil do primeiro jogador também identifica o capitão. Para cadastros feitos apenas em **Ao vivo → Capitães**, as abas MVP e Jogadores mostram a foto. O ID e o link permanecem privados.

O servidor compara a conta e a equipe, mesmo que o nick no CS2 seja outro. Para completar dados após o encerramento, salve os vínculos, abra o confronto em **Jogos** ou **Mata-mata** e marque **Importar estatísticas do servidor**. Confira a súmula antes de salvar. A importação preenche campos vazios e preserva correções. Se a conta errada tiver sido usada, retire os dados do participante incorreto antes de importar novamente.

## 4. Começar uma rodada

1. Deixe o receptor ligado. **Ao vivo** mostra as três arenas. Não é preciso selecionar rodada, mapa, servidor, CT ou confronto. Os controles manuais ficam recolhidos para uso excepcional antes de um jogo.
2. Antes da faca, execute no console dedicado de cada instância o comando exibido ao baixar o arquivo, como `exec ebcs_27015_XXXXXXXX.cfg`, usando o nome real. O CFG liga os logs e registra o destino. Mantenha o endereço em sigilo. Em **Servidores**, verifique o último sinal.
3. Depois da faca e da escolha dos lados, use `!live` como de costume. Confira se o console anuncia `>>> LIVE LIVE LIVE <<<` ou `>>> BOA SORTE!!!!! <<<`. A contagem começa no primeiro `Match_Start` após um desses anúncios. O comando de um jogador, o fim da faca e os reinícios da preparação, sozinhos, não liberam a partida.
4. O painel atualiza em cerca de 5 segundos. Cada CFG identifica uma arena. O receptor lê o mapa real e compara os SteamIDs de cada lado com os elencos. Exige três contas distintas de uma equipe em cada lado, equipes diferentes e um único confronto pendente. Preserva os primeiros pontos e a ordem da agenda mesmo se os times trocarem de lado.
5. Se o painel continuar aguardando, confira o sinal da arena, o mapa e a sequência de início no log do servidor. Sem o anúncio e o `Match_Start` seguinte, o receptor mantém o placar e as estatísticas em espera, mesmo com CT manual. Se a partida já começou sem esses registros, preserve o arquivo de log para revisar a súmula.
6. Se faltarem contas, confira os perfis em **Equipes**. Os nicks não substituem SteamIDs. Mistura de times, um time simultaneamente em outra arena, mapa incompatível ou início sem encerramento exigem revisão. O painel guarda os logs localmente e evita atribuir o resultado duvidoso.

### Encerramento automático

Na fase de pontos, **12 a 12 encerra a partida** e vale um ponto para cada equipe. O combate para de contar no ponto do empate. O receptor aceita a primeira tabela de estatísticas desse mesmo round, inclusive em outro lote, e descarta as ações posteriores. Uma vitória por 13 contra até 11 também encerra a partida. Se o servidor não enviar `Game Over`, o receptor aguarda até três segundos pela tabela, ou até 30 segundos se o bloco já começou a chegar. Um bloco truncado fica para revisão. A importação de arquivo aplica o mesmo corte.

No mata-mata, as prorrogações valem até o encerramento do mapa com vencedor.

Ao abrir o aplicativo ou receber a continuação de um jogo encerrado cedo, o receptor consulta os registros da partida na arena original. Confere mapa, lados e ao menos três contas de cada equipe. Um novo boletim com avanço no placar permite retomar a parcial. Um resultado válido recuperado aparece em **Histórico** uma única vez. Uma nova preparação, elencos conflitantes e correções manuais impedem a recuperação automática. Se o servidor parou de enviar dados e não há pontuação final confirmada, preserve o arquivo de log.

Se o mapa, os lados ou o placar não puderem ser confirmados, confira o aviso no painel e revise o jogo. O sistema preserva lançamentos manuais anteriores. Se faltar um vínculo Steam, o resultado válido e os jogadores identificados são salvos mesmo assim. Para completar a súmula, siga as instruções de [vínculo do elenco](#vincular-o-elenco-à-steam).

### Recuperar uma súmula por arquivo

No computador da organização, abra **Jogos** ou **Mata-mata**, selecione o mapa e clique em **Importar log do CS2**. Selecione um único arquivo `.log` completo de até 12 MB, extraído do ZIP ou RAR. Clique em **Analisar log**. Se faltar a identificação dos capitães, escolha quem começou de CT após a faca e repita a análise.

O painel verifica a data de início (27 ou 28/12/2026), anúncio, início, encerramento, mapa, placar e vínculos Steam das duas equipes. Confira a prévia e os avisos de jogadores sem dados. **Confirmar importação** substitui a súmula inteira, inclusive correções manuais. A prévia expira em dez minutos. Use **Histórico** para desfazer a última alteração. O arquivo original fica com a organização.

Se o receptor ainda estiver recebendo registros, aguarde 90 segundos sem sinal ou use **Encerrar mapa** depois de confirmar que a partida terminou. A confirmação da importação libera a arena pendente. Desfazer a súmula não reinicia a transmissão.

## 5. Disputar o mata-mata

1. Em **Mata-mata → Alterar formatos**, escolha MD1, MD3 ou MD5 para as duas semifinais e, separadamente, para a final. A configuração inicial é MD1 e MD3. Os mapas podem ser escolhidos antes de definir as equipes.
2. Após os 15 placares oficiais, confira os confrontos do 1º contra o 4º e do 2º contra o 3º. Se aparecer **Definir desempate**, ordene apenas os empatados e registre o critério da organização.
3. A mesma identificação automática vale para o mata-mata. O painel só aceita o próximo mapa disponível de cada série com os dois times definidos. Um empate na classificação que exija decisão da organização deve ser resolvido antes das semifinais.
4. O painel libera o próximo mapa conforme os resultados e avança os vencedores. Uma final MD3 termina em 2 a 0 ou 2 a 1. Para corrigir um resultado que mudaria os participantes de um mapa já registrado, retire primeiro os placares e as estatísticas dependentes, do último para o primeiro. Confira o histórico antes de desfazer alterações.

## 6. Conferir o site e terminar

- Veja o [sinal local do Draft](http://127.0.0.1:8770/api/original/draft/live) e a aba **Ao vivo** do [site oficial](https://faegod.github.io/EBCS/draft.html). O envio ao Pages tem intervalo mínimo de 15 segundos, e o site consulta a cada 10 segundos. Rede e cache podem acrescentar atraso. O sinal vence após 90 segundos sem atualização.
- Se o servidor não indicar o fim, use **Encerrar mapa** e confirme. Confira a súmula automática em **Jogos** e corrija eventuais pendências. As parciais não concedem pontos. O receptor volta a aguardar o próximo jogo de cada arena automaticamente. Só execute o CFG novamente se o receptor não estiver ativo na instância.
- Ao final do evento, rode o comando de remoção de cada destino no console correto e revogue as credenciais em **Servidores**. Aguarde a confirmação de publicação. Encerre o painel com Ctrl+C e remova a opção com `Remove-Item Env:EBCS_DRAFT_INGEST`.
