// ============================
// Celinni V2 migration validator — version collaborative
// Backend Vercel KV via /api/state
// Fallback localStorage si l'API n'est pas disponible
// ============================
const STORAGE_KEY = 'celinni_v2_validation';
const VALIDATOR_KEY = 'celinni_v2_validator';

const TOKEN_KEY = 'celinni_review_token';
function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }

let DATA = [];
let CANON = {};
let state = {}; // ps_id -> { values, status, notes, validated_at, validated_by, last_modified_at }
let current = null;
let filtered = [];
let validator = localStorage.getItem(VALIDATOR_KEY) || '';
let cloudOK = false;
let lastSyncedAt = 0;

function proxyUrl(u) { return u ? '/api/img?u=' + encodeURIComponent(u) : ''; }


const CANON_SIMPLE = ['Famille','Collection','Monture','Forme_pierre_centrale','Type_sertissage','Présence_pavage','Occasion','Genre','Type_pierre_centrale','Type_métal'];
const ATTRS_MULTI = ['Diamant_central_options','Qualité_diamant_options'];
const ATTRS_SIMPLE = ['Taille_de_bague','Gravure','Certificat'];
const NUMERIC = ['Largeur_anneau','Epaisseur_anneau','Poids_moyen_métal','Poids_total_diamants','Nombre_diamants_pavage'];

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ===== Cloud sync =====
async function cloudGet() {
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP '+r.status);
    const data = await r.json();
    cloudOK = true;
    return data.state || {};
  } catch (e) {
    console.warn('Cloud GET failed, fallback localStorage', e);
    cloudOK = false;
    return null;
  }
}
async function cloudPost(payload) {
  if (!cloudOK) return false;
  const token = getToken();
  if (!token) { setCloudStatus('notoken'); return false; }
  try {
    const r = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Review-Token': token },
      body: JSON.stringify(payload),
    });
    if (r.status === 401) { setCloudStatus('badtoken'); return false; }
    return r.ok;
  } catch (e) {
    console.warn('Cloud POST failed', e);
    return false;
  }
}

function loadLocalState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try { return JSON.parse(stored); } catch(e) { return {}; }
  }
  return {};
}
function saveLocalState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getCurrentValues(b) {
  const st = state[b.ps_id] || {};
  return { ...b.V2, ...(st.values||{}) };
}

function ensureToken() {
  if (!getToken()) {
    const t = prompt('Token de validation (demandé à l\'admin) :');
    if (t) setToken(t.trim());
  }
  return getToken();
}

function getStatus(b) {
  const st = state[b.ps_id];
  if (st && st.status) return st.status;
  if (b.V2_meta && (b.V2_meta.to_review_carat === 'YES' || b.V2_meta.to_review_purete === 'YES' || b.V2_meta.to_review_pavage === 'YES')) return 'review';
  return 'pending';
}

// ===== Sidebar list =====
function renderList() {
  const search = $('#search').value.toLowerCase();
  const fStatus = $('#filter-status').value;
  const filters = {
    Collection: $('#filter-collection').value,
    Monture: $('#filter-monture').value,
    Famille: $('#filter-famille').value,
    Forme_pierre_centrale: $('#filter-forme').value,
    Type_sertissage: $('#filter-sertissage').value,
    Présence_pavage: $('#filter-pavage').value,
    Type_métal: $('#filter-metal').value,
  };
  filtered = DATA.filter(b => {
    const v = getCurrentValues(b);
    const s = getStatus(b);
    if (fStatus && s !== fStatus) return false;
    for (const [k, val] of Object.entries(filters)) {
      if (!val) continue;
      if (val === '__EMPTY__') { if (v[k]) return false; }
      else if (v[k] !== val) return false;
    }
    if (search) {
      const blob = (b.ps_reference + ' ' + b.ps_name + ' ' + b.inferred_model).toLowerCase();
      if (!blob.includes(search)) return false;
    }
    return true;
  });
  const ul = $('#bague-list');
  ul.innerHTML = '';
  filtered.forEach(b => {
    const v = getCurrentValues(b);
    const status = getStatus(b);
    const st = state[b.ps_id] || {};
    const li = document.createElement('div');
    li.className = 'bague-item' + (current && current.ps_id === b.ps_id ? ' active' : '');
    li.dataset.id = b.ps_id;
    const validatedBy = st.validated_by ? `<span class="vby">👤${escapeHtml(st.validated_by.slice(0,12))}</span>` : '';
    li.innerHTML = `
      <span class="status-dot ${status}"></span>
      <img src="${proxyUrl(b.image_url_small||b.image_url)}" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="info">
        <div class="name">${escapeHtml(b.ps_name)}</div>
        <div class="meta"><span>${escapeHtml(b.ps_reference)}</span>${v.Collection?' · '+escapeHtml(v.Collection):''}${v.Monture?' · '+escapeHtml(v.Monture):''}${validatedBy}</div>
      </div>
    `;
    li.addEventListener('click', () => selectBague(b));
    ul.appendChild(li);
  });
  $('#total-count').textContent = filtered.length;
}

