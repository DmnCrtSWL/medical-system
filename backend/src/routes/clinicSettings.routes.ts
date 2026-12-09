import { Router } from 'express';
import { getClinicSettings, updateClinicSettings } from '../controllers/clinicSettings.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';
import { uploadLogo } from '../middlewares/upload.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getClinicSettings);
router.put('/', authorizeRole(['ADMIN', 'OPERATIVE']), uploadLogo, updateClinicSettings);

export default router;
