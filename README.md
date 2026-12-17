# Jornada do Aluno — Protótipo demonstrativo

Protótipo web responsivo para uma escola de inglês online, demonstrando as
intervenções de produto descritas no mapa de 1 página (`mapa.html`): painel
administrativo único (vendas, acessos, reembolsos, fila de revisão de nível e
simulação de webhooks) e autoavaliação de nível para o aluno.

**Identidade visual:** SpeakJourney (my.speakjourney.com) — logo oficial em SVG,
paleta `#233467` (navy) / `#035B9F` (azul) / `#D9C321` (amarelo), fontes
Space Grotesk e DM Sans (Google Fonts com fallback local — o app funciona offline).

## Como executar

1. Abra `index.html` em qualquer navegador moderno (duplo clique basta).
2. Não há backend, instalação ou build. Tudo roda localmente.
3. Os dados de demonstração são criados no primeiro acesso e ficam no
   `localStorage` do navegador (chaves `jornada_*`).
4. O mapa do desafio fica em `mapa.html` — abre no navegador e exporta PDF
   de 1 página via Ctrl+P (CSS de impressão já calibrado para A4).

## Testes

```bash
node testes/testes_unitarios.js
```

47 asserções sobre as regras puras (`app.js` Seção 1 + helpers): normalização
de e-mail, formatos de webhook A/B, dedupe e consolidação, casos de exceção dos
anexos (Gabi, Diego, Leo, Julia, oferta sem regra), regra de pontuação da
autoavaliação, volumes de dados, fluxo webhook → vendas → alunos e os exemplos
de payload dos contadores. A UI também foi validada por regressão automatizada
via browser (abertura dos modais, rascunho/efetivação, contadores).

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `index.html` | Estrutura, modais (webhook, revisão, edição de aluno) e acessibilidade |
| `styles.css` | Identidade visual SpeakJourney + layout responsivo |
| `data.js` | Dados fictícios (anexos A–D), perguntas originais, `LEVEL_CONFIG`, payloads de exemplo |
| `app.js` | Seção 1: regras de negócio puras · Seções 2–6: storage, UI admin, UI aluno, navegação |
| `mapa.html` | Entregável 1 — mapa de 1 página (travamentos, soluções, ordem de ataque) |
| `testes/testes_unitarios.js` | Suíte de testes das regras puras (`node testes/testes_unitarios.js`) |
| `assets/` | `logo-light.svg` (fundo escuro), `logo-color.svg` (fundo claro), `favicon.svg` |

Avisos de protótipo ficam na visão do aluno e nos modais (banner global removido
para a gravação de vídeo). As funções de exportação/restauração existem no
código, sem botões na barra superior.

## Regras implementadas (resumo)

**Webhook (modal "Simular webhook")**
- Valida JSON; identifica o formato da Plataforma A (`PURCHASE_APPROVED`) ou B (`reembolso`).
- Normaliza e-mail (trim + minúsculas) — ex.: `Marina.Costa@exemplo.com ` → `marina.costa@exemplo.com`.
- Duplicidade por combinação **plataforma + transação + tipo**; reenvio não cria segundo registro.
- Transação já presente na planilha inicial é **consolidada** com o webhook (sem linha duplicada).
- Oferta não cadastrada → "Oferta sem regra de acesso"; **nenhum grupo é inventado**.
- Compra aprovada com oferta conhecida → grupo esperado + "Acesso a conferir".
- Reembolso → "Reembolso: acesso a revisar"; **nada é removido** de sistema algum.
- E-mail diferente do cadastro com nome semelhante → "Possível divergência de e-mail",
  candidato sugerido, **associação exige revisão humana** (caso Gabi Costa).
- Último acesso "nunca" → possível questão de onboarding (caso Diego Alves).
- Expiração **estimada** = data da venda + duração da oferta, rotulada como estimativa
  (caso Leo Martins: 2025-11-10 + 12 meses → 2026-11-10).
- Comprador novo do webhook entra na **lista de alunos** (nível Básico, status
  onboarding) e, se a transação não está na planilha, no cartão de vendas.

**Fila de revisão de nível (visão administrativa)**
- Fica acima da tabela de eventos e mostra **apenas as revisões pendentes**.
- Botão "Ver relatório" expande: pontuação, desempenho por categoria e cada
  resposta do aluno (acerto/erro e resposta correta) — o professor não refaz a avaliação.
