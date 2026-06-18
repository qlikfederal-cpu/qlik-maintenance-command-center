# Sample Payloads

## Preferred Payload

This payload matches the visible Qlik `Part_Details` table columns.

```json
{
  "Part ID": "H33979",
  "Type": "H",
  "Air temperature (K)": 302.7,
  "Process temperature (K)": 310.8,
  "Rotational speed (rpm)": 1275,
  "Torque (Nm)": 55.0,
  "Part Wear": 25,
  "Failure Type": "Heat Dissipation Failure",
  "Model Prediction": "86.0%"
}
```

The web app derives the work order fields:

- `work_order_id`
- `asset_id`
- `asset_type`
- `issue`
- `priority`
- `assigned_queue`
- `status`
- `source`
- `recommendation_reason`

## Curl: Local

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

## Curl: Render

Replace `YOUR-RENDER-APP` with the deployed Render service name.

```bash
curl -X POST https://YOUR-RENDER-APP.onrender.com/api/workorders \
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

## Expected API Response

```json
{
  "work_order_id": "WO-1047",
  "status": "New",
  "message": "Work order WO-1047 created and added to the Norfolk Aviation Maintenance queue.",
  "work_order": {
    "work_order_id": "WO-1047",
    "asset_id": "CG-2302",
    "asset_type": "HC-144 Ocean Sentry",
    "qlik_part_id": "H33979",
    "equipment_type": "H",
    "issue": "Predicted heat dissipation failure requiring inspection",
    "failure_type_predicted": "Heat Dissipation Failure",
    "failure_probability": 0.86,
    "priority": "Critical",
    "assigned_queue": "Norfolk Aviation Maintenance",
    "status": "New",
    "source": "Qlik Answers",
    "recommendation_reason": "Critical priority work order generated from Qlik Part ID H33979 with a 86% model prediction for Heat Dissipation Failure. Sensor readings were attached for maintenance review.",
    "created_at": "2026-06-18T14:22:00.000Z"
  }
}
```

## API-Friendly Equivalent

The API also accepts this equivalent payload if you prefer cleaner input names in Qlik Automate:

```json
{
  "qlik_part_id": "H33979",
  "equipment_type": "H",
  "air_temperature_k": 302.7,
  "process_temperature_k": 310.8,
  "rotational_speed_rpm": 1275,
  "torque_nm": 55.0,
  "part_wear_min": 25,
  "predicted_failure_type": "Heat Dissipation Failure",
  "failure_probability": 0.86
}
```

## Reset Data

```bash
curl -X POST http://localhost:3000/api/reset
```
