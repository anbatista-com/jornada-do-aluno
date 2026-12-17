// ============================================================
// Jornada do Aluno — protótipo demonstrativo
// Sem backend, sem APIs externas: todos os dados ficam no
// localStorage DESTE navegador. Dados fictícios.
// ============================================================
"use strict";

// ============================================================
// SEÇÃO 1 — REGRAS DE NEGÓCIO (funções puras: sem DOM, sem localStorage)
// ============================================================

function normalizeEmail(v) {
  return String(v == null ? "" : v).trim().toLowerCase();
}

// Converte "DD/MM/AAAA HH:mm" (Plataforma B) para ISO local (-03:00, fuso demonstrativo)
function parseBRDate(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})[ ,]+(\d{2}):(\d{2})$/.exec(String(s == null ? "" : s).trim());
  if (!m) return null;
  return m[3] + "-" + m[2] + "-" + m[1] + "T" + m[4] + ":" + m[5] + ":00-03:00";
}

function detectPayloadFormat(obj) {
  if (obj && typeof obj === "object" && !Array.isArray(obj) &&
      obj.event === "PURCHASE_APPROVED" && obj.data && obj.data.transaction) return "A";
  if (obj && typeof obj === "object" && !Array.isArray(obj) &&
      obj.tipo === "reembolso" && obj.id_venda) return "B";
  return null;
}

function nameTokens(s) {
  return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/).filter(Boolean);
}

// Procura membro por semelhança de nome (nome informado OU prefixo do e-mail).
// NUNCA associa automaticamente — só sugere candidato para revisão humana.
function findSimilarMember(ev, members) {
  const src = ev.name || (ev.email ? ev.email.split("@")[0] : "");
  const t = nameTokens(src);
  if (t.length < 2) return null;
  return members.find(m => {
    const mt = nameTokens(m.nome);
    return mt.length >= 2 && mt[0] === t[0] && mt[1] === t[1];
  }) || null;
}

// Aplica as regras de acesso/pendências a um evento (muta e retorna ev).
// ctx: { offers, members, now: Date }
function computeEventRules(ev, ctx) {
  const offer = ctx.offers.find(o => o.nome === ev.offer);
  ev.offerKnown = !!offer;
  ev.expectedGroup = offer ? offer.grupo : null;
  ev.accessMonths = offer ? offer.duracaoMeses : null;

  const flags = [];
  let rule;
  if (ev.type === "compra_aprovada") {
    if (offer) {
      rule = "Compra aprovada com oferta cadastrada → grupo esperado: \"" + offer.grupo +
        "\" (" + offer.duracaoMeses + " meses). Ação: conferir acesso na comunidade. Nenhuma alteração automática foi feita.";
      flags.push("Acesso a conferir");
    } else {
      rule = "Oferta não cadastrada → nenhuma regra de acesso aplicada. Nenhum grupo foi atribuído nem inventado. Requer definição de regra pela equipe.";
      flags.push("Oferta sem regra de acesso");
    }
  } else {
    rule = "Reembolso registrado → o acesso deve ser revisado manualmente pela equipe. Nenhuma remoção real foi executada.";
    flags.push("Reembolso: acesso a revisar");
  }

  const member = ctx.members.find(m => m.email === ev.email);
  ev.memberEmailFound = !!member;
  if (member) {
    ev.member = member;
    if (ev.type === "reembolso") flags.push("Membro ainda presente na comunidade — revisar acesso");
    if (ev.type === "compra_aprovada" && member.ultimoAcesso === "nunca")
      flags.push("Possível questão de onboarding (último acesso: nunca)");
    rule += " Membro localizado pelo e-mail (" + member.nome + ", nível " + member.nivel + ").";
  } else {
    const cand = findSimilarMember(ev, ctx.members);
    if (cand) {
      flags.push("Possível divergência de e-mail — exige revisão humana");
      ev.candidateMember = cand;
      rule += " E-mail não corresponde a nenhum membro; candidato por semelhança de nome: " +
        cand.nome + " (" + cand.email + "). A associação NÃO foi feita automaticamente.";
    } else {
      flags.push("E-mail não localizado na comunidade — revisar");
      rule += " E-mail não localizado na comunidade.";
    }
  }

  // Estimativa de expiração: data da venda + duração da oferta (ESTIMATIVA, não data oficial)
  if (ev.type === "compra_aprovada" && offer && ev.date) {
    const base = new Date(ev.date);
    if (!isNaN(base)) {
      const exp = new Date(base);
      exp.setMonth(exp.getMonth() + offer.duracaoMeses);
      ev.expiryEstimate = {
        base: base.toISOString().slice(0, 10),
        months: offer.duracaoMeses,
        estimate: exp.toISOString().slice(0, 10)
      };
      if (exp < ctx.now) flags.push("Acesso possivelmente expirado (estimativa — validar data real)");
    }
  }

  ev.pending = flags;
  ev.ruleApplied = rule;
  ev.status = ev.status || "pendente";
  return ev;
}

// Gera os eventos iniciais a partir da planilha de vendas (dados "as is")
function buildSeedEvents(sales, offers, members, now) {
  return sales.map(s => computeEventRules({
    id: "SEED-" + s.id,
    source: "planilha",
    platform: s.plataforma,
    type: s.status === "reembolsada" ? "reembolso" : "compra_aprovada",
    transactionId: s.id,
    date: s.data ? s.data + "T12:00:00-03:00" : null,
    offer: s.oferta,
    email: normalizeEmail(s.email_compra),
    name: null,
    raw: { origem: "planilha de vendas", id_venda: s.id, data: s.data, email: s.email_compra, plataforma: s.plataforma, oferta: s.oferta, status: s.status }
  }, { offers: offers, members: members, now: now }));
}

function buildConfirmation(ev, merged) {
  const parts = [];
  parts.push((ev.type === "compra_aprovada" ? "Compra aprovada " : "Reembolso ") +
    ev.transactionId + " (" + ev.offer + ") " + (merged ? "consolidado" : "registrado") + " localmente.");
  parts.push("E-mail normalizado: " + ev.email + ".");
  if (ev.type === "compra_aprovada" && ev.offerKnown)
    parts.push("Grupo esperado: " + ev.expectedGroup + " — ação pendente: conferir acesso.");
  if (ev.type === "compra_aprovada" && !ev.offerKnown)
    parts.push("Oferta sem regra de acesso: nenhum grupo atribuído.");
  if (ev.type === "reembolso")
    parts.push("Acesso marcado para revisão manual — nada foi removido.");
  if (ev.candidateMember)
    parts.push("Possível divergência de e-mail com " + ev.candidateMember.email + " — revisão humana necessária.");
  if (ev.expiryEstimate)
    parts.push("Expiração estimada: " + ev.expiryEstimate.estimate + " (estimativa: " + ev.expiryEstimate.base + " + " + ev.expiryEstimate.months + " meses).");
  parts.push("Nenhuma plataforma externa foi alterada.");
  return parts.join(" ");
}

