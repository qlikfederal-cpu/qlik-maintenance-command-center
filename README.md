# Predictive Maintenance Command Center

A lightweight demo web app that makes the Qlik Answers to Qlik Automate handoff visible:

```text
Question -> Insight -> Recommendation -> Approved Action -> Work Order Created
```

The app shows a live maintenance work order queue. When Qlik Automate calls `POST /api/workorders` with native Qlik predictive maintenance fields, the app transforms those fields into an operational work order, saves it to JSON storage, and shows it at the top of the queue during the next polling refresh.

## Demo Story

1. A user asks Qlik Answers which assets are at highest maintenance risk.
2. Qlik Answers identifies an at-risk mission asset and recommends action.
3. The user asks Qlik Answers to create a maintenance work order.
4. Qlik Answers invokes a Qlik Automate automation.
5. Qlik Automate posts the visible `Part_Details` columns: `Part ID`, `Type`, sensor readings, `Failure Type`, and `Model Prediction`.
6. The app derives the asset alias, work order issue, queue, priority, and recommendation reason.
7. The queue updates live and highlights the new work order from `Qlik Answers`.

## Architecture

- Backend: Node.js HTTP server
- Frontend: static HTML, CSS, and JavaScript
- Live updates: polling `GET /api/workorders` every 3 seconds
- Storage: `data/workorders.json`
- Hosting: one Render free tier web service

Polling was chosen over WebSockets for demo reliability. It avoids socket reconnect issues after Render free tier sleep and still makes the new work order appear without a manual refresh.

## Local Setup

Requirements:

- Node.js 18 or newer

Run locally:

```bash
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

For a production-like local run:

```bash
npm start
```

## API Endpoints

### Health Check

```http
GET /api/health
```

### List Work Orders

```http
GET /api/workorders
```

Returns work orders newest first.

### Create Work Order

```http
POST /api/workorders
Content-Type: application/json
```

Preferred Qlik table fields:

- `Part ID`
- `Type`
- `Air temperature (K)`
- `Process temperature (K)`
- `Rotational speed (rpm)`
- `Torque (Nm)`
- `Part Wear`
- `Failure Type`
- `Model Prediction`

Minimum required fields:

- `Part ID`
- `Failure Type`
- `Model Prediction`

The app derives `asset_id`, `asset_type`, `issue`, `priority`, `assigned_queue`, and `recommendation_reason`.

The API also accepts cleaner equivalents such as `qlik_part_id`, `equipment_type`, `failure_probability`, and `predicted_failure_type`, but Qlik Automate can send the exact Qlik column labels above.

### Get Work Order Detail

```http
GET /api/workorders/:id
```

### Update Status

```http
PATCH /api/workorders/:id/status
Content-Type: application/json
```

Allowed statuses:

- `New`
- `Assigned`
- `In Progress`
- `Complete`

### Reset Demo Data

```http
POST /api/reset
```

Resets `data/workorders.json` to the seeded work orders.

## Optional API Key

By default, the API is open for demo ease:

```text
REQUIRE_API_KEY=false
DEMO_API_KEY=demo-maintenance-key
```

To require a simple bearer token, set:

```text
REQUIRE_API_KEY=true
```

Then include:

```http
Authorization: Bearer demo-maintenance-key
```

## Test With Curl

Health check:

```bash
curl http://localhost:3000/api/health
```

Create a work order:

```bash
curl -X POST http://localhost:3000/api/workorders \
  -H "Content-Type: application/json" \
  -d '{
    "Part ID": "H33979",
    "Type": "H",
    "Air temperature (K)": 302.7,
    "Process temperature (K)": 310.8,
    "Rotational speed (rpm)": 1275,
    "Torque (Nm)": 55.0,
    "Part Wear": 25,
    "Failure Type": "Heat Dissipation Failure",
    "Model Prediction": "86.0%"
  }'
```

Reset data:

```bash
curl -X POST http://localhost:3000/api/reset
```

If API key mode is enabled:

```bash
curl -X POST http://localhost:3000/api/workorders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer demo-maintenance-key" \
  -d '{"Part ID":"H33979","Failure Type":"Heat Dissipation Failure","Model Prediction":"86.0%"}'
```

## Render Deployment

Option 1: Blueprint deployment

1. Push this repository to GitHub.
2. In Render, choose **New +** -> **Blueprint**.
3. Select the repository.
4. Render will read `render.yaml`.
5. Deploy the web service.

Option 2: Manual web service

1. Push this repository to GitHub.
2. In Render, choose **New +** -> **Web Service**.
3. Select the repository.
4. Use these settings:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
   - Plan: Free
5. Add environment variables:
   - `REQUIRE_API_KEY=false`
   - `DEMO_API_KEY=demo-maintenance-key`

Render free tier services may sleep after inactivity. Open the app once before a live demo so the first request does not appear slow.

## Qlik Automate Connection Overview

Configure Qlik Automate to call:

```text
https://YOUR-RENDER-APP.onrender.com/api/workorders
```

Use:

- Method: `POST`
- Header: `Content-Type: application/json`
- Optional header: `Authorization: Bearer demo-maintenance-key`
- Body: the Qlik-native payload described in [docs/sample-payloads.md](docs/sample-payloads.md)

Return the API response `message` field to Qlik Answers.

Full setup instructions are in [docs/qlik-automate-setup.md](docs/qlik-automate-setup.md).

## Demo Reset

Before a demo, click **Reset Data** in the corner of the app or call:

```bash
curl -X POST https://YOUR-RENDER-APP.onrender.com/api/reset
```

The queue returns to seeded work orders `WO-1042` through `WO-1046`, so the next created work order is `WO-1047`.

## Troubleshooting

- If the first request is slow on Render, the free tier service is probably waking from sleep.
- If Qlik Automate receives `Unauthorized`, either set `REQUIRE_API_KEY=false` or include the bearer token header.
- If a created work order does not appear instantly, wait up to 3 seconds for the polling refresh.
- If the app needs a clean demo state, use the reset button or `POST /api/reset`.
