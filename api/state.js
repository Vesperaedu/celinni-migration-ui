// API : état partagé de validation — backend Cloudflare R2 (S3-compatible)
// GET  /api/state             → renvoie tout l'état { state: {...}, lastupd: ISO }
// POST /api/state             → header X-Review-Token requis ; body = { ps_id, values?, status?, notes?, validator? }
//
// Stockage : objet R2 unique `{R2_MIGRATION_PREFIX}/state.json` (préfixe dédié, séparé des apps images)
// Race conditions : last-write-wins (acceptable pour <10 valideurs concurrents)

import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

const ACCOUNT = process.env.R2_ACCOUNT_ID;
const BUCKET = process.env.R2_BUCKET;
// Préfixe R2 DÉDIÉ à la migration — totalement séparé de `celinni/` qui
// appartient aux apps d'images (studio = génération, review = validation CEO).
const PREFIX = process.env.R2_MIGRATION_PREFIX || 'celinni-migration';
const TOKEN = process.env.REVIEW_TOKEN;
const STATE_KEY = `${PREFIX}/state.json`;

let s3Client = null;
function getS3() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${ACCOUNT}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

async function readState() {
  try {
    const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: STATE_KEY });
    const res = await getS3().send(cmd);
    const text = await res.Body.transformToString();
    return JSON.parse(text);
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) {
      return { state: {}, lastupd: null };
    }
    throw e;
  }
}

async function writeState(data) {
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: STATE_KEY,
    Body: JSON.stringify(data),
    ContentType: 'application/json',
    CacheControl: 'no-cache, no-store, must-revalidate',
  });
  await getS3().send(cmd);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Review-Token');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  try {
    if (req.method === 'GET') {
      const data = await readState();
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(data);
      return;
    }

    if (req.method === 'POST') {
      // Auth optionnelle : si REVIEW_TOKEN est défini en env, on l'exige.
      // Sinon accès libre (n'importe qui avec l'URL peut écrire).
      if (TOKEN) {
        const provided = req.headers['x-review-token'] || (req.body && req.body.token);
        if (!provided || provided !== TOKEN) {
          res.status(401).json({ error: 'token invalide ou manquant (header X-Review-Token)' });
          return;
        }
      }
      const { ps_id, values, status, notes, validator } = req.body || {};
      if (!ps_id) { res.status(400).json({ error: 'ps_id requis' }); return; }
      const data = await readState();
      const state = data.state || {};
      const prev = state[String(ps_id)] || {};
      const now = new Date().toISOString();
      const next = {
        ...prev,
        ...(values && { values: { ...(prev.values||{}), ...values } }),
        ...(status && { status }),
        ...(notes !== undefined && { notes }),
        ...(validator && { last_validator: validator }),
        last_modified_at: now,
        ...(status === 'validated' && { validated_at: now, validated_by: validator || prev.validated_by || 'anonyme' }),
      };
      state[String(ps_id)] = next;
      const newData = { state, lastupd: now };
      await writeState(newData);
      res.status(200).json({ ok: true, entry: next, lastupd: now });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('state.js error:', e);
    res.status(500).json({ error: e.message || String(e) });
  }
}
