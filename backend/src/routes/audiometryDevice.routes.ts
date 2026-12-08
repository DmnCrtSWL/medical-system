import { Router } from 'express';
import {
  getAudiometryDevices,
  createAudiometryDevice,
  updateAudiometryDevice,
  deleteAudiometryDevice,
} from '../controllers/audiometryDevice.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getAudiometryDevices);
router.post('/', createAudiometryDevice);
router.put('/:id', updateAudiometryDevice);
router.delete('/:id', deleteAudiometryDevice);

export default router;
