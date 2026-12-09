import { Request, Response } from 'express';
import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';

const safeDeletePatientPhoto = (photoUrl: string | null | undefined) => {
  if (!photoUrl || !photoUrl.startsWith('/uploads/photos/')) return;
  try {
    const baseDir = path.resolve(__dirname, '../../uploads/photos');
    const filename = path.basename(photoUrl);
    if (!filename || filename === '.' || filename === '..') return;
    const fullPath = path.resolve(baseDir, filename);
    if (fullPath.startsWith(baseDir + path.sep) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // No bloquear por limpieza de archivo huérfano
  }
};

const normalizeTextKey = (raw: string): string =>
  raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const normalizeHeader = (raw: string): string =>
  raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ')
    .trim();

const normalizeGender = (raw: unknown): string | null => {
  if (raw === null || raw === undefined) return null;
  const val = String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (!val) return null;
  if (['M', 'MASCULINO', 'HOMBRE', 'H', 'MALE'].includes(val)) return 'M';
  if (['F', 'FEMENINO', 'MUJER', 'FEMALE'].includes(val)) return 'F';
  return null;
};

const parseFlexibleDate = (raw: unknown): Date | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw;
  }
  // Seriales de Excel válidos para fechas humanas/laborales (>= 10000 = año 1927, evita confundir años de 4 dígitos)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 10000 && raw < 100000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const str = String(raw).trim();
  if (!str) return null;

  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (num >= 10000 && num < 100000) {
      const utcMs = Math.round((num - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
  }

  // DD/MM/YYYY o DD-MM-YYYY con validación estricta anti-rollover (evita 31/02 -> 03/03)
  const dmy = str.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += year >= 30 ? 1900 : 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        !Number.isNaN(dt.getTime()) &&
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      ) {
        return dt;
      }
      return null;
    }
    return null;
  }

  // YYYY-MM-DD o ISO
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      !Number.isNaN(dt.getTime()) &&
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() === month - 1 &&
      dt.getUTCDate() === day
    ) {
      return dt;
    }
    return null;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const splitFullName = (fullName: string): { firstName: string; lastName: string } => {
  const clean = fullName.replace(/\s+/g, ' ').trim();
  if (!clean) return { firstName: '', lastName: '' };
  const parts = clean.split(' ');
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: '' };
  }
  if (parts.length === 2) {
    return { firstName: parts[0], lastName: parts[1] };
  }
  return {
    lastName: `${parts[0]} ${parts[1]}`.trim(),
    firstName: parts.slice(2).join(' ').trim(),
  };
};

const extractCellPrimitive = (val: ExcelJS.CellValue): unknown => {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'object') {
    if ('error' in val) return null;
    if ('result' in val && val.result !== undefined) {
      const r = val.result;
      if (r instanceof Date || typeof r === 'string' || typeof r === 'number' || typeof r === 'boolean') {
        return r;
      }
      return null;
    }
    if ('text' in val && typeof val.text === 'string') return val.text;
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((rt) => rt.text).join('');
    }
    if ('hyperlink' in val && 'text' in val && typeof (val as { text?: unknown }).text === 'string') {
      return (val as { text: string }).text;
    }
    return null;
  }
  return val;
};

