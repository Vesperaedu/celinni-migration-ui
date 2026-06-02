// ============================
// Celinni V2 migration validator
// ============================
const STORAGE_KEY = 'celinni_v2_validation';
let DATA = [];
let CANON = {};
let state = {}; // ps_id -> { values: {...}, status: 'pending'|'validated'|'flagged'|'review', notes: '' }
let current = null;
let filtered = [];

// Champs par bloc
const CANON_SIMPLE = ['Famille','Collection','Monture','Forme_pierre_centrale','Type_sertissage','Présence_pavage','Occasion','Genre','Type_pierre_centrale','Type_métal'];
const ATTRS_MULTI = ['Diamant_central_options','Qualité_diamant_options']; // multi-valeurs séparées par ;
const ATTRS_SIMPLE = ['Taille_de_bague','Gravure','Certificat'];
const NUMERIC = ['Largeur_anneau','Epaisseur_anneau','Poids_moyen_métal','Poids_total_diamants','Nombre_diamants_pavage'];
const FIXED = []; // Toutes les mentions commerciales sont fixées par défaut, on les montre en mode read-only via une section spéciale

// ===== Helpers =====
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

function loadState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try { state = JSON.parse(stored); } catch(e) { state = {}; }
  }
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateProgress();
}
function getCurrentValues(b) {
  // Merge stored modifs avec données initiales
  const st = state[b.ps_id] || {};
  return { ...b.V2, ...(st.values||{}) };
}
function getStatus(b) {
  const st = state[b.ps_id];
  if (st && st.status) return st.status;
  if (b.V2_meta && (b.V2_meta.to_review_carat === 'YES' || b.V2_meta.to_review_purete === 'YES')) return 'review';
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
      if (val === '__EMPTY__') {
        if (v[k]) return false;
      } else {
        if (v[k] !== val) return false;
      }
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
    const li = document.createElement('div');
    li.className = 'bague-item' + (current && current.ps_id === b.ps_id ? ' active' : '');
    li.dataset.id = b.ps_id;
    li.innerHTML = `
      <span class="status-dot ${status}"></span>
      <img src="${b.image_url_small||b.image_url}" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="info">
        <div class="name">${escapeHtml(b.ps_name)}</div>
        <div class="meta"><span>${escapeHtml(b.ps_reference)}</span>${v.Collection?' · '+escapeHtml(v.Collection):''}${v.Monture?' · '+escapeHtml(v.Monture):''}</div>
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

  $('#bague-name').textContent = b.ps_name;
  $('#bague-ref').textContent = b.ps_reference;
  $('#bague-id').textContent = '#'+b.ps_id;
  $('#bague-model').textContent = b.inferred_model;
  $('#bague-cat').textContent = '📁 ' + (b.category_default || '(sans catégorie)');
  $('#bague-link').href = b.link_rewrite ? `https://www.celinni.com/${b.ps_id}-${b.link_rewrite}.html` : `https://www.celinni.com/`;
  const img = $('#bague-img');
  img.src = b.image_url;
  img.classList.remove('error');
  img.onerror = () => img.classList.add('error');

  // Render champs canoniques (dropdowns)
  const gCanon = $('#grid-canon'); gCanon.innerHTML = '';
  CANON_SIMPLE.forEach(field => {
    gCanon.appendChild(renderCanonField(b, v, field));
  });

  // Render attributs (multi-valeurs + simple)
  const gAttrs = $('#grid-attrs'); gAttrs.innerHTML = '';
  ATTRS_MULTI.forEach(field => {
    gAttrs.appendChild(renderMultiField(b, v, field));
  });
  ATTRS_SIMPLE.forEach(field => {
    gAttrs.appendChild(renderCanonField(b, v, field, true));
  });

  // Render numeric (read-only)
  const gNum = $('#grid-numeric'); gNum.innerHTML = '';
  NUMERIC.forEach(field => {
    gNum.appendChild(renderInputField(b, v, field));
  });

  // Render fixed (read-only)
  const gFix = $('#grid-fixed'); gFix.innerHTML = '';
  const fixedVals = {
    'Nature_des_diamants':'Diamants naturels',
    'Titrage_métal':'Or 18K (750/1000) ou Platine 950/1000',
    'Savoir_faire':'Savoir-faire français',
    'Garantie':'Garantie Maison Celinni incluse',
    'Protection':'Packs Protection Premium disponibles',
    'Mise_à_taille':'Offerte',
  };
  Object.entries(fixedVals).forEach(([k,val]) => {
    const div = document.createElement('div');
    div.className = 'field';
    div.innerHTML = `<label>${k.replace(/_/g,' ')}</label><div class="value">${val}</div>`;
    gFix.appendChild(div);
  });

  // Mettre en évidence l'item dans la sidebar
  $$('.bague-item').forEach(el => el.classList.toggle('active', el.dataset.id === b.ps_id));
}

