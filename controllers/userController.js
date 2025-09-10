// controllers/userController.js - User profile management controller
import { validationResult } from 'express-validator';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Review from '../models/Review.js';
import { uploadService } from '../utils/upload.js';
import { createError } from '../middleware/errorHandler.js';

// Update user profile
export const updateProfile = async (req, res, next) => {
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

    const allowedFields = [
      'firstName', 'lastName', 'phone', 'dateOfBirth', 
      'gender', 'address', 'interests', 'socialLinks'
    ];
    
    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // Check if phone is being changed and if it's already in use
    if (updates.phone && updates.phone !== req.user.phone) {
      const existingUser = await User.findOne({ phone: updates.phone });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Số điện thoại đã được sử dụng'
        });
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Cập nhật hồ sơ thành công',
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

// Upload avatar
export const uploadAvatar = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn file ảnh'
      });
    }

    // Upload to Cloudinary
    const uploadResult = await uploadService.uploadAvatar(req.file, req.user._id);

    // Update user avatar
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: uploadResult.url },
      { new: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Cập nhật avatar thành công',
      data: {
        avatar: uploadResult.url,
        user
      }
    });

  } catch (error) {
    next(error);
  }
};

// Delete avatar
export const deleteAvatar = async (req, res, next) => {
  try {
    // Remove avatar from user
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: null },
      { new: true }
    ).select('-password');

    // Note: In production, you might want to delete the old avatar from Cloudinary
    // but we'll keep it for now in case it's referenced elsewhere

    res.status(200).json({
      success: true,
      message: 'Xóa avatar thành công',
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

// Get user statistics
export const getUserStats = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const [
      bookingStats,
      paymentStats,
      reviewStats,
      loyaltyInfo
    ] = await Promise.all([
      // Booking statistics
      Booking.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalSpent: { $sum: '$pricing.totalAmount' }
          }
        }
      ]),

      // Payment statistics
      Payment.aggregate([
        { $match: { userId, status: 'completed' } },
        {
          $group: {
            _id: null,
            totalPaid: { $sum: '$amount' },
            totalTransactions: { $sum: 1 },
            avgTransaction: { $avg: '$amount' },
            lastPayment: { $max: '$completedAt' }
          }
        }
      ]),

      // Review statistics
      Review.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            avgRating: { $avg: '$rating.overall' },
            helpfulVotes: { $sum: '$helpfulVotes.helpful' }
          }
        }
      ]),

      // Get user loyalty info
      User.findById(userId).select('loyaltyPoints totalBookings totalSpent')
    ]);

    // Calculate user level based on activity
    const totalBookings = loyaltyInfo.totalBookings || 0;
    let userLevel = 'Newbie';
    if (totalBookings >= 20) userLevel = 'Champion';
    else if (totalBookings >= 10) userLevel = 'Expert';
    else if (totalBookings >= 5) userLevel = 'Explorer';
    else if (totalBookings >= 1) userLevel = 'Beginner';

    res.status(200).json({
      success: true,
      data: {
        bookings: bookingStats,
        payments: paymentStats[0] || {
          totalPaid: 0,
          totalTransactions: 0,
          avgTransaction: 0,
          lastPayment: null
        },
        reviews: reviewStats[0] || {
          totalReviews: 0,
          avgRating: 0,
          helpfulVotes: 0
        },
        loyalty: {
          points: loyaltyInfo.loyaltyPoints,
          level: userLevel,
          totalBookings: loyaltyInfo.totalBookings,
          totalSpent: loyaltyInfo.totalSpent
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Update preferences
export const updatePreferences = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const allowedPreferences = [
      'newsletter', 'smsNotifications', 'emailNotifications', 
      'language', 'currency'
    ];

    const updates = {};
    allowedPreferences.forEach(pref => {
      if (req.body[pref] !== undefined) {
        updates[`preferences.${pref}`] = req.body[pref];
      }
    });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Cập nhật cài đặt thành công',
      data: { 
        preferences: user.preferences
      }
    });

  } catch (error) {
    next(error);
  }
};

// Deactivate account
export const deactivateAccount = async (req, res, next) => {
  try {
    const { reason, feedback } = req.body;

    // Check for active bookings
    const activeBookings = await Booking.countDocuments({
      userId: req.user._id,
      status: { $in: ['confirmed', 'paid', 'in-progress'] }
    });

    if (activeBookings > 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể vô hiệu hóa tài khoản khi có booking đang hoạt động'
      });
    }

    // Deactivate user
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { 
        isActive: false,
        deactivatedAt: new Date(),
        deactivationReason: reason,
        deactivationFeedback: feedback
      },
      { new: true }
    ).select('-password');

    // Log deactivation
    console.log(`User ${req.user._id} deactivated account. Reason: ${reason}`);

    res.status(200).json({
      success: true,
      message: 'Vô hiệu hóa tài khoản thành công',
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

// Export user data (GDPR compliance)
export const exportUserData = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // Get all user data
    const [user, bookings, payments, reviews] = await Promise.all([
      User.findById(userId).select('-password').lean(),
      Booking.find({ userId }).populate('packageId', 'name').lean(),
      Payment.find({ userId }).lean(),
      Review.find({ userId }).populate('packageId', 'name').lean()
    ]);

    const userData = {
      profile: user,
      bookings: bookings.map(booking => ({
        bookingNumber: booking.bookingNumber,
        packageName: booking.packageId?.name,
        scheduledDate: booking.bookingDetails.scheduledDate,
        status: booking.status,
        totalAmount: booking.pricing.totalAmount,
        createdAt: booking.createdAt
      })),
      payments: payments.map(payment => ({
        transactionId: payment.transactionId,
        amount: payment.amount,
        method: payment.paymentMethod.type,
        status: payment.status,
        completedAt: payment.completedAt
      })),
      reviews: reviews.map(review => ({
        packageName: review.packageId?.name,
        rating: review.rating.overall,
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt
      })),
      exportedAt: new Date(),
      exportVersion: '1.0'
    };

    res.status(200).json({
      success: true,
      data: userData
    });

  } catch (error) {
    next(error);
  }
};