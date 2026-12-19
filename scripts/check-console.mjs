#!/usr/bin/env node
/**
 * Verificação do console do navegador do painel (regra 24 / A39).
 *
 * Sobe o servidor HTTP compilado, abre o painel no chromium_headless_shell
 * (o mesmo binário do cache do Playwright) via Chrome DevTools Protocol —
 * sem depender do pacote `playwright` — e lê TODAS as mensagens do console
 * (erro, warning, info, log) no carregamento e na interação básica
 * (simular os 4 casos do painel). Qualquer mensagem é falha: o processo
 * sai com código 1 e registra só a contagem — o texto das mensagens vem
 * da página e nunca vai para o log nem para arquivo (injeção de log).
 *
 * Uso: `npm run check:console` (depois de `npm run build`).
 * Variáveis: PORT (padrão 3199), CHROME_BIN (caminho do headless shell).
 */
import { spawn } from "node:child_process";
import { get as httpGet } from "node:http";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.PORT ?? 3199);
const BASE = `http://127.0.0.1:${PORT}`;
const DEBUG_PORT = 9223;

function encontraChrome() {
  if (process.env.CHROME_BIN !== undefined && process.env.CHROME_BIN !== "") {
    return process.env.CHROME_BIN;
  }
  const cache = join(homedir(), ".cache/ms-playwright");
  if (!existsSync(cache)) return undefined;
  for (const entrada of readdirSync(cache)) {
    const candidatos = [
      join(cache, entrada, "chrome-headless-shell-linux64/chrome-headless-shell"),
      join(cache, entrada, "chrome-linux/headless_shell"),
      join(cache, entrada, "chrome-linux/chrome"),
    ];
    for (const c of candidatos) {
      if (existsSync(c)) return c;
    }
  }
  return undefined;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


function getLocal(porta, caminho) {
  // Só loopback (servidor local e DevTools): http.get direto, sem fetch.
  return new Promise((resolve, reject) => {
    const req = httpGet({ host: "127.0.0.1", port: porta, path: caminho }, (res) => {
      const partes = [];
      res.on("data", (c) => partes.push(c));
      res.on("end", () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300,
        json: async () => JSON.parse(Buffer.concat(partes).toString("utf-8")) }));
    });
    req.on("error", reject);
  });
}

async function esperaSaude() {
  const limite = Date.now() + 15_000;
  for (;;) {
    try {
      const res = await getLocal(PORT, "/health");
      if (res.ok) return;
    } catch {
      // servidor ainda subindo
    }
    if (Date.now() > limite) throw new Error("servidor HTTP não subiu a tempo");
    await sleep(200);
  }
}

async function esperaJsonLista(chrome) {
  const limite = Date.now() + 15_000;
  for (;;) {
    if (chrome.exitCode !== null) {
      throw new Error(`o navegador saiu antes de responder (código ${String(chrome.exitCode)})`);
    }
    try {
      const res = await getLocal(DEBUG_PORT, "/json/list");
      if (res.ok) return await res.json();
    } catch {
      // navegador ainda subindo
    }
    if (Date.now() > limite) throw new Error("DevTools do navegador não respondeu a tempo");
    await sleep(200);
  }
}

