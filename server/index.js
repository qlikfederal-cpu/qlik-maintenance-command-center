const http = require("http");
const path = require("path");
const fs = require("fs/promises");
const { URL } = require("url");
const {
  getWorkOrders,
  saveWorkOrders,
  resetWorkOrders
} = require("./dataStore");
const { assetAliases } = require("./seedData");

const appName = "Predictive Maintenance Command Center";
const port = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, "..", "public");

const allowedStatuses = ["New", "Assigned", "In Progress", "Complete"];
const allowedPriorities = ["Critical", "High", "Medium", "Low"];
const queueByFailureType = {
  "Heat Dissipation Failure": "Norfolk Aviation Maintenance",
  "Power Failure": "Elizabeth City Aviation Maintenance",
  "Overstrain Failure": "Clearwater Aviation Maintenance",
  "Tool Wear Failure": "Kodiak Aviation Maintenance"
};

const issueByFailureType = {
  "Heat Dissipation Failure": "Predicted heat dissipation failure requiring inspection",
  "Power Failure": "Predicted power system degradation requiring maintenance review",
  "Overstrain Failure": "Predicted overstrain condition requiring diagnostic inspection",
  "Tool Wear Failure": "Predicted component wear exceeding maintenance threshold",
  "Random Failures": "Predicted random failure risk requiring maintenance review"
};

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function authRequired() {
  return String(process.env.REQUIRE_API_KEY || "false").toLowerCase() === "true";
}

function checkAuth(req) {
  if (!authRequired()) return true;
  const expected = process.env.DEMO_API_KEY || "demo-maintenance-key";
  return req.headers.authorization === `Bearer ${expected}`;
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (!body.trim()) return {};
  return JSON.parse(body);
}

