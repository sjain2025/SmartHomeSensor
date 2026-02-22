# Smart Home Sensor

A small **NoSQL** project that demonstrates a **document store** (NeDB, MongoDB-like) with a live **smart home sensor simulation** and a real-time dashboard.

## What it does

- **Stores sensor readings as documents** in NeDB (one JSON document per reading).
- **Simulates 6 sensors**: temperature (2), humidity, motion, CO₂, ambient light.
- **Writes new readings every 3 seconds** and lets you trigger a burst with **Simulate now**.
- **Separate “alerts” collection**: when temperature or CO₂ go out of range, an alert document is inserted.
- **REST API** for latest readings, recent readings, simple aggregates (e.g. average by type), and alerts.
- **Web dashboard** with live cards, bar charts (latest + 60‑min stats), and an alerts list.

## Quick start

```bash
cd smart-home-sensor
npm install
npm start
```

Open **http://localhost:3782** in your browser (or the port shown in the terminal). You’ll see the dashboard; data appears within a few seconds and updates every 2 seconds.

## NoSQL concepts shown

| Concept | Where |
|--------|--------|
| **Document store** | Each reading is a JSON document; no fixed table schema. |
| **Multiple collections** | `readings` and `alerts` are two separate NeDB datastores. |
| **Queries** | `find()`, `sort()`, `limit()`, and query operators (e.g. `timestamp: { $gte: since }`). |
| **Flexible schema** | Documents can have different fields (e.g. motion vs temperature). |
| **Aggregation-style logic** | Server computes averages per sensor type over the last N minutes. |

## API

- `GET /api/sensors` — list sensor configs  
- `GET /api/readings/latest` — latest reading per sensor  
- `GET /api/readings?limit=50&type=temperature` — recent readings  
- `GET /api/readings/stats?minutes=60` — average value per type over last N minutes  
- `GET /api/alerts` — recent alerts  
- `POST /api/simulate` — insert one reading from each sensor  

## Data location

NeDB files are created under `data/`:

- `data/readings.db` — sensor readings  
- `data/alerts.db` — alerts  

No external database server is required.
