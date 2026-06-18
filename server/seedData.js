const seedWorkOrders = [
  {
    work_order_id: "WO-1042",
    asset_id: "CG-1705",
    asset_type: "HC-130J Hercules",
    qlik_part_id: "H29425",
    issue: "Power system inspection due to elevated predicted failure risk",
    failure_type_predicted: "Power Failure",
    failure_probability: 0.76,
    priority: "High",
    assigned_queue: "Elizabeth City Aviation Maintenance",
    status: "In Progress",
    source: "Qlik Answers",
    recommendation_reason:
      "Predicted power failure risk based on torque and rotational speed pattern.",
    created_at: "2026-06-16T09:15:00-04:00",
    sensor_readings: {
      air_temperature_k: 300,
      process_temperature_k: 309,
      rotational_speed_rpm: 1510,
      torque_nm: 49.2,
      part_wear_min: 188
    },
    key_factors: [
      { factor: "Torque", influence: 0.36 },
      { factor: "Rotational speed", influence: 0.31 },
      { factor: "Part wear", influence: 0.22 }
    ]
  },
  {
    work_order_id: "WO-1043",
    asset_id: "CG-6118",
    asset_type: "MH-65 Dolphin Helicopter",
    qlik_part_id: "H29432",
    issue: "Part wear inspection recommended",
    failure_type_predicted: "Tool Wear Failure",
    failure_probability: 0.68,
    priority: "High",
    assigned_queue: "Clearwater Aviation Maintenance",
    status: "Assigned",
    source: "Qlik Answers",
    recommendation_reason:
      "Part wear approaching risk threshold with elevated model influence.",
    created_at: "2026-06-16T10:05:00-04:00",
    sensor_readings: {
      air_temperature_k: 298,
      process_temperature_k: 307,
      rotational_speed_rpm: 1435,
      torque_nm: 44.8,
      part_wear_min: 203
    },
    key_factors: [
      { factor: "Part wear", influence: 0.45 },
      { factor: "Process temperature", influence: 0.24 },
      { factor: "Torque", influence: 0.18 }
    ]
  },
  {
    work_order_id: "WO-1044",
    asset_id: "CG-2302",
    asset_type: "HC-144 Ocean Sentry",
    qlik_part_id: "H29434",
    issue: "Overstrain diagnostic check",
    failure_type_predicted: "Overstrain Failure",
    failure_probability: 0.59,
    priority: "Medium",
    assigned_queue: "Kodiak Aviation Maintenance",
    status: "New",
    source: "Qlik Answers",
    recommendation_reason:
      "Moderate predicted overstrain risk based on torque and process temperature profile.",
    created_at: "2026-06-16T10:40:00-04:00",
    sensor_readings: {
      air_temperature_k: 297,
      process_temperature_k: 311,
      rotational_speed_rpm: 1392,
      torque_nm: 53.1,
      part_wear_min: 171
    },
    key_factors: [
      { factor: "Torque", influence: 0.39 },
      { factor: "Process temperature", influence: 0.29 },
      { factor: "Air temperature", influence: 0.16 }
    ]
  },
  {
    work_order_id: "WO-1045",
    asset_id: "CG-6219",
    asset_type: "MH-60 Jayhawk Helicopter",
    qlik_part_id: "H29441",
    issue: "Random failure probability exceeds review threshold",
    failure_type_predicted: "Random Failures",
    failure_probability: 0.43,
    priority: "Low",
    assigned_queue: "Clearwater Aviation Maintenance",
    status: "Complete",
    source: "Qlik Answers",
    recommendation_reason:
      "Low-confidence random failure signal logged for trend monitoring.",
    created_at: "2026-06-16T11:20:00-04:00",
    sensor_readings: {
      air_temperature_k: 299,
      process_temperature_k: 305,
      rotational_speed_rpm: 1488,
      torque_nm: 41.6,
      part_wear_min: 132
    },
    key_factors: [
      { factor: "Rotational speed", influence: 0.28 },
      { factor: "Air temperature", influence: 0.21 },
      { factor: "Part wear", influence: 0.14 }
    ]
  },
  {
    work_order_id: "WO-1046",
    asset_id: "CG-6042",
    asset_type: "MH-60 Jayhawk Helicopter",
    qlik_part_id: "H29424",
    issue: "Heat dissipation risk flagged for review",
    failure_type_predicted: "Heat Dissipation Failure",
    failure_probability: 0.82,
    priority: "High",
    assigned_queue: "Norfolk Aviation Maintenance",
    status: "Assigned",
    source: "Qlik Answers",
    recommendation_reason:
      "Thermal and torque patterns indicate rising heat dissipation risk.",
    created_at: "2026-06-16T12:05:00-04:00",
    sensor_readings: {
      air_temperature_k: 302,
      process_temperature_k: 313,
      rotational_speed_rpm: 1442,
      torque_nm: 51.9,
      part_wear_min: 196
    },
    key_factors: [
      { factor: "Air temperature", influence: 0.38 },
      { factor: "Torque", influence: 0.32 },
      { factor: "Part wear", influence: 0.21 }
    ]
  }
];

const assetAliases = {
  H29424: { asset_id: "CG-6042", asset_type: "MH-60 Jayhawk Helicopter" },
  H29425: { asset_id: "CG-1705", asset_type: "HC-130J Hercules" },
  H29432: { asset_id: "CG-6118", asset_type: "MH-65 Dolphin Helicopter" },
  H29434: { asset_id: "CG-2302", asset_type: "HC-144 Ocean Sentry" },
  H29441: { asset_id: "CG-6219", asset_type: "MH-60 Jayhawk Helicopter" }
};

module.exports = { assetAliases, seedWorkOrders };
