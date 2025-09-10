// routes/auth.js - Authentication routes
import express from 'express';
import { body } from 'express-validator';
import { 
  register,
  login,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
  changePassword,
  refreshToken,
  getMe,
  updateProfile
} from '../controllers/authController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// Input validation rules
const registerValidation = [
  body('firstName').trim().isLength({ min: 2 }).withMessage('Họ phải có ít nhất 2 ký tự'),
  body('lastName').trim().isLength({ min: 2 }).withMessage('Tên phải có ít nhất 2 ký tự'),
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ'),
  body('phone').matches(/^[0-9]{10,11}$/).withMessage('Số điện thoại không hợp lệ'),
  body('password').isLength({ min: 6 }).withMessage('Mật khẩu phải có ít nhất 6 ký tự')
];

const loginValidation = [
  body('identifier').notEmpty().withMessage('Email hoặc số điện thoại không được để trống'),
  body('password').notEmpty().withMessage('Mật khẩu không được để trống')
];

const forgotPasswordValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ')
];

const resetPasswordValidation = [
  body('password').isLength({ min: 6 }).withMessage('Mật khẩu phải có ít nhất 6 ký tự'),
  body('confirmPassword').custom((value, { req }) => {
    if (value !== req.body.password) {
      throw new Error('Xác nhận mật khẩu không khớp');
    }
    return true;
  })
];

const changePasswordValidation = [
  body('currentPassword').notEmpty().withMessage('Mật khẩu hiện tại không được để trống'),
  body('newPassword').isLength({ min: 6 }).withMessage('Mật khẩu mới phải có ít nhất 6 ký tự'),
  body('confirmPassword').custom((value, { req }) => {
    if (value !== req.body.newPassword) {
      throw new Error('Xác nhận mật khẩu không khớp');
    }
    return true;
  })
];

// Public routes
router.post('/register', registerValidation, catchAsync(register));
router.post('/login', loginValidation, catchAsync(login));
router.post('/forgot-password', forgotPasswordValidation, catchAsync(forgotPassword));
router.post('/reset-password/:token', resetPasswordValidation, catchAsync(resetPassword));
router.post('/verify-email/:token', catchAsync(verifyEmail));
router.post('/refresh-token', catchAsync(refreshToken));

// Protected routes
router.use(protect); // All routes below require authentication

router.post('/logout', catchAsync(logout));
router.get('/me', catchAsync(getMe));
router.put('/change-password', changePasswordValidation, catchAsync(changePassword));
router.put('/update-profile', [
  body('firstName').optional().trim().isLength({ min: 2 }),
  body('lastName').optional().trim().isLength({ min: 2 }),
  body('phone').optional().matches(/^[0-9]{10,11}$/),
  body('dateOfBirth').optional().isISO8601().toDate(),
  body('gender').optional().isIn(['male', 'female', 'other'])
], catchAsync(updateProfile));
router.post('/resend-verification', catchAsync(resendVerificationEmail));

export default router;