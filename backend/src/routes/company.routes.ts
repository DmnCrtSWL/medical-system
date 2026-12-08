import { Router } from 'express';
import {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
} from '../controllers/company.controller';
import { importPatientsFromSpreadsheet } from '../controllers/patient.controller';
import { authenticateToken } from '../middlewares/auth.middleware';
import { uploadSpreadsheet } from '../middlewares/upload.middleware';

const router = Router();

// Proteger todas las rutas con token Bearer JWT
router.use(authenticateToken);

router.get('/', getCompanies);
router.get('/:id', getCompanyById);
router.post('/', createCompany);
router.put('/:id', updateCompany);
router.delete('/:id', deleteCompany);
router.post('/:companyId/patients/import', uploadSpreadsheet.single('file'), importPatientsFromSpreadsheet);

export default router;
