const app = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");

const API_ENDPOINT = "/api/workorders";
const POLL_MS = 3000;
const SAMPLE_PAYLOAD = {
  "Part ID": "H33979",
  Type: "H",
  "Air temperature (K)": 302.7,
  "Process temperature (K)": 310.8,
  "Rotational speed (rpm)": 1275,
  "Torque (Nm)": 55.0,
  "Part Wear": 25,
  "Failure Type": "Heat Dissipation Failure",
  "Model Prediction": "86.0%"
};

let pollTimer;
let seenIds = new Set();
let initializedQueue = false;
let highlightedIds = new Set();

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatProbability(value) {
  return `${Math.round(Number(value || 0) * 100)}%`;
}

function formatTimestamp(value) {
  if (!value) return "Unknown";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function badge(label, type, extra = "") {
  return `<span class="badge badge-${type} ${extra}">${escapeHtml(label)}</span>`;
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastRegion.appendChild(toast);
  window.setTimeout(() => toast.remove(), 5200);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

function shell(content) {
  return `
    <header class="app-header">
      <div>
        <div class="eyebrow">Federal maintenance operations demo</div>
        <h1>Qlik Predictive Maintenance Command Center</h1>
        <p>Live maintenance work orders created from Qlik Answers</p>
      </div>
      <div class="live-cluster">
        <span class="live-dot"></span>
        <span>Live</span>
      </div>
    </header>
    ${content}
  `;
}

function metricCards(workorders) {
  const openCount = workorders.filter((wo) => wo.status !== "Complete").length;
  const criticalCount = workorders.filter((wo) => wo.priority === "Critical").length;
  const qlikCount = workorders.filter((wo) => wo.source === "Qlik Answers").length;
  const inProgressCount = workorders.filter((wo) => wo.status === "In Progress").length;

  return `
    <section class="metrics" aria-label="Queue metrics">
      <div class="metric">
        <span>Open Work Orders</span>
        <strong>${openCount}</strong>
      </div>
      <div class="metric">
        <span>Critical</span>
        <strong>${criticalCount}</strong>
      </div>
      <div class="metric">
        <span>From Qlik Answers</span>
        <strong>${qlikCount}</strong>
      </div>
      <div class="metric">
        <span>In Progress</span>
        <strong>${inProgressCount}</strong>
      </div>
    </section>
  `;
}

function renderWorkOrderRows(workorders) {
  return workorders
    .map((wo) => {
      const highlighted = highlightedIds.has(wo.work_order_id) ? "is-new" : "";
      return `
        <tr class="${highlighted}" data-href="/workorders/${encodeURIComponent(wo.work_order_id)}">
          <td class="mono strong">${escapeHtml(wo.work_order_id)}</td>
          <td>
            <div class="asset-id">${escapeHtml(wo.asset_id)}</div>
            <div class="muted">${escapeHtml(wo.asset_type)}</div>
          </td>
          <td class="issue-cell">${escapeHtml(wo.issue)}</td>
          <td>${escapeHtml(wo.failure_type_predicted)}</td>
          <td>
            <div class="probability">
              <span>${formatProbability(wo.failure_probability)}</span>
              <div class="probability-track">
                <div style="width:${Math.round(Number(wo.failure_probability || 0) * 100)}%"></div>
              </div>
            </div>
          </td>
          <td>${badge(wo.priority, `priority-${wo.priority.toLowerCase()}`)}</td>
          <td>${escapeHtml(wo.assigned_queue)}</td>
          <td>${badge(wo.status, `status-${wo.status.toLowerCase().replaceAll(" ", "-")}`)}</td>
          <td>${formatTimestamp(wo.created_at)}</td>
          <td>${badge(wo.source || "Qlik Answers", "source", "source-badge")}</td>
        </tr>
      `;
    })
    .join("");
}

function queueTemplate(workorders, lastUpdated) {
  return shell(`
    <main>
      ${metricCards(workorders)}
      <section class="toolbar">
        <div>
          <div class="api-label">Qlik Automate target</div>
          <code>POST ${API_ENDPOINT}</code>
        </div>
        <div class="toolbar-actions">
          <button class="button secondary" id="copy-endpoint">Copy Endpoint</button>
          <button class="button secondary" id="reset-demo">Reset Demo Data</button>
          <button class="button primary" id="create-sample">Create Sample Work Order</button>
        </div>
      </section>
      <section class="queue-section">
        <div class="section-title">
          <div>
            <h2>Maintenance Work Order Queue</h2>
            <p>Newest work orders appear at the top. The queue checks for new Qlik-created actions every 3 seconds.</p>
          </div>
          <span class="last-updated">Last updated ${escapeHtml(lastUpdated)}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>WO #</th>
                <th>Asset</th>
                <th>Issue</th>
                <th>Failure Type</th>
                <th>Probability</th>
                <th>Priority</th>
                <th>Assigned Queue</th>
                <th>Status</th>
                <th>Created</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              ${renderWorkOrderRows(workorders)}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  `);
}

async function loadQueueData({ quiet = false } = {}) {
  const data = await request("/api/workorders");
  const workorders = data.workorders || [];

  const currentIds = new Set(workorders.map((wo) => wo.work_order_id));
  if (initializedQueue) {
    for (const id of currentIds) {
      if (!seenIds.has(id)) {
        highlightedIds.add(id);
        const wo = workorders.find((item) => item.work_order_id === id);
        if (!quiet && wo) {
          showToast(`${wo.work_order_id} created from ${wo.source || "Qlik Answers"}`);
        }
        window.setTimeout(() => {
          highlightedIds.delete(id);
          if (location.pathname === "/") renderQueue();
        }, 6500);
      }
    }
  }

  seenIds = currentIds;
  initializedQueue = true;
  app.innerHTML = queueTemplate(workorders, new Date().toLocaleTimeString());
  wireQueueActions();
}

function wireQueueActions() {
  document.querySelector("#create-sample")?.addEventListener("click", async () => {
    const button = document.querySelector("#create-sample");
    button.disabled = true;
    button.textContent = "Creating...";
    try {
      const data = await request("/api/workorders", {
        method: "POST",
        body: JSON.stringify(SAMPLE_PAYLOAD)
      });
      highlightedIds.add(data.work_order_id);
      showToast(data.message);
      await loadQueueData({ quiet: true });
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Create Sample Work Order";
    }
  });

  document.querySelector("#reset-demo")?.addEventListener("click", async () => {
    const button = document.querySelector("#reset-demo");
    button.disabled = true;
    button.textContent = "Resetting...";
    try {
      const data = await request("/api/reset", { method: "POST", body: "{}" });
      initializedQueue = false;
      seenIds = new Set();
      highlightedIds = new Set();
      showToast(data.message);
      await loadQueueData({ quiet: true });
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Reset Demo Data";
    }
  });

  document.querySelector("#copy-endpoint")?.addEventListener("click", async () => {
    const endpoint = `${location.origin}${API_ENDPOINT}`;
    await navigator.clipboard.writeText(endpoint).catch(() => {});
    showToast(`Copied ${endpoint}`);
  });

  document.querySelectorAll("tr[data-href]").forEach((row) => {
    row.addEventListener("click", () => navigate(row.dataset.href));
  });
}

function renderQueue() {
  clearInterval(pollTimer);
  loadQueueData().catch((error) => {
    app.innerHTML = shell(`<main><div class="empty-state">${escapeHtml(error.message)}</div></main>`);
  });
  pollTimer = window.setInterval(() => {
    if (location.pathname === "/") loadQueueData().catch((error) => showToast(error.message));
  }, POLL_MS);
}

function detailTemplate(wo) {
  const readings = wo.sensor_readings || {};
  const factors = wo.key_factors || [];
  return shell(`
    <main>
      <div class="detail-nav">
        <button class="button secondary" id="back-to-queue">Back to Queue</button>
      </div>
      <section class="detail-grid">
        <article class="panel summary-panel">
          <div class="panel-heading">
            <span class="mono">${escapeHtml(wo.work_order_id)}</span>
            ${badge(wo.source || "Qlik Answers", "source", "source-badge")}
          </div>
          <h2>${escapeHtml(wo.asset_id)} - ${escapeHtml(wo.asset_type)}</h2>
          <div class="summary-list">
            <span>Qlik Part ID</span><strong class="mono">${escapeHtml(wo.qlik_part_id || "Not provided")}</strong>
            <span>Equipment Type</span><strong>${escapeHtml(wo.equipment_type || "Not provided")}</strong>
            <span>Priority</span><strong>${badge(wo.priority, `priority-${wo.priority.toLowerCase()}`)}</strong>
            <span>Status</span><strong>${badge(wo.status, `status-${wo.status.toLowerCase().replaceAll(" ", "-")}`)}</strong>
            <span>Assigned Queue</span><strong>${escapeHtml(wo.assigned_queue)}</strong>
            <span>Created</span><strong>${formatTimestamp(wo.created_at)}</strong>
          </div>
        </article>
        <article class="panel">
          <h2>Predicted Failure</h2>
          <div class="failure-callout">
            <span>${escapeHtml(wo.failure_type_predicted)}</span>
            <strong>${formatProbability(wo.failure_probability)}</strong>
          </div>
          <p>${escapeHtml(wo.issue)}</p>
        </article>
        <article class="panel wide">
          <h2>Recommendation Reason</h2>
          <p>${escapeHtml(wo.recommendation_reason || "No recommendation reason was provided.")}</p>
        </article>
        <article class="panel">
          <h2>Sensor Readings</h2>
          <div class="sensor-grid">
            ${sensorItem("Air temperature", readings.air_temperature_k, "K")}
            ${sensorItem("Process temperature", readings.process_temperature_k, "K")}
            ${sensorItem("Rotational speed", readings.rotational_speed_rpm, "rpm")}
            ${sensorItem("Torque", readings.torque_nm, "Nm")}
            ${sensorItem("Part wear", readings.part_wear_min, "min")}
          </div>
        </article>
        ${
          factors.length
            ? `<article class="panel">
                <h2>Key Factors</h2>
                <div class="factor-list">${factors.map((item) => factorItem(item.factor, item.influence)).join("")}</div>
              </article>`
            : `<article class="panel">
                <h2>Qlik Inputs</h2>
                <p class="muted">This work order was generated from Part ID, Type, sensor values, Failure Type, and Model Prediction.</p>
              </article>`
        }
        <article class="panel wide">
          <h2>Status Controls</h2>
          <div class="status-controls">
            ${["New", "Assigned", "In Progress", "Complete"]
              .map(
                (status) =>
                  `<button class="button status-button ${status === wo.status ? "is-active" : ""}" data-status="${status}">${status}</button>`
              )
              .join("")}
          </div>
        </article>
      </section>
    </main>
  `);
}

function sensorItem(label, value, unit) {
  return `
    <div class="sensor">
      <span>${escapeHtml(label)}</span>
      <strong>${value === undefined ? "N/A" : `${escapeHtml(value)} ${unit}`}</strong>
    </div>
  `;
}

function factorItem(label, influence) {
  const pct = Math.round(Number(influence || 0) * 100);
  return `
    <div class="factor">
      <div>
        <span>${escapeHtml(label)}</span>
        <strong>${pct}%</strong>
      </div>
      <div class="factor-track"><div style="width:${pct}%"></div></div>
    </div>
  `;
}

async function renderDetail(id) {
  clearInterval(pollTimer);
  try {
    const data = await request(`/api/workorders/${encodeURIComponent(id)}`);
    const wo = data.work_order;
    app.innerHTML = detailTemplate(wo);
    document.querySelector("#back-to-queue")?.addEventListener("click", () => navigate("/"));
    document.querySelectorAll("[data-status]").forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          const data = await request(`/api/workorders/${encodeURIComponent(id)}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: button.dataset.status })
          });
          showToast(data.message);
          renderDetail(id);
        } catch (error) {
          showToast(error.message);
        }
      });
    });
  } catch (error) {
    app.innerHTML = shell(`
      <main>
        <div class="empty-state">
          <h2>Work order not found</h2>
          <p>${escapeHtml(error.message)}</p>
          <button class="button secondary" id="back-to-queue">Back to Queue</button>
        </div>
      </main>
    `);
    document.querySelector("#back-to-queue")?.addEventListener("click", () => navigate("/"));
  }
}

function navigate(path) {
  history.pushState({}, "", path);
  route();
}

function route() {
  const detailMatch = location.pathname.match(/^\/workorders\/([^/]+)$/);
  if (detailMatch) {
    renderDetail(decodeURIComponent(detailMatch[1]));
    return;
  }
  renderQueue();
}

window.addEventListener("popstate", route);
route();
