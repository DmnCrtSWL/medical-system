import { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import prisma from '../config/db';
import {
  DEFAULT_CONSENT_TEMPLATE,
  generateConsentPdfBuffer,
} from '../utils/consentPdfGenerator';

const CONSENTS_DIR = path.resolve(__dirname, '../../uploads/consents');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024; // 2 MB

if (!fs.existsSync(CONSENTS_DIR)) {
  fs.mkdirSync(CONSENTS_DIR, { recursive: true });
}

const safeUnlinkConsent = (url: string | null | undefined) => {
  if (!url || !url.startsWith('/uploads/consents/')) return;
  try {
    const filename = path.basename(url);
    if (!filename || filename === '.' || filename === '..') return;
    const resolved = path.resolve(CONSENTS_DIR, filename);
    if (!resolved.startsWith(CONSENTS_DIR + path.sep)) return;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
};

const savePngDataUrl = (dataUrl: string): string => {
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('La firma digital debe enviarse como imagen PNG en base64.');
  }

  const buffer = Buffer.from(match[1], 'base64');
  if (buffer.length < 24 || buffer.length > MAX_SIGNATURE_BYTES) {
    throw new Error('El tamaño de la firma digital no es válido.');
  }
  if (!buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error('El archivo de firma digital no corresponde a un PNG válido.');
  }

  const filename = `consent-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.png`;
  const fullPath = path.resolve(CONSENTS_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return `/uploads/consents/${filename}`;
};

export const getConsents = async (req: Request, res: Response): Promise<void> => {
  try {
    const { patientId, companyId, audiometryStudyId } = req.query;
    const where: Record<string, string> = {};
    if (patientId && typeof patientId === 'string') where.patientId = patientId;
    if (companyId && typeof companyId === 'string' && companyId !== 'ALL') where.companyId = companyId;
    if (audiometryStudyId && typeof audiometryStudyId === 'string') {
      where.audiometryStudyId = audiometryStudyId;
    }

    const consents = await prisma.informedConsent.findMany({
      where,
      orderBy: { signedAt: 'desc' },
      include: {
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
            dateOfBirth: true,
            workArea: true,
          },
        },
        company: { select: { id: true, name: true } },
      },
    });

    res.status(200).json(consents);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar consentimientos';
    console.error('Error fetching consents:', message);
    res.status(500).json({ message: 'Error al consultar consentimientos' });
  }
};

export const createConsent = async (req: Request, res: Response): Promise<void> => {
  let savedSignatureUrl: string | null = null;
  try {
    const { patientId, audiometryStudyId, consentText, signatureDataUrl } = req.body;

    if (!patientId || typeof patientId !== 'string') {
      res.status(400).json({ message: 'El identificador del trabajador (patientId) es obligatorio' });
      return;
    }

    if (!signatureDataUrl || typeof signatureDataUrl !== 'string') {
      res.status(400).json({ message: 'La firma digital del trabajador es obligatoria' });
      return;
    }

    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) {
      res.status(404).json({ message: 'El trabajador seleccionado no existe' });
      return;
    }

    let linkedStudyId: string | null = null;
    if (audiometryStudyId && typeof audiometryStudyId === 'string') {
      const study = await prisma.audiometryStudy.findUnique({ where: { id: audiometryStudyId } });
      if (!study) {
        res.status(404).json({ message: 'El estudio audiométrico vinculado no existe' });
        return;
      }
      if (study.patientId !== patient.id) {
        res.status(400).json({ message: 'El estudio audiométrico no corresponde al trabajador indicado' });
        return;
      }
      linkedStudyId = study.id;
    }

    try {
      savedSignatureUrl = savePngDataUrl(signatureDataUrl);
    } catch (sigErr) {
      const msg = sigErr instanceof Error ? sigErr.message : 'Firma digital inválida';
      res.status(400).json({ message: msg });
      return;
    }

    const clinicSettings = await prisma.clinicSettings.findUnique({ where: { id: 'default' } });
    const rawText =
      typeof consentText === 'string' && consentText.trim()
        ? consentText.trim()
        : clinicSettings?.consentTemplate?.trim() || DEFAULT_CONSENT_TEMPLATE;

    if (rawText.length > 6000) {
      safeUnlinkConsent(savedSignatureUrl);
      res.status(400).json({ message: 'El texto del consentimiento excede el máximo permitido de 6000 caracteres.' });
      return;
    }

    const effectiveText = rawText;

    let oldSignatureToDelete: string | null = null;

    const consent = linkedStudyId
      ? await prisma.$transaction(async (tx) => {
          const existingForStudy = await tx.informedConsent.findUnique({
            where: { audiometryStudyId: linkedStudyId },
            select: { signatureUrl: true },
          });
          oldSignatureToDelete = existingForStudy?.signatureUrl ?? null;

          return tx.informedConsent.upsert({
            where: { audiometryStudyId: linkedStudyId },
            create: {
              patientId: patient.id,
              companyId: patient.companyId,
              audiometryStudyId: linkedStudyId,
              consentText: effectiveText,
              signatureUrl: savedSignatureUrl,
              signedAt: new Date(),
            },
            update: {
              consentText: effectiveText,
              signatureUrl: savedSignatureUrl,
              signedAt: new Date(),
            },
          });
        })
      : await prisma.informedConsent.create({
          data: {
            patientId: patient.id,
            companyId: patient.companyId,
            consentText: effectiveText,
            signatureUrl: savedSignatureUrl,
            signedAt: new Date(),
          },
        });

    if (oldSignatureToDelete) {
      safeUnlinkConsent(oldSignatureToDelete);
    }

    res.status(201).json({
      message: 'Consentimiento informado firmado y guardado exitosamente',
      consent,
    });
  } catch (error: unknown) {
    if (savedSignatureUrl) safeUnlinkConsent(savedSignatureUrl);
    const message = error instanceof Error ? error.message : 'Error al registrar el consentimiento';
    console.error('Error creating consent:', message);
    res.status(500).json({ message: 'Error al registrar el consentimiento' });
  }
};

export const downloadConsentPdf = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const [consent, clinicSettings] = await Promise.all([
      prisma.informedConsent.findUnique({
        where: { id },
        include: {
          patient: {
            select: {
              firstName: true,
              lastName: true,
              employeeNumber: true,
              dateOfBirth: true,
              workArea: true,
              jobTitle: true,
            },
          },
          company: { select: { name: true, logoUrl: true } },
        },
      }),
      prisma.clinicSettings.findUnique({ where: { id: 'default' } }),
    ]);

    if (!consent) {
      res.status(404).json({ message: 'Consentimiento informado no encontrado' });
      return;
    }

    const pdfBuffer = await generateConsentPdfBuffer({
      id: consent.id,
      signedAt: consent.signedAt,
      consentText: consent.consentText,
      signatureUrl: consent.signatureUrl,
      patient: consent.patient,
      company: consent.company,
      clinicSettings,
    });

    const safeTag = (consent.patient.employeeNumber || consent.patient.lastName || consent.id.slice(0, 8))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const dateTag = consent.signedAt.toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="consentimiento-${safeTag}-${dateTag}.pdf"`);
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    res.setHeader('Content-Length', pdfBuffer.length);
    res.status(200).send(pdfBuffer);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al generar el PDF del consentimiento';
    console.error('Error generating consent PDF:', message);
    res.status(500).json({ message: 'Error al generar el PDF del consentimiento' });
  }
};
