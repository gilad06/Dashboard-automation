/**
 * Automation Control Center - Main SPA Logic
 */
const AppState = {
  robots: [],
  executions: [],
  incidents: [],
  charts: {},
  theme: "dark",
  retentionDays: 180,
};

// ---------------------------------------------------------------------------
// Initialization & Navigation
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  await loadAllData();
  bindEvents();
  renderAll();
});

async function loadAllData() {
  const [robots, executions, incidents, settings] = await Promise.all([
    AccDB.getAll("robots"),
    AccDB.getAll("executions"),
    AccDB.getAll("incidents"),
    AccDB.getAll("settings"),
  ]);
  AppState.robots = robots;
  AppState.executions = executions;
  AppState.incidents = incidents;

  const themeSetting = settings.find((s) => s.key === "theme");
  const retSetting = settings.find((s) => s.key === "retentionDays");
  AppState.theme = themeSetting ? themeSetting.value : "dark";
  AppState.retentionDays = retSetting ? Number(retSetting.value) : 180;
  applyTheme(AppState.theme);
  document.getElementById("setting-theme").value = AppState.theme;
  document.getElementById("setting-retention").value = AppState.retentionDays;
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-bs-theme", theme);
}

function switchView(viewName) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === viewName));
  document.querySelectorAll(".view-section").forEach((s) => s.classList.toggle("active", s.id === `view-${viewName}`));
  if (viewName === "dashboard") renderDashboard();
  if (viewName === "robots") renderRobots();
  if (viewName === "executions") renderExecutions();
  if (viewName === "incidents") renderIncidents();
  if (viewName === "sla") renderSLA();
}

function renderAll() {
  populateRobotSelects();
  renderDashboard();
  renderRobots();
  renderExecutions();
  renderIncidents();
  renderSLA();
}

// ---------------------------------------------------------------------------
// 01 - Dashboard & Charts
// ---------------------------------------------------------------------------
function renderDashboard() {
  const { robots, executions, incidents } = AppState;
  const totalRobots = robots.length;
  const successRuns = executions.filter((e) => e.result === "Success").length;
  const failedRuns = executions.filter((e) => e.result === "Failed").length;
  const totalRuns = executions.length;
  const successRate = totalRuns ? Math.round((successRuns / totalRuns) * 100) : 0;
  const avgDuration = totalRuns
    ? Math.round(executions.reduce((acc, e) => acc + (Number(e.duration) || 0), 0) / totalRuns)
    : 0;
  const activeIncidents = incidents.filter((i) => i.status !== "Resolved").length;

  document.getElementById("kpi-total-robots").textContent = totalRobots;
  document.getElementById("kpi-success-runs").textContent = successRuns;
  document.getElementById("kpi-failed-runs").textContent = failedRuns;
  document.getElementById("kpi-success-rate").textContent = `${successRate}%`;
  document.getElementById("kpi-avg-duration").textContent = `${avgDuration}s`;
  document.getElementById("kpi-active-incidents").textContent = activeIncidents;

  renderCharts();
  renderAlerts();
}

function renderCharts() {
  const { robots, executions, incidents } = AppState;
  const byDay = {};
  executions.forEach((e) => {
    const day = (e.startTime || "").slice(0, 10) || "לא ידוע";
    if (!byDay[day]) byDay[day] = { success: 0, failed: 0 };
    if (e.result === "Success") byDay[day].success++;
    else if (e.result === "Failed") byDay[day].failed++;
  });
  const days = Object.keys(byDay).sort();

  upsertChart("chart-daily", "bar", {
    labels: days,
    datasets: [
      { label: "הצלחות", data: days.map((d) => byDay[d].success), backgroundColor: "#22c55e" },
      { label: "כישלונות", data: days.map((d) => byDay[d].failed), backgroundColor: "#ef4444" },
    ],
  });

  upsertChart("chart-trend", "line", {
    labels: days,
    datasets: [
      {
        label: "אחוז הצלחה",
        data: days.map((d) => {
          const t = byDay[d].success + byDay[d].failed;
          return t ? Math.round((byDay[d].success / t) * 100) : 0;
        }),
        borderColor: "#3b82f6",
        tension: 0.3,
      },
    ],
  });

  const incByRobot = {};
  incidents.forEach((i) => {
    const rName = getRobotName(i.robotId);
    incByRobot[rName] = (incByRobot[rName] || 0) + 1;
  });
  upsertChart("chart-incidents-robot", "doughnut", {
    labels: Object.keys(incByRobot),
    datasets: [{ data: Object.values(incByRobot), backgroundColor: ["#ef4444", "#f59e0b", "#3b82f6", "#8b5cf6"] }],
  });

  const durByRobot = {};
  robots.forEach((r) => {
    const runs = executions.filter((e) => Number(e.robotId) === Number(r.id));
    durByRobot[r.name] = runs.length
      ? Math.round(runs.reduce((a, b) => a + (Number(b.duration) || 0), 0) / runs.length)
      : 0;
  });
  upsertChart("chart-avg-duration", "bar", {
    labels: Object.keys(durByRobot),
    datasets: [{ label: "משך ממוצע (שניות)", data: Object.values(durByRobot), backgroundColor: "#06b6d4" }],
  });
}

