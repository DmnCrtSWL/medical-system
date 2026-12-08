import { Router } from 'express';
import {
  getAudiometryDevices,
  createAudiometryDevice,
  updateAudiometryDevice,
  deleteAudiometryDevice,
} from '../controllers/audiometryDevice.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getAudiometryDevices);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE']), createAudiometryDevice);
router.put('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), updateAudiometryDevice);
router.delete('/:id', authorizeRole(['ADMIN', 'OPERATIVE']), deleteAudiometryDevice);

export default router;
