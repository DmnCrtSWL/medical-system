import { Router } from 'express';
import {
  getConsents,
  createConsent,
  downloadConsentPdf,
} from '../controllers/consent.controller';
import { authenticateToken, authorizeRole } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/', getConsents);
router.post('/', authorizeRole(['ADMIN', 'OPERATIVE', 'DOCTOR']), createConsent);
router.get('/:id/pdf', downloadConsentPdf);

export default router;
