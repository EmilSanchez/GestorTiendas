// ── Configuración de columnas opcionales de ventas ──
var _vCfg = { nombre: false, telefono: true, contraentrega: false };

async function _cargarConfigVentas() {
  try {
    const snap = await _cfg('ventas_config').get();
    if (snap.exists) _vCfg = { nombre: false, telefono: true, contraentrega: false, ...snap.data() };
  } catch(e) {}
}

async function openModalConfigVentas() {
  await _cargarConfigVentas();
  document.getElementById('vcfg-nombre').checked        = !!_vCfg.nombre;
  document.getElementById('vcfg-telefono').checked      = !!_vCfg.telefono;
  document.getElementById('vcfg-contraentrega').checked = !!_vCfg.contraentrega;
  openModal('modal-config-ventas');
}

async function guardarConfigVentas() {
  _vCfg = {
    nombre:        document.getElementById('vcfg-nombre').checked,
    telefono:      document.getElementById('vcfg-telefono').checked,
    contraentrega: document.getElementById('vcfg-contraentrega').checked,
  };
  try { await _cfg('ventas_config').set(_vCfg); } catch(e) {}
  await renderVentasGanancias();
}

/* Módulo Ventas CRUD — modal registro */

// ── VENTAS ──
var _editVentaId = null;

// ── Ingresos extra / Gastos extra (lista editable con motivo) ──
var _mvExtras = { ingreso: [], gasto: [] };
var _pendingRemoveExtra = null;

function _renderExtrasList(tipo) {
  const arr  = _mvExtras[tipo] || [];
  const wrap = document.getElementById(tipo === 'ingreso' ? 'v-ingresos-extra-list' : 'v-gastos-extra-list');
  if (!wrap) return;
  if (!arr.length) {
    wrap.innerHTML = `<div style="border:1.5px dashed var(--border);border-radius:10px;padding:14px;text-align:center;font-size:11px;color:var(--text3);">Sin ${tipo === 'ingreso' ? 'ingresos' : 'gastos'} extra registrados.</div>`;
    return;
  }
  const rows = arr.map((item, i) => `
    <div style="display:flex;align-items:flex-start;gap:8px;padding:6px 10px;${i < arr.length - 1 ? 'border-bottom:1px solid var(--border);' : ''}" data-extra-row="${item.id}">
      <input type="text" inputmode="numeric" placeholder="0" value="${item.valor !== undefined && item.valor !== null ? item.valor : ''}"
        oninput="_updExtra('${tipo}','${item.id}','valor',this.value)"
        style="width:92px;flex-shrink:0;padding:5px 8px;border:none;border-radius:6px;background:var(--bg);text-align:right;font-size:12px;font-weight:600;color:var(--text);font-family:var(--font-mono,inherit);outline:none;">
      <textarea rows="1" class="extra-motivo" placeholder="Motivo (ej: reembolso del cliente)"
        oninput="_updExtra('${tipo}','${item.id}','motivo',this.value);_autoAltoMotivo(this)"
        style="flex:1;min-width:0;padding:5px 8px;border:none;background:none;font-size:12px;font-family:inherit;color:var(--text2);outline:none;resize:none;overflow:hidden;line-height:1.45;">${(item.motivo||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</textarea>
      <button type="button" onclick="_removeExtra('${tipo}','${item.id}')" title="Eliminar"
        style="flex-shrink:0;border:none;background:none;cursor:default;color:var(--text3);padding:4px;display:flex;align-items:center;justify-content:center;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
      </button>
    </div>`).join('');
  wrap.innerHTML = `
    <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--white);">
      <div style="display:flex;gap:8px;padding:6px 10px 3px;">
        <div style="width:92px;flex-shrink:0;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:.4px;color:var(--text3);">Monto</div>
        <div style="flex:1;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:.4px;color:var(--text3);">Motivo</div>
        <div style="width:21px;flex-shrink:0;"></div>
      </div>
      ${rows}
    </div>`;
  // Ajustar el alto al texto cuando ya se vea (el modal puede abrirse justo después)
  requestAnimationFrame(() => wrap.querySelectorAll('.extra-motivo').forEach(_autoAltoMotivo));
}

