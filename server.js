require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BLYNK_BASE_URL = (process.env.BLYNK_BASE_URL || "https://blynk.cloud").replace(/\/$/, "");
const TOKEN = process.env.BLYNK_AUTH_TOKEN;
const MIN_HZ = Number(process.env.MIN_FREQUENCY_HZ ?? 0);
const MAX_HZ = Number(process.env.MAX_FREQUENCY_HZ ?? 50);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));

function requireToken(req, res, next) {
  if (!TOKEN || TOKEN.includes("PASTE_YOUR")) {
    return res.status(503).json({ error: "BLYNK_AUTH_TOKEN is not configured on the server." });
  }
  next();
}

async function blynkGet(pin) {
  const url = `${BLYNK_BASE_URL}/external/api/get?token=${encodeURIComponent(TOKEN)}&${pin}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const body = (await response.text()).trim();
  if (!response.ok) throw new Error(`Blynk read ${pin} failed (${response.status}): ${body}`);
  const value = Number(body);
  if (!Number.isFinite(value)) throw new Error(`Blynk returned an invalid value for ${pin}: ${body}`);
  return value;
}

async function blynkUpdate(pin, value) {
  const url = `${BLYNK_BASE_URL}/external/api/update?token=${encodeURIComponent(TOKEN)}&${pin}=${encodeURIComponent(value)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const body = (await response.text()).trim();
  if (!response.ok) throw new Error(`Blynk write ${pin} failed (${response.status}): ${body}`);
  return body;
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "delta-vfd-dashboard", tokenConfigured: Boolean(TOKEN && !TOKEN.includes("PASTE_YOUR")) });
});

app.get("/api/status", requireToken, async (req, res) => {
  try {
    const [run, frequency] = await Promise.all([blynkGet("V0"), blynkGet("V1")]);
    res.json({
      ok: true,
      run: run === 1,
      runValue: run,
      frequencyHz: frequency,
      minFrequencyHz: MIN_HZ,
      maxFrequencyHz: MAX_HZ,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post("/api/control", requireToken, async (req, res) => {
  try {
    const { run, frequencyHz } = req.body || {};
    if (run !== undefined) {
      if (![0, 1, false, true].includes(run)) return res.status(400).json({ error: "run must be 0 or 1." });
      await blynkUpdate("V0", Number(Boolean(Number(run))));
    }
    if (frequencyHz !== undefined) {
      const hz = Number(frequencyHz);
      if (!Number.isFinite(hz) || hz < MIN_HZ || hz > MAX_HZ) {
        return res.status(400).json({ error: `frequencyHz must be between ${MIN_HZ} and ${MAX_HZ} Hz.` });
      }
      await blynkUpdate("V1", hz.toFixed(2));
    }
    res.json({ ok: true, message: "Command sent to Blynk." });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Delta VFD dashboard listening on port ${PORT}`);
});
