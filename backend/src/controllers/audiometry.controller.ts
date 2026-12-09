import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/db';
import {
  formatQuestionnaireSummary,
  sanitizeQuestionnaire,
} from '../utils/audiometryQuestionnaire';
import { evaluateAudiometry } from '../services/audiometryEngine.service';
import { generateAudiometryPdfBuffer } from '../utils/audiometryPdfGenerator';

export const AUDIOMETRY_FREQUENCIES = [250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000] as const;

export interface ThresholdEntry {
  db: number | null;
  noResponse?: boolean;
}

export type EarThresholds = Record<string, ThresholdEntry>;

const sanitizeThresholds = (raw: unknown): EarThresholds => {
  if (!raw || typeof raw !== 'object') return {};
  const input = raw as Record<string, unknown>;
  const result: EarThresholds = {};

  for (const freq of AUDIOMETRY_FREQUENCIES) {
    const key = String(freq);
    const val = input[key];
    if (val === undefined || val === null || val === '') continue;

    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val >= -10 && val <= 120) {
        result[key] = { db: Math.round(val), noResponse: false };
      }
      continue;
    }

    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const noResponse = obj.noResponse === true || obj.noResponse === 'true';
      const rawDb = obj.db;
      const numDb =
        rawDb !== undefined && rawDb !== null && rawDb !== '' ? Number(rawDb) : null;
      if (numDb !== null && Number.isFinite(numDb) && numDb >= -10 && numDb <= 120) {
        result[key] = { db: Math.round(numDb), noResponse };
      } else if (noResponse) {
        result[key] = { db: 80, noResponse: true };
      }
    }
  }

  return result;
};

const studyInclude = {
  patient: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeNumber: true,
      gender: true,
      dateOfBirth: true,
      workArea: true,
      jobTitle: true,
      photoUrl: true,
      companyId: true,
    },
  },
  company: {
    select: {
      id: true,
      name: true,
      legalName: true,
      logoUrl: true,
    },
  },
  doctor: {
    select: {
      id: true,
      specialty: true,
      licenseId: true,
      ssaRegistry: true,
      university: true,
      signatureUrl: true,
      stampUrl: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
  device: true,
  informedConsent: {
    select: {
      id: true,
      signedAt: true,
      pdfUrl: true,
      signatureUrl: true,
    },
  },
};

type StudyWithRelations = Prisma.AudiometryStudyGetPayload<{ include: typeof studyInclude }>;

const formatStudyResponse = (study: StudyWithRelations) => {
  const { questionnaire, formattedPathological, formattedOrl } = formatQuestionnaireSummary(
    study.questionnaire
  );
  return {
    ...study,
    questionnaire,
    formattedPathological,
    formattedOrl,
  };
};

export const getAudiometries = async (req: Request, res: Response): Promise<void> => {
  try {
    const { companyId, patientId, doctorId, workArea, diagnosis, search, from, to } = req.query;

    const where: Prisma.AudiometryStudyWhereInput = {};
    if (companyId && typeof companyId === 'string' && companyId !== 'ALL') {
      where.companyId = companyId;
    }
    if (patientId && typeof patientId === 'string') {
      where.patientId = patientId;
    }
    if (doctorId && typeof doctorId === 'string') {
      where.doctorId = doctorId;
    }
    if (workArea && typeof workArea === 'string' && workArea.trim() !== '') {
      where.patient = {
        workArea: { contains: workArea.trim(), mode: 'insensitive' },
      };
    }
    if (diagnosis && typeof diagnosis === 'string' && diagnosis.trim() !== '' && diagnosis !== 'ALL') {
      where.OR = [
        { diagnosisRight: { contains: diagnosis.trim(), mode: 'insensitive' } },
        { diagnosisLeft: { contains: diagnosis.trim(), mode: 'insensitive' } },
      ];
    }
    if (from || to) {
      where.studyDate = {};
      if (from && typeof from === 'string') {
        const dt = new Date(from);
        if (!Number.isNaN(dt.getTime())) where.studyDate.gte = dt;
      }
      if (to && typeof to === 'string') {
        const normalizedTo = /^\d{4}-\d{2}-\d{2}$/.test(to.trim()) ? `${to.trim()}T23:59:59.999Z` : to;
        const dt = new Date(normalizedTo);
        if (!Number.isNaN(dt.getTime())) where.studyDate.lte = dt;
      }
    }
    if (search && typeof search === 'string' && search.trim() !== '') {
      const q = search.trim();
      const searchFilter: Prisma.AudiometryStudyWhereInput = {
        OR: [
          { patient: { firstName: { contains: q, mode: 'insensitive' } } },
          { patient: { lastName: { contains: q, mode: 'insensitive' } } },
          { patient: { employeeNumber: { contains: q, mode: 'insensitive' } } },
          { patient: { workArea: { contains: q, mode: 'insensitive' } } },
          { company: { name: { contains: q, mode: 'insensitive' } } },
        ],
      };
      where.AND = where.AND
        ? [...(Array.isArray(where.AND) ? where.AND : [where.AND]), searchFilter]
        : [searchFilter];
    }

    const studies = await prisma.audiometryStudy.findMany({
      where,
      orderBy: [{ studyDate: 'desc' }, { createdAt: 'desc' }],
      include: studyInclude,
    });

    res.status(200).json(studies.map(formatStudyResponse));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar audiometrías';
    console.error('Error fetching audiometries:', message);
    res.status(500).json({ message: 'Error al consultar audiometrías' });
  }
};

export const getAudiometryById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const study = await prisma.audiometryStudy.findUnique({
      where: { id },
      include: studyInclude,
    });

    if (!study) {
      res.status(404).json({ message: 'Estudio audiométrico no encontrado' });
      return;
    }

    res.status(200).json(formatStudyResponse(study));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar el estudio';
    console.error('Error fetching audiometry by ID:', message);
    res.status(500).json({ message: 'Error al consultar el estudio' });
  }
};