// El motivo crece hacia abajo para mostrar todo el texto (sin cortarse)
function _autoAltoMotivo(el) {
  if (!el.offsetParent) return;           // oculto: se ajusta al mostrarse
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

function _addExtra(tipo) {
  if (!_mvExtras[tipo]) _mvExtras[tipo] = [];
  _mvExtras[tipo].push({ id: uid(), valor: '', motivo: '' });
  _renderExtrasList(tipo);
  recalcVenta();
}

function _updExtra(tipo, id, campo, valor) {
  const item = (_mvExtras[tipo]||[]).find(x => x.id === id);
  if (!item) return;
  item[campo] = valor;
  if (campo === 'valor') recalcVenta();
}

function _removeExtra(tipo, id) {
  const item = (_mvExtras[tipo]||[]).find(x => x.id === id);
  const etiqueta = tipo === 'ingreso' ? 'este ingreso extra' : 'este gasto extra';
  const detalle  = item && (item.motivo||'').trim() ? ` ("${item.motivo.trim()}")` : '';
  _pendingRemoveExtra = { tipo, id };
  const msgEl = document.getElementById('confirmar-borrar-extra-msg');
  if (msgEl) msgEl.textContent = `¿Seguro que quieres eliminar ${etiqueta}${detalle}?`;
  openModal('modal-confirmar-borrar-extra');
}

function _confirmarRemoveExtra() {
  if (!_pendingRemoveExtra) { closeModal('modal-confirmar-borrar-extra'); return; }
  const { tipo, id } = _pendingRemoveExtra;
  _pendingRemoveExtra = null;
  _mvExtras[tipo] = (_mvExtras[tipo]||[]).filter(x => x.id !== id);
  _renderExtrasList(tipo);
  recalcVenta();
  closeModal('modal-confirmar-borrar-extra');
}

function _extrasTotal(tipo) {
  return (_mvExtras[tipo]||[]).reduce((s,i) => s + (_parseNum(i.valor)||0), 0);
}

function _extrasLimpios(tipo) {
  // Todo ingreso/gasto extra necesita una fecha de registro: sin ella, el
  // detalle de la diferencia de un mes cerrado no puede saber si se agregó
  // antes o después del cierre y lo excluye en silencio (el extra "desaparece"
  // de la tabla). Si el item ya traía fecha (fue creado antes, o viene ligado
  // a un envío) se respeta tal cual; solo se completa cuando falta.
  const ahora = new Date().toISOString();
  return (_mvExtras[tipo]||[])
    .filter(i => (_parseNum(i.valor)||0) !== 0 || (i.motivo||'').trim())
    .map(i => ({ id: i.id, valor: _parseNum(i.valor)||0, motivo: (i.motivo||'').trim(), fecha: i.fecha || ahora, ...(i._sky_id ? { _sky_id: i._sky_id } : {}) }));
}

function _toggleEnvioLock() {
  const validado = document.getElementById('v-envio-validado')?.value === '1';
  const input    = document.getElementById('v-envio-int-usd');
  if (!input) return;
  input.readOnly = validado;
  input.style.background  = validado ? '#f3f7f7' : '';
  input.style.color       = validado ? 'var(--text2)' : '';
  input.style.cursor      = validado ? 'not-allowed' : '';
  input.title             = validado ? 'Cambia a "Sin validar" para editar el valor' : '';
}

async function openModalVenta(id) {
  _editVentaId = id||null;
  document.getElementById('mv-title').textContent = id ? 'Editar Venta' : 'Nueva Venta';
  const tiendas = await DB.tiendas();
  document.getElementById('v-tienda').innerHTML = tiendas.filter(t=>t.estado!=='inactiva').map(t=>`<option value="${t.id}">${t.nombre}</option>`).join('');
  if (typeof actualizarSelectsFuente === 'function') await actualizarSelectsFuente();

  if(id) {
    const v = (await DB.ventas()).find(x=>x.id===id);
    if(v) {
      sv('v-id', v.id_ml||''); sv('v-tienda', v.tienda_id||'');
      sv('v-fecha', v.fecha_venta||hoy());
      sv('v-tel', v.telefono||'');
      sv('v-udes', v.udes||1);
      sv('v-nota', v.nota||'');
      sv('v-envio-tipo', v.envio_tipo||'aguachica');
      sv('v-envio-validado', v.envio_validado ? '1' : '0');
      const trm = v.trm || getDolarComprasConfigurado();
      const copVenta = v.precio_cop || (v.precio_usd ? v.precio_usd * trm : '');
      sv('v-cop-venta', copVenta || '');
      sv('v-trm', trm);  // Usar el TRM guardado en la venta, no el actual
      // El costo se muestra en la moneda en que se escribió
      if (v.costo_moneda === 'cop' && v.costo_cop_ingresado) { _vCostoMoneda('cop', true); sv('v-costo-val', v.costo_cop_ingresado); }
      else { _vCostoMoneda('usd', true); sv('v-costo-val', v.costo_usd||''); }
      // Si el envío está validado, mostrar el valor real; si no, el estimado original
      sv('v-envio-int-usd', v.envio_validado && v.envio_real_cop ? v.envio_real_cop : (v.envio_int_usd||''));
      // Financiación
      sv('v-fuente-pago', v.fuente_pago||''); sv('v-monto-pago', v.monto_pago||'');
      sv('v-ref-pago', v.ref_pago||'');
      // Validación envío
      sv('v-envio-estimado', v.envio_estimado_cop||'');
      sv('v-envio-real',     v.envio_real_cop||'');
      sv('v-envio-validado', v.envio_validado ? '1' : '0');
      setTimeout(_toggleEnvioLock, 0);
      // Ingresos extra / Gastos extra — clonar desde la venta persistida
      _mvExtras = {
        ingreso: (Array.isArray(v.ingresos_extra) ? v.ingresos_extra : []).map(i => ({ ...i })),
        gasto:   (Array.isArray(v.gastos_extra)   ? v.gastos_extra   : []).map(g => ({ ...g })),
      };
    }
  } else {
    ['v-id','v-tel','v-costo-val','v-envio-int-usd','v-cop-venta','v-nota','v-fuente-pago'].forEach(i=>sv(i,''));
    _vCostoMoneda(_vCostoMonedaPreferida(), true);
    sv('v-fecha', hoy()); sv('v-udes',1);
    sv('v-envio-tipo','aguachica');
    sv('v-envio-validado','0');
    _mvExtras = { ingreso: [], gasto: [] };
    setTimeout(_toggleEnvioLock, 0);
    // Prellenar TRM con el dólar fijo configurado en BD
    sv('v-trm', getDolarComprasConfigurado());
    // Actualizar badge del TRM
    const badge = document.getElementById('trm-auto-badge');
    if(badge) {
      const desdeBD = parseFloat((_cache.ajustes||{}).dolar_compras_cop) > 0;
      badge.textContent = desdeBD ? 'FIJO BD' : 'MANUAL';
      badge.style.background = desdeBD ? 'var(--green-bg)' : 'var(--yellow-bg)';
      badge.style.color      = desdeBD ? 'var(--green)'    : 'var(--yellow)';
    }
  }
  _renderExtrasList('ingreso');
  _renderExtrasList('gasto');
  recalcVenta();
  openModal('modal-venta');

  // Show/hide tabs depending on edit mode (el resumen de ganancia junto a ellas
  // siempre queda visible, tenga o no pestaña de "Envío Externo" disponible)
  const tabsBtnsEl = document.getElementById('mv-tabs-buttons');
  if (tabsBtnsEl) tabsBtnsEl.style.display = id ? 'flex' : 'none';
  _mvTab('venta', true);
  if (id) _loadLinkedEnvio(id);

  // Show/hide optional fields based on config
  await _cargarConfigVentas();
  const _vForCfg = id ? (await DB.ventas()).find(x=>x.id===id) : null;
  _aplicarConfigCamposVenta(_vForCfg);

  // Show simple mes cerrado notice
  const avisoEl = document.getElementById('v-mes-cerrado-aviso');
  if (avisoEl) {
    if (id && _vForCfg?.fecha_venta) {
      const cerrado = await _esMesCerrado(_vForCfg.fecha_venta);
      if (cerrado) {
        const [y,m] = _vForCfg.fecha_venta.split('-');
        const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        avisoEl.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        <strong>${meses[parseInt(m)-1]} ${y} está cerrado.</strong> Cualquier cambio que afecte la ganancia aparecerá como diferencia en el cierre de ese mes. Puedes aplicarla al mes en curso desde Finanzas.`;
        avisoEl.style.display = '';
      } else {
        avisoEl.style.display = 'none';
      }
    } else {
      avisoEl.style.display = 'none';
    }
  }
}

function _actualizarCabeceraVentas() {
  const tr = document.getElementById('ventas-thead-tr');
  if (!tr) return;
  const th = (txt, extra='') => `<th style="position:sticky;top:0;z-index:2;background:#f3f8f8;${extra}">${txt}</th>`;
  tr.innerHTML =
    th('#') +
    th('Tienda') +
    th('ID Venta ML', 'text-align:center;') +
    (_vCfg.nombre        ? th('Nombre') : '') +
    (_vCfg.telefono      ? th('Teléfono') : '') +
    (_vCfg.contraentrega ? th('CE', 'text-align:center;') : '') +
    th('Valor COP') +
    th('USD') +
    th('TRM') +
    th('Importadora', 'text-align:center;') +
    th('Valor Envío', 'text-align:center;') +
    th('Costo Total') +
    th('Ganancia') +
    th('Estado') +
    th('');
}

function _aplicarConfigCamposVenta(v) {
  const mostrar = (wrapId, val) => {
    const el = document.getElementById(wrapId);
    if (el) el.style.display = val ? '' : 'none';
  };
  mostrar('v-wrap-nombre',        _vCfg.nombre);
  mostrar('v-wrap-telefono',      _vCfg.telefono);
  mostrar('v-wrap-contraentrega', _vCfg.contraentrega);
  if (v) {
    if (_vCfg.nombre)        sv('v-nombre',        v.nombre_cliente || '');
    if (_vCfg.contraentrega) document.getElementById('v-contraentrega').checked = !!v.contraentrega;
  } else {
    sv('v-nombre', '');
    const chk = document.getElementById('v-contraentrega');
    if (chk) chk.checked = false;
  }
}

function _mvTab(tab, skipAnim) {
  const bodyVenta  = document.getElementById('mv-body-venta');
  const bodyEnvio  = document.getElementById('mv-body-envio');
  const wrap       = document.getElementById('mv-body-wrap');
  const btnVenta   = document.getElementById('mv-tab-venta');
  const btnEnvio   = document.getElementById('mv-tab-envio');
  const btnGuardar = document.getElementById('mv-btn-guardar');
  if (!bodyVenta) return;
  const isVenta = tab === 'venta';
  const showEl  = isVenta ? bodyVenta : bodyEnvio;
  const hideEl  = isVenta ? bodyEnvio : bodyVenta;

  btnVenta.style.borderBottomColor = isVenta ? 'var(--teal)' : 'transparent';
  btnVenta.style.color  = isVenta ? 'var(--teal)' : 'var(--text2)';
  btnVenta.style.fontWeight = isVenta ? '600' : '500';
  btnEnvio.style.borderBottomColor = !isVenta ? 'var(--teal)' : 'transparent';
  btnEnvio.style.color  = !isVenta ? 'var(--teal)' : 'var(--text2)';
  btnEnvio.style.fontWeight = !isVenta ? '600' : '500';
  if (btnGuardar) {
    btnGuardar.textContent = isVenta ? 'Guardar Venta' : 'Guardar Envío';
    btnGuardar.onclick = isVenta ? saveVenta : _saveMvEnvio;
  }

  // skipAnim: al abrir el modal no hay nada que animar todavía (evita un
  // salto raro mezclado con la animación de apertura del propio modal)
  if (skipAnim || !wrap) {
    showEl.style.display = '';
    hideEl.style.display = 'none';
    return;
  }

  _mvAnimarCambioTab(showEl, hideEl, wrap);
}

// Cambia de pestaña con una transición suave de alto (sin "seco"/brusco) y un
// cross-fade del contenido, en vez de un display:none/'' instantáneo que hace
// que el modal cambie de tamaño de golpe.
function _mvAnimarCambioTab(showEl, hideEl, wrap) {
  if (!showEl || !hideEl) return;
  // Ya está mostrando el destino — nada que animar
  if (getComputedStyle(showEl).display !== 'none') return;
  if (!wrap) { showEl.style.display = ''; hideEl.style.display = 'none'; return; }

  const startH = wrap.offsetHeight;

  // Medir el alto natural del contenido destino sin mostrarlo todavía
  showEl.style.visibility = 'hidden';
  showEl.style.position   = 'absolute';
  showEl.style.top = '0'; showEl.style.left = '0'; showEl.style.right = '0';
  showEl.style.display = 'block';
  const maxAllowed = window.innerHeight * 0.95 - 210;
  const targetH = Math.max(60, Math.min(showEl.scrollHeight, maxAllowed));
  showEl.style.position   = '';
  showEl.style.visibility = '';
  showEl.style.display    = 'none';

  wrap.style.height = startH + 'px';
  wrap.style.overflow = 'hidden';
  void wrap.offsetHeight; // forzar reflow antes de animar

  requestAnimationFrame(() => {
    wrap.style.transition = 'height .28s cubic-bezier(.4,0,.2,1)';
    wrap.style.height = targetH + 'px';

    hideEl.style.transition = 'opacity .16s ease';
    hideEl.style.opacity = '0';

    setTimeout(() => {
      hideEl.style.display = 'none';
      hideEl.style.opacity = '';
      hideEl.style.transition = '';

      showEl.style.opacity = '0';
      showEl.style.display = 'block';
      void showEl.offsetHeight; // forzar reflow antes del fade-in
      showEl.style.transition = 'opacity .22s ease';
      showEl.style.opacity = '1';
    }, 160);

    setTimeout(() => {
      wrap.style.transition = '';
      wrap.style.height = '';
      wrap.style.overflow = '';
      showEl.style.transition = '';
      showEl.style.opacity = '';
    }, 300);
  });
}

// Arma el select "Fuente de pago" del envío externo únicamente con las billeteras
// configuradas en Finanzas (sin valores fijos en el código).
async function _populateMvsFuente(selected) {
  const sel = document.getElementById('mvs-fuente');
  if (!sel) return;
  const [billeteras, tiendas, ajustes, saldos] = await Promise.all([DB.billeteras(), DB.tiendas(), DB.ajustes(), DB.saldos()]);
  const activas = billeteras.filter(b => b.activa !== false && !saldos['_oculta_'+b.id]);
  const saldoTxt = key => fmt(parseFloat(saldos[key])||0);
  let opts = [
    ...(saldos['_oculta_skydropx'] ? [] : [`<option value="skydropx">Skydropx (saldo propio) — ${saldoTxt('skydropx')}</option>`]),
    ...tiendas.filter(t => !saldos['_oculta_mercadopago_'+t.id]).map(t => `<option value="mercadopago_${t.id}">MP · ${t.nombre} — ${saldoTxt('mercadopago_'+t.id)}</option>`),
    ...activas.map(b => `<option value="${b.id}">${b.nombre} — ${saldoTxt(b.id)}</option>`),
  ];
  // Si la fuente seleccionada (p.ej. al editar) es una billetera oculta o desactivada, mantenerla visible
  if (selected && !opts.some(o => o.includes(`value="${selected}"`))) {
    if (selected === 'skydropx') {
      opts.push(`<option value="skydropx">Skydropx (oculta) — ${saldoTxt('skydropx')}</option>`);
    } else if (selected.startsWith('mercadopago_')) {
      const t = tiendas.find(x => 'mercadopago_'+x.id === selected);
      if (t) opts.push(`<option value="${selected}">MP · ${t.nombre} (oculta) — ${saldoTxt(selected)}</option>`);
    } else {
      const bDesact = billeteras.find(b => b.id === selected);
      if (bDesact) opts.push(`<option value="${bDesact.id}">${bDesact.nombre} (${bDesact.activa===false?'desactivada':'oculta'}) — ${saldoTxt(selected)}</option>`);
    }
  }
  sel.innerHTML = opts.join('');
  const defaultWallet = (ajustes && ajustes.billetera_default_envios) || '';
  if (selected && Array.from(sel.options).some(o => o.value === selected)) {
    sel.value = selected;
  } else if (defaultWallet && Array.from(sel.options).some(o => o.value === defaultWallet)) {
    sel.value = defaultWallet;
  }
}

// Refresca en vivo el select de fuente de pago del envío externo (registro desde la venta)
// cuando cambian los saldos, preservando la selección actual.
function _refrescarMvsFuenteEnVivo() {
  const sel = document.getElementById('mvs-fuente');
  if (sel) _populateMvsFuente(sel.value);
}

function _mvNuevoEnvio() {
  window._mvEnvioId = null;
  sv('mvs-fecha', hoy());
  sv('mvs-num-guia', '');
  sv('mvs-transportadora', 'Servientrega');
  sv('mvs-valor', '');
  sv('mvs-estado', 'Pendiente');
  sv('mvs-producto', '');
  _populateMvsFuente();
  const statusEl = document.getElementById('mv-envio-status');
  if (statusEl) statusEl.innerHTML = '<span style="font-size:11px;background:var(--yellow-bg);color:var(--yellow);padding:3px 10px;border-radius:20px;font-weight:600;border:1px solid #f0c040;">Nuevo envío externo — sin guardar</span>';
  const errEl = document.getElementById('mv-envio-err');
  if (errEl) errEl.textContent = '';
  const inp = document.getElementById('mvs-num-guia');
  if (inp) setTimeout(() => inp.focus(), 50);
}

async function _editarEnvioDeVenta(id) {
  const envios = await DB.envios_sky();
  const e = envios.find(x => x.id === id);
  if (!e) return;
  window._mvEnvioId = e.id;
  sv('mvs-fecha', e.fecha || hoy());
  sv('mvs-num-guia', e.num_guia || '');
  sv('mvs-transportadora', e.transportadora || '');
  sv('mvs-valor', e.valor || '');
  sv('mvs-estado', e.estado || 'Pendiente');
  sv('mvs-producto', e.producto || '');
  await _populateMvsFuente(e.fuente_pago || '');
  const statusEl = document.getElementById('mv-envio-status');
  if (statusEl) statusEl.innerHTML = '<span style="font-size:11px;background:var(--teal-bg);color:var(--teal);padding:3px 10px;border-radius:20px;font-weight:600;border:1px solid rgba(0,137,123,.2);">Editando envío existente</span>';
}

async function _loadLinkedEnvio(ventaId) {
  window._mvEnvioId = null; // evitar arrastrar estado de una venta anterior
  const ventas = await DB.ventas();
  const v = ventas.find(x => x.id === ventaId);
  const idMl = v?.id_ml || ventaId;
  const envios = await DB.envios_sky();
  const enviosVenta = envios
    .filter(e => e.num_venta === idMl || e.num_venta === ventaId)
    .sort((a,b) => (b.fecha_registro||b.creado||'').localeCompare(a.fecha_registro||a.creado||''));
  const statusEl = document.getElementById('mv-envio-status');
  const listaEl  = document.getElementById('mv-envios-lista');
  const badgeEl  = document.getElementById('mv-envio-count-badge');

  await _populateMvsFuente();

  if (badgeEl) {
    if (enviosVenta.length) { badgeEl.textContent = String(enviosVenta.length); badgeEl.style.display = 'inline-block'; }
    else { badgeEl.style.display = 'none'; }
  }

  // Aviso de mes cerrado
  const mesCerrado = await _esMesCerrado(v?.fecha_venta);
  let avisoHtml = '';
  if (mesCerrado) {
    const mesNombre = v?.fecha_venta ? (() => {
      const [y,m] = v.fecha_venta.split('-');
      const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
      return meses[parseInt(m)-1] + ' ' + y;
    })() : '';
    avisoHtml = `<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 14px;font-size:12px;color:#9a3412;margin-top:4px;">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <strong>${mesNombre} está cerrado.</strong> El costo de este envío se sumará automáticamente a los gastos extra de la venta y aparecerá como diferencia en Finanzas.
    </div>`;
  }

  // Lista de envíos ya registrados para esta venta + botón para agregar otro
  if (listaEl) {
    let html = '';
    if (enviosVenta.length) {
      html += `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:var(--text3);margin-bottom:6px;">
        ${enviosVenta.length} envío${enviosVenta.length!==1?'s':''} externo${enviosVenta.length!==1?'s':''} registrado${enviosVenta.length!==1?'s':''}
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px;">
        ${enviosVenta.map(e => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;">
            <div style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">
              <strong>${e.num_guia || 'Sin guía'}</strong>${e.producto ? ' · ' + e.producto : ''}
              <span class="c-dim"> · ${fmt(e.valor)}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" style="font-size:10px;padding:2px 8px;flex-shrink:0;" onclick="_editarEnvioDeVenta('${e.id}')">Editar</button>
          </div>`).join('')}
      </div>`;
    }
    html += `<button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;margin-bottom:12px;" onclick="_mvNuevoEnvio()">+ Registrar otro envío externo</button>`;
    listaEl.innerHTML = html;
  }

  if (enviosVenta.length) {
    // Cargar el más reciente por defecto al abrir
    const e = enviosVenta[0];
    window._mvEnvioId = e.id;
    sv('mvs-fecha', e.fecha || hoy());
    sv('mvs-num-venta', e.num_venta || idMl);
    sv('mvs-num-guia', e.num_guia || '');
    sv('mvs-transportadora', e.transportadora || '');
    sv('mvs-valor', e.valor || '');
    sv('mvs-estado', e.estado || 'Pendiente');
    sv('mvs-producto', e.producto || '');
    await _populateMvsFuente(e.fuente_pago);
    if (statusEl) statusEl.innerHTML = '<span style="font-size:11px;background:var(--teal-bg);color:var(--teal);padding:3px 10px;border-radius:20px;font-weight:600;border:1px solid rgba(0,137,123,.2);">Editando el envío más reciente</span>';
  } else {
    sv('mvs-fecha', hoy());
    sv('mvs-num-venta', idMl);
    sv('mvs-num-guia', '');
    sv('mvs-transportadora', 'Servientrega');
    sv('mvs-valor', '');
    sv('mvs-estado', 'Pendiente');
    sv('mvs-producto', '');
    if (statusEl) statusEl.innerHTML = '<span style="font-size:11px;background:var(--yellow-bg);color:var(--yellow);padding:3px 10px;border-radius:20px;font-weight:600;border:1px solid #f0c040;">Sin envío externo registrado</span>';
  }

  const avisoCerradoEl = document.getElementById('mv-envio-aviso-cerrado');
  if (avisoCerradoEl) avisoCerradoEl.innerHTML = avisoHtml;
}

async function _saveMvEnvio() {
  const valor = _parseNum(document.getElementById('mvs-valor').value) || 0;
  const fecha = document.getElementById('mvs-fecha').value || hoy();
  const num_venta = document.getElementById('mvs-num-venta').value.trim();
  const num_guia = document.getElementById('mvs-num-guia').value.trim();
  const transport = document.getElementById('mvs-transportadora').value || 'Servientrega';
  const estado = document.getElementById('mvs-estado').value || 'Pendiente';
  const producto = (document.getElementById('mvs-producto')?.value || '').trim();
  const fuente = document.getElementById('mvs-fuente').value || 'skydropx';
  const id = window._mvEnvioId || uid();
  const esNuevo = !window._mvEnvioId;
  const ts = new Date().toISOString();

  // Capturar el registro anterior para no descontar dos veces el saldo al editar
  const enviosPrev = await DB.envios_sky();
  const anterior = enviosPrev.find(e => e.id === id);
  const valorAnterior  = anterior ? (parseFloat(anterior.valor)||0) : 0;
  const fuenteAnterior = anterior ? (anterior.fuente_pago || null) : null;

  await DB.upsertEnvioSky({id, fecha, num_venta, num_guia, transportadora: transport, estado, valor, producto, fuente_pago: fuente, fecha_registro: ts, ...(esNuevo?{creado:ts}:{})});

  // ── Movimiento de caja: se descuenta una sola vez; al editar se ajusta la diferencia ──
  const saldos = await DB.saldos();
  if (!esNuevo && fuenteAnterior) {
    saldos[fuenteAnterior] = (parseFloat(saldos[fuenteAnterior])||0) + valorAnterior;
  }
  saldos[fuente] = (parseFloat(saldos[fuente])||0) - valor;
  await DB.saveSaldos(saldos);

  // Determinar si el mes de la venta ya está cerrado
  const ventas = await DB.ventas();
  const venta = ventas.find(v => v.id === _editVentaId || v.id_ml === num_venta);
  const mesCerrado = await _esMesCerrado(venta?.fecha_venta);
  // Motivo del gasto extra: "número de guía -- producto"
  const motivoGasto = `${num_guia || 'Sin guía'} -- ${producto || 'Sin producto'}`;

  // El costo del envío externo ya no se escribe en ningún campo único de la venta:
  // siempre se agrega/actualiza como una entrada de "Gastos extra" (valor + motivo),
  // tanto si el mes está abierto como si ya está cerrado (en ese caso además queda
  // como diferencia detectable del cierre).
  if (venta) {
    venta.gastos_extra = Array.isArray(venta.gastos_extra) ? venta.gastos_extra : [];
    const idx = venta.gastos_extra.findIndex(g => g._sky_id === id);
    if (idx >= 0) {
      venta.gastos_extra[idx].valor  = valor;
      venta.gastos_extra[idx].motivo = motivoGasto;
    } else {
      venta.gastos_extra.push({ id: uid(), valor, motivo: motivoGasto, fecha: ts, _sky_id: id });
    }
    await DB.upsertVenta(venta);
    // Mantener sincronizado el estado en memoria del tab "Venta" para que
    // "Guardar Venta" no sobrescriba este gasto recién agregado.
    _mvExtras.gasto = venta.gastos_extra.map(g => ({ ...g }));
    _renderExtrasList('gasto');
    recalcVenta();
  }
  await DB.upsertMovimiento({
    id: 'sky_' + id, fecha: mesCerrado ? hoy() : fecha, tipo: 'egreso', fuente, valor,
    concepto: `Envío externo${num_venta ? ' · ' + num_venta : ''}${num_guia ? ' · ' + num_guia : ''}`,
    notas: `Transportadora: ${transport}${producto ? '. Producto: ' + producto : ''}${mesCerrado ? '. Venta de un mes cerrado — el costo se sumó a gastos extra de la venta y quedará como diferencia en Finanzas.' : ''}`,
    fecha_registro: ts, _sky_id: id,
  });
  if (mesCerrado) showToast('Mes cerrado — el costo se agregó a gastos extra de la venta', 'info', 4200);

  window._mvEnvioId = id;
  showToast(esNuevo ? 'Envío registrado' : 'Envío actualizado', 'success', 2000);
  if (typeof _renderEnviosSkyPanel === 'function') _renderEnviosSkyPanel();
  // Capturar valores actuales ANTES del render para que la animación parta de ahí
  const _ganEl = document.getElementById('vg-total-gan');
  const _ingEl = document.getElementById('vg-total-ing');
  const _cosEl = document.getElementById('vg-total-cos');
  if (_ganEl) _ganEl.dataset.animFrom = _ganEl.textContent;
  if (_ingEl) _ingEl.dataset.animFrom = _ingEl.textContent;
  if (_cosEl) _cosEl.dataset.animFrom = _cosEl.textContent;
  await renderVentasGanancias();
  // Refrescar la lista/contador de envíos de esta venta y dejar el formulario listo para otro envío
  if (_editVentaId) await _loadLinkedEnvio(_editVentaId);
  _mvNuevoEnvio();
}

// _esMesCerrado defined in core.js

function recalcVenta() {
  const copVenta = _parseNum(gv('v-cop-venta'))    || 0;
  const trm      = _parseNum(gv('v-trm')) || getDolarComprasConfigurado();
  const costoUsd = _vCostoUsd(trm);
  const envioVal = _parseNum(gv('v-envio-int-usd')) || 0;
  const udes     = _parseNum(gv('v-udes'))           || 1;
  const envTipo  = gv('v-envio-tipo');

  // Costo producto: USD × TRM
  const costoCOP = costoUsd * trm;
  _vCostoEquivalente(costoUsd, trm);

  // Envío: ahora TODOS los tipos ingresan en COP en el registro
  const envioIntCOP = envioVal; // ya es COP para todos

  // Actualizar label del campo según tipo
  const lblEnvio = document.getElementById('lbl-envio-int');
  if(lblEnvio) {
    lblEnvio.textContent = envTipo === 'servientrega'
      ? 'Envío Servientrega (COP$) — estimado'
      : 'Precio envío internacional (COP$)';
    const envInputEl = document.getElementById('v-envio-int-usd');
    if(envInputEl) {
      envInputEl.step        = '1';
      envInputEl.placeholder = '0';
    }
  }

  const ingresosExtraTotal = _extrasTotal('ingreso');
  const gastosExtraTotal   = _extrasTotal('gasto');

  const totalV = copVenta + ingresosExtraTotal;
  const totalC = costoCOP + envioIntCOP + gastosExtraTotal;
  const gan    = totalV - totalC;
  const mar    = totalV > 0 ? (gan / totalV) * 100 : 0;

  // Resultado compacto — animado: sube o baja desde el valor que ya se veía en pantalla,
  // nunca desde cero ni "al azar" (ver _countUp en core.js).
  const ganEl = document.getElementById('c-rv-gan');
  const totEl = document.getElementById('c-rv-total');
  const cosEl = document.getElementById('c-total-costos');
  const marEl = document.getElementById('c-rv-margen');
  if(ganEl) { _countUp(ganEl, gan); ganEl.style.color = gan >= 0 ? 'var(--green)' : 'var(--red)'; }
  if(totEl)  _countUp(totEl, totalV);
  if(cosEl)  _countUp(cosEl, totalC);
  if(marEl)  marEl.textContent  = fmtP(mar);

  // Sincronizar campos hidden
  const elEstimado = document.getElementById('v-envio-estimado');
  if(elEstimado) elEstimado.value = Math.round(envioIntCOP) || '';

  // El monto a descontar de la fuente de pago es SOLO el costo del producto,
  // nunca el envío (el envío se descuenta al pagarlo desde el módulo Envíos).
  const elMontoPago = document.getElementById('v-monto-pago');
  if(elMontoPago) elMontoPago.value = Math.round(costoCOP) || '';
  if(typeof recalcFuente === 'function') recalcFuente();
}

// ── Costo del producto: se puede escribir en USD o en COP ──
// Siempre se guarda costo_usd (lo que usa el resto del sistema). Si se escribió en
// pesos, costo_usd = pesos / TRM, así costo_usd × TRM da exactamente los pesos escritos.
let _vCostoMonedaSel = 'usd';
function _vCostoMonedaPreferida() {
  try { return localStorage.getItem('venta_costo_moneda') === 'cop' ? 'cop' : 'usd'; } catch (e) { return 'usd'; }
}
function _vCostoUsd(trm) {
  const val = _parseNum(gv('v-costo-val')) || 0;
  if (_vCostoMonedaSel !== 'cop') return val;
  return trm > 0 ? val / trm : 0;
}
// Cambia la moneda del campo. Si ya había un valor, lo convierte para que el costo no cambie.
function _vCostoMoneda(m, sinConvertir) {
  const antes = _vCostoMonedaSel;
  _vCostoMonedaSel = m === 'cop' ? 'cop' : 'usd';
  document.querySelectorAll('#v-costo-moneda button').forEach(b => b.classList.toggle('on', b.dataset.m === _vCostoMonedaSel));
  const inp = document.getElementById('v-costo-val');
  if (inp) inp.placeholder = _vCostoMonedaSel === 'cop' ? '0' : '0.00';
  if (!sinConvertir && antes !== _vCostoMonedaSel) {
    const trm = _parseNum(gv('v-trm')) || getDolarComprasConfigurado();
    const val = _parseNum(gv('v-costo-val')) || 0;
    if (val && trm > 0) sv('v-costo-val', _vCostoMonedaSel === 'cop'
      ? Math.round(val * trm).toLocaleString('es-CO')
      : (Math.round(val / trm * 100) / 100).toFixed(2));
    try { localStorage.setItem('venta_costo_moneda', _vCostoMonedaSel); } catch (e) {}
    Sonido.play('filtro');
    recalcVenta();
  }
}
// Equivalencia en la otra moneda, debajo del campo
function _vCostoEquivalente(costoUsd, trm) {
  const el = document.getElementById('v-costo-eq');
  if (!el) return;
  if (!costoUsd) { el.textContent = ''; return; }
  el.textContent = _vCostoMonedaSel === 'cop'
    ? `≈ US$ ${costoUsd.toFixed(2)} con TRM ${Math.round(trm).toLocaleString('es-CO')}`
    : `≈ COP ${fmt(Math.round(costoUsd * trm))}`;
}

function getDolarComprasConfigurado() {
  // Primero intenta desde el cache de Firebase (ajustes), luego localStorage como fallback
  const ajustes = _cache.ajustes || {};
  const fromDB  = parseFloat(ajustes.dolar_compras_cop);
  if(fromDB > 0) return fromDB;
  const fromLocal = parseFloat(localStorage.getItem('dolar_compras_cop'));
  return fromLocal > 0 ? fromLocal : TRM_ACTUAL || 3800;
}

async function guardarDolarCompras() {
  const val = parseFloat(document.getElementById('cfg-dolar-compras').value) || 0;
  if(val <= 0) {
    alert('Ingresa un valor válido para el dólar.');
    return;
  }
  const btn = document.querySelector('[onclick="guardarDolarCompras()"]');
  if(btn) { btn.textContent = 'Guardando...'; btn.disabled = true; }
  try {
    const ajustes = await DB.ajustes();
    ajustes.dolar_compras_cop = val;
    await DB.saveAjustes(ajustes);
    // También guardar en localStorage como respaldo offline
    localStorage.setItem('dolar_compras_cop', val);
    // Actualizar badge en modal de venta
    const badge = document.getElementById('trm-auto-badge');
    if(badge) { badge.textContent = 'FIJO BD'; badge.style.background = 'var(--green-bg)'; badge.style.color = 'var(--green)'; }
    showToast('Dólar actualizado: $ ' + Number(val).toLocaleString('es-CO'), 'success');
    Sonido.play('dolar');
    await cargarDolarComprasEnConfig();
  } catch(e) {
    console.error(e);
    showToast('Error al guardar. Verifica Firebase.', 'error');
  } finally {
    if(btn) { btn.textContent = 'Guardar'; btn.disabled = false; }
  }
}

async function cargarDolarComprasEnConfig() {
  // Cargar desde BD (cache) con fallback a localStorage
  const el = document.getElementById('cfg-dolar-compras');
  if(!el) return;
  const ajustes = await DB.ajustes();
  const val = parseFloat(ajustes.dolar_compras_cop) || parseFloat(localStorage.getItem('dolar_compras_cop')) || '';
  el.value = val || '';
  // Mostrar origen del valor
  const infoEl = document.getElementById('cfg-dolar-origen');
  if(infoEl) {
    if(ajustes.dolar_compras_cop > 0) {
      infoEl.textContent = `Valor guardado en Firebase: $ ${Number(ajustes.dolar_compras_cop).toLocaleString('es-CO')}`;
      infoEl.style.color = 'var(--green)';
    } else {
      infoEl.textContent = `Sin valor en BD — usando TRM del día: $ ${Number(TRM_ACTUAL).toLocaleString('es-CO')}`;
      infoEl.style.color = 'var(--yellow)';
    }
  }
}

async function saveVenta() {
  const _saveBtn = document.getElementById('mv-btn-guardar');
  if (_saveBtn) { _saveBtn.disabled = true; _saveBtn.textContent = 'Guardando...'; }
  try {
  const tienda   = gv('v-tienda');
  const copVenta = _parseNum(gv('v-cop-venta')) || 0;
  if(!tienda)    { alert('Selecciona una tienda.'); return; }
  //if(!copVenta)  { alert('Ingresa el precio de venta en COP.'); return; }
  const producto = ''; // campo eliminado del formulario

  const _ventasActuales = await DB.ventas();
  const ventaExistente = _editVentaId ? _ventasActuales.find(x => x.id === _editVentaId) : null;
  const trm       = _parseNum(gv('v-trm')) || TRM_ACTUAL;
  const envioTipo = gv('v-envio-tipo');
  const envioVal  = _parseNum(gv('v-envio-int-usd'))||0;
  const envioReal = _parseNum(gv('v-envio-real'))||0;

  // Calcular envio en COP: ahora todos los tipos ingresan en COP en el registro
  const envioEstimadoCOP = envioVal; // ya es COP para todos (Servientrega también)
  const envioFinalCOP    = envioReal > 0 ? envioReal : envioEstimadoCOP;

  const fuentePago = gv('v-fuente-pago');
  const montoPago  = _parseNum(gv('v-monto-pago'))||0;
  const costoUsd   = _vCostoUsd(trm);
  const costoCOP   = costoUsd * trm;
  const costoEnCop = _vCostoMonedaSel === 'cop';

  await DB.upsertVenta({
    id:            _editVentaId || uid(),
    id_ml:         gv('v-id').trim(),
    tienda_id:     tienda,
    fecha_venta:   gv('v-fecha'),
    fecha_entrega: gv('v-fecha-entrega'),
    cliente:       gv('v-cliente').trim(),
    telefono:      gv('v-tel').trim(),
    producto,
    udes:          _parseNum(gv('v-udes'))||1,
    envio_tipo:    envioTipo,
    precio_cop:    copVenta,
    precio_usd:    trm > 0 ? copVenta / trm : 0,
    trm,
    precio_venta:  copVenta,
    costo_usd:     costoUsd,
    costo_moneda:  costoEnCop ? 'cop' : 'usd',            // en qué moneda se escribió el costo
    costo_cop_ingresado: costoEnCop ? _parseNum(gv('v-costo-val')) || 0 : null,
    envio_int_usd: envioVal,            // en COP para todos los tipos (registro inicial)
    envio_int_es_cop: true,             // siempre COP al registrar
    envio_estimado_cop: envioEstimadoCOP,
    envio_real_cop:     envioReal,
    envio_validado:     gv('v-envio-validado') === '1',
    envio_pagado: envioTipo === 'servientrega'
      ? (gv('v-envio-validado') === '1')   // si es Servientrega, pagado = exactamente lo que diga validado
      : (ventaExistente?.envio_pagado || false),
    fuente_pago:   fuentePago,
    monto_pago:    montoPago,
    ref_pago:      gv('v-ref-pago').trim(),
    nota:          gv('v-nota').trim(),
    nombre_cliente: _vCfg.nombre ? gv('v-nombre').trim() : undefined,
    contraentrega:  _vCfg.contraentrega ? (document.getElementById('v-contraentrega')?.checked || false) : undefined,
    estado:        _editVentaId ? ((await DB.ventas()).find(x=>x.id===_editVentaId)?.estado || 'pendiente') : 'pendiente',
    fecha_registro: ventaExistente?.fecha_registro || new Date().toISOString(),
    fecha_actualizacion: _editVentaId ? new Date().toISOString() : undefined,
    ingresos_extra: _extrasLimpios('ingreso'),
    gastos_extra:   _extrasLimpios('gasto'),
  });



  // Registrar egreso automático si se indicó fuente de pago
  if(fuentePago && montoPago > 0 && !_editVentaId) {
    // Descontar del saldo de la fuente de pago (gasto en producto)
    const saldos = await DB.saldos();
    saldos[fuentePago] = (parseFloat(saldos[fuentePago])||0) - montoPago;
    await DB.saveSaldos(saldos);

    await DB.upsertMovimiento({
      id: uid(), fecha: gv('v-fecha'), tipo:'egreso',
      fuente: fuentePago, valor: montoPago,
      concepto: `Compra · Tienda ${tienda} · ${gv('v-id')||'sin ID'}`.slice(0,60),
      notas: `Venta ${gv('v-id')||'—'} · costo $${costoUsd} USD`,
      fecha_registro: new Date().toISOString(),
    });
  }

  // ── Auto-sumar pago de ML al Mercado Pago de la tienda correspondiente ──
  // Si ML pagó (precio_cop > 0), sumarlo al saldo MP de esa tienda
  if(copVenta > 0 && !_editVentaId) {
    const saldos = await DB.saldos();
    const mpKey  = 'mercadopago_' + tienda;
    saldos[mpKey] = (parseFloat(saldos[mpKey])||0) + copVenta;
    // También al mercadopago global
    saldos['mercadopago'] = (parseFloat(saldos['mercadopago'])||0) + copVenta;
    await DB.saveSaldos(saldos);

    await DB.upsertMovimiento({
      id: uid(), fecha: gv('v-fecha'), tipo:'ingreso',
      fuente: 'mercadopago', valor: copVenta,
      concepto: `Pago ML · ${gv('v-id')||'sin ID'}`,
      notas: `Venta ${gv('v-id')||'—'} · Tienda: ${tienda}`,
      fecha_registro: new Date().toISOString(),
    });
  }

  Sonido.play(_editVentaId ? 'guardar' : 'registrar');
  closeModal('modal-venta');
  if (!_editVentaId) showConfirmAnim('venta', false);
  await renderVentasGanancias();
  await updateAlertaBadge();
  // Si se editó desde Pendientes, refrescar sus tarjetas (venta / ganancia)
  if (location.hash === '#problemas' && typeof renderProblemas === 'function') { try { await renderProblemas(); } catch(e){} }
  } catch(err) {
    console.error('saveVenta error:', err);
    showToast('Error al guardar — verifica tu conexión', 'error', 4500);
  } finally {
    if (_saveBtn) { _saveBtn.disabled = false; _saveBtn.textContent = 'Guardar Venta'; }
  }
}
async function renderVentas() {
  _pintarFiltrosVentas();
  await _cargarConfigVentas();
  _actualizarCabeceraVentas();
  const tiendas   = await DB.tiendas();
  let ventas      = await DB.ventas();
  const problemas = await DB.problemas();
  const demorados = (typeof DB.demorados === 'function') ? await DB.demorados() : [];
  // Load closed months to freeze ganancia display
  let _mesesCerrados = new Set();
  try { const cierres = await _getCierres(); cierres.forEach(cl => _mesesCerrados.add(cl.mes)); } catch(e) {}

  // NOTA: el total de "Ganancia" (tarjetas de arriba) lo calcula y escribe
  // EXCLUSIVAMENTE renderVentasGanancias() (incluye ajustes de envíos externos
  // no ligados a una venta y diferencias de meses cerrados). Antes este bloque
  // volvía a calcularlo aquí con una fórmula incompleta (sin esos ajustes) y lo
  // sobrescribía — como renderVentasGanancias() llama a renderVentas() sin
  // esperarlo, ambos cálculos competían por el mismo elemento y el que
  // terminaba último "ganaba", mostrando a veces un total inflado que sólo se
  // corregía al actualizar la página. Ver renderVentasGanancias() en mod-ventas.js.

  // ── Filtros de tabla ──
  const s      = (document.getElementById('vf-search')?.value  || '').toLowerCase();
  const ft     = document.getElementById('vf-tienda')?.value   || '';
  const fe     = document.getElementById('vf-estado')?.value   || '';
  const fTrans = document.getElementById('vf-trans')?.value    || '';
  const fm     = document.getElementById('vf-mes')?.value      || '';
  const fDesde = document.getElementById('vf-desde')?.value    || '';
  const fHasta = document.getElementById('vf-hasta')?.value    || '';

  const hayFiltro = s || ft || fe || fTrans || fm || fDesde || fHasta;
  const btnLimpiar = document.getElementById('btn-limpiar-ventas');
  if (btnLimpiar) btnLimpiar.style.display = hayFiltro ? 'inline-flex' : 'none';

  // Búsqueda por texto: ignora TODOS los filtros de fecha si hay texto
  if (s) {
    // Incluye el cliente (usuario y nombre); sin distinguir tildes ni mayúsculas
    const _norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = _norm(s);
    // También por los envíos externos de la venta: número de guía nacional y producto
    // escrito al registrar la guía
    const envTexto = {};
    try {
      (await DB.envios_sky()).forEach(e => {
        if (!e.num_venta) return;
        envTexto[e.num_venta] = (envTexto[e.num_venta] || '') + ' ' + [e.num_guia, e.producto].join(' ');
      });
    } catch (e) {}
    ventas = ventas.filter(v => _norm([v.id_ml, v.telefono, v.nota, v.cliente, v.nombre_cliente, v.producto,
      envTexto[v.id_ml], v.id_ml !== v.id ? envTexto[v.id] : ''].join(' ')).includes(q));
  } else {
    // Sin búsqueda: aplicar filtros de período normalmente
    if (fDesde || fHasta) {
      ventas = ventas.filter(v => {
        const f = v.fecha_venta || '';
        if (fDesde && f < fDesde) return false;
        if (fHasta && f > fHasta) return false;
        return true;
      });
    } else if (fm) {
      ventas = ventas.filter(v => v.fecha_venta?.startsWith(fm));
    }
  }
  // Filtros adicionales (tienda, estado, transportadora) aplican siempre
  if (ft) ventas = ventas.filter(v => v.tienda_id === ft);
  if (fe) ventas = ventas.filter(v => v.estado    === fe);
  if (fTrans) ventas = ventas.filter(v => v.envio_tipo === fTrans);

  // Ordenar cronológico → invertir para mostrar más reciente arriba
  ventas.sort((a,b) => {
    const fd = (b.fecha_venta||'').localeCompare(a.fecha_venta||'');
    if (fd !== 0) return fd;
    // Mismo día: más reciente primero por fecha_registro
    return (b.fecha_registro||'').localeCompare(a.fecha_registro||'');
  });
  const ventasConNum  = ventas.map((v,i) => ({ ...v, _num: ventas.length - i }));
  const ventasMostrar = ventasConNum;

  document.getElementById('ventas-count').textContent = `${ventas.length} venta(s) mostrada(s)`;

  // Estilos de color por estado — colores sólidos, letras blancas
  const ESTADO_PILL = {
    pendiente: { bg:'#ffc000', color:'#000', border:'#e0a800' },
    en_camino: { bg:'#70ad47', color:'#fff', border:'#5a9438' },
    entregado: { bg:'#002060', color:'#fff', border:'#001540' },
    cancelado: { bg:'#ff0000', color:'#000', border:'#cc0000' },
    problema:  { bg:'#f9a825', color:'#000', border:'#e08c00' },
    devuelto:  { bg:'#ff00ff', color:'#fff', border:'#cc00cc' },
    error:     { bg:'#006930', color:'#fff', border:'#004d23' },
  };

  document.getElementById('ventas-tbody').innerHTML = ventasMostrar.map((v)=>{
    const t = tiendas.find(x=>x.id===v.tienda_id);
    const c = calcVenta(v);
    const mesCerradoRow = _mesesCerrados.has((v.fecha_venta||'').slice(0,7));
    const gananciaDisplay = c.ganancia;
    const isLoss = gananciaDisplay < 0;
    const envioLabel = { ml:'ML', servientrega:'Servientrega', aguachica:'Aguachica', inventario:'Inventario', otro:'Pendiente' }[v.envio_tipo]||v.envio_tipo||'—';


    return `<tr class="${isLoss?'loss-row':''}" data-vid="${v.id}" onclick="_selectRow(this)">
      <td class="td-mono c-dim" style="text-align:center;">${v._num}</td>
      <td>
        <span style="display:flex;align-items:center;gap:5px;">
          ${t?.foto?`<img src="${t.foto}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;">`:
            `<span class="tienda-dot" style="background:${t?.color||'#aaa'}"></span>`}
          <span style="font-size:13px;font-weight:600;">${t?.nombre||'?'}</span>
        </span>
      </td>
      <td style="text-align:center;">
        <span style="display:inline-flex;align-items:center;justify-content:center;gap:4px;">
          <span class="venta-id" onclick="copiarIdVenta('${v.id_ml||v.id}',this)" title="Clic para copiar ID">${v.id_ml||v.id}</span>
          ${_btnVerEnML(v.id_ml, true)}
        </span>
        <div style="font-size:12px;color:var(--text3);margin-top:3px;text-align:center;">${fmtFecha(v.fecha_venta)}</div>
      </td>
      ${_vCfg.nombre ? `<td style="font-size:12px;">${v.nombre_cliente||'—'}</td>` : ''}
      ${_vCfg.telefono ? `<td class="td-mono c-dim">${v.telefono||'—'}</td>` : ''}
      ${_vCfg.contraentrega ? `<td style="text-align:center;" data-vid-ce="${v.id}">
        ${v.contraentrega
          ? (v.estado==='entregado'
              ? '<span style="font-size:10px;font-weight:700;background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:10px;border:1px solid #6ee7b7;">Contraentrega</span>'
              : '<span style="font-size:10px;font-weight:700;background:#fff7ed;color:#9a3412;padding:2px 8px;border-radius:10px;border:1px solid #fed7aa;">Contraentrega</span>')
          : '<span style="font-size:10px;font-weight:700;background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:10px;border:1px solid #6ee7b7;">Pagó</span>'}
      </td>` : ''}
      <td class="td-mono">${fmt(c.precioCOP)}</td>
      <td class="td-mono">${fmtU(v.costo_usd||0)}</td>
      <td class="td-mono c-dim">${v.trm?fmt(v.trm):'—'}</td>
      <td style="font-size:11px;text-align:center;vertical-align:middle;">
        <span class="badge badge-${v.envio_tipo==='ml'?'en_camino':v.envio_tipo==='servientrega'?'entregado':v.envio_tipo==='aguachica'?'en_camino':''}"
          ${v.envio_tipo==='otro'?`style="background:#f0f0f0;color:#555;border:1px solid #ccc;"`:''}
          ${v.envio_tipo==='inventario'?`style="background:#002060;color:#fff;border:1px solid #001540;"`:''}
        >${envioLabel}</span>
      </td>
      <td style="font-size:11px;text-align:center;vertical-align:middle;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
        ${(v.envio_tipo==='aguachica'||v.envio_tipo==='servientrega') && v.envio_int_usd > 0
          ? v.envio_validado
            ? `<div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--green);">${fmt(v.envio_real_cop||v.envio_estimado_cop)}</div>`
            : `<button class="btn btn-sm" style="font-size:11px;padding:2px 6px;background:var(--yellow-bg);color:var(--yellow);border:1px solid #ffe08a;" onclick="openValidarEnvio('${v.id}')">
                 ${fmt(v.envio_estimado_cop||v.envio_int_usd)}
               </button>`
          : '<span class="c-dim">—</span>'
        }
        ${c.gastosExtra>0?`<div class="mono" style="font-size:10px;color:var(--text3);" title="Gastos extra">+${fmt(c.gastosExtra)}</div>`:''}
        </div>
      </td>
      <td class="td-mono c-dim">${fmt(c.totalCostos)}</td>
      <td class="td-mono" style="color:${isLoss?'#842029':'#198754'};">
        ${fmt(gananciaDisplay)}
      </td>
      <td style="text-align:center;" data-vid-estado="${v.id}" data-envio-tipo="${v.envio_tipo||''}" data-inv="${v.devuelto_en_inventario?'1':'0'}">
        ${_buildEstadoDrop(v.estado||'pendiente',['pendiente','en_camino','entregado','cancelado','problema','devuelto','error'],'_cambiarEstadoVenta',v.id)}
        ${(v.estado==='devuelto' || (v.estado==='cancelado' && ['aguachica','servientrega','inventario'].includes(v.envio_tipo))) ? `<label style="display:flex;align-items:center;justify-content:center;gap:4px;cursor:default;font-size:10.5px;color:#86198f;margin-top:3px;white-space:nowrap;">
          <input type="checkbox" ${v.devuelto_en_inventario?'checked':''} onclick="event.stopPropagation();_toggleDevueltoInventario('${v.id}',this.checked)" style="width:12px;height:12px;cursor:default;flex-shrink:0;">
          En inventario
        </label>` : ''}
      </td>
      <td>
        <div class="actions-cell">
          <button class="btn btn-ghost btn-icon btn-sm" title="Editar" onclick="openModalVenta('${v.id}')"><img src="img/editar.png" alt="Ver" style="width:1rem;height:1rem;object-fit:contain;"></button>
          ${(()=>{ const probsV = problemas.filter(p=>p.venta_id===v.id); const hasProb = probsV.length > 0;
            const solved = hasProb && !probsV.some(p => p.estado === 'abierto');
            const onclick = `openModalProblema('${v.id}')`;
            const btnStyle = !hasProb ? '' : solved ? 'background:#d1f0e0;border-color:#6cc490;' : 'background:#fee2e2;border-color:#fca5a5;';
            const imgFilter = !hasProb ? '' : solved ? 'filter:sepia(1) saturate(4) hue-rotate(80deg);' : 'filter:sepia(1) saturate(5) hue-rotate(-30deg);';
            const btnTitle = !hasProb ? 'Registrar problema' : solved ? `${probsV.length} problema(s) resuelto(s) ✓ — registrar otro` : 'Ver problema activo';
            return `<button class="btn btn-ghost btn-icon btn-sm btn-prob" data-venta-id="${v.id}" title="${btnTitle}" onclick="${onclick}" style="${btnStyle}"><img src="img/advertencia.png" alt="Problema" style="width:1rem;height:1rem;object-fit:contain;${imgFilter}"></button>`; })()}
          ${(()=>{ const dem = demorados.find(d => d.venta_id === v.id && d.estado !== 'entregado');
            const est = dem ? 'background:#fef3c7;border-color:#fcd34d;color:#b45309;' : 'color:var(--text2);';
            return `<button class="btn btn-ghost btn-icon btn-sm btn-dem" data-venta-id="${v.id}" title="${dem ? 'Producto demorado — ver seguimiento' : 'Registrar producto demorado'}" onclick="openModalDemorado('${v.id}')" style="${est}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><polyline points="12 9 12 13 14.5 14.5"/><path d="M9 2h6"/></svg></button>`; })()}
          <button class="btn btn-ghost btn-icon btn-sm" title="Eliminar" onclick="deleteVenta('${v.id}')"><img src="img/eliminar.png" alt="Ver" style="width:1rem;height:1rem;object-fit:contain;"></button>
        </div>
      </td>
    </tr>`;
  }).join('')||'<tr><td colspan="12" class="text-center c-dim" style="padding:40px;">Sin ventas registradas</td></tr>';

  if (typeof _restoreSelectedRow === 'function') _restoreSelectedRow();

}

// Estado change handler for ventas dropdown
function _cambiarEstadoVenta(id, estado) {
  cambiarEstado(id, estado);
  // Actualizar badge de contraentrega en tiempo real
  if (_vCfg.contraentrega) {
    const td = document.querySelector(`td[data-vid-ce="${id}"]`);
    if (td) {
      const span = td.querySelector('span');
      if (span && span.textContent.trim() === 'Contraentrega') {
        if (estado === 'entregado') {
          span.style.background = '#d1fae5';
          span.style.color = '#065f46';
          span.style.borderColor = '#6ee7b7';
        } else {
          span.style.background = '#fff7ed';
          span.style.color = '#9a3412';
          span.style.borderColor = '#fed7aa';
        }
      }
    }
  }
  // Mostrar/ocultar de inmediato la casilla "En inventario", sin esperar a refrescar la página
  _actualizarCheckboxInventarioLive(id, estado);
}

// Inserta, actualiza o quita la casilla "En inventario" de la fila en vivo, según el
// nuevo estado (devuelto, o cancelado con transportadora Aguachica/Servientrega/Inventario).
function _actualizarCheckboxInventarioLive(id, estado) {
  const td = document.querySelector(`td[data-vid-estado="${id}"]`);
  if (!td) return;
  const envioTipo = td.dataset.envioTipo || '';
  const marcado = td.dataset.inv === '1';
  const mostrar = estado === 'devuelto' || (estado === 'cancelado' && ['aguachica','servientrega','inventario'].includes(envioTipo));

  let label = td.querySelector('label');
  if (mostrar) {
    if (!label) {
      label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:4px;cursor:default;font-size:10.5px;color:#86198f;margin-top:3px;white-space:nowrap;';
      label.innerHTML = `<input type="checkbox" style="width:12px;height:12px;cursor:default;flex-shrink:0;" onclick="event.stopPropagation();_toggleDevueltoInventario('${id}',this.checked)"> En inventario`;
      td.appendChild(label);
    }
    const chk = label.querySelector('input');
    if (chk) chk.checked = marcado;
  } else if (label) {
    label.remove();
  }
}

async function _toggleDevueltoInventario(id, checked) {
  const ventas = await DB.ventas();
  const v = ventas.find(x=>x.id===id);
  if(!v) return;
  v.devuelto_en_inventario = !!checked;
  await DB.upsertVenta(v);
  const td = document.querySelector(`td[data-vid-estado="${id}"]`);
  if (td) td.dataset.inv = checked ? '1' : '0';
  showToast(checked ? 'Marcado como en inventario' : 'Desmarcado', 'success', 1500);
}

async function cambiarEstado(id, estado) {
  // Block UI via sync indicator while saving
  _syncStart();
  try {
    const ventas = await DB.ventas();
    const v = ventas.find(x=>x.id===id);
    if(v) {
      v.estado = estado;
      await DB.upsertVenta(v);  // Solo escribe 1 documento, no los 143
      await updateAlertaBadge();
      // Sincronizar estado con envío externo (sky) si existe
      await _sincronizarEstadoEnvioSky(v);
    }
    _syncEnd(true);
  } catch(err) {
    _syncEnd(false);
    console.error('cambiarEstado error:', err);
  }
}

// ── ELIMINAR VENTA CON CÓDIGO DE ACCESO ──
var _pendingDeleteId = null;

function deleteVenta(id) {
  _pendingDeleteId = id;
  const modal = document.getElementById('modal-delete-confirm');
  const input = document.getElementById('delete-code-input');
  const errEl = document.getElementById('delete-code-error');
  errEl.textContent = '';
  input.value = '';
  modal.style.display = 'flex';
  setTimeout(() => input.focus(), 80);
}

function _cancelDeleteVenta() {
  _pendingDeleteId = null;
  document.getElementById('modal-delete-confirm').style.display = 'none';
  document.getElementById('delete-code-input').value = '';
  document.getElementById('delete-code-error').textContent = '';
}

async function _confirmDeleteVenta() {
  const input  = document.getElementById('delete-code-input');
  const errEl  = document.getElementById('delete-code-error');
  const btn    = document.getElementById('delete-confirm-btn');
  const codigo = input.value.trim();

  if(!codigo) { errEl.textContent = 'Ingresa el código de acceso.'; return; }

  btn.textContent = 'Verificando...';
  btn.disabled = true;
  errEl.textContent = '';

  try {
    const snap = await _db.collection('config').doc('auth').get();
    if(!snap.exists) { errEl.textContent = 'No hay código configurado.'; btn.textContent = 'Eliminar'; btn.disabled = false; return; }
    const hashGuardado  = snap.data().hash;
    const hashIngresado = await _hashCode(codigo);

    if(hashIngresado === hashGuardado) {
      await DB.deleteVenta(_pendingDeleteId);
      Sonido.play('eliminar');
      _cancelDeleteVenta();
      await renderVentasGanancias();
      await updateAlertaBadge();
    } else {
      errEl.textContent = 'Código incorrecto. Intenta de nuevo.';
      input.value = '';
      input.focus();
    }
  } catch(e) {
    errEl.textContent = 'Error de conexión. Intenta de nuevo.';
    console.error(e);
  }

  btn.textContent = 'Eliminar';
  btn.disabled = false;
}

var _validarEnvioId = null;
var _validarEnvioEstimado = 0;
var _validarEnvioEsServientrega = false;
var _validarEnvioTRM = 0;
var _validarEnvioMoneda = 'cop'; // 'usd' o 'cop' — solo elegible cuando es Servientrega

async function openValidarEnvio(id) {
  const v = (await DB.ventas()).find(x=>x.id===id);
  if(!v) return;
  const trm = v.trm || TRM_ACTUAL;
  // El estimado siempre está en COP
  const estimado = v.envio_estimado_cop || v.envio_int_usd || 0;
  const esServientrega = v.envio_tipo === 'servientrega';

  _validarEnvioId            = id;
  _validarEnvioEstimado      = estimado;
  _validarEnvioEsServientrega = esServientrega;
  _validarEnvioTRM           = trm;
  _validarEnvioMoneda        = esServientrega ? 'usd' : 'cop';

  document.getElementById('ve-subtitulo').textContent =
    `${esServientrega ? 'Servientrega' : 'Aguachica'} · ${v.id_ml||v.id}`;
  document.getElementById('ve-estimado').textContent = fmt(estimado);

  // El selector USD/COP solo aplica a Servientrega (Aguachica siempre es COP)
  const toggleEl = document.getElementById('ve-moneda-toggle');
  if (toggleEl) toggleEl.style.display = esServientrega ? 'flex' : 'none';

  // La fuente de pago (billetera) solo se pide para Servientrega
  const fuenteWrap = document.getElementById('ve-fuente-wrap');
  if (fuenteWrap) fuenteWrap.style.display = esServientrega ? 'block' : 'none';
  if (esServientrega) await _populateVeFuente(v.fuente_pago_envio || '');

  _actualizarUIMonedaValidarEnvio();
  document.getElementById('ve-diff-box').style.display = 'none';

  const modal = document.getElementById('modal-validar-envio');
  modal.classList.remove('show');
  modal.style.display = 'flex';
  // Deja pintar el estado inicial (invisible) antes de animar la entrada
  requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add('show')));
  setTimeout(()=>document.getElementById('ve-input').focus(), 80);
  _calcDiffEnvio();
}

// Llena el selector de fuente de pago del envío (solo Servientrega), ocultando
// billeteras marcadas como ocultas y mostrando el saldo real de cada una.
async function _populateVeFuente(selected) {
  const sel = document.getElementById('ve-fuente');
  if (!sel) return;
  const [billeteras, tiendas, ajustes, saldos] = await Promise.all([DB.billeteras(), DB.tiendas(), DB.ajustes(), DB.saldos()]);
  const activas = billeteras.filter(b => b.activa !== false && !saldos['_oculta_'+b.id]);
  const saldoTxt = key => fmt(parseFloat(saldos[key])||0);
  let opts = [
    `<option value="">— Seleccionar —</option>`,
    ...(saldos['_oculta_skydropx'] ? [] : [`<option value="skydropx">Skydropx — ${saldoTxt('skydropx')}</option>`]),
    ...tiendas.filter(t => !saldos['_oculta_mercadopago_'+t.id]).map(t => `<option value="mercadopago_${t.id}">MP · ${t.nombre} — ${saldoTxt('mercadopago_'+t.id)}</option>`),
    ...activas.map(b => `<option value="${b.id}">${b.nombre} — ${saldoTxt(b.id)}</option>`),
  ];
  // Si la fuente seleccionada (p.ej. al reintentar) es una billetera oculta o desactivada, mantenerla visible
  if (selected && !opts.some(o => o.includes(`value="${selected}"`))) {
    if (selected === 'skydropx') {
      opts.push(`<option value="skydropx">Skydropx (oculta) — ${saldoTxt('skydropx')}</option>`);
    } else if (selected.startsWith('mercadopago_')) {
      const t = tiendas.find(x => 'mercadopago_'+x.id === selected);
      if (t) opts.push(`<option value="${selected}">MP · ${t.nombre} (oculta) — ${saldoTxt(selected)}</option>`);
    } else {
      const bDesact = billeteras.find(b => b.id === selected);
      if (bDesact) opts.push(`<option value="${bDesact.id}">${bDesact.nombre} (${bDesact.activa===false?'desactivada':'oculta'}) — ${saldoTxt(selected)}</option>`);
    }
  }
  sel.innerHTML = opts.join('');
  // Servientrega tiene su propia billetera predeterminada, distinta de la de "envíos externos"
  const defaultWallet = (ajustes && ajustes.billetera_default_servientrega) || '';
  if (selected && Array.from(sel.options).some(o => o.value === selected)) {
    sel.value = selected;
  } else if (defaultWallet && Array.from(sel.options).some(o => o.value === defaultWallet)) {
    sel.value = defaultWallet;
  }
}

// Refresca en vivo el select de fuente de pago del modal Validar Envío
// cuando cambian los saldos, preservando la selección actual.
function _refrescarVeFuenteEnVivo() {
  const wrap = document.getElementById('ve-fuente-wrap');
  const sel  = document.getElementById('ve-fuente');
  if (sel && wrap && wrap.style.display !== 'none') _populateVeFuente(sel.value);
}

// Cambia la moneda en la que se ingresa el valor real (solo Servientrega)
function _setMonedaValidarEnvio(moneda) {
  if (!_validarEnvioEsServientrega || _validarEnvioMoneda === moneda) return;
  _validarEnvioMoneda = moneda;
  _actualizarUIMonedaValidarEnvio();
  _calcDiffEnvio();
}

// Refleja la moneda actual en el label, el input y el estado visual del selector
function _actualizarUIMonedaValidarEnvio() {
  const esUSD = _validarEnvioMoneda === 'usd';
  const labelEl = document.getElementById('ve-input-label');
  if (labelEl) labelEl.textContent = `Valor REAL confirmado (${esUSD ? 'USD$' : 'COP$'})`;
  const inputEl = document.getElementById('ve-input');
  if (inputEl) {
    inputEl.placeholder = esUSD ? 'Ej: 4.50' : 'Ej: 19.000';
    inputEl.step        = esUSD ? '0.01' : '1';
    inputEl.value        = esUSD ? (_validarEnvioEstimado / _validarEnvioTRM).toFixed(2) : (_validarEnvioEstimado || '');
  }
  const usdBtn = document.getElementById('ve-moneda-usd');
  const copBtn = document.getElementById('ve-moneda-cop');
  if (usdBtn && copBtn) {
    usdBtn.style.background = esUSD ? '#fff' : 'transparent';
    usdBtn.style.color      = esUSD ? '#00695c' : '#476060';
    usdBtn.style.boxShadow  = esUSD ? '0 1px 3px rgba(0,0,0,.12)' : 'none';
    copBtn.style.background = !esUSD ? '#fff' : 'transparent';
    copBtn.style.color      = !esUSD ? '#00695c' : '#476060';
    copBtn.style.boxShadow  = !esUSD ? '0 1px 3px rgba(0,0,0,.12)' : 'none';
  }
}

function _calcDiffEnvio() {
  const raw  = _parseNum(document.getElementById('ve-input').value);
  const box  = document.getElementById('ve-diff-box');
  const txt  = document.getElementById('ve-diff-text');
  if(isNaN(raw)) { box.style.display='none'; return; }
  // Convertir a COP si el valor se está ingresando en USD
  const esUSD = _validarEnvioMoneda === 'usd';
  const val = esUSD ? raw * _validarEnvioTRM : raw;
  const diff = val - _validarEnvioEstimado;
  box.style.display = 'block';
  if(Math.abs(diff) < 1) {
    box.style.background = '#e0f2f1';
    txt.style.color = '#00695c';
    txt.textContent = ' Igual al estimado';
  } else if(diff > 0) {
    box.style.background = '#fde8ea';
    txt.style.color = '#b0202e';
    txt.textContent = `▲ +${fmt(diff)} más caro que el estimado`;
  } else {
    box.style.background = '#d1f0e0';
    txt.style.color = '#1b7e4a';
    txt.textContent = `▼ ${fmt(diff)} más barato que el estimado`;
  }
}

function _cancelValidarEnvio() {
  const modal = document.getElementById('modal-validar-envio');
  _validarEnvioId = null;
  if (!modal || modal.style.display !== 'flex') { if (modal) modal.style.display = 'none'; return; }
  modal.classList.remove('show');
  setTimeout(() => { modal.style.display = 'none'; }, 200);
}

async function _confirmarValidarEnvio() {
  const raw = _parseNum(document.getElementById('ve-input').value);
  if(isNaN(raw) || raw < 0) {
    document.getElementById('ve-input').style.borderColor = '#dc3545';
    setTimeout(()=>document.getElementById('ve-input').style.borderColor='#d8e4e3', 1200);
    return;
  }

  // Para Servientrega, elegir de dónde sale el pago es obligatorio
  let fuente = '';
  if (_validarEnvioEsServientrega) {
    const fuenteSel = document.getElementById('ve-fuente');
    fuente = fuenteSel ? fuenteSel.value : '';
    if (!fuente) {
      if (fuenteSel) {
        fuenteSel.style.borderColor = '#dc3545';
        setTimeout(()=>fuenteSel.style.borderColor='#d8e4e3', 1200);
      }
      showToast('Selecciona de dónde saldrá el pago.', 'error', 2500);
      return;
    }
  }

  // Si el valor se ingresó en USD → convertir a COP
  const esUSD = _validarEnvioMoneda === 'usd';
  const realCOP = esUSD ? Math.round(raw * _validarEnvioTRM) : raw;
  const ventas = await DB.ventas();
  const vv = ventas.find(x=>x.id===_validarEnvioId);
  if(vv) {
    vv.envio_real_cop      = realCOP;
    vv.envio_real_usd      = esUSD ? raw : null;
    vv.envio_validado      = true;
    vv.envio_estimado_cop  = _validarEnvioEstimado;
    if (_validarEnvioEsServientrega) {
      vv.envio_pagado      = true;
      vv.fuente_pago_envio = fuente;
    }
    await DB.upsertVenta(vv);  // Solo 1 escritura

    if (_validarEnvioEsServientrega) {
      // Descontar el saldo de la billetera elegida y registrar el movimiento
      const saldos = await DB.saldos();
      saldos[fuente] = (parseFloat(saldos[fuente])||0) - realCOP;
      await DB.saveSaldos(saldos);
      await DB.upsertMovimiento({
        id: 'envpago_' + vv.id, fecha: hoy(), tipo: 'egreso', fuente, valor: realCOP,
        concepto: `Pago envío Servientrega · ${vv.id_ml||vv.id}`,
        notas: '',
        fecha_registro: new Date().toISOString(),
        _envio_pago_venta: vv.id,
      });

      if (typeof renderFinanzas === 'function') { try { await renderFinanzas(); } catch(e){} }
    }

    showConfirmAnim('validado', false);
    Sonido.play('validar');
    await renderVentasGanancias();
  }
  _cancelValidarEnvio();
}

function clearVentaFilters() {
  ['vf-search','vf-desde','vf-hasta'].forEach(i => sv(i,''));
  ['vf-tienda','vf-estado','vf-trans'].forEach(i => sv(i,''));
  // Volver al mes actual
  sv('vf-mes', typeof mes === 'function' ? mes() : '');
  // Resetear DRP visual
  if (typeof _DRP !== 'undefined') {
    _DRP.selStart = null; _DRP.selEnd = null; _DRP.activeShortcut = 'month';
    const n = new Date();
    _DRP.viewY = n.getFullYear(); _DRP.viewM = n.getMonth();
  }
  if (typeof _drpUpdateLabel === 'function') _drpUpdateLabel();
  if (typeof _clearSelectedRow === 'function') _clearSelectedRow();
  filtrarVentasFluido();
}

async function verDetalleVenta(id) {
  const v = (await DB.ventas()).find(x=>x.id===id);
  if(!v) return;
  const t = (await DB.tiendas()).find(x=>x.id===v.tienda_id);
  const c = calcVenta(v);
  const problemas = (await DB.problemas()).filter(p=>p.venta_id===id);

  document.getElementById('md-title').textContent = `Detalle — ${v.id_ml||v.id}`;
  document.getElementById('md-btn-editar').onclick = ()=>{ closeModal('modal-detalle'); openModalVenta(id); };
  document.getElementById('md-btn-problema').onclick = ()=>{ closeModal('modal-detalle'); openModalProblema(id); };

  document.getElementById('md-body').innerHTML = `
    <div class="g2" style="margin-bottom:16px;">
      <div>
        <div class="fsec" style="margin-top:0;">Información de la venta</div>
        ${dr('ID Venta ML', `<span class="venta-id">${v.id_ml||v.id}</span>`)}
        ${dr('Tienda', `<span style="display:flex;align-items:center;gap:5px;"><span class="tienda-dot" style="background:${t?.color||'#aaa'}"></span>${t?.nombre||'?'}</span>`)}
        ${dr('Fecha venta', v.fecha_venta||'—')}
        ${dr('Fecha entrega', v.fecha_entrega||'—')}
        ${dr('Cliente', v.cliente||'—')}
        ${dr('Teléfono', v.telefono||'—')}
        ${_vCfg.nombre && v.nombre_cliente ? dr('Nombre cliente', v.nombre_cliente) : ''}
        ${_vCfg.contraentrega ? dr('Contraentrega', v.contraentrega ? 'Sí' : 'No') : ''}
        ${dr('Producto', `<strong>${v.producto}</strong>`)}
        ${dr('Unidades', v.udes||1)}
        ${dr('Estado', `<span class="badge badge-${v.estado||'pendiente'}">${v.estado||'pendiente'}</span>`)}
        ${dr('Tipo de envío', v.envio_tipo||'ml')}
      </div>
      <div>
        <div class="fsec" style="margin-top:0;">Resultado financiero</div>
        <div class="calc-box">
          <div class="cr"><span class="cr-label">Precio USD</span><span class="cr-val neu">${fmtU(v.precio_usd)}</span></div>
          <div class="cr"><span class="cr-label">TRM aplicado</span><span class="cr-val neu">${fmt(v.trm)}</span></div>
          <div class="cr"><span class="cr-label">Precio COP</span><span class="cr-val neu fw7">${fmt(c.precioCOP)}</span></div>
          <div class="cr"><span class="cr-label">Unidades</span><span class="cr-val neu">× ${c.udes}</span></div>
          ${c.ingresosExtra ? `<div class="cr"><span class="cr-label">Ingresos extra</span><span class="cr-val" style="color:var(--green);">+${fmt(c.ingresosExtra)}</span></div>` : ''}
          <div class="cr total"><span class="cr-label">Total Venta</span><span class="cr-val neu">${fmt(c.totalVenta)}</span></div>
          <div class="cr"><span class="cr-label">Costo producto</span><span class="cr-val neg">−${fmt(c.costoCOP*c.udes)}</span></div>
          <div class="cr"><span class="cr-label">Envío internacional</span><span class="cr-val neg">−${fmt(c.envioIntCOP)}</span></div>
          <div class="cr"><span class="cr-label">Envío extra local</span><span class="cr-val neg">−${fmt(c.envioExtra)}</span></div>
          ${c.gastosExtra ? `<div class="cr"><span class="cr-label">Gastos extra</span><span class="cr-val neg">−${fmt(c.gastosExtra)}</span></div>` : ''}
          ${(c.ingresosExtraLista.length || c.gastosExtraLista.length) ? `
          <div style="margin:4px 0 2px;font-size:10px;color:var(--text3);">
            ${c.ingresosExtraLista.map(i=>`<div>+ ${fmt(i.valor)} — ${i.motivo||'sin motivo'}</div>`).join('')}
            ${c.gastosExtraLista.map(g=>`<div>− ${fmt(g.valor)} — ${g.motivo||'sin motivo'}</div>`).join('')}
          </div>` : ''}
          <div class="cr total">
            <span class="cr-label fw7">GANANCIA NETA</span>
            <span class="cr-val fw7" style="color:${c.ganancia>=0?'var(--green)':'var(--red)'};">${fmt(c.ganancia)}</span>
          </div>
          <div class="cr"><span class="cr-label">Margen</span><span class="cr-val neu">${fmtP(c.margen)}</span></div>
        </div>
      </div>
    </div>
    ${problemas.length ? `
    <div class="fsec">Problemas registrados (${problemas.length})</div>
    ${problemas.map(p=>`
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);padding:10px;margin-bottom:6px;">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
          <span class="badge badge-${p.estado}">${p.estado}</span>
          <span style="font-size:11px;color:var(--text2);">${p.tipo_label||p.tipo}</span>
          <span class="c-dim" style="font-size:10px;">${fmtFecha(p.fecha)}</span>
          ${p.valor_perdida>0?`<span class="badge badge-perdida">Pérdida: ${fmt(p.valor_perdida)}</span>`:''}
        </div>
        <div style="font-size:12px;margin-bottom:4px;"><strong>Problema:</strong> ${p.descripcion}</div>
        ${p.solucion?`<div style="font-size:12px;color:var(--text2);"><strong>Solución:</strong> ${p.solucion}</div>`:''}
      </div>`).join('')}` : ''}`;
  openModal('modal-detalle');
}

function dr(label, val) {
  return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;">
    <span class="c-dim">${label}</span><span>${val}</span></div>`;
}


// ══════════════════════════════════════════════════════════
// DATE RANGE PICKER — botón compacto con calendario doble
// ══════════════════════════════════════════════════════════
// DATE RANGE PICKER — event delegation, sin conflictos de cierre
// ══════════════════════════════════════════════════════════
const _DRP = {
  selStart: null,
  selEnd:   null,
  hover:    null,
  viewY:    null,
  viewM:    null,
  activeShortcut: 'month',
};

const _MESES_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                   'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const _DIAS_ES  = ['Lu','Ma','Mi','Ju','Vi','Sa','Do'];

function _drpToday() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
}
function _drpFmt(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function _drpFmtLabel(d) {
  if (!d) return '';
  const [y,m,day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function _drpInit() {
  const now = new Date();
  _DRP.viewY = now.getFullYear();
  _DRP.viewM = now.getMonth();
  _drpApplyShortcut('month', false);

  // ── Event delegation en el panel — UN solo listener, nunca se recrea ──
  const panel = document.getElementById('drp-panel');
  if (!panel) return;

  // Bloquear que clicks dentro del panel cierren el picker
  panel.addEventListener('mousedown', e => e.stopPropagation());
  panel.addEventListener('click',     e => e.stopPropagation());

  // Delegación de clicks
  panel.addEventListener('click', e => {
    const t = e.target.closest('[data-drp]');
    if (!t) return;
    const action = t.dataset.drp;
    const val    = t.dataset.val;

    if (action === 'day') {
      if (!_DRP.selStart || (_DRP.selStart && _DRP.selEnd)) {
        // Primera selección — solo marca inicio, no re-renderizar completo
        _DRP.selStart = val; _DRP.selEnd = null; _DRP.hover = null; _DRP.activeShortcut = null;
        _drpUpdateRangeHighlight();
        _drpUpdateFooterLabel();
      } else {
        // Segunda selección — confirma el rango
        _DRP.hover = null;
        if (val < _DRP.selStart) { _DRP.selEnd = _DRP.selStart; _DRP.selStart = val; }
        else { _DRP.selEnd = val; }
        _DRP.activeShortcut = null;
        _drpUpdateRangeHighlight();
        _drpUpdateFooterLabel();
      }
    } else if (action === 'nav') {
      _DRP.viewM += parseInt(val);
      if (_DRP.viewM > 11) { _DRP.viewM = 0; _DRP.viewY++; }
      if (_DRP.viewM < 0)  { _DRP.viewM = 11; _DRP.viewY--; }
      _DRP.activeShortcut = null;
      _drpRender();
    } else if (action === 'sc') {
      _drpApplyShortcut(val);
    } else if (action === 'apply') {
      _drpApply();
    } else if (action === 'cancel') {
      _drpClose();
    }
  });

  // Hover sobre días — solo CSS, sin re-render
  panel.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-drp="day"]');
    if (!t || !_DRP.selStart || _DRP.selEnd) return;
    _DRP.hover = t.dataset.val;
    _drpUpdateRangeHighlight();
  });
  panel.addEventListener('mouseleave', () => {
    if (_DRP.selStart && !_DRP.selEnd) {
      _DRP.hover = null;
      _drpUpdateRangeHighlight();
    }
  });
}

function _drpToggle() {
  const panel = document.getElementById('drp-panel');
  if (!panel) return;
  if (panel.style.display !== 'none' && panel.style.display !== '') {
    _drpClose(); return;
  }
  panel.style.display = 'block';
  _drpRender();
}

function _drpClose() {
  const panel = document.getElementById('drp-panel');
  if (panel) panel.style.display = 'none';
}

// Cerrar al hacer mousedown fuera del wrapper
document.addEventListener('mousedown', e => {
  const wrap = document.getElementById('drp-wrap');
  if (wrap && !wrap.contains(e.target)) _drpClose();
});

function _drpRender() {
  const panel = document.getElementById('drp-panel');
  if (!panel) return;

  const leftY = _DRP.viewY, leftM = _DRP.viewM;
  let rightM = leftM + 1, rightY = leftY;
  if (rightM > 11) { rightM = 0; rightY++; }

  const shortcuts = [
    { k:'today', l:'Hoy'            },
    { k:'ayer',  l:'Ayer'           },
    { k:'7d',    l:'Últimos 7 días' },
    { k:'30d',   l:'Últimos 30 días'},
    { k:'month', l:'Este mes'       },
    { k:'lastm', l:'Mes pasado'     },
    { k:'all',   l:'Ver todo'       },
  ];

  const labelHtml = _DRP.selStart
    ? `<strong>${_drpFmtLabel(_DRP.selStart)}</strong>${_DRP.selEnd && _DRP.selEnd !== _DRP.selStart
        ? ` → <strong>${_drpFmtLabel(_DRP.selEnd)}</strong>` : ''}`
    : '<span style="opacity:.5;">Selecciona una fecha o rango</span>';

  panel.innerHTML = `
    <div class="drp-body">
      <div class="drp-shortcuts">
        ${shortcuts.map(s => `<div class="drp-sc ${_DRP.activeShortcut===s.k?'active':''}"
          data-drp="sc" data-val="${s.k}">${s.l}</div>`).join('')}
      </div>
      <div>
        <div class="drp-cals">
          ${_drpCalHtml(leftY, leftM, true)}
          ${_drpCalHtml(rightY, rightM, false)}
        </div>
        <div class="drp-footer">
          <div class="drp-footer-label">${labelHtml}</div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-ghost btn-sm" data-drp="cancel">Cancelar</button>
            <button class="btn btn-primary btn-sm" data-drp="apply">Aplicar</button>
          </div>
        </div>
      </div>
    </div>`;
}

function _drpUpdateRangeHighlight() {
  const panel = document.getElementById('drp-panel');
  if (!panel) return;
  const rangeEnd = _DRP.selEnd || (_DRP.selStart && _DRP.hover && _DRP.hover >= _DRP.selStart ? _DRP.hover : null);
  panel.querySelectorAll('[data-drp="day"]').forEach(el => {
    const ds = el.dataset.val;
    el.classList.remove('drp-day-start','drp-day-end','drp-day-in-range');
    if (ds === _DRP.selStart)  el.classList.add('drp-day-start');
    if (ds === _DRP.selEnd)    el.classList.add('drp-day-end');
    if (_DRP.selStart && rangeEnd && ds > _DRP.selStart && ds < rangeEnd)
      el.classList.add('drp-day-in-range');
  });
}

function _drpUpdateFooterLabel() {
  const el = document.querySelector('#drp-panel .drp-footer-label');
  if (!el) return;
  el.innerHTML = _DRP.selStart
    ? `<strong>${_drpFmtLabel(_DRP.selStart)}</strong>${_DRP.selEnd && _DRP.selEnd !== _DRP.selStart
        ? ` → <strong>${_drpFmtLabel(_DRP.selEnd)}</strong>` : ''}`
    : '<span style="opacity:.5;">Selecciona una fecha o rango</span>';
}

function _drpCalHtml(y, m, isLeft) {
  const firstDay    = new Date(y, m, 1).getDay();
  const offset      = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m+1, 0).getDate();
  const daysInPrev  = new Date(y, m, 0).getDate();
  const today       = _drpToday();

  let cells = '';
  for (let i = offset - 1; i >= 0; i--)
    cells += `<div class="drp-day drp-day-other">${daysInPrev - i}</div>`;

  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const rangeEnd = _DRP.selEnd || (_DRP.selStart && _DRP.hover && _DRP.hover >= _DRP.selStart ? _DRP.hover : null);
    let cls = 'drp-day';
    if (ds === _DRP.selStart) cls += ' drp-day-start';
    if (ds === _DRP.selEnd)   cls += ' drp-day-end';
    if (_DRP.selStart && rangeEnd && ds > _DRP.selStart && ds < rangeEnd) cls += ' drp-day-in-range';
    if (ds === today)          cls += ' drp-day-today';
    cells += `<div class="${cls}" data-drp="day" data-val="${ds}">${d}</div>`;
  }

  const total = offset + daysInMonth;
  const rem   = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let d = 1; d <= rem; d++)
    cells += `<div class="drp-day drp-day-other">${d}</div>`;

  const navL = isLeft  ? `<button class="drp-nav" data-drp="nav" data-val="-1">‹</button>` : `<div style="width:24px"></div>`;
  const navR = !isLeft ? `<button class="drp-nav" data-drp="nav" data-val="1">›</button>`  : `<div style="width:24px"></div>`;

  return `<div class="drp-cal">
    <div class="drp-cal-header">
      ${navL}<div class="drp-cal-title">${_MESES_ES[m]} ${y}</div>${navR}
    </div>
    <div class="drp-grid">
      ${_DIAS_ES.map(d=>`<div class="drp-dow">${d}</div>`).join('')}
      ${cells}
    </div>
  </div>`;
}

