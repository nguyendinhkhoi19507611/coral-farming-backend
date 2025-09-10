// routes/reviews.js - Review and rating routes
import express from 'express';
import { body, query, param } from 'express-validator';
import {
  createReview,
  getPackageReviews,
  getUserReviews,
  getReviewById,
  updateReview,
  deleteReview,
  voteHelpful,
  flagReview,
  respondToReview,
  getAllReviews,
  approveReview,
  rejectReview,
  getReviewStats
} from '../controllers/reviewController.js';
import { protect, authorize, optionalAuth } from '../middleware/auth.js';
import { upload, handleUploadError } from '../utils/upload.js';
import { catchAsync } from '../middleware/errorHandler.js';

const router = express.Router();

// Input validation
const createReviewValidation = [
  body('packageId').isMongoId().withMessage('Package ID không hợp lệ'),
  body('bookingId').isMongoId().withMessage('Booking ID không hợp lệ'),
  body('rating.overall').isInt({ min: 1, max: 5 }).withMessage('Rating tổng thể phải từ 1-5'),
  body('rating.criteria.service').optional().isInt({ min: 1, max: 5 }),
  body('rating.criteria.value').optional().isInt({ min: 1, max: 5 }),
  body('rating.criteria.experience').optional().isInt({ min: 1, max: 5 }),
  body('rating.criteria.staff').optional().isInt({ min: 1, max: 5 }),
  body('rating.criteria.environment').optional().isInt({ min: 1, max: 5 }),
  body('title').trim().isLength({ min: 5, max: 100 }).withMessage('Tiêu đề phải từ 5-100 ký tự'),
  body('comment').trim().isLength({ min: 10, max: 2000 }).withMessage('Nội dung phải từ 10-2000 ký tự'),
  body('experienceDetails.visitDate').optional().isISO8601(),
  body('experienceDetails.groupSize').optional().isInt({ min: 1 }),
  body('experienceDetails.weather').optional().isIn(['excellent', 'good', 'fair', 'poor'])
];

const updateReviewValidation = [
  body('rating.overall').optional().isInt({ min: 1, max: 5 }),
  body('title').optional().trim().isLength({ min: 5, max: 100 }),
  body('comment').optional().trim().isLength({ min: 10, max: 2000 })
];

const searchValidation = [
  query('status').optional().isIn(['pending', 'approved', 'rejected', 'hidden']),
  query('rating').optional().isInt({ min: 1, max: 5 }),
  query('sortBy').optional().isIn(['createdAt', 'rating', 'helpful']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 })
];

// Public routes
router.get('/package/:packageId', [
  param('packageId').isMongoId(),
  ...searchValidation
], optionalAuth, catchAsync(getPackageReviews));

router.get('/stats/:packageId', param('packageId').isMongoId(), catchAsync(getReviewStats));

// Protected routes - require authentication
router.use(protect);

// User review routes
router.post('/', [
  ...createReviewValidation,
  upload.array('images', 5)
], handleUploadError, catchAsync(createReview));

router.get('/my-reviews', searchValidation, catchAsync(getUserReviews));
router.get('/:id', param('id').isMongoId(), catchAsync(getReviewById));

router.put('/:id', [
  param('id').isMongoId(),
  ...updateReviewValidation
], catchAsync(updateReview));

router.delete('/:id', param('id').isMongoId(), catchAsync(deleteReview));

// Review interactions
router.post('/:id/vote', [
  param('id').isMongoId(),
  body('vote').isIn(['helpful', 'not-helpful']).withMessage('Vote phải là helpful hoặc not-helpful')
], catchAsync(voteHelpful));

router.post('/:id/flag', [
  param('id').isMongoId(),
  body('reason').isIn(['inappropriate', 'fake', 'spam', 'offensive', 'other']).withMessage('Lý do báo cáo không hợp lệ'),
  body('description').optional().trim().isLength({ max: 500 })
], catchAsync(flagReview));

router.post('/:id/respond', [
  param('id').isMongoId(),
  body('comment').trim().isLength({ min: 10, max: 1000 }).withMessage('Phản hồi phải từ 10-1000 ký tự')
], authorize('admin', 'business'), catchAsync(respondToReview));

// Admin routes
router.use(authorize('admin'));

router.get('/', searchValidation, catchAsync(getAllReviews));
router.post('/:id/approve', param('id').isMongoId(), catchAsync(approveReview));
router.post('/:id/reject', [
  param('id').isMongoId(),
  body('reason').optional().trim().isLength({ max: 500 })
], catchAsync(rejectReview));

export default router;