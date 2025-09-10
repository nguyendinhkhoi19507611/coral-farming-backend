// routes/reports.js - Reporting and analytics routes
import express from 'express';
import { query, param } from 'express-validator';
import {
  getDashboardReport,
  getBookingReport,
  getRevenueReport,
  getCustomerReport,
  getPackagePerformanceReport,
  getCoralProgressReport,
  exportReport
} from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/auth.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// All report routes require authentication
router.use(protect);

// Common validation for date range queries
const dateRangeValidation = [
  query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
  query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
  query('period').optional().isIn(['day', 'week', 'month', 'quarter', 'year']).withMessage('Period must be valid'),
  query('format').optional().isIn(['json', 'csv', 'excel', 'pdf']).withMessage('Format must be valid')
];

// Dashboard overview report
router.get('/dashboard', dateRangeValidation, catchAsync(getDashboardReport));

// Booking reports
router.get('/bookings', [
  ...dateRangeValidation,
  query('status').optional().isIn(['pending', 'confirmed', 'paid', 'in-progress', 'completed', 'cancelled']),
  query('packageId').optional().isMongoId(),
  query('groupBy').optional().isIn(['status', 'package', 'date', 'location'])
], catchAsync(getBookingReport));

// Revenue reports
router.get('/revenue', [
  ...dateRangeValidation,
  query('breakdown').optional().isIn(['daily', 'weekly', 'monthly', 'by-package', 'by-payment-method']),
  query('includeRefunds').optional().isBoolean()
], catchAsync(getRevenueReport));

// Customer reports
router.get('/customers', [
  ...dateRangeValidation,
  query('segment').optional().isIn(['new', 'returning', 'high-value', 'at-risk']),
  query('sortBy').optional().isIn(['totalSpent', 'totalBookings', 'lastBooking', 'registrationDate'])
], catchAsync(getCustomerReport));

// Package performance reports
router.get('/packages/performance', [
  ...dateRangeValidation,
  query('category').optional().isIn(['coral-farming', 'coral-adoption', 'diving-experience', 'education-tour']),
  query('metrics').optional().isArray()
], catchAsync(getPackagePerformanceReport));

// Coral progress reports
router.get('/coral-progress', [
  ...dateRangeValidation,
  query('location').optional().trim(),
  query('species').optional().trim(),
  query('trackingCode').optional().trim()
], catchAsync(getCoralProgressReport));

// Export reports
router.get('/export/:reportType', [
  param('reportType').isIn(['bookings', 'revenue', 'customers', 'packages', 'coral-progress']),
  ...dateRangeValidation
], authorize('admin'), catchAsync(exportReport));

export default router;