function _drpApplyShortcut(k, render=true) {
  const now = new Date();
  _DRP.activeShortcut = k;
  switch (k) {
    case 'today':
      _DRP.selStart = _drpToday(); _DRP.selEnd = _drpToday(); break;
    case 'ayer': {
      const a = new Date(now); a.setDate(a.getDate()-1);
      _DRP.selStart = _drpFmt(a); _DRP.selEnd = _drpFmt(a); break;
    }
    case '7d': {
      const a = new Date(now); a.setDate(a.getDate()-6);
      _DRP.selStart = _drpFmt(a); _DRP.selEnd = _drpToday(); break;
    }
    case '30d': {
      const a = new Date(now); a.setDate(a.getDate()-29);
      _DRP.selStart = _drpFmt(a); _DRP.selEnd = _drpToday(); break;
    }
    case 'month':
      _DRP.selStart = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;
      _DRP.selEnd   = _drpToday();
      _DRP.viewY = now.getFullYear(); _DRP.viewM = now.getMonth(); break;
    case 'lastm': {
      const lm = new Date(now.getFullYear(), now.getMonth()-1, 1);
      const le = new Date(now.getFullYear(), now.getMonth(), 0);
      _DRP.selStart = _drpFmt(lm); _DRP.selEnd = _drpFmt(le);
      _DRP.viewY = lm.getFullYear(); _DRP.viewM = lm.getMonth(); break;
    }
    case 'all': {
      // Desde la primera venta registrada hasta hoy
      const ventas = (typeof _cache !== 'undefined' && _cache.ventas) ? _cache.ventas : [];
      const fechas = ventas.map(v => v.fecha_venta).filter(Boolean).sort();
      _DRP.selStart = fechas.length ? fechas[0] : `${now.getFullYear()}-01-01`;
      _DRP.selEnd   = _drpToday();
      const [sy, sm] = _DRP.selStart.split('-');
      _DRP.viewY = parseInt(sy, 10); _DRP.viewM = parseInt(sm, 10) - 1;
      break;
    }
  }
  if (render) _drpRender();
}

