import { Router } from 'express';
import {
  getDoctors,
  getDoctorById,
  createDoctor,
  updateDoctor,
  deleteDoctor,
} from '../controllers/doctor.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';
import { uploadDoctorAssets } from '../middlewares/upload.middleware';

const router = Router();

// Middleware de Autenticacion JWT para todas las rutas de doctores
router.use(authenticateToken);

router.get('/', getDoctors);
router.get('/:id', getDoctorById);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE']), uploadDoctorAssets, createDoctor);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), uploadDoctorAssets, updateDoctor);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deleteDoctor);

export default router;
