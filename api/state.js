// API : état partagé de validation (Vercel KV)
// GET  /api/state              → retourne tout l'état { ps_id: {values, status, notes, validator, validated_at} }
// POST /api/state              → body = { ps_id, values?, status?, notes?, validator? } → merge & save
// GET  /api/state?since=ISO    → retourne uniquement les changements depuis cette date (long-polling friendly)

import { kv } from '@vercel/kv';

const KEY_STATE = 'celinni:v2:state';     // hash global de tous les états
const KEY_LASTUPD = 'celinni:v2:lastupd'; // timestamp dernière modif

export default async function handler(req, res) {
  // CORS pour permettre l'accès depuis le navigateur
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  try {
    if (req.method === 'GET') {
      const state = (await kv.get(KEY_STATE)) || {};
      const lastupd = (await kv.get(KEY_LASTUPD)) || null;
      res.status(200).json({ state, lastupd });
      return;
    }

    if (req.method === 'POST') {
      const { ps_id, values, status, notes, validator } = req.body || {};
      if (!ps_id) { res.status(400).json({ error: 'ps_id requis' }); return; }
      const state = (await kv.get(KEY_STATE)) || {};
      const prev = state[ps_id] || {};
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
      state[ps_id] = next;
      await kv.set(KEY_STATE, state);
      await kv.set(KEY_LASTUPD, now);
      res.status(200).json({ ok: true, entry: next, lastupd: now });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
}
