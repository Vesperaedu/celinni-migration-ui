// API : référentiel CEO V2 (source de vérité catégorielle)
// GET  /api/referentiel          → renvoie le référentiel complet
// PUT  /api/referentiel          → met à jour le référentiel (body = { field_id, changes, by, reason })
//
// Stockage : R2 `celinni-migration/referentiel/ceo_referentiel_v2.json`
// Historique : R2 `celinni-migration/referentiel/HISTORY.json`
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

const ACCOUNT = process.env.R2_ACCOUNT_ID;
const BUCKET = process.env.R2_BUCKET;
// Préfixe R2 DÉDIÉ à la migration — séparé de `celinni/` (apps images studio/review).
const PREFIX = process.env.R2_MIGRATION_PREFIX || 'celinni-migration';
const REF_KEY = `${PREFIX}/referentiel/ceo_referentiel_v2.json`;
const HIST_KEY = `${PREFIX}/referentiel/HISTORY.json`;

let s3Client = null;
function getS3() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${ACCOUNT}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
    });
  }
  return s3Client;
}

async function readJson(key) {
  try {
    const res = await getS3().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return JSON.parse(await res.Body.transformToString());
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}
async function writeJson(key, data) {
  await getS3().send(new PutObjectCommand({
    Bucket: BUCKET, Key: key,
    Body: JSON.stringify(data, null, 2),
    ContentType: 'application/json',
    CacheControl: 'no-cache, no-store, must-revalidate',
  }));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Editor-Name');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  try {
    if (req.method === 'GET') {
      const ref = await readJson(REF_KEY);
      if (!ref) { res.status(404).json({ error: 'référentiel introuvable' }); return; }
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(ref);
      return;
    }

    if (req.method === 'PUT') {
      const editor = req.headers['x-editor-name'] || (req.body && req.body.editor) || 'anonyme';
      const { field_id, changes, reason } = req.body || {};
      if (!field_id || !changes) { res.status(400).json({ error: 'field_id et changes requis' }); return; }

      const ref = await readJson(REF_KEY);
      if (!ref) { res.status(404).json({ error: 'référentiel introuvable' }); return; }

      const idx = ref.fields.findIndex(f => f._id === field_id);
      if (idx < 0) { res.status(404).json({ error: `field_id ${field_id} introuvable` }); return; }

      const before = { ...ref.fields[idx] };
      const after = { ...before, ...changes };
      ref.fields[idx] = after;
      ref.updated_at = new Date().toISOString();
      ref.updated_by = editor;

      // Log dans HISTORY
      let history = (await readJson(HIST_KEY)) || { created_at: new Date().toISOString(), changes: [] };
      history.changes.push({
        at: new Date().toISOString(),
        by: editor,
        field_id, field_name: before['Nom champ'],
        before, after,
        reason: reason || '',
      });
      await writeJson(REF_KEY, ref);
      await writeJson(HIST_KEY, history);
      res.status(200).json({ ok: true, field: after, history_length: history.changes.length });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('referentiel.js error:', e);
    res.status(500).json({ error: e.message || String(e) });
  }
}
