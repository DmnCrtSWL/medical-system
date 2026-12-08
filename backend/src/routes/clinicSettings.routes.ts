import { Router } from 'express';
import { getClinicSettings, updateClinicSettings } from '../controllers/clinicSettings.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getClinicSettings);
router.put('/', authorizeRole(['ADMIN', 'OPERATIVE']), updateClinicSettings);

export default router;