function updateProgress() {
  const total = DATA.length;
  const validated = Object.values(state).filter(s => s.status === 'validated').length;
  $('#validated-count').textContent = validated;
  $('#progress-fill').style.width = (validated / total * 100) + '%';
}

// ===== Detail panel =====
function selectBague(b) {
  current = b;
  $('#empty-state').style.display = 'none';
  $('#detail').style.display = 'block';
  const v = getCurrentValues(b);
  const st = state[b.ps_id] || {};

  $('#bague-name').textContent = b.ps_name;
  $('#bague-ref').textContent = b.ps_reference;
  $('#bague-id').textContent = '#'+b.ps_id;
  $('#bague-model').textContent = b.inferred_model;
  $('#bague-cat').textContent = '📁 ' + (b.category_default || '(sans catégorie)');
  $('#bague-link').href = b.link_rewrite ? `https://www.celinni.com/${b.ps_id}-${b.link_rewrite}.html` : `https://www.celinni.com/`;
  const lastVal = $('#bague-last-validation');
  if (st.validated_by) lastVal.innerHTML = `✅ Validée par <b>${escapeHtml(st.validated_by)}</b> le ${st.validated_at?.slice(0,10) || ''}`;
  else if (st.last_modified_at) lastVal.innerHTML = `📝 Dernière modif ${st.last_modified_at?.slice(0,16) || ''}${st.last_validator?' par '+escapeHtml(st.last_validator):''}`;
  else lastVal.innerHTML = '';
  const img = $('#bague-img'); img.src = proxyUrl(b.image_url);
  img.onerror = () => img.classList.add('error');

  const gCanon = $('#grid-canon'); gCanon.innerHTML = '';
  CANON_SIMPLE.forEach(f => gCanon.appendChild(renderCanonField(b, v, f)));

  const gAttrs = $('#grid-attrs'); gAttrs.innerHTML = '';
  ATTRS_MULTI.forEach(f => gAttrs.appendChild(renderMultiField(b, v, f)));
  ATTRS_SIMPLE.forEach(f => gAttrs.appendChild(renderCanonField(b, v, f, true)));

  const gNum = $('#grid-numeric'); gNum.innerHTML = '';
  NUMERIC.forEach(f => gNum.appendChild(renderInputField(b, v, f)));

  const gFix = $('#grid-fixed'); gFix.innerHTML = '';
  const fixed = {
    'Nature_des_diamants':'Diamants naturels',
    'Titrage_métal':'Or 18K (750/1000) ou Platine 950/1000',
    'Savoir_faire':'Savoir-faire français',
    'Garantie':'Garantie Maison Celinni incluse',
    'Protection':'Packs Protection Premium disponibles',
    'Mise_à_taille':'Offerte',
  };
  Object.entries(fixed).forEach(([k,val]) => {
    const div = document.createElement('div'); div.className='field';
    div.innerHTML = `<label>${k.replace(/_/g,' ')}</label><div class="value">${val}</div>`;
    gFix.appendChild(div);
  });

  $$('.bague-item').forEach(el => el.classList.toggle('active', el.dataset.id === b.ps_id));
}

function renderCanonField(b, v, field, isAttr=false) {
  const opts = CANON[field] || CANON[field.replace('_options','')] || [];
  const cur = v[field] || '';
  const div = document.createElement('div'); div.className = 'field';
  let sel = `<select data-field="${field}"><option value="">— vide —</option>`;
  let found = false;
  opts.forEach(o => { const s = o===cur?' selected':''; if(s)found=true; sel += `<option value="${escapeHtml(o)}"${s}>${escapeHtml(o)}</option>`; });
  if (cur && !found) sel += `<option value="${escapeHtml(cur)}" selected>${escapeHtml(cur)} (hors V2!)</option>`;
  sel += '</select>';
  div.innerHTML = `<label>${field.replace(/_/g,' ')}${isAttr?' (attribute)':''}</label>${sel}`;
  div.querySelector('select').addEventListener('change', e => {
    setValue(b, field, e.target.value);
    div.classList.add('modified');
  });
  return div;
}