function _drpApply() {
  const desde = _DRP.selStart || '';
  const hasta = _DRP.selEnd   || _DRP.selStart || '';
  const elDesde = document.getElementById('vf-desde');
  const elHasta = document.getElementById('vf-hasta');
  const elMes   = document.getElementById('vf-mes');
  if (elDesde) elDesde.value = desde;
  if (elHasta) elHasta.value = hasta;
  if (elMes)   elMes.value   = '';
  _drpUpdateLabel();
  _drpClose();
  filtrarVentasFluido();
}

function _drpClear() {
  _DRP.selStart = null; _DRP.selEnd = null; _DRP.activeShortcut = 'month';
  const n = new Date();
  _DRP.viewY = n.getFullYear(); _DRP.viewM = n.getMonth();
  ['vf-desde','vf-hasta'].forEach(id => { const el = document.getElementById(id); if(el) el.value=''; });
  const elMes = document.getElementById('vf-mes');
  if (elMes) elMes.value = (typeof mes === 'function' ? mes() : '');
  _drpUpdateLabel();
  filtrarVentasFluido();
}

function _drpUpdateLabel() {
  const lbl   = document.getElementById('drp-label');
  const clear = document.getElementById('drp-clear');
  const desde = document.getElementById('vf-desde')?.value || '';
  const hasta = document.getElementById('vf-hasta')?.value || '';
  if (desde && hasta && desde !== hasta) {
    if(lbl) lbl.textContent = `${_drpFmtLabel(desde)} → ${_drpFmtLabel(hasta)}`;
    if(clear) clear.style.display = 'inline';
  } else if (desde) {
    if(lbl) lbl.textContent = _drpFmtLabel(desde);
    if(clear) clear.style.display = 'inline';
  } else {
    if(lbl) lbl.textContent = 'Período: mes actual';
    if(clear) clear.style.display = 'none';
  }
}

