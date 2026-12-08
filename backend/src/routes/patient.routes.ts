import { Router } from 'express';
import {
  getPatients,
  getPatientById,
  createPatient,
  updatePatient,
  deletePatient,
} from '../controllers/patient.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getPatients);
router.get('/:id', getPatientById);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), createPatient);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), updatePatient);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deletePatient);

export default router;
