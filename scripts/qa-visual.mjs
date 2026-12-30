// qa-visual.mjs — QA visual real em 3 viewports (A94/A95/A96 + piso
// A84/A85): desktop 1440, tablet 768 e mobile 390 sobre a UI servida
// localmente. Em cada viewport: screenshot comparado à baseline
// versionada em tests/visual-baselines/ (diff por pixel, teto
// registrado), zero overflow horizontal, console/pageerror/
// requestfailed silenciosos (console-zero) e axe-core reprovando
// critical/serious. Depois exercita os estados carregando (loading),
// vazio (empty) e erro (error) da interface de verdade.
// Uso: node scripts/qa-visual.mjs [--update-baseline] [--out DIR]
// --update-baseline só com revisão visual registrada (olhar os PNGs).
// Teto cross-env medido no CI (google-chrome) vs baseline local
// (headless shell): diff máx 13,397% (mobile) em 17/12/2026;
// teto 15% = medido + margem registrada (ratchet).
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const CFG = {
  "dir": "src/public",
  "mocks": [
    {
      "pattern": "/api/policy",
      "body": {
        "upstream": "servidor-demo",
        "defaultDeny": true,
        "maxResponseBytes": 1048576,
        "upstreamTimeoutMs": 10000,
        "tools": {"ler_arquivo": {"scopes": ["read"], "maxScope": "read", "rateLimitPerMinute": 120, "allowedPaths": ["/tmp/mcp-porteiro-demo/"], "allowedHosts": [], "reason": "leitura confinada"}, "listar": {"scopes": ["read"], "maxScope": "read", "rateLimitPerMinute": 120, "allowedPaths": [], "allowedHosts": [], "reason": ""}}
      }
    },
    {
      "pattern": "/api/tools",
      "body": {
        "tools": []
      }
    },
    {
      "pattern": "/api/metrics",
      "body": {
        "total": 0,
        "permitidos": 0,
        "bloqueados": 0,
        "bloqueiosUltimaHora": 0
      }
    },
    {
      "pattern": "/api/audit",
      "body": {
        "chain": {
          "ok": true,
          "checked": 0
        },
        "entries": []
      }
    }
  ],
  "maxDiffRatio": 0.15,
  "base": "/",
  "entry": "index.html"
};
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const requireTools = createRequire(join(raiz, CFG.toolsDir || ".", "package.json"));
const { chromium } = requireTools("playwright-core");
const { PNG } = requireTools("pngjs");
const axeSource = readFileSync(
  join(raiz, CFG.toolsDir || ".", "node_modules", "axe-core", "axe.min.js"), "utf8");

const args = process.argv.slice(2);
const outDir = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
if (outDir) mkdirSync(outDir, { recursive: true });

const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm", ".txt": "text/plain" };
const dirServido = join(raiz, CFG.dir);
const servidor = createServer((req, res) => {
  let caminho = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  if (CFG.base && CFG.base !== "/" && caminho.startsWith(CFG.base)) {
    caminho = "/" + caminho.slice(CFG.base.length);
  }
  if (caminho === "/") caminho = "/" + CFG.entry;
  const arquivo = normalize(join(dirServido, caminho));
  let corpo = null;
  if (arquivo.startsWith(dirServido)) {
    try { corpo = readFileSync(arquivo); } catch { corpo = null; }
  }
  if (corpo === null) {
    // API não mockada e asset ausente: 404 JSON (o painel trata como erro).
    res.writeHead(404, { "content-type": "application/json" });
    res.end("{}");
    return;
  }
  res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] ?? "application/octet-stream" });
  res.end(corpo);
});
await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${servidor.address().port}${CFG.base || "/"}`;

function findChrome() {
  for (const env of [process.env.CHROME_PATH, process.env.CHROMIUM_EXECUTABLE]) {
    if (env && existsSync(env)) return env;
  }
  const cache = join(homedir(), ".cache", "ms-playwright");
  try {
    for (const entry of readdirSync(cache).sort().reverse()) {
      for (const rel of ["chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux/chrome", "chrome-linux64/chrome"]) {
        const p = join(cache, entry, rel);
        if (existsSync(p)) return p;
      }
    }
  } catch { /* cache ausente */ }
  for (const name of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]) {
    try {
      const found = execSync(`command -v ${name}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (found) return found;
    } catch { /* próximo */ }
  }
  return null;
}
const executablePath = findChrome();
if (!executablePath) {
  console.error("ERRO: nenhum Chrome/Chromium encontrado (CHROME_PATH, cache Playwright ou PATH).");
  servidor.close();
  process.exit(2);
}

