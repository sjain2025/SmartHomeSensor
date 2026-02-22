/**
 * Dashboard UI: fetches from NoSQL-backed REST API and updates cards + charts.
 */

const API = "/api";

async function getSensors() {
  const res = await fetch(`${API}/sensors`);
  return res.json();
}

async function getLatestReadings() {
  const res = await fetch(`${API}/readings/latest`);
  return res.json();
}

async function getStats() {
  const res = await fetch(`${API}/readings/stats?minutes=60`);
  return res.json();
}

async function getAlerts() {
  const res = await fetch(`${API}/alerts?limit=10`);
  return res.json();
}

async function simulate() {
  const res = await fetch(`${API}/simulate`, { method: "POST" });
  return res.json();
}

// --- Cards (latest value per sensor) ---
function renderCards(readings) {
  const el = document.getElementById("cards");
  if (!readings.length) {
    el.innerHTML = "<p class='muted'>No readings yet. Click Simulate or wait a few seconds.</p>";
    return;
  }
  el.innerHTML = readings
    .map(
      (r) => `
    <div class="card ${r.type}">
      <div class="name">${r.name}</div>
      <div class="value">${r.type === "motion" ? (r.value ? "Motion" : "Idle") : r.value}</div>
      <div class="unit">${r.unit || ""}</div>
    </div>
  `
    )
    .join("");
}

// --- Charts (Chart.js) ---
let chartLatest = null;
let chartStats = null;

function ensureLatestChart(labels, values, units) {
  const ctx = document.getElementById("chartLatest");
  if (!ctx) return;
  if (chartLatest) chartLatest.destroy();
  chartLatest = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Value",
          data: values,
          backgroundColor: "rgba(88, 166, 255, 0.6)",
          borderColor: "rgba(88, 166, 255, 1)",
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            afterLabel: (ctx) => (units[ctx.dataIndex] ? ` ${units[ctx.dataIndex]}` : ""),
          },
        },
      },
      scales: {
        y: { beginAtZero: true },
      },
    },
  });
}

function ensureStatsChart(labels, avgs, units) {
  const ctx = document.getElementById("chartStats");
  if (!ctx) return;
  if (chartStats) chartStats.destroy();
  chartStats = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Avg",
          data: avgs,
          backgroundColor: "rgba(63, 185, 80, 0.6)",
          borderColor: "rgba(63, 185, 80, 1)",
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            afterLabel: (ctx) => (units[ctx.dataIndex] ? ` ${units[ctx.dataIndex]}` : ""),
          },
        },
      },
      scales: {
        y: { beginAtZero: true },
      },
    },
  });
}

function renderAlerts(alerts) {
  const ul = document.getElementById("alerts");
  if (!alerts.length) {
    ul.innerHTML = "<li>No alerts yet.</li>";
    return;
  }
  ul.innerHTML = alerts.map((a) => `<li>${a.timestamp} — ${a.message}</li>`).join("");
}

async function refresh() {
  try {
    const [latest, stats, alerts] = await Promise.all([
      getLatestReadings(),
      getStats(),
      getAlerts(),
    ]);
    renderCards(latest);
    if (latest.length) {
      ensureLatestChart(
        latest.map((r) => r.name),
        latest.map((r) => r.value),
        latest.map((r) => r.unit)
      );
    }
    if (stats.length) {
      ensureStatsChart(
        stats.map((s) => s.type),
        stats.map((s) => s.avg),
        stats.map((s) => s.unit)
      );
    }
    renderAlerts(alerts);
  } catch (e) {
    console.error(e);
  }
}

// --- Init ---
document.getElementById("simulate").addEventListener("click", async () => {
  await simulate();
  await refresh();
});

refresh();
setInterval(refresh, 2000);