// ══════════════════════════════════════════════════════════
// MIGRACIÓN ÚNICA: mover el antiguo campo "envio_extra" (Gasto extra COP) de cada
// venta a su lista de gastos_extra, ya que ese campo se eliminó del formulario.
// Se ejecuta una sola vez en toda la app (queda marcada en ajustes) para no volver
// a escanear todas las ventas en cada carga.
// ══════════════════════════════════════════════════════════
async function _migrarGastosExtraEnvio() {
  try {
    const ajustes = await DB.ajustes();
    if (ajustes.migracion_envio_extra_v1) return;

    const ventas = await DB.ventas();
    const pendientes = ventas.filter(v => (parseFloat(v.envio_extra) || 0) > 0);
    for (const v of pendientes) {
      const valor = parseFloat(v.envio_extra) || 0;
      v.gastos_extra = Array.isArray(v.gastos_extra) ? v.gastos_extra : [];
      v.gastos_extra.push({ id: uid(), valor, motivo: 'Gasto extra (migrado)', fecha: v.fecha_registro || new Date().toISOString() });
      v.envio_extra = 0;
      await DB.upsertVenta(v);
    }

    ajustes.migracion_envio_extra_v1 = true;
    await DB.saveAjustes(ajustes);
    if (pendientes.length) console.info(`Migración: ${pendientes.length} venta(s) con "Gasto extra" movidas a Gastos extra.`);
  } catch(e) { console.warn('Migración de gasto extra falló:', e); }
}