function renderCanonField(b, v, field, isAttr = false) {
  const opts = CANON[field] || (isAttr ? CANON[field.replace('_options','')] : null) || [];
  const cur = v[field] || '';
  const div = document.createElement('div');
  const isAttrLbl = isAttr ? ' (attribute)' : '';
  div.className = 'field';
  // Build select
  let sel = `<select data-field="${field}"><option value="">— vide —</option>`;
  let foundCur = false;
  opts.forEach(o => {
    const selected = o === cur ? ' selected' : '';
    if (selected) foundCur = true;
    sel += `<option value="${escapeHtml(o)}"${selected}>${escapeHtml(o)}</option>`;
  });
  if (cur && !foundCur && !isAttr) {
    sel += `<option value="${escapeHtml(cur)}" selected>${escapeHtml(cur)} (hors V2!)</option>`;
  }
  sel += '</select>';
  div.innerHTML = `<label>${field.replace(/_/g,' ')}${isAttrLbl}</label>${sel}`;
  div.querySelector('select').addEventListener('change', e => {
    setValue(b, field, e.target.value);
    div.classList.add('modified');
  });
  return div;
}

function renderMultiField(b, v, field) {
  const baseField = field.replace('_options','');
  const opts = CANON[baseField] || [];
  const cur = (v[field] || '').split(/;\s*/).filter(x => x);
  const div = document.createElement('div');
  div.className = 'field';
  const meta = b.V2_meta || {};
  const toReview = (field.includes('Diamant') && meta.to_review_carat === 'YES') || (field.includes('Qualité') && meta.to_review_purete === 'YES');
  if (toReview) div.classList.add('to-review');

  let html = `<label>${field.replace(/_/g,' ')} (multi-valeurs)</label>`;
  html += `<div class="multi">`;
  opts.forEach(o => {
    const checked = cur.includes(o);
    html += `<label class="chip${checked?' checked':''}">
      <input type="checkbox" data-field="${field}" value="${escapeHtml(o)}" ${checked?'checked':''} style="display:none">
      ${escapeHtml(o)}
    </label>`;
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
      // update visual
      div.querySelectorAll('.chip').forEach(c => {
        const checkbox = c.querySelector('input');
        c.classList.toggle('checked', checkbox.checked);
      });
      div.classList.add('modified');
    });
  });
  return div;
}

function renderInputField(b, v, field) {
  const cur = v[field] || '';
  const div = document.createElement('div');
  div.className = 'field';
  div.innerHTML = `<label>${field.replace(/_/g,' ')}</label><input type="text" data-field="${field}" value="${escapeHtml(cur)}" placeholder="(vide)">`;
  div.querySelector('input').addEventListener('input', e => {
    setValue(b, field, e.target.value);
    div.classList.add('modified');
  });
  return div;
}

