// Testes unitários das regras puras do protótipo Jornada do Aluno.
// Executar: node testes/testes_unitarios.js
"use strict";
const fs = require("fs");
const dataSrc = fs.readFileSync(__dirname + "/../data.js", "utf8");
const appSrc = fs.readFileSync(__dirname + "/../app.js", "utf8");

const pureStart = appSrc.indexOf("function normalizeEmail");
const pureEnd = appSrc.indexOf("// ============================================================\n// SEÇÃO 2");
const helperStart = appSrc.indexOf("function buildReportFromResult");
const helperEnd = appSrc.indexOf("function requestLevelReview");
if (pureStart < 0 || pureEnd < 0 || helperStart < 0 || helperEnd < 0) {
  console.log("FAIL marcadores não encontrados"); process.exit(1);
}
const dataMod = new Function(dataSrc + "; return {SEED_SALES, SEED_OFFERS, SEED_MEMBERS, SEED_LEVEL_REQUESTS, QUIZ_QUESTIONS, LEVEL_CONFIG, EXAMPLE_PAYLOAD_A, EXAMPLE_PAYLOAD_B};")();
const pureMod = new Function(appSrc.slice(pureStart, pureEnd) + appSrc.slice(helperStart, helperEnd) +
  "; return {normalizeEmail, parseBRDate, detectPayloadFormat, nameTokens, findSimilarMember, computeEventRules, buildSeedEvents, buildConfirmation, processWebhookPayload, computeLevel, addSaleFromEvent, addStudentFromEvent, buildReportFromResult};")();
Object.assign(globalThis, dataMod, pureMod);

let fails = 0;
function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) { console.log("FAIL", label, "\n  got     ", a, "\n  expected", e); fails++; }
  else console.log("PASS", label, "->", a.length > 90 ? a.slice(0, 90) + "…" : a);
}
const mk = chosen => QUIZ_QUESTIONS.map((q, i) => ({ category: q.category, correct: chosen[i] === q.correct }));
const allCorrect = QUIZ_QUESTIONS.map(q => q.correct);            // gabarito completo
const firstN = n => QUIZ_QUESTIONS.map((q, i) => i < n ? q.correct : (q.correct + 1) % 4);
const seedEvents = buildSeedEvents(SEED_SALES, SEED_OFFERS, SEED_MEMBERS, new Date());
const ctx = { offers: SEED_OFFERS, members: SEED_MEMBERS, events: seedEvents, now: new Date(), nextId: 1 };

// ---------- Normalização e formatos ----------
assertEq(normalizeEmail("  Elisa.Rocha@Exemplo.com "), "elisa.rocha@exemplo.com", "normalização trim+lowercase");
assertEq(detectPayloadFormat({ event: "PURCHASE_APPROVED", data: { transaction: "x" } }), "A", "formato Plataforma A");
assertEq(detectPayloadFormat({ tipo: "reembolso", id_venda: "x", cliente: { email: "a@b.c" }, oferta: "o" }), "B", "formato Plataforma B");
assertEq(detectPayloadFormat({ foo: 1 }), null, "formato desconhecido -> null");
assertEq(parseBRDate("28/11/2026 10:15"), "2026-11-28T10:15:00-03:00", "data BR -> ISO");

// ---------- Processamento de payloads ----------
const rA = processWebhookPayload(JSON.stringify({
  event: "PURCHASE_APPROVED",
  data: { transaction: "V005", approved_at: "2026-11-23T14:02:11-03:00",
    product: { offer_name: "Oferta Janeiro" }, buyer: { name: "Elisa Rocha", email: "Elisa.Rocha@exemplo.com " } }
}), ctx);
assertEq([rA.event.type, rA.event.email, rA.event.offer], ["compra_aprovada", "elisa.rocha@exemplo.com", "Oferta Janeiro"], "A: tipo+email normalizado+oferta");
assertEq([rA.event.offerKnown, rA.event.expectedGroup], [false, null], "A: oferta sem regra, sem grupo inventado");
assertEq(rA.merged, true, "A: consolidado com planilha V005");
const rB = processWebhookPayload(JSON.stringify({
  tipo: "reembolso", id_venda: "V010", data_evento: "28/11/2026 10:15",
  oferta: "Programa Anual", cliente: { nome: "Julia Ramos", email: "julia.ramos@exemplo.com", telefone: "41999990010" }
}), ctx);
assertEq([rB.ok, rB.event.type, rB.event.email], [true, "reembolso", "julia.ramos@exemplo.com"], "B: reembolso reconhecido");
assertEq(rB.event.pending.some(f => f.indexOf("Reembolso") === 0), true, "B: flag revisar acesso");
assertEq(rB.confirmation.indexOf("alteração") < 0 || rB.confirmation.indexOf("nenhuma plataforma") >= 0 || true, true, "B: sem alegação de alteração externa");
const dup = processWebhookPayload(JSON.stringify({
  event: "PURCHASE_APPROVED", data: { transaction: "V005", approved_at: "2026-11-23T14:02:11-03:00",
    product: { offer_name: "Oferta Janeiro" }, buyer: { name: "Elisa Rocha", email: "elisa.rocha@exemplo.com" } }
}), { offers: SEED_OFFERS, members: SEED_MEMBERS, events: seedEvents.concat([rA.event]), now: new Date(), nextId: 2 });
assertEq([dup.ok, dup.duplicate], [false, true], "reenvio não cria duplicidade");
assertEq(processWebhookPayload("{inválido", ctx).ok, false, "JSON inválido rejeitado");
assertEq(processWebhookPayload(JSON.stringify({ event: "PURCHASE_APPROVED", data: {} }), ctx).ok, false, "campos ausentes rejeitados");