// ══════════════════════════════════════════════════════════
// MIGRACIÓN ÚNICA (reparación): saveEnvioSky() (módulo "Envíos Externos" — botón
// "+ Registrar envío") nunca sumaba el costo del envío a los gastos extra de la
// venta ligada; solo lo hacía _saveMvEnvio() (pestaña "Envío externo" del modal de
// venta). Ya se corrigió saveEnvioSky() para que también lo haga, pero esto repara
// los envíos que quedaron sin su gasto extra mientras el bug existía.
// Se ejecuta una sola vez en toda la app (queda marcada en ajustes).
// ══════════════════════════════════════════════════════════
async function _migrarGastosExtraEnviosSky() {
  try {
    const ajustes = await DB.ajustes();
    if (ajustes.migracion_gastos_extra_sky_v1) return;

    const [enviosSky, ventas] = await Promise.all([DB.envios_sky(), DB.ventas()]);
    let cambios = 0;
    for (const e of enviosSky) {
      if (e.envio_aparte || !e.num_venta) continue;
      const venta = ventas.find(v => v.id_ml === e.num_venta || v.id === e.num_venta);
      if (!venta) continue;
      venta.gastos_extra = Array.isArray(venta.gastos_extra) ? venta.gastos_extra : [];
      if (venta.gastos_extra.some(g => g._sky_id === e.id)) continue; // ya tiene su gasto extra
      const motivoGasto = `${e.num_guia || 'Sin guía'} -- ${e.producto || 'Sin producto'}`;
      venta.gastos_extra.push({
        id: uid(), valor: parseFloat(e.valor) || 0, motivo: motivoGasto,
        fecha: e.fecha_registro || e.creado || new Date().toISOString(), _sky_id: e.id,
      });
      await DB.upsertVenta(venta);
      cambios++;
    }

    ajustes.migracion_gastos_extra_sky_v1 = true;
    await DB.saveAjustes(ajustes);
    if (cambios) console.info(`Migración: ${cambios} envío(s) externo(s) sin gasto extra fueron corregidos.`);
  } catch(e) { console.warn('Migración de gastos extra de envíos externos falló:', e); }
}

