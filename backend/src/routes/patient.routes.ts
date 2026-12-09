import { Router, Request, Response, NextFunction } from 'express';
import {
  getPatients,
  getPatientById,
  createPatient,
  updatePatient,
  deletePatient,
} from '../controllers/patient.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';
import { uploadPatientPhoto } from '../middlewares/upload.middleware';

const router = Router();

const handlePatientPhotoUpload = (req: Request, res: Response, next: NextFunction) => {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }
  uploadPatientPhoto(req, res, (err) => {
    if (err) {
      const message = err instanceof Error ? err.message : 'Error al subir la fotografía del trabajador';
      res.status(400).json({ message });
      return;
    }
    next();
  });
};

router.use(authenticateToken);

router.get('/', getPatients);
router.get('/:id', getPatientById);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), handlePatientPhotoUpload, createPatient);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), handlePatientPhotoUpload, updatePatient);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deletePatient);

export default router;
