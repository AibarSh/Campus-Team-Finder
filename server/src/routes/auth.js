const express = require('express');
const { authRequired } = require('../middleware/auth');
const {
  register, login, me, logout, forgotPassword, checkResetLink, resetPassword,
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authRequired, me);
router.post('/logout', logout);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/check', checkResetLink);
router.post('/reset-password', resetPassword);

module.exports = router;