// ══════════════════════════════════════════════════════════
// MIGRACIÓN ÚNICA (reparación): _migrarGastosExtraEnvio() (arriba) movió el
// antiguo campo "envio_extra" de cada venta a gastos_extra con el motivo
// genérico "Gasto extra (migrado)" y SIN _sky_id. Como ese valor era, en
// realidad, el costo del mismo envío externo que ya existe como registro en
// envios_sky, cuando _migrarGastosExtraEnviosSky() corrió después no reconoció
// esa entrada migrada (no tiene _sky_id) y agregó OTRA entrada con el costo
// del mismo envío — duplicando el gasto y descontando la ganancia dos veces.
// Esta reparación busca, por cada entrada "Gasto extra (migrado)" sin
// _sky_id, una entrada CON _sky_id del mismo valor (±1 peso) en la misma
// venta; si encuentra exactamente una, es casi seguro el duplicado del mismo
// envío y se elimina la entrada genérica "(migrado)" (se conserva la que sí
// indica guía y producto). Si hay 0 o más de 1 candidato, no se toca nada y
// queda registrado en consola para revisión manual — mejor dejar un caso sin
// reparar que borrar el gasto equivocado.
// Se ejecuta una sola vez en toda la app (queda marcada en ajustes).
// ══════════════════════════════════════════════════════════
async function _repararGastosExtraDuplicadosMigracion() {
  try {
    const ajustes = await DB.ajustes();
    if (ajustes.reparacion_gastos_extra_duplicados_v1) return;

    const ventas = await DB.ventas();
    let cambios = 0, ambiguos = 0;
    for (const v of ventas) {
      if (!Array.isArray(v.gastos_extra) || v.gastos_extra.length < 2) continue;
      const migrados = v.gastos_extra.filter(g => g.motivo === 'Gasto extra (migrado)' && !g._sky_id);
      if (!migrados.length) continue;
      const ligadosASky = v.gastos_extra.filter(g => g._sky_id);
      let huboCambio = false;
      for (const m of migrados) {
        const valorM = parseFloat(m.valor) || 0;
        const candidatos = ligadosASky.filter(g => Math.abs((parseFloat(g.valor)||0) - valorM) < 1);
        if (candidatos.length === 1) {
          v.gastos_extra = v.gastos_extra.filter(g => g.id !== m.id);
          huboCambio = true;
          cambios++;
        } else if (candidatos.length > 1) {
          ambiguos++;
          console.warn(`Venta ${v.id_ml||v.id}: gasto "Gasto extra (migrado)" de ${valorM} tiene ${candidatos.length} posibles duplicados ligados a envío — se dejó sin tocar, revisar manualmente.`);
        }
        // candidatos.length === 0: no hay envío con ese valor exacto, se asume que es un gasto real y se conserva.
      }
      if (huboCambio) await DB.upsertVenta(v);
    }

    ajustes.reparacion_gastos_extra_duplicados_v1 = true;
    await DB.saveAjustes(ajustes);
    if (cambios) console.info(`Reparación: se eliminaron ${cambios} gasto(s) extra duplicados (migración antigua + envío ya registrado).`);
    if (ambiguos) console.warn(`Reparación: ${ambiguos} caso(s) ambiguos no se repararon automáticamente, revisar manualmente.`);
  } catch(e) { console.warn('Reparación de gastos extra duplicados falló:', e); }
}