function upsertChart(canvasId, type, data) {
  if (AppState.charts[canvasId]) AppState.charts[canvasId].destroy();
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  AppState.charts[canvasId] = new Chart(ctx, {
    type,
    data,
    options: { responsive: true, plugins: { legend: { position: "bottom" } } },
  });
}

function renderAlerts() {
  const list = document.getElementById("alerts-list");
  list.innerHTML = "";
  const alerts = [];
  AppState.executions
    .filter((e) => e.result === "Failed")
    .slice(-5)
    .reverse()
    .forEach((e) => {
      alerts.push(`כישלון בהרצה ${e.id} של ${getRobotName(e.robotId)}: ${e.errorType || "שגיאה כללית"}`);
    });
  if (alerts.length === 0) {
    list.innerHTML = `<div class="list-group-item bg-transparent text-secondary">אין התראות פעילות.</div>`;
    return;
  }
  alerts.forEach((msg) => {
    const item = document.createElement("div");
    item.className = "list-group-item bg-transparent text-danger small";
    item.textContent = `⚠ ${msg}`;
    list.appendChild(item);
  });
}

// ---------------------------------------------------------------------------
// 02 - Robot Management
// ---------------------------------------------------------------------------
function renderRobots() {
  const search = document.getElementById("robot-filter-search").value.trim().toLowerCase();
  const platform = document.getElementById("robot-filter-platform").value;
  const dept = document.getElementById("robot-filter-dept").value.trim().toLowerCase();
  const status = document.getElementById("robot-filter-status").value;

  const filtered = AppState.robots.filter((r) => {
    if (search && !`${r.name} ${r.description || ""}`.toLowerCase().includes(search)) return false;
    if (platform && r.platform !== platform) return false;
    if (dept && !(r.department || "").toLowerCase().includes(dept)) return false;
    if (status === "active" && !r.active) return false;
    if (status === "inactive" && r.active) return false;
    return true;
  });

  const tbody = document.getElementById("robots-tbody");
  tbody.innerHTML = "";
  filtered.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${r.id}</td>
      <td class="fw-semibold">${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.department || "-")}</td>
      <td>${escapeHtml(r.platform)}</td>
      <td>${escapeHtml(r.frequency || "-")}</td>
      <td>${r.expectedDuration || 0}</td>
      <td>${r.slaTarget || 0}%</td>
      <td><span class="badge ${r.active ? "text-bg-success" : "text-bg-secondary"}">${r.active ? "פעיל" : "לא פעיל"}</span></td>
      <td>
        <button class="btn btn-outline-primary btn-sm edit-robot-btn">ערוך</button>
        <button class="btn btn-outline-danger btn-sm del-robot-btn">מחק</button>
      </td>
    `;
    tr.querySelector(".edit-robot-btn").addEventListener("click", () => openRobotModal(r));
    tr.querySelector(".del-robot-btn").addEventListener("click", async () => {
      await AccDB.remove("robots", r.id);
      await loadAllData();
      renderAll();
    });
    tbody.appendChild(tr);
  });
}

function openRobotModal(robot = null) {
  document.getElementById("m-robot-id").value = robot ? robot.id : "";
  document.getElementById("m-robot-name").value = robot ? robot.name : "";
  document.getElementById("m-robot-dept").value = robot ? robot.department || "" : "";
  document.getElementById("m-robot-platform").value = robot ? robot.platform : "Oxygen";
  document.getElementById("m-robot-desc").value = robot ? robot.description || "" : "";
  document.getElementById("m-robot-freq").value = robot ? robot.frequency || "" : "";
  document.getElementById("m-robot-dur").value = robot ? robot.expectedDuration || 300 : 300;
  document.getElementById("m-robot-sla").value = robot ? robot.slaTarget || 98 : 98;
  document.getElementById("m-robot-active").checked = robot ? Boolean(robot.active) : true;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("robotModal")).show();
}

async function saveRobot() {
  const idVal = document.getElementById("m-robot-id").value;
  const name = document.getElementById("m-robot-name").value.trim();
  if (!name) return alert("שם רובוט הוא שדה חובה.");

  const robot = {
    name,
    department: document.getElementById("m-robot-dept").value.trim(),
    platform: document.getElementById("m-robot-platform").value,
    description: document.getElementById("m-robot-desc").value.trim(),
    frequency: document.getElementById("m-robot-freq").value.trim(),
    expectedDuration: Number(document.getElementById("m-robot-dur").value) || 0,
    slaTarget: Number(document.getElementById("m-robot-sla").value) || 0,
    active: document.getElementById("m-robot-active").checked,
  };
  if (idVal) robot.id = Number(idVal);

  await AccDB.put("robots", robot);
  bootstrap.Modal.getInstance(document.getElementById("robotModal")).hide();
  await loadAllData();
  renderAll();
}

// ---------------------------------------------------------------------------
// 03 - Execution History
// ---------------------------------------------------------------------------
function renderExecutions() {
  const search = document.getElementById("exec-filter-search").value.trim().toLowerCase();
  const robotId = document.getElementById("exec-filter-robot").value;
  const result = document.getElementById("exec-filter-result").value;
  const from = document.getElementById("exec-filter-from").value;
  const to = document.getElementById("exec-filter-to").value;

  const filtered = AppState.executions.filter((e) => {
    if (robotId && String(e.robotId) !== robotId) return false;
    if (result && e.result !== result) return false;
    if (from && (e.startTime || "") < from) return false;
    if (to && (e.startTime || "") > `${to}T23:59:59`) return false;
    if (search && !`${e.id} ${e.errorType || ""} ${e.errorDetails || ""}`.toLowerCase().includes(search)) return false;
    return true;
  });

  const tbody = document.getElementById("executions-tbody");
  tbody.innerHTML = "";
  filtered.slice().reverse().forEach((e) => {
    const badgeClass = e.result === "Success" ? "text-bg-success" : e.result === "Failed" ? "text-bg-danger" : "text-bg-warning";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><code>${escapeHtml(e.id)}</code></td>
      <td>${escapeHtml(getRobotName(e.robotId))}</td>
      <td>${escapeHtml((e.startTime || "").replace("T", " "))}</td>
      <td>${escapeHtml((e.endTime || "").replace("T", " "))}</td>
      <td>${e.duration || 0}</td>
      <td><span class="badge ${badgeClass}">${e.result}</span></td>
      <td>${escapeHtml(e.errorType || "-")}</td>
      <td class="small text-secondary">${escapeHtml(e.errorDetails || "-")}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function saveExecution() {
  const robotId = Number(document.getElementById("m-exec-robot").value);
  if (!robotId) return alert("יש לבחור רובוט.");
  const startTime = document.getElementById("m-exec-start").value || new Date().toISOString().slice(0, 19);
  const endTime = document.getElementById("m-exec-end").value || startTime;
  const duration = Math.max(0, Math.round((new Date(endTime) - new Date(startTime)) / 1000));
  const result = document.getElementById("m-exec-result").value;
  const errorType = document.getElementById("m-exec-errtype").value.trim() || null;
  const errorDetails = document.getElementById("m-exec-errdetails").value.trim() || null;

  const exec = {
    id: `EX-${Date.now().toString().slice(-6)}`,
    robotId,
    startTime,
    endTime,
    duration,
    result,
    errorType,
    errorDetails,
  };
  await AccDB.put("executions", exec);

  if (result === "Failed") {
    await AccDB.put("incidents", {
      id: `INC-${Date.now().toString().slice(-6)}`,
      executionId: exec.id,
      robotId,
      severity: "High",
      description: errorDetails || errorType || "כשל בהרצה",
      status: "Open",
      resolution: "",
      createdAt: new Date().toISOString(),
    });
  }

  bootstrap.Modal.getInstance(document.getElementById("execModal")).hide();
  await loadAllData();
  renderAll();
}

// ---------------------------------------------------------------------------
// 04 - Incident Management
// ---------------------------------------------------------------------------
function renderIncidents() {
  const openCount = AppState.incidents.filter((i) => i.status === "Open").length;
  const progCount = AppState.incidents.filter((i) => i.status === "In Progress").length;
  document.getElementById("inc-open-count").textContent = openCount;
  document.getElementById("inc-progress-count").textContent = progCount;
  document.getElementById("inc-mttr").textContent = calcMTTR();

  const tbody = document.getElementById("incidents-tbody");
  tbody.innerHTML = "";
  AppState.incidents.slice().reverse().forEach((inc) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><code>${escapeHtml(inc.id)}</code></td>
      <td>${escapeHtml(getRobotName(inc.robotId))}</td>
      <td><span class="badge text-bg-warning">${inc.severity}</span></td>
      <td>${escapeHtml(inc.description)}</td>
      <td><span class="badge ${inc.status === "Resolved" ? "text-bg-success" : "text-bg-danger"}">${inc.status}</span></td>
      <td class="small">${escapeHtml(inc.resolution || "-")}</td>
      <td><button class="btn btn-outline-primary btn-sm edit-inc-btn">עדכן</button></td>
    `;
    tr.querySelector(".edit-inc-btn").addEventListener("click", () => openIncidentModal(inc));
    tbody.appendChild(tr);
  });
}