// Processa o texto colado no modal. ctx: { offers, members, events, now, nextId }
// Retorna { ok:true, event, merged, confirmation } ou { ok:false, error }
function processWebhookPayload(rawText, ctx) {
  let obj;
  try {
    obj = JSON.parse(rawText);
  } catch (e) {
    return { ok: false, error: "JSON inválido: " + e.message + " Verifique vírgulas, aspas e chaves. Nada foi salvo." };
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj))
    return { ok: false, error: "O conteúdo deve ser um objeto JSON (começando com { ). Nada foi salvo." };

  const fmt = detectPayloadFormat(obj);
  if (!fmt)
    return { ok: false, error: "Formato de webhook não reconhecido. Esperado: Plataforma A (event \"PURCHASE_APPROVED\" com data.transaction) ou Plataforma B (tipo \"reembolso\" com id_venda). Nada foi salvo." };

  const missing = [];
  let ev;
  if (fmt === "A") {
    const d = obj.data || {}, buyer = d.buyer || {}, prod = d.product || {};
    if (!d.transaction) missing.push("data.transaction");
    if (!buyer.email) missing.push("data.buyer.email");
    if (!prod.offer_name) missing.push("data.product.offer_name");
    if (missing.length)
      return { ok: false, error: "Campos obrigatórios ausentes (Plataforma A): " + missing.join(", ") + ". Nada foi salvo." };
    ev = {
      platform: "A", type: "compra_aprovada", transactionId: String(d.transaction),
      date: d.approved_at || null, offer: String(prod.offer_name),
      email: normalizeEmail(buyer.email), name: String(buyer.name || "").trim() || null, raw: obj
    };
  } else {
    const cli = obj.cliente || {};
    if (!obj.id_venda) missing.push("id_venda");
    if (!cli.email) missing.push("cliente.email");
    if (!obj.oferta) missing.push("oferta");
    if (missing.length)
      return { ok: false, error: "Campos obrigatórios ausentes (Plataforma B): " + missing.join(", ") + ". Nada foi salvo." };
    ev = {
      platform: "B", type: "reembolso", transactionId: String(obj.id_venda),
      date: parseBRDate(obj.data_evento), offer: String(obj.oferta),
      email: normalizeEmail(cli.email), name: String(cli.nome || "").trim() || null,
      dateRaw: obj.data_evento || null, raw: obj
    };
  }
  ev.source = "webhook";
  ev.normalized = {
    plataforma: ev.platform,
    tipo: ev.type === "compra_aprovada" ? "compra aprovada" : "reembolso",
    transacao: ev.transactionId, data: ev.date, oferta: ev.offer, email: ev.email, nome: ev.name
  };

  // Duplicidade: combinação plataforma + identificador da transação + tipo do evento
  const key = ev.platform + "|" + ev.transactionId + "|" + ev.type;
  if ((ctx.events || []).some(x => x.dedupeKey === key))
    return { ok: false, duplicate: true, error: "Evento duplicado: já existe registro via webhook para plataforma " + ev.platform + ", transação " + ev.transactionId + ", tipo " + ev.type + ". Nada foi salvo." };
  ev.dedupeKey = key;

  // Consolidação: transação já presente na planilha inicial (mesma plataforma/transação/tipo)
  // é enriquecida com os dados do webhook em vez de criar uma segunda linha.
  const seedMatch = (ctx.events || []).find(x =>
    x.source === "planilha" && !x.dedupeKey &&
    x.platform === ev.platform && x.transactionId === ev.transactionId && x.type === ev.type);
  const merged = !!seedMatch;
  if (merged) {
    ev.id = seedMatch.id;
    ev.source = "webhook + planilha";
    ev.status = seedMatch.status === "revisado" ? "revisado" : "pendente";
    if (seedMatch.adminNote) ev.adminNote = seedMatch.adminNote;
  } else {
    ev.id = "WH-" + (ctx.nextId || 1);
  }
  computeEventRules(ev, ctx);
  return { ok: true, event: ev, merged: merged, confirmation: buildConfirmation(ev, merged) };
}

// Regra de pontuação da autoavaliação — ISOLADA e configurável.
// LIMITES ILUSTRATIVOS: precisam ser definidos e validados pela equipe pedagógica.
// Não rotula o resultado em padrões externos (ex.: CEFR).
function computeLevel(answers, config) {
  config = config || LEVEL_CONFIG;
  const perCategory = {};
  let correct = 0;
  config.categories.forEach(c => { perCategory[c] = { correct: 0, total: 0 }; });
  (answers || []).forEach(a => {
    if (!perCategory[a.category]) perCategory[a.category] = { correct: 0, total: 0 };
    perCategory[a.category].total++;
    if (a.correct) { perCategory[a.category].correct++; correct++; }
  });
  const percent = answers && answers.length ? Math.round(correct / answers.length * 100) : 0;
  const band = config.thresholds.find(t => percent >= t.min) || config.thresholds[config.thresholds.length - 1];
  const weak = config.categories.filter(c =>
    perCategory[c].total > 0 && perCategory[c].correct / perCategory[c].total < 0.6);
  let explanation = config.explanations[band.level];
  if (weak.length) explanation += " Pontos de atenção: " + weak.join(", ") + ".";
  return {
    level: band.level, percent: percent, correct: correct, total: answers ? answers.length : 0,
    perCategory: perCategory, explanation: explanation,
    thresholdsNote: "Limites ilustrativos (Avançado ≥ " + config.thresholds[0].min +
      "%, Intermediário ≥ " + config.thresholds[1].min +
      "%) — configuração demonstrativa, sujeita a validação pedagógica."
  };
}

// Registra uma venda recebida via webhook quando a transação ainda não existe na planilha.
// Retorna o MESMO array se nada mudar (permite comparar referências para saber se houve mudança).
function addSaleFromEvent(sales, ev) {
  if (sales.some(s => s.id === ev.transactionId)) return sales;
  return sales.concat([{
    id: ev.transactionId,
    data: ev.date ? String(ev.date).slice(0, 10) : null,
    email_compra: ev.email,
    plataforma: ev.platform,
    oferta: ev.offer,
    status: ev.type === "reembolso" ? "reembolsada" : "aprovada"
  }]);
}

// Registra o comprador como aluno quando ele ainda não existe na base.
// NÃO cria aluno quando há membro localizado ou apenas candidato por nome
// (divergência de e-mail) — nesse caso a associação exige revisão humana.
function addStudentFromEvent(members, ev) {
  if (members.some(m => m.email === ev.email)) return members;
  const local = (ev.email || "").split("@")[0] || "aluno";
  const nome = ev.name || local.split(/[^a-z]+/i).filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return members.concat([{
    email: ev.email,
    nome: nome,
    grupos: null,
    nivel: "Básico",           // todo aluno novo entra no nível Básico (dor atual da escola)
    ultimoAcesso: "nunca",
    status: "onboarding",      // novo comprador entra em onboarding até acessar a comunidade
    telefone: "",
    senha: "",
    origem: "webhook"
  }]);
}

// ============================================================
// SEÇÃO 2 — ARMAZENAMENTO LOCAL (localStorage com tratamento de falhas)
// ============================================================

const KEYS = {
  initialized: "jornada_demo_initialized",
  events: "jornada_events",
  sales: "jornada_sales",
  offers: "jornada_offers",
  members: "jornada_members",
  levelRequests: "jornada_level_requests",
  results: "jornada_student_results",
  adminNotes: "jornada_admin_notes"
};

