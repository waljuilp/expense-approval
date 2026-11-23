const browsers = ["firefox", "chrome", "edge"];
const repository = "waljuilp/expense-approval";

export function parseCriteria(requirement, report = "") {
  const ids = [...requirement.matchAll(/^### (AC-\d+)\s*$/gm)].map((match) => match[1]);
  const trace = report.split(/^## Traceability[ \t]*$/m)[1]?.split(/^## /m)[0] || "";
  const rows = [...trace.matchAll(/^\|\s*REQ-\d+\s*\|\s*(AC-\d+)\s*\|\s*([^|]+)\|\s*(PASS|FAIL|BLOCKED|NOT_RUN)\s*\|/gm)];
  return ids.map((id) => {
    const matches = rows.filter((row) => row[1] === id);
    const states = matches.map((row) => row[3]);
    const result = states.includes("FAIL") ? "FAIL"
      : states.includes("BLOCKED") ? "BLOCKED"
        : states.includes("NOT_RUN") ? "NOT_RUN"
          : states.length ? "PASS" : "UNKNOWN";
    return { id, tests: matches.map((row) => row[2].trim()).join(", "), result };
  });
}

export function coverage(rows) {
  return {
    total: rows.length,
    linked: rows.filter((row) => row.tests).length,
    executed: rows.filter((row) => row.result === "PASS" || row.result === "FAIL").length,
    passed: rows.filter((row) => row.result === "PASS").length,
  };
}

export function parseDefects(report) {
  const sections = [...report.matchAll(/^### (DEFECT-\d+)[ \t]*$([\s\S]*?)(?=^### |^## |$(?![\s\S]))/gm)];
  return sections.map((match) => ({
    id: match[1],
    severity: match[2].match(/^\*\*Severity:\*\*\s*(.+)$/m)?.[1]?.trim() || "tuntematon",
    description: match[2].match(/^\*\*Description:\*\*[ \t]*([^\n]*(?:\n(?![ \t]*$|\*\*).*)*)/m)?.[1]?.replace(/\s+/g, " ").trim() || "Kuvausta ei tunnistettu",
  }));
}

export function bugSeverity(labels) {
  const names = labels.map((label) => (typeof label === "string" ? label : label.name).toLowerCase());
  for (const severity of ["critical", "high", "medium", "low"]) {
    if (names.some((name) => name === severity || name === `severity: ${severity}` || name === `severity:${severity}`)) {
      return severity;
    }
  }
  return "unknown";
}

export function maturity({ scopeKnown, evidenceKnown, failed }) {
  if (!scopeKnown || !evidenceKnown) return "Estynyt";
  return failed ? "Ei valmis" : "Estynyt";
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(text, href) {
  const anchor = node("a", text);
  anchor.href = href;
  return anchor;
}

function showError(message) {
  document.querySelector("#errors").append(node("div", message, "error"));
}

async function getText(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return { text: await response.text(), modified: response.headers.get("Last-Modified") };
}

async function listDirectory(path, filter) {
  const { text } = await getText(path);
  const doc = new DOMParser().parseFromString(text, "text/html");
  return [...doc.querySelectorAll("a[href]")]
    .map((a) => a.getAttribute("href"))
    .filter((name) => filter.test(name));
}

async function readRequirements() {
  const files = await listDirectory("requirements/", /^REQ-\d+\.md$/);
  if (!files.length) throw new Error("Vaatimuksia ei löytynyt.");
  return Promise.all(files.sort().map(async (file) => {
    const id = file.slice(0, -3);
    const requirement = await getText(`requirements/${file}`);
    let report = "";
    let reportPath = "";
    let reportModified = null;
    try {
      reportPath = `test-results/${id}-test-report.md`;
      const source = await getText(reportPath);
      report = source.text;
      reportModified = source.modified;
    } catch (error) {
      if (!error.message.endsWith("HTTP 404")) throw error;
      reportPath = "";
    }
    return {
      id, path: `requirements/${file}`, modified: requirement.modified, reportPath, reportModified,
      criteria: parseCriteria(requirement.text, report), report,
    };
  }));
}

function parseRobot(text) {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror")) throw new Error("Virheellinen Robot XML");
  const stat = xml.querySelector("statistics > total > stat");
  const suiteStatus = xml.querySelector("robot > suite > status");
  if (!stat || !["pass", "fail", "skip"].every((key) => /^\d+$/.test(stat.getAttribute(key) || ""))) {
    throw new Error("Robot-tuloksen yhteenveto puuttuu");
  }
  return {
    pass: Number(stat.getAttribute("pass")), fail: Number(stat.getAttribute("fail")),
    skip: Number(stat.getAttribute("skip")), elapsed: suiteStatus?.getAttribute("elapsed"),
    status: suiteStatus?.getAttribute("status") || "UNKNOWN",
  };
}

async function readRuns() {
  const dirs = await listDirectory(".github/test-reports/", /^\d{8}T\d{6}Z\/$/);
  return Promise.all(dirs.sort().reverse().flatMap((dir) => browsers.map(async (browser) => {
    const base = `.github/test-reports/${dir}${browser}/`;
    try {
      const source = await getText(`${base}output.xml`);
      return { id: dir.slice(0, -1), browser, base, modified: source.modified, ...parseRobot(source.text) };
    } catch (error) {
      return { id: dir.slice(0, -1), browser, base, error: error.message };
    }
  })));
}

export function unitRunStatus(metadata, cases) {
  if (!metadata || !["RUNNING", "PASS", "FAIL"].includes(metadata.status)) throw new Error("Virheelliset ajon metatiedot");
  if (metadata.status === "RUNNING") return "RUNNING";
  if (!Number.isInteger(metadata.exitCode)) throw new Error("Ajon poistumiskoodi puuttuu");
  if (metadata.status === "PASS" && (metadata.exitCode !== 0 || !cases.length || cases.some((item) => item.status === "FAIL"))) {
    throw new Error("Ajon tulos ja testitulokset ovat ristiriidassa");
  }
  if (metadata.status === "FAIL" && metadata.exitCode === 0) throw new Error("Ajon tulos ja poistumiskoodi ovat ristiriidassa");
  return metadata.status;
}

export function parseUnitCoverage(text) {
  const match = text.match(/expense-logic\.js\s*\|\s*(\d+(?:\.\d+)?)\s*\|\s*(\d+(?:\.\d+)?)\s*\|/);
  if (!match) return null;
  const lines = Number(match[1]);
  const branches = Number(match[2]);
  return lines <= 100 && branches <= 100 ? { lines, branches } : null;
}

function parseUnitXml(text) {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror") || xml.documentElement.tagName !== "testsuites") throw new Error("Virheellinen JUnit-raportti");
  return [...xml.querySelectorAll("testcase")].map((item) => {
    const name = item.getAttribute("name");
    if (!name) throw new Error("JUnit-testin nimi puuttuu");
    const failure = item.querySelector("failure, error");
    return {
      name, status: failure ? "FAIL" : item.querySelector("skipped") ? "SKIP" : "PASS",
      detail: failure?.textContent?.trim() || "",
    };
  });
}

async function readUnitRuns() {
  let dirs;
  try {
    dirs = await listDirectory(".github/test-reports/unit/", /^\d{8}T\d{6}Z-[a-zA-Z0-9]{6}\/$/);
  } catch (error) {
    if (error.message.endsWith("HTTP 404")) return [];
    throw error;
  }
  const runs = await Promise.all(dirs.map(async (dir) => {
    const base = `.github/test-reports/unit/${dir}`;
    const run = { id: dir.slice(0, -1), base };
    try {
      run.metadata = JSON.parse((await getText(`${base}metadata.json`)).text);
      if (run.metadata.status === "RUNNING") {
        run.status = unitRunStatus(run.metadata, []);
        return run;
      }
      const [xml, output] = await Promise.all([getText(`${base}junit.xml`), getText(`${base}output.txt`)]);
      run.cases = parseUnitXml(xml.text);
      run.status = unitRunStatus(run.metadata, run.cases);
      run.coverage = parseUnitCoverage(output.text);
    } catch (error) {
      run.error = error.message;
      if (run.metadata?.status === "FAIL" && Number.isInteger(run.metadata.exitCode) && run.metadata.exitCode !== 0) {
        run.status = "FAIL";
      }
    }
    return run;
  }));
  return runs.sort((a, b) => {
    const seconds = b.id.slice(0, 16).localeCompare(a.id.slice(0, 16));
    if (seconds) return seconds;
    const started = (run) => Date.parse(run.metadata?.startedAt) || Number.POSITIVE_INFINITY;
    return started(b) - started(a);
  });
}

function renderUnitRuns(runs) {
  const tbody = document.querySelector("#unit-runs");
  if (!runs.length) {
    const row = node("tr");
    const td = node("td", "Yksikkötestiajoja ei löytynyt. Käynnistä ajo käyttöohjeen mukaisesti.");
    td.colSpan = 7; row.append(td); tbody.append(row);
  }
  for (const run of runs) {
    const row = node("tr");
    cell(row, run.id);
    cell(row, run.status || "Tuntematon");
    for (const status of ["PASS", "FAIL", "SKIP"]) {
      cell(row, run.cases ? String(run.cases.filter((item) => item.status === status).length) : "Tuntematon");
    }
    cell(row, run.coverage ? `Rivit ${run.coverage.lines} % · haarat ${run.coverage.branches} %` : "Tuntematon");
    const evidence = node("td");
    if (run.metadata) {
      const version = run.metadata.commit || "tuntematon";
      const dirty = run.metadata.dirty === true ? "työpuussa muutoksia" : run.metadata.dirty === false ? "puhdas työpuu" : "työpuun tila tuntematon";
      evidence.append(node("div", `Commit: ${version} · ${dirty}`));
    }
    if (run.error) evidence.append(node("div", `Tulosta ei voitu lukea: ${run.error}`));
    else if (run.cases) {
      evidence.append(link("JUnit", `${run.base}junit.xml`), document.createTextNode(" · "), link("Ajon loki", `${run.base}output.txt`));
      const details = node("details");
      details.append(node("summary", "Testitapaukset"));
      for (const item of run.cases) details.append(node("div", `${item.status}: ${item.name}${item.detail ? ` — ${item.detail}` : ""}`, "item"));
      evidence.append(details);
    }
    row.append(evidence); tbody.append(row);
  }
}

async function readBugs() {
  let url = `https://api.github.com/repos/${repository}/issues?state=open&labels=bug&per_page=100`;
  const issues = [];
  while (url) {
    const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`GitHub Issues: HTTP ${response.status}`);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error("GitHub Issues palautti virheellisen vastauksen");
    issues.push(...page.filter((issue) => !issue.pull_request));
    const next = response.headers.get("Link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    if (next && new URL(next).origin !== "https://api.github.com") throw new Error("Virheellinen GitHub-sivutus");
    url = next || "";
  }
  return issues;
}

async function optionalText(path) {
  try {
    return await getText(path);
  } catch (error) {
    if (error.message.endsWith("HTTP 404")) return null;
    throw error;
  }
}

export function parseRelease(text, gateText = "") {
  const field = (name) => {
    const value = text.match(new RegExp(`^\\| ${name} \\|\\s*(.*?)\\s*\\|`, "m"))?.[1]?.replaceAll("`", "").trim();
    return value && !value.includes("[") ? value : null;
  };
  const gate = gateText.match(/(?:Quality Gate decision|Quality Gate päätös)\s*:\*{0,2}\s*`?(QUALITY_GATE_(?:PASSED|FAILED|BLOCKED))`?/i)?.[1] || null;
  const decisions = [...text.matchAll(/^- \[[xX]\]\s*`(RELEASE_APPROVED|RELEASE_REJECTED|RELEASE_DEFERRED)`/gm)];
  const approver = text.match(/^\*\*Approver:\*\*\s*(.+)$/m)?.[1]?.replaceAll("`", "").trim();
  const date = text.match(/^\*\*Date:\*\*\s*(.+)$/m)?.[1]?.replaceAll("`", "").trim();
  const confirmed = decisions.length === 1 && approver && date && !approver.includes("[") && !date.includes("[");
  return { version: field("Version / Commit"), gate, decision: confirmed ? decisions[0][1] : null };
}

async function readRelease() {
  const approval = await optionalText("release/REQ-001-release-approval.md");
  const gate = await optionalText("quality/REQ-001-quality-gate.md");
  return { ...parseRelease(approval?.text || "", gate?.text || ""), approval, gateFile: gate };
}

function card(label, value, detail, tone = "") {
  const el = node("article", undefined, `card ${tone}`);
  el.append(node("div", label, "card-label"), node("div", value, "card-value"), node("div", detail, "card-detail"));
  return el;
}

function cell(row, value) { row.append(node("td", value)); }
function badge(text, tone = "") { return node("span", text, `pill ${tone}`); }

function renderRequirements(requirements) {
  const tbody = document.querySelector("#criteria");
  const rows = [];
  for (const req of requirements) {
    for (const criterion of req.criteria) {
      rows.push(criterion);
      const tr = node("tr");
      const requirementCell = node("td");
      requirementCell.append(link(req.id, req.path));
      tr.append(requirementCell);
      cell(tr, criterion.id);
      cell(tr, criterion.tests || "Ei jäljitettävää testiä");
      const result = node("td");
      result.append(badge(criterion.result, criterion.result === "FAIL" ? "bad" : criterion.result === "PASS" ? "good" : "warn"));
      tr.append(result);
      const evidence = node("td");
      if (req.reportPath) {
        evidence.append(link("Testiraportti", req.reportPath));
        evidence.append(node("small", ` · Päivitetty: ${req.reportModified || "tuntematon"}`));
      }
      else evidence.textContent = "Kriteerikohtaista jäljitystä ei tunnistettu";
      tr.append(evidence);
      tbody.append(tr);
    }
  }
  const totals = coverage(rows);
  for (const text of [
    `Jäljitettävyys ${totals.linked}/${totals.total}`,
    `Suoritettu ${totals.executed}/${totals.total}`,
    `Raportoitu läpäisty ${totals.passed}/${totals.total}`,
  ]) document.querySelector("#coverage-summary").append(node("span", text, "metric"));
  return totals;
}

function renderRuns(runs) {
  const tbody = document.querySelector("#runs");
  if (!runs.length) {
    const row = node("tr"); const td = node("td", "Tallennettuja ajoja ei löytynyt."); td.colSpan = 7; row.append(td); tbody.append(row);
  }
  for (const run of runs) {
    const row = node("tr");
    cell(row, run.id); cell(row, run.browser);
    for (const value of [run.pass, run.fail, run.skip]) cell(row, value === undefined ? "Tuntematon" : String(value));
    cell(row, run.elapsed && Number.isFinite(Number(run.elapsed)) ? `${Number(run.elapsed).toFixed(2)} s` : "Tuntematon");
    const evidence = node("td");
    if (run.error) evidence.textContent = run.error;
    else {
      evidence.append(link("Raportti", `${run.base}report.html`), document.createTextNode(" · "), link("Loki", `${run.base}log.html`));
      if (run.status !== "PASS") evidence.append(node("small", ` · Sarjan tila: ${run.status}`));
      if (run.modified) evidence.append(node("small", ` · XML päivitetty: ${run.modified}`));
    }
    row.append(evidence); tbody.append(row);
  }
}

function renderBugs(issues) {
  const container = document.querySelector("#bugs");
  const counts = ["critical", "high", "medium", "low", "unknown"].map((severity) =>
    `${severity}: ${issues.filter((issue) => bugSeverity(issue.labels) === severity).length}`
  );
  container.append(node("p", counts.join(" · "), "card-detail"));
  if (!issues.length) container.append(node("p", "Ei avoimia bug-tunnisteisia issueita. Merkinnän ulkopuolisia virheitä ei lasketa mukaan."));
  for (const issue of issues) {
    const el = node("div", undefined, "item");
    el.append(link(`#${issue.number} ${issue.title}`, `https://github.com/${repository}/issues/${issue.number}`));
    const owners = issue.assignees?.map((person) => person.login).join(", ") || "ei nimetty";
    el.append(node("small", `Vakavuus: ${bugSeverity(issue.labels)} · Omistaja: ${owners} · Päivitetty: ${issue.updated_at || "tuntematon"}`));
    container.append(el);
  }
}

function renderObservation(requirements) {
  const container = document.querySelector("#observations");
  let count = 0;
  for (const req of requirements) {
    for (const defect of parseDefects(req.report)) {
      count++;
      const item = node("div", undefined, "item");
      item.append(link(`${defect.id}: ${defect.description}`, req.reportPath));
      item.append(node("small", `Vaatimus: ${req.id} · Raportoitu vakavuus: ${defect.severity} · GitHub-tila, omistaja ja ajantasaisuus: tuntematon`));
      container.append(item);
    }
  }
  if (!count) container.append(node("p", "Testiraporttien havaintoja ei tunnistettu; niiden tila on tuntematon."));
}

function renderReadiness(release, requirements) {
  const req = requirements?.find((item) => item.id === "REQ-001");
  const independent = req?.report.includes("not independent Test Agent verification")
    ? "REQ-001-raportin mukaan riippumaton varmennus puuttuu; nykytila tuntematon."
    : "Tuntematon — riippumatonta varmennusta ei ole tunnistettu.";
  const items = [
    ["Julkaisun versio ja sisältö", `${release?.version || "Versio tuntematon"} — julkaisun vaatimusrajausta ei ole tunnistettu.`],
    ["Quality Gate", release?.gate || "Ei arvioitu — varmennettu päätös puuttuu."],
    ["Riippumaton testaus", independent],
    ["Operatiivinen valmius ja palautus", "Tuntematon — hyväksyttyä näyttöä ei ole tunnistettu."],
    ["Ihmisen julkaisupäätös", release?.decision || "Ei todennettua päätöstä — täytettyä hyväksyntää ei ole tunnistettu."],
  ];
  const container = document.querySelector("#readiness");
  for (const [title, detail] of items) {
    const el = node("div", undefined, "item");
    el.append(node("strong", title), node("small", detail));
    container.append(el);
  }
  container.append(link("Avaa julkaisuhyväksyntä", "release/REQ-001-release-approval.md"));
}

async function load() {
  const refresh = document.querySelector("#refresh");
  refresh.disabled = true;
  for (const id of ["errors", "cards", "coverage-summary", "criteria", "runs", "unit-runs", "bugs", "observations", "readiness"]) {
    document.getElementById(id).replaceChildren();
  }
  document.querySelector("#scope").textContent = "Ladataan julkaisun tietoja…";
  const [requirements, runs, bugs, release, unitRuns] = await Promise.allSettled([readRequirements(), readRuns(), readBugs(), readRelease(), readUnitRuns()]);
  const releaseData = release.status === "fulfilled" ? release.value : null;
  if (release.status === "rejected") showError(`Julkaisutietoja ei voitu lukea: ${release.reason.message}`);
  document.querySelector("#scope").textContent = `Julkaisun versio: ${releaseData?.version || "tuntematon"}. Vaatimusrajausta ja näytön yhteyttä versioon ei ole tunnistettu; löydetyt tiedot ovat ehdokasaineistoa.`;
  renderReadiness(releaseData, requirements.status === "fulfilled" ? requirements.value : null);
  const cards = document.querySelector("#cards");
  cards.append(card("Julkaisukypsyys", maturity({ scopeKnown: false, evidenceKnown: false, failed: false }), "Julkaisurajaus ja näytön versio puuttuvat.", "warn"));
  cards.append(card("Quality Gate", releaseData?.gate || "Ei arvioitu", "REQ-001 Quality Gate -raportti; yhteys julkaisuun tuntematon.", releaseData?.gate === "QUALITY_GATE_FAILED" ? "bad" : "warn"));
  if (unitRuns.status === "fulfilled") {
    renderUnitRuns(unitRuns.value);
    const latest = unitRuns.value[0];
    const status = latest ? latest.status || "Tuntematon" : "Ei ajoja";
    cards.append(card("Viimeisin yksikkötestiajo", status, latest ? `${latest.id} · yhteys julkaisuun tuntematon` : "Tallennettua ajoa ei löytynyt.", status === "FAIL" ? "bad" : "warn"));
  } else {
    showError(`Yksikkötestiajoja ei voitu lukea: ${unitRuns.reason.message}`);
    cards.append(card("Viimeisin yksikkötestiajo", "Tuntematon", "Ajojen luku epäonnistui.", "warn"));
  }
  if (requirements.status === "fulfilled") {
    const totals = renderRequirements(requirements.value);
    renderObservation(requirements.value);
    cards.append(card("Kriteerien tulokset", `${totals.passed}/${totals.total}`, "Raporteissa läpäistyjä; ei vahvistettu julkaisuun.", "warn"));
    const modified = requirements.value.map((req) => `${req.id}: ${req.modified || "tuntematon"}`).join(" · ");
    document.querySelector("#coverage-summary").append(node("span", `Vaatimusten lähdepäiväys: ${modified}`, "metric"));
  } else {
    showError(`Vaatimuksia ei voitu lukea: ${requirements.reason.message}`);
    cards.append(card("Kriteerien tulokset", "Tuntematon", "Vaatimusaineiston luku epäonnistui.", "warn"));
    renderObservation([]);
  }
  if (runs.status === "fulfilled") {
    renderRuns(runs.value);
    const latest = runs.value[0]?.id;
    const latestRuns = runs.value.filter((run) => run.id === latest);
    const complete = latest && latestRuns.length === browsers.length && latestRuns.every((run) => !run.error);
    const pass = latestRuns.reduce((sum, run) => sum + (run.pass || 0), 0);
    const fail = latestRuns.reduce((sum, run) => sum + (run.fail || 0), 0);
    const skipped = latestRuns.reduce((sum, run) => sum + (run.skip || 0), 0);
    const failedSuites = latestRuns.filter((run) => run.status !== "PASS").length;
    cards.append(card("Viimeisin selainajo", complete ? `${pass} läpi / ${fail} hylätty` : "Tuntematon", complete ? `${latest} · ${skipped} ohitettu · ${failedSuites} sarjaa ei läpäisty · version yhteys tuntematon` : "Ajo tai selainkohtainen tulos puuttuu.", complete && (fail || failedSuites) ? "bad" : "warn"));
  } else {
    showError(`Testiajoja ei voitu lukea: ${runs.reason.message}`);
    cards.append(card("Viimeisin selainajo", "Tuntematon", "Testiajojen luku epäonnistui.", "warn"));
  }
  if (bugs.status === "fulfilled") {
    renderBugs(bugs.value);
    const unknown = bugs.value.filter((issue) => bugSeverity(issue.labels) === "unknown").length;
    cards.append(card("Avoimet GitHub-bugit", String(bugs.value.length), `${unknown} vakavuudeltaan tuntematonta · ei julkaisurajausta`, "warn"));
  } else {
    showError(`GitHub-bugeja ei voitu hakea: ${bugs.reason.message}. Tarkista verkkoyhteys ja repositorion näkyvyys.`);
    document.querySelector("#bugs").append(node("p", "GitHub-bugien määrä ja tila ovat tuntemattomia."));
    cards.append(card("Avoimet GitHub-bugit", "Tuntematon", "GitHub-haku epäonnistui.", "warn"));
  }
  cards.append(card("Julkaisupäätös", releaseData?.decision || "Tuntematon", "REQ-001-hyväksyntä; yhteys julkaisuun tuntematon.", "warn"));
  document.querySelector("#updated").textContent = `Näkymä päivitetty ${new Date().toLocaleString("fi-FI")}`;
  refresh.disabled = false;
}

if (typeof document !== "undefined") {
  document.querySelector("#refresh").addEventListener("click", load);
  load();
}