const detectCsvDelimiter = (content: string): string => {
  const firstLine = content.split(/\r?\n/, 1)[0] || '';
  const commas = (firstLine.match(/,/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  return semicolons > commas ? ';' : ',';
};

const parseCsvRows = (content: string): { rowNumber: number; values: unknown[] }[] => {
  const delimiter = detectCsvDelimiter(content);
  const rows: { rowNumber: number; values: unknown[] }[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let lineNum = 1;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push({ rowNumber: lineNum, values: row });
      row = [];
      field = '';
      lineNum++;
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push({ rowNumber: lineNum, values: row });
      row = [];
      field = '';
      lineNum++;
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push({ rowNumber: lineNum, values: row });
  }
  return rows;
};

type ColumnRole =
  | 'employeeNumber'
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'paternalLastName'
  | 'maternalLastName'
  | 'gender'
  | 'dateOfBirth'
  | 'hireDate'
  | 'workArea'
  | 'jobTitle'
  | 'email'
  | 'phone';

const HEADER_ALIASES: Record<ColumnRole, string[]> = {
  employeeNumber: [
    'nn',
    '# empleado',
    'no empleado',
    'no de empleado',
    'num empleado',
    'numero empleado',
    'numero de empleado',
    'ficha',
    'id empleado',
    'employee number',
    'employeenumber',
    'clave',
  ],
  fullName: [
    'nombre s',
    'nombre completo',
    'nombre',
    'empleado',
    'trabajador',
    'paciente',
    'full name',
    'fullname',
  ],
  firstName: ['nombres', 'first name', 'firstname'],
  lastName: ['apellidos', 'apellido', 'last name', 'lastname'],
  paternalLastName: ['apellido paterno', 'paterno'],
  maternalLastName: ['apellido materno', 'materno'],
  gender: ['sexo', 'genero', 'gender'],
  dateOfBirth: [
    'fecha de nacimiento',
    'fecha nacimiento',
    'f nacimiento',
    'nacimiento',
    'dob',
    'date of birth',
    'dateofbirth',
  ],
  hireDate: ['fecha ingreso', 'fecha de ingreso', 'f ingreso', 'ingreso', 'hire date', 'hiredate'],
  workArea: [
    'area',
    'area de trabajo',
    'departamento',
    'depto',
    'planta',
    'work area',
    'workarea',
    'seccion',
  ],
  jobTitle: ['puesto', 'puesto de trabajo', 'cargo', 'job title', 'jobtitle', 'posicion'],
  email: ['email', 'correo', 'correo electronico', 'e mail'],
  phone: ['telefono', 'tel', 'celular', 'phone', 'movil'],
};

const matchColumnRole = (normalizedHeader: string): ColumnRole | null => {
  if (!normalizedHeader) return null;
  for (const [role, aliases] of Object.entries(HEADER_ALIASES) as [ColumnRole, string[]][]) {
    if (aliases.includes(normalizedHeader)) {
      return role;
    }
  }
  return null;
};

interface ParsedImportRow {
  rowNumber: number;
  employeeNumber: string | null;
  firstName: string;
  lastName: string;
  gender: string | null;
  dateOfBirth: Date | null;
  hireDate: Date | null;
  workArea: string | null;
  jobTitle: string | null;
  email: string | null;
  phone: string | null;
}

const detectHeaderAndParseMatrix = (
  matrix: { rowNumber: number; values: unknown[] }[]
): {
  headerRowIndex: number;
  detectedColumns: Record<string, string>;
  rows: ParsedImportRow[];
  errors: { row: number; reason: string }[];
} => {
  let bestHeaderPos = -1;
  let bestMap = new Map<ColumnRole, number>();
  let bestScore = 0;

  const maxScan = Math.min(matrix.length, 12);
  for (let i = 0; i < maxScan; i++) {
    const row = matrix[i]?.values || [];
    const candidateMap = new Map<ColumnRole, number>();
    row.forEach((cell, colIdx) => {
      if (cell === null || cell === undefined) return;
      const norm = normalizeHeader(String(cell));
      const role = matchColumnRole(norm);
      if (role && !candidateMap.has(role)) {
        candidateMap.set(role, colIdx);
      }
    });
    const hasName =
      candidateMap.has('fullName') ||
      candidateMap.has('firstName') ||
      candidateMap.has('paternalLastName');
    const score = candidateMap.size + (hasName ? 2 : 0);
    if (hasName && score > bestScore) {
      bestScore = score;
      bestHeaderPos = i;
      bestMap = candidateMap;
    }
  }

  if (bestHeaderPos === -1) {
    return {
      headerRowIndex: -1,
      detectedColumns: {},
      rows: [],
      errors: [
        {
          row: 1,
          reason:
            'No se detectaron columnas válidas de empleados (se esperaba al menos NOMBRE(S) o Nombre/Apellidos).',
        },
      ],
    };
  }

  const headerRow = matrix[bestHeaderPos].values;
  const detectedColumns: Record<string, string> = {};
  bestMap.forEach((colIdx, role) => {
    detectedColumns[role] = String(headerRow[colIdx] ?? '');
  });

  const rows: ParsedImportRow[] = [];
  const errors: { row: number; reason: string }[] = [];

  for (let r = bestHeaderPos + 1; r < matrix.length; r++) {
    const { rowNumber, values: rawRow } = matrix[r];
    const hasAnyValue = rawRow.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '');
    if (!hasAnyValue) continue;

    const getVal = (role: ColumnRole): unknown => {
      const idx = bestMap.get(role);
      return idx !== undefined ? rawRow[idx] : undefined;
    };

    const getStr = (role: ColumnRole): string | null => {
      const val = getVal(role);
      if (val === null || val === undefined) return null;
      const clean = String(val).replace(/\s+/g, ' ').trim();
      return clean === '' ? null : clean;
    };

    let firstName = '';
    let lastName = '';

    const paternal = getStr('paternalLastName');
    const maternal = getStr('maternalLastName');
    const explicitFirst = getStr('firstName');
    const explicitLast = getStr('lastName');
    const fullName = getStr('fullName');

    if (paternal || maternal) {
      lastName = [paternal, maternal].filter(Boolean).join(' ').trim();
      firstName = (explicitFirst || fullName || '').trim();
    } else if (explicitFirst && explicitLast) {
      firstName = explicitFirst;
      lastName = explicitLast;
    } else if (fullName && explicitLast) {
      firstName = fullName;
      lastName = explicitLast;
    } else if (fullName) {
      const split = splitFullName(fullName);
      firstName = split.firstName;
      lastName = split.lastName;
    } else if (explicitFirst) {
      const split = splitFullName(explicitFirst);
      firstName = split.firstName;
      lastName = split.lastName;
    }

    if (!firstName && !lastName) {
      errors.push({ row: rowNumber, reason: 'Fila omitida: sin nombre del empleado.' });
      continue;
    }

    const combinedUpper = `${firstName} ${lastName}`.toUpperCase();
    if (/^(TOTAL|SUBTOTAL|PROGRAMADAS|AREA|PLAN)$/.test(combinedUpper.trim())) {
      continue;
    }

    rows.push({
      rowNumber,
      employeeNumber: getStr('employeeNumber'),
      firstName: firstName || lastName,
      lastName: firstName ? lastName : '',
      gender: normalizeGender(getVal('gender')),
      dateOfBirth: parseFlexibleDate(getVal('dateOfBirth')),
      hireDate: parseFlexibleDate(getVal('hireDate')),
      workArea: getStr('workArea'),
      jobTitle: getStr('jobTitle'),
      email: getStr('email')?.toLowerCase() ?? null,
      phone: getStr('phone'),
    });
  }

  return { headerRowIndex: matrix[bestHeaderPos].rowNumber, detectedColumns, rows, errors };
};

export const getPatients = async (req: Request, res: Response): Promise<void> => {
  try {
    const { companyId, search, workArea } = req.query;

    const where: Prisma.PatientWhereInput = {};
    if (companyId && typeof companyId === 'string' && companyId !== 'ALL') {
      where.companyId = companyId;
    }
    if (workArea && typeof workArea === 'string' && workArea.trim() !== '') {
      where.workArea = { contains: workArea.trim(), mode: 'insensitive' };
    }
    if (search && typeof search === 'string' && search.trim() !== '') {
      const q = search.trim();
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { employeeNumber: { contains: q, mode: 'insensitive' } },
        { workArea: { contains: q, mode: 'insensitive' } },
        { jobTitle: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const patients = await prisma.patient.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        company: {
          select: { id: true, name: true },
        },
        _count: {
          select: { audiometries: true, consultations: true },
        },
      },
    });

    res.status(200).json(patients);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar pacientes';
    console.error('Error fetching patients:', message);
    res.status(500).json({ message: 'Error al consultar pacientes' });
  }
};