export const createAudiometry = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      patientId,
      companyId,
      doctorId,
      deviceId,
      studyDate,
      otoscopyRight,
      otoscopyLeft,
      questionnaire,
      thresholdsRight,
      thresholdsLeft,
      descriptionRight,
      descriptionLeft,
      diagnosisRight,
      diagnosisLeft,
      recommendations,
    } = req.body;

    if (!patientId || typeof patientId !== 'string') {
      res.status(400).json({ message: 'Debes seleccionar un empleado/paciente válido' });
      return;
    }

    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) {
      res.status(404).json({ message: 'El empleado/paciente seleccionado no existe' });
      return;
    }

    const resolvedCompanyId =
      companyId && typeof companyId === 'string' ? companyId : patient.companyId;
    if (resolvedCompanyId !== patient.companyId) {
      res.status(400).json({ message: 'El empleado seleccionado no pertenece a la empresa indicada' });
      return;
    }

    if (doctorId) {
      const doctorExists = await prisma.doctor.findUnique({ where: { id: String(doctorId) } });
      if (!doctorExists) {
        res.status(404).json({ message: 'El médico seleccionado no existe' });
        return;
      }
    }

    let resolvedDeviceId: string | null = deviceId ? String(deviceId) : null;
    if (resolvedDeviceId) {
      const deviceExists = await prisma.audiometryDevice.findUnique({
        where: { id: resolvedDeviceId },
      });
      if (!deviceExists) {
        res.status(404).json({ message: 'El audiómetro seleccionado no existe' });
        return;
      }
    } else {
      const defaultDevice = await prisma.audiometryDevice.findFirst({
        where: { isActive: true },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      });
      resolvedDeviceId = defaultDevice?.id ?? null;
    }

    let parsedStudyDate = new Date();
    if (studyDate) {
      const dt = new Date(studyDate);
      if (Number.isNaN(dt.getTime())) {
        res.status(400).json({ message: 'La fecha del estudio no es válida' });
        return;
      }
      parsedStudyDate = dt;
    }

    const sanitizedQuestionnaire = sanitizeQuestionnaire(questionnaire);
    const cleanRight = sanitizeThresholds(thresholdsRight);
    const cleanLeft = sanitizeThresholds(thresholdsLeft);
    const autoEval = evaluateAudiometry(cleanRight, cleanLeft);

    const study = await prisma.audiometryStudy.create({
      data: {
        patientId: patient.id,
        companyId: resolvedCompanyId,
        doctorId: doctorId ? String(doctorId) : null,
        deviceId: resolvedDeviceId,
        studyDate: parsedStudyDate,
        otoscopyRight:
          typeof otoscopyRight === 'string' && otoscopyRight.trim()
            ? otoscopyRight.trim()
            : 'NORMAL',
        otoscopyLeft:
          typeof otoscopyLeft === 'string' && otoscopyLeft.trim()
            ? otoscopyLeft.trim()
            : 'NORMAL',
        questionnaire: sanitizedQuestionnaire as unknown as Prisma.InputJsonValue,
        thresholdsRight: cleanRight as unknown as Prisma.InputJsonValue,
        thresholdsLeft: cleanLeft as unknown as Prisma.InputJsonValue,
        descriptionRight:
          typeof descriptionRight === 'string' && descriptionRight.trim()
            ? descriptionRight.trim().slice(0, 2000)
            : autoEval.right.measuredCount > 0
              ? autoEval.right.description
              : null,
        descriptionLeft:
          typeof descriptionLeft === 'string' && descriptionLeft.trim()
            ? descriptionLeft.trim().slice(0, 2000)
            : autoEval.left.measuredCount > 0
              ? autoEval.left.description
              : null,
        diagnosisRight:
          typeof diagnosisRight === 'string' && diagnosisRight.trim()
            ? diagnosisRight.trim().slice(0, 500)
            : autoEval.right.measuredCount > 0
              ? autoEval.right.diagnosis
              : null,
        diagnosisLeft:
          typeof diagnosisLeft === 'string' && diagnosisLeft.trim()
            ? diagnosisLeft.trim().slice(0, 500)
            : autoEval.left.measuredCount > 0
              ? autoEval.left.diagnosis
              : null,
        recommendations:
          typeof recommendations === 'string' && recommendations.trim()
            ? recommendations.trim().slice(0, 2000)
            : autoEval.right.measuredCount > 0 || autoEval.left.measuredCount > 0
              ? autoEval.recommendations
              : null,
      },
      include: studyInclude,
    });

    res.status(201).json({
      message: 'Estudio audiométrico guardado exitosamente',
      study: formatStudyResponse(study),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al registrar estudio audiométrico';
    console.error('Error creating audiometry:', message);
    res.status(500).json({ message: 'Error al registrar estudio audiométrico' });
  }
};

