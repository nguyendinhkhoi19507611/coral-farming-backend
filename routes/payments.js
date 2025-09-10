// routes/payments.js - Payment processing routes
import express from 'express';
import { body, param, query } from 'express-validator';
import {
  createPayment,
  getPaymentById,
  getUserPayments,
  getAllPayments,
  processWebhook,
  processRefund,
  getPaymentStats,
  verifyPayment
} from '../controllers/paymentController.js';
import { protect, authorize, requireApiKey } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// Input validation
const createPaymentValidation = [
  body('bookingId').isMongoId().withMessage('Booking ID không hợp lệ'),
  body('paymentMethod').isIn(['momo', 'zalopay', 'vnpay', 'bank-transfer']).withMessage('Phương thức thanh toán không hợp lệ'),
  body('returnUrl').optional().isURL().withMessage('Return URL không hợp lệ')
];

const refundValidation = [
  body('amount').isNumeric().isFloat({ min: 0 }).withMessage('Số tiền hoàn trả phải là số dương'),
  body('reason').trim().notEmpty().withMessage('Lý do hoàn trả không được để trống')
];

// Public webhook endpoint (no auth required)
router.post('/webhook', requireApiKey, catchAsync(processWebhook));

// Protected routes
router.use(protect);

// User payment routes
router.post('/', createPaymentValidation, catchAsync(createPayment));
router.get('/my-payments', [
  query('status').optional().isIn(['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getUserPayments));
router.get('/:id', param('id').isMongoId(), catchAsync(getPaymentById));
router.post('/:id/verify', param('id').isMongoId(), catchAsync(verifyPayment));

// Admin routes
router.use(authorize('admin'));

router.get('/', [
  query('status').optional().isIn(['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded']),
  query('method').optional().isIn(['momo', 'zalopay', 'vnpay', 'bank-transfer']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getAllPayments));

router.get('/stats/overview', catchAsync(getPaymentStats));
router.post('/:id/refund', [param('id').isMongoId(), ...refundValidation], catchAsync(processRefund));

export default router;