import { openDatabase, getAllRecords, putRecord, deleteRecord, getSetting, setSetting, replaceAllRecords } from './db.js';
import { localDateString, localTimeString, addDays, calculateShift, formatHours, formatDate, getPeriodRange, summarize, sortRecords, validateRecord } from './core.js';
import { exportPdf, exportExcel } from './reports.js';

const app = document.getElementById('app');
const lockLayer = document.getElementById('lock-layer');
const restoreInput = document.getElementById('restore-file');
const ICON = `<svg class="brand-mark" viewBox="0 0 64 64" role="img" aria-label="EVA"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4fd8ff"/><stop offset="1" stop-color="#1269e8"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="#0c2745"/><path d="M14 18h36v8H23v5h23v7H23v5h27v8H14z" fill="url(#g)"/><path d="M14 14h36" stroke="#a5eaff" stroke-width="2" stroke-linecap="round" opacity=".8"/></svg>`;
const ICONS = {
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg>',
  calendar:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  history:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  stats:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10m8 10V4m8 16v-7"/><path d="M2 20h20"/></svg>',
  reports:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2h9l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>',
  settings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1L11 7.4h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" transform="translate(-1 -1)"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  download:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>'
};
let records=[];
let currentView='home';
let selectedMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
let selectedDate=localDateString();
let statsPeriod='week';
let historyFrom=''; let historyTo='';
let reportFrom=''; let reportTo='';
let modalRecord=null;
let unlocked=false;
let pinMode='login';
let deferredInstallPrompt=null;
let toastTimer=null;
let hiddenAt=0;

