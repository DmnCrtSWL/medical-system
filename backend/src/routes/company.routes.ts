import { Router } from 'express';
import {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
} from '../controllers/company.controller';
import { importPatientsFromSpreadsheet } from '../controllers/patient.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';
import { uploadSpreadsheet } from '../middlewares/upload.middleware';

const router = Router();

// Proteger todas las rutas con token Bearer JWT
router.use(authenticateToken);

router.get('/', getCompanies);
router.get('/:id', getCompanyById);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE']), createCompany);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), updateCompany);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deleteCompany);
router.post(
  '/:companyId/patients/import',
  authorizeRole(['ADMIN', 'OPERATIVE']),
  uploadSpreadsheet.single('file'),
  importPatientsFromSpreadsheet
);

export default router;
