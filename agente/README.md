# Agente silencioso da Glacon

O agente recebe o texto de cada lista e guarda as versões aceitas em SQLite. Funciona localmente com Node.js 26 e os arquivos do projeto, sem instalar pacotes. Não envia mensagens, não acessa o WhatsApp e não modifica a Central, o ranking ou o site publicado.

## Usar o painel

Execute `node agente/servidor.cjs`, abra [Entrar](http://127.0.0.1:8765/EBCS/login.html) e use `admin` nos dois campos. O servidor escuta apenas no computador local. O login de protótipo não deve ser usado em produção.

1. Em **Bot do WhatsApp**, configure o identificador do grupo, os organizadores e os apelidos. Até conectar o WhatsApp, use o grupo local padrão e cole as listas em **Importar lista**.
2. Confira os inscritos, os convidados, a descrição e as reservas. **Publicar no site** libera o evento e as atualizações seguintes para a API pública. **Retirar do site** preserva o histórico privado. A troca do grupo ativo troca também os eventos disponíveis.
3. A página inicial consulta a API a cada 15 segundos enquanto estiver visível. No painel, use **Atualizar** para conferir as versões recebidas do conector. A pausa bloqueia novas importações e o conector. Ela não oculta as listas publicadas.

O painel local salva seus dados em `$HOME\.ebcs\listas\painel`. A simulação de terminal abaixo usa um banco separado. O serviço de partidas `live/server.cjs` usa a pasta `listas/servico` ao lado do banco de partidas e exige a chave administrativa da organização.

## Integrar o WhatsApp e o Pages

O conector do WhatsApp ainda precisa ser instalado. O agente não envia mensagens. Defina `EBCS_BOT_KEY` no servidor com uma chave base64url exclusiva de 32 a 128 caracteres, fora da pasta pública. Entregue essa chave somente ao processo do conector.

- O conector deve encaminhar cada mensagem a `POST /api/listas/receber` com `Authorization: Bearer <chave do conector>` e JSON com `id`, `grupo`, `autor`, `instante` ISO com fuso e `texto`. Use os metadados autenticados do WhatsApp. O servidor ignora pedidos de correção nessa rota. O retorno contém o status e, quando aplicável, o motivo. Uma pausa retorna HTTP 409.
- O painel consulta e altera a configuração por `GET` e `POST /api/listas/admin` com credencial administrativa. A chave do conector não acessa essa rota. A rota de sessão de protótipo só existe para uso local.
- O site lê `GET /api/listas/eventos` sem credenciais. Para usar o GitHub Pages, hospede o serviço com HTTPS, inclua a origem do Pages em `EBCS_ORIGINS` e defina `EBCS_LISTAS_PUBLICA` em `listas-api.js` com essa origem HTTPS do serviço, sem barra final. A origem selecionada no painel vale apenas para aquela aba. Não inclua chaves no JavaScript público.

## Testar pelo terminal com uma lista copiada

Na raiz do projeto, abra o PowerShell 7. Copie uma mensagem completa no formato da Glacon, do título até as reservas, e execute o primeiro comando. Depois copie uma versão com mais um jogador e execute o segundo. O terceiro mostra os eventos em JSON.

```powershell
Get-Clipboard -Raw | node agente/cli.cjs abrir -
Get-Clipboard -Raw | node agente/cli.cjs copiar -
node agente/cli.cjs eventos
```

Também dá para usar um arquivo de texto UTF-8 fora do repositório. Para reproduzir uma lista antiga, informe quando a mensagem foi enviada. Sem ano na lista, o agente considera a próxima ocorrência da data, incluindo o próprio dia da mensagem, no horário de Brasília.

```powershell
node agente/cli.cjs abrir "$HOME\lista.txt" 2026-10-12T14:00:00-03:00
node agente/cli.cjs historico ID_DO_EVENTO
```

O ID aparece no resultado da abertura e em `eventos`. Na simulação, cada execução de importação equivale a uma nova mensagem. Use a mesma sequência cronológica do grupo.

## Regras da lista

- A primeira linha define o quadrangular (20) ou sextangular (30). Espaços entre as letras são aceitos. A descrição pode ocupar até três linhas antes da data.
- Informe Data, Horário com início e fim, e a seção Jogadores. Valor e Campeões são opcionais. O JSON usa centavos. A seção Reservas pode estar vazia.
- Use uma posição por linha, por exemplo `1 Nick`, `2` ou `3 Nick ( convidado )`. Linhas com hífen também funcionam. Os espaços vazios não contam como inscritos. O agente mantém a ordem e nunca promove reservas sozinho.
- Grupo, data e hora de início identificam o evento. Alterar a data ou o início abre outro evento quando o autor é organizador. A versão atual não faz reagendamento.
- Apenas organizadores abrem eventos e mudam o cabeçalho. Participantes podem preencher vagas livres e acrescentar reservas. O agente ignora conversas, outras origens, listas iguais e mensagens anteriores à versão aceita.
- Se aparecer `revisao`, confira o motivo no terminal. A lista vigente é preservada. Para resolver cópias concorrentes, reúna os nomes numa única lista. Para retirar, mover ou reinscrever alguém, confira a lista completa e use `Get-Clipboard -Raw | node agente/cli.cjs corrigir -`. A correção também passa pela validação de duplicatas e limites. Não há fila persistente de mensagens recusadas.

## Cadastros e privacidade

O agente compara nicks e variações de `central-dados.js` sem diferenciar maiúsculas. Nicks desconhecidos ou ambíguos ficam sem perfil. Para confirmar um apelido, crie `$HOME\.ebcs\listas\apelidos.json` com um objeto que associe cada apelido ao ID numérico verificado em `ebcsPublic.players`. A próxima importação usa esses vínculos. O histórico anterior permanece intacto.

O banco local fica em `$HOME\.ebcs\listas\eventos.sqlite`. Contém listas, versões e hashes de identificação, sem o texto integral da conversa ou o autor. Mantenha o banco, os arquivos de entrada e os apelidos fora da raiz publicada. O JSON inclui a descrição e os nicks como foram digitados. Revise esses campos antes de publicá-los e renderize como texto.

## Usar o núcleo diretamente em testes

Use `require('./agente/index.cjs').abrir({grupo, organizadores, pasta, apelidos})` com uma pasta privada separada da simulação e um array de IDs de organizadores. O adaptador deve obter grupo, autor, ID estável e instante ISO com fuso dos metadados autenticados da plataforma. Não aceite esses dados nem a permissão de correção do corpo da mensagem.

- `agente.receber({id, grupo, autor, instante, texto})` retorna `criado`, `atualizado`, `ignorado` ou `revisao` no campo `status`. Somente uma ação administrativa confirmada deve incluir `corrigir: true` com novo ID.
- `agente.eventos()` retorna o formato `ebcs-eventos-1` com inscrições, vagas, reservas e vínculos públicos disponíveis. A camada de gestão filtra as publicações antes de responder ao site.
- `agente.historico(id)` consulta as versões aceitas. Use `agente.fechar()` ao encerrar o processo.

Execute `node --test tests/agente.cjs` para validar o agente em bancos temporários.
