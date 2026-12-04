# Refinamento do MVP — plano e decisões

> Lista de ajustes pós-MVP (nov/2026). Ordem de execução abaixo; cada bloco é anunciado antes
> (o que é + resultado). Desde 01/11/2026 tudo é aplicado direto no código, com explicação detalhada
> e roteiro de teste a cada etapa; dúvida de regra se pergunta.

## Regra geral (decidida)

- **Geral x específico:** mudança feita na **grade / configurações** vale para **todas as aulas
  futuras que ainda não começaram**; aula passada ou acontecendo agora fica como está (histórico).
  Mudança feita numa **aula específica** (tela de Agendamentos) vale **só para ela**, e uma mudança
  geral posterior **não sobrescreve** o que foi alterado especificamente (só atualiza as aulas que
  ainda estão com o valor antigo da grade).
- **Academia cancelou a AULA = crédito devolvido** para todos, sempre, em qualquer horário.
- **Cancelar um AGENDAMENTO** (aluno ou recepção, dentro ou fora do prazo) **não estorna**, por
  segurança. No modelo novo isso já é o natural: antes do prazo o crédito ainda não saiu (sem custo);
  depois, saiu e não volta.
- **Histórico nunca some:** excluir só o que nunca foi usado; o resto é inativar/reativar.
- **Ação perigosa sempre confirma** (cancelar, inativar, desativar, excluir): diálogo próprio
  (`useConfirmAction` em `components/ui/confirm-dialog.tsx`), nunca `alert`. Se a API recusar
  (ex.: "possui movimentações"), o motivo aparece dentro do mesmo diálogo. Reativar/ativar não pergunta.

## Ordem

| # | Bloco | Modo | Status |
|---|---|---|---|
| 1 | Lote rápido: bug do menu Configurações; reativar e filtro de inativos | Direto | ✅ |
| 1a | Padrão de confirmação nas ações perigosas (painel e portal) | Direto | ✅ |
| 1b | Excluir quem não tem histórico (alunos, professores, planos) | Gabarito | ✅ |
| 2 | Migração única do schema (cor, aula restrita, preço no pacote) | Gabarito | ✅ |
| 3 | Grade (backend + tela) | Direto | ✅ |
| 4 | Agendamentos: cancelar e editar uma aula específica | Direto | ✅ |
| 5 | Aulas restritas | Direto | ✅ |
| 6 | Acesso de professores | Direto | ✅ |
| 7 | Cor da academia | Direto | ✅ |
| 8 | Dashboard real + filtro mensal | Direto | ✅ |
| 9 | Staging: `migrate deploy` + push + teste | — | ⏳ |

## Decisões por bloco

### 1 — Lote rápido ✅
- Menu "Configurações" estava com `role` (typo) e aparecia para professor → `roles`.
- Alunos, Professores e Planos: filtro "Mostrar inativos" funcionando e botão **Reativar**.
- Professores: a API passou a listar inativos só quando pedido (`?inactive=1`); os selects de
  aula/grade continuam só com ativos. CPF de professor inativo agora avisa "reative-o" em vez de
  dar erro 500 ao cadastrar de novo.

- Inativos aparecem com transparência nas listas (Alunos, Professores, Planos, Usuários).

### 1a — Confirmação ✅
- Pergunta antes em: inativar aluno, professor e usuário; desativar plano e horário da grade;
  cancelar pacote; cancelar agendamento (painel); cancelar aula (portal: Aulas e Minhas Aulas).

### 1b — Excluir
- Só exclui quem não tem vínculo: aluno sem pacote nem agendamento, professor sem aula nem horário
  na grade, plano nunca vendido. Com o diálogo de confirmação, o botão pode aparecer para todos: a API
  recusa quem tem histórico e o motivo aparece no próprio diálogo.

### 2 — Migração única
- `Academy.brandColor` (cor da academia).
- `ScheduleSlot.restricted` e `ClassSession.restricted` (aula restrita).
- `StudentPackage.price` (preço congelado na venda; pacotes antigos copiam o preço atual do plano).

### 3 — Grade
- Mudar professor/template de um horário → atualiza as aulas futuras dele (regra geral acima).
  Editar um template → atualiza as aulas futuras daquele template. Capacidade nunca abaixo das
  reservas de uma aula: bloqueia e lista quais.
- **Desativar** horário → cancela as aulas futuras dele ("aula cancelada pela academia", crédito
  devolvido). Agenda fixa dos alunos fica guardada; **reativar** gera as aulas de novo e a
  recorrência volta a reservar (avulsas não voltam).