export const updateAudiometry = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.audiometryStudy.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: 'Estudio audiométrico no encontrado' });
      return;
    }

    const {
      doctorId,
      deviceId,
      studyDate,
      otoscopyRight,
      otoscopyLeft,
      questionnaire,
      thresholdsRight,
      thresholdsLeft,
      descriptionRight,
      descriptionLeft,
      diagnosisRight,
      diagnosisLeft,
      recommendations,
    } = req.body;

    if (doctorId !== undefined && doctorId !== null && doctorId !== '') {
      const doctorExists = await prisma.doctor.findUnique({ where: { id: String(doctorId) } });
      if (!doctorExists) {
        res.status(404).json({ message: 'El médico seleccionado no existe' });
        return;
      }
    }

    if (deviceId !== undefined && deviceId !== null && deviceId !== '') {
      const deviceExists = await prisma.audiometryDevice.findUnique({ where: { id: String(deviceId) } });
      if (!deviceExists) {
        res.status(404).json({ message: 'El audiómetro seleccionado no existe' });
        return;
      }
    }

    let parsedStudyDate = existing.studyDate;
    if (studyDate !== undefined) {
      const dt = new Date(studyDate);
      if (Number.isNaN(dt.getTime())) {
        res.status(400).json({ message: 'La fecha del estudio no es válida' });
        return;
      }
      parsedStudyDate = dt;
    }

    const updated = await prisma.audiometryStudy.update({
      where: { id },
      data: {
        doctorId: doctorId !== undefined ? (doctorId ? String(doctorId) : null) : existing.doctorId,
        deviceId: deviceId !== undefined ? (deviceId ? String(deviceId) : null) : existing.deviceId,
        studyDate: parsedStudyDate,
        otoscopyRight:
          otoscopyRight !== undefined
            ? typeof otoscopyRight === 'string' && otoscopyRight.trim()
              ? otoscopyRight.trim()
              : 'NORMAL'
            : existing.otoscopyRight,
        otoscopyLeft:
          otoscopyLeft !== undefined
            ? typeof otoscopyLeft === 'string' && otoscopyLeft.trim()
              ? otoscopyLeft.trim()
              : 'NORMAL'
            : existing.otoscopyLeft,
        questionnaire:
          questionnaire !== undefined
            ? (sanitizeQuestionnaire(questionnaire) as unknown as Prisma.InputJsonValue)
            : undefined,
        thresholdsRight:
          thresholdsRight !== undefined
            ? (sanitizeThresholds(thresholdsRight) as unknown as Prisma.InputJsonValue)
            : undefined,
        thresholdsLeft:
          thresholdsLeft !== undefined
            ? (sanitizeThresholds(thresholdsLeft) as unknown as Prisma.InputJsonValue)
            : undefined,
        descriptionRight:
          descriptionRight !== undefined
            ? typeof descriptionRight === 'string'
              ? descriptionRight.trim().slice(0, 2000) || null
              : null
            : existing.descriptionRight,
        descriptionLeft:
          descriptionLeft !== undefined
            ? typeof descriptionLeft === 'string'
              ? descriptionLeft.trim().slice(0, 2000) || null
              : null
            : existing.descriptionLeft,
        diagnosisRight:
          diagnosisRight !== undefined
            ? typeof diagnosisRight === 'string'
              ? diagnosisRight.trim().slice(0, 500) || null
              : null
            : existing.diagnosisRight,
        diagnosisLeft:
          diagnosisLeft !== undefined
            ? typeof diagnosisLeft === 'string'
              ? diagnosisLeft.trim().slice(0, 500) || null
              : null
            : existing.diagnosisLeft,
        recommendations:
          recommendations !== undefined
            ? typeof recommendations === 'string'
              ? recommendations.trim().slice(0, 2000) || null
              : null
            : existing.recommendations,
      },
      include: studyInclude,
    });

    res.status(200).json({
      message: 'Estudio audiométrico actualizado exitosamente',
      study: formatStudyResponse(updated),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar estudio audiométrico';
    console.error('Error updating audiometry:', message);
    res.status(500).json({ message: 'Error al actualizar estudio audiométrico' });
  }
};

