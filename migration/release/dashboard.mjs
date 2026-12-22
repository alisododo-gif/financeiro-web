import { appHTML as HTML, appCSS as CSS, appJS as JS, logoBase64 as LOGO_BASE64 } from "../ui-gerado.mjs";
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
var UPSTREAM = "https://financeiropro-migracao-preview.alisododo.workers.dev";
var GET_ROUTES = /* @__PURE__ */ new Set(["me"]);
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