- **Alterar dia/hora:** as aulas futuras do horário antigo são canceladas e as novas geradas. Quem
  tinha esse horário na agenda fixa **fica sem** (escolhe de novo se quiser).
- **Desativar:** aula futura sem nenhuma reserva é apagada (era só previsão); aula com reserva é
  cancelada (histórico). Ao reativar, as apagadas voltam e as canceladas continuam canceladas.
- **Excluir** horário só se estiver desativado e nunca tiver gerado aula; senão, só desativar.
- **Ver desativados**: filtro na grade.
- **Criar em vários dias** de uma vez (ex.: seg a qui 8h). Se algum dia já tem o horário, **não cria
  nenhum** e explica quais conflitam.
- **Tela:** formulário **no topo**, não limpa sozinho (botão "Limpar"); grade em **colunas por dia**,
  cada coluna com a linha do tempo do dia.
- Abaixo da largura da semana inteira (xl), cada dia abre e fecha como o card da agenda: fechado por
  padrão, com os horários à vista.

### 4 — Agendamentos
- **Cancelar a aula** (só aquela data, não o horário da grade): cancela todas as reservas, crédito
  devolvido sempre.
- **Editar uma aula específica** (professor, nome, duração, capacidade): vale só para ela.
  Capacidade não pode ficar abaixo das reservas. Mudar nome, duração ou capacidade solta a aula do
  template (`templateId = null`), para a próxima edição do template não sobrescrever. Trocar só o
  professor não solta: o nome e a duração continuam acompanhando o template.
- **Horário não muda** na edição: gerar a grade recriaria a aula no horário original. Cancela e cria outra.
- Aula cancelada continua segurando aquele horário (`@@unique([academyId, startAt])`): criar outra
  aula no mesmo minuto é recusado com explicação.

### 5 — Aulas restritas
- Some do portal para todos, menos para quem a academia inscreveu (esse vê, confirma e cancela).
- Marcável no **horário da grade** (as aulas geradas herdam) e na **aula avulsa**.
- **Sem recorrência** para experimental: a academia inscreve na aula; aluno avulso entra com plano
  "Avulsa" já cadastrado.
- Aluno não reserva aula restrita nem pela API: para ele a aula não existe ("Aula não encontrada").
- Marcar um horário como restrito vale para as aulas futuras dele (regra geral) e tira o horário da
  agenda fixa. **Quem já tem reserva continua inscrito.** Desmarcar não devolve a agenda fixa.
- Na tela de Agendamentos dá para marcar ou desmarcar uma aula só. A agenda fixa não reserva essa data.
- Quem cancela a própria reserva numa aula restrita deixa de ver a aula; voltar só pela academia.

### 6 — Acesso de professores
- Criado pela tela de Professores: e-mail + senha inicial definida por quem cria. Sem recuperação
  ("peça para a academia"). Inativar o professor = perde o acesso.
- Vê: Início (aulas e disparos; sem faturamento e sem pacotes vencendo), Agendamentos (todas as
  aulas), Mensagens, Alunos (só consulta) e Perfil.
- Acesso configurável por permissão: **futuro**.
- Quem já tem acesso: o mesmo botão de chave redefine a senha. Editar o nome do professor atualiza o
  nome do login; reativar o professor devolve o acesso.
- O papel Professor saiu do "Novo usuário": é pela tela de Professores que o login fica ligado ao
  cadastro. Só assim inativar o professor corta o acesso.
- Na API, o professor recebe só id e nome dos colegas (sem CPF e telefone) e não lê planos. O preço
  saiu da lista de pacotes do aluno. As leituras passaram a conferir no banco se o usuário segue
  ativo: sem isso, quem foi inativado ainda leria dados até o token vencer (15 min).
- Detalhe da aula: mostra só o que dá para fazer naquele momento (antes confirma/cancela; perto da
  aula marca presença; depois, só o resultado).

### 7 — Cor da academia
- 5 paletas prontas (as da landing) + "Personalizada" (seletor nativo). Prévia em tempo real,
  sem bloqueio de cor. Vale para painel e portal; logins seguem azul Moven. ADMIN/GESTOR alteram.

### 8 — Dashboard
- Hoje a dashboard está zerada (não existe `GET /api/dashboard`): construir os dados.
- Filtro **mensal** (escolha de período fica para o futuro).
- Faturamento pelo **preço congelado no pacote** (bloco 2). Card de faturamento **só para gestores**.
- Professor vê aulas e disparos; faturamento e pacotes vencendo ficam só para gestores. A API nem busca
  esses dados para ele (`GET /api/dashboard`).
