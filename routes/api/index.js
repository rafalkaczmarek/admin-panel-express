import express from 'express';

import authRouter from './auth.js';
import { apiNotFound, apiErrorHandler } from '../../middleware/apiError.js';

const router = express.Router();

router.use('/auth', authRouter);

router.use(apiNotFound);
router.use(apiErrorHandler);

export default router;
