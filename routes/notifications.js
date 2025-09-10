// routes/notifications.js - Notification management routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  getUserNotifications,
  getNotificationById,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getUnreadCount,
  updateNotificationSettings,
  createSystemNotification,
  sendBulkNotifications
} from '../controllers/notificationController.js';
import { protect, authorize } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// All notification routes require authentication
router.use(protect);

// User notification routes
router.get('/', [
  query('unreadOnly').optional().isBoolean(),
  query('types').optional().isArray(),
  query('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getUserNotifications));

router.get('/unread-count', catchAsync(getUnreadCount));

router.get('/:id', param('id').isMongoId(), catchAsync(getNotificationById));

router.put('/:id/read', param('id').isMongoId(), catchAsync(markAsRead));

router.put('/mark-all-read', catchAsync(markAllAsRead));

router.delete('/:id', param('id').isMongoId(), catchAsync(deleteNotification));

router.put('/settings', [
  body('preferences.inApp').optional().isBoolean(),
  body('preferences.email').optional().isBoolean(),
  body('preferences.sms').optional().isBoolean(),
  body('preferences.push').optional().isBoolean(),
  body('types').optional().isObject()
], catchAsync(updateNotificationSettings));

// Admin routes
router.use(authorize('admin'));

router.post('/system', [
  body('title').trim().isLength({ min: 1, max: 100 }).withMessage('Tiêu đề không được để trống'),
  body('message').trim().isLength({ min: 1, max: 500 }).withMessage('Nội dung không được để trống'),
  body('type').isIn([
    'booking-confirmation', 'payment-success', 'payment-failed', 'booking-reminder',
    'coral-progress', 'certificate-ready', 'review-request', 'promotion',
    'system-announcement', 'weather-alert', 'booking-cancelled', 'refund-processed'
  ]).withMessage('Loại thông báo không hợp lệ'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  body('scheduledFor').optional().isISO8601(),
  body('expiresAt').optional().isISO8601()
], catchAsync(createSystemNotification));

router.post('/bulk', [
  body('title').trim().isLength({ min: 1, max: 100 }),
  body('message').trim().isLength({ min: 1, max: 500 }),
  body('type').isIn([
    'booking-confirmation', 'payment-success', 'payment-failed', 'booking-reminder',
    'coral-progress', 'certificate-ready', 'review-request', 'promotion',
    'system-announcement', 'weather-alert', 'booking-cancelled', 'refund-processed'
  ]),
  body('recipients').isArray({ min: 1 }).withMessage('Phải có ít nhất 1 người nhận'),
  body('channels').isObject(),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  body('scheduledFor').optional().isISO8601()
], catchAsync(sendBulkNotifications));

export default router;