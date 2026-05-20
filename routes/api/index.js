const express = require('express');

const authRouter = require('./auth');
const { apiNotFound, apiErrorHandler } = require('../../middleware/apiError');

const router = express.Router();

router.use('/auth', authRouter);

router.use(apiNotFound);
router.use(apiErrorHandler);

module.exports = router;