function openIncidentModal(inc = null) {
  document.getElementById("m-inc-id").value = inc ? inc.id : "";
  document.getElementById("m-inc-robot").value = inc ? inc.robotId : (AppState.robots[0]?.id || "");
  document.getElementById("m-inc-sev").value = inc ? inc.severity : "High";
  document.getElementById("m-inc-status").value = inc ? inc.status : "Open";
  document.getElementById("m-inc-desc").value = inc ? inc.description : "";
  document.getElementById("m-inc-res").value = inc ? inc.resolution || "" : "";
  bootstrap.Modal.getOrCreateInstance(document.getElementById("incidentModal")).show();
}

async function saveIncident() {
  const id = document.getElementById("m-inc-id").value || `INC-${Date.now().toString().slice(-6)}`;
  const status = document.getElementById("m-inc-status").value;
  const existing = AppState.incidents.find((i) => i.id === id);
  const inc = {
    id,
    robotId: Number(document.getElementById("m-inc-robot").value),
    severity: document.getElementById("m-inc-sev").value,
    status,
    description: document.getElementById("m-inc-desc").value.trim(),
    resolution: document.getElementById("m-inc-res").value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString(),
    resolvedAt: status === "Resolved" ? existing?.resolvedAt || new Date().toISOString() : null,
  };
  await AccDB.put("incidents", inc);
  bootstrap.Modal.getInstance(document.getElementById("incidentModal")).hide();
  await loadAllData();
  renderAll();
}

