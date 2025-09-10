// routes/users.js - User management routes
import express from 'express';
import { body, param } from 'express-validator';
import {
  updateProfile,
  uploadAvatar,
  deleteAvatar,
  getUserStats,
  updatePreferences,
  deactivateAccount,
  exportUserData
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';
import { upload, handleUploadError } from '../utils/upload.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// All user routes require authentication
router.use(protect);

// Profile management
router.put('/profile', [
  body('firstName').optional().trim().isLength({ min: 2, max: 50 }),
  body('lastName').optional().trim().isLength({ min: 2, max: 50 }),
  body('phone').optional().matches(/^[0-9]{10,11}$/),
  body('dateOfBirth').optional().isISO8601().toDate(),
  body('gender').optional().isIn(['male', 'female', 'other']),
  body('address.street').optional().trim(),
  body('address.city').optional().trim(),
  body('address.province').optional().trim(),
  body('address.country').optional().trim(),
  body('interests').optional().isArray()
], catchAsync(updateProfile));

// Avatar management
router.post('/avatar', upload.single('avatar'), handleUploadError, catchAsync(uploadAvatar));
router.delete('/avatar', catchAsync(deleteAvatar));

// User statistics and data
router.get('/stats', catchAsync(getUserStats));
router.get('/export-data', catchAsync(exportUserData));

// Preferences
router.put('/preferences', [
  body('newsletter').optional().isBoolean(),
  body('smsNotifications').optional().isBoolean(),
  body('emailNotifications').optional().isBoolean(),
  body('language').optional().isIn(['vi', 'en']),
  body('currency').optional().isIn(['VND', 'USD'])
], catchAsync(updatePreferences));

// Account management
router.post('/deactivate', [
  body('reason').optional().trim().isLength({ max: 500 }),
  body('feedback').optional().trim().isLength({ max: 1000 })
], catchAsync(deactivateAccount));

export default router;