let falhas = 0;
const checa = (nome, ok, detalhe = "") => {
  console.log(`${ok ? "OK  " : "FALHA"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!ok && process.env.GITHUB_ACTIONS) console.log(`::error::qa-visual FALHA ${nome} ${detalhe}`);
  if (!ok) falhas += 1;
};

async function mockApi(page) {
  for (const mock of CFG.mocks || []) {
    await page.route(new RegExp(mock.pattern), async (route) => {
      if (mock.delayMs) await new Promise((r) => setTimeout(r, mock.delayMs));
      await route.fulfill({
        status: mock.status || 200,
        contentType: "application/json",
        body: JSON.stringify(mock.body ?? {}),
      });
    });
  }
}

const VIEWPORTS = [
  { rotulo: "desktop", width: 1440, height: 900 },
  { rotulo: "tablet", width: 768, height: 1024 },
  { rotulo: "mobile", width: 390, height: 844 },
];

const VIEWPORTS_ATIVOS = process.env.QA_VIEWPORTS
  ? VIEWPORTS.filter((v) => process.env.QA_VIEWPORTS.split(",").includes(v.rotulo))
  : VIEWPORTS;
// Browser novo por viewport/estados: páginas WebGL sucessivas no mesmo
// browser headless (swiftshader) travam a navegação seguinte.
async function abrirBrowser() {
  return chromium.launch({
    executablePath,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run",
      "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--hide-scrollbars",
      "--font-render-hinting=none", "--disable-lcd-text", "--force-device-scale-factor=1"],
  });
}
let browser = null;
try {
  for (const vp of VIEWPORTS_ATIVOS) {
    browser = await abrirBrowser();
    const contexto = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1, colorScheme: "light", reducedMotion: "reduce", bypassCSP: true,
    });
    const page = await contexto.newPage();
    const mensagens = [];
    page.on("console", (msg) => mensagens.push(`console ${msg.type()}: ${msg.text()}`));
    page.on("pageerror", (err) => mensagens.push(`pageerror: ${err.message}`));
    page.on("requestfailed", (req) => mensagens.push(`requestfailed: ${req.url()}`));
    await mockApi(page);
    // Renderer headless sob carga pode travar a primeira navegação;
    // uma retentativa real (reload) antes de reprovar.
    for (let tentativa = 1; ; tentativa++) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(
          () => document.body && document.body.textContent.trim().length > 20,
          null, { timeout: 30000, polling: 500 });
        break;
      } catch (err) {
        if (tentativa >= 2) throw err;
        console.log(`${vp.rotulo}: navegação travou (${err.name}), retentando`);
      }
    }
    await page.waitForTimeout(CFG.settleMs ?? 700);
    await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}canvas{visibility:hidden!important}html{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    checa(`${vp.rotulo} ${vp.width}px: zero overflow horizontal`, overflow <= 1,
      `overflow=${overflow}px`);

    await page.evaluate(axeSource);
    const violacoes = await page.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
    });
    const graves = violacoes.filter((v) => v.impact === "serious" || v.impact === "critical");
    checa(`${vp.rotulo}: axe sem critical/serious`, graves.length === 0,
      violacoes.map((v) => `[${v.impact}] ${v.id} (${v.nodes} nós)`).join("; ") || "0 violações");

    const shot = await page.screenshot({ type: "png", animations: "disabled" });
    if (outDir) writeFileSync(join(outDir, `${vp.rotulo}-${vp.width}.png`), shot);
    const baselinePath = join(raiz, "tests", "visual-baselines", `${vp.rotulo}.png`);
    if (args.includes("--update-baseline")) {
      mkdirSync(dirname(baselinePath), { recursive: true });
      writeFileSync(baselinePath, shot);
      console.log(`visual-regression ${vp.rotulo}: baseline atualizada (${shot.length} bytes) — revisão visual obrigatória`);
    } else {
      let expected = null;
      try { expected = PNG.sync.read(readFileSync(baselinePath)); } catch { expected = null; }
      if (!expected) {
        checa(`${vp.rotulo}: baseline visual versionada existe`, false, baselinePath);
      } else {
        const actual = PNG.sync.read(shot);
        if (expected.width !== actual.width || expected.height !== actual.height) {
          checa(`${vp.rotulo}: screenshot nas dimensões da baseline`, false,
            `${actual.width}x${actual.height} != ${expected.width}x${expected.height}`);
        } else {
          let diff = 0;
          for (let i = 0; i < expected.data.length; i += 4) {
            if (Math.abs(expected.data[i] - actual.data[i]) > 16 ||
                Math.abs(expected.data[i + 1] - actual.data[i + 1]) > 16 ||
                Math.abs(expected.data[i + 2] - actual.data[i + 2]) > 16) diff++;
          }
          const ratio = diff / (expected.width * expected.height);
          checa(`${vp.rotulo}: visual-regression dentro do teto`, ratio <= CFG.maxDiffRatio,
            `diff ${(ratio * 100).toFixed(3)}% (máx ${(CFG.maxDiffRatio * 100).toFixed(1)}%)`);
        }
      }
    }
    checa(`${vp.rotulo}: console/pageerror silenciosos`, mensagens.length === 0,
      mensagens.join(" | "));
    await contexto.close();
    await browser.close();
    browser = null;
  }
  browser = await abrirBrowser();

  // Estados da interface (página separada: o estado de erro pode gerar
  // log de rede no console e não contamina o console-zero acima).
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
  await mockApi(page);

  const htmlInicial = await (await fetch(url)).text();
  checa("estado carregando (loading) no HTML inicial",
    htmlInicial.includes("Carregando, conectando ao porteiro"));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(
    () => document.getElementById("estado-texto")?.textContent.includes("Porteiro de plantão"),
    null, { timeout: 20000, polling: 500 })
    .catch((e) => console.warn(`aviso qa-visual: porteiro não declarou plantão a tempo (${e.message}); o texto lido a seguir reprova se estiver errado`));
  const estadoTexto = await page.evaluate(() =>
    document.getElementById("estado-texto")?.textContent || "(sem #estado-texto)");
  checa(`carregando resolvido: porteiro de plantão (atual: ${estadoTexto})`,
    estadoTexto.includes("Porteiro de plantão"));
  checa("estado vazio (empty): nenhuma ferramenta exposta / auditoria vazia",
    await page.evaluate(() =>
      document.body.textContent.includes("Nenhuma ferramenta exposta")));
  const pageErro = await browser.newPage({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
  await pageErro.route(/\/api\//, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await pageErro.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await pageErro.waitForTimeout(600);
  checa("estado erro (error): porteiro fora do ar orienta verificar e recarregar",
    await pageErro.evaluate(() =>
      document.getElementById("estado-texto").textContent.includes("Erro: porteiro fora do ar")));
  await pageErro.close();

  await page.close();
} finally {
  if (browser) await browser.close();
  servidor.close();
}
if (falhas > 0) {
  console.error(`QA VISUAL NÃO PASSA: ${falhas} falha(s).`);
  process.exit(1);
}
console.log("OK: qa-visual desktop+tablet+mobile, axe, baseline, console zero e estados carregando/vazio/erro.");
