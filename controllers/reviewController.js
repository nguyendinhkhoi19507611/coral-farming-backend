// controllers/reviewController.js - Review management controller
import { validationResult } from 'express-validator';
import Review from '../models/Review.js';
import Package from '../models/Package.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { uploadService } from '../utils/upload.js';
import { createError } from '../middleware/errorHandler.js';

// Create new review
export const createReview = async (req, res, next) => {
  try {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { packageId, bookingId, rating, title, comment, experienceDetails } = req.body;

    // Verify booking exists and belongs to user
    const booking = await Booking.findOne({
      _id: bookingId,
      userId: req.user._id,
      packageId,
      status: 'completed'
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy booking hoặc booking chưa hoàn thành'
      });
    }

    // Check if review already exists for this booking
    const existingReview = await Review.findOne({ bookingId });
    if (existingReview) {
      return res.status(400).json({
        success: false,
        message: 'Đã có đánh giá cho booking này'
      });
    }

    // Handle image uploads
    let uploadedImages = [];
    if (req.files && req.files.length > 0) {
      try {
        const imageResults = await uploadService.uploadPackageImages(req.files);
        uploadedImages = imageResults.map(result => ({
          url: result.url,
          caption: '',
          uploadedAt: new Date()
        }));
      } catch (uploadError) {
        console.error('Review image upload error:', uploadError);
        // Continue without images rather than failing the review
      }
    }

    // Create review
    const reviewData = {
      userId: req.user._id,
      packageId,
      bookingId,
      rating,
      title,
      comment,
      media: {
        images: uploadedImages
      },
      experienceDetails: {
        ...experienceDetails,
        visitDate: booking.bookingDetails.scheduledDate,
        groupSize: booking.bookingDetails.participantCount
      },
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        source: 'web'
      }
    };

    const review = await Review.create(reviewData);

    // Update package rating
    const package_ = await Package.findById(packageId);
    if (package_) {
      await package_.updateRating(rating.overall);
    }

    // Populate user info
    await review.populate('userId', 'firstName lastName avatar');

    res.status(201).json({
      success: true,
      message: 'Tạo đánh giá thành công',
      data: { review }
    });

  } catch (error) {
    next(error);
  }
};

// Get reviews for a package
export const getPackageReviews = async (req, res, next) => {
  try {
    const { packageId } = req.params;
    const {
      status = 'approved',
      rating,
      sortBy = 'createdAt',
      page = 1,
      limit = 10
    } = req.query;

    // Build filter options
    const options = {
      status,
      limit: parseInt(limit),
      page: parseInt(page),
      sortBy,
      sortOrder: sortBy === 'createdAt' ? -1 : -1
    };

    if (rating) {
      options.minRating = parseInt(rating);
      options.maxRating = parseInt(rating);
    }

    const reviews = await Review.findByPackage(packageId, options);

    // Get total count for pagination
    const total = await Review.countDocuments({
      packageId,
      status,
      ...(rating && { 'rating.overall': parseInt(rating) })
    });

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get user's reviews
export const getUserReviews = async (req, res, next) => {
  try {
    const {
      status,
      page = 1,
      limit = 10,
      sortBy = 'createdAt'
    } = req.query;

    // Build query
    const query = { userId: req.user._id };
    if (status) query.status = status;

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = -1;

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [reviews, total] = await Promise.all([
      Review.find(query)
        .populate('packageId', 'name location images')
        .populate('bookingId', 'bookingNumber')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit)),
      Review.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get review by ID
export const getReviewById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const review = await Review.findById(id)
      .populate('userId', 'firstName lastName avatar')
      .populate('packageId', 'name location')
      .populate('bookingId', 'bookingNumber');

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    // Check if user can view this review
    const canView = review.status === 'approved' || 
                   review.userId.equals(req.user._id) || 
                   req.user.role === 'admin';

    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xem đánh giá này'
      });
    }

    res.status(200).json({
      success: true,
      data: { review }
    });

  } catch (error) {
    next(error);
  }
};

// Update review
export const updateReview = async (req, res, next) => {
  try {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { id } = req.params;

    const review = await Review.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá hoặc không có quyền chỉnh sửa'
      });
    }

    // Only allow updates within 24 hours of creation
    const hoursSinceCreation = (new Date() - review.createdAt) / (1000 * 60 * 60);
    if (hoursSinceCreation > 24) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể chỉnh sửa đánh giá trong vòng 24 giờ sau khi tạo'
      });
    }

    // Update allowed fields
    const allowedFields = ['rating', 'title', 'comment', 'experienceDetails'];
    const updates = {};

    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // Reset status to pending if content changed significantly
    if (updates.rating || updates.comment) {
      updates.status = 'pending';
    }

    const updatedReview = await Review.findByIdAndUpdate(
      id,
      updates,
      { new: true, runValidators: true }
    ).populate('userId', 'firstName lastName avatar');

    // Update package rating if rating changed
    if (updates.rating) {
      const package_ = await Package.findById(review.packageId);
      if (package_) {
        // This is simplified - in production, recalculate all ratings
        await package_.updateRating(updates.rating.overall);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Cập nhật đánh giá thành công',
      data: { review: updatedReview }
    });

  } catch (error) {
    next(error);
  }
};

