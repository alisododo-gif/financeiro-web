import { fill } from "../ui-fill.mjs";
import { appHTML as HTML, appCSS as CSS, appJS, logoBase64 as LOGO_BASE64 } from "../ui-gerado.mjs";
import { financialMonth } from "../monthly.mjs";
import { shiftMonth, invoiceDueOffset } from "../monthly.mjs";
import {validUsername} from '../username.mjs';
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// dist/worker.js
var ADMIN_TABLE = "usuarios";
var ADMIN_COLS = "id,usuario,role,is_admin,status,telefone,valor_mensalidade";
var ALLOWED_STATUS = /* @__PURE__ */ new Set(["ativo", "pendente", "inativo"]);
var privateJson = /* @__PURE__ */ __name((body, status = 200) => new Response(JSON.stringify(body), { status, headers: {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY"
} }), "privateJson");
var validId = /* @__PURE__ */ __name((raw) => /^\d{1,10}$/.test(raw || "") && Number.isSafeInteger(Number(raw)) && Number(raw) > 0, "validId");
var amountValid = /* @__PURE__ */ __name((x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1e6 && Math.abs(Math.round(x * 100) - x * 100) < 1e-3, "amountValid");
var credentialsValid = /* @__PURE__ */ __name((value) => typeof value === "string" && value.length >= 8 && value.length <= 128, "credentialsValid");
var usernameValid = value=>validUsername(value);
var safePhone = /* @__PURE__ */ __name((value) => typeof value === "string" && value.length <= 25 && /^[0-9\s()+-]*$/.test(value), "safePhone");
var adminUrl = /* @__PURE__ */ __name((env, table = ADMIN_TABLE) => {
  const u = new URL("/rest/v1/" + table, "https://hkfyvhthfshnddduckjs.supabase.co");
  return u;
}, "adminUrl");
async function adminDb(env, url, init = {}) {
  const resp = await fetch(url, { ...init, redirect: "follow", headers: {
    apikey: env.SUPABASE_BACKEND_KEY,
    accept: "application/json",
    ...init.body ? { "content-type": "application/json", "prefer": "return=representation" } : {}
  } });
  if (!resp.ok) {
    if (resp.status === 409) return { error: privateJson({ erro: "Conflito com um cadastro existente ou dados associados." }, 409) };
    console.error("Admin DB status", resp.status);
    return { error: privateJson({ erro: "N\xE3o foi poss\xEDvel concluir a opera\xE7\xE3o no banco de dados." }, 502) };
  }
  if (resp.status === 204) return { data: [] };
  try {
    return { data: await resp.json() };
  } catch {
    return { error: privateJson({ erro: "Resposta inv\xE1lida do banco." }, 502) };
  }
}
__name(adminDb, "adminDb");
async function checkAdmin(request, env) {
  if (!env?.PROD_API?.fetch) return { error: privateJson({ erro: "Servi\xE7o de sess\xE3o n\xE3o dispon\xEDvel." }, 503) };
  const u = new URL("/api/me", "https://financeiropro-migracao-preview.alisododo.workers.dev");
  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  let res;
  try {
    res = await env.PROD_API.fetch(new Request(u, { method: "GET", headers }));
  } catch {
    return { error: privateJson({ erro: "Falha ao verificar sua sess\xE3o." }, 503) };
  }
  ;
  if (res.status === 401) return { error: privateJson({ erro: "Sess\xE3o expirada. Entre novamente." }, 401) };
  if (!res.ok) return { error: privateJson({ erro: "N\xE3o foi poss\xEDvel verificar o administrador." }, 503) };
  const user = await res.json().catch(() => null);
  if (!user || user.admin !== true || !validId(String(user.id))) return { error: privateJson({ erro: "Acesso reservado ao administrador." }, 403) };
  if (typeof env.SUPABASE_BACKEND_KEY !== "string" || !env.SUPABASE_BACKEND_KEY.startsWith("sb_secret_"))
    return { error: privateJson({ erro: "Painel Admin preparado. Falta cadastrar o segredo SUPABASE_BACKEND_KEY nas configura\xE7\xF5es do Worker de homologa\xE7\xE3o." }, 503) };
  return { user };
}
__name(checkAdmin, "checkAdmin");
async function readBody(request) {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().startsWith("application/json")) return { error: privateJson({ erro: "Tipo de conte\xFAdo n\xE3o permitido." }, 415) };
  if (Number(request.headers.get("content-length") || 0) > 4096) return { error: privateJson({ erro: "Dados enviados s\xE3o muito grandes." }, 413) };
  const str = await request.text();
  if (str.length > 4096) return { error: privateJson({ erro: "Dados enviados s\xE3o muito grandes." }, 413) };
  try {
    const data = JSON.parse(str);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw 0;
    return { data };
  } catch {
    return { error: privateJson({ erro: "JSON inv\xE1lido." }, 400) };
  }
}
__name(readBody, "readBody");
async function adminReadUser(env, id) {
  const url = adminUrl(env);
  url.searchParams.set("select", ADMIN_COLS);
  url.searchParams.set("id", "eq." + id);
  url.searchParams.set("limit", "1");
  const r = await adminDb(env, url);
  if (r.error) return r;
  return { data: r.data?.[0] || null };
}
__name(adminReadUser, "adminReadUser");
async function dependenciesCount(env, id) {
  for (const table of ["movimentacoes", "contas", "cartoes", "contas_receber", "metas", "orcamentos", "clientes"]) {
    const url = adminUrl(env, table);
    url.searchParams.set("select", "id");
    url.searchParams.set("usuario_id", "eq." + id);
    url.searchParams.set("limit", "1");
    const r = await adminDb(env, url);
    if (r.error) return r;
    if (r.data?.length) return { count: 1 };
  }
  return { count: 0 };
}
__name(dependenciesCount, "dependenciesCount");
async function handleAdmin(request, env) {
  const url = new URL(request.url), method = request.method;
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) return privateJson({ erro: "M\xE9todo n\xE3o permitido." }, 405);
  if (method !== "GET") {
    if (request.headers.get("origin") !== url.origin) return privateJson({ erro: "Origem n\xE3o autorizada." }, 403);
    if (request.headers.get("x-financeiro-admin") !== "1") return privateJson({ erro: "Confirma\xE7\xE3o de opera\xE7\xE3o obrigat\xF3ria." }, 403);
  }
  const identity = await checkAdmin(request, env);
  if (identity.error) return identity.error;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 3 || parts.length > 4 || parts[2] !== "usuarios") return privateJson({ erro: "Rota administrativa inexistente." }, 404);
  const id = parts[3];
  if (id && !validId(id)) return privateJson({ erro: "Identificador inv\xE1lido." }, 400);
  if (method === "GET" && parts.length === 3) {
    const q = adminUrl(env);
    q.searchParams.set("select", ADMIN_COLS);
    q.searchParams.set("order", "id.asc");
    q.searchParams.set("limit", "500");
    const users=[];
    for(let offset=0;;offset+=500){
      q.searchParams.set("offset",String(offset));
      const r=await adminDb(env,q);if(r.error)return r.error;
      const page=r.data||[];users.push(...page);if(page.length<500)break;
    }
    const pending = users.filter((x) => x.status === "pendente").length;
    const active = users.filter((x) => x.status === "ativo");
    return privateJson({ usuarios: users, resumo: { total: users.length, ativos: active.length, pendentes: pending, mrr: active.reduce((n, x) => n + Number(x.valor_mensalidade || 0), 0) } });
  }
  if (method === "POST" && parts.length === 3) {
    const p = await readBody(request);
    if (p.error) return p.error;
    const d = p.data;
    if (!usernameValid(d.usuario) || !credentialsValid(d.senha) || !safePhone(d.telefone || "") || !ALLOWED_STATUS.has(d.status) || !amountValid(d.valor_mensalidade)) return privateJson({ erro: "Confira usu\xE1rio, senha (m\xEDnimo 8 caracteres), telefone, mensalidade e situa\xE7\xE3o." }, 400);
    const lookup = adminUrl(env);
    lookup.searchParams.set("select", "id");
    lookup.searchParams.set("usuario", "eq." + d.usuario.trim());
    lookup.searchParams.set("limit", "1");
    const found = await adminDb(env, lookup);
    if (found.error) return found.error;
    if (found.data?.length) return privateJson({ erro: "Esse nome de usu\xE1rio j\xE1 est\xE1 cadastrado." }, 409);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d.senha));
    const passwordHash = [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, "0")).join("");
    const payload = { usuario: d.usuario.trim(), senha: passwordHash, telefone: d.telefone || "", status: d.status, valor_mensalidade: d.valor_mensalidade, role: "user", is_admin: false };
    const insert = adminUrl(env);
    insert.searchParams.set("select", ADMIN_COLS);
    const result = await adminDb(env, insert, { method: "POST", body: JSON.stringify(payload) });
    if (result.error) return result.error;
    console.info("FinanceiroPro Admin - cadastro criado", result.data?.[0]?.id, "por", identity.user.id);
    return privateJson({ usuario: result.data?.[0] || null }, 201);
  }
  if (!id) return privateJson({ erro: "Rota n\xE3o suportada." }, 405);
  const target = await adminReadUser(env, id);
  if (target.error) return target.error;
  if (!target.data) return privateJson({ erro: "Usu\xE1rio n\xE3o encontrado." }, 404);
  if (target.data.is_admin === true || target.data.role === "admin" || Number(id) === Number(identity.user.id)) return privateJson({ erro: "N\xE3o \xE9 permitido alterar ou excluir um administrador." }, 403);
  if (method === "PATCH") {
    const p = await readBody(request);
    if (p.error) return p.error;
    const d = p.data;
    const fields = Object.keys(d);
    if (!fields.length || fields.some((k) => !["status", "telefone", "valor_mensalidade"].includes(k))) return privateJson({ erro: "Campos n\xE3o permitidos." }, 400);
    if ("status" in d && !ALLOWED_STATUS.has(d.status)) return privateJson({ erro: "Situa\xE7\xE3o inv\xE1lida." }, 400);
    if ("telefone" in d && !safePhone(d.telefone)) return privateJson({ erro: "Telefone inv\xE1lido." }, 400);
    if ("valor_mensalidade" in d && !amountValid(d.valor_mensalidade)) return privateJson({ erro: "Mensalidade inv\xE1lida." }, 400);
    const q = adminUrl(env);
    q.searchParams.set("id", "eq." + id);
    q.searchParams.set("select", ADMIN_COLS);
    const result = await adminDb(env, q, { method: "PATCH", body: JSON.stringify(d) });
    if (result.error) return result.error;
    console.info("FinanceiroPro Admin - cadastro atualizado", id, "por", identity.user.id);
    return privateJson({ usuario: result.data?.[0] || null });
  }
  if (method === "DELETE") {
    const p = await readBody(request);
    if (p.error) return p.error;
    if (p.data.confirmar !== target.data.usuario) return privateJson({ erro: "Para excluir, digite exatamente o nome do usu\xE1rio." }, 400);
    const hasData = await dependenciesCount(env, id);
    if (hasData.error) return hasData.error;
    if (hasData.count) return privateJson({ erro: "Este usu\xE1rio possui dados financeiros. Suspenda o acesso; a exclus\xE3o \xE9 bloqueada para preservar o hist\xF3rico." }, 409);
    const q = adminUrl(env);
    q.searchParams.set("id", "eq." + id);
    q.searchParams.set("select", ADMIN_COLS);
    const deleted = await adminDb(env, q, { method: "DELETE", body: JSON.stringify({}) });
    if (deleted.error) return deleted.error;
    console.info("FinanceiroPro Admin - cadastro exclu\xEDdo", id, "por", identity.user.id);
    return privateJson({ excluido: true });
  }
  return privateJson({ erro: "M\xE9todo n\xE3o suportado." }, 405);
}
__name(handleAdmin, "handleAdmin");
var FIN_URL = "https://hkfyvhthfshnddduckjs.supabase.co";
var financeHeaders = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
var financeJson = /* @__PURE__ */ __name((data, status = 200) => new Response(JSON.stringify(data), { status, headers: financeHeaders }), "financeJson");
var positiveId = /* @__PURE__ */ __name((id) => /^\d{1,10}$/.test(String(id || "")) && Number(id) > 0 && Number.isSafeInteger(Number(id)), "positiveId");
async function financeSession(request, env) {
  if (!env?.PROD_API?.fetch) return { error: financeJson({ erro: "Sess\xE3o temporariamente indispon\xEDvel." }, 503) };
  if (typeof env.SUPABASE_BACKEND_KEY !== "string" || !env.SUPABASE_BACKEND_KEY.startsWith("sb_secret_"))
    return { error: financeJson({ erro: "Conex\xE3o financeira indispon\xEDvel na homologa\xE7\xE3o." }, 503) };
  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  let response;
  try {
    response = await env.PROD_API.fetch(new Request("https://financeiropro-migracao-preview.alisododo.workers.dev/api/me", { method: "GET", headers }));
  } catch {
    return { error: financeJson({ erro: "N\xE3o foi poss\xEDvel verificar a sess\xE3o." }, 503) };
  }
  if (response.status === 401) return { error: financeJson({ erro: "Sess\xE3o expirada. Entre novamente." }, 401) };
  if (!response.ok) return { error: financeJson({ erro: "Falha na valida\xE7\xE3o de acesso." }, 503) };
  const user = await response.json().catch(() => null);
  if (!user || !positiveId(user.id)) return { error: financeJson({ erro: "Sess\xE3o inv\xE1lida." }, 403) };
  return { id: Number(user.id) };
}
__name(financeSession, "financeSession");
async function financeFetch(env, table, fields, filters, limit = 500, offset = 0) {
  if (!["cartoes", "contas", "movimentacoes", "contas_receber"].includes(table)) throw Error("TABLE_BLOCKED");
  const url = new URL("/rest/v1/" + table, FIN_URL);
  url.searchParams.set("select", fields);
  for (const [k, v] of Object.entries(filters)) url.searchParams.set(k, v);
  url.searchParams.set("limit", String(limit));
  if (offset) url.searchParams.set("offset", String(offset));
  const r = await fetch(url, { headers: { apikey: env.SUPABASE_BACKEND_KEY, accept: "application/json" }, redirect: "follow" });
  if (!r.ok) throw Error("DB_" + r.status);
  const data = await r.json();
  if (!Array.isArray(data)) throw Error("INVALID_DB_RESPONSE");
  return data;
}
__name(financeFetch, "financeFetch");
async function financeReadAll(env, table, fields, filters) {
  const rows = [];
  for (let p = 0; p < 20; p++) {
    const part = await financeFetch(env, table, fields, filters, 500, p * 500);
    rows.push(...part);
    if (part.length < 500) return rows;
  }
  throw Error("RESULT_LIMIT_EXCEEDED");
}
__name(financeReadAll, "financeReadAll");
var validYear = /* @__PURE__ */ __name((year) => /^\d{4}$/.test(String(year || "")) && Number(year) >= 2020 && Number(year) <= 2100, "validYear");
var validMonth = /* @__PURE__ */ __name((month) => /^(0[1-9]|1[0-2])$/.test(String(month || "")), "validMonth");
function financeCutoffDate(year, month, day) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(Number(day), last)).padStart(2, "0")}`;
}
__name(financeCutoffDate, "financeCutoffDate");
function financeCycle(ano, mes, diaFechamento) {
  const current = financeCutoffDate(ano, mes, diaFechamento);
  const previous = mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 };
  const start = financeCutoffDate(previous.ano, previous.mes, diaFechamento);
  const end = new Date(Date.parse(current + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
  return { inicio: start, fim: end, virada: current };
}
__name(financeCycle, "financeCycle");
async function handleFinanceiro(request, env) {
  const method = request.method, url = new URL(request.url), type = url.pathname.slice("/api/financeiro/".length);
  if (method !== "GET") return financeJson({ erro: "Esta vers\xE3o n\xE3o permite altera\xE7\xF5es financeiras." }, 405);
  if (!["ano", "fatura", "recebimentos", "vencimentos"].includes(type)) return financeJson({ erro: "Consulta inexistente." }, 404);
  const session = await financeSession(request, env);
  if (session.error) return session.error;
  try {
    const year = url.searchParams.get("ano");
    if (!validYear(year)) return financeJson({ erro: "Ano inv\xE1lido." }, 400);
    if (type === "recebimentos") return await financeRecebimentos(env, session.id, url);
    if (type === "vencimentos") return await financeVencimentos(env, session.id, url);
    if (type === "ano") {
      const rows = await financeReadAll(env, "movimentacoes", "id,data,tipo,descricao,valor,forma_pagamento,categoria,pago,cartao_id,mes_fatura,tags", {
        usuario_id: "eq." + session.id,
        and: `(data.gte.${year}-01-01,data.lt.${Number(year) + 1}-01-01)`
      });
      rows.sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")) || Number(b.id || 0) - Number(a.id || 0));
      return financeJson({ ano: Number(year), registros: rows, total: rows.length });
    }
    const month = url.searchParams.get("mes"), id = url.searchParams.get("cartao_id");
    if (!validMonth(month) || !positiveId(id)) return financeJson({ erro: "M\xEAs ou cart\xE3o inv\xE1lido." }, 400);
    const cards = await financeFetch(env, "cartoes", "id,nome_cartao,limite,dia_fechamento,dia_vencimento", {
      usuario_id: "eq." + session.id,
      id: "eq." + id
    }, 1);
    const card = cards[0];
    if (!card) return financeJson({ erro: "Cart\xE3o n\xE3o encontrado." }, 404);
    const expenses = await financeReadAll(env, "movimentacoes", "id,data,tipo,descricao,valor,pago,cartao_id,mes_fatura,forma_pagamento,categoria", {
      usuario_id: "eq." + session.id,
      cartao_id: "eq." + card.id
    });
    const isCredit = /* @__PURE__ */ __name((m) => m.tipo === "Despesa" && m.forma_pagamento === "Cart\xE3o de Cr\xE9dito", "isCredit");
    const credit = expenses.filter(isCredit);
    const matching = credit.filter((m) => m.mes_fatura === month + "/" + year);
    matching.sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")) || Number(a.id || 0) - Number(b.id || 0));
    const round = /* @__PURE__ */ __name((n) => Math.round(n * 100) / 100, "round");
    const total = round(matching.reduce((n, m) => n + Number(m.valor || 0), 0));
    const pendente = round(matching.filter((m) => !m.pago).reduce((n, m) => n + Number(m.valor || 0), 0));
    const dividaTotal = round(credit.filter((m) => !m.pago).reduce((n, m) => n + Number(m.valor || 0), 0));
    const limite = Number(card.limite || 0);
    const ciclo = financeCycle(Number(year), Number(month), Number(card.dia_fechamento) || 1);
    return financeJson({
      cartao: { id: card.id, nome: card.nome_cartao, limite, dia_fechamento: card.dia_fechamento, dia_vencimento: card.dia_vencimento },
      competencia: month + "/" + year,
      ciclo,
      total,
      pendente,
      pago: matching.length > 0 && matching.every((m) => m.pago === true),
      limite_disponivel: round(limite - dividaTotal),
      divida_total: dividaTotal,
      compras: matching,
      quantidade: matching.length
    });
  } catch (error) {
    console.error("FinanceiroPro - erro de consulta financeira:", String(error?.message || "Erro").slice(0, 80));
    return financeJson({ erro: "N\xE3o foi poss\xEDvel consultar os dados financeiros agora." }, 502);
  }
}
__name(handleFinanceiro, "handleFinanceiro");
var periodMonth = /* @__PURE__ */ __name((v) => v === "Todos" || validMonth(v), "periodMonth");
var cents = /* @__PURE__ */ __name((value) => Math.round((Number(value) || 0) * 100), "cents");
var rounded = /* @__PURE__ */ __name((value) => Math.round(value) / 100, "rounded");
function todayCuiaba() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Cuiaba", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(/* @__PURE__ */ new Date());
  const part = /* @__PURE__ */ __name((t) => parts.find((p) => p.type === t)?.value || "01", "part");
  return part("year") + "-" + part("month") + "-" + part("day");
}
__name(todayCuiaba, "todayCuiaba");
function validPeriodParams(url) {
  const ano = url.searchParams.get("ano"), mes = url.searchParams.get("mes") || "Todos";
  if (!validYear(ano) || !periodMonth(mes)) return null;
  return { ano, mes };
}
__name(validPeriodParams, "validPeriodParams");
var includedInPeriod = /* @__PURE__ */ __name((date, ano, mes) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) && String(date).startsWith(ano + (mes === "Todos" ? "-" : "-" + mes + "-")), "includedInPeriod");
async function financeRecebimentos(env, id, url) {
  const period = validPeriodParams(url);
  if (!period) return financeJson({ erro: "Per\xEDodo inv\xE1lido." }, 400);
  const status = url.searchParams.get("situacao") || "Todos";
  if (!["Todos", "pendentes", "recebidos"].includes(status)) return financeJson({ erro: "Filtro de situa\xE7\xE3o inv\xE1lido." }, 400);
  const registros = await financeReadAll(env, "contas_receber", "id,descricao,valor,data_recebimento,recebido,created_at", { usuario_id: "eq." + id });
  const currentDate = todayCuiaba(), matching = registros.filter((r) => includedInPeriod(r.data_recebimento, period.ano, period.mes));
  let totalCents = 0, receivedCents = 0, pendingCents = 0, overdueCents = 0;
  for (const r of matching) {
    const value = cents(r.valor);
    totalCents += value;
    if (r.recebido === true) receivedCents += value;
    else {
      pendingCents += value;
      if (r.data_recebimento < currentDate) overdueCents += value;
    }
  }
  matching.sort((a, b) => String(a.data_recebimento).localeCompare(String(b.data_recebimento)) || Number(a.id) - Number(b.id));
  const visible = matching.filter((r) => status === "Todos" || (status === "recebidos" ? r.recebido === true : r.recebido !== true)).map((r) => ({
    id: r.id,
    descricao: r.descricao,
    valor: Number(r.valor) || 0,
    data_recebimento: r.data_recebimento,
    recebido: r.recebido === true,
    situacao: r.recebido === true ? "recebido" : r.data_recebimento < currentDate ? "atrasado" : "pendente"
  }));
  return financeJson({
    ano: Number(period.ano),
    mes: period.mes,
    situacao: status,
    hoje: currentDate,
    resumo: { total: rounded(totalCents), recebido: rounded(receivedCents), pendente: rounded(pendingCents), atrasado: rounded(overdueCents), quantidade: matching.length },
    registros: visible,
    quantidade: visible.length
  });
}
__name(financeRecebimentos, "financeRecebimentos");
function invoiceForDueMonth(card, year, month) {
  const base = year + "-" + month, competence = shiftMonth(base, -invoiceDueOffset(card));
  return { competencia: competence.slice(5) + "/" + competence.slice(0, 4), vencimento: cardDueDate(year, month, card.dia_vencimento) };
}
function cardDueDate(year, month, day) {
  const numeric = Math.floor(Number(day) || 15), safeDay = Number.isFinite(numeric) && numeric >= 1 && numeric <= 31 ? numeric : 15;
  return financeCutoffDate(Number(year), Number(month), safeDay);
}
__name(cardDueDate, "cardDueDate");
function isRecurringBill(r) {
  const form = String(r.forma_pagamento || "").toLowerCase(), description = String(r.descricao || "").toLowerCase(), category = String(r.categoria || "").toLowerCase();
  return form === "boleto" || [description, category].some((t) => /boleto|recorrente|mensalidade|assinatura|fixo/.test(t));
}
__name(isRecurringBill, "isRecurringBill");
async function financeVencimentos(env, id, url) {
  const period = validPeriodParams(url);
  if (!period || period.mes === "Todos") return financeJson({ erro: "Selecione um m\xEAs e ano v\xE1lidos." }, 400);
  const [cards, transacoes] = await Promise.all([
    financeReadAll(env, "cartoes", "id,nome_cartao,dia_vencimento,dia_fechamento", { usuario_id: "eq." + id }),
    financeReadAll(env, "movimentacoes", "id,cartao_id,descricao,valor,tipo,forma_pagamento,mes_fatura,data,categoria,pago", { usuario_id: "eq." + id })
  ]);
  const cardMap = new Map(cards.map((c) => [String(c.id), c]));
  const grupos = /* @__PURE__ */ new Map(), bills = [];
  const competencia = period.mes + "/" + period.ano;
  for (const r of transacoes) {
    if (r.tipo !== "Despesa") continue;
    const valor = cents(r.valor);
    if (r.forma_pagamento === "Cart\xE3o de Cr\xE9dito" && r.cartao_id != null) {
      const card = cardMap.get(String(r.cartao_id));
      if (!card) continue;
      const invoice = invoiceForDueMonth(card, period.ano, period.mes);
      if (r.mes_fatura !== invoice.competencia) continue;
      const groupKey = String(card.id);
      const g = grupos.get(groupKey) || { cartao_id: card.id, nome_cartao: card.nome_cartao || "Cart\xE3o", competencia: invoice.competencia, vencimento: invoice.vencimento, total_centavos: 0, pendente_centavos: 0, quantidade: 0 };
      g.total_centavos += valor;
      if (r.pago !== true) g.pendente_centavos += valor;
      g.quantidade++;
      grupos.set(groupKey, g);
    } else if (r.forma_pagamento !== "Cart\xE3o de Cr\xE9dito" && r.pago !== true && isRecurringBill(r) && includedInPeriod(r.data, period.ano, period.mes)) {
      bills.push({
        id: r.id,
        descricao: r.descricao || "Lan\xE7amento",
        valor: rounded(valor),
        forma_pagamento: r.forma_pagamento || "\u2014",
        data_lancamento: r.data,
        observacao: "Data do lan\xE7amento (vencimento n\xE3o cadastrado)"
      });
    }
  }
  const hoje = todayCuiaba();
  const faturas = [...grupos.values()].map((g) => ({
    cartao_id: g.cartao_id,
    nome_cartao: g.nome_cartao,
    competencia: g.competencia,
    vencimento: g.vencimento,
    total: rounded(g.total_centavos),
    pendente: rounded(g.pendente_centavos),
    quantidade: g.quantidade,
    situacao: g.pendente_centavos === 0 ? "paga" : g.vencimento < hoje ? "vencida" : "pendente"
  })).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || String(a.nome_cartao).localeCompare(String(b.nome_cartao)));
  bills.sort((a, b) => a.data_lancamento.localeCompare(b.data_lancamento));
  const totalPendente = faturas.reduce((n, r) => n + cents(r.pendente), 0) + bills.reduce((n, r) => n + cents(r.valor), 0);
  return financeJson({
    ano: Number(period.ano),
    mes: period.mes,
    hoje,
    competencia,
    faturas,
    boletos_recorrentes: bills,
    resumo: { faturas: faturas.length, lancamentos: bills.length, total_pendente: rounded(totalPendente) },
    aviso: "Boletos e recorrentes: a coluna data representa a data do lan\xE7amento, n\xE3o necessariamente a data de vencimento."
  });
}
__name(financeVencimentos, "financeVencimentos");
var PLAN_CATS = {
  Despesa: ["Alimenta\xE7\xE3o", "Transporte", "Cart\xE3o de Cr\xE9dito", "Cart\xE3o de D\xE9bito", "Pix", "Moradia", "Lazer", "Sa\xFAde", "Educa\xE7\xE3o", "Assinaturas/Servi\xE7os", "Outros"],
  Receita: ["Sal\xE1rio", "Freelance", "Investimentos", "Presente/Pr\xEAmio"]
};
var PLAN_FORMS = ["Pix", "Dinheiro", "Cart\xE3o de Cr\xE9dito", "Cart\xE3o de D\xE9bito", "Boleto"];
var PLAN_MODE = ["\xDAnico", "Parcelado", "Fixo / Recorrente"];
var planResponse = /* @__PURE__ */ __name((obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } }), "planResponse");
function planValidDate(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  return y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}
__name(planValidDate, "planValidDate");
function planMonthDate(base, index, repeat) {
  if (!repeat) return base;
  const [y, m, d] = base.split("-").map(Number);
  const targetY = y + Math.floor((m - 1 + index) / 12), targetM = (m - 1 + index) % 12 + 1;
  return `${targetY}-${String(targetM).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}`;
}
__name(planMonthDate, "planMonthDate");
function planInvoiceDate(base, closing) {
  const [y, m, d] = base.split("-").map(Number), realClosing = Math.min(closing, new Date(Date.UTC(y, m, 0)).getUTCDate());
  const shift = d >= realClosing ? 1 : 0;
  const year = y + (m + shift > 12 ? 1 : 0), month = (m + shift - 1) % 12 + 1;
  return `${String(month).padStart(2, "0")}/${year}`;
}
__name(planInvoiceDate, "planInvoiceDate");
function planParse(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw Error("Preencha os campos do lan\xE7amento.");
  const d = payload;
  if (!PLAN_MODE.includes(d.modalidade)) throw Error("Modalidade inv\xE1lida.");
  if (!Object.hasOwn(PLAN_CATS, d.tipo)) throw Error("Tipo de lan\xE7amento inv\xE1lido.");
  if (!PLAN_FORMS.includes(d.forma_pagamento)) throw Error("Forma de pagamento inv\xE1lida.");
  if (!PLAN_CATS[d.tipo].includes(d.categoria)) throw Error("Categoria inv\xE1lida.");
  if (!planValidDate(d.data)) throw Error("Data inv\xE1lida.");
  if (typeof d.descricao !== "string" || d.descricao.trim().length < 2 || d.descricao.trim().length > 140) throw Error("Descri\xE7\xE3o deve ter entre 2 e 140 caracteres.");
  const rawAmount = typeof d.valor === "number" || typeof d.valor === "string" ? String(d.valor) : "";
  if (!/^(?:\d{1,7})(?:\.\d{1,2})?$/.test(rawAmount)) throw Error("Digite o valor em reais com at\xE9 2 casas decimais.");
  const cents2 = Math.round(Number(rawAmount) * 100);
  if (!Number.isSafeInteger(cents2) || cents2 < 1 || cents2 > 1e8) throw Error("O valor precisa ser maior que zero e menor que R$ 1 milh\xE3o.");
  const count = Number(d.quantidade || 1);
  if (!Number.isSafeInteger(count) || count < 1 || count > (d.modalidade === "Parcelado" ? 72 : d.modalidade === "Fixo / Recorrente" ? 60 : 1) || d.modalidade !== "\xDAnico" && count < 2) throw Error("Quantidade inv\xE1lida para a modalidade selecionada.");
  const idField = d.forma_pagamento === "Cart\xE3o de Cr\xE9dito" ? "cartao_id" : "conta_id";
  const id = String(d[idField] ?? "");
  if (!/^\d{1,10}$/.test(id) || Number(id) < 1) throw Error("Escolha " + (idField === "cartao_id" ? "um cart\xE3o" : "uma conta") + " cadastrada.");
  const tags = String(d.tags ?? "");
  if (tags.length > 220) throw Error("Tags muito longas.");
  const cleanedTags = tags.split(",").map((t) => t.trim().replace(/^#+/, "")).filter(Boolean).map((t) => "#" + t).join(", ") || null;
  return { modalidade: d.modalidade, tipo: d.tipo, forma_pagamento: d.forma_pagamento, categoria: d.categoria, descricao: d.descricao.trim(), data: d.data, quantidade: count, valor_centavos: cents2, conta_id: idField === "conta_id" ? Number(id) : null, cartao_id: idField === "cartao_id" ? Number(id) : null, tags: cleanedTags };
}
__name(planParse, "planParse");
async function handleLaunchPreview(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/planejamento/lancamento") return planResponse({ erro: "Rota inexistente." }, 404);
  if (request.method !== "POST") return planResponse({ erro: "Apenas pr\xE9via de lan\xE7amento \xE9 permitida." }, 405);
  if (request.headers.get("origin") !== url.origin || request.headers.get("x-financeiro-preview") !== "1") return planResponse({ erro: "Origem n\xE3o autorizada." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return planResponse({ erro: "Envie JSON." }, 415);
  const session = await financeSession(request, env);
  if (session.error) return session.error;
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 3500) return planResponse({ erro: "Dados excedem o limite permitido." }, 413);
    data = planParse(JSON.parse(raw));
  } catch (err) {
    return planResponse({ erro: err?.message || "Formato inv\xE1lido." }, 400);
  }
  try {
    const isCredit = data.forma_pagamento === "Cart\xE3o de Cr\xE9dito";
    const table = isCredit ? "cartoes" : "contas", id = isCredit ? data.cartao_id : data.conta_id;
    const rows = await financeFetch(env, table, isCredit ? "id,nome_cartao,dia_fechamento" : "id,nome", {
      usuario_id: "eq." + session.id,
      id: "eq." + id
    }, 1);
    const linked = rows[0];
    if (!linked) return planResponse({ erro: "Conta ou cart\xE3o n\xE3o pertence ao usu\xE1rio autenticado." }, 404);
    const close = Number(linked.dia_fechamento || 0);
    if (isCredit && (!Number.isInteger(close) || close < 1 || close > 31)) return planResponse({ erro: "Cart\xE3o sem dia de fechamento v\xE1lido." }, 409);
    const repeat = data.modalidade !== "\xDAnico";
    const parcela = data.modalidade === "Parcelado" ? Math.round(data.valor_centavos / data.quantidade) : data.valor_centavos;
    const registros = [];
    for (let n = 0; n < data.quantidade; n++) {
      const date = planMonthDate(data.data, n, repeat);
      const description = data.modalidade === "Parcelado" ? `${data.descricao} (${n + 1}/${data.quantidade})` : data.modalidade === "Fixo / Recorrente" ? `${data.descricao} (Recorrente)` : data.descricao;
      registros.push({
        numero: n + 1,
        data: date,
        descricao: description,
        valor: parcela / 100,
        tipo: data.tipo,
        forma_pagamento: data.forma_pagamento,
        categoria: data.categoria,
        conta_id: data.conta_id,
        cartao_id: data.cartao_id,
        tags: data.tags,
        pago: false,
        mes_fatura: isCredit ? planInvoiceDate(date, close) : null
      });
    }
    const soma = parcela * data.quantidade;
    return planResponse({
      gravado: false,
      modo: "simulacao",
      autorizado_para_salvar: false,
      modalidade: data.modalidade,
      recurso: { id, nome: isCredit ? linked.nome_cartao : linked.nome, tipo: isCredit ? "cartao" : "conta" },
      resumo: {
        quantidade: data.quantidade,
        total_estimado: soma / 100,
        valor_parcela: parcela / 100,
        diferenca_arredondamento: data.modalidade === "Parcelado" ? (soma - data.valor_centavos) / 100 : 0
      },
      registros,
      aviso: "PR\xC9VIA: nenhuma movimenta\xE7\xE3o foi gravada. Cadastro, pagamentos e exclus\xF5es est\xE3o bloqueados na homologa\xE7\xE3o at\xE9 backup externo e valida\xE7\xE3o."
    });
  } catch (error) {
    console.error("FinanceiroPro - pr\xE9via de lan\xE7amento:", String(error?.message || "Erro").slice(0, 100));
    return planResponse({ erro: "N\xE3o foi poss\xEDvel calcular a pr\xE9via. Tente novamente." }, 502);
  }
}
__name(handleLaunchPreview, "handleLaunchPreview");
var MANAGE_COLUMNS = "id,descricao,data,tipo,valor,pago,categoria,forma_pagamento,cartao_id,conta_id,mes_fatura,tags";
var MANAGE_ACTIONS = /* @__PURE__ */ new Set(["marcar_pago", "marcar_pendente", "editar_categoria", "excluir", "quitar_fatura"]);
var manageJson = /* @__PURE__ */ __name((body, status = 200) => financeJson(body, status), "manageJson");
var manageCategory = {
  Despesa: ["Alimenta\xE7\xE3o", "Transporte", "Cart\xE3o de Cr\xE9dito", "Cart\xE3o de D\xE9bito", "Pix", "Moradia", "Lazer", "Sa\xFAde", "Educa\xE7\xE3o", "Assinaturas/Servi\xE7os", "Outros"],
  Receita: ["Sal\xE1rio", "Freelance", "Investimentos", "Presente/Pr\xEAmio"]
};
function manageInput(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw Error("Solicita\xE7\xE3o inv\xE1lida.");
  const id = String(obj.id ?? "");
  if (!positiveId(id)) throw Error("Informe um identificador de lan\xE7amento v\xE1lido.");
  if (!MANAGE_ACTIONS.has(obj.acao)) throw Error("Escolha uma opera\xE7\xE3o v\xE1lida.");
  const categoria = obj.categoria;
  if (obj.acao === "editar_categoria" && (typeof categoria !== "string" || categoria.length > 75)) throw Error("Categoria inv\xE1lida.");
  return { id: Number(id), acao: obj.acao, categoria };
}
__name(manageInput, "manageInput");
function manageDiff(row, action, categoria) {
  const current = { pago: row.pago === true, categoria: row.categoria ?? null };
  let next = { ...current };
  if (action === "marcar_pago") next.pago = true;
  if (action === "marcar_pendente") next.pago = false;
  if (action === "editar_categoria") next.categoria = categoria;
  return { antes: current, depois: action === "excluir" ? null : next, alteraria: action === "excluir" || current.pago !== next.pago || current.categoria !== next.categoria };
}
__name(manageDiff, "manageDiff");
async function manageById(env, userId, id) {
  return (await financeFetch(env, "movimentacoes", MANAGE_COLUMNS, { usuario_id: "eq." + userId, id: "eq." + id }, 1))[0] || null;
}
__name(manageById, "manageById");
async function handleManagementPreview(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/planejamento/alteracao") return manageJson({ erro: "Rota n\xE3o encontrada." }, 404);
  if (!["GET", "POST"].includes(request.method)) return manageJson({ erro: "Apenas consulta e pr\xE9via s\xE3o permitidas." }, 405);
  if (request.method === "POST" && (request.headers.get("origin") !== url.origin || request.headers.get("x-financeiro-preview") !== "1")) return manageJson({ erro: "Origem ou confirma\xE7\xE3o inv\xE1lida." }, 403);
  const session = await financeSession(request, env);
  if (session.error) return session.error;
  try {
    if (request.method === "GET") {
      const id = url.searchParams.get("id");
      if (!positiveId(id)) return manageJson({ erro: "ID inv\xE1lido." }, 400);
      const mov2 = await manageById(env, session.id, id);
      if (!mov2) return manageJson({ erro: "Lan\xE7amento n\xE3o encontrado na sua conta." }, 404);
      return manageJson({ registro: mov2, gravado: false });
    }
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return manageJson({ erro: "Envie JSON." }, 415);
    const raw = await request.text();
    if (raw.length > 2400) return manageJson({ erro: "Solicita\xE7\xE3o muito grande." }, 413);
    let input;
    try {
      input = manageInput(JSON.parse(raw));
    } catch (err) {
      return manageJson({ erro: String(err.message || "Dados inv\xE1lidos.") }, 400);
    }
    const mov = await manageById(env, session.id, input.id);
    if (!mov) return manageJson({ erro: "Lan\xE7amento n\xE3o encontrado na sua conta." }, 404);
    const a = input.acao;
    if (a === "editar_categoria" && !manageCategory[mov.tipo]?.includes(input.categoria)) return manageJson({ erro: "Categoria incompat\xEDvel com o tipo de lan\xE7amento." }, 400);
    const valor = Number(mov.valor || 0);
    if (!Number.isFinite(valor)) return manageJson({ erro: "Valor armazenado inv\xE1lido." }, 409);
    if (a !== "quitar_fatura") {
      const diff = manageDiff(mov, a, input.categoria);
      return manageJson({
        gravado: false,
        acao: a,
        registro: { id: mov.id, descricao: mov.descricao, valor, tipo: mov.tipo, data: mov.data, forma_pagamento: mov.forma_pagamento, mes_fatura: mov.mes_fatura },
        ...diff,
        resumo: { quantidade_afetada: diff.alteraria ? 1 : 0, total_referencia: valor },
        aviso: "SIMULA\xC7\xC3O: a altera\xE7\xE3o n\xE3o foi aplicada. Utilize o Streamlit para concluir opera\xE7\xF5es reais."
      });
    }
    if (mov.forma_pagamento !== "Cart\xE3o de Cr\xE9dito" || mov.tipo !== "Despesa" || !positiveId(mov.cartao_id) || !/^(0[1-9]|1[0-2])\/20\d{2}$/.test(String(mov.mes_fatura || "")))
      return manageJson({ erro: "A quita\xE7\xE3o agrupada exige uma compra v\xE1lida de cart\xE3o de cr\xE9dito com m\xEAs da fatura." }, 400);
    const rows = await financeReadAll(env, "movimentacoes", MANAGE_COLUMNS, { usuario_id: "eq." + session.id, cartao_id: "eq." + mov.cartao_id, mes_fatura: "eq." + mov.mes_fatura });
    const matching = rows.filter((m) => m.tipo === "Despesa" && m.forma_pagamento === "Cart\xE3o de Cr\xE9dito");
    const pending = matching.filter((m) => m.pago !== true);
    const totalCents = pending.reduce((sum, m) => sum + Math.round(Number(m.valor || 0) * 100), 0);
    if (!Number.isSafeInteger(totalCents)) return manageJson({ erro: "Fatura com valores inconsistentes." }, 409);
    return manageJson({
      gravado: false,
      acao: a,
      competencia: mov.mes_fatura,
      cartao_id: mov.cartao_id,
      itens: matching.map((m) => ({ id: m.id, descricao: m.descricao, valor: m.valor, pago: m.pago === true, alteraria: m.pago !== true })),
      resumo: { quantidade_na_fatura: matching.length, quantidade_afetada: pending.length, total_pendente: totalCents / 100 },
      aviso: "SIMULA\xC7\xC3O: a fatura n\xE3o foi quitada; nenhuma baixa financeira foi registrada."
    });
  } catch (err) {
    console.error("FinanceiroPro: falha em pr\xE9via de gest\xE3o.", err?.name);
    return manageJson({ erro: "N\xE3o foi poss\xEDvel consultar ou preparar esta opera\xE7\xE3o." }, 502);
  }
}
__name(handleManagementPreview, "handleManagementPreview");
var LAB_BASE = "https://hkfyvhthfshnddduckjs.supabase.co";
var LAB_TABLE = "fp_lab_movimentacoes";
var LAB_SELECT = "id,descricao,tipo,valor,data,categoria,pago,versao,criado_em";
var labJSON = /* @__PURE__ */ __name((data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra } }), "labJSON");
var labId = /* @__PURE__ */ __name((value) => /^\d{1,16}$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0, "labId");
var labUUID = /* @__PURE__ */ __name((value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value), "labUUID");
var labDate = /* @__PURE__ */ __name((value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) && (/* @__PURE__ */ new Date(value + "T00:00:00Z")).toISOString().slice(0, 10) === value && value >= "2020-01-01" && value <= "2100-12-31", "labDate");
async function labSession(req, env) {
  if (!env?.PROD_API?.fetch || typeof env?.SUPABASE_BACKEND_KEY !== "string" || !env.SUPABASE_BACKEND_KEY.startsWith("sb_secret_")) return { error: labJSON({ erro: "Laborat\xF3rio temporariamente indispon\xEDvel." }, 503) };
  const headers = new Headers();
  const cookie = req.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  let response;
  try {
    response = await env.PROD_API.fetch(new Request("https://financeiropro-migracao-preview.alisododo.workers.dev/api/me", { headers }));
  } catch {
    return { error: labJSON({ erro: "Falha ao validar a sess\xE3o." }, 503) };
  }
  if (!response.ok) return { error: labJSON({ erro: "Fa\xE7a login para acessar o laborat\xF3rio." }, 401) };
  const user = await response.json().catch(() => null);
  if (!labId(user?.id)) return { error: labJSON({ erro: "Sess\xE3o n\xE3o autorizada." }, 403) };
  return { id: Number(user.id) };
}
__name(labSession, "labSession");
async function labDB(env, options = {}) {
  const uri = new URL("/rest/v1/" + LAB_TABLE, LAB_BASE);
  uri.searchParams.set("select", LAB_SELECT);
  if (options.method !== "POST") uri.searchParams.set("usuario_id", "eq." + options.id);
  if (options.recordId !== void 0) uri.searchParams.set("id", "eq." + options.recordId);
  if (options.version !== void 0) uri.searchParams.set("versao", "eq." + options.version);
  if (options.key) uri.searchParams.set("chave_idempotencia", "eq." + options.key);
  if (options.method === "GET") {
    uri.searchParams.set("order", "id.desc");
    uri.searchParams.set("limit", "101");
  }
  const headers = { apikey: env.SUPABASE_BACKEND_KEY, accept: "application/json" };
  if (options.method !== "GET") {
    headers["content-type"] = "application/json";
    headers.prefer = "return=representation";
  }
  const response = await fetch(uri, { method: options.method || "GET", headers, body: options.body && options.method !== "DELETE" ? JSON.stringify(options.body) : void 0, redirect: "follow" });
  if (!response.ok) {
    if (response.status === 409) return { conflict: true };
    throw Error("LAB_DB_" + response.status);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error("LAB_BAD_RESPONSE");
  return { rows };
}
__name(labDB, "labDB");
function labCreateValid(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const allowed = ["descricao", "tipo", "valor", "data", "categoria", "chave_idempotencia"];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return false;
  if (typeof body.descricao !== "string" || !body.descricao.trim() || body.descricao.trim().length > 240) return false;
  if (!["Receita", "Despesa"].includes(body.tipo) || !labDate(body.data) || !labUUID(body.chave_idempotencia)) return false;
  if (typeof body.categoria !== "string" || body.categoria.trim().length < 1 || body.categoria.trim().length > 80) return false;
  const num = Number(body.valor);
  if (!Number.isFinite(num) || num <= 0 || num > 99999999999e-2 || Math.abs(Math.round(num * 100) / 100 - num) > 1e-8) return false;
  return true;
}
__name(labCreateValid, "labCreateValid");
async function labBody(req) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  const text = await req.text();
  if (text.length > 4096) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
__name(labBody, "labBody");
async function handleLab(request, env) {
  const u = new URL(request.url), method = request.method;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length < 3 || parts.length > 4 || parts[0] !== "api" || parts[1] !== "lab" || parts[2] !== "movimentacoes") return labJSON({ erro: "Endpoint de laborat\xF3rio inexistente." }, 404);
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) return labJSON({ erro: "M\xE9todo indispon\xEDvel." }, 405);
  if (method !== "GET") {
    if (request.headers.get("origin") !== u.origin || request.headers.get("x-financeiro-lab") !== "1") return labJSON({ erro: "Confirma\xE7\xE3o/origem inv\xE1lida." }, 403);
  }
  const session = await labSession(request, env);
  if (session.error) return session.error;
  const uid = session.id;
  try {
    if (method === "GET" && parts.length === 3) {
      const found = await labDB(env, { method: "GET", id: uid });
      return labJSON({ laboratorio: true, registros: found.rows.slice(0, 100), total_exibido: Math.min(found.rows.length, 100), limite: 100, gravacao_real: false });
    }
    if (method === "POST" && parts.length === 3) {
      const data = await labBody(request);
      if (!labCreateValid(data)) return labJSON({ erro: "Dados de teste inv\xE1lidos." }, 400);
      const existing = await labDB(env, { method: "GET", id: uid, key: data.chave_idempotencia });
      if (existing.rows.length) return labJSON({ laboratorio: true, duplicado: true, gravacao_real: false, registro: existing.rows[0] }, 200);
      const { rows } = await labDB(env, { method: "GET", id: uid });
      if (rows.length >= 100) return labJSON({ erro: "Limite de 100 testes atingido; exclua um registro de laborat\xF3rio." }, 409);
      const body2 = { usuario_id: uid, descricao: data.descricao.trim(), tipo: data.tipo, valor: Number(data.valor), data: data.data, categoria: data.categoria.trim(), chave_idempotencia: data.chave_idempotencia };
      const created = await labDB(env, { method: "POST", id: uid, body: body2 });
      if (created.conflict) {
        const same = await labDB(env, { method: "GET", id: uid, key: data.chave_idempotencia });
        return same.rows.length ? labJSON({ laboratorio: true, duplicado: true, gravacao_real: false, registro: same.rows[0] }) : labJSON({ erro: "Conflito ao criar teste." }, 409);
      }
      return labJSON({ laboratorio: true, registro: created.rows[0], gravacao_real: false }, 201);
    }
    if (!parts[3] || !labId(parts[3])) return labJSON({ erro: "ID de teste inv\xE1lido." }, 400);
    const recordId = Number(parts[3]);
    const body = await labBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body) || !Number.isSafeInteger(body.versao) || body.versao < 1) return labJSON({ erro: "Vers\xE3o do registro inv\xE1lida." }, 400);
    if (method === "PATCH") {
      const fields = Object.keys(body), legal = ["versao", "pago", "categoria"];
      if (fields.some((k) => !legal.includes(k)) || !fields.some((k) => k === "pago" || k === "categoria")) return labJSON({ erro: "Campos de laborat\xF3rio n\xE3o permitidos." }, 400);
      if ("pago" in body && typeof body.pago !== "boolean") return labJSON({ erro: "Situa\xE7\xE3o inv\xE1lida." }, 400);
      if ("categoria" in body && (typeof body.categoria !== "string" || body.categoria.trim().length < 1 || body.categoria.trim().length > 80)) return labJSON({ erro: "Categoria inv\xE1lida." }, 400);
      const patch = { versao: body.versao + 1, atualizado_em: (/* @__PURE__ */ new Date()).toISOString() };
      if ("pago" in body) patch.pago = body.pago;
      if ("categoria" in body) patch.categoria = body.categoria.trim();
      const updated = await labDB(env, { method: "PATCH", id: uid, recordId, version: body.versao, body: patch });
      if (!updated.rows?.length) return labJSON({ erro: "Registro alterado ou removido por outra sess\xE3o. Atualize a lista." }, 409);
      return labJSON({ laboratorio: true, registro: updated.rows[0], gravacao_real: false });
    }
    if (method === "DELETE") {
      if (Object.keys(body).sort().join(",") !== "confirmar,versao" || body.confirmar !== "EXCLUIR TESTE") return labJSON({ erro: "Confirma\xE7\xE3o obrigat\xF3ria: EXCLUIR TESTE." }, 400);
      const deleted = await labDB(env, { method: "DELETE", id: uid, recordId, version: body.versao, body: {} });
      if (!deleted.rows?.length) return labJSON({ erro: "Registro n\xE3o localizado ou vers\xE3o desatualizada." }, 409);
      return labJSON({ laboratorio: true, excluido: true, gravacao_real: false });
    }
    return labJSON({ erro: "Rota de laborat\xF3rio inv\xE1lida." }, 405);
  } catch (err) {
    console.error("FP_LAB_ERROR", String(err?.message || "unknown").replace(/sb_secret_\w+/g, "[secret]"));
    return labJSON({ erro: "Falha ao processar registro de laborat\xF3rio." }, 502);
  }
}
__name(handleLab, "handleLab");
var BACKUP_TABLES = Object.freeze([
  "usuarios",
  "contas",
  "cartoes",
  "clientes",
  "contas_receber",
  "metas",
  "orcamentos",
  "movimentacoes"
]);
var BACKUP_PAGE_SIZE = 500;
var BACKUP_MAX_PER_TABLE = 2e4;
var BACKUP_MAX_PLAINTEXT_BYTES = 8 * 1024 * 1024;
var BACKUP_FORMAT = "FinanceiroProWebBackupV1";
var BACKUP_ITERATIONS = 1e5;
var backupEncode = new TextEncoder();
var backupJson = /* @__PURE__ */ __name((data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } }), "backupJson");
var b64url = /* @__PURE__ */ __name((bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64url");
async function backupRead(env, table) {
  const all = [];
  for (let offset = 0; offset <= BACKUP_MAX_PER_TABLE; offset += BACKUP_PAGE_SIZE) {
    const url = new URL("/rest/v1/" + table, "https://hkfyvhthfshnddduckjs.supabase.co");
    url.searchParams.set("select", "*");
    url.searchParams.set("order", "id.asc");
    url.searchParams.set("limit", String(BACKUP_PAGE_SIZE));
    url.searchParams.set("offset", String(offset));
    const resp = await fetch(url, { headers: { apikey: env.SUPABASE_BACKEND_KEY, accept: "application/json" }, redirect: "follow" });
    if (!resp.ok) throw new Error("Falha ao exportar a tabela " + table + " (HTTP " + resp.status + ").");
    const rows = await resp.json();
    if (!Array.isArray(rows)) throw new Error("Resposta n\xE3o reconhecida ao exportar " + table + ".");
    if (all.length + rows.length > BACKUP_MAX_PER_TABLE) throw new Error("A tabela " + table + " excede o limite seguro de exporta\xE7\xE3o. Nenhum backup parcial foi criado.");
    all.push(...rows);
    if (rows.length < BACKUP_PAGE_SIZE) return all;
  }
  throw new Error("A tabela " + table + " excede o limite configurado.");
}
__name(backupRead, "backupRead");
async function backupEncrypt(cleartext, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey("raw", backupEncode.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: BACKUP_ITERATIONS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const header = { format: BACKUP_FORMAT, version: 1, cipher: "AES-256-GCM", kdf: "PBKDF2-SHA256", iterations: BACKUP_ITERATIONS, salt: b64url(salt), iv: b64url(iv) };
  const headerBytes = backupEncode.encode(JSON.stringify(header));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: headerBytes }, key, cleartext));
  const magic = backupEncode.encode("FPWB1"), file = new Uint8Array(5 + 4 + headerBytes.length + encrypted.length);
  const buffer = new DataView(file.buffer);
  file.set(magic, 0);
  buffer.setUint32(5, headerBytes.length, false);
  file.set(headerBytes, 9);
  file.set(encrypted, 9 + headerBytes.length);
  return file;
}
__name(backupEncrypt, "backupEncrypt");
async function handleBackup(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/backup/export" || request.method !== "POST") return backupJson({ erro: "Opera\xE7\xE3o de backup n\xE3o dispon\xEDvel." }, 405);
  if (request.headers.get("origin") !== url.origin || request.headers.get("x-financeiro-backup") !== "1") return backupJson({ erro: "Origem ou confirma\xE7\xE3o inv\xE1lida." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return backupJson({ erro: "Conte\xFAdo inv\xE1lido." }, 415);
  const auth = await checkAdmin(request, env);
  if (auth.error) return auth.error;
  let body;
  try {
    if (Number(request.headers.get("content-length") || 0) > 1024) return backupJson({ erro: "Requisi\xE7\xE3o muito grande." }, 413);
    const raw = await request.text();
    if (raw.length > 1024) return backupJson({ erro: "Requisi\xE7\xE3o muito grande." }, 413);
    body = JSON.parse(raw);
  } catch {
    return backupJson({ erro: "Requisi\xE7\xE3o inv\xE1lida." }, 400);
  }
  const passphrase = body?.frase;
  if (typeof passphrase !== "string" || passphrase.length < 16 || passphrase.length > 128 || new Set(passphrase).size < 6) return backupJson({ erro: "Escolha uma frase de prote\xE7\xE3o com 16 a 128 caracteres e boa variedade." }, 400);
  try {
    const snapshot=await fetch('https://hkfyvhthfshnddduckjs.supabase.co/rest/v1/rpc/fp_backup_snapshot_v2',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{apikey:env.SUPABASE_BACKEND_KEY,'content-type':'application/json'},body:JSON.stringify({p_actor:auth.user.id})});
    if(!snapshot.ok)throw Error('Snapshot indisponível');
    const body2=await snapshot.json();
    if(body2.format!=='FinanceiroProDatabaseBackupV2'||body2.consistent!==true)throw Error('Snapshot inválido');
    const cleartext = backupEncode.encode(JSON.stringify(body2));
    if (cleartext.byteLength > BACKUP_MAX_PLAINTEXT_BYTES) throw new Error("Volume acima do limite seguro; exporta\xE7\xE3o interrompida.");
    const encrypted = await backupEncrypt(cleartext, passphrase);
    const date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    return new Response(encrypted, { status: 200, headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="financeiropro-${date}.fpbackup"`,
      "cache-control": "no-store, max-age=0",
      "pragma": "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-financeiro-encrypted-backup": "1"
    } });
  } catch (error) {
    console.error("FinanceiroPro backup failed", String(error?.message || "unknown").replace(/sb_secret_[\w-]+/g, "[segredo]"));
    return backupJson({ erro: "N\xE3o foi poss\xEDvel concluir a exporta\xE7\xE3o. Nenhum arquivo parcial foi entregue. Consulte os registros da homologa\xE7\xE3o." }, 502);
  }
}
__name(handleBackup, "handleBackup");
var JS = fill(appJS, { "mes-financeiro": financialMonth.toString() });
var UPSTREAM = "https://financeiropro-migracao-preview.alisododo.workers.dev";
var GET_ROUTES = /* @__PURE__ */ new Set(["me", "dashboard", "movimentacoes", "contas", "cartoes", "contas_receber", "metas", "orcamentos", "clientes"]);
var POST_ROUTES = /* @__PURE__ */ new Set(["login", "logout"]);
var securityHeaders = {
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY"
};
var page = /* @__PURE__ */ __name((body, type, extra = {}) => new Response(body, {
  headers: { "content-type": type, ...securityHeaders, ...extra }
}), "page");
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return Response.redirect(url.origin + "/app", 302);
    if (request.method === "GET" && url.pathname === "/app") return page(HTML, "text/html; charset=utf-8", {
      "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    });
    if (request.method === "GET" && url.pathname === "/static/financeiropro-logo.webp") {
      const bytes = Uint8Array.from(atob(LOGO_BASE64), (c) => c.charCodeAt(0));
      return new Response(bytes, { headers: { "content-type": "image/webp", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
    }
    if (request.method === "GET" && url.pathname === "/static/app.css") return page(CSS, "text/css; charset=utf-8");
    if (request.method === "GET" && url.pathname === "/static/app.js") return page(JS, "text/javascript; charset=utf-8");
    if (url.pathname.startsWith("/api/backup/")) {
      return handleBackup(request, env);
    }
    if (url.pathname.startsWith("/api/lab/")) {
      return handleLab(request, env);
    }
    if (url.pathname === "/api/planejamento/alteracao") {
      try {
        return await handleManagementPreview(request, env);
      } catch (error) {
        console.error("Pr\xE9via de altera\xE7\xE3o falhou.", error?.name);
        return new Response(JSON.stringify({ erro: "Pr\xE9via de altera\xE7\xE3o indispon\xEDvel." }), { status: 502, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      }
    }
    if (url.pathname.startsWith("/api/planejamento/")) {
      try {
        return await handleLaunchPreview(request, env);
      } catch (error) {
        console.error("Falha na pr\xE9via financeira:", error?.name);
        return new Response(JSON.stringify({ erro: "Pr\xE9via indispon\xEDvel." }), { status: 502, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      }
    }
    if (url.pathname.startsWith("/api/financeiro/")) {
      return handleFinanceiro(request, env);
    }
    if (url.pathname.startsWith("/api/admin/")) {
      try {
        return await handleAdmin(request, env);
      } catch (error) {
        console.error("FinanceiroPro Admin: erro na consulta.", error?.name);
        return new Response(JSON.stringify({ erro: "Ocorreu um erro no Painel Admin. Tente atualizar a p\xE1gina." }), { status: 502, headers: { "content-type": "application/json; charset=utf-8", ...securityHeaders } });
      }
    }
    if (url.pathname.startsWith("/api/")) {
      const route = url.pathname.slice(5);
      if (!(request.method === "GET" && GET_ROUTES.has(route) || request.method === "POST" && POST_ROUTES.has(route))) {
        return new Response(JSON.stringify({ erro: "Rota n\xE3o dispon\xEDvel na homologa\xE7\xE3o" }), { status: 405, headers: { "content-type": "application/json; charset=utf-8", "allow": "GET, POST", ...securityHeaders } });
      }
      if (request.method === "POST") {
        const origin = request.headers.get("origin");
        if (origin && origin !== url.origin) return new Response(JSON.stringify({ erro: "Origem n\xE3o permitida" }), {
          status: 403,
          headers: { "content-type": "application/json; charset=utf-8", ...securityHeaders }
        });
      }
      if (!env?.PROD_API || typeof env.PROD_API.fetch !== "function") {
        return new Response(JSON.stringify({ erro: "API de homologa\xE7\xE3o indispon\xEDvel" }), {
          status: 503,
          headers: { "content-type": "application/json; charset=utf-8", ...securityHeaders }
        });
      }
      const target = new URL(url.pathname + url.search, UPSTREAM);
      const forwarded = new Request(target, request);
      if (request.method === "POST") forwarded.headers.set("origin", new URL(UPSTREAM).origin);
      const response = await env.PROD_API.fetch(forwarded);
      const headers = new Headers(response.headers);
      headers.set("cache-control", "no-store");
      headers.set("x-content-type-options", "nosniff");
      return new Response(response.body, { status: response.status, headers });
    }
    return new Response("P\xE1gina n\xE3o encontrada", { status: 404, headers: securityHeaders });
  }
};
export {
  worker_default as default
};