async function main() {
  const chromeBin = encontraChrome();
  if (chromeBin === undefined) {
    console.error("[check-console] chrome-headless-shell não encontrado em ~/.cache/ms-playwright.");
    process.exitCode = 2;
    return;
  }

  // Pasta de demonstração em diretório temporário seguro (mkdtemp): o
  // caso permitido do painel lê este arquivo. A política do servidor é
  // gerada por execução, com allowedPaths apontando para cá — nunca se
  // escreve em caminho fixo sob /tmp (CodeQL js/insecure-temporary-file).
  const demoDir = mkdtempSync(join(tmpdir(), "mcp-porteiro-demo-"));
  writeFileSync(join(demoDir, "nota.txt"), "Nota de demonstração do mcp-porteiro.\n", "utf-8");
  mkdirSync(join(process.cwd(), ".tmp-porteiro"), { recursive: true });
  const policyPath = join(process.cwd(), ".tmp-porteiro", "check-console.policy.json");
  const basePolicy = JSON.parse(readFileSync("examples/porteiro.policy.json", "utf-8"));
  basePolicy.tools.ler_arquivo.allowedPaths = [demoDir];
  writeFileSync(policyPath, JSON.stringify(basePolicy), "utf-8");

  const servidor = spawn("node", ["dist/http-server.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: "127.0.0.1",
      PORTEIRO_POLICY: policyPath,
    },
    stdio: "ignore",
  });
  // Perfil do navegador em diretório temporário seguro (mkdtemp, dentro
  // do projeto — nunca em /tmp compartilhado nem em ~/.cache: CodeQL
  // js/insecure-temporary-file). Removido ao final.
  const userDataDir = mkdtempSync(
    join(process.cwd(), ".tmp-porteiro", "chrome-profile-"),
  );
  let chrome = null;
  const mensagens = [];
  try {
    await esperaSaude();

    // No CI o CHROME_BIN é o google-chrome completo do runner (não o
    // headless-shell): ele exige --headless=new e as flags de container;
    // com "--headless" puro + stderr descartado a falha era cega
    // (auditoria 15/12/2026). O headless-shell já é headless por natureza.
    const ehHeadlessShell = chromeBin.includes("headless-shell");
    chrome = spawn(
      chromeBin,
      [
        ehHeadlessShell ? "--headless" : "--headless=new",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-software-rasterizer",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-sync",
        "--mute-audio",
        "--remote-debugging-address=127.0.0.1",
        `--remote-debugging-port=${DEBUG_PORT}`,
        "--user-data-dir=" + userDataDir,
        "about:blank",
      ],
      { stdio: "ignore" },
    );

    const alvos = await esperaJsonLista(chrome);
    const pagina = alvos.find((t) => t.type === "page");
    if (pagina === undefined || pagina.webSocketDebuggerUrl === undefined) {
      throw new Error("nenhuma aba de página encontrada no DevTools");
    }

    const ws = new WebSocket(pagina.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let id = 0;
    const pendentes = new Map();
    ws.addEventListener("message", (evento) => {
      const msg = JSON.parse(String(evento.data));
      if (msg.id !== undefined && pendentes.has(msg.id)) {
        const { resolve, reject } = pendentes.get(msg.id);
        pendentes.delete(msg.id);
        if (msg.error !== undefined) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.consoleAPICalled") {
        const texto = msg.params.args
          .map((a) => a.value ?? a.description ?? a.type)
          .join(" ");
        mensagens.push(`console.${msg.params.type}: ${texto}`);
      }
      if (msg.method === "Runtime.exceptionThrown") {
        const detalhe = msg.params.exceptionDetails;
        mensagens.push(`exceção: ${detalhe.exception?.description ?? detalhe.text ?? "sem detalhe"}`);
      }
      if (msg.method === "Log.entryAdded") {
        const entrada = msg.params.entry;
        mensagens.push(`log.${entrada.level}: ${entrada.text} (${entrada.url ?? ""})`);
      }
    });

    const envia = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const ident = ++id;
        pendentes.set(ident, { resolve, reject });
        ws.send(JSON.stringify({ id: ident, method, params }));
      });

    await envia("Runtime.enable");
    await envia("Log.enable");
    await envia("Page.enable");
    await envia("Page.navigate", { url: `${BASE}/` });
    // Asserção de montagem (auditoria 15/12/2026): console silencioso
    // sobre página quebrada não passa — título e controles têm de existir.
    // Correção 15/12: a asserção anterior procurava "mcp-porteiro|true"
    // no texto "mcp-porteiro — Painel do Porteiro|true" — nunca casava,
    // mesmo com o painel montado. Agora avalia o booleano direto e
    // aguarda a montagem com polling (sem sleep fixo frágil no runner).
    let montou = false;
    const limiteMontagem = Date.now() + 30_000;
    while (Date.now() < limiteMontagem && !montou) {
      const montagem = await envia("Runtime.evaluate", {
        expression:
          "document.title.includes('mcp-porteiro') && !!document.getElementById('form-simular')",
        returnByValue: true,
      });
      montou = montagem?.result?.value === true && !montagem?.exceptionDetails;
      if (!montou) await sleep(500);
    }
    if (!montou) {
      throw new Error("painel não montou (título/formulário ausentes)");
    }

    // Interação básica: os 4 casos de simulação + atualização do painel.
    // O caso permitido usa o caminho da pasta de demonstração desta
    // execução (a política temporária só libera ela); os outros 3 usam
    // os atalhos do painel (todos bloqueados).
    const caminhoPermitido = `${demoDir}/nota.txt`;
    const interacao = await envia("Runtime.evaluate", {
      expression:
        "document.querySelector('[data-caso=\"fora\"]').click();" +
        "document.querySelector('[data-caso=\"ferramenta\"]').click();" +
        "document.querySelector('[data-caso=\"exfiltracao\"]').click();" +
        "document.getElementById('campo-ferramenta').value='ler_arquivo';" +
        `document.getElementById('campo-argumentos').value=JSON.stringify({caminho: ${JSON.stringify(caminhoPermitido)}});` +
        "document.getElementById('form-simular').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));" +
        "document.getElementById('botao-atualizar').click();",
    });
    if (interacao?.exceptionDetails) {
      throw new Error("interação no painel lançou exceção (seletor ausente?)");
    }
    await sleep(4000);

    ws.close();
  } finally {
    if (chrome !== null) chrome.kill("SIGTERM");
    servidor.kill("SIGTERM");
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Perfil temporário: falha na limpeza não é falha do teste.
    }
    try {
      rmSync(demoDir, { recursive: true, force: true });
      rmSync(policyPath, { force: true });
    } catch {
      // Arquivos temporários da execução: falha na limpeza não é falha do teste.
    }
  }

  if (mensagens.length === 0) {
    console.error("[check-console] console totalmente silencioso (0 mensagens).");
  } else {
    // So a contagem vai para o log: o texto das mensagens vem da pagina
    // e imprimi-lo seria injecao de log (CodeQL js/log-injection, alerta 3).
    console.error(`[check-console] FALHA: ${mensagens.length} mensagem(ns) no console.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`[check-console] erro: ${err instanceof Error ? err.message : "erro desconhecido"}`);
  process.exitCode = 1;
});
