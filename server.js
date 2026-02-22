/**
 * Smart Home Sensor Dashboard — NoSQL Backend
 * Uses NeDB (MongoDB-like document store) for sensor readings.
 * Simulates multiple sensors and exposes REST API + aggregates.
 */

import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import Datastore from "nedb-promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const app = express();
const PORT = process.env.PORT || 3782;

// --- NeDB document stores (one collection = one datastore) ---
const readingsDb = new Datastore({
  filename: path.join(__dirname, "data", "readings.db"),
  autoload: true,
});

const alertsDb = new Datastore({
  filename: path.join(__dirname, "data", "alerts.db"),
  autoload: true,
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// --- Sensor definitions (flexible schema: each reading is a document) ---
const SENSORS = [
  { id: "temp-living", name: "Living Room", type: "temperature", unit: "°C", min: 18, max: 28 },
  { id: "temp-bedroom", name: "Bedroom", type: "temperature", unit: "°C", min: 16, max: 24 },
  { id: "humidity", name: "Humidity Sensor", type: "humidity", unit: "%", min: 30, max: 70 },
  { id: "motion", name: "Motion Detector", type: "motion", unit: "", min: 0, max: 1 },
  { id: "co2", name: "CO₂", type: "co2", unit: "ppm", min: 400, max: 1200 },
  { id: "light", name: "Ambient Light", type: "light", unit: "lux", min: 0, max: 1000 },
];

function randomIn(min, max) {
  return min + Math.random() * (max - min);
}

/** Insert one reading document. No fixed schema — we add fields as needed. */
async function emitReading(sensor) {
  const value =
    sensor.type === "motion"
      ? Math.random() > 0.7 ? 1 : 0
      : randomIn(sensor.min, sensor.max);
  const doc = {
    sensorId: sensor.id,
    name: sensor.name,
    type: sensor.type,
    value: Math.round(value * 10) / 10,
    unit: sensor.unit,
    timestamp: new Date().toISOString(),
  };
  const inserted = await readingsDb.insert(doc);

  // Optional: emit "alerts" document in a separate collection (NoSQL multi-collection)
  if (sensor.type === "temperature" && (value < 17 || value > 27)) {
    await alertsDb.insert({
      readingId: inserted._id,
      sensorId: sensor.id,
      type: "temperature_alert",
      message: `Temperature ${value.toFixed(1)}${sensor.unit} out of range`,
      timestamp: doc.timestamp,
    });
  }
  if (sensor.type === "co2" && value > 1000) {
    await alertsDb.insert({
      readingId: inserted._id,
      sensorId: sensor.id,
      type: "co2_alert",
      message: `CO₂ high: ${Math.round(value)} ppm`,
      timestamp: doc.timestamp,
    });
  }

  return doc;
}

/** Simulate a burst of readings from all sensors. */
async function simulateReadings() {
  const batch = await Promise.all(SENSORS.map((s) => emitReading(s)));
  return batch;
}

// --- REST API (document-based queries) ---

/** List all sensors (static config). */
app.get("/api/sensors", (_, res) => res.json(SENSORS));

/** Latest reading per sensor — NeDB find + sort + limit. */
app.get("/api/readings/latest", async (req, res) => {
  try {
    const sensorId = req.query.sensorId;
    const query = sensorId ? { sensorId } : {};
    const docs = await readingsDb
      .find(query)
      .sort({ timestamp: -1 })
      .limit(sensorId ? 1 : SENSORS.length * 2);
    // Group by sensorId, take latest per sensor
    const bySensor = {};
    for (const d of docs) {
      if (!bySensor[d.sensorId]) bySensor[d.sensorId] = d;
    }
    res.json(Object.values(bySensor));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Recent readings (paginated, optional type filter). */
app.get("/api/readings", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const type = req.query.type; // e.g. ?type=temperature
    const query = type ? { type } : {};
    const docs = await readingsDb
      .find(query)
      .sort({ timestamp: -1 })
      .limit(limit);
    res.json(docs);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Aggregation-style: average value per sensor type over last N minutes. */
app.get("/api/readings/stats", async (req, res) => {
  try {
    const minutes = Math.min(parseInt(req.query.minutes, 10) || 60, 1440);
    const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();
    const docs = await readingsDb.find({ timestamp: { $gte: since } });
    const byType = {};
    for (const d of docs) {
      if (!byType[d.type]) byType[d.type] = { sum: 0, count: 0, unit: d.unit };
      byType[d.type].sum += d.value;
      byType[d.type].count += 1;
    }
    const stats = Object.entries(byType).map(([type, o]) => ({
      type,
      avg: Math.round((o.sum / o.count) * 10) / 10,
      count: o.count,
      unit: o.unit,
    }));
    res.json(stats);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Alerts collection (separate store). */
app.get("/api/alerts", async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 20;
    const docs = await alertsDb.find({}).sort({ timestamp: -1 }).limit(limit);
    res.json(docs);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Trigger one simulation step (manual burst). */
app.post("/api/simulate", async (req, res) => {
  try {
    const batch = await simulateReadings();
    res.json({ ok: true, count: batch.length, readings: batch });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// --- Auto-simulation every 3 seconds ---
setInterval(() => simulateReadings().catch(console.error), 3000);

// Seed a few readings on startup
simulateReadings().then(() => console.log("Seeded initial readings")).catch(console.error);

app.listen(PORT, () => {
  console.log(`Smart Home Sensor → http://localhost:${PORT}`);
});
