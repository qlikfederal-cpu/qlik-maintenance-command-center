const fs = require("fs/promises");
const path = require("path");
const { seedWorkOrders } = require("./seedData");

const dataDir = path.join(__dirname, "..", "data");
const dataFile = path.join(dataDir, "workorders.json");

async function ensureDataFile() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(dataFile);
  } catch {
    await saveWorkOrders(seedWorkOrders);
  }
}

async function getWorkOrders() {
  await ensureDataFile();
  const raw = await fs.readFile(dataFile, "utf8");
  return JSON.parse(raw);
}

async function saveWorkOrders(workOrders) {
  await fs.mkdir(dataDir, { recursive: true });
  const tempFile = `${dataFile}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(workOrders, null, 2));
  await fs.rename(tempFile, dataFile);
}

async function resetWorkOrders() {
  await saveWorkOrders(seedWorkOrders);
  return seedWorkOrders;
}

module.exports = {
  dataFile,
  getWorkOrders,
  saveWorkOrders,
  resetWorkOrders
};
