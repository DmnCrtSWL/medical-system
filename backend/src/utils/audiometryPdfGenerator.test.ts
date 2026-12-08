import assert from 'node:assert/strict';
import test from 'node:test';
import { generateAudiometryPdfBuffer } from './audiometryPdfGenerator';

test('Genera un PDF válido con audiogramas vectoriales OD/OI sin errores', async () => {
  const buffer = await generateAudiometryPdfBuffer({
    id: 'test-study-1',
    studyDate: new Date('2026-12-08T12:00:00.000Z'),
    otoscopyRight: 'NORMAL',
    otoscopyLeft: 'NORMAL',
    questionnaire: {
      pathological: { allergies: 'Polen' },
      orl: { workNoiseExposure: true },
      epp: { earplugs: true },
      symptoms: { asymptomatic: true },
    },
    thresholdsRight: {
      '250': { db: 15 },
      '500': { db: 25 },
      '750': { db: 30 },
      '1000': { db: 35 },
      '1500': { db: 45 },
      '2000': { db: 55 },
      '3000': { db: 60 },
      '4000': { db: 70 },
      '6000': { db: 75 },
      '8000': { db: 80, noResponse: true },
    },
    thresholdsLeft: {
      '250': { db: 10 },
      '500': { db: 15 },
      '750': { db: 15 },
      '1000': { db: 15 },
      '1500': { db: 15 },
      '2000': { db: 20 },
      '3000': { db: 15 },
      '4000': { db: 20 },
      '6000': { db: 15 },
      '8000': { db: 15 },
    },
    patient: {
      firstName: 'Paciente',
      lastName: 'De Prueba',
      employeeNumber: 'EMP-001',
      gender: 'M',
      dateOfBirth: new Date('1990-05-15T00:00:00.000Z'),
      workArea: 'Producción',
      jobTitle: 'Operador',
    },
    company: { name: 'Empresa Demo B2B' },
    doctor: {
      licenseId: '12345678',
      ssaRegistry: 'SSA-999',
      user: { name: 'Dr. Médico Prueba' },
    },
    device: {
      brand: 'Grason-Stadler',
      model: 'GSI-18',
      calibrationDate: new Date('2026-02-12T00:00:00.000Z'),
    },
    clinicSettings: {
      serviceName: 'Servicios de Salud Ocupacional',
      address: 'Dirección de Prueba #100',
      phone: '555-000-0000',
      email: 'contacto@demo.local',
    },
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 3000, `PDF demasiado pequeño: ${buffer.length} bytes`);
  assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  const pages = (buffer.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  assert.equal(pages, 1, `Se esperaba 1 página y se generaron ${pages}`);
});
