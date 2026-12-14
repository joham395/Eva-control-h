import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShift, formatHours, getPeriodRange, summarize, validateRecord } from '../js/core.js';

test('calcula jornada diurna y descuenta 60 minutos',()=>{
  const result=calculateShift({type:'work',date:'2026-12-14',entry:'08:00',exit:'17:00',exitDate:'2026-12-14'});
  assert.deepEqual(result,{totalMinutes:540,breakMinutes:60,netMinutes:480,complete:true});
});
test('reconoce salida después de medianoche',()=>{
  const result=calculateShift({type:'work',date:'2026-12-14',entry:'22:00',exit:'06:00',exitDate:'2026-12-15'});
  assert.equal(result.totalMinutes,480); assert.equal(result.netMinutes,420);
});
test('no produce horas netas negativas en jornadas menores a una hora',()=>{
  const result=calculateShift({type:'work',date:'2026-12-14',entry:'08:00',exit:'08:30',exitDate:'2026-12-14'});
  assert.equal(result.netMinutes,0); assert.equal(result.breakMinutes,60);
});
test('no suma una jornada activa a las horas trabajadas',()=>{
  const result=summarize([{id:'a',date:'2026-12-14',type:'work',status:'active',entry:'08:00',exit:null}]);
  assert.equal(result.netMinutes,0); assert.equal(result.activeCount,1);
});
test('calcula quincena 1-15 y 16-fin de mes',()=>{
  assert.deepEqual(getPeriodRange('fortnight',new Date(2026,11,14)),{from:'2026-12-01',to:'2026-12-15'});
  assert.deepEqual(getPeriodRange('fortnight',new Date(2026,11,20)),{from:'2026-12-16',to:'2026-12-31'});
});
test('calcula semana de lunes a domingo',()=>{
  assert.deepEqual(getPeriodRange('week',new Date(2026,11,14)),{from:'2026-12-14',to:'2026-12-20'});
});
test('formatea minutos',()=>assert.equal(formatHours(125),'2 h 05 min'));
test('valida fecha y horario',()=>assert.throws(()=>validateRecord({date:'2026-12-14',type:'work',entry:'27:00',exit:'28:00'})));
