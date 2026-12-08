import { Router } from 'express';
import {
  getAudiometries,
  getAudiometryById,
  createAudiometry,
  updateAudiometry,
  deleteAudiometry,
} from '../controllers/audiometry.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getAudiometries);
router.get('/:id', getAudiometryById);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), createAudiometry);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), updateAudiometry);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deleteAudiometry);

export default router;