export const evaluateAudiometryThresholds = async (req: Request, res: Response): Promise<void> => {
  try {
    const cleanRight = sanitizeThresholds(req.body?.thresholdsRight);
    const cleanLeft = sanitizeThresholds(req.body?.thresholdsLeft);
    const evaluation = evaluateAudiometry(cleanRight, cleanLeft);
    res.status(200).json(evaluation);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al evaluar umbrales audiométricos';
    console.error('Error evaluating audiometry thresholds:', message);
    res.status(500).json({ message: 'Error al evaluar umbrales audiométricos' });
  }
};

export const downloadAudiometryPdf = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const [study, clinicSettings] = await Promise.all([
      prisma.audiometryStudy.findUnique({
        where: { id },
        include: studyInclude,
      }),
      prisma.clinicSettings.findUnique({ where: { id: 'default' } }),
    ]);

    if (!study) {
      res.status(404).json({ message: 'Estudio audiométrico no encontrado' });
      return;
    }

    const pdfBuffer = await generateAudiometryPdfBuffer({
      id: study.id,
      studyDate: study.studyDate,
      otoscopyRight: study.otoscopyRight,
      otoscopyLeft: study.otoscopyLeft,
      questionnaire: study.questionnaire,
      thresholdsRight: sanitizeThresholds(study.thresholdsRight),
      thresholdsLeft: sanitizeThresholds(study.thresholdsLeft),
      descriptionRight: study.descriptionRight,
      descriptionLeft: study.descriptionLeft,
      diagnosisRight: study.diagnosisRight,
      diagnosisLeft: study.diagnosisLeft,
      recommendations: study.recommendations,
      patient: study.patient,
      company: study.company,
      doctor: study.doctor,
      device: study.device,
      clinicSettings,
    });

    const safeTag = (study.patient.employeeNumber || study.patient.lastName || study.id.slice(0, 8))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const dateTag = study.studyDate.toISOString().slice(0, 10);
    const filename = `audiometria-${safeTag}-${dateTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    res.setHeader('Content-Length', pdfBuffer.length);
    res.status(200).send(pdfBuffer);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al generar el PDF de audiometría';
    console.error('Error generating audiometry PDF:', message);
    res.status(500).json({ message: 'Error al generar el PDF de audiometría' });
  }
};

export const deleteAudiometry = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.audiometryStudy.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: 'Estudio audiométrico no encontrado' });
      return;
    }

    await prisma.audiometryStudy.delete({ where: { id } });
    res.status(200).json({ message: 'Estudio audiométrico eliminado exitosamente' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar estudio audiométrico';
    console.error('Error deleting audiometry:', message);
    res.status(500).json({ message: 'Error al eliminar estudio audiométrico' });
  }
};
