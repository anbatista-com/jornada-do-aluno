// ============================================================
// Jornada do Aluno — dados de demonstração (fictícios)
// Fonte: anexos do desafio, "as is". Nenhum dado real.
// ============================================================

// Anexo B — Ofertas cadastradas (duracaoMeses usado para estimativa de expiração)
const SEED_OFFERS = [
  { nome: "Programa Anual",      preco: "R$ 1.497 à vista",    grupo: "Alunos", duracaoMeses: 12 },
  { nome: "Programa Anual 12x",  preco: "12x de R$ 124,75",    grupo: "Alunos", duracaoMeses: 12 }
  // "Oferta Janeiro" NÃO está cadastrada (caso de demonstração: oferta sem regra de acesso)
];

// Anexo A — Vendas dos últimos dias (dados "as is")
const SEED_SALES = [
  { id: "V001", data: "2026-11-20", email_compra: "ana.souza@exemplo.com",      plataforma: "A", oferta: "Programa Anual",     status: "aprovada" },
  { id: "V002", data: "2026-11-20", email_compra: "bruno.lima@exemplo.com",     plataforma: "B", oferta: "Programa Anual 12x", status: "aprovada" },
  { id: "V003", data: "2026-11-21", email_compra: "carla.mendes@exemplo.com",   plataforma: "A", oferta: "Programa Anual",     status: "reembolsada" },
  { id: "V004", data: "2026-11-22", email_compra: "diego.alves@exemplo.com",    plataforma: "C", oferta: "Programa Anual",     status: "aprovada" },
  { id: "V005", data: "2026-11-23", email_compra: "elisa.rocha@exemplo.com",    plataforma: "A", oferta: "Oferta Janeiro",     status: "aprovada" },
  { id: "V006", data: "2026-11-23", email_compra: "fabio.nunes@exemplo.com",    plataforma: "B", oferta: "Oferta Janeiro",     status: "aprovada" },
  { id: "V007", data: "2026-11-24", email_compra: "gabi.costa@exemplo.com",     plataforma: "A", oferta: "Programa Anual 12x", status: "aprovada" },
  { id: "V008", data: "2026-11-24", email_compra: "helena.prado@exemplo.com",   plataforma: "C", oferta: "Oferta Janeiro",     status: "aprovada" },
  { id: "V009", data: "2026-11-25", email_compra: "igor.santos@exemplo.com",    plataforma: "A", oferta: "Programa Anual",     status: "aprovada" },
  { id: "V010", data: "2026-11-25", email_compra: "julia.ramos@exemplo.com",    plataforma: "B", oferta: "Programa Anual",     status: "reembolsada" },
  { id: "V011", data: "2026-11-26", email_compra: "karen.dias@exemplo.com",     plataforma: "A", oferta: "Programa Anual 12x", status: "aprovada" },
  { id: "V012", data: "2025-11-10", email_compra: "leo.martins@exemplo.com",    plataforma: "A", oferta: "Programa Anual",     status: "aprovada" }
];