function sortNewestFirst(workOrders) {
  return [...workOrders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

function derivePriority(probability) {
  if (probability >= 0.85) return "Critical";
  if (probability >= 0.65) return "High";
  if (probability >= 0.45) return "Medium";
  return "Low";
}

function deriveQueue(failureType) {
  return queueByFailureType[failureType] || "Maintenance Review Queue";
}

function deriveIssue(failureType) {
  return issueByFailureType[failureType] || `Predicted ${failureType || "maintenance"} risk requiring review`;
}

function fallbackAssetForPartId(partId) {
  const assets = Object.values(assetAliases);
  if (!assets.length) return { asset_id: partId, asset_type: "Maintenance Asset" };
  const text = String(partId || "");
  const hash = [...text].reduce((total, char) => total + char.charCodeAt(0), 0);
  return assets[hash % assets.length];
}

function nextWorkOrderId(workOrders) {
  const max = workOrders.reduce((highest, item) => {
    const match = String(item.work_order_id || "").match(/WO-(\d+)/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 1041);
  return `WO-${max + 1}`;
}

function valueFrom(payload, keys) {
  for (const key of keys) {
    if (payload[key] !== undefined && payload[key] !== null && payload[key] !== "") {
      return payload[key];
    }
  }
  return undefined;
}

function numberOrUndefined(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const normalized = Number(String(value).replace("%", "").trim());
  return Number.isFinite(normalized) ? normalized : undefined;
}

function probabilityOrUndefined(value) {
  const normalized = numberOrUndefined(value);
  if (normalized === undefined) return undefined;
  return normalized > 1 ? normalized / 100 : normalized;
}

function normalizeSensorReadings(input = {}) {
  const source = {
    ...input,
    air_temperature_k: valueFrom(input, ["air_temperature_k", "Air temperature (K)"]),
    process_temperature_k: valueFrom(input, ["process_temperature_k", "Process temperature (K)"]),
    rotational_speed_rpm: valueFrom(input, ["rotational_speed_rpm", "Rotational speed (rpm)"]),
    torque_nm: valueFrom(input, ["torque_nm", "Torque (Nm)"]),
    part_wear_min: valueFrom(input, ["part_wear_min", "Part Wear"])
  };
  const normalized = {};
  for (const key of [
    "air_temperature_k",
    "process_temperature_k",
    "rotational_speed_rpm",
    "torque_nm",
    "part_wear_min"
  ]) {
    const value = numberOrUndefined(source[key]);
    if (value !== undefined) normalized[key] = value;
  }
  return Object.keys(normalized).length ? normalized : undefined;
}

function normalizeKeyFactors(input) {
  if (!Array.isArray(input)) return undefined;
  const factors = input
    .map((item) => ({
      factor: String(item.factor || "").trim(),
      influence: numberOrUndefined(item.influence)
    }))
    .filter((item) => item.factor && item.influence !== undefined);
  return factors.length ? factors : undefined;
}

function normalizeFlatKeyFactors(payload) {
  const factors = [
    { factor: "Air temperature", influence: payload.k_air_temp_influence },
    { factor: "Process temperature", influence: payload.k_process_temp_influence },
    { factor: "Rotational speed", influence: payload.k_rotational_speed_influence },
    { factor: "Torque", influence: payload.k_torque_influence },
    { factor: "Part wear", influence: payload.k_tool_wear_influence }
  ]
    .map((item) => ({ factor: item.factor, influence: numberOrUndefined(item.influence) }))
    .filter((item) => item.influence !== undefined)
    .sort((a, b) => Math.abs(b.influence) - Math.abs(a.influence));
  return factors.length ? factors : undefined;
}

function generateRecommendationReason(workOrder) {
  const probability = Math.round(workOrder.failure_probability * 100);
  const factors = (workOrder.key_factors || [])
    .slice(0, 3)
    .map((item) => item.factor.toLowerCase());
  if (factors.length) {
    return `${workOrder.priority} priority work order generated from Qlik predictive maintenance output for ${workOrder.failure_type_predicted} at ${probability}% failure probability. Top contributing factors: ${factors.join(", ")}.`;
  }
  return `${workOrder.priority} priority work order generated from Qlik Part ID ${workOrder.qlik_part_id} with a ${probability}% model prediction for ${workOrder.failure_type_predicted}. Sensor readings were attached for maintenance review.`;
}

function normalizeWorkOrderPayload(payload, workOrders) {
  const qlikPartId = valueFrom(payload, ["qlik_part_id", "Part ID", "part_id"]);
  const equipmentType = valueFrom(payload, ["equipment_type", "Type"]);
  const alias = qlikPartId ? assetAliases[qlikPartId] : undefined;
  const fallbackAsset = qlikPartId ? fallbackAssetForPartId(qlikPartId) : undefined;
  const failureProbability = probabilityOrUndefined(
    valueFrom(payload, ["failure_probability", "Model Prediction"])
  );
  const failureType = valueFrom(payload, [
    "predicted_failure_type",
    "failure_type_predicted",
    "Failure Type"
  ]);
  const priority = allowedPriorities.includes(payload.priority)
    ? payload.priority
    : derivePriority(failureProbability ?? 0);
  const keyFactors = normalizeKeyFactors(payload.key_factors) || normalizeFlatKeyFactors(payload);
  const sensorReadings =
    normalizeSensorReadings(payload.sensor_readings) || normalizeSensorReadings(payload);

  const workOrder = {
    work_order_id: nextWorkOrderId(workOrders),
    asset_id: payload.asset_id || alias?.asset_id || fallbackAsset?.asset_id || qlikPartId,
    asset_type: payload.asset_type || alias?.asset_type || fallbackAsset?.asset_type || "Maintenance Asset",
    qlik_part_id: qlikPartId || undefined,
    equipment_type: equipmentType || undefined,
    issue: payload.issue || deriveIssue(failureType),
    failure_type_predicted: failureType,
    failure_probability: failureProbability,
    priority,
    assigned_queue: payload.assigned_queue || deriveQueue(failureType),
    status: "New",
    source: payload.source || "Qlik Answers",
    recommendation_reason: payload.recommendation_reason || undefined,
    created_at: new Date().toISOString(),
    sensor_readings: sensorReadings,
    key_factors: keyFactors
  };
  workOrder.recommendation_reason =
    workOrder.recommendation_reason || generateRecommendationReason(workOrder);
  return workOrder;
}

function validateWorkOrder(workOrder) {
  const requiredFields = [
    "qlik_part_id",
    "asset_id",
    "asset_type",
    "issue",
    "failure_type_predicted",
    "failure_probability"
  ];
  const missing = requiredFields.filter((field) => {
    const value = workOrder[field];
    return value === undefined || value === null || value === "";
  });
  if (missing.length) return `Missing required field(s): ${missing.join(", ")}`;
  if (!Number.isFinite(workOrder.failure_probability)) {
    return "failure_probability must be a number.";
  }
  if (workOrder.failure_probability < 0 || workOrder.failure_probability > 1) {
    return "failure_probability must be between 0 and 1.";
  }
  return null;
}

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    });
    res.end();
    return;
  }

  if (["POST", "PATCH"].includes(req.method) && !checkAuth(req)) {
    json(res, 401, { error: "Unauthorized. Provide Authorization: Bearer <token>." });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    json(res, 200, { status: "ok", app: appName });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/workorders") {
    const workOrders = await getWorkOrders();
    json(res, 200, { workorders: sortNewestFirst(workOrders) });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/workorders") {
    try {
      const payload = await readJson(req);
      const workOrders = await getWorkOrders();
      const workOrder = normalizeWorkOrderPayload(payload, workOrders);
      const error = validateWorkOrder(workOrder);
      if (error) {
        json(res, 400, { error });
        return;
      }
      const updated = [workOrder, ...workOrders];
      await saveWorkOrders(updated);
      json(res, 201, {
        work_order_id: workOrder.work_order_id,
        status: workOrder.status,
        message: `Work order ${workOrder.work_order_id} created and added to the ${workOrder.assigned_queue} queue.`,
        work_order: workOrder
      });
    } catch (error) {
      json(res, 400, { error: "Invalid JSON payload.", detail: error.message });
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/reset") {
    const workOrders = await resetWorkOrders();
    json(res, 200, {
      message: "Demo data reset.",
      workorders: sortNewestFirst(workOrders)
    });
    return;
  }

  const detailMatch = url.pathname.match(/^\/api\/workorders\/([^/]+)$/);
  if (detailMatch && req.method === "GET") {
    const workOrders = await getWorkOrders();
    const workOrder = workOrders.find((item) => item.work_order_id === detailMatch[1]);
    if (!workOrder) {
      json(res, 404, { error: "Work order not found." });
      return;
    }
    json(res, 200, { work_order: workOrder });
    return;
  }

  const statusMatch = url.pathname.match(/^\/api\/workorders\/([^/]+)\/status$/);
  if (statusMatch && req.method === "PATCH") {
    try {
      const payload = await readJson(req);
      if (!allowedStatuses.includes(payload.status)) {
        json(res, 400, {
          error: `Invalid status. Use one of: ${allowedStatuses.join(", ")}.`
        });
        return;
      }
      const workOrders = await getWorkOrders();
      const index = workOrders.findIndex((item) => item.work_order_id === statusMatch[1]);
      if (index === -1) {
        json(res, 404, { error: "Work order not found." });
        return;
      }
      workOrders[index] = { ...workOrders[index], status: payload.status };
      await saveWorkOrders(workOrders);
      json(res, 200, {
        work_order_id: workOrders[index].work_order_id,
        status: workOrders[index].status,
        message: `Work order ${workOrders[index].work_order_id} status updated to ${workOrders[index].status}.`,
        work_order: workOrders[index]
      });
    } catch (error) {
      json(res, 400, { error: "Invalid JSON payload.", detail: error.message });
    }
    return;
  }

  json(res, 404, { error: "API route not found." });
}

function contentType(filePath) {
  const ext = path.extname(filePath);
  return (
    {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml"
    }[ext] || "application/octet-stream"
  );
}

async function serveStatic(req, res, url) {
  let filePath = path.join(publicDir, url.pathname === "/" ? "index.html" : url.pathname);
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const data = await fs.readFile(normalized);
    res.writeHead(200, {
      "Content-Type": contentType(normalized),
      "Cache-Control": normalized.endsWith("index.html") ? "no-store" : "public, max-age=300"
    });
    res.end(data);
  } catch {
    const html = await fs.readFile(path.join(publicDir, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    json(res, 500, { error: "Server error.", detail: error.message });
  }
});

server.listen(port, () => {
  console.log(`${appName} running on http://localhost:${port}`);
});
