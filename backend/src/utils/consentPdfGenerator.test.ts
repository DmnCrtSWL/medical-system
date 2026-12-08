import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CONSENT_TEMPLATE, generateConsentPdfBuffer } from './consentPdfGenerator';

test('Genera un PDF válido de consentimiento informado', async () => {
  const buffer = await generateConsentPdfBuffer({
    id: 'consent-demo-1',
    signedAt: new Date('2026-12-08T15:00:00.000Z'),
    consentText: DEFAULT_CONSENT_TEMPLATE,
    patient: {
      firstName: 'Trabajador',
      lastName: 'Demo',
      employeeNumber: 'EMP-100',
      dateOfBirth: new Date('1992-03-10T00:00:00.000Z'),
      workArea: 'Estampado',
      jobTitle: 'Operador',
    },
    company: { name: 'Empresa Demo' },
    clinicSettings: {
      serviceName: 'Servicios de Salud Ocupacional',
      address: 'Dirección Demo #1',
      phone: '555-000-0000',
      email: 'info@demo.local',
    },
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 2000);
  assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  const pages = (buffer.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  assert.equal(pages, 1, `Se esperaba 1 página y se generaron ${pages}`);
});