// Anexo C — Membros da comunidade (nomes completos construídos a partir dos e-mails; fictícios)
const SEED_MEMBERS = [
  { email: "ana.souza@exemplo.com",           nome: "Ana Souza",    grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-12-01", status: "ativo",      telefone: "+5541****0001", senha: "sj-2026-ana" },
  { email: "bruno.lima@exemplo.com",          nome: "Bruno Lima",   grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-11-21", status: "ativo",      telefone: "+5541****0002", senha: "sj-2026-bruno" },
  { email: "carla.mendes@exemplo.com",        nome: "Carla Mendes", grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-11-22", status: "ativo",      telefone: "+5541****0003", senha: "sj-2026-carla" },
  { email: "diego.alves@exemplo.com",         nome: "Diego Alves",  grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "nunca",      status: "onboarding", telefone: "+5541****0004", senha: "sj-2026-diego" },
  { email: "gabi.costa.trabalho@exemplo.com", nome: "Gabi Costa",   grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-11-30", status: "ativo",      telefone: "+5541****0007", senha: "sj-2026-gabi" },
  { email: "igor.santos@exemplo.com",         nome: "Igor Santos",  grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-11-29", status: "ativo",      telefone: "+5541****0009", senha: "sj-2026-igor" },
  { email: "julia.ramos@exemplo.com",         nome: "Julia Ramos",  grupos: "Alunos", nivel: "Básico",       ultimoAcesso: "2026-11-26", status: "ativo",      telefone: "+5541****0010", senha: "sj-2026-julia" },
  { email: "karen.dias@exemplo.com",          nome: "Karen Dias",   grupos: "Alunos", nivel: "Intermediário", ultimoAcesso: "2026-12-02", status: "ativo",     telefone: "+5541****0011", senha: "sj-2026-karen" },
  { email: "leo.martins@exemplo.com",         nome: "Leo Martins",  grupos: "Alunos", nivel: "Avançado",     ultimoAcesso: "2026-11-28", status: "ativo",      telefone: "+5541****0012", senha: "sj-2026-leo" },
  { email: "marcos.vieira@exemplo.com",       nome: "Marcos Vieira", grupos: "Alunos", nivel: "Básico",      ultimoAcesso: "2026-10-15", status: "inativo",    telefone: "+5541****0000", senha: "sj-2026-marcos" }
];

// Anexo D — Fila de avaliação de nível (diego.alves "nunca pediu" → não entra na fila)
const SEED_LEVEL_REQUESTS = [
  { email: "bruno.lima@exemplo.com",   requestedAt: "2026-11-10", selfAssessment: "Entendo séries sem legenda, travo para falar", status: "aguardando", origem: "fila inicial" },
  { email: "igor.santos@exemplo.com",  requestedAt: "2026-11-12", selfAssessment: "Uso inglês no trabalho por e-mail",            status: "aguardando", origem: "fila inicial" },
  { email: "ana.souza@exemplo.com",    requestedAt: "2026-11-18", selfAssessment: "Sei o básico, tenho vergonha de falar",        status: "aguardando", origem: "fila inicial" },
  { email: "karen.dias@exemplo.com",   requestedAt: "2026-10-01", selfAssessment: "Morei 6 meses fora",                           status: "avaliada", origem: "fila inicial", resultado: "Intermediário" }
];

// ============================================================
// Autoavaliação — perguntas demonstrativas ORIGINAIS.
// Não constituem um teste padronizado (ex.: CEFR/Cambridge).
// ============================================================
const QUIZ_QUESTIONS = [
  { category: "vocabulário",
    text: "What is the opposite of “expensive”?",
    options: ["rich", "fast", "cheap", "new"], correct: 2 },
  { category: "vocabulário",
    text: "What does the word “usually” mean?",
    options: ["nunca", "com frequência", "sempre", "talvez"], correct: 1 },
  { category: "vocabulário",
    text: "Complete: “I need to ___ an appointment with the dentist.”",
    options: ["make", "do", "put", "borrow"], correct: 0 },
  { category: "vocabulário",
    text: "What does “affordable” mean?",
    options: ["muito caro", "desconfortável", "proibido", "que cabe no orçamento"], correct: 3 },
  { category: "gramática",
    text: "She ___ to work by bus every day.",
    options: ["go", "going", "goes", "gone"], correct: 2 },
  { category: "gramática",
    text: "If I ___ more time, I would study more.",
    options: ["had", "have", "will have", "having"], correct: 0 },
  { category: "gramática",
    text: "I have lived in this city ___ 2020.",
    options: ["for", "since", "from", "at"], correct: 1 },
  { category: "gramática",
    text: "There ___ many people at the event yesterday.",
    options: ["was", "is", "are", "were"], correct: 3 },
  { category: "compreensão",
    text: "Why does Maria feel confident now?",
    passage: "Maria moved to a new country last year. At first, speaking was difficult for her, but she joined a conversation group and practiced twice a week. Now she feels confident.",
    options: ["Because she practiced speaking regularly.", "Because she moved back home.", "Because she stopped studying.", "Because the language was easy from the start."], correct: 0 },
  { category: "compreensão",
    text: "According to the text, when is the library open later?",
    passage: "The community library opens at 9 a.m. and closes at 8 p.m. on weekdays. On Saturdays, it closes at 1 p.m.",
    options: ["On Saturdays.", "On weekdays.", "It is always open until 8 p.m.", "It never opens at 9 a.m."], correct: 1 }
];

// ============================================================
// CONFIGURAÇÃO DE NÍVEL — LIMITES ILUSTRATIVOS.
// A escola usa três níveis próprios (Básico, Intermediário, Avançado).
// Estes cortes NÃO foram validados pedagogicamente: são configuração
// demonstrativa, fácil de ajustar. O resultado é INDICATIVO e não
// rotula o aluno em padrões externos (ex.: CEFR).
// ============================================================
const LEVEL_CONFIG = {
  categories: ["vocabulário", "gramática", "compreensão"],
  // min = pontuação percentual mínima para o nível (avaliado de cima para baixo)
  thresholds: [
    { min: 80, level: "Avançado" },
    { min: 60, level: "Intermediário" },
    { min: 0,  level: "Básico" }
  ],
  explanations: {
    "Básico": "A maioria das respostas ficou nos fundamentos. Recomendamos consolidar vocabulário do dia a dia e estruturas básicas antes de avançar.",
    "Intermediário": "Você demonstra boa base, com espaço para crescer em estruturas mais complexas e compreensão de textos longer. Um nível intermediário tende a ser o melhor ponto de partida.",
    "Avançado": "Desempenho consistente nas três categorias. Conteúdos de nível avançado tendem a ser adequados para o seu momento."
  }
};

// ============================================================
// Exemplos de payload para o modal "Simular webhook"
// ============================================================
// Exemplos usam transações NOVAS (fora da planilha inicial) para que os
// contadores dos cartões reajam visivelmente ao processar o webhook.
const EXAMPLE_PAYLOAD_A = {
  event: "PURCHASE_APPROVED",
  data: {
    transaction: "V013",
    approved_at: "2026-12-15T14:02:11-03:00",
    product: { offer_name: "Oferta Janeiro" },
    buyer: { name: "Marina Costa", email: "Marina.Costa@exemplo.com ", phone: "+554****0013" }
  }
};

// Reembolso (Plataforma B) de uma compra aprovada existente na planilha (V002, Bruno Lima):
// cria um novo evento de reembolso — o contador "Reembolsos aguardando revisão" sobe de 2 para 3.
const EXAMPLE_PAYLOAD_B = {
  tipo: "reembolso",
  id_venda: "V002",
  data_evento: "15/12/2026 10:15",
  oferta: "Programa Anual 12x",
  cliente: { nome: "Bruno Lima", email: "bruno.lima@exemplo.com", telefone: "41999990002" }
};