// Delete review
export const deleteReview = async (req, res, next) => {
  try {
    const { id } = req.params;

    const review = await Review.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá hoặc không có quyền xóa'
      });
    }

    // Only allow deletion within 1 hour of creation
    const hoursSinceCreation = (new Date() - review.createdAt) / (1000 * 60 * 60);
    if (hoursSinceCreation > 1) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể xóa đánh giá trong vòng 1 giờ sau khi tạo'
      });
    }

    await Review.findByIdAndDelete(id);

    // Update package rating (recalculate without this review)
    const package_ = await Package.findById(review.packageId);
    if (package_) {
      package_.stats.totalReviews = Math.max(0, package_.stats.totalReviews - 1);
      // In production, recalculate average rating from remaining reviews
      await package_.save();
    }

    res.status(200).json({
      success: true,
      message: 'Xóa đánh giá thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Vote helpful
export const voteHelpful = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const { vote } = req.body;

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    // Can't vote on own review
    if (review.userId.equals(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể vote cho đánh giá của chính mình'
      });
    }

    await review.voteHelpful(req.user._id, vote);

    res.status(200).json({
      success: true,
      message: `Vote ${vote} thành công`,
      data: {
        helpfulVotes: {
          helpful: review.helpfulVotes.helpful,
          notHelpful: review.helpfulVotes.notHelpful
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Flag review
export const flagReview = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const { reason, description } = req.body;

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    // Can't flag own review
    if (review.userId.equals(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể báo cáo đánh giá của chính mình'
      });
    }

    // Check if user already flagged this review
    const alreadyFlagged = review.flags.some(flag => 
      flag.flaggedBy.equals(req.user._id)
    );

    if (alreadyFlagged) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã báo cáo đánh giá này rồi'
      });
    }

    await review.flagReview(req.user._id, reason, description);

    res.status(200).json({
      success: true,
      message: 'Báo cáo đánh giá thành công',
      data: {
        totalFlags: review.flags.length,
        status: review.status
      }
    });

  } catch (error) {
    next(error);
  }
};

// Respond to review (Admin/Business)
export const respondToReview = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const { comment } = req.body;

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    await review.respondToReview(comment, req.user._id);

    res.status(200).json({
      success: true,
      message: 'Phản hồi đánh giá thành công',
      data: {
        response: review.response
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get all reviews (Admin)
export const getAllReviews = async (req, res, next) => {
  try {
    const {
      status,
      rating,
      page = 1,
      limit = 20,
      sortBy = 'createdAt'
    } = req.query;

    // Build query
    const query = {};
    if (status) query.status = status;
    if (rating) query['rating.overall'] = parseInt(rating);

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = -1;

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [reviews, total] = await Promise.all([
      Review.find(query)
        .populate('userId', 'firstName lastName email')
        .populate('packageId', 'name')
        .populate('bookingId', 'bookingNumber')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit)),
      Review.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Approve review (Admin)
export const approveReview = async (req, res, next) => {
  try {
    const { id } = req.params;

    const review = await Review.findByIdAndUpdate(
      id,
      { 
        status: 'approved',
        'moderation.reviewedBy': req.user._id,
        'moderation.reviewedAt': new Date()
      },
      { new: true }
    );

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Phê duyệt đánh giá thành công',
      data: { review }
    });

  } catch (error) {
    next(error);
  }
};

// Reject review (Admin)
export const rejectReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const review = await Review.findByIdAndUpdate(
      id,
      { 
        status: 'rejected',
        'moderation.reviewedBy': req.user._id,
        'moderation.reviewedAt': new Date(),
        'moderation.moderationNotes': reason
      },
      { new: true }
    );

    if (!review) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đánh giá'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Từ chối đánh giá thành công',
      data: { review }
    });

  } catch (error) {
    next(error);
  }
};

// Get review statistics
export const getReviewStats = async (req, res, next) => {
  try {
    const { packageId } = req.params;

    const stats = await Review.getReviewStats(packageId);

    res.status(200).json({
      success: true,
      data: {
        packageId,
        stats: stats[0] || {
          totalReviews: 0,
          averageRating: 0,
          ratingCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
          totalHelpfulVotes: 0
        }
      }
    });

  } catch (error) {
    next(error);
  }
};