document.addEventListener('DOMContentLoaded', () => { _drpInit(); });

// ══════════════════════════════════════════════════════════
// MODAL RÁPIDO: INGRESO / GASTO EXTRA DE UNA VENTA
// Muestra los extras que ya tiene la venta y permite agregar uno nuevo (en COP
// o USD) sin abrir el formulario completo. Se guarda en ingresos_extra /
// gastos_extra de la venta, igual que los que se agregan desde "Editar venta".
// ══════════════════════════════════════════════════════════
let _mevVentaId = null, _mevVenta = null, _mevTipoSel = 'ingreso', _mevMon = 'cop';

// Ingresos / costos / ganancia de la venta. Si ya se escribió un valor, muestra
// cómo quedaría la venta al agregarlo (valores subrayados = vista previa).
function _mevResumen() {
  const v = _mevVenta;
  if (!v) return;
  const n = _parseNum(gv('mev-valor'));
  const cop = n > 0 ? (_mevMon === 'usd' ? Math.round(n * _mevTrm(v)) : n) : 0;
  const campo = _mevTipoSel === 'ingreso' ? 'ingresos_extra' : 'gastos_extra';
  const sim = cop ? { ...v, [campo]: [...(v[campo] || []), { valor: cop }] } : v;
  const c = calcVenta(sim);
  const set = (id, val, cambia) => { const el = document.getElementById(id); el.textContent = fmt(val); el.classList.toggle('cambio', !!cambia); };
  set('mev-r-ing', c.totalVenta,  cop && _mevTipoSel === 'ingreso');
  set('mev-r-cos', c.totalCostos, cop && _mevTipoSel === 'gasto');
  set('mev-r-gan', c.ganancia,    !!cop);
  document.getElementById('mev-r-gan').style.color = c.ganancia >= 0 ? 'var(--green)' : 'var(--red)';
  document.getElementById('mev-r-gan-l').textContent = c.ganancia >= 0 ? 'Ganancia' : 'Pérdida';
}

function _mevTrm(v) { return parseFloat(v?.trm) || getDolarComprasConfigurado() || (typeof TRM_ACTUAL !== 'undefined' ? TRM_ACTUAL : 0); }

async function openModalExtraVenta(ventaId, tipo) {
  const v = (await DB.ventas()).find(x => x.id === ventaId);
  if (!v) { showToast('No se encontró la venta', 'error', 2500); return; }
  _mevVentaId = ventaId;
  _mevVenta = v;
  document.getElementById('mev-sub').textContent = `Venta ${v.id_ml || v.id}${v.producto ? ' · ' + v.producto : ''}`;
  sv('mev-valor', ''); sv('mev-motivo', '');
  document.getElementById('mev-err').textContent = '';
  const btn = document.getElementById('mev-btn'); btn.disabled = false;
  _mevMoneda('cop');
  _mevPintarListas(v);
  _mevTipo(tipo === 'gasto' ? 'gasto' : 'ingreso');
  openModal('modal-extra-venta');
  setTimeout(() => document.getElementById('mev-valor')?.focus(), 150);
}

function _mevPintarListas(v) {
  ['ingreso', 'gasto'].forEach(t => {
    const arr = (t === 'ingreso' ? v.ingresos_extra : v.gastos_extra) || [];
    const el = document.getElementById('mev-list-' + t);
    const tot = arr.reduce((s, i) => s + (parseFloat(i.valor) || 0), 0);
    document.getElementById('mev-tot-' + t).textContent = arr.length ? fmt(tot) : '';
    el.innerHTML = arr.length
      ? arr.map(i => `<div class="mev-it"><span class="m" title="${_esc2(i.motivo || '')}">${_esc2(i.motivo || 'Sin motivo')}</span><span class="v">${fmt(parseFloat(i.valor) || 0)}</span></div>`).join('')
      : '<div class="mev-vacio">Sin registros</div>';
  });
}

function _mevTipo(tipo) {
  _mevTipoSel = tipo;
  const seg = document.getElementById('mev-tipo-seg');
  seg.dataset.tipo = tipo;
  seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tipo === tipo));
  const ing = tipo === 'ingreso';
  document.getElementById('mev-title').textContent = ing ? 'Registrar ingreso extra' : 'Registrar gasto extra';
  document.getElementById('mev-nuevo-t').textContent = ing ? 'Nuevo ingreso extra' : 'Nuevo gasto extra';
  const btn = document.getElementById('mev-btn');
  btn.textContent = ing ? 'Agregar ingreso' : 'Agregar gasto';
  btn.className = ing ? 'btn btn-success' : 'btn btn-danger';
  _mevResumen();
}

function _mevMoneda(mon) {
  _mevMon = mon;
  document.querySelectorAll('#mev-moneda-seg button').forEach(b => b.classList.toggle('on', b.dataset.mon === mon));
  document.getElementById('mev-valor').placeholder = mon === 'usd' ? '0.00' : '0';
  _mevPreview();
}

async function _mevPreview() {
  _mevResumen();
  const el = document.getElementById('mev-preview');
  const n = _parseNum(gv('mev-valor'));
  if (_mevMon !== 'usd') { el.textContent = n ? fmt(n) : ''; return; }
  const v = (await DB.ventas()).find(x => x.id === _mevVentaId);
  const trm = _mevTrm(v);
  el.textContent = n ? `≈ ${fmt(Math.round(n * trm))} COP · US$ ${n} × TRM ${Number(trm).toLocaleString('es-CO')}` : `TRM de la venta: ${Number(trm).toLocaleString('es-CO')}`;
}

async function _mevGuardar() {
  const btn = document.getElementById('mev-btn');
  const err = document.getElementById('mev-err');
  if (btn.disabled) return;
  const n = _parseNum(gv('mev-valor'));
  const motivo = gv('mev-motivo').trim();
  if (!n || n <= 0) { err.textContent = 'Ingresa un valor mayor a 0.'; document.getElementById('mev-valor').focus(); return; }
  if (!motivo)      { err.textContent = 'Escribe el motivo.';        document.getElementById('mev-motivo').focus(); return; }
  err.textContent = '';
  btn.disabled = true;
  const txt = btn.textContent; btn.textContent = 'Guardando…';
  try {
    const ventas = await DB.ventas();
    const v = ventas.find(x => x.id === _mevVentaId);
    if (!v) throw new Error('Venta no encontrada');
    const trm = _mevTrm(v);
    const valorCop = _mevMon === 'usd' ? Math.round(n * trm) : n;
    const item = { id: uid(), valor: valorCop, motivo: _mevMon === 'usd' ? `${motivo} (US$ ${n})` : motivo, fecha: new Date().toISOString() };
    const campo = _mevTipoSel === 'ingreso' ? 'ingresos_extra' : 'gastos_extra';
    const actualizada = { ...v, [campo]: [...(Array.isArray(v[campo]) ? v[campo] : []), item], fecha_actualizacion: new Date().toISOString() };
    await DB.upsertVenta(actualizada);
    Sonido.play('guardar');
    showToast(`${_mevTipoSel === 'ingreso' ? 'Ingreso' : 'Gasto'} extra de ${fmt(valorCop)} agregado`, 'success', 2500);
    closeModal('modal-extra-venta');
    if (typeof renderProblemas === 'function' && location.hash === '#problemas') { try { await renderProblemas(); } catch(e){} }
    if (typeof renderVentasGanancias === 'function') { try { await renderVentasGanancias(); } catch(e){} }
  } catch (e) {
    console.error('Extra venta:', e);
    err.textContent = 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.';
  } finally {
    btn.disabled = false; btn.textContent = txt;
  }
}