function renderMultiField(b, v, field) {
  const opts = CANON[field.replace('_options','')] || [];
  const cur = (v[field] || '').split(/;\s*/).filter(x=>x);
  const div = document.createElement('div'); div.className = 'field';
  const meta = b.V2_meta || {};
  const toReview = (field.includes('Diamant') && meta.to_review_carat === 'YES') || (field.includes('Qualité') && meta.to_review_purete === 'YES');
  if (toReview) div.classList.add('to-review');
  let html = `<label>${field.replace(/_/g,' ')} (multi-valeurs)</label><div class="multi">`;
  opts.forEach(o => {
    const checked = cur.includes(o);
    html += `<label class="chip${checked?' checked':''}"><input type="checkbox" data-field="${field}" value="${escapeHtml(o)}" ${checked?'checked':''} style="display:none">${escapeHtml(o)}</label>`;
  });
  html += `</div>`;
  const src = field.includes('Diamant') ? meta.Diamant_central_source : meta.Qualité_diamant_source;
  if (src) html += `<div class="source">📌 ${escapeHtml(src)}</div>`;
  if (toReview) html += `<span class="review-flag">À REVOIR</span>`;
  div.innerHTML = html;
  div.querySelectorAll('input[type=checkbox]').forEach(cb => {
    cb.addEventListener('change', () => {
      const checked = Array.from(div.querySelectorAll('input[type=checkbox]:checked')).map(c => c.value);
      setValue(b, field, checked.join('; '));
      div.querySelectorAll('.chip').forEach(c => c.classList.toggle('checked', c.querySelector('input').checked));
      div.classList.add('modified');
    });
  });
  return div;
}

function renderInputField(b, v, field) {
  const cur = v[field] || '';
  const div = document.createElement('div'); div.className='field';
  div.innerHTML = `<label>${field.replace(/_/g,' ')}</label><input type="text" data-field="${field}" value="${escapeHtml(cur)}" placeholder="(vide)">`;
  div.querySelector('input').addEventListener('input', e => {
    setValue(b, field, e.target.value);
    div.classList.add('modified');
  });
  return div;
}

// Debounced cloud sync per bague
const pending = new Map();
function setValue(b, field, value) {
  if (!state[b.ps_id]) state[b.ps_id] = { values: {}, status: 'pending' };
  if (!state[b.ps_id].values) state[b.ps_id].values = {};
  state[b.ps_id].values[field] = value;
  state[b.ps_id].last_modified_at = new Date().toISOString();
  state[b.ps_id].last_validator = validator || 'anonyme';
  saveLocalState();
  renderListItem(b);
  // Queue cloud sync
  clearTimeout(pending.get(b.ps_id));
  pending.set(b.ps_id, setTimeout(() => {
    cloudPost({ ps_id: b.ps_id, values: { [field]: value }, validator }).then(ok => {
      setCloudStatus(ok ? 'synced' : 'fail');
    });
  }, 600));
}
function renderListItem(b) {
  const li = document.querySelector(`.bague-item[data-id="${b.ps_id}"]`);
  if (!li) return;
  const status = getStatus(b);
  li.querySelector('.status-dot').className = `status-dot ${status}`;
  const v = getCurrentValues(b);
  const st = state[b.ps_id] || {};
  const vby = st.validated_by ? `<span class="vby">👤${escapeHtml(st.validated_by.slice(0,12))}</span>` : '';
  li.querySelector('.meta').innerHTML = `<span>${escapeHtml(b.ps_reference)}</span>${v.Collection?' · '+escapeHtml(v.Collection):''}${v.Monture?' · '+escapeHtml(v.Monture):''}${vby}`;
}

function setCloudStatus(s) {
  const el = $('#cloud-status'); if (!el) return;
  if (s === 'synced') { el.textContent = '☁️ synced'; el.className = 'cloud ok'; }
  else if (s === 'fail') { el.textContent = '⚠️ sync KO'; el.className = 'cloud fail'; }
  else if (s === 'offline') { el.textContent = '📴 local only'; el.className = 'cloud offline'; }
  else if (s === 'notoken') { el.textContent = '🔒 token requis'; el.className = 'cloud fail'; }
  else if (s === 'badtoken') { el.textContent = '🚫 token invalide'; el.className = 'cloud fail'; }
}

// ===== Actions =====
$('#btn-validate').addEventListener('click', async () => {
  if (!current) return;
  if (!ensureToken()) return;
  if (!validator) { askValidator(); if (!validator) return; }
  if (!state[current.ps_id]) state[current.ps_id] = { values: {}, status: 'pending' };
  state[current.ps_id].status = 'validated';
  state[current.ps_id].validated_at = new Date().toISOString();
  state[current.ps_id].validated_by = validator;
  saveLocalState();
  renderListItem(current);
  updateProgress();
  cloudPost({ ps_id: current.ps_id, status: 'validated', validator }).then(ok => setCloudStatus(ok?'synced':'fail'));
  goNext();
});
$('#btn-flag').addEventListener('click', async () => {
  if (!current) return;
  if (!state[current.ps_id]) state[current.ps_id] = { values: {}, status: 'pending' };
  state[current.ps_id].status = 'flagged';
  const note = prompt('Note (optionnel) :', state[current.ps_id].notes || '');
  if (note !== null) state[current.ps_id].notes = note;
  saveLocalState();
  renderListItem(current);
  cloudPost({ ps_id: current.ps_id, status: 'flagged', notes: note||'', validator }).then(ok => setCloudStatus(ok?'synced':'fail'));
});
$('#btn-prev').addEventListener('click', () => goPrev());
$('#btn-next').addEventListener('click', () => goNext());

function goNext() {
  if (!current) return;
  const idx = filtered.findIndex(b => b.ps_id === current.ps_id);
  const next = filtered[idx+1]; if (next) selectBague(next);
}
function goPrev() {
  if (!current) return;
  const idx = filtered.findIndex(b => b.ps_id === current.ps_id);
  const prev = filtered[idx-1]; if (prev) selectBague(prev);
}

document.addEventListener('keydown', e => {
  if (['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return;
  if (e.key === 'j') goNext();
  if (e.key === 'k') goPrev();
  if (e.key === 'v') $('#btn-validate').click();
  if (e.key === 'f') $('#btn-flag').click();
});

// Export: utilise /api/export si dispo, sinon génère côté client
$('#btn-export').addEventListener('click', async () => {
  if (cloudOK) { window.location.href = '/api/export'; return; }
  // Fallback client
  const rows = DATA.map(b => {
    const v = getCurrentValues(b);
    const st = state[b.ps_id] || {};
    return {
      ps_id: b.ps_id, ps_reference: b.ps_reference, ps_name: b.ps_name,
      _status: st.status || 'pending', _notes: st.notes || '', _validated_at: st.validated_at||'', _validated_by: st.validated_by||'',
      ...Object.fromEntries(Object.entries(v).map(([k,val]) => ['V2_'+k, val])),
    };
  });
  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => `"${(r[c]||'').toString().replace(/"/g,'""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'celinni_v2_local_'+new Date().toISOString().slice(0,10)+'.csv'; a.click();
});

$('#btn-validator').addEventListener('click', askValidator);
function askValidator() {
  const n = prompt('Ton prénom (pour traçabilité des validations) :', validator || '');
  if (n) {
    validator = n.trim();
    localStorage.setItem(VALIDATOR_KEY, validator);
    $('#validator-name').textContent = '👤 '+validator;
  }
}

['search','filter-status','filter-collection','filter-monture','filter-famille',
 'filter-forme','filter-sertissage','filter-pavage','filter-metal'].forEach(id => {
  const el = $('#'+id); if (!el) return;
  el.addEventListener('input', renderList);
  el.addEventListener('change', renderList);
});

function escapeHtml(s) { return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]); }

// ===== Polling pour voir les modifs des autres =====
async function pollUpdates() {
  if (!cloudOK) return;
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json();
    const newState = data.state || {};
    let changed = false;
    for (const [pid, st] of Object.entries(newState)) {
      const local = state[pid];
      const localTs = local?.last_modified_at || '';
      const cloudTs = st?.last_modified_at || '';
      if (cloudTs > localTs) {
        state[pid] = st;
        changed = true;
      }
    }
    if (changed) { saveLocalState(); renderList(); updateProgress(); if (current) selectBague(current); }
  } catch (e) {}
}

// ===== Init =====
async function init() {
  // Local first
  state = loadLocalState();
  // Tenter de fusionner avec cloud
  const cloud = await cloudGet();
  if (cloud) {
    // Merge : cloud prévaut pour les entrées plus récentes
    for (const [pid, st] of Object.entries(cloud)) {
      const local = state[pid];
      if (!local || (st.last_modified_at || '') >= (local.last_modified_at || '')) {
        state[pid] = st;
      }
    }
    saveLocalState();
    setCloudStatus('synced');
  } else {
    setCloudStatus('offline');
  }
  if (validator) $('#validator-name').textContent = '👤 '+validator;
  const [d, c] = await Promise.all([
    fetch('data/fiancailles.json?v='+Date.now()).then(r => r.json()),
    fetch('data/canonical.json?v='+Date.now()).then(r => r.json()),
  ]);
  DATA = d; CANON = c;
  const populate = (selectId, field) => {
    const el = $('#'+selectId);
    const vals = [...new Set(DATA.map(b => (state[b.ps_id]?.values?.[field]) ?? b.V2[field]).filter(Boolean))].sort();
    vals.forEach(v => el.innerHTML += `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`);
  };
  populate('filter-collection', 'Collection');
  populate('filter-monture', 'Monture');
  populate('filter-famille', 'Famille');
  populate('filter-forme', 'Forme_pierre_centrale');
  populate('filter-sertissage', 'Type_sertissage');
  populate('filter-pavage', 'Présence_pavage');
  populate('filter-metal', 'Type_métal');
  renderList();
  updateProgress();
  // Polling toutes les 15s
  setInterval(pollUpdates, 15000);
}
init();