export const getPatientById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const patient = await prisma.patient.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true } },
        consultations: { orderBy: { consultationDate: 'desc' } },
        audiometries: {
          orderBy: { studyDate: 'desc' },
          include: {
            doctor: { include: { user: { select: { name: true } } } },
            device: true,
          },
        },
        informedConsents: { orderBy: { signedAt: 'desc' } },
      },
    });

    if (!patient) {
      res.status(404).json({ message: 'Paciente no encontrado' });
      return;
    }

    res.status(200).json(patient);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar detalle de paciente';
    console.error('Error fetching patient:', message);
    res.status(500).json({ message: 'Error al consultar detalle de paciente' });
  }
};

export const createPatient = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      gender,
      dateOfBirth,
      hireDate,
      employeeNumber,
      workArea,
      jobTitle,
      companyId,
    } = req.body;

    if (!firstName || typeof firstName !== 'string' || !firstName.trim()) {
      res.status(400).json({ message: 'El nombre del paciente es obligatorio' });
      return;
    }
    if (!companyId || typeof companyId !== 'string') {
      res.status(400).json({ message: 'La empresa asignada es obligatoria' });
      return;
    }

    const parsedDob = dateOfBirth ? parseFlexibleDate(dateOfBirth) : null;
    if (dateOfBirth && !parsedDob) {
      res.status(400).json({ message: 'La fecha de nacimiento no tiene un formato válido' });
      return;
    }
    const parsedHire = hireDate ? parseFlexibleDate(hireDate) : null;
    if (hireDate && !parsedHire) {
      res.status(400).json({ message: 'La fecha de ingreso no tiene un formato válido' });
      return;
    }

    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) {
      res.status(404).json({ message: 'La empresa seleccionada no existe' });
      return;
    }

    const photoUrl = req.file ? `/uploads/photos/${req.file.filename}` : null;

    const patient = await prisma.patient.create({
      data: {
        firstName: firstName.trim(),
        lastName: typeof lastName === 'string' ? lastName.trim() : '',
        email: email ? String(email).trim().toLowerCase() : null,
        phone: phone ? String(phone).trim() : null,
        gender: normalizeGender(gender),
        dateOfBirth: parsedDob,
        hireDate: parsedHire,
        employeeNumber: employeeNumber ? String(employeeNumber).trim() : null,
        workArea: workArea ? String(workArea).trim() : null,
        jobTitle: jobTitle ? String(jobTitle).trim() : null,
        photoUrl,
        companyId,
      },
      include: {
        company: { select: { id: true, name: true } },
      },
    });

    res.status(201).json(patient);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al crear paciente';
    console.error('Error creating patient:', message);
    res.status(500).json({ message: 'Error al crear paciente' });
  }
};

