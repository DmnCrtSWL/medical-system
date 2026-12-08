import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAudiometry, evaluateEar } from './audiometryEngine.service';
import type { EarThresholds } from '../controllers/audiometry.controller';

const buildThresholds = (values: Record<number, number>, srFreqs: number[] = []): EarThresholds => {
  const out: EarThresholds = {};
  for (const [k, v] of Object.entries(values)) {
    out[k] = { db: v, noResponse: srFreqs.includes(Number(k)) };
  }
  return out;
};

test('Normoacusia bilateral cuando todos los umbrales <= 20 dB', () => {
  const normal = buildThresholds({ 250: 10, 500: 15, 750: 15, 1000: 15, 1500: 20, 2000: 15, 3000: 15, 4000: 20, 6000: 15, 8000: 15 });
  const res = evaluateAudiometry(normal, normal);

  assert.equal(res.right.diagnosis, 'Normoacusia');
  assert.equal(res.left.diagnosis, 'Normoacusia');
  assert.equal(res.maxSeverity, 0);
  assert.match(res.recommendations, /Evaluación audiométrica anual/i);
});

test('1 o 2 frecuencias > 20 dB NO disparan hipoacusia (corrige bug del Excel previo)', () => {
  const trend = buildThresholds({ 250: 15, 500: 15, 1000: 15, 2000: 15, 4000: 25, 6000: 30, 8000: 15 });
  const ear = evaluateEar('left', trend);

  assert.equal(ear.diagnosis, 'Normoacusia');
  assert.equal(ear.severity, 0);
  assert.match(ear.description, /tendencia a hipoacusia leve.*4000 y 6000 Hz/i);
});

test('Oído derecho reporta lateralidad correcta (corrige bug de oído izquierdo en OD)', () => {
  const mild = buildThresholds({ 500: 25, 1000: 30, 2000: 35, 4000: 20 });
  const ear = evaluateEar('right', mild);

  assert.equal(ear.diagnosis, 'Hipoacusia leve neurosensorial derecha');
  assert.match(ear.description, /oído derecho/i);
  assert.doesNotMatch(ear.description, /oído izquierdo/i);
});

test('Rango 61-70 dB genera Hipoacusia moderadamente grave (corrige FALSE en Excel)', () => {
  const modSevere = buildThresholds({ 500: 35, 1000: 50, 2000: 65, 4000: 70 });
  const ear = evaluateEar('left', modSevere);

  assert.equal(ear.diagnosis, 'Hipoacusia moderadamente grave neurosensorial izquierda');
  assert.equal(ear.severity, 3);
  assert.match(ear.description, /moderadamente grave de oído izquierdo/i);
});

test('Caso asimétrico (OD leve, OI moderada) usa recomendación de la severidad mayor', () => {
  const mild = buildThresholds({ 500: 25, 1000: 30, 2000: 35 });
  const moderate = buildThresholds({ 500: 30, 1000: 45, 2000: 55 });
  const res = evaluateAudiometry(mild, moderate);

  assert.equal(res.right.diagnosis, 'Hipoacusia leve neurosensorial derecha');
  assert.equal(res.left.diagnosis, 'Hipoacusia moderada neurosensorial izquierda');
  assert.equal(res.maxSeverity, 2);
  assert.match(res.recommendations, /seguimiento trimestral/i);
});

test('Caso severo con Sin Respuesta en 8000 Hz hasta 80 dB', () => {
  const severe = buildThresholds({ 500: 40, 1000: 55, 2000: 75, 8000: 80 }, [8000]);
  const res = evaluateAudiometry(severe, buildThresholds({ 500: 15, 1000: 15, 2000: 15 }));

  assert.equal(res.right.diagnosis, 'Hipoacusia severa neurosensorial derecha');
  assert.match(res.right.description, /sin respuesta en 8000 Hz hasta 80 dB/i);
  assert.match(res.recommendations, /reubicación de personal/i);
});