function calcMTTR() {
  const resolved = AppState.incidents.filter((i) => i.status === "Resolved" && i.createdAt && i.resolvedAt);
  if (!resolved.length) return 0;
  const totalMin = resolved.reduce((acc, i) => acc + (new Date(i.resolvedAt) - new Date(i.createdAt)) / 60000, 0);
  return Math.max(1, Math.round(totalMin / resolved.length));
}

// ---------------------------------------------------------------------------
// 05 - Performance & SLA
// ---------------------------------------------------------------------------
function renderSLA() {
  const total = AppState.executions.length;
  const success = AppState.executions.filter((e) => e.result === "Success").length;
  const failed = AppState.executions.filter((e) => e.result === "Failed").length;
  const sRate = total ? Math.round((success / total) * 100) : 0;
  const fRate = total ? Math.round((failed / total) * 100) : 0;
  const avgRun = total ? Math.round(AppState.executions.reduce((a, b) => a + (Number(b.duration) || 0), 0) / total) : 0;

  document.getElementById("sla-success-rate").textContent = `${sRate}%`;
  document.getElementById("sla-failure-rate").textContent = `${fRate}%`;
  document.getElementById("sla-mttr").textContent = calcMTTR();
  document.getElementById("sla-avg-runtime").textContent = `${avgRun}s`;
  document.getElementById("sla-availability").textContent = `${sRate}%`;

  const tbody = document.getElementById("sla-tbody");
  tbody.innerHTML = "";
  let compliantCount = 0;

  AppState.robots.forEach((r) => {
    const runs = AppState.executions.filter((e) => Number(e.robotId) === Number(r.id));
    const ok = runs.filter((e) => e.result === "Success").length;
    const rate = runs.length ? Math.round((ok / runs.length) * 100) : 100;
    const avg = runs.length ? Math.round(runs.reduce((a, b) => a + (Number(b.duration) || 0), 0) / runs.length) : 0;
    const compliant = rate >= (r.slaTarget || 98);
    if (compliant) compliantCount++;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(r.name)}</td>
      <td>${runs.length}</td>
      <td>${ok}</td>
      <td>${rate}%</td>
      <td>${r.slaTarget || 98}%</td>
      <td><span class="badge ${compliant ? "text-bg-success" : "text-bg-danger"}">${compliant ? "עומד ביעד" : "חריגה"}</span></td>
      <td>${avg}s</td>
    `;
    tbody.appendChild(tr);
  });

  const compPct = AppState.robots.length ? Math.round((compliantCount / AppState.robots.length) * 100) : 0;
  document.getElementById("sla-compliance").textContent = `${compPct}%`;
}

// ---------------------------------------------------------------------------
// Helpers & Backup
// ---------------------------------------------------------------------------
function getRobotName(robotId) {
  const r = AppState.robots.find((x) => Number(x.id) === Number(robotId));
  return r ? r.name : `Robot #${robotId}`;
}

function populateRobotSelects() {
  const selects = ["exec-filter-robot", "m-exec-robot", "m-inc-robot"];
  selects.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isFilter = id === "exec-filter-robot";
    el.innerHTML = isFilter ? `<option value="">כל הרובוטים</option>` : "";
    AppState.robots.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = r.name;
      el.appendChild(opt);
    });
  });
}