- **O filtro de mês muda:** faturamento, pacotes vendidos, gráfico de 6 meses, alunos novos e disparos.
  **Não muda:** aulas de hoje, próxima aula, total de alunos ativos e pacotes pedindo atenção (são o agora).
- **Faturamento:** soma do preço dos pacotes vendidos no mês. Pacote **cancelado sai da conta** (também do
  mês em que foi vendido) e pacote de **preço zero não é venda**.
- **Pacotes pedindo atenção:** um por aluno ativo. Vencido há até 30 dias, sem créditos ou vencendo em até
  7 dias. Quem renovou não aparece.
- **Últimos disparos:** só o que saiu ou falhou. O worker agora separa job pulado (reserva cancelada, pacote
  renovado): continua SENT, mas sem `sentAt`. Jobs antigos pulados ficaram com `sentAt` e ainda aparecem
  como enviados. "Na fila" conta os das próximas 24h.

### Campos com máscara (pedido na mesma leva do bloco 7)
- Data, hora, CPF e telefone são digitados só com números e a máscara é **só da tela**
  (`masked()` em `lib/format.ts`). O seletor nativo de data saiu: no iOS e no Android era difícil de usar.
- O que sai para a API não muda: CPF e telefone só com dígitos, nascimento `AAAA-MM-DD`, aula em ISO.
  A conversão fica em `schemas/fields.ts`. A API agora só aceita nascimento `AAAA-MM-DD`.
- O máximo do zod é o máximo do campo: não dá para digitar além. Altura até 3 dígitos; peso até
  3 dígitos e 1 decimal.
- `lib/format.check.ts` cobre máscaras, datas impossíveis e a ida e volta até o login do portal.

### Agendamentos (mesma leva)
- O botão de criar aula fica no card do dia e o formulário já vem com o dia escolhido. Hoje vem com
  agora + 5 min; outro dia vem sem hora, para ninguém salvar um horário que não escolheu.

### 9 — Staging
Cópia da produção para os testes finais e a apresentação (decidido em 02/11/2026).

No ar em https://moven-staging.vercel.app. O webhook da conta atual da Meta aponta para ele.

| Peça | Produção | Staging |
|---|---|---|
| Código | `main` | `develop` |
| Web | Projeto atual na Vercel | Segundo projeto na Vercel, com `develop` como branch de produção |
| Banco | Projeto atual no Neon | Projeto próprio no Neon (`moven-staging`) |
| Worker | App no Coolify (`main`) | App no Coolify (`develop`) |
| Meta | Conta da academia, quando aprovada | Conta atual (número, token, templates e webhook) |
| Quem recebe | `WHATSAPP_ALLOWLIST=*` | Só os números da lista, com e sem o 9 |

- **Banco separado:** no Free do Neon são 100 CU-horas por mês por projeto, e o banco dorme com 5 min sem uso.
  Com o worker a cada 15 min são cerca de 65 CU-horas por mês, então o staging cabe no Free ligado direto.
- **Dia de teste:** `WORKER_CRON="* * * * *"` no Coolify (a cada minuto, o banco não dorme). Tirar depois.
- **Número fora da lista:** não recebe nada, mas aparece como "Enviado" na dashboard.
- **Simulador:** `/api/dev/*` só funciona na máquina local. No staging, a entrada vem do webhook real.

**Para a produção entrar no ar:**
1. Plano do Neon: Launch no dia em que a academia começar, com tamanho fixo em 0,25 CU e alerta de gasto. Mesmo
   com o worker econômico, o Início aberto na recepção passa do Free. O plano vale para a organização inteira:
   o staging fica em outra.
2. Conta da academia na Meta: templates `class_confirmation`, `welcome` e `plan_expiry` aprovados, com os
   mesmos nomes, idioma `pt_BR` e variáveis.
3. Webhook da conta da academia em `https://www.appmoven.com.br/api/webhooks/whatsapp` (com `www`). Se ela
   entrar no mesmo app da Meta, usar a URL por número para não tirar o webhook do staging.
4. Variáveis `WHATSAPP_*` da academia na Vercel e no Coolify, com `WHATSAPP_ALLOWLIST=*`, e redeploy.
5. `whatsappPhoneNumberId` da academia no banco de produção.
6. `prisma migrate deploy` na produção, merge na `main` e ligar o worker.

**Worker econômico (03/12/2026):**
- **Rodada:** a cada 15 min, pelo relógio. Créditos primeiro, depois toda a fila vencida, em blocos de 20. Uma
  rodada não começa antes de a anterior acabar, e dois workers ligados juntos não enviam em dobro.