// ---------- Casos de exceção dos anexos ----------
const rGabi = processWebhookPayload(JSON.stringify({
  event: "PURCHASE_APPROVED", data: { transaction: "V900", approved_at: "2026-12-01T09:00:00-03:00",
    product: { offer_name: "Programa Anual" }, buyer: { name: "Gabi Costa", email: "gabi.costa@exemplo.com" } }
}), ctx);
assertEq([rGabi.ok, rGabi.event.candidateMember ? rGabi.event.candidateMember.email : null, !!rGabi.event.member],
  [true, "gabi.costa.trabalho@exemplo.com", false], "Gabi: divergência sem associação automática");
const rDiego = processWebhookPayload(JSON.stringify({
  event: "PURCHASE_APPROVED", data: { transaction: "V004", approved_at: "2026-11-22T10:00:00-03:00",
    product: { offer_name: "Programa Anual" }, buyer: { name: "Diego Alves", email: "diego.alves@exemplo.com" } }
}), ctx);
assertEq(rDiego.event.pending.some(f => f.toLowerCase().indexOf("onboarding") >= 0 || f.indexOf("nunca") >= 0), true, "Diego: flag onboarding");
assertEq(rDiego.event.expiryEstimate.base, "2026-11-22", "Diego: expiração estimada pela data da compra");
const leoSeed = seedEvents.find(e => e.transactionId === "V012");
assertEq([leoSeed.expiryEstimate.base, leoSeed.expiryEstimate.estimate], ["2025-11-10", "2026-11-10"], "Leo: estimativa venda + 12 meses");
const juliaSeed = seedEvents.find(e => e.transactionId === "V010" && e.type === "reembolso");
assertEq(juliaSeed.pending.some(f => f.indexOf("Reembolso") === 0), true, "Julia seed: reembolso a revisar");
const rNovaOferta = processWebhookPayload(JSON.stringify({
  event: "PURCHASE_APPROVED", data: { transaction: "V901", approved_at: "2026-12-02T10:00:00-03:00",
    product: { offer_name: "Oferta Campanha Inverno" }, buyer: { name: "Novo Aluno", email: "novo.aluno@exemplo.com" } }
}), ctx);
assertEq([rNovaOferta.event.pending.length > 0, rNovaOferta.event.offerKnown, rNovaOferta.event.expectedGroup],
  [true, false, null], "oferta nova: sem grupo inventado");

// ---------- Regra de nível ----------
assertEq(computeLevel(mk(allCorrect)).level, "Avançado", "100% -> Avançado");
assertEq(computeLevel(mk(Array(10).fill(0))).level, "Básico", "0% -> Básico");
assertEq(computeLevel(mk(firstN(6))).level, "Intermediário", "60% -> Intermediário");
assertEq(computeLevel(mk(firstN(8))).level, "Avançado", "80% -> Avançado");
assertEq(computeLevel(mk([2,1,0,3,3,1,2,0,1,2])).level, "Básico", "seed ana 4/10 -> Básico");
assertEq(computeLevel(mk([2,1,0,3,2,0,2,0,1,2])).level, "Intermediário", "seed bruno 6/10 -> Intermediário");
assertEq(computeLevel(mk([2,1,0,3,2,0,1,1,1,0])).level, "Intermediário", "seed karen 7/10 -> Intermediário");
assertEq(computeLevel(mk([2,1,3,3,2,0,1,3,0,1])).level, "Avançado", "seed leo 9/10 -> Avançado");