function exportCSV() {
  const headers = ["ExecutionID", "Robot", "StartTime", "EndTime", "Duration", "Result", "ErrorType", "ErrorDetails"];
  const rows = AppState.executions.map((e) => [
    e.id, getRobotName(e.robotId), e.startTime, e.endTime, e.duration, e.result, e.errorType || "", e.errorDetails || "",
  ]);
  const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  downloadFile("executions_export.csv", "\uFEFF" + csv, "text/csv;charset=utf-8;");
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.getElementById("theme-toggle-btn").addEventListener("click", async () => {
    AppState.theme = AppState.theme === "dark" ? "light" : "dark";
    applyTheme(AppState.theme);
    await AccDB.put("settings", { key: "theme", value: AppState.theme });
  });

  document.getElementById("add-robot-btn").addEventListener("click", () => openRobotModal());
  document.getElementById("save-robot-btn").addEventListener("click", saveRobot);
  ["robot-filter-search", "robot-filter-platform", "robot-filter-dept", "robot-filter-status"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderRobots);
  });

  document.getElementById("add-exec-btn").addEventListener("click", () => {
    bootstrap.Modal.getOrCreateInstance(document.getElementById("execModal")).show();
  });
  document.getElementById("save-exec-btn").addEventListener("click", saveExecution);
  document.getElementById("export-csv-btn").addEventListener("click", exportCSV);
  ["exec-filter-search", "exec-filter-robot", "exec-filter-result", "exec-filter-from", "exec-filter-to"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderExecutions);
  });

  document.getElementById("add-incident-btn").addEventListener("click", () => openIncidentModal());
  document.getElementById("save-inc-btn").addEventListener("click", saveIncident);

  document.getElementById("export-json-btn").addEventListener("click", async () => {
    const data = await AccDB.exportAll();
    downloadFile(`acc_backup_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
  });

  document.getElementById("import-json-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    await AccDB.importAll(JSON.parse(text));
    await loadAllData();
    renderAll();
    alert("הנתונים שוחזרו בהצלחה!");
  });

  document.getElementById("clear-all-btn").addEventListener("click", async () => {
    if (!confirm("האם למחוק את כל הנתונים המקומיים?")) return;
    await Promise.all(["robots", "executions", "incidents"].map((s) => AccDB.clearStore(s)));
    await loadAllData();
    renderAll();
  });

  document.getElementById("save-settings-btn").addEventListener("click", async () => {
    const theme = document.getElementById("setting-theme").value;
    const retention = Number(document.getElementById("setting-retention").value) || 180;
    await AccDB.put("settings", { key: "theme", value: theme });
    await AccDB.put("settings", { key: "retentionDays", value: retention });
    AppState.theme = theme;
    applyTheme(theme);
    alert("ההגדרות נשמרו.");
  });
}
