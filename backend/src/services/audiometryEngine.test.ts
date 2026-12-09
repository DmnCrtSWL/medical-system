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

test('1 o 2 frecuencias > 20 dB NO disparan hipoacusia (redacción exacta Word)', () => {
  const trend = buildThresholds({ 250: 15, 500: 15, 1000: 15, 2000: 15, 4000: 25, 6000: 30, 8000: 15 });
  const ear = evaluateEar('left', trend);

  assert.equal(ear.diagnosis, 'Normoacusia');
  assert.equal(ear.severity, 0);
  assert.match(ear.description, /con tendencia a la hipoacusia leve neurosensorial en las frecuencias 4000 y 6000 Hz/i);
});

test('Descripción alterada sigue formato del Word sin "que evidencian pérdida auditiva"', () => {
  const mild = buildThresholds({ 500: 25, 1000: 30, 2000: 35, 4000: 20 });
  const ear = evaluateEar('right', mild);

  assert.equal(ear.diagnosis, 'Hipoacusia leve neurosensorial derecha');
  assert.equal(
    ear.description,
    'Gráfica audiométrica de trazo con umbrales de frecuencia e intensidad inferiores a la normalidad en 500, 1000 y 2000 Hz.'
  );
  assert.doesNotMatch(ear.description, /evidencian pérdida auditiva/i);
});

test('Valores en 60-80 dB clasifican como Hipoacusia severa (sin "moderadamente grave")', () => {
  const at60 = buildThresholds({ 500: 35, 1000: 50, 2000: 60 });
  const ear60 = evaluateEar('right', at60);
  assert.equal(ear60.diagnosis, 'Hipoacusia severa neurosensorial derecha');
  assert.equal(ear60.severity, 3);
  assert.doesNotMatch(ear60.description, /evidencian pérdida auditiva/i);

  const at70 = buildThresholds({ 500: 35, 1000: 50, 2000: 65, 4000: 70 });
  const ear70 = evaluateEar('left', at70);
  assert.equal(ear70.diagnosis, 'Hipoacusia severa neurosensorial izquierda');
  assert.equal(ear70.severity, 3);
  assert.doesNotMatch(ear70.diagnosis, /moderadamente grave/i);
});

test('Valores > 80 dB clasifican como Hipoacusia profunda', () => {
  const profound = buildThresholds({ 500: 45, 1000: 65, 2000: 85 });
  const ear = evaluateEar('right', profound);
  assert.equal(ear.diagnosis, 'Hipoacusia profunda neurosensorial derecha');
  assert.equal(ear.severity, 4);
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
