// routes/business.js - Business management routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  createBusinessProfile,
  getBusinessProfile,
  updateBusinessProfile,
  uploadBusinessDocuments,
  getBusinessStats,
  getBusinessBookings,
  getBusinessCustomers,
  updateCommissionRate,
  generateReferralReport
} from '../controllers/businessController.js';
import { protect, authorize, requireBusiness } from '../middleware/auth.js';
import { upload, handleUploadError } from '../utils/upload.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// All business routes require authentication
router.use(protect);

// Business profile management
router.post('/profile', [
  body('businessName').trim().isLength({ min: 2, max: 100 }).withMessage('Tên doanh nghiệp phải từ 2-100 ký tự'),
  body('businessType').isIn(['tour-operator', 'hotel-resort', 'diving-center', 'travel-agency', 'marine-research', 'ngo', 'other']).withMessage('Loại hình doanh nghiệp không hợp lệ'),
  body('taxId').trim().notEmpty().withMessage('Mã số thuế không được để trống'),
  body('businessLicense').trim().notEmpty().withMessage('Số giấy phép kinh doanh không được để trống'),
  body('contactPerson.name').trim().notEmpty().withMessage('Tên người đại diện không được để trống'),
  body('contactPerson.position').trim().notEmpty().withMessage('Chức vụ không được để trống'),
  body('contactPerson.phone').matches(/^[0-9]{10,11}$/).withMessage('Số điện thoại không hợp lệ'),
  body('contactPerson.email').isEmail().normalizeEmail().withMessage('Email không hợp lệ'),
  body('address.street').trim().notEmpty().withMessage('Địa chỉ không được để trống'),
  body('address.city').trim().notEmpty().withMessage('Thành phố không được để trống'),
  body('address.province').trim().notEmpty().withMessage('Tỉnh/thành phố không được để trống')
], catchAsync(createBusinessProfile));

router.get('/profile', requireBusiness, catchAsync(getBusinessProfile));

router.put('/profile', [
  requireBusiness,
  body('businessName').optional().trim().isLength({ min: 2, max: 100 }),
  body('businessType').optional().isIn(['tour-operator', 'hotel-resort', 'diving-center', 'travel-agency', 'marine-research', 'ngo', 'other']),
  body('contactPerson.name').optional().trim().notEmpty(),
  body('contactPerson.position').optional().trim().notEmpty(),
  body('contactPerson.phone').optional().matches(/^[0-9]{10,11}$/),
  body('contactPerson.email').optional().isEmail().normalizeEmail(),
  body('description').optional().isLength({ max: 1000 }),
  body('website').optional().isURL()
], catchAsync(updateBusinessProfile));

// Document upload
router.post('/documents', [
  requireBusiness,
  upload.array('documents', 5)
], handleUploadError, catchAsync(uploadBusinessDocuments));

// Business statistics and reporting
router.get('/stats', requireBusiness, [
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('period').optional().isIn(['day', 'week', 'month', 'year'])
], catchAsync(getBusinessStats));

// Business bookings
router.get('/bookings', requireBusiness, [
  query('status').optional().isIn(['pending', 'confirmed', 'paid', 'in-progress', 'completed', 'cancelled']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getBusinessBookings));

// Customer management
router.get('/customers', requireBusiness, [
  query('search').optional().trim(),
  query('sortBy').optional().isIn(['name', 'totalBookings', 'totalSpent', 'lastBooking']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getBusinessCustomers));

// Referral and commission
router.get('/referral-report', requireBusiness, [
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
], catchAsync(generateReferralReport));

// Admin only routes for business management
router.put('/:id/commission-rate', [
  authorize('admin'),
  param('id').isMongoId(),
  body('commissionRate').isFloat({ min: 0, max: 0.5 }).withMessage('Tỷ lệ hoa hồng phải từ 0-50%'),
  body('reason').optional().trim()
], catchAsync(updateCommissionRate));

export default router;