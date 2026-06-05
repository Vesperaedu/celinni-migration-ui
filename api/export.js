// API : export CSV consolidé bagues_initiales + validations utilisateurs (depuis R2)
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import fs from 'fs';
import path from 'path';

const ACCOUNT = process.env.R2_ACCOUNT_ID;
const BUCKET = process.env.R2_BUCKET;
// Préfixe R2 DÉDIÉ à la migration — séparé de `celinni/` (apps images studio/review).
const PREFIX = process.env.R2_MIGRATION_PREFIX || 'celinni-migration';
const STATE_KEY = `${PREFIX}/state.json`;

const V2_FIELDS = [
  'Famille','Collection','Monture','Forme_pierre_centrale','Type_sertissage',
  'Présence_pavage','Occasion','Genre','Type_pierre_centrale','Type_métal',
  'Taille_de_bague','Gravure','Certificat',
  'Diamant_central_options','Qualité_diamant_options',
  'Largeur_anneau','Epaisseur_anneau','Poids_moyen_métal',
  'Poids_total_diamants','Nombre_diamants_pavage',
];

function csvEscape(v) {
  const s = (v ?? '').toString();
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function readState() {
  try {
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${ACCOUNT}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: STATE_KEY }));
    const text = await res.Body.transformToString();
    return JSON.parse(text);
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return { state: {} };
    throw e;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const dataPath = path.join(process.cwd(), 'data', 'fiancailles.json');
    const bagues = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
    const data = await readState();
    const state = data.state || {};

    const cols = ['ps_id','ps_reference','ps_name','inferred_model','_status','_notes','_validated_at','_validated_by','_last_modified_at',
                  ...V2_FIELDS.map(f => 'V2_'+f),
                  'V2_meta_to_review_carat','V2_meta_to_review_purete','V2_meta_to_review_pavage'];
    const rows = bagues.map(b => {
      const st = state[b.ps_id] || {};
      const v = { ...b.V2, ...(st.values||{}) };
      return {
        ps_id: b.ps_id, ps_reference: b.ps_reference, ps_name: b.ps_name,
        inferred_model: b.inferred_model,
        _status: st.status || 'pending',
        _notes: st.notes || '',
        _validated_at: st.validated_at || '',
        _validated_by: st.validated_by || '',
        _last_modified_at: st.last_modified_at || '',
        ...Object.fromEntries(V2_FIELDS.map(f => ['V2_'+f, v[f] || ''])),
        V2_meta_to_review_carat: b.V2_meta?.to_review_carat || '',
        V2_meta_to_review_purete: b.V2_meta?.to_review_purete || '',
        V2_meta_to_review_pavage: b.V2_meta?.to_review_pavage || '',
      };
    });
    const csv = [cols.join(','), ...rows.map(r => cols.map(c => csvEscape(r[c])).join(','))].join('\n');
    const fname = `celinni_v2_validated_${new Date().toISOString().slice(0,10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.status(200).send(csv);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
}