- "Marcar como revisada" abre o **modal de conclusão**: editar nome e **nível atribuído**
  (pode diferir da recomendação — o relatório não é alterado), **agendar avaliação 1:1**
  e **registrar mensagem ao aluno**. Ao salvar, o item sai da fila; agendamento e
  mensagem aparecem na visão do aluno.

**Modal "✎ Editar aluno"**
- Abre pelo **✎ ao lado do nome do aluno** (só ícone) em toda tela que mostra o
  aluno — lista e resultado (visão do aluno), fila de revisão, tabela e detalhe
  de eventos (visão admin; clique na linha da tabela abre o detalhe).
- Edita nome, **status** (ativo/onboarding/suspenso/inativo), **comunidade/grupo**,
  **telefone** e **senha** de acesso.
- As **pendências e ações** do aluno aparecem como chips com ✕: clicar no ✕ risca
  o chip (rascunho) e só **efetiva ao clicar em Salvar**; pendência resolvida marca
  o evento como revisado e os contadores dos cartões caem.
- O e-mail não é editável no modal — divergência de e-mail exige revisão no evento.

**Autoavaliação (visão do aluno)**
- A visão do aluno mostra a **lista de alunos**. Ao selecionar: aluno com resultado →
  o resultado é exibido **com o relatório de respostas** (acerto/erro por questão);
  sem resultado → a autoavaliação inicia direto para aquele aluno.
- Resultados fictícios pré-existentes: Ana (Básico, 4/10), Bruno (Intermediário,
  6/10), Igor (Intermediário, 7/10), Karen (Intermediário, 7/10) e Leo
  (Avançado, 9/10) — as respostas correspondem à pontuação exibida.
- 10 perguntas demonstrativas **originais** (vocabulário 4, gramática 4, compreensão 2) —
  não constituem um teste padronizado (não rotulam CEFR ou similar).
- A regra de pontuação está isolada em `computeLevel()` + `LEVEL_CONFIG` em `data.js`
  (limites ilustrativos ≥80% Avançado, ≥60% Intermediário — sujeitos a validação pedagógica).
- "Solicitar revisão do meu nível" salva no `localStorage` **com o relatório completo das
  respostas** e aparece na fila administrativa.

**Exemplos de webhook (contadores reagem)**
- Exemplo A (V013, Marina Costa, Oferta Janeiro): vendas 12→13 e pendências +1.
- Exemplo B (reembolso V002, Bruno Lima): reembolsos 2→3 e pendências +1
  ("membro ainda presente na comunidade").

## Limitações do protótipo

- Dados e ações vivem **somente no localStorage deste navegador**; nada é compartilhado.
- Webhooks, correções e revisões são **simulações locais** — nenhuma plataforma
  externa, comunidade ou grupo real é alterado.
- Dados fictícios; **não insira dados pessoais reais de alunos**.
- A recomendação de nível é indicativa; os cortes de pontuação são configuráveis e
  precisam de validação da equipe pedagógica.
- A data de expiração é estimativa calculada, não data oficial de contrato.
- Fontes carregam do Google Fonts quando há internet; sem internet, o layout usa
  fontes do sistema e continua funcional.

## Roteiro de demonstração (vídeo até 5 min)

1. **Abertura (30s)** — abrir `index.html`; logo e os 4 cartões-resumo com os
   dados fictícios; mencionar que tudo roda local, sem backend.
2. **Fila de revisão (45s)** — fila acima dos eventos com apenas pendentes;
   "Ver relatório" expandindo as respostas de um aluno.
3. **Concluir revisão (45s)** — "Marcar como revisada": atribuir nível
   (diferente da recomendação, se quiser), agendar 1:1 e mensagem; salvar e
   mostrar o item saindo da fila e o agendamento na visão do aluno.
4. **Webhook Plataforma A (45s)** — "Simular webhook" → exemplo A: e-mail
   normalizado, oferta sem regra, vendas 12→13 e pendências subindo.
5. **Webhook Plataforma B + pendências (45s)** — exemplo B (reembolso):
   reembolsos 2→3; abrir o evento na tabela (clique na linha) e mostrar as flags.
6. **Editar aluno (45s)** — ✎ ao lado do nome (na tabela ou fila): editar
   status/telefone, riscar pendências com ✕, cancelar (nada muda) e salvar
   (contadores caem).
7. **Visão do aluno (45s)** — lista de alunos; resultado salvo com relatório de
   respostas; autoavaliação de um aluno pendente; "Solicitar revisão do meu nível".
8. **Fechamento (15s)** — voltar ao painel: contadores refletindo tudo o que
   foi feito no vídeo.
