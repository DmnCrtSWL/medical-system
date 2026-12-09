import { Request } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const UPLOADS_ROOT = path.join(__dirname, '../../uploads');
const LICENSES_DIR = path.join(UPLOADS_ROOT, 'licenses');
const SIGNATURES_DIR = path.join(UPLOADS_ROOT, 'signatures');
const STAMPS_DIR = path.join(UPLOADS_ROOT, 'stamps');
const LOGOS_DIR = path.join(UPLOADS_ROOT, 'logos');
const PHOTOS_DIR = path.join(UPLOADS_ROOT, 'photos');

[LICENSES_DIR, SIGNATURES_DIR, STAMPS_DIR, LOGOS_DIR, PHOTOS_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const SIGNATURE_MIMES = ['image/jpeg', 'image/png'];
const SIGNATURE_EXTS = ['.jpg', '.jpeg', '.png'];
const LICENSE_MIMES = ['application/pdf', ...IMAGE_MIMES];
const LICENSE_EXTS = ['.pdf', ...IMAGE_EXTS];

const sanitizeFilename = (originalName: string, mimetype: string): string => {
  const originalExt = path.extname(originalName).toLowerCase();
  const safeExt = MIME_TO_EXT[mimetype] || '.bin';
  const sanitizedBase = path
    .basename(originalName, originalExt)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 30) || 'file';
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  return `${sanitizedBase}-${uniqueSuffix}${safeExt}`;
};

const licenseStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, LICENSES_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname, file.mimetype));
  },
});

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
    cb(null, sanitizeFilename(file.originalname, file.mimetype));
  },
});

const licenseFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (LICENSE_MIMES.includes(file.mimetype) && LICENSE_EXTS.includes(ext)) {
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
  const ext = path.extname(file.originalname).toLowerCase();

  if (file.fieldname === 'signatureFile' || file.fieldname === 'stampFile') {
    if (SIGNATURE_MIMES.includes(file.mimetype) && SIGNATURE_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('La firma y el sello digital deben ser imágenes PNG o JPEG (compatibles con PDF).'));
    }
    return;
  }

  if (LICENSE_MIMES.includes(file.mimetype) && LICENSE_EXTS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Formato no soportado. Únicamente se admiten archivos PDF o imágenes (JPEG, PNG, WEBP).'));
  }
};

export const uploadLicense = multer({
  storage: licenseStorage,
  fileFilter: licenseFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

export const uploadDoctorAssets = multer({
  storage: doctorAssetsStorage,
  fileFilter: doctorAssetsFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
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
  '',
];

export const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (SPREADSHEET_EXTS.includes(ext) && SPREADSHEET_MIMES.includes(mime)) {
      cb(null, true);
    } else {
      cb(new Error('Formato no soportado. Sube un archivo Excel (.xlsx) o CSV (.csv).'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, LOGOS_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname, file.mimetype));
  },
});

export const uploadLogo = multer({
  storage: logoStorage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (SIGNATURE_MIMES.includes(file.mimetype) && SIGNATURE_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('El logotipo debe ser una imagen PNG o JPEG (compatible con PDF).'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
}).single('logoFile');

const patientPhotoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PHOTOS_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname, file.mimetype));
  },
});

export const uploadPatientPhoto = multer({
  storage: patientPhotoStorage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (SIGNATURE_MIMES.includes(file.mimetype) && SIGNATURE_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('La fotografía del trabajador debe ser una imagen JPG o PNG (compatible con PDF).'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
}).single('photoFile');
