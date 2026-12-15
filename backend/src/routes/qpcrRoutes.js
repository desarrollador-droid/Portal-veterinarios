import { Router } from 'express';
import {
  filterProfiles,
  getProfiles,
  getAgents,
} from '../controllers/qpcrController.js';
import { requireSession } from '../middlewares/sessionAuth.js';

const router = Router();
router.use(requireSession);

router.post('/filter-profiles', filterProfiles);
router.get('/profiles', getProfiles);
router.get('/agents', getAgents);

export default router;