- **Mensagem presa** (worker caiu no meio do envio): volta para a fila depois de 10 min.
- **Mensagem atrasada não sai:** boas-vindas, 3h depois do cadastro; lembrete, faltando menos de 1h para a aula
  (metade da antecedência, se ela for de 1h); vencimento, depois que o pacote venceu.
- **Período sem disparos** também é conferido no envio: lembrete e vencimento que caírem nele (atraso ou nova
  tentativa) esperam ele acabar. Boas-vindas não espera.
- **Cancelar depois do prazo** debita na hora, pelo WhatsApp e pelo painel, e o WhatsApp avisa. Tirar um horário da
  agenda fixa não cancela mais a reserva que já passou do prazo.
- **Aviso no Início:** mensagem que devia ter saído há mais de 45 min = worker parado.
- **Configurações, Disparos automáticos:** "Como vai funcionar" mostra exemplos que acompanham o que se digita
  (`DispatchCard`). Usa `reminderAt` e `reminderCutoffMin` (`lib/schedule.ts`), as mesmas funções do envio.
- **Teste:** `src/worker/worker.check.ts`, só em banco local (instruções no arquivo).

**Ajustes da rodada de testes (03/11/2026):**
- **Calendário e Próximas sem as reservas:** desde a recorrência, reservar não gravava o evento `BOOKED`, e o
  portal monta essas telas pelos eventos. O evento voltou, e o histórico agora junta eventos e reservas, então
  a reserva criada sem evento também aparece (só não tem a linha "Reservada" na linha do tempo).
- **Pontos do calendário:** cheio = tem ou teve lugar na aula (Reservada, Confirmada, Já foi, Faltou); vazado =
  não tem (Cancelada ou remarcada, Agenda fixa sem reserva). A regra e a legenda ficam em `lib/myClasses.ts`.
- **Autocadastro:** usa o `StudentForm` do painel, com o nome e a cor da academia. A data de nascimento é
  obrigatória só aqui (também na API), porque é com ela que o aluno entra no portal.
- **Depois do cadastro:** o botão "Ver agenda da academia" entra no portal com o CPF e a data recém-digitados,
  guardados só em memória. Se não der, abre o login.
- **Disparos automáticos** (Configurações): lembrete de aula em horas antes (12) e vencimento do plano em dias
  antes (3). Período sem disparos editável (22:00 às 07:00): o que cairia nele sai 1 hora antes de ele começar.
  Se esse momento já passou, sai na hora; se agora também é período bloqueado, sai quando ele acabar. Mudar a
  configuração recalcula a fila ainda não enviada. Boas-vindas sai logo depois do cadastro. Regra em `dispatchAt`
  (`lib/schedule.ts`).
- **Lembrete depois do prazo de cancelamento:** permitido (decidido em 03/11/2026). Quem agenda depois do prazo vê
  o aviso de que o aluno não vai conseguir cancelar, no painel e no portal.
- **Sidebar:** nuvens só abaixo do menu. **Barras:** `mv-liquid`, em CSS. O `expo-glass-effect` não foi instalado:
  fora do iOS ele é um `<View>` sem efeito e exigiria `expo` e `react-native` no projeto web. Serve se um dia houver
  app nativo.

## Pendentes de confirmação

- **Agendamentos antigos** (criados antes da recorrência, quando o crédito saía na hora): hoje, se
  cancelados antes do prazo, devolvem o crédito — senão o aluno pagaria por uma aula que no modelo
  novo sairia de graça. Somem sozinhos quando essas aulas passarem. Manter ou tirar?

## Decididos

- **Reabrir aula cancelada:** não existe; o diálogo avisa antes (decidido em 01/11/2026).
- **Quem cancela/edita aula:** ADMIN, GESTOR e PROFESSOR, as mesmas de criar (decidido em 01/11/2026).

## Depois (fora desta rodada)

- **Aviso de aula cancelada no WhatsApp:** hoje o aluno só vê em Minhas Aulas. Enviar precisa de um
  template novo aprovado na Meta.
- Agenda fixa guardada de horário desativado se perde se o aluno salvar a agenda enquanto o horário
  está desativado (o save trata como removido).

- Recorrência configurada pela academia na ficha do aluno (hoje só o aluno monta a agenda fixa).
- Janela de cancelamento x confirmação no WhatsApp: a mensagem sai 12h antes; se a academia
  configurar janela de 12h ou mais, o "Cancelar" pelo WhatsApp chega depois do prazo. Limitar a
  janela a 11h resolve.
- Permissões configuráveis por papel.
- Login do portal só pelo CPF: com o mesmo CPF em duas academias, entra na primeira encontrada. Só importa
  quando houver mais de uma academia usando o sistema.