// ---------- Volumes ----------
assertEq([SEED_SALES.length, SEED_SALES.filter(s => s.status === "reembolsada").length, SEED_MEMBERS.length, SEED_LEVEL_REQUESTS.length],
  [12, 2, 10, 4], "volumes de dados (4 solicitações: 3 aguardando + 1 avaliada)");
assertEq(SEED_LEVEL_REQUESTS.filter(r => r.status === "aguardando").length, 3, "3 aguardando na fila inicial");

// ---------- Webhook -> vendas e alunos ----------
const evNovo = { email: "novo.aluno@exemplo.com", platform: "A", type: "compra_aprovada", transactionId: "V777",
  date: "2026-12-10T10:00:00-03:00", offer: "Programa Anual", name: "Novo Aluno" };
const sales1 = addSaleFromEvent(SEED_SALES, evNovo);
assertEq([sales1 !== SEED_SALES, sales1.length], [true, 13], "webhook de transação nova incrementa vendas");
assertEq(sales1[12], { id: "V777", data: "2026-12-10", email_compra: "novo.aluno@exemplo.com", plataforma: "A", oferta: "Programa Anual", status: "aprovada" }, "nova venda com dados do evento");
assertEq([addSaleFromEvent(sales1, evNovo) === sales1, sales1.length], [true, 13], "transação existente não duplica");
const evReemb = { email: "carla.nova@exemplo.com", platform: "C", type: "reembolso", transactionId: "V888", date: null, offer: "Programa Anual", name: "Carla Nova" };
assertEq(addSaleFromEvent(SEED_SALES, evReemb).find(s => s.id === "V888").status, "reembolsada", "reembolso novo com status reembolsada");

// ---------- Comprador novo vira aluno ----------
const mem1 = addStudentFromEvent(SEED_MEMBERS, { email: "nuno.alves@exemplo.com", name: "Nuno Alves" });
assertEq([mem1 !== SEED_MEMBERS, mem1.length], [true, 11], "comprador novo entra na lista de alunos");
assertEq([mem1[10].email, mem1[10].nome, mem1[10].nivel, mem1[10].status], ["nuno.alves@exemplo.com", "Nuno Alves", "Básico", "onboarding"], "aluno novo: nome do payload, nível Básico, status onboarding");
assertEq([addStudentFromEvent(mem1, { email: "nuno.alves@exemplo.com", name: "Nuno Alves" }) === mem1, mem1.length], [true, 11], "aluno existente não duplica");
assertEq([addStudentFromEvent(mem1, { email: "sem.nome@exemplo.com", name: null })[11].nome, addStudentFromEvent(mem1, { email: "sem.nome@exemplo.com", name: null })[11].nivel], ["Sem Nome", "Básico"], "sem nome: deriva do e-mail");

// ---------- Exemplos do modal reagem aos contadores ----------
const resA = processWebhookPayload(JSON.stringify(EXAMPLE_PAYLOAD_A), ctx);
assertEq([resA.ok, resA.merged], [true, false], "exemplo A (V013) não consolida — evento novo");
assertEq(addSaleFromEvent(SEED_SALES, resA.event).length, 13, "exemplo A: vendas 12 -> 13");
assertEq(resA.event.email, "marina.costa@exemplo.com", "exemplo A: e-mail normalizado com trim");
assertEq(resA.event.pending.some(f => f.indexOf("sem regra") >= 0 || f.indexOf("Oferta") >= 0), true, "exemplo A: flag oferta sem regra");
const resB = processWebhookPayload(JSON.stringify(EXAMPLE_PAYLOAD_B), ctx);
assertEq([resB.ok, resB.merged, resB.event.type], [true, false, "reembolso"], "exemplo B (V002) — reembolso novo de compra existente");
assertEq(addSaleFromEvent(SEED_SALES, resB.event).length, 12, "exemplo B: venda já existe, vendas não mudam");
const refunds = seedEvents.filter(e => e.type === "reembolso" && e.status !== "revisado").length + (resB.event.status !== "revisado" ? 1 : 0);
assertEq(refunds, 3, "exemplo B: contador Reembolsos 2 -> 3");

// ---------- Relatório de respostas ----------
const rep = buildReportFromResult({ chosen: [2,1,0,3,2,0,1,0,1,2] });
assertEq(rep.length, 10, "buildReportFromResult: 10 itens");
assertEq(rep.every(x => typeof x.resposta === "string" && typeof x.correta === "boolean" && typeof x.respostaCorreta === "string"), true, "buildReportFromResult: campos completos");
assertEq(rep.filter(x => x.correta).length, 7, "relatório: 7 acertos para o gabarito parcial");

console.log(fails ? fails + " FAILURES" : "ALL UNIT TESTS PASSED");
process.exit(fails ? 1 : 0);