function storageAvailable() {
  try { localStorage.setItem("__jornada_test", "1"); localStorage.removeItem("__jornada_test"); return true; }
  catch (e) { return false; }
}

function loadKey(name, fallback) {
  try {
    const v = localStorage.getItem(KEYS[name]);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) {
    toast("erro", "Não foi possível ler os dados salvos neste navegador. Use “Restaurar demonstração” para recomeçar.");
    return fallback;
  }
}

function saveKey(name, value) {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(value));
    return true;
  } catch (e) {
    toast("erro", "Não foi possível salvar neste navegador (armazenamento cheio ou bloqueado). A tela atual pode não ser preservada.");
    return false;
  }
}

function buildSeedResults() {
  // Resultados fictícios pré-existentes (alunos já avaliados), coerentes com os níveis do Anexo C
  const mk = chosen => QUIZ_QUESTIONS.map((q, i) => ({ category: q.category, correct: chosen[i] === q.correct }));
  const out = {};
  [
    ["ana.souza@exemplo.com",   [2, 1, 0, 3, 3, 1, 2, 0, 1, 2]],  // 4/10 → Básico
    ["bruno.lima@exemplo.com",  [2, 1, 0, 3, 2, 0, 2, 0, 1, 2]],  // 6/10 → Intermediário
    ["igor.santos@exemplo.com", [2, 1, 0, 3, 2, 0, 1, 0, 1, 2]],  // 7/10 → Intermediário
    ["karen.dias@exemplo.com",  [2, 1, 0, 3, 2, 0, 1, 1, 1, 0]],  // 7/10 → Intermediário
    ["leo.martins@exemplo.com", [2, 1, 3, 3, 2, 0, 1, 3, 0, 1]]   // 9/10 → Avançado
  ].forEach(pair => {
    const r = computeLevel(mk(pair[1]), LEVEL_CONFIG);
    out[pair[0]] = Object.assign({}, r, { chosen: pair[1], finishedAt: "2026-11-28T10:00:00-03:00" });
  });
  return out;
}

function seedDemoData() {
  const now = new Date();
  saveKey("initialized", true);
  saveKey("sales", SEED_SALES);
  saveKey("offers", SEED_OFFERS);
  saveKey("members", SEED_MEMBERS);
  saveKey("events", buildSeedEvents(SEED_SALES, SEED_OFFERS, SEED_MEMBERS, now));
  const seedResults = buildSeedResults();
  const seedRequests = JSON.parse(JSON.stringify(SEED_LEVEL_REQUESTS));
  // Solicitações aguardando revisão com resultado salvo carregam o relatório de respostas
  seedRequests.forEach(r => {
    const res = seedResults[r.email];
    if (r.status === "aguardando" && res && !r.report) {
      r.level = res.level;
      r.percent = res.percent;
      r.score = res.correct + " de " + res.total;
      r.perCategory = res.perCategory;
      r.report = buildReportFromResult(res);
    }
  });
  saveKey("levelRequests", seedRequests);
  saveKey("results", seedResults);
  saveKey("adminNotes", {});
}

// ============================================================
// SEÇÃO 3 — ESTADO E UTILITÁRIOS DE UI
// ============================================================

let state = {
  view: "admin",
  events: [], sales: [], offers: [], members: [], levelRequests: [], results: {}, adminNotes: {},
  filters: { tipo: "", status: "", plataforma: "" },
  selectedEventId: null,
  studentSel: null,
  queueOpen: null,
  quiz: null
};

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return esc(iso);
  const p = n => String(n).padStart(2, "0");
  const base = p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
  const hasTime = !/T00:00:00/.test(iso) || d.getHours() !== 12;
  return base + (hasTime ? " " + p(d.getHours()) + ":" + p(d.getMinutes()) : "");
}

function typeLabel(t) { return t === "compra_aprovada" ? "Compra aprovada" : "Reembolso"; }
function flagChip(f) {
  const cls = f.indexOf("Reembolso") === 0 ? "erro" : f.indexOf("Possível") === 0 ? "alerta" : "info";
  const ic = cls === "erro" ? "✖" : cls === "alerta" ? "⚠" : "ℹ";
  return '<span class="chip ' + cls + '"><span class="ic" aria-hidden="true">' + ic + '</span>' + esc(f) + "</span>";
}

