import { Request } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const UPLOADS_ROOT = path.join(__dirname, '../../uploads');
const LICENSES_DIR = path.join(UPLOADS_ROOT, 'licenses');
const SIGNATURES_DIR = path.join(UPLOADS_ROOT, 'signatures');
const STAMPS_DIR = path.join(UPLOADS_ROOT, 'stamps');

[LICENSES_DIR, SIGNATURES_DIR, STAMPS_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const sanitizeFilename = (originalName: string): string => {
  const ext = path.extname(originalName).toLowerCase();
  const sanitizedBase = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 30);
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  return `${sanitizedBase}-${uniqueSuffix}${ext}`;
};

// Configuración de almacenamiento para testigos de cédula
const licenseStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, LICENSES_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname));
  },
});

// Configuración de almacenamiento por campo para activos de doctores (cédula, firma, sello)
const doctorAssetsStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'signatureFile') {
      cb(null, SIGNATURES_DIR);
    } else if (file.fieldname === 'stampFile') {
      cb(null, STAMPS_DIR);
    } else {
      cb(null, LICENSES_DIR);
    }
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname));
  },
});

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const LICENSE_MIMES = ['application/pdf', ...IMAGE_MIMES];

const licenseFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  if (LICENSE_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Formato no soportado. Únicamente se admiten archivos PDF o imágenes (JPEG, PNG, WEBP).'));
  }
};

const doctorAssetsFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  if (file.fieldname === 'signatureFile' || file.fieldname === 'stampFile') {
    if (IMAGE_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('La firma y el sello digital deben ser imágenes (PNG, JPEG o WEBP).'));
    }
    return;
  }

  if (LICENSE_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Formato no soportado. Únicamente se admiten archivos PDF o imágenes (JPEG, PNG, WEBP).'));
  }
};

export const uploadLicense = multer({
  storage: licenseStorage,
  fileFilter: licenseFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // Límite máximo de 10 MB
  },
});

export const uploadDoctorAssets = multer({
  storage: doctorAssetsStorage,
  fileFilter: doctorAssetsFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // Límite máximo de 10 MB por archivo
  },
}).fields([
  { name: 'licenseFile', maxCount: 1 },
  { name: 'signatureFile', maxCount: 1 },
  { name: 'stampFile', maxCount: 1 },
]);

const SPREADSHEET_EXTS = ['.xlsx', '.csv'];
const SPREADSHEET_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'application/csv',
  'text/plain',
  'application/vnd.ms-excel',
  'application/octet-stream',
];

export const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (SPREADSHEET_EXTS.includes(ext) && SPREADSHEET_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else if (SPREADSHEET_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato no soportado. Sube un archivo Excel (.xlsx) o CSV (.csv).'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // Límite máximo de 10 MB
  },
});