export const updatePatient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.patient.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: 'Paciente no encontrado' });
      return;
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      gender,
      dateOfBirth,
      hireDate,
      employeeNumber,
      workArea,
      jobTitle,
      companyId,
    } = req.body;

    if (firstName !== undefined && (typeof firstName !== 'string' || !firstName.trim())) {
      res.status(400).json({ message: 'El nombre del paciente no puede quedar vacío' });
      return;
    }

    if (companyId !== undefined && companyId !== existing.companyId) {
      const targetCompany = await prisma.company.findUnique({ where: { id: String(companyId) } });
      if (!targetCompany) {
        res.status(404).json({ message: 'La empresa seleccionada no existe' });
        return;
      }
    }

    let resolvedDob = existing.dateOfBirth;
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === null || dateOfBirth === '') {
        resolvedDob = null;
      } else {
        const parsed = parseFlexibleDate(dateOfBirth);
        if (!parsed) {
          res.status(400).json({ message: 'La fecha de nacimiento no tiene un formato válido' });
          return;
        }
        resolvedDob = parsed;
      }
    }

    let resolvedHireDate = existing.hireDate;
    if (hireDate !== undefined) {
      if (hireDate === null || hireDate === '') {
        resolvedHireDate = null;
      } else {
        const parsed = parseFlexibleDate(hireDate);
        if (!parsed) {
          res.status(400).json({ message: 'La fecha de ingreso no tiene un formato válido' });
          return;
        }
        resolvedHireDate = parsed;
      }
    }

    let resolvedPhotoUrl = existing.photoUrl;
    if (req.file) {
      safeDeletePatientPhoto(existing.photoUrl);
      resolvedPhotoUrl = `/uploads/photos/${req.file.filename}`;
    } else if (req.body.removePhotoFile === 'true' || req.body.removePhotoFile === true) {
      safeDeletePatientPhoto(existing.photoUrl);
      resolvedPhotoUrl = null;
    }

    const updated = await prisma.patient.update({
      where: { id },
      data: {
        firstName: firstName !== undefined ? String(firstName).trim() : existing.firstName,
        lastName: lastName !== undefined ? String(lastName).trim() : existing.lastName,
        email: email !== undefined ? (email ? String(email).trim().toLowerCase() : null) : existing.email,
        phone: phone !== undefined ? (phone ? String(phone).trim() : null) : existing.phone,
        gender: gender !== undefined ? normalizeGender(gender) : existing.gender,
        dateOfBirth: resolvedDob,
        hireDate: resolvedHireDate,
        employeeNumber:
          employeeNumber !== undefined
            ? employeeNumber
              ? String(employeeNumber).trim()
              : null
            : existing.employeeNumber,
        workArea: workArea !== undefined ? (workArea ? String(workArea).trim() : null) : existing.workArea,
        jobTitle: jobTitle !== undefined ? (jobTitle ? String(jobTitle).trim() : null) : existing.jobTitle,
        photoUrl: resolvedPhotoUrl,
        companyId: companyId !== undefined ? String(companyId) : existing.companyId,
      },
      include: {
        company: { select: { id: true, name: true } },
      },
    });

    res.status(200).json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar paciente';
    console.error('Error updating patient:', message);
    res.status(500).json({ message: 'Error al actualizar paciente' });
  }
};

