import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const app = express();
const port = process.env.PORT || 3001;

// Configuration constants
const REPLICATE_API_HOST = 'https://api.replicate.com';
const REPLICATE_API_VERSION = 'v1';
const REPLICATE_URL = `${REPLICATE_API_HOST}/${REPLICATE_API_VERSION}/predictions`;
const REPLICATE_MODEL_VERSION = process.env.REPLICATE_MODEL_VERSION || 'ibm-granite/granite-3.3-8b-instruct';
const REPLICATE_POLL_INTERVAL = 500; // ms
const REPLICATE_TIMEOUT = 30000; // 30 seconds

// 1️⃣  Serve the static files (index.html) on http://localhost:3001
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, '..', 'public')));

// 2️⃣  Chat endpoint
app.use(express.json());

const TOKEN = process.env.REPLICATE_TOKEN;
if (!TOKEN) {
  console.error('REPLICATE_TOKEN environment variable not set.');
  process.exit(1);
}

app.post('/chat', async (req, res) => {
  const { messages } = req.body;
  if (!Array.isArray(messages)) {
    return res.status(400).json({ error: 'messages must be an array' });
  }

  // Build a single prompt string
  const prompt = messages.map(m => `${m.role}: ${m.content}`).join('\n') + '\nassistant:';

  try {
    // 3️⃣  Start prediction
    const startRes = await fetch(REPLICATE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Token ${TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        version: REPLICATE_MODEL_VERSION,
        input: { prompt, max_tokens: 512, temperature: 0.7 },
      })
    });

    if (!startRes.ok) {
      const err = await startRes.text();
      throw new Error(`Replicate start failed: ${err}`);
    }

    const { id } = await startRes.json();

    // 4️⃣  Poll until finished
    let result;
    const startTime = Date.now();
    while (Date.now() - startTime < REPLICATE_TIMEOUT) {
      const poll = await fetch(`${REPLICATE_URL}/${id}`, {
        headers: { Authorization: `Token ${TOKEN}` }
      });
      result = await poll.json();
      if (result.status === 'succeeded') break;
      if (result.status === 'failed') throw new Error(result.error);
      await new Promise(r => setTimeout(r, REPLICATE_POLL_INTERVAL));
    }

    if (result?.status !== 'succeeded') {
      throw new Error('Prediction timed out or failed to complete.');
    }

    const reply = Array.isArray(result.output) ? result.output.join('') : result.output;
    res.json({ choices: [{ message: { content: reply } }] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Replicate call failed' });
  }
});

app.listen(port, () => {
  console.log(`🚀 UI at http://localhost:${port}`);
});