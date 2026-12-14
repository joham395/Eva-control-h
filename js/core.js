export const BREAK_MINUTES = 60;
export const DAY_MS = 86400000;

export function pad2(value) { return String(value).padStart(2, '0'); }
export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
}
export function localTimeString(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
export function addDays(dateString, days) {
  const [y,m,d] = dateString.split('-').map(Number);
  const date = new Date(y, m-1, d);
  date.setDate(date.getDate()+days);
  return localDateString(date);
}
export function minutesBetween(record) {
  if (!record || record.type !== 'work' || !record.entry || !record.exit) return 0;
  const start = new Date(`${record.date}T${record.entry}:00`);
  const endDate = record.exitDate || (record.exit < record.entry ? addDays(record.date, 1) : record.date);
  const end = new Date(`${endDate}T${record.exit}:00`);
  return Math.max(0, Math.round((end.getTime()-start.getTime())/60000));
}
export function calculateShift(record) {
  if (!record || record.type !== 'work' || !record.entry || !record.exit) {
    return { totalMinutes: 0, breakMinutes: 0, netMinutes: 0, complete: false };
  }
  const totalMinutes = minutesBetween(record);
  const breakMinutes = BREAK_MINUTES;
  return { totalMinutes, breakMinutes, netMinutes: Math.max(0, totalMinutes-BREAK_MINUTES), complete: true };
}
export function formatHours(minutes) {
  const safe = Math.max(0, Math.round(Number(minutes)||0));
  const hours = Math.floor(safe/60);
  const mins = safe%60;
  return `${hours} h ${pad2(mins)} min`;
}
export function formatDecimalHours(minutes) { return (Math.max(0, Number(minutes)||0)/60).toFixed(2); }
export function formatDate(dateString, options = { day:'2-digit', month:'short', year:'numeric' }) {
  if (!dateString) return '—';
  const [y,m,d] = dateString.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', options).format(new Date(y,m-1,d));
}
export function getPeriodRange(type, reference = new Date()) {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  if (type === 'week') {
    const start = new Date(year, month, reference.getDate());
    const day = (start.getDay()+6)%7;
    start.setDate(start.getDate()-day);
    const end = new Date(start); end.setDate(end.getDate()+6);
    return { from: localDateString(start), to: localDateString(end) };
  }
  if (type === 'fortnight') {
    const first = reference.getDate() <= 15;
    return {
      from: `${year}-${pad2(month+1)}-${first?'01':'16'}`,
      to: first ? `${year}-${pad2(month+1)}-15` : localDateString(new Date(year,month+1,0))
    };
  }
  return { from: `${year}-${pad2(month+1)}-01`, to: localDateString(new Date(year,month+1,0)) };
}
export function summarize(records, from = null, to = null) {
  const selected = records.filter(record => (!from || record.date >= from) && (!to || record.date <= to));
  const worked = selected.filter(record => record.type === 'work' && record.status !== 'active' && calculateShift(record).complete);
  const rests = selected.filter(record => record.type === 'rest');
  const netMinutes = worked.reduce((sum, record) => sum + calculateShift(record).netMinutes, 0);
  const totalMinutes = worked.reduce((sum, record) => sum + calculateShift(record).totalMinutes, 0);
  return {
    records: selected,
    workedDays: worked.length,
    restDays: rests.length,
    totalMinutes,
    breakMinutes: worked.reduce((sum, record) => sum + calculateShift(record).breakMinutes, 0),
    netMinutes,
    averageMinutes: worked.length ? Math.round(netMinutes/worked.length) : 0,
    activeCount: selected.filter(record => record.status === 'active').length
  };
}
export function validateRecord(record) {
  if (!record || !/^\d{4}-\d{2}-\d{2}$/.test(record.date || '')) throw new Error('Selecciona una fecha válida.');
  if (record.type === 'rest') return true;
  if (record.type !== 'work') throw new Error('Tipo de jornada no válido.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(record.entry || '')) throw new Error('La hora de entrada no es válida.');
  if (record.exit && !/^([01]\d|2[0-3]):[0-5]\d$/.test(record.exit)) throw new Error('La hora de salida no es válida.');
  if (record.exit && record.exitDate && record.exitDate < record.date) throw new Error('La salida no puede ser anterior a la entrada.');
  return true;
}
export function sortRecords(records, direction = 'desc') {
  return [...records].sort((a,b) => {
    const left = `${a.date}T${a.entry || '00:00'}`;
    const right = `${b.date}T${b.entry || '00:00'}`;
    return direction === 'asc' ? left.localeCompare(right) : right.localeCompare(left);
  });
}