export const deletePatient = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.patient.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: 'Paciente no encontrado' });
      return;
    }
    safeDeletePatientPhoto(existing.photoUrl);
    await prisma.patient.delete({ where: { id } });
    res.status(200).json({ message: 'Paciente eliminado exitosamente' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar paciente';
    console.error('Error deleting patient:', message);
    res.status(500).json({ message: 'Error al eliminar paciente' });
  }
};

export const importPatientsFromSpreadsheet = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = req.params.companyId || req.body.companyId;
    if (!companyId || typeof companyId !== 'string') {
      res.status(400).json({ message: 'Debes indicar la empresa destino (companyId)' });
      return;
    }

    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) {
      res.status(404).json({ message: 'Empresa cliente no encontrada' });
      return;
    }

    if (!req.file || !req.file.buffer) {
      res.status(400).json({ message: 'Debes adjuntar un archivo Excel (.xlsx) o CSV (.csv)' });
      return;
    }

    const requestedSheet =
      typeof req.body.sheetName === 'string' && req.body.sheetName.trim() !== ''
        ? req.body.sheetName.trim()
        : typeof req.query.sheetName === 'string' && req.query.sheetName.trim() !== ''
          ? req.query.sheetName.trim()
          : undefined;

    const dryRun =
      req.body.dryRun === 'true' ||
      req.body.dryRun === true ||
      req.query.dryRun === 'true';

    const ext = path.extname(req.file.originalname).toLowerCase();
    let availableSheets: string[] = [];
    let selectedSheetName = 'CSV';
    let matrix: { rowNumber: number; values: unknown[] }[] = [];

    if (ext === '.csv') {
      let text = req.file.buffer.toString('utf-8').replace(/^\uFEFF/, '');
      if (text.includes('\uFFFD')) {
        text = req.file.buffer.toString('latin1');
      }
      matrix = parseCsvRows(text);
      availableSheets = ['CSV'];
    } else {
      const workbook = new ExcelJS.Workbook();
      const arrayBuf = req.file.buffer.buffer.slice(
        req.file.buffer.byteOffset,
        req.file.buffer.byteOffset + req.file.buffer.byteLength
      ) as ArrayBuffer;
      try {
        await workbook.xlsx.load(arrayBuf);
      } catch {
        res.status(400).json({ message: 'El archivo .xlsx está corrupto o no es un libro de Excel válido.' });
        return;
      }

      availableSheets = workbook.worksheets.map((ws) => ws.name);
      if (availableSheets.length === 0) {
        res.status(400).json({ message: 'El archivo Excel no contiene hojas de cálculo.' });
        return;
      }

      let worksheet: ExcelJS.Worksheet | undefined;
      if (requestedSheet) {
        worksheet = workbook.getWorksheet(requestedSheet);
        if (!worksheet) {
          res.status(400).json({
            message: `La hoja "${requestedSheet}" no existe en el archivo.`,
            availableSheets,
          });
          return;
        }
      } else {
        const preferred = workbook.worksheets.find((ws) =>
          /audiom|empleado|paciente|plantilla|personal/i.test(ws.name)
        );
        worksheet = preferred || workbook.worksheets[0];
      }

      selectedSheetName = worksheet.name;
      worksheet.eachRow({ includeEmpty: false }, (row) => {
        const values: unknown[] = [];
        for (let col = 1; col <= row.cellCount; col++) {
          values.push(extractCellPrimitive(row.getCell(col).value));
        }
        matrix.push({ rowNumber: row.number, values });
      });
    }

    const parsed = detectHeaderAndParseMatrix(matrix);

    if (parsed.headerRowIndex === -1) {
      res.status(422).json({
        message: parsed.errors[0]?.reason || 'No se pudieron detectar encabezados válidos en la hoja seleccionada.',
        sheetName: selectedSheetName,
        availableSheets,
      });
      return;
    }

    if (dryRun) {
      res.status(200).json({
        dryRun: true,
        company: { id: company.id, name: company.name },
        sheetName: selectedSheetName,
        availableSheets,
        headerRow: parsed.headerRowIndex,
        detectedColumns: parsed.detectedColumns,
        totalRows: parsed.rows.length,
        errorCount: parsed.errors.length,
        errors: parsed.errors.slice(0, 20),
        sample: parsed.rows.slice(0, 10),
      });
      return;
    }

    const existingPatients = await prisma.patient.findMany({
      where: { companyId },
      select: { id: true, employeeNumber: true, firstName: true, lastName: true },
    });

    const byEmployeeNumber = new Map<string, string>();
    const byFullName = new Map<string, string>();

    existingPatients.forEach((p) => {
      if (p.employeeNumber) {
        byEmployeeNumber.set(p.employeeNumber.trim().toLowerCase(), p.id);
      }
      const key = normalizeTextKey(`${p.firstName} ${p.lastName}`);
      if (key) {
        byFullName.set(key, p.id);
      }
    });

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const importErrors = [...parsed.errors];

    // Deduplicar dentro del mismo archivo (prevalece la primera aparición por ficha o nombre)
    const seenInFile = new Set<string>();

    for (const item of parsed.rows) {
      const empKey = item.employeeNumber ? item.employeeNumber.trim().toLowerCase() : null;
      const nameKey = normalizeTextKey(`${item.firstName} ${item.lastName}`);
      const dedupeKey = empKey ? `emp:${empKey}` : `name:${nameKey}`;

      if (seenInFile.has(dedupeKey)) {
        skipped++;
        continue;
      }
      seenInFile.add(dedupeKey);

      const existingId =
        (empKey && byEmployeeNumber.get(empKey)) ||
        (!empKey ? byFullName.get(nameKey) : undefined);

      try {
        if (existingId) {
          await prisma.patient.update({
            where: { id: existingId },
            data: {
              firstName: item.firstName,
              lastName: item.lastName,
              ...(item.employeeNumber ? { employeeNumber: item.employeeNumber } : {}),
              ...(item.gender ? { gender: item.gender } : {}),
              ...(item.dateOfBirth ? { dateOfBirth: item.dateOfBirth } : {}),
              ...(item.hireDate ? { hireDate: item.hireDate } : {}),
              ...(item.workArea ? { workArea: item.workArea } : {}),
              ...(item.jobTitle ? { jobTitle: item.jobTitle } : {}),
              ...(item.email ? { email: item.email } : {}),
              ...(item.phone ? { phone: item.phone } : {}),
            },
          });
          updated++;
        } else {
          const createdPatient = await prisma.patient.create({
            data: {
              companyId,
              firstName: item.firstName,
              lastName: item.lastName,
              employeeNumber: item.employeeNumber,
              gender: item.gender,
              dateOfBirth: item.dateOfBirth,
              hireDate: item.hireDate,
              workArea: item.workArea,
              jobTitle: item.jobTitle,
              email: item.email,
              phone: item.phone,
            },
          });
          if (empKey) byEmployeeNumber.set(empKey, createdPatient.id);
          if (nameKey) byFullName.set(nameKey, createdPatient.id);
          created++;
        }
      } catch (rowErr: unknown) {
        console.error(`Error importing patient row ${item.rowNumber}:`, rowErr);
        importErrors.push({
          row: item.rowNumber,
          reason: 'No se pudo guardar el registro por un error de validación o integridad.',
        });
      }
    }

    res.status(200).json({
      message: `Importación completada: ${created} creados, ${updated} actualizados.`,
      company: { id: company.id, name: company.name },
      sheetName: selectedSheetName,
      availableSheets,
      detectedColumns: parsed.detectedColumns,
      totalRows: parsed.rows.length,
      created,
      updated,
      skipped,
      errorCount: importErrors.length,
      errors: importErrors.slice(0, 30),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al procesar el archivo de importación';
    console.error('Error importing patients:', message);
    res.status(500).json({ message: 'Error al procesar el archivo de importación' });
  }
};
