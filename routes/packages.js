// routes/packages.js - Package management routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  getAllPackages,
  getPackageById,
  getPackageBySlug,
  createPackage,
  updatePackage,
  deletePackage,
  searchPackages,
  getFeaturedPackages,
  getPackagesByCategory,
  getPackageStats,
  uploadPackageImages,
  deletePackageImage,
  updatePackageAvailability
} from '../controllers/packageController.js';
import { protect, authorize, optionalAuth } from '../middleware/auth.js';
import { upload, handleUploadError } from '../utils/upload.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// Input validation
const packageValidation = [
  body('name').trim().isLength({ min: 3, max: 100 }).withMessage('Tên gói phải từ 3-100 ký tự'),
  body('description').trim().isLength({ min: 10, max: 2000 }).withMessage('Mô tả phải từ 10-2000 ký tự'),
  body('shortDescription').trim().isLength({ min: 10, max: 200 }).withMessage('Mô tả ngắn phải từ 10-200 ký tự'),
  body('price').isNumeric().isFloat({ min: 0 }).withMessage('Giá phải là số dương'),
  body('category').isIn(['coral-farming', 'coral-adoption', 'diving-experience', 'education-tour', 'research-support', 'group-package']).withMessage('Danh mục không hợp lệ'),
  body('packageType').isIn(['individual', 'group', 'family', 'corporate', 'educational']).withMessage('Loại gói không hợp lệ'),
  body('location.name').trim().notEmpty().withMessage('Tên vị trí không được để trống'),
  body('location.coordinates.latitude').isFloat({ min: -90, max: 90 }).withMessage('Latitude không hợp lệ'),
  body('location.coordinates.longitude').isFloat({ min: -180, max: 180 }).withMessage('Longitude không hợp lệ'),
  body('location.province').trim().notEmpty().withMessage('Tỉnh/thành phố không được để trống')
];

const searchValidation = [
  query('q').optional().trim().isLength({ min: 1 }).withMessage('Từ khóa tìm kiếm không hợp lệ'),
  query('category').optional().isIn(['coral-farming', 'coral-adoption', 'diving-experience', 'education-tour', 'research-support', 'group-package']),
  query('packageType').optional().isIn(['individual', 'group', 'family', 'corporate', 'educational']),
  query('minPrice').optional().isNumeric(),
  query('maxPrice').optional().isNumeric(),
  query('province').optional().trim(),
  query('page').optional().isInt({ min: 1 }).withMessage('Trang phải là số dương'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit phải từ 1-100')
];

// Public routes
router.get('/', searchValidation, catchAsync(getAllPackages));
router.get('/search', searchValidation, catchAsync(searchPackages));
router.get('/featured', catchAsync(getFeaturedPackages));
router.get('/category/:category', catchAsync(getPackagesByCategory));
router.get('/slug/:slug', catchAsync(getPackageBySlug));
router.get('/stats', catchAsync(getPackageStats));
router.get('/:id', param('id').isMongoId().withMessage('ID không hợp lệ'), optionalAuth, catchAsync(getPackageById));

// Protected routes - Admin only
router.use(protect);
router.use(authorize('admin'));

router.post('/', packageValidation, catchAsync(createPackage));
router.put('/:id', [
  param('id').isMongoId().withMessage('ID không hợp lệ'),
  ...packageValidation
], catchAsync(updatePackage));
router.delete('/:id', param('id').isMongoId().withMessage('ID không hợp lệ'), catchAsync(deletePackage));

// Image upload routes
router.post('/:id/images', [
  param('id').isMongoId().withMessage('ID không hợp lệ'),
  upload.array('images', 10) // Maximum 10 images
], handleUploadError, catchAsync(uploadPackageImages));

router.delete('/:id/images/:imageId', [
  param('id').isMongoId().withMessage('Package ID không hợp lệ'),
  param('imageId').notEmpty().withMessage('Image ID không được để trống')
], catchAsync(deletePackageImage));

// Availability management
router.put('/:id/availability', [
  param('id').isMongoId().withMessage('ID không hợp lệ'),
  body('isActive').isBoolean().withMessage('isActive phải là boolean'),
  body('maxParticipants').optional().isInt({ min: 1 }).withMessage('Số lượng tối đa phải là số dương'),
  body('minParticipants').optional().isInt({ min: 1 }).withMessage('Số lượng tối thiểu phải là số dương'),
  body('advanceBookingDays').optional().isInt({ min: 0 }).withMessage('Số ngày đặt trước phải là số không âm')
], catchAsync(updatePackageAvailability));

export default router;