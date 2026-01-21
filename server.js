// server.js - detailed logging server (lokal Express backend)
require('dotenv').config();
const express = require('express');
const cors = require('cors');

// Use global fetch for Node 18+, fallback to node-fetch if not available
let fetchImpl = global.fetch;
if (!fetchImpl) {
  try {
    fetchImpl = require('node-fetch');
  } catch (e) {
    console.error("Fetch not available. Install node-fetch: npm install node-fetch");
    process.exit(1);
  }
}

const app = express();
app.use(cors());
app.use(express.json());

const BOT = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;

app.get('/', (req, res) => res.json({ ok: true, msg: 'API running' }));

app.post('/api/sendOrder', async (req, res) => {
  console.log('--- /api/sendOrder called ---');
  console.log('Time:', new Date().toISOString());
  console.log('Env BOT present:', !!BOT, 'CHAT present:', !!CHAT);
  console.log('Incoming body:', JSON.stringify(req.body));

  try {
    const { items, total, created_at } = req.body || {};
    if (!items || !Array.isArray(items) || items.length === 0) {
      console.warn('Bad request: items missing or invalid');
      return res.status(400).json({ error: 'Items required and must be a non-empty array' });
    }
    if (!BOT || !CHAT) {
      console.error('Server misconfiguration: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID missing');
      return res.status(500).json({ error: 'Server misconfiguration: telegram env vars missing' });
    }

    const lines = [
      "Yangi buyurtma - INKORE",
      `Vaqt: ${new Date(created_at || Date.now()).toLocaleString()}`,
      ""
    ];
    items.forEach(it => {
      lines.push(`${it.title} — ${it.qty} x ${it.price} UZS = ${Number(it.qty) * Number(it.price)} UZS`);
    });
    lines.push("");
    lines.push(`Jami: ${Number(total).toLocaleString()} UZS`);
    const text = lines.join("\n");

    console.log('Sending to Telegram. Chat:', CHAT);
    const tgResp = await fetchImpl(`https://api.telegram.org/bot${BOT}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text })
    });

    // read response text and try parse JSON (safe)
    const respText = await tgResp.text();
    let tgJson;
    try {
      tgJson = respText ? JSON.parse(respText) : {};
    } catch (e) {
      tgJson = { raw: respText };
    }

    console.log('Telegram response status:', tgResp.status);
    console.log('Telegram response body:', tgJson);

    if (!tgResp.ok || (tgJson && tgJson.ok === false)) {
      console.error('Telegram API returned error', tgJson);
      return res.status(502).json({ error: 'Telegram API error', detail: tgJson });
    }

    return res.status(200).json({ ok: true, result: tgJson.result || tgJson });
  } catch (err) {
    console.error('Internal server error:', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Internal error', detail: err?.message || String(err) });
  }
});

const PORT = process.env.PORT || 9000;
app.listen(PORT, () => console.log(`API server listening on ${PORT}`));