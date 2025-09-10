// routes/admin.js - Admin management routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  getDashboardStats,
  getAllUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
  getAllBusinesses,
  approveBusiness,
  rejectBusiness,
  getSystemLogs,
  getReports,
  exportData,
  bulkActions,
  getAnalytics
} from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// All admin routes require authentication and admin role
router.use(protect);
router.use(authorize('admin'));

// Dashboard and analytics
router.get('/dashboard', catchAsync(getDashboardStats));
router.get('/analytics', [
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('metrics').optional().isArray()
], catchAsync(getAnalytics));

// User management
router.get('/users', [
  query('role').optional().isIn(['customer', 'business', 'admin']),
  query('status').optional().isIn(['active', 'inactive']),
  query('search').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getAllUsers));

router.get('/users/:id', param('id').isMongoId(), catchAsync(getUserById));

router.put('/users/:id/status', [
  param('id').isMongoId(),
  body('isActive').isBoolean().withMessage('Status phải là boolean'),
  body('reason').optional().trim().notEmpty()
], catchAsync(updateUserStatus));

router.delete('/users/:id', param('id').isMongoId(), catchAsync(deleteUser));

// Business management
router.get('/businesses', [
  query('status').optional().isIn(['pending', 'approved', 'rejected', 'suspended']),
  query('businessType').optional(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], catchAsync(getAllBusinesses));

router.post('/businesses/:id/approve', [
  param('id').isMongoId(),
  body('commissionRate').optional().isFloat({ min: 0, max: 0.5 }),
  body('partnershipLevel').optional().isIn(['bronze', 'silver', 'gold', 'platinum']),
  body('notes').optional().trim()
], catchAsync(approveBusiness));

router.post('/businesses/:id/reject', [
  param('id').isMongoId(),
  body('reason').trim().notEmpty().withMessage('Lý do từ chối không được để trống')
], catchAsync(rejectBusiness));

// System management
router.get('/logs', [
  query('level').optional().isIn(['error', 'warn', 'info', 'debug']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('page').optional().isInt({ min: 1 })
], catchAsync(getSystemLogs));

// Reports and exports
router.get('/reports/:type', [
  param('type').isIn(['bookings', 'payments', 'users', 'packages', 'reviews']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('format').optional().isIn(['json', 'csv', 'excel'])
], catchAsync(getReports));

router.post('/export', [
  body('type').isIn(['users', 'bookings', 'payments', 'businesses']).withMessage('Loại export không hợp lệ'),
  body('filters').optional().isObject(),
  body('format').optional().isIn(['csv', 'excel', 'json'])
], catchAsync(exportData));

// Bulk actions
router.post('/bulk-actions', [
  body('action').isIn(['activate', 'deactivate', 'delete', 'approve', 'reject']).withMessage('Action không hợp lệ'),
  body('entityType').isIn(['users', 'businesses', 'packages', 'bookings']).withMessage('Entity type không hợp lệ'),
  body('ids').isArray({ min: 1 }).withMessage('Phải chọn ít nhất 1 item'),
  body('reason').optional().trim()
], catchAsync(bulkActions));

export default router;