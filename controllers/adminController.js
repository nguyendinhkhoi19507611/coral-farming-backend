// controllers/adminController.js - Admin management controller (FIXED)
import { validationResult } from 'express-validator';
import User from '../models/User.js';
import Business from '../models/Business.js';
import Package from '../models/Package.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Review from '../models/Review.js';
import { emailService } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

// Get dashboard statistics
export const getDashboardStats = async (req, res, next) => {
  try {
    const today = new Date();
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      userStats,
      businessStats,
      packageStats,
      bookingStats,
      paymentStats,
      recentBookings,
      topPackages
    ] = await Promise.all([
      // User statistics
      User.aggregate([
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            activeUsers: { $sum: { $cond: ['$isActive', 1, 0] } },
            newUsersThisMonth: {
              $sum: { $cond: [{ $gte: ['$createdAt', thirtyDaysAgo] }, 1, 0] }
            },
            customerCount: { $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } },
            businessCount: { $sum: { $cond: [{ $eq: ['$role', 'business'] }, 1, 0] } }
          }
        }
      ]),

      // Business statistics
      Business.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalRevenue: { $sum: '$stats.totalRevenue' }
          }
        }
      ]),

      // Package statistics
      Package.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            avgRating: { $avg: '$stats.averageRating' }
          }
        }
      ]),

      // Booking statistics
      Booking.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalRevenue: { $sum: '$pricing.totalAmount' }
          }
        }
      ]),

      // Payment statistics (last 30 days)
      Payment.aggregate([
        { $match: { createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalAmount: { $sum: '$amount' }
          }
        }
      ]),

      // Recent bookings
      Booking.find()
        .populate('userId', 'firstName lastName email')
        .populate('packageId', 'name')
        .sort({ createdAt: -1 })
        .limit(10),

      // Top performing packages
      Package.find({ status: 'active' })
        .sort({ 'stats.totalBookings': -1, 'stats.averageRating': -1 })
        .limit(5)
        .select('name stats location')
    ]);

    // Calculate growth rates
    const [userGrowth, bookingGrowth, revenueGrowth] = await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: {
              week: { $gte: ['$createdAt', sevenDaysAgo] }
            },
            count: { $sum: 1 }
          }
        }
      ]),
      Booking.aggregate([
        {
          $group: {
            _id: {
              week: { $gte: ['$createdAt', sevenDaysAgo] }
            },
            count: { $sum: 1 }
          }
        }
      ]),
      Payment.aggregate([
        { $match: { status: 'completed' } },
        {
          $group: {
            _id: {
              week: { $gte: ['$completedAt', sevenDaysAgo] }
            },
            total: { $sum: '$amount' }
          }
        }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          users: userStats[0] || { totalUsers: 0, activeUsers: 0, newUsersThisMonth: 0 },
          businesses: businessStats,
          packages: packageStats,
          bookings: bookingStats,
          payments: paymentStats
        },
        growth: {
          users: userGrowth,
          bookings: bookingGrowth,
          revenue: revenueGrowth
        },
        recent: {
          bookings: recentBookings,
          topPackages
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get all users with filtering
export const getAllUsers = async (req, res, next) => {
  try {
    const {
      role,
      status,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = {};
    if (role) query.role = role;
    if (status) query.isActive = status === 'active';
    if (search) {
      query.$or = [
        { firstName: new RegExp(search, 'i') },
        { lastName: new RegExp(search, 'i') },
        { email: new RegExp(search, 'i') },
        { phone: new RegExp(search, 'i') }
      ];
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit)),
      User.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        users,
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

// Get user by ID
export const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy người dùng'
      });
    }

    // Get additional info if user is business
    let businessInfo = null;
    if (user.role === 'business') {
      businessInfo = await Business.findOne({ userId: id });
    }

    // Get user statistics
    const [bookingCount, totalSpent, reviewCount] = await Promise.all([
      Booking.countDocuments({ userId: id }),
      Payment.aggregate([
        { $match: { userId: user._id, status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Review.countDocuments({ userId: id })
    ]);

    res.status(200).json({
      success: true,
      data: {
        user,
        businessInfo,
        stats: {
          totalBookings: bookingCount,
          totalSpent: totalSpent[0]?.total || 0,
          totalReviews: reviewCount
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Update user status
export const updateUserStatus = async (req, res, next) => {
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
    const { isActive, reason } = req.body;

    const user = await User.findByIdAndUpdate(
      id,
      { isActive },
      { new: true, select: '-password' }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy người dùng'
      });
    }

    // Log the action
    console.log(`User ${id} status changed to ${isActive ? 'active' : 'inactive'} by admin ${req.user.id}. Reason: ${reason}`);

    // Send notification email if deactivated
    if (!isActive && reason) {
      try {
        await emailService.sendEmail({
          to: user.email,
          subject: 'Thông báo về tài khoản',
          html: `
            <h2>Tài khoản của bạn đã bị tạm khóa</h2>
            <p>Lý do: ${reason}</p>
            <p>Vui lòng liên hệ support để biết thêm chi tiết.</p>
          `
        });
      } catch (emailError) {
        console.error('Failed to send status update email:', emailError);
      }
    }

    res.status(200).json({
      success: true,
      message: `Cập nhật trạng thái người dùng thành công`,
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

// Delete user
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if user has active bookings
    const activeBookings = await Booking.countDocuments({
      userId: id,
      status: { $in: ['confirmed', 'paid', 'in-progress'] }
    });

    if (activeBookings > 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa người dùng có booking đang hoạt động'
      });
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy người dùng'
      });
    }

    // Delete related business info if exists
    if (user.role === 'business') {
      await Business.deleteOne({ userId: id });
    }

    res.status(200).json({
      success: true,
      message: 'Xóa người dùng thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Get all businesses
export const getAllBusinesses = async (req, res, next) => {
  try {
    const {
      status,
      businessType,
      page = 1,
      limit = 20
    } = req.query;

    // Build query
    const query = {};
    if (status) query.status = status;
    if (businessType) query.businessType = businessType;

    // Execute query
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [businesses, total] = await Promise.all([
      Business.find(query)
        .populate('userId', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Business.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        businesses,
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

// Approve business
export const approveBusiness = async (req, res, next) => {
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
    const { commissionRate, partnershipLevel, notes } = req.body;

    const business = await Business.findByIdAndUpdate(
      id,
      {
        status: 'approved',
        verifiedAt: new Date(),
        verifiedBy: req.user.id,
        commissionRate: commissionRate || 0.1,
        partnershipLevel: partnershipLevel || 'bronze'
      },
      { new: true }
    ).populate('userId', 'firstName lastName email');

    if (!business) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy doanh nghiệp'
      });
    }

    // Add admin note
    if (notes) {
      business.adminNotes.push({
        note: `Approved: ${notes}`,
        addedBy: req.user.id,
        addedAt: new Date()
      });
      await business.save();
    }

    // Send approval email
    try {
      await emailService.sendEmail({
        to: business.userId.email,
        subject: 'Doanh nghiệp được phê duyệt - Coral Farm',
        html: `
          <h2>Chúc mừng! Doanh nghiệp của bạn đã được phê duyệt</h2>
          <p>Doanh nghiệp <strong>${business.businessName}</strong> đã được phê duyệt và có thể bắt đầu hoạt động trên nền tảng Coral Farm.</p>
          <p>Mã giới thiệu của bạn: <strong>${business.referralCode}</strong></p>
          <p>Tỷ lệ hoa hồng: <strong>${(business.commissionRate * 100).toFixed(1)}%</strong></p>
          <p>Cấp độ đối tác: <strong>${business.partnershipLevel}</strong></p>
          <a href="${process.env.FRONTEND_URL}/business/dashboard">Truy cập Dashboard</a>
        `
      });
    } catch (emailError) {
      console.error('Failed to send approval email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: 'Phê duyệt doanh nghiệp thành công',
      data: { business }
    });

  } catch (error) {
    next(error);
  }
};

// Reject business
export const rejectBusiness = async (req, res, next) => {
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
    const { reason } = req.body;

    const business = await Business.findByIdAndUpdate(
      id,
      { status: 'rejected' },
      { new: true }
    ).populate('userId', 'firstName lastName email');

    if (!business) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy doanh nghiệp'
      });
    }

    // Add admin note
    business.adminNotes.push({
      note: `Rejected: ${reason}`,
      addedBy: req.user.id,
      addedAt: new Date()
    });
    await business.save();

    // Send rejection email
    try {
      await emailService.sendEmail({
        to: business.userId.email,
        subject: 'Hồ sơ doanh nghiệp bị từ chối - Coral Farm',
        html: `
          <h2>Hồ sơ doanh nghiệp bị từ chối</h2>
          <p>Rất tiếc, hồ sơ doanh nghiệp <strong>${business.businessName}</strong> không được phê duyệt.</p>
          <p><strong>Lý do:</strong> ${reason}</p>
          <p>Bạn có thể chỉnh sửa thông tin và nộp lại hồ sơ.</p>
          <a href="${process.env.FRONTEND_URL}/business/profile">Chỉnh sửa hồ sơ</a>
        `
      });
    } catch (emailError) {
      console.error('Failed to send rejection email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: 'Từ chối doanh nghiệp thành công',
      data: { business }
    });

  } catch (error) {
    next(error);
  }
};

// Get system logs (mock implementation)
export const getSystemLogs = async (req, res, next) => {
  try {
    const { level, startDate, endDate, page = 1, limit = 50 } = req.query;

    // In production, this would read from actual log files or logging service
    const mockLogs = [
      {
        timestamp: new Date(),
        level: 'info',
        message: 'User logged in successfully',
        userId: '507f1f77bcf86cd799439011',
        ip: '192.168.1.1'
      },
      {
        timestamp: new Date(Date.now() - 3600000),
        level: 'warn',
        message: 'High memory usage detected',
        system: 'server',
        memory: '85%'
      },
      {
        timestamp: new Date(Date.now() - 7200000),
        level: 'error',
        message: 'Payment gateway timeout',
        error: 'Connection timeout',
        transactionId: 'CF123456789'
      }
    ];

    // Filter by level if specified
    const filteredLogs = level ? mockLogs.filter(log => log.level === level) : mockLogs;

    res.status(200).json({
      success: true,
      data: {
        logs: filteredLogs.slice((page - 1) * limit, page * limit),
        pagination: {
          currentPage: parseInt(page),
          totalItems: filteredLogs.length,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get reports
export const getReports = async (req, res, next) => {
  try {
    const { type } = req.params;
    const { startDate, endDate, format = 'json' } = req.query;

    // Build date filter
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    let reportData;

    switch (type) {
      case 'bookings':
        reportData = await Booking.find(dateFilter)
          .populate('userId', 'firstName lastName email')
          .populate('packageId', 'name location')
          .sort({ createdAt: -1 });
        break;

      case 'payments':
        reportData = await Payment.find(dateFilter)
          .populate('userId', 'firstName lastName email')
          .populate('bookingId', 'bookingNumber')
          .sort({ createdAt: -1 });
        break;

      case 'users':
        reportData = await User.find(dateFilter)
          .select('-password')
          .sort({ createdAt: -1 });
        break;

      case 'packages':
        reportData = await Package.find(dateFilter)
          .populate('createdBy', 'firstName lastName')
          .sort({ createdAt: -1 });
        break;

      case 'reviews':
        reportData = await Review.find(dateFilter)
          .populate('userId', 'firstName lastName')
          .populate('packageId', 'name')
          .sort({ createdAt: -1 });
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Loại báo cáo không hợp lệ'
        });
    }

    res.status(200).json({
      success: true,
      data: {
        type,
        dateRange: { startDate, endDate },
        totalRecords: reportData.length,
        data: reportData
      }
    });

  } catch (error) {
    next(error);
  }
};

// Export data
export const exportData = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { type, filters = {}, format = 'csv' } = req.body;

    // This would implement actual CSV/Excel export
    // For now, return a placeholder response
    res.status(200).json({
      success: true,
      message: 'Export request received',
      data: {
        type,
        format,
        filters,
        downloadUrl: `/api/admin/exports/${type}_${Date.now()}.${format}`,
        estimatedTime: '2-5 minutes'
      }
    });

  } catch (error) {
    next(error);
  }
};

// Bulk actions
export const bulkActions = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { action, entityType, ids, reason } = req.body;
    let results = [];

    switch (entityType) {
      case 'users':
        if (action === 'activate') {
          results = await User.updateMany(
            { _id: { $in: ids } },
            { isActive: true }
          );
        } else if (action === 'deactivate') {
          results = await User.updateMany(
            { _id: { $in: ids } },
            { isActive: false }
          );
        } else if (action === 'delete') {
          results = await User.deleteMany({ _id: { $in: ids } });
        }
        break;

      case 'businesses':
        if (action === 'approve') {
          results = await Business.updateMany(
            { _id: { $in: ids } },
            { 
              status: 'approved',
              verifiedAt: new Date(),
              verifiedBy: req.user.id
            }
          );
        } else if (action === 'reject') {
          results = await Business.updateMany(
            { _id: { $in: ids } },
            { status: 'rejected' }
          );
        }
        break;

      case 'packages':
        if (action === 'activate') {
          results = await Package.updateMany(
            { _id: { $in: ids } },
            { status: 'active' }
          );
        } else if (action === 'deactivate') {
          results = await Package.updateMany(
            { _id: { $in: ids } },
            { status: 'inactive' }
          );
        }
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Entity type không hợp lệ'
        });
    }

    res.status(200).json({
      success: true,
      message: `Thực hiện ${action} thành công cho ${results.modifiedCount || results.deletedCount} ${entityType}`,
      data: {
        action,
        entityType,
        affectedCount: results.modifiedCount || results.deletedCount,
        reason
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get analytics
export const getAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate, metrics = ['users', 'bookings', 'revenue'] } = req.query;

    // Build date filter
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    const analyticsData = {};

    // User analytics
    if (metrics.includes('users')) {
      analyticsData.users = await User.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
            },
            newUsers: { $sum: 1 },
            customers: { $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } },
            businesses: { $sum: { $cond: [{ $eq: ['$role', 'business'] }, 1, 0] } }
          }
        },
        { $sort: { '_id': 1 } }
      ]);
    }

    // Booking analytics
    if (metrics.includes('bookings')) {
      analyticsData.bookings = await Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              status: '$status'
            },
            count: { $sum: 1 },
            revenue: { $sum: '$pricing.totalAmount' }
          }
        },
        { $sort: { '_id.date': 1 } }
      ]);
    }

    // Revenue analytics
    if (metrics.includes('revenue')) {
      analyticsData.revenue = await Payment.aggregate([
        { 
          $match: { 
            ...dateFilter,
            status: 'completed',
            completedAt: dateFilter.createdAt 
          } 
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$completedAt' }
            },
            totalRevenue: { $sum: '$amount' },
            totalFees: { $sum: '$fees.totalFees' },
            netRevenue: { $sum: '$netAmount' },
            transactionCount: { $sum: 1 }
          }
        },
        { $sort: { '_id': 1 } }
      ]);
    }

    // Package performance analytics
    if (metrics.includes('packages')) {
      analyticsData.packages = await Package.aggregate([
        { $match: { status: 'active' } },
        {
          $project: {
            name: 1,
            category: 1,
            'stats.totalBookings': 1,
            'stats.averageRating': 1,
            'stats.totalParticipants': 1,
            performance: {
              $multiply: ['$stats.totalBookings', '$stats.averageRating']
            }
          }
        },
        { $sort: { performance: -1 } },
        { $limit: 10 }
      ]);
    }

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        metrics: metrics,
        analytics: analyticsData
      }
    });

  } catch (error) {
    next(error);
  }
};