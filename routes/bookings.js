// routes/bookings.js - Booking management routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  createBooking,
  getUserBookings,
  getBookingById,
  updateBooking,
  cancelBooking,
  getAllBookings,
  getBookingStats,
  checkInBooking,
  checkOutBooking,
  addBookingReport,
  generateCertificate
} from '../controllers/bookingController.js';
import { protect, authorize, requireBusiness, checkOwnership } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';
import Booking from '../models/Booking.js';

const router = express.Router();

// Input validation
const createBookingValidation = [
  body('packageId').isMongoId().withMessage('Package ID không hợp lệ'),
  body('contactInfo.firstName').trim().notEmpty().withMessage('Họ không được để trống'),
  body('contactInfo.lastName').trim().notEmpty().withMessage('Tên không được để trống'),
  body('contactInfo.email').isEmail().normalizeEmail().withMessage('Email không hợp lệ'),
  body('contactInfo.phone').matches(/^[0-9]{10,11}$/).withMessage('Số điện thoại không hợp lệ'),
  body('bookingDetails.scheduledDate').isISO8601().toDate().withMessage('Ngày thực hiện không hợp lệ'),
  body('bookingDetails.participantCount').isInt({ min: 1 }).withMessage('Số lượng người tham gia phải ít nhất là 1'),
  body('bookingDetails.participants').isArray({ min: 1 }).withMessage('Thông tin người tham gia không hợp lệ')
];

const updateBookingValidation = [
  body('contactInfo.firstName').optional().trim().notEmpty(),
  body('contactInfo.lastName').optional().trim().notEmpty(),
  body('contactInfo.email').optional().isEmail().normalizeEmail(),
  body('contactInfo.phone').optional().matches(/^[0-9]{10,11}$/),
  body('bookingDetails.scheduledDate').optional().isISO8601().toDate(),
  body('bookingDetails.participantCount').optional().isInt({ min: 1 })
];

const searchValidation = [
  query('status').optional().isIn(['pending', 'confirmed', 'paid', 'in-progress', 'completed', 'cancelled', 'refunded']),
  query('startDate').optional().isISO8601().toDate(),
  query('endDate').optional().isISO8601().toDate(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

// Protected routes - require authentication
router.use(protect);

// User booking routes
router.post('/', createBookingValidation, catchAsync(createBooking));
router.get('/my-bookings', searchValidation, catchAsync(getUserBookings));
router.get('/:id', param('id').isMongoId(), checkOwnership(Booking), catchAsync(getBookingById));
router.put('/:id', [param('id').isMongoId(), ...updateBookingValidation], checkOwnership(Booking), catchAsync(updateBooking));
router.post('/:id/cancel', param('id').isMongoId(), checkOwnership(Booking), catchAsync(cancelBooking));

// Certificate generation
router.get('/:id/certificate', param('id').isMongoId(), checkOwnership(Booking), catchAsync(generateCertificate));

// Business routes
router.get('/business/stats', requireBusiness, catchAsync(getBookingStats));

// Admin routes
router.get('/', authorize('admin'), searchValidation, catchAsync(getAllBookings));
router.post('/:id/check-in', [
  param('id').isMongoId(),
  body('actualParticipants').optional().isInt({ min: 0 })
], authorize('admin'), catchAsync(checkInBooking));
router.post('/:id/check-out', param('id').isMongoId(), authorize('admin'), catchAsync(checkOutBooking));
router.post('/:id/reports', [
  param('id').isMongoId(),
  body('type').isIn(['progress', 'milestone', 'completion', 'issue']).withMessage('Loại báo cáo không hợp lệ'),
  body('title').trim().notEmpty().withMessage('Tiêu đề không được để trống'),
  body('description').trim().notEmpty().withMessage('Mô tả không được để trống')
], authorize('admin'), catchAsync(addBookingReport));

export default router;