function setValue(b, field, value) {
  if (!state[b.ps_id]) state[b.ps_id] = { values: {}, status: 'pending' };
  if (!state[b.ps_id].values) state[b.ps_id].values = {};
  state[b.ps_id].values[field] = value;
  saveState();
  renderListItem(b); // pour rafraîchir la sidebar
}
function renderListItem(b) {
  const li = document.querySelector(`.bague-item[data-id="${b.ps_id}"]`);
  if (!li) return;
  const status = getStatus(b);
  li.querySelector('.status-dot').className = `status-dot ${status}`;
  const v = getCurrentValues(b);
  li.querySelector('.meta').innerHTML = `<span>${escapeHtml(b.ps_reference)}</span>${v.Collection?'·'+escapeHtml(v.Collection):''}${v.Monture?'·'+escapeHtml(v.Monture):''}`;
}

// ===== Actions =====
$('#btn-validate').addEventListener('click', () => {
  if (!current) return;
  if (!state[current.ps_id]) state[current.ps_id] = { values: {}, status: 'pending' };
  state[current.ps_id].status = 'validated';
  state[current.ps_id].validated_at = new Date().toISOString();
  saveState();
  renderListItem(current);
  // Next
  goNext();
});
$('#btn-flag').addEventListener('click', () => {
  if (!current) return;
  if (!state[current.ps_id]) state[current.ps_id] = { values: {}, status: 'pending' };
  state[current.ps_id].status = 'flagged';
  const note = prompt('Note (optionnel) :', state[current.ps_id].notes || '');
  if (note !== null) state[current.ps_id].notes = note;
  saveState();
  renderListItem(current);
});
$('#btn-save').addEventListener('click', () => {
  saveState();
  alert('💾 Brouillon sauvé.');
});
$('#btn-prev').addEventListener('click', () => goPrev());
$('#btn-next').addEventListener('click', () => goNext());

function goNext() {
  if (!current) return;
  const idx = filtered.findIndex(b => b.ps_id === current.ps_id);
  const next = filtered[idx+1];
  if (next) selectBague(next);
}
function goPrev() {
  if (!current) return;
  const idx = filtered.findIndex(b => b.ps_id === current.ps_id);
  const prev = filtered[idx-1];
  if (prev) selectBague(prev);
}

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'j') goNext();
  if (e.key === 'k') goPrev();
  if (e.key === 'v') $('#btn-validate').click();
  if (e.key === 'f') $('#btn-flag').click();
});

// Export
$('#btn-export').addEventListener('click', () => {
  const rows = DATA.map(b => {
    const v = getCurrentValues(b);
    const st = state[b.ps_id] || {};
    return {
      ps_id: b.ps_id, ps_reference: b.ps_reference, ps_name: b.ps_name,
      _status: st.status || 'pending',
      _notes: st.notes || '',
      _validated_at: st.validated_at || '',
      ...Object.fromEntries(Object.entries(v).map(([k,val]) => ['V2_'+k, val])),
    };
  });
  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => `"${(r[c]||'').toString().replace(/"/g,'""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'celinni_v2_validated_'+new Date().toISOString().slice(0,10)+'.csv';
  a.click();
  URL.revokeObjectURL(url);
});

$('#btn-reset').addEventListener('click', () => {
  if (confirm('⚠️ Effacer toutes les validations locales ?')) {
    localStorage.removeItem(STORAGE_KEY);
    state = {};
    updateProgress();
    renderList();
  }
});

// Filter handlers
['search','filter-status','filter-collection','filter-monture','filter-famille',
 'filter-forme','filter-sertissage','filter-pavage','filter-metal'].forEach(id => {
  const el = $('#'+id);
  if (!el) return;
  el.addEventListener('input', renderList);
  el.addEventListener('change', renderList);
});

function escapeHtml(s) {
  return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
}

// ===== Init =====
async function init() {
  loadState();
  const [d, c] = await Promise.all([
    fetch('data/fiancailles.json?v='+Date.now()).then(r => r.json()),
    fetch('data/canonical.json?v='+Date.now()).then(r => r.json()),
  ]);
  DATA = d; CANON = c;
  // Populate filter dropdowns dynamiquement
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
}
init();