function toast(kind, msg) {
  const area = document.getElementById("toast-area");
  if (!area) return;
  const ic = { ok: "✔", alerta: "⚠", erro: "✖", info: "ℹ" }[kind] || "ℹ";
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.setAttribute("role", "status");
  el.innerHTML = '<span class="ic" aria-hidden="true">' + ic + "</span><span>" + esc(msg) + "</span>";
  area.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

function persistAll() {
  saveKey("events", state.events);
  saveKey("levelRequests", state.levelRequests);
  saveKey("adminNotes", state.adminNotes);
}

// ============================================================
// SEÇÃO 4 — VISÃO ADMINISTRATIVA
// ============================================================

function renderAdmin() {
  renderCards();
  renderFilters();
  renderEventsTable();
  renderLevelQueue();
  renderEventDetail();
}

function pendingAccessEvents() {
  return state.events.filter(e => e.status !== "revisado" && e.pending && e.pending.length &&
    !e.pending.every(f => f.indexOf("Reembolso") === 0));
}

function renderCards() {
  const pends = pendingAccessEvents().length;
  const refunds = state.events.filter(e => e.type === "reembolso" && e.status !== "revisado").length;
  const recs = state.levelRequests.filter(r => r.status === "aguardando").length;
  const el = document.getElementById("cards-resumo");
  el.innerHTML =
    '<div class="resumo destaque"><div class="num">' + state.sales.length + '</div><div class="lbl">Total de vendas carregadas</div></div>' +
    '<div class="resumo alerta"><div class="num">' + pends + '</div><div class="lbl">Pendências de acesso</div></div>' +
    '<div class="resumo erro"><div class="num">' + refunds + '</div><div class="lbl">Reembolsos aguardando revisão</div></div>' +
    '<div class="resumo"><div class="num">' + recs + '</div><div class="lbl">Recomendações de nível aguardando revisão</div></div>';
}

function renderFilters() {
  const f = state.filters;
  document.getElementById("filtro-tipo").value = f.tipo;
  document.getElementById("filtro-status").value = f.status;
  document.getElementById("filtro-plataforma").value = f.plataforma;
}

function filteredEvents() {
  const f = state.filters;
  return state.events.filter(e =>
    (!f.tipo || e.type === f.tipo) &&
    (!f.status || e.status === f.status) &&
    (!f.plataforma || e.platform === f.plataforma));
}

function renderEventsTable() {
  const list = filteredEvents();
  const tbody = document.getElementById("events-tbody");
  const empty = document.getElementById("tabela-vazia");
  document.getElementById("tabela-scroll").style.display = list.length ? "" : "none";
  empty.style.display = list.length ? "none" : "block";
  tbody.innerHTML = list.map(e => {
    const aluno = (e.member && e.member.nome) || (e.candidateMember && e.candidateMember.nome + " (?)") || "—";
    const chips = (e.pending || []).slice(0, 2).map(flagChip).join("") +
      ((e.pending || []).length > 2 ? '<span class="chip neutro">+' + (e.pending.length - 2) + "</span>" : "");
    const sel = state.selectedEventId === e.id ? " selecionado" : "";
    const alunoEdit = (e.member || e.candidateMember)
      ? '<button class="btn-editar" title="Editar aluno" aria-label="Editar aluno ' + esc((e.member || e.candidateMember).nome) +
        '" onclick="openStudentModal(\'' + esc((e.member || e.candidateMember).email) + '\'); event.stopPropagation();">✎</button>'
      : "";
    return '<tr tabindex="0" data-id="' + esc(e.id) + '" class="' + sel.trim() + '" aria-label="Abrir detalhes do evento ' + esc(e.transactionId) + '"' +
      ' onclick="selectEvent(\'' + esc(e.id) + '\')" onkeydown="if(event.key===\'Enter\')selectEvent(\'' + esc(e.id) + '\')">' +
      "<td>" + fmtDate(e.date) + "</td>" +
      "<td>" + esc(aluno) + alunoEdit + "</td>" +
      "<td>" + esc(e.email) + "</td>" +
      "<td>" + typeLabel(e.type) + "</td>" +
      "<td>Plataforma " + esc(e.platform) + "</td>" +
      "<td>" + esc(e.offer) + "</td>" +
      '<td><span class="chip ' + (e.status === "revisado" ? "ok" : "alerta") + '"><span class="ic" aria-hidden="true">' +
        (e.status === "revisado" ? "✔" : "⏳") + "</span>" + (e.status === "revisado" ? "Revisado" : "Pendente") + "</span></td>" +
      '<td><div class="lista-chips">' + (chips || '<span class="chip neutro">Sem pendências</span>') + "</div></td>" +
      "</tr>";
  }).join("");
}

function onFilterChange(which, value) {
  state.filters[which] = value;
  renderEventsTable();
}

function selectEvent(id) {
  state.selectedEventId = id;
  renderEventsTable();
  renderEventDetail();
  const panel = document.getElementById("painel-detalhe");
  if (panel) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderEventDetail() {
  const container = document.getElementById("painel-detalhe");
  const ev = state.events.find(e => e.id === state.selectedEventId);
  if (!ev) { container.innerHTML = ""; return; }
  const aluno = (ev.member && ev.member.nome) || (ev.candidateMember && ev.candidateMember.nome + " (candidato — não associado)") || "—";
  const note = state.adminNotes[ev.id];
  const expHtml = ev.expiryEstimate
    ? "<h3>Expiração estimada (regra demonstrativa)</h3><p>Data da venda <strong>" + esc(ev.expiryEstimate.base) +
      "</strong> + " + ev.expiryEstimate.months + " meses → <strong>" + esc(ev.expiryEstimate.estimate) +
      "</strong>. Esta data é uma ESTIMATIVA calculada pelo protótipo, não uma data oficial de expiração.</p>"
    : "";
  const fixMsg = ev.correctedAt
    ? '<div class="msg-simulacao">🔧 Correção simulada em ' + fmtDate(ev.correctedAt) +
      ". Nenhuma plataforma externa foi alterada.</div>"
    : "";
  const editBtn = (ev.member || ev.candidateMember)
    ? '<button class="btn-editar" title="Editar aluno" aria-label="Editar aluno ' + esc((ev.member || ev.candidateMember).nome) +
      '" onclick="openStudentModal(\'' + esc((ev.member || ev.candidateMember).email) + '\')">✎</button>'
    : "";
  container.innerHTML =
    '<div class="detalhe"><h2>Evento ' + esc(ev.transactionId) + " — " + typeLabel(ev.type) +
    '<button class="btn btn-secundario" onclick="closeDetail()">Fechar ✕</button></h2>' +
    "<dl>" +
    "<dt>Data e hora</dt><dd>" + fmtDate(ev.date) + (ev.dateRaw ? " (recebido: " + esc(ev.dateRaw) + ")" : "") + "</dd>" +
    "<dt>Aluno</dt><dd>" + esc(aluno) + editBtn + "</dd>" +
    "<dt>E-mail (normalizado)</dt><dd>" + esc(ev.email) + "</dd>" +
    "<dt>Plataforma</dt><dd>Plataforma " + esc(ev.platform) + "</dd>" +
    "<dt>Oferta</dt><dd>" + esc(ev.offer) + (ev.offerKnown ? "" : " — <strong>sem regra de acesso</strong>") + "</dd>" +
    (ev.expectedGroup ? "<dt>Grupo esperado</dt><dd>" + esc(ev.expectedGroup) + "</dd>" : "") +
    "<dt>Transação</dt><dd>" + esc(ev.transactionId) + "</dd>" +
    "<dt>Origem</dt><dd>" + esc(ev.source) + "</dd>" +
    "<dt>Status</dt><dd>" + (ev.status === "revisado" ? "Revisado ✔" : "Pendente ⏳") + "</dd>" +
    "</dl>" +
    "<h3>Regra aplicada</h3><p>" + esc(ev.ruleApplied) + "</p>" +
    "<h3>Pendências encontradas</h3><div class=\"lista-chips\">" +
    ((ev.pending || []).map(flagChip).join("") || '<span class="chip ok"><span class="ic" aria-hidden="true">✔</span>Nenhuma</span>') +
    "</div>" + expHtml +
    "<h3>Dados recebidos</h3><pre class=\"bloco-pre\">" + esc(JSON.stringify(ev.raw, null, 2)) + "</pre>" +
    "<h3>Dados normalizados (salvos localmente)</h3><pre class=\"bloco-pre\">" +
    esc(JSON.stringify(ev.normalized || { resumo: "evento inicial da planilha", email: ev.email, oferta: ev.offer, tipo: typeLabel(ev.type) }, null, 2)) + "</pre>" +
    fixMsg +
    '<div class="campo"><label for="nota-admin">Nota administrativa (opcional)</label>' +
    '<textarea id="nota-admin" rows="2" placeholder="Anotação interna sobre este evento…">' + esc(note ? note.text : "") + "</textarea>" +
    '<div style="margin-top:8px"><button class="btn btn-secundario" onclick="saveAdminNote()">Salvar nota</button>' +
    (note ? ' <small style="color:var(--cinza)">Última edição: ' + fmtDate(note.updatedAt) + "</small>" : "") + "</div></div>" +
    '<div class="acoes-detalhe">' +
    '<button class="btn btn-azul" onclick="markReviewed()" ' + (ev.status === "revisado" ? "disabled" : "") + '>Marcar como revisado</button>' +
    '<button class="btn btn-secundario" onclick="simulateFix()">Simular correção</button>' +
    "</div></div>";
}

function closeDetail() {
  state.selectedEventId = null;
  renderEventsTable();
  renderEventDetail();
}

function markReviewed() {
  const ev = state.events.find(e => e.id === state.selectedEventId);
  if (!ev) return;
  ev.status = "revisado";
  ev.reviewedAt = new Date().toISOString();
  persistAll();
  renderAdmin();
  toast("ok", "Evento " + ev.transactionId + " marcado como revisado (apenas neste navegador).");
}

function simulateFix() {
  const ev = state.events.find(e => e.id === state.selectedEventId);
  if (!ev) return;
  ev.correctedAt = new Date().toISOString();
  persistAll();
  renderAdmin();
  toast("alerta", "Correção simulada, nenhuma plataforma externa foi alterada.");
}

function saveAdminNote() {
  const ev = state.events.find(e => e.id === state.selectedEventId);
  const ta = document.getElementById("nota-admin");
  if (!ev || !ta) return;
  state.adminNotes[ev.id] = { text: ta.value, updatedAt: new Date().toISOString() };
  persistAll();
  renderEventDetail();
  toast("ok", "Nota administrativa salva localmente.");
}

// ---------- Modal: simular webhook ----------

function openWebhookModal() {
  const ov = document.getElementById("modal-webhook");
  ov.classList.add("aberto");
  document.getElementById("webhook-payload").focus();
}

function closeWebhookModal() {
  document.getElementById("modal-webhook").classList.remove("aberto");
  document.getElementById("webhook-resultado").innerHTML = "";
}

function loadExample(which) {
  const payload = which === "A" ? EXAMPLE_PAYLOAD_A : EXAMPLE_PAYLOAD_B;
  document.getElementById("webhook-payload").value = JSON.stringify(payload, null, 2);
  document.getElementById("webhook-resultado").innerHTML = "";
  document.getElementById("webhook-payload").focus();
}

function processWebhook() {
  const text = document.getElementById("webhook-payload").value;
  const area = document.getElementById("webhook-resultado");
  area.innerHTML = '<div class="carregando"><span class="spin" aria-hidden="true"></span>Validando e processando…</div>';
  setTimeout(() => {
    const nextId = state.events.filter(e => String(e.id).indexOf("WH-") === 0).length + 1;
    const res = processWebhookPayload(text, {
      offers: state.offers, members: state.members, events: state.events, now: new Date(), nextId: nextId
    });
    if (!res.ok) {
      area.innerHTML = '<div class="area-erro"><div class="erro-msg" role="alert">✖ ' + esc(res.error) + "</div></div>";
      toast("erro", res.duplicate ? "Evento duplicado — nada foi salvo." : "Payload não processado — nada foi salvo.");
      return;
    }
    const idx = state.events.findIndex(e => e.id === res.event.id);
    if (idx >= 0) state.events[idx] = res.event; else state.events.push(res.event);
    // Transação nova (fora da planilha inicial) também entra em vendas — os cartões refletem
    const updatedSales = addSaleFromEvent(state.sales, res.event);
    if (updatedSales !== state.sales) { state.sales = updatedSales; saveKey("sales", state.sales); }
    // Comprador novo entra na lista de alunos da visão do aluno (exceto em divergência de e-mail)
    if (!res.event.member && !res.event.candidateMember) {
      const updatedMembers = addStudentFromEvent(state.members, res.event);
      if (updatedMembers !== state.members) { state.members = updatedMembers; saveKey("members", state.members); }
    }
    persistAll();
    state.selectedEventId = res.event.id;
    renderAdmin();
    area.innerHTML = '<div class="msg-sucesso" role="status">✔ ' + esc(res.confirmation) + "</div>";
    toast("ok", "Webhook processado (simulação local). Nenhuma plataforma externa foi alterada.");
  }, 400);
}

// ---------- Fila de recomendações de nível ----------

function toggleQueue(i) {
  state.queueOpen = state.queueOpen === i ? null : i;
  renderLevelQueue();
}

function renderLevelQueue() {
  const el = document.getElementById("fila-nivel");
  const pend = state.levelRequests.filter(r => r.status === "aguardando"); // apenas pendentes
  document.getElementById("fila-contador").textContent = pend.length + " aguardando revisão";
  if (!pend.length) {
    el.innerHTML = '<div class="vazio">Nenhuma revisão de nível pendente. Tudo em dia! ✔</div>';
    return;
  }
  el.innerHTML = pend.map(r => {
    const i = state.levelRequests.indexOf(r); // índice real para toggleQueue/reviewLevelRequest
    const member = state.members.find(m => m.email === r.email);
    const who = member ? member.nome : r.email;
    const chip = r.status === "aguardando"
      ? '<span class="chip alerta"><span class="ic" aria-hidden="true">⏳</span>Aguardando revisão</span>'
      : '<span class="chip ok"><span class="ic" aria-hidden="true">✔</span>Avaliada: ' + esc(r.resultado || r.level || "—") + "</span>";
    const origem = r.origem === "autoavaliação" && r.level
      ? "<small>Autoavaliação: " + r.percent + "% de acerto → recomendado <strong>" + esc(r.level) + "</strong></small>"
      : (r.selfAssessment ? "<small>Autoavaliação do aluno: “" + esc(r.selfAssessment) + "”</small>" : "");
    const reportBtn = r.report
      ? '<button class="btn btn-secundario" onclick="toggleQueue(' + i + ')" aria-expanded="' + (state.queueOpen === i) + '">' +
        (state.queueOpen === i ? "Ocultar relatório ▲" : "Ver relatório ▼") + "</button>"
      : "";
    const categorias = r.perCategory
      ? Object.entries(r.perCategory).map(([c, v]) =>
          c + ": " + v.correct + "/" + v.total).join(" · ")
      : "";
    const reportHtml = state.queueOpen === i && r.report
      ? '<div style="flex-basis:100%;border-top:1px solid var(--borda);margin-top:10px;padding-top:10px">' +
        '<strong style="font-size:.9rem">Relatório da autoavaliação — ' + esc(r.score) + " (" + r.percent +
        "%) → recomendado " + esc(r.level) + "</strong>" +
        (categorias ? '<div style="font-size:.85rem;color:var(--cinza);margin:4px 0 10px">' + esc(categorias) + "</div>" : "") +
        r.report.map((a, j) =>
          '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed var(--borda);font-size:.9rem">' +
          '<span class="chip ' + (a.correta ? "ok" : "erro") + '"><span class="ic" aria-hidden="true">' +
          (a.correta ? "✔" : "✖") + "</span>" + (a.correta ? "Acertou" : "Errou") + "</span>" +
          '<span style="flex:1"><strong style="text-transform:capitalize">' + esc(a.categoria) + "</strong> — " +
          esc(a.pergunta) + "<br><small>Resposta do aluno: “" + esc(a.resposta) + "”" +
          (a.correta ? "" : ' · Correta: “' + esc(a.respostaCorreta) + '”') + "</small></span>" +
          "</div>").join("") +
        "</div>"
      : "";
    const btn = r.status === "aguardando"
      ? '<button class="btn btn-secundario" onclick="openReviewModal(' + i + ')">Marcar como revisada</button>'
      : "";
    return '<div class="item-fila"><div class="quem"><strong>' + esc(who) +
      '<button class="btn-editar" title="Editar aluno" aria-label="Editar aluno ' + esc(who) + '" onclick="openStudentModal(\'' + esc(r.email) + '\')">✎</button></strong>' +
      "<small>" + esc(r.email) + " · solicitado em " + esc(r.requestedAt) + "</small>" + origem + "</div>" +
      chip + reportBtn + btn + reportHtml + "</div>";
  }).join("");
}

// ---------- Modal de conclusão de revisão ----------
// O professor pode editar dados do aluno (nome e nível atribuído — que pode
// diferir da recomendação da autoavaliação), agendar avaliação 1:1 e registrar
// mensagem ao aluno. O relatório da autoavaliação NÃO é alterado pela atribuição.
let reviewIdx = null;

function openReviewModal(i) {
  const r = state.levelRequests[i];
  if (!r) return;
  reviewIdx = i;
  const member = state.members.find(m => m.email === r.email);
  document.getElementById("review-aluno").textContent = member ? member.nome : r.email;
  document.getElementById("review-email").textContent = r.email;
  document.getElementById("review-recomendado").textContent = r.level || "—";
  document.getElementById("review-nome").value = member ? member.nome : "";
  document.getElementById("review-nivel").value = r.level || "Básico";
  document.getElementById("review-agenda").value = r.scheduledAt || "";
  document.getElementById("review-mensagem").value = r.mensagem || "";
  document.getElementById("modal-revisao").classList.add("aberto");
  document.getElementById("review-nome").focus();
}

function closeReviewModal() {
  document.getElementById("modal-revisao").classList.remove("aberto");
  reviewIdx = null;
}

function fmtDateTimeLocal(v) {
  if (!v) return "";
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] + " " + m[4] + ":" + m[5] : v;
}

function saveReview() {
  const i = reviewIdx;
  if (i == null) return;
  const r = state.levelRequests[i];
  const member = state.members.find(m => m.email === r.email);
  const nome = document.getElementById("review-nome").value.trim();
  const nivel = document.getElementById("review-nivel").value;
  const agenda = document.getElementById("review-agenda").value;
  const msg = document.getElementById("review-mensagem").value.trim();
  if (member) {
    if (nome) member.nome = nome;
    member.nivel = nivel; // nível atribuído pode diferir da recomendação
    saveKey("members", state.members);
  }
  r.status = "avaliada";
  r.reviewedAt = new Date().toISOString();
  r.assignedLevel = nivel;
  r.resultado = nivel; // chip usa o nível atribuído; r.level (recomendado) e r.report ficam intactos
  if (agenda) r.scheduledAt = agenda;
  if (msg) r.mensagem = msg;
  persistAll();
  closeReviewModal();
  renderAdmin();
  toast("ok", "Revisão salva — nível atribuído: " + nivel +
    (agenda ? " · avaliação 1:1 agendada para " + fmtDateTimeLocal(agenda) : "") +
    (msg ? " · mensagem registrada para o aluno" : "") +
    " (simulação local — nenhum grupo real foi alterado).");
}

// ---------- Modal de edição do aluno ----------
// Abre de todo container que mostra nome + e-mail (fila, lista, detalhe do evento,
// visão do aluno). Pendências aparecem como chips com ✕: clicar em ✕ marca a
// remoção (rascunho) — só efetiva ao clicar em Salvar.
let studentModalEmail = null;
let studentDraftRemovals = []; // ids "evento::flag" marcados para remoção

function memberPendencias(email) {
  const chips = [];
  state.events.forEach(e => {
    if (e.email === email && e.status !== "revisado")
      (e.pending || []).forEach(flag => chips.push({
        id: e.id + "::" + flag, eventId: e.id, flag: flag, transaction: e.transactionId
      }));
  });
  return chips;
}

function openStudentModal(email) {
  const m = state.members.find(x => x.email === email);
  if (!m) { toast("info", "Este e-mail não está na base de alunos — a associação exige revisão no evento."); return; }
  studentModalEmail = email;
  studentDraftRemovals = [];
  document.getElementById("aluno-modal-nome").textContent = m.nome;
  document.getElementById("aluno-modal-email").textContent = m.email;
  document.getElementById("aluno-nome").value = m.nome;
  document.getElementById("aluno-status").value = m.status || "ativo";
  document.getElementById("aluno-grupo").value = m.grupos || "Alunos";
  document.getElementById("aluno-telefone").value = m.telefone || "";
  document.getElementById("aluno-senha").value = m.senha || "";
  renderStudentPendencias();
  document.getElementById("modal-aluno").classList.add("aberto");
  document.getElementById("aluno-nome").focus();
}

function renderStudentPendencias() {
  const el = document.getElementById("aluno-pendencias");
  const chips = memberPendencias(studentModalEmail);
  if (!chips.length) {
    el.innerHTML = '<span class="chip ok"><span class="ic" aria-hidden="true">✔</span>Nenhuma pendência</span>';
    return;
  }
  el.innerHTML = chips.map(c => {
    const drafted = studentDraftRemovals.indexOf(c.id) >= 0;
    return '<span class="chip alerta pend' + (drafted ? " rascunho" : "") + '" title="Evento ' + esc(c.transaction) + '">' +
      esc(c.flag) +
      '<button type="button" class="chip-x" aria-label="Remover pendência: ' + esc(c.flag) +
      '" onclick="togglePendingChip(\'' + esc(c.id) + '\')">✕</button></span>';
  }).join("") +
  (studentDraftRemovals.length
    ? '<div style="font-size:.82rem;color:var(--cinza);margin-top:6px">' + studentDraftRemovals.length +
      ' pendência(s) marcada(s) para remoção — efetiva ao salvar.</div>'
    : "");
}

function togglePendingChip(id) {
  const i = studentDraftRemovals.indexOf(id);
  if (i >= 0) studentDraftRemovals.splice(i, 1); else studentDraftRemovals.push(id);
  renderStudentPendencias();
}

function closeStudentModal() {
  document.getElementById("modal-aluno").classList.remove("aberto");
  studentModalEmail = null;
  studentDraftRemovals = [];
}

function saveStudentEdits() {
  if (!studentModalEmail) return;
  const m = state.members.find(x => x.email === studentModalEmail);
  if (!m) return;
  m.nome = document.getElementById("aluno-nome").value.trim() || m.nome;
  m.status = document.getElementById("aluno-status").value;
  m.grupos = document.getElementById("aluno-grupo").value.trim() || "Alunos";
  m.telefone = document.getElementById("aluno-telefone").value.trim();
  m.senha = document.getElementById("aluno-senha").value;
  let removidas = 0;
  studentDraftRemovals.forEach(id => {
    const sep = id.indexOf("::");
    const ev = state.events.find(e => e.id === id.slice(0, sep));
    if (!ev || !ev.pending) return;
    const flag = id.slice(sep + 2);
    const before = ev.pending.length;
    ev.pending = ev.pending.filter(f => f !== flag);
    removidas += before - ev.pending.length;
    if (!ev.pending.length && ev.status !== "revisado") ev.status = "revisado"; // pendência resolvida fecha o evento
  });
  saveKey("members", state.members);
  saveKey("events", state.events);
  persistAll();
  const view = state.view;
  closeStudentModal();
  if (view === "admin") renderAdmin(); else renderStudent();
  toast("ok", "Aluno salvo" + (removidas ? " — " + removidas + " pendência(s) resolvida(s)" : "") +
    " (simulação local — nenhum sistema real foi alterado).");
}

// ============================================================
// SEÇÃO 5 — VISÃO DO ALUNO
// ============================================================

function renderStudent() {
  const el = document.getElementById("aluno-conteudo");
  if (state.quiz) {
    if (state.quiz.finished) renderResultView(el, state.quiz.email, state.quiz.result, true);
    else renderStudentQuestion(el);
    return;
  }
  if (state.studentSel) {
    const stored = state.results[state.studentSel];
    if (stored) { renderResultView(el, state.studentSel, stored, false); return; }
    startQuiz(state.studentSel);
    return;
  }
  renderStudentList(el);
}

// Lista de alunos: clicar mostra o resultado existente (com respostas) ou inicia a autoavaliação
function renderStudentList(el) {
  const aguardando = state.levelRequests.filter(r => r.status === "aguardando").map(r => r.email);
  el.innerHTML =
    '<div class="card">' +
    "<h2>Alunos</h2>" +
    '<p style="color:var(--cinza);font-size:.92rem;margin-bottom:14px">Selecione um aluno para ver o resultado da autoavaliação ou fazer o teste. Alunos sem resultado realizam a autoavaliação agora.</p>' +
    state.members.map(m => {
      const r = state.results[m.email];
      const pendente = aguardando.indexOf(m.email) >= 0;
      const chip = pendente
        ? '<span class="chip alerta"><span class="ic" aria-hidden="true">⏳</span>Aguardando revisão</span>'
        : r
          ? '<span class="chip ok"><span class="ic" aria-hidden="true">✔</span>Resultado: ' + esc(r.level) + " (" + r.percent + "%)</span>"
          : '<span class="chip info"><span class="ic" aria-hidden="true">✎</span>Autoavaliação pendente</span>';
      return '<div class="item-fila" role="button" tabindex="0" style="cursor:pointer" onclick="selectStudent(\'' + esc(m.email) + '\')" ' +
        'onkeydown="if(event.key===\'Enter\'||event.key===\' \')selectStudent(\'' + esc(m.email) + '\')" aria-label="Abrir aluno ' + esc(m.nome) + '">' +
        '<div class="quem"><strong>' + esc(m.nome) +
        '<button class="btn-editar" title="Editar aluno" aria-label="Editar aluno ' + esc(m.nome) + '" onclick="openStudentModal(\'' + esc(m.email) + '\'); event.stopPropagation();">✎</button></strong>' +
        "<small>" + esc(m.email) + " · nível atual: " + esc(m.nivel) + "</small></div>" +
        chip + "</div>";
    }).join("") +
    "</div>";
}

function selectStudent(email) {
  state.studentSel = email;
  state.quiz = null;
  if (!state.results[email]) { startQuiz(email); return; }
  renderStudent();
}

function backToStudentList() {
  state.studentSel = null;
  state.quiz = null;
  renderStudent();
}

function startQuiz(email) {
  state.quiz = {
    email: email || state.studentSel,
    index: 0,
    answers: Array(QUIZ_QUESTIONS.length).fill(null),
    finished: false,
    result: null
  };
  renderStudent();
}

function exitQuiz() {
  if (confirm("Sair do teste? As respostas desta tentativa serão descartadas.")) backToStudentList();
}

function renderStudentQuestion(el) {
  const q = state.quiz;
  const question = QUIZ_QUESTIONS[q.index];
  const member = state.members.find(m => m.email === q.email);
  const answered = q.answers.filter(a => a !== null).length;
  const nextDisabled = q.answers[q.index] === null ? "disabled" : "";
  el.innerHTML =
    '<div class="card">' +
    '<div class="progresso-linha"><strong>Pergunta ' + (q.index + 1) + " de " + QUIZ_QUESTIONS.length +
    "</strong><small style=\"color:var(--cinza)\">Aluno: " + esc(member ? member.nome : q.email) + "</small>" +
    '<button class="btn btn-perigo" onclick="exitQuiz()">Sair do teste</button></div>' +
    '<div class="barra-progresso"><div style="width:' + Math.round(answered / QUIZ_QUESTIONS.length * 100) + '%"></div></div>' +
    (question.passage ? '<div class="passagem">“' + esc(question.passage) + '”</div>' : "") +
    '<div class="enunciado">' + esc(question.text) + '</div>' +
    '<div role="group" aria-label="Opções de resposta">' +
    question.options.map((opt, i) =>
      '<button class="opcao" aria-pressed="' + (q.answers[q.index] === i) + '" onclick="answerQuestion(' + i + ')">' +
      '<span class="letra" aria-hidden="true">' + "ABCD"[i] + ".</span> " + esc(opt) + "</button>").join("") +
    "</div>" +
    '<div class="nav-quiz">' +
    '<button class="btn btn-secundario" onclick="prevQuestion()" ' + (q.index === 0 ? "disabled" : "") + ">← Anterior</button>" +
    '<button class="btn btn-primario" onclick="nextQuestion()" ' + nextDisabled + ">" +
    (q.index === QUIZ_QUESTIONS.length - 1 ? "Ver meu resultado" : "Próxima →") + "</button>" +
    "</div></div>";
}

function answerQuestion(i) {
  const q = state.quiz;
  q.answers[q.index] = i;
  renderStudent();
}

function prevQuestion() {
  const q = state.quiz;
  if (q.index > 0) { q.index--; renderStudent(); }
}

function nextQuestion() {
  const q = state.quiz;
  if (q.answers[q.index] === null) return; // exige resposta antes de avançar
  if (q.index < QUIZ_QUESTIONS.length - 1) { q.index++; renderStudent(); return; }
  finishQuiz();
}

function finishQuiz() {
  const q = state.quiz;
  const answers = QUIZ_QUESTIONS.map((question, i) => ({
    category: question.category, correct: q.answers[i] === question.correct
  }));
  const r = computeLevel(answers, LEVEL_CONFIG);
  q.result = r;
  q.finished = true;
  // Salva o resultado do aluno (com as respostas, para o relatório do professor)
  state.results[q.email] = Object.assign({}, r, { chosen: q.answers.slice(), finishedAt: new Date().toISOString() });
  saveKey("results", state.results);
  renderStudent();
}

function renderResultView(el, email, result, justFinished) {
  const member = state.members.find(m => m.email === email);
  const who = member ? member.nome : email;
  const r = result;
  const cls = { "Básico": "nivel-basico", "Intermediário": "nivel-intermediario", "Avançado": "nivel-avancado" }[r.level];
  const jaPediu = state.levelRequests.some(x => x.email === email && x.status === "aguardando");
  // Agendamento 1:1 e mensagem do professor (visíveis ao aluno após a revisão)
  const rev = state.levelRequests.find(x => x.email === email && (x.scheduledAt || x.mensagem));
  const agendamentoHtml = rev
    ? '<p style="text-align:center;font-size:.92rem;margin-bottom:6px">' +
      (rev.scheduledAt ? '📅 Avaliação 1:1 agendada para <strong>' + esc(fmtDateTimeLocal(rev.scheduledAt)) + "</strong>" : "") +
      (rev.scheduledAt && rev.mensagem ? "<br>" : "") +
      (rev.mensagem ? '✉️ Professor: “' + esc(rev.mensagem) + "”" : "") + "</p>"
    : "";
  // Relatório de respostas (mesmo esquema da fila do professor)
  const answersHtml = r.chosen && r.chosen.length === QUIZ_QUESTIONS.length
    ? "<h3 style=\"text-align:center;margin-bottom:8px\">Respostas</h3>" +
      QUIZ_QUESTIONS.map((q, i) => {
        const ok = r.chosen[i] === q.correct;
        return '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed var(--borda);font-size:.9rem">' +
          '<span class="chip ' + (ok ? "ok" : "erro") + '"><span class="ic" aria-hidden="true">' +
          (ok ? "✔" : "✖") + "</span>" + (ok ? "Acertou" : "Errou") + "</span>" +
          '<span style="flex:1"><strong style="text-transform:capitalize">' + esc(q.category) + "</strong> — " +
          esc(q.text) + "<br><small>Resposta: “" + esc(q.options[r.chosen[i]]) + "”" +
          (ok ? "" : ' · Correta: “' + esc(q.options[q.correct]) + '”') + "</small></span></div>";
      }).join("")
    : "";
  el.innerHTML =
    '<div class="card">' +
    '<div class="progresso-linha"><div><strong>' + esc(who) +
    '<button class="btn-editar" title="Editar aluno" aria-label="Editar aluno ' + esc(who) + '" onclick="openStudentModal(\'' + esc(email) + '\')">✎</button></strong>' +
    ' <small style="color:var(--cinza)">' + esc(email) + "</small></div>" +
    '<button class="btn btn-secundario" onclick="backToStudentList()">← Voltar para a lista</button></div>' +
    (justFinished ? '<p style="text-align:center;color:var(--verde);font-weight:600">✔ Autoavaliação concluída — resultado salvo localmente.</p>' : "") +
    '<h2 style="text-align:center">Resultado da autoavaliação</h2>' +
    '<div class="resultado-num">' + r.correct + " de " + r.total + "</div>" +
    '<p style="text-align:center;color:var(--cinza)">' + r.percent + "% de acerto</p>" +
    '<span class="nivel-badge ' + cls + '">Nível recomendado: ' + esc(r.level) + "</span>" +
    '<p style="max-width:560px;margin:0 auto 16px;text-align:center">' + esc(r.explanation) + "</p>" +
    "<h3 style=\"text-align:center;margin-bottom:8px\">Desempenho por categoria</h3>" +
    Object.entries(r.perCategory).map(([cat, v]) => {
      const pct = v.total ? Math.round(v.correct / v.total * 100) : 0;
      return '<div class="barra-categoria"><div class="linha"><span style="text-transform:capitalize">' + esc(cat) +
        "</span><span>" + v.correct + "/" + v.total + " (" + pct + "%)</span></div>" +
        '<div class="barra"><div style="width:' + pct + '%"></div></div></div>';
    }).join("") +
    answersHtml +
    '<p class="nota-limites">⚠ ' + esc(r.thresholdsNote) + "</p>" +
    agendamentoHtml +
    '<div id="pedido-confirmacao"></div>' +
    '<div class="nav-quiz">' +
    (jaPediu
      ? '<span class="chip alerta" style="align-self:center"><span class="ic" aria-hidden="true">⏳</span>Revisão do nível já solicitada — aguardando professor</span>'
      : '<button class="btn btn-primario" onclick="requestLevelReview()">Solicitar revisão do meu nível</button>') +
    '<button class="btn btn-secundario" onclick="startQuiz()">Refazer autoavaliação</button>' +
    "</div></div>";
}

// Monta o relatório de respostas (para o professor) a partir de um resultado salvo
function buildReportFromResult(stored) {
  return QUIZ_QUESTIONS.map((q, i) => ({
    pergunta: q.text,
    categoria: q.category,
    resposta: q.options[stored.chosen[i]],
    correta: stored.chosen[i] === q.correct,
    respostaCorreta: q.options[q.correct]
  }));
}

function requestLevelReview() {
  const email = state.quiz ? state.quiz.email : state.studentSel;
  const stored = state.results[email];
  if (!stored) return;
  if (state.levelRequests.some(x => x.email === email && x.status === "aguardando")) {
    toast("info", "Já existe uma solicitação aguardando revisão para este aluno.");
    return;
  }
  // Relatório com as respostas, para o professor revisar sem refazer a avaliação
  const report = buildReportFromResult(stored);
  state.levelRequests.push({
    email: email,
    requestedAt: new Date().toISOString().slice(0, 10),
    level: stored.level,
    percent: stored.percent,
    score: stored.correct + " de " + stored.total,
    perCategory: stored.perCategory,
    report: report,
    selfAssessment: null,
    status: "aguardando",
    origem: "autoavaliação"
  });
  persistAll();
  renderStudent();
  toast("ok", "Solicitação de revisão registrada localmente, com o relatório de respostas para o professor.");
}

// ============================================================
// SEÇÃO 6 — NAVEGAÇÃO, EXPORTAÇÃO E RESTAURAÇÃO
// ============================================================

function switchView(which) {
  state.view = which;
  document.getElementById("view-admin").classList.toggle("active", which === "admin");
  document.getElementById("view-aluno").classList.toggle("active", which === "aluno");
  document.getElementById("tab-admin").setAttribute("aria-pressed", which === "admin");
  document.getElementById("tab-aluno").setAttribute("aria-pressed", which === "aluno");
  if (which === "admin") renderAdmin(); else renderStudent();
}

function openDemoInfo() {
  document.getElementById("modal-dados").classList.add("aberto");
}

function closeDemoInfo() {
  document.getElementById("modal-dados").classList.remove("aberto");
}

function exportData() {
  const data = {};
  Object.keys(KEYS).forEach(k => {
    try {
      const v = localStorage.getItem(KEYS[k]);
      data[KEYS[k]] = v === null ? null : JSON.parse(v);
    } catch (e) { data[KEYS[k]] = "erro ao ler"; }
  });
  const blob = new Blob([JSON.stringify({ exportadoEm: new Date().toISOString(), prototipo: "Jornada do Aluno", dados: data }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "jornada-aluno-dados.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast("ok", "Dados locais exportados em JSON (arquivo baixado).");
}

function restoreDemo() {
  if (!confirm("Restaurar os dados de demonstração? Isso apaga as alterações feitas neste navegador (eventos processados, revisões e notas).")) return;
  seedDemoData();
  loadStateFromStorage();
  state.selectedEventId = null;
  state.quiz = null;
  renderAll();
  toast("ok", "Demonstração restaurada com os dados iniciais (apenas neste navegador).");
}

function loadStateFromStorage() {
  state.events = loadKey("events", []);
  state.sales = loadKey("sales", []);
  state.offers = loadKey("offers", []);
  state.members = loadKey("members", []);
  state.levelRequests = loadKey("levelRequests", []);
  state.results = loadKey("results", {});
  state.adminNotes = loadKey("adminNotes", {});
}

function renderAll() {
  if (state.view === "admin") renderAdmin(); else renderStudent();
}

function init() {
  if (!storageAvailable()) {
    document.getElementById("app-bloqueado").style.display = "block";
    document.getElementById("toggle-views").style.display = "none";
    document.getElementById("view-admin").classList.remove("active");
    return;
  }
  if (!loadKey("initialized", false)) seedDemoData();
  loadStateFromStorage();
  // Se dados essenciais sumiram (limpeza parcial), repõe a demonstração
  if (!state.sales.length || !state.offers.length || !state.members.length || !state.events.length) {
    seedDemoData();
    loadStateFromStorage();
  }
  renderAll();
}

// Fecha modal com Escape
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeWebhookModal(); closeDemoInfo(); closeReviewModal(); closeStudentModal(); }
});