function escapeHtml(value='') { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `eva-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function toast(message) {
  document.querySelector('.toast')?.remove();
  const node=document.createElement('div'); node.className='toast'; node.textContent=message; document.body.appendChild(node);
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>node.remove(),2800);
}
function currentActive() { return records.find(record=>record.type==='work' && record.status==='active'); }
function byId(id) { return records.find(record=>record.id===id); }
async function refreshRecords() { records=sortRecords(await getAllRecords(),'desc'); }
function totalAllTime() { return summarize(records).netMinutes; }
function metric(label,value,foot='',accent=false) {
  return `<div class="metric ${accent?'accent':''}"><div class="metric-label">${label}</div><div class="metric-value">${value}</div><div class="metric-foot">${foot}</div></div>`;
}
function header() {
  return `<header class="topbar"><div class="brand">${ICON}<div><div class="brand-name">EVA CONTROL</div><div class="brand-sub">Sport Virtual Arenas · Registro laboral</div></div></div><div class="top-actions"><span class="offline-indicator" id="connection-state">● LOCAL</span>${deferredInstallPrompt?'<button class="btn btn-small btn-primary" data-action="install">Instalar</button>':''}<button class="icon-btn" data-action="lock" aria-label="Bloquear aplicación" title="Bloquear">${ICONS.lock}</button></div></header>`;
}
function nav() {
  const items=[['home','Inicio'],['calendar','Calendario'],['history','Historial'],['stats','Estadísticas'],['reports','Informes'],['settings','Ajustes']];
  return `<nav class="bottom-nav" aria-label="Navegación principal">${items.map(([id,label])=>`<button class="nav-btn ${currentView===id?'active':''}" data-view="${id}">${ICONS[id]}<span>${label}</span></button>`).join('')}</nav>`;
}
function renderHome() {
  const now=new Date(); const monthRange=getPeriodRange('month',now); const weekRange=getPeriodRange('week',now);
  const month=summarize(records,monthRange.from,monthRange.to); const week=summarize(records,weekRange.from,weekRange.to);
  const active=currentActive();
  const all=summarize(records);
  return `<h1 class="view-title">Panel principal</h1><p class="view-subtitle">Tu tiempo de trabajo, organizado en un solo lugar.</p>
    <div class="grid">${metric('Horas acumuladas',formatHours(all.netMinutes),'Histórico registrado',true)}${metric('Este mes',formatHours(month.netMinutes),`${month.workedDays} días trabajados`)}${metric('Esta semana',formatHours(week.netMinutes),`${week.workedDays} días trabajados`)}${metric('Promedio diario',formatHours(all.averageMinutes),'Por día trabajado')}</div>
    <section class="panel"><div class="panel-head"><div class="panel-title">Jornada actual</div><span class="pill ${active?'active':''}">${active?'EN CURSO':'SIN JORNADA'}</span></div>
    ${active?`<div class="shift-card"><div class="shift-top"><span><i class="status-dot"></i>Jornada activa</span><span>${formatDate(active.date)}</span></div><div class="shift-time" id="elapsed-time">${elapsedText(active)}</div><div class="shift-meta">Entrada registrada a las ${active.entry}. El descanso de 60 minutos se descontará al cerrar la jornada.</div></div><div class="action-row"><button class="btn btn-secondary" data-action="edit" data-id="${active.id}">Editar entrada</button><button class="btn btn-danger" data-action="finish">Registrar salida</button></div>`:
    `<div class="empty"><strong>No tienes una jornada activa</strong>Registra tu entrada cuando comiences a trabajar.</div><button class="btn btn-primary btn-block" data-action="start">${ICONS.plus} Registrar entrada</button>`}
    </section>
    <div class="quick-links"><button class="quick-link" data-view="calendar"><span class="quick-icon">${ICONS.calendar}</span><span>Ver calendario</span></button><button class="quick-link" data-view="history"><span class="quick-icon">${ICONS.history}</span><span>Consultar historial</span></button><button class="quick-link" data-view="reports"><span class="quick-icon">${ICONS.reports}</span><span>Generar informe</span></button></div>
    <section class="panel"><div class="panel-head"><div class="panel-title">Resumen de la semana</div><span class="panel-note">Lunes a domingo</span></div><div class="detail-row"><span>Horas netas</span><strong>${formatHours(week.netMinutes)}</strong></div><div class="detail-row"><span>Días trabajados</span><strong>${week.workedDays}</strong></div><div class="detail-row"><span>Días de descanso</span><strong>${week.restDays}</strong></div><div class="detail-row"><span>Descanso descontado</span><strong>${formatHours(week.breakMinutes)}</strong></div></section>`;
}
function elapsedText(record) {
  const start=new Date(`${record.date}T${record.entry}:00`); const minutes=Math.max(0,Math.floor((Date.now()-start.getTime())/60000));
  return formatHours(minutes);
}
function renderCalendar() {
  const year=selectedMonth.getFullYear(), month=selectedMonth.getMonth();
  const first=new Date(year,month,1); const offset=(first.getDay()+6)%7;
  const start=new Date(year,month,1-offset);
  const monthName=new Intl.DateTimeFormat('es-CO',{month:'long',year:'numeric'}).format(first);
  const cells=Array.from({length:42},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d;});
  const weekdays=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  const cellHtml=cells.map(date=>{
    const key=localDateString(date); const record=records.find(item=>item.date===key); const shift=record?calculateShift(record):null;
    const outside=date.getMonth()!==month; const selected=key===selectedDate; const today=key===localDateString();
    const label=record?.type==='rest'?'Descanso':record?.status==='active'?'En curso':shift?.complete?formatHours(shift.netMinutes):'';
    return `<button class="day-cell ${outside?'outside':''} ${selected?'selected':''} ${today?'today':''}" data-action="select-day" data-date="${key}"><span class="day-number">${date.getDate()}</span>${record?`<i class="day-dot ${record.type==='rest'?'rest':record.status==='active'?'active':''}"></i>`:''}<span class="day-hours">${label}</span></button>`;
  }).join('');
  const selectedRecord=records.find(item=>item.date===selectedDate);
  let detail='';
  if(selectedRecord){
    const shift=calculateShift(selectedRecord);
    detail=`<div class="day-detail"><div class="panel-head"><div class="panel-title">${formatDate(selectedDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div><span class="pill ${selectedRecord.type==='rest'?'rest':selectedRecord.status==='active'?'active':''}">${selectedRecord.type==='rest'?'DESCANSO':selectedRecord.status==='active'?'EN CURSO':'TRABAJO'}</span></div>
      ${selectedRecord.type==='rest'?'<div class="detail-row"><span>Tipo de día</span><strong>Descanso</strong></div>':`<div class="detail-row"><span>Entrada</span><strong>${selectedRecord.entry||'—'}</strong></div><div class="detail-row"><span>Salida</span><strong>${selectedRecord.exit?`${selectedRecord.exit}${selectedRecord.exitDate!==selectedRecord.date?' · día siguiente':''}`:'Pendiente'}</strong></div><div class="detail-row"><span>Descanso</span><strong>${shift.complete?formatHours(shift.breakMinutes):'Se descuenta al salir'}</strong></div><div class="detail-row"><span>Horas netas</span><strong>${shift.complete?formatHours(shift.netMinutes):'En curso'}</strong></div>`}
      ${selectedRecord.notes?`<div class="detail-row"><span>Observaciones</span><strong>${escapeHtml(selectedRecord.notes)}</strong></div>`:''}
      <div class="action-row"><button class="btn btn-secondary" data-action="edit" data-id="${selectedRecord.id}">Editar</button><button class="btn btn-danger" data-action="delete" data-id="${selectedRecord.id}">Eliminar</button></div></div>`;
  } else {
    detail=`<div class="day-detail"><div class="panel-title">${formatDate(selectedDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div><p class="panel-note">No hay ningún registro para este día.</p><div class="action-row"><button class="btn btn-primary" data-action="add-work" data-date="${selectedDate}">Agregar jornada</button><button class="btn btn-secondary" data-action="add-rest" data-date="${selectedDate}">Marcar descanso</button></div></div>`;
  }
  return `<h1 class="view-title">Calendario</h1><p class="view-subtitle">Consulta tus jornadas y selecciona un día para ver o corregir sus datos.</p><section class="panel"><div class="calendar-toolbar"><button class="icon-btn" data-action="month-prev" aria-label="Mes anterior">‹</button><div class="month-label">${monthName}</div><button class="icon-btn" data-action="month-next" aria-label="Mes siguiente">›</button></div><div class="calendar-grid">${weekdays.map(day=>`<div class="weekday">${day}</div>`).join('')}${cellHtml}</div><div class="panel-note" style="margin-top:12px">● Trabajo &nbsp; <span style="color:var(--orange)">●</span> Descanso &nbsp; <span style="color:var(--cyan)">●</span> Jornada activa</div>${detail}</section>`;
}
function recordItem(record) {
  const shift=calculateShift(record);
  const title=formatDate(record.date,{weekday:'short',day:'2-digit',month:'short',year:'numeric'});
  const label=record.type==='rest'?'DESCANSO':record.status==='active'?'EN CURSO':'TRABAJO';
  const sub=record.type==='rest'?'Día marcado como descanso':`Entrada ${record.entry||'—'} · Salida ${record.exit||'pendiente'}${record.exitDate&&record.exitDate!==record.date?' (+1 día)':''}`;
  const hours=record.type==='work'?(shift.complete?formatHours(shift.netMinutes):'Jornada en curso'):'';
  return `<article class="record-item"><div class="record-main"><div class="record-date">${title} <span class="pill ${record.type==='rest'?'rest':record.status==='active'?'active':''}">${label}</span></div><div class="record-sub">${sub}</div>${hours?`<div class="record-hours">${hours} netas</div>`:''}${record.notes?`<div class="record-sub">${escapeHtml(record.notes)}</div>`:''}</div><div class="record-actions"><button class="icon-btn" style="width:36px;height:36px" data-action="edit" data-id="${record.id}" aria-label="Editar">✎</button><button class="icon-btn" style="width:36px;height:36px;color:#ff8a9b" data-action="delete" data-id="${record.id}" aria-label="Eliminar">×</button></div></article>`;
}
function renderHistory() {
  const filtered=sortRecords(records.filter(record=>(!historyFrom||record.date>=historyFrom)&&(!historyTo||record.date<=historyTo)),'desc');
  const totals=summarize(filtered);
  return `<h1 class="view-title">Historial</h1><p class="view-subtitle">Revisa y corrige los registros guardados en este dispositivo.</p><section class="panel"><div class="filter-row"><div class="field"><label for="history-from">Desde</label><input id="history-from" type="date" value="${historyFrom}"></div><div class="field"><label for="history-to">Hasta</label><input id="history-to" type="date" value="${historyTo}"></div></div><div class="detail-row"><span>Horas netas del filtro</span><strong>${formatHours(totals.netMinutes)}</strong></div><div class="detail-row"><span>Jornadas completadas</span><strong>${totals.workedDays}</strong></div><div class="detail-row"><span>Días de descanso</span><strong>${totals.restDays}</strong></div></section><section class="panel"><div class="panel-head"><div class="panel-title">Registros (${filtered.length})</div><button class="btn btn-small btn-ghost" data-action="clear-history-filter">Limpiar filtro</button></div>${filtered.length?`<div class="record-list">${filtered.map(recordItem).join('')}</div>`:'<div class="empty"><strong>No hay registros en este rango</strong>Cuando registres jornadas, aparecerán aquí.</div>'}<button class="btn btn-primary btn-block" style="margin-top:13px" data-action="open-add">+ Agregar registro manual</button></section>`;
}
function renderStats() {
  const range=getPeriodRange(statsPeriod,new Date()); const stats=summarize(records,range.from,range.to);
  const labels={week:'Esta semana',fortnight:'Esta quincena',month:'Este mes'};
  return `<h1 class="view-title">Estadísticas</h1><p class="view-subtitle">Acumulados automáticos con una hora de descanso descontada por jornada completada.</p><section class="panel"><div class="segmented">${[['week','Semana'],['fortnight','Quincena'],['month','Mes']].map(([id,label])=>`<button class="${statsPeriod===id?'active':''}" data-action="stats-period" data-period="${id}">${label}</button>`).join('')}</div><div class="panel-note" style="margin:13px 0 5px">${labels[statsPeriod]} · ${formatDate(range.from)} al ${formatDate(range.to)}</div><div class="metric accent" style="margin-top:10px"><div class="metric-label">Horas netas acumuladas</div><div class="metric-value">${formatHours(stats.netMinutes)}</div><div class="metric-foot">Tiempo trabajado después del descanso</div></div><div class="grid" style="margin-top:10px">${metric('Horas totales',formatHours(stats.totalMinutes),'Antes del descanso')}${metric('Descanso descontado',formatHours(stats.breakMinutes),'60 minutos por jornada')}${metric('Días trabajados',String(stats.workedDays),'Jornadas completadas')}${metric('Días de descanso',String(stats.restDays),'Marcados en calendario')}${metric('Promedio diario',formatHours(stats.averageMinutes),'Por día trabajado')}${metric('Jornadas en curso',String(stats.activeCount),'Aún no suman al acumulado')}</div></section>`;
}
function renderReports() {
  const from=reportFrom, to=reportTo;
  const filtered=sortRecords(records.filter(record=>(!from||record.date>=from)&&(!to||record.date<=to)),'asc');
  const stats=summarize(filtered);
  return `<h1 class="view-title">Informes</h1><p class="view-subtitle">Genera un archivo PDF o Excel con tus fechas, horarios, descansos y horas netas.</p><section class="panel"><div class="panel-title" style="margin-bottom:13px">Periodo del informe</div><div class="filter-row"><div class="field"><label for="report-from">Desde</label><input id="report-from" type="date" value="${from}"></div><div class="field"><label for="report-to">Hasta</label><input id="report-to" type="date" value="${to}"></div></div><div class="detail-row"><span>Registros incluidos</span><strong>${filtered.length}</strong></div><div class="detail-row"><span>Horas netas</span><strong>${formatHours(stats.netMinutes)}</strong></div><div class="detail-row"><span>Días trabajados</span><strong>${stats.workedDays}</strong></div><div class="action-row"><button class="btn btn-primary" data-action="export-pdf" ${filtered.length?'':'disabled'}>↓ Descargar PDF</button><button class="btn btn-secondary" data-action="export-xlsx" ${filtered.length?'':'disabled'}>↓ Descargar Excel</button></div></section><section class="panel"><div class="panel-title">Contenido del informe</div><p class="panel-note" style="line-height:1.6">Cada fila incluye fecha, tipo de día, hora de entrada, hora de salida, descanso descontado, horas totales, horas netas y observaciones. Las jornadas que cruzan medianoche se identifican en la salida.</p></section>`;
}
function renderSettings() {
  return `<h1 class="view-title">Ajustes</h1><p class="view-subtitle">Administra la seguridad y las copias de tus registros.</p><section class="panel"><div class="panel-title">Datos y copias de seguridad</div><div class="setting-row"><div><div class="setting-title">Exportar copia de seguridad</div><div class="setting-desc">Descarga todos tus registros en un archivo JSON.</div></div><button class="btn btn-small btn-secondary" data-action="backup">Exportar</button></div><div class="setting-row"><div><div class="setting-title">Restaurar copia</div><div class="setting-desc">Reemplaza los registros actuales con una copia anterior.</div></div><button class="btn btn-small btn-secondary" data-action="restore">Restaurar</button></div></section><section class="panel"><div class="panel-title">Seguridad</div><div class="setting-row"><div><div class="setting-title">Cambiar PIN</div><div class="setting-desc">Actualiza el código que protege la aplicación.</div></div><button class="btn btn-small btn-secondary" data-action="change-pin">Cambiar</button></div><div class="setting-row"><div><div class="setting-title">Bloquear aplicación</div><div class="setting-desc">Solicita el PIN para volver a entrar.</div></div><button class="btn btn-small btn-danger" data-action="lock">Bloquear</button></div></section><section class="panel"><div class="panel-title">Acerca de EVA CONTROL</div><p class="panel-note" style="line-height:1.65">Versión 1.0.0 · Aplicación PWA de uso personal. Los datos se guardan localmente en este navegador mediante IndexedDB. No se envían a ningún servidor. Mantén copias de seguridad periódicas.</p><div class="detail-row"><span>Conexión</span><strong>${navigator.onLine?'Conectado':'Sin conexión'}</strong></div><div class="detail-row"><span>Registros guardados</span><strong>${records.length}</strong></div></section>`;
}
function renderModal() {
  if(!modalRecord) return '';
  const record=modalRecord;
  const isRest=record.type==='rest';
  return `<div class="modal-backdrop" data-action="backdrop-close"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div class="modal-title" id="modal-title">${record.id?'Editar registro':'Nuevo registro'}</div><button class="icon-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="record-form"><div class="form-grid"><div class="field full"><label for="record-type">Tipo de día</label><select id="record-type" name="type"><option value="work" ${!isRest?'selected':''}>Jornada de trabajo</option><option value="rest" ${isRest?'selected':''}>Día de descanso</option></select></div><div class="field full"><label for="record-date">Fecha de la jornada</label><input id="record-date" name="date" type="date" required value="${record.date||selectedDate}"></div><div class="field"><label for="record-entry">Hora de entrada</label><input id="record-entry" name="entry" type="time" value="${record.entry||''}" ${isRest?'disabled':''}></div><div class="field"><label for="record-exit">Hora de salida</label><input id="record-exit" name="exit" type="time" value="${record.exit||''}" ${isRest?'disabled':''}></div><div class="field full"><label for="record-notes">Observaciones (opcional)</label><textarea id="record-notes" name="notes" maxlength="500" placeholder="Ej. cambio de turno, novedad...">${escapeHtml(record.notes||'')}</textarea></div></div><p class="panel-note" style="margin-top:12px;line-height:1.5">Se descontará automáticamente 1 hora de descanso al completar una jornada. Si la salida es anterior a la entrada, se entenderá que saliste al día siguiente.</p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar registro</button></div></form></div></div>`;
}
function render() {
  if(!unlocked) { renderLock(); return; }
  const view=({home:renderHome,calendar:renderCalendar,history:renderHistory,stats:renderStats,reports:renderReports,settings:renderSettings}[currentView]||renderHome)();
  app.innerHTML=`<div class="app-shell">${header()}<main>${view}</main></div>${nav()}${renderModal()}`;
  updateConnectionState();
}
function updateConnectionState() {
  const el=document.getElementById('connection-state'); if(el) el.textContent=navigator.onLine?'● LOCAL':'● OFFLINE';
}
function renderLock(error='') {
  lockLayer.hidden=false;
  const setup=pinMode==='setup';
  lockLayer.innerHTML=`<div class="lock-card">${ICON}<h1>EVA CONTROL</h1><p>${setup?'Crea un PIN de 4 a 8 dígitos para proteger tus jornadas.':'Ingresa tu PIN para acceder a tus registros.'}</p><form id="pin-form"><input id="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="8" autocomplete="${setup?'new-password':'current-password'}" placeholder="••••" aria-label="PIN" required>${setup?'<input id="pin-confirm" name="confirm" type="password" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="8" placeholder="Repite tu PIN" aria-label="Confirmar PIN" required>':''}<div class="lock-error">${escapeHtml(error)}</div><button class="btn btn-primary btn-block" type="submit">${setup?'Crear PIN y entrar':'Desbloquear'}</button></form><p style="margin:15px 0 0;font-size:10px">Tus datos permanecen en este dispositivo.</p></div>`;
  setTimeout(()=>document.getElementById('pin-input')?.focus(),50);
}
async function derivePin(pin,salt) {
  if(!crypto.subtle) throw new Error('La protección PIN requiere HTTPS o localhost. Abre la app desde GitHub Pages.');
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},material,256);
  return Array.from(new Uint8Array(bits),byte=>byte.toString(16).padStart(2,'0')).join('');
}
function randomSalt() { const bytes=crypto.getRandomValues(new Uint8Array(16)); return Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join(''); }
function hexBytes(hex) { return new Uint8Array(hex.match(/.{2}/g).map(part=>parseInt(part,16))); }
async function setupPin(pin) {
  const salt=randomSalt(); const hash=await derivePin(pin,hexBytes(salt));
  await setSetting('pin',{salt,hash}); pinMode='login'; unlocked=true; lockLayer.hidden=true; render(); toast('PIN creado correctamente.');
}
async function verifyPin(pin) {
  const saved=await getSetting('pin'); if(!saved) {pinMode='setup';renderLock();return;}
  const hash=await derivePin(pin,hexBytes(saved.salt));
  let diff=0; for(let i=0;i<hash.length;i++) diff|=hash.charCodeAt(i)^saved.hash.charCodeAt(i);
  if(diff!==0) throw new Error('PIN incorrecto. Inténtalo de nuevo.');
  unlocked=true; lockLayer.hidden=true; await refreshRecords(); render();
}
async function startShift() {
  if(currentActive()) return toast('Ya tienes una jornada en curso.');
  const today=localDateString();
  if(records.some(record=>record.date===today)) return toast('Ya existe un registro para hoy. Edítalo desde el calendario.');
  const record={id:uid(),date:today,type:'work',entry:localTimeString(),exit:null,exitDate:null,status:'active',notes:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  await putRecord(record); await refreshRecords(); render(); toast(`Entrada registrada a las ${record.entry}.`);
}
async function finishShift() {
  const active=currentActive(); if(!active) return toast('No hay una jornada activa.');
  const now=new Date(); const exitDate=localDateString(now); const exit=localTimeString(now);
  active.exit=exit; active.exitDate=exitDate; active.status='complete'; active.updatedAt=now.toISOString();
  await putRecord(active); await refreshRecords(); render();
  const shift=calculateShift(active); toast(`Salida registrada. Horas netas: ${formatHours(shift.netMinutes)}.`);
}
function openRecordModal(record={}) {
  modalRecord={id:record.id||null,date:record.date||selectedDate,type:record.type||'work',entry:record.entry||'',exit:record.exit||'',exitDate:record.exitDate||null,status:record.status||'complete',notes:record.notes||''};
  render();
}
async function saveModal(form) {
  const data=new FormData(form); const type=data.get('type'); const date=data.get('date');
  const existing=modalRecord?.id?byId(modalRecord.id):null;
  let record={...(existing||{}),id:existing?.id||uid(),date,type,entry:type==='rest'?null:(data.get('entry')||null),exit:type==='rest'?null:(data.get('exit')||null),notes:String(data.get('notes')||'').trim(),updatedAt:new Date().toISOString(),createdAt:existing?.createdAt||new Date().toISOString()};
  if(type==='rest') { record.status='complete'; record.exitDate=null; }
  else {
    if(!record.entry) throw new Error('Ingresa la hora de entrada.');
    if(!record.exit && !(existing?.status==='active')) throw new Error('Ingresa la hora de salida para completar la jornada.');
    record.status=record.exit?'complete':'active';
    record.exitDate=record.exit?(record.exit<record.entry?addDays(date,1):date):null;
  }
  validateRecord(record);
  const duplicate=records.find(item=>item.date===date&&item.id!==record.id);
  if(duplicate) throw new Error('Ya existe otro registro para esa fecha. Edita el registro existente.');
  if(record.status==='active'&&records.some(item=>item.status==='active'&&item.id!==record.id)) throw new Error('Ya existe otra jornada en curso. Cierra esa jornada primero.');
  await putRecord(record); modalRecord=null; await refreshRecords(); selectedDate=date; render(); toast('Registro guardado correctamente.');
}
async function removeRecord(id) {
  const record=byId(id); if(!record) return;
  if(!confirm(`¿Eliminar el registro del ${formatDate(record.date)}? Esta acción no se puede deshacer.`)) return;
  await deleteRecord(id); await refreshRecords(); render(); toast('Registro eliminado.');
}
function backup() {
  const payload={app:'EVA CONTROL',version:1,createdAt:new Date().toISOString(),records};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=`EVA_CONTROL_COPIA_${localDateString()}.json`; a.click(); URL.revokeObjectURL(url); toast('Copia de seguridad descargada.');
}
async function restore(file) {
  const text=await file.text(); const data=JSON.parse(text);
  if(data.app!=='EVA CONTROL'||!Array.isArray(data.records)) throw new Error('El archivo no parece ser una copia válida de EVA CONTROL.');
  const valid=data.records.filter(record=>record&&typeof record.id==='string'&&typeof record.date==='string'&&['work','rest'].includes(record.type));
  if(valid.length!==data.records.length) throw new Error('La copia contiene registros no válidos. No se restauró nada.');
  valid.forEach(validateRecord);
  if(!confirm(`Se reemplazarán ${records.length} registros actuales por ${valid.length} registros de la copia. El PIN no cambiará. ¿Continuar?`)) return;
  await replaceAllRecords(valid); await refreshRecords(); render(); toast('Copia restaurada correctamente.');
}
async function changePin(form) {
  const data=new FormData(form); const current=String(data.get('current')||''); const next=String(data.get('next')||''); const confirmPin=String(data.get('confirm')||'');
  const saved=await getSetting('pin'); const currentHash=await derivePin(current,hexBytes(saved.salt));
  if(currentHash!==saved.hash) throw new Error('El PIN actual no es correcto.');
  if(!/^\d{4,8}$/.test(next)) throw new Error('El nuevo PIN debe tener entre 4 y 8 dígitos.');
  if(next!==confirmPin) throw new Error('Los PIN nuevos no coinciden.');
  const salt=randomSalt(); await setSetting('pin',{salt,hash:await derivePin(next,hexBytes(salt))});
  render(); toast('PIN actualizado correctamente.');
}
function openChangePinModal() {
  modalRecord=null;
  app.innerHTML=`<div class="app-shell">${header()}<main><h1 class="view-title">Cambiar PIN</h1><p class="view-subtitle">El nuevo PIN debe tener entre 4 y 8 dígitos.</p><section class="panel"><form id="change-pin-form"><div class="form-grid"><div class="field full"><label for="pin-current">PIN actual</label><input id="pin-current" name="current" type="password" inputmode="numeric" minlength="4" maxlength="8" required></div><div class="field full"><label for="pin-next">Nuevo PIN</label><input id="pin-next" name="next" type="password" inputmode="numeric" minlength="4" maxlength="8" required></div><div class="field full"><label for="pin-confirm-new">Confirmar nuevo PIN</label><input id="pin-confirm-new" name="confirm" type="password" inputmode="numeric" minlength="4" maxlength="8" required></div></div><div class="action-row"><button type="button" class="btn btn-secondary" data-action="cancel-pin">Cancelar</button><button type="submit" class="btn btn-primary">Actualizar PIN</button></div></form></section></main></div>${nav()}`;
}
function renderPinChangeError(message) { toast(message); }

app.addEventListener('click',async event=>{
  const viewButton=event.target.closest('[data-view]');
  if(viewButton){currentView=viewButton.dataset.view;modalRecord=null;render();return;}
  const button=event.target.closest('[data-action]'); if(!button)return;
  const action=button.dataset.action;
  try {
    if(action==='start') await startShift();
    else if(action==='finish') await finishShift();
    else if(action==='edit') {const record=byId(button.dataset.id);if(record)openRecordModal(record);}
    else if(action==='delete') await removeRecord(button.dataset.id);
    else if(action==='add-work'||action==='add-rest') openRecordModal({date:button.dataset.date,type:action==='add-rest'?'rest':'work'});
    else if(action==='open-add') openRecordModal({date:selectedDate,type:'work'});
    else if(action==='close-modal') {modalRecord=null;render();}
    else if(action==='backdrop-close'&&event.target===button) {modalRecord=null;render();}
    else if(action==='select-day') {selectedDate=button.dataset.date;render();}
    else if(action==='month-prev') {selectedMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()-1,1);render();}
    else if(action==='month-next') {selectedMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+1,1);render();}
    else if(action==='stats-period') {statsPeriod=button.dataset.period;render();}
    else if(action==='clear-history-filter') {historyFrom='';historyTo='';render();}
    else if(action==='export-pdf') {const list=records.filter(r=>(!reportFrom||r.date>=reportFrom)&&(!reportTo||r.date<=reportTo));exportPdf(list,reportFrom,reportTo);toast('Informe PDF generado.');}
    else if(action==='export-xlsx') {const list=records.filter(r=>(!reportFrom||r.date>=reportFrom)&&(!reportTo||r.date<=reportTo));exportExcel(list,reportFrom,reportTo);toast('Informe Excel generado.');}
    else if(action==='backup') backup();
    else if(action==='restore') restoreInput.click();
    else if(action==='lock') lockApp();
    else if(action==='change-pin') openChangePinModal();
    else if(action==='cancel-pin') {currentView='settings';render();}
    else if(action==='install') {if(deferredInstallPrompt){deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;}}
  } catch(error) { toast(error.message||'Ocurrió un error.'); }
});
app.addEventListener('submit',async event=>{
  if(event.target.id==='record-form') {event.preventDefault();try{await saveModal(event.target);}catch(error){toast(error.message||'No se pudo guardar el registro.');}}
  if(event.target.id==='change-pin-form') {event.preventDefault();try{await changePin(event.target);}catch(error){renderPinChangeError(error.message);}}
});
app.addEventListener('change',event=>{
  if(event.target.id==='record-type'){
    const disabled=event.target.value==='rest'; document.getElementById('record-entry').disabled=disabled;document.getElementById('record-exit').disabled=disabled;
  }
  if(event.target.id==='history-from'){historyFrom=event.target.value;render();}
  if(event.target.id==='history-to'){historyTo=event.target.value;render();}
  if(event.target.id==='report-from'){reportFrom=event.target.value;render();}
  if(event.target.id==='report-to'){reportTo=event.target.value;render();}
});
lockLayer.addEventListener('submit',async event=>{
  if(event.target.id!=='pin-form')return; event.preventDefault();
  const data=new FormData(event.target); const pin=String(data.get('pin')||'');
  try {
    if(!/^\d{4,8}$/.test(pin)) throw new Error('El PIN debe tener entre 4 y 8 dígitos.');
    if(pinMode==='setup') {if(pin!==String(data.get('confirm')||''))throw new Error('Los PIN no coinciden.');await setupPin(pin);}
    else await verifyPin(pin);
  } catch(error){renderLock(error.message);}
});
restoreInput.addEventListener('change',async event=>{
  const file=event.target.files?.[0]; if(!file)return;
  try{await restore(file);}catch(error){toast(error.message||'No se pudo restaurar la copia.');}
  event.target.value='';
});
function lockApp(){unlocked=false;modalRecord=null;renderLock();}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) hiddenAt=Date.now();
  else if(hiddenAt&&Date.now()-hiddenAt>120000&&unlocked) lockApp();
});
window.addEventListener('online',updateConnectionState);window.addEventListener('offline',updateConnectionState);
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstallPrompt=event;if(unlocked)render();});
window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;toast('EVA CONTROL quedó instalada.');});
setInterval(()=>{const el=document.getElementById('elapsed-time');const active=currentActive();if(el&&active)el.textContent=elapsedText(active);},30000);

async function init(){
  try {
    await openDatabase();
    const savedPin=await getSetting('pin'); pinMode=savedPin?'login':'setup';
    await refreshRecords(); renderLock();
    if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  } catch(error) {
    lockLayer.hidden=false;lockLayer.innerHTML=`<div class="lock-card"><h1>EVA CONTROL</h1><p>No se pudo iniciar el almacenamiento local. Verifica que estés usando Chrome actualizado y que el sitio esté publicado mediante HTTPS.</p><div class="lock-error">${escapeHtml(error.message)}</div></div>`;
  }
}
init();
