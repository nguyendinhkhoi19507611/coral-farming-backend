// controllers/businessController.js - Business management controller
import { validationResult } from 'express-validator';
import Business from '../models/Business.js';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import { uploadService } from '../utils/upload.js';
import { emailService } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

// Create business profile
export const createBusinessProfile = async (req, res, next) => {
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

    // Check if user already has business profile
    const existingBusiness = await Business.findOne({ userId: req.user._id });
    if (existingBusiness) {
      return res.status(400).json({
        success: false,
        message: 'Người dùng đã có hồ sơ doanh nghiệp'
      });
    }

    // Check if tax ID already exists
    const existingTaxId = await Business.findOne({ taxId: req.body.taxId });
    if (existingTaxId) {
      return res.status(400).json({
        success: false,
        message: 'Mã số thuế đã được sử dụng'
      });
    }

    // Create business profile
    const businessData = {
      ...req.body,
      userId: req.user._id,
      status: 'pending'
    };

    const business = await Business.create(businessData);

    // Update user role to business
    await User.findByIdAndUpdate(req.user._id, { role: 'business' });

    // Populate user info
    await business.populate('userId', 'firstName lastName email');

    // Send notification email to admin
    try {
      await emailService.sendEmail({
        to: process.env.ADMIN_EMAIL || 'admin@coralfarm.vn',
        subject: 'Hồ sơ doanh nghiệp mới cần duyệt',
        html: `
          <h2>Hồ sơ doanh nghiệp mới</h2>
          <p><strong>Tên doanh nghiệp:</strong> ${business.businessName}</p>
          <p><strong>Loại hình:</strong> ${business.businessType}</p>
          <p><strong>Người đại diện:</strong> ${business.contactPerson.name}</p>
          <p><strong>Email:</strong> ${business.contactPerson.email}</p>
          <a href="${process.env.FRONTEND_URL}/admin/businesses/${business._id}">Xem chi tiết</a>
        `
      });
    } catch (emailError) {
      console.error('Failed to send admin notification:', emailError);
    }

    res.status(201).json({
      success: true,
      message: 'Tạo hồ sơ doanh nghiệp thành công. Chờ phê duyệt.',
      data: { business }
    });

  } catch (error) {
    next(error);
  }
};

// Get business profile
export const getBusinessProfile = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware

    await business.populate('userId', 'firstName lastName email phone');

    res.status(200).json({
      success: true,
      data: { business }
    });

  } catch (error) {
    next(error);
  }
};

// Update business profile
export const updateBusinessProfile = async (req, res, next) => {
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

    const business = req.business; // From requireBusiness middleware

    // Only allow updates if business is pending or approved
    if (!['pending', 'approved'].includes(business.status)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể cập nhật hồ sơ ở trạng thái hiện tại'
      });
    }

    // Update allowed fields
    const allowedFields = [
      'businessName', 'businessType', 'contactPerson', 'address',
      'description', 'website', 'bankInfo'
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // If approved business updates critical info, change status to pending review
    if (business.status === 'approved') {
      const criticalFields = ['businessName', 'businessType', 'taxId', 'businessLicense'];
      const hasCriticalChanges = criticalFields.some(field => updates[field]);
      
      if (hasCriticalChanges) {
        updates.status = 'pending';
        updates.verifiedAt = null;
        updates.verifiedBy = null;
      }
    }

    const updatedBusiness = await Business.findByIdAndUpdate(
      business._id,
      updates,
      { new: true, runValidators: true }
    ).populate('userId', 'firstName lastName email');

    res.status(200).json({
      success: true,
      message: 'Cập nhật hồ sơ doanh nghiệp thành công',
      data: { business: updatedBusiness }
    });

  } catch (error) {
    next(error);
  }
};

// Upload business documents
export const uploadBusinessDocuments = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn ít nhất một tài liệu'
      });
    }

    const { documentTypes } = req.body; // Array of document types corresponding to files

    const uploadPromises = req.files.map(async (file, index) => {
      try {
        const uploadResult = await uploadService.uploadDocument(file, 'business/documents');
        return {
          type: documentTypes?.[index] || 'other',
          url: uploadResult.url,
          fileName: file.originalname,
          uploadedAt: new Date(),
          status: 'pending'
        };
      } catch (error) {
        console.error('Document upload error:', error);
        return null;
      }
    });

    const uploadResults = await Promise.all(uploadPromises);
    const successfulUploads = uploadResults.filter(result => result !== null);

    if (successfulUploads.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tải lên tài liệu'
      });
    }

    // Add documents to business profile
    business.documents.push(...successfulUploads);
    await business.save();

    res.status(200).json({
      success: true,
      message: `Tải lên ${successfulUploads.length} tài liệu thành công`,
      data: {
        uploadedDocuments: successfulUploads,
        totalDocuments: business.documents.length
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get business statistics
export const getBusinessStats = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware
    const { startDate, endDate, period = 'month' } = req.query;

    // Build date filter
    const dateFilter = { businessId: business._id };
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    const [
      bookingStats,
      revenueStats,
      customerStats,
      trendsStats
    ] = await Promise.all([
      // Booking statistics
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalRevenue: { $sum: '$pricing.totalAmount' },
            totalParticipants: { $sum: '$bookingDetails.participantCount' }
          }
        }
      ]),

      // Revenue statistics
      Payment.aggregate([
        { 
          $lookup: {
            from: 'bookings',
            localField: 'bookingId',
            foreignField: '_id',
            as: 'booking'
          }
        },
        { $unwind: '$booking' },
        { $match: { 'booking.businessId': business._id, status: 'completed' } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$amount' },
            totalCommission: { $sum: { $multiply: ['$amount', business.commissionRate] } },
            transactionCount: { $sum: 1 },
            avgTransactionValue: { $avg: '$amount' }
          }
        }
      ]),

      // Customer statistics
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: '$userId',
            bookingCount: { $sum: 1 },
            totalSpent: { $sum: '$pricing.totalAmount' },
            lastBooking: { $max: '$createdAt' }
          }
        },
        {
          $group: {
            _id: null,
            totalCustomers: { $sum: 1 },
            avgBookingsPerCustomer: { $avg: '$bookingCount' },
            avgSpentPerCustomer: { $avg: '$totalSpent' }
          }
        }
      ]),

      // Trends over time
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: period === 'day' ? '%Y-%m-%d' : period === 'week' ? '%Y-%U' : '%Y-%m',
                date: '$createdAt'
              }
            },
            bookings: { $sum: 1 },
            revenue: { $sum: '$pricing.totalAmount' },
            participants: { $sum: '$bookingDetails.participantCount' }
          }
        },
        { $sort: { '_id': 1 } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate, period },
        overview: {
          totalBookings: business.stats.totalBookings,
          totalRevenue: business.stats.totalRevenue,
          totalCommission: business.stats.totalCommission,
          averageRating: business.stats.averageRating,
          partnershipLevel: business.partnershipLevel
        },
        current: {
          bookings: bookingStats,
          revenue: revenueStats[0] || {
            totalRevenue: 0,
            totalCommission: 0,
            transactionCount: 0,
            avgTransactionValue: 0
          },
          customers: customerStats[0] || {
            totalCustomers: 0,
            avgBookingsPerCustomer: 0,
            avgSpentPerCustomer: 0
          }
        },
        trends: trendsStats
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get business bookings
export const getBusinessBookings = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware
    const {
      status,
      startDate,
      endDate,
      page = 1,
      limit = 20
    } = req.query;

    // Build query
    const query = { businessId: business._id };
    if (status) query.status = status;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [bookings, total] = await Promise.all([
      Booking.find(query)
        .populate('userId', 'firstName lastName email phone')
        .populate('packageId', 'name location')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Booking.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        bookings,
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

// Get business customers
export const getBusinessCustomers = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware
    const {
      search,
      sortBy = 'lastBooking',
      page = 1,
      limit = 20
    } = req.query;

    // Aggregate customer data from bookings
    const pipeline = [
      { $match: { businessId: business._id } },
      {
        $group: {
          _id: '$userId',
          totalBookings: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          lastBooking: { $max: '$createdAt' },
          firstBooking: { $min: '$createdAt' },
          averageBookingValue: { $avg: '$pricing.totalAmount' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' }
    ];

    // Add search filter
    if (search) {
      pipeline.push({
        $match: {
          $or: [
            { 'user.firstName': new RegExp(search, 'i') },
            { 'user.lastName': new RegExp(search, 'i') },
            { 'user.email': new RegExp(search, 'i') },
            { 'user.phone': new RegExp(search, 'i') }
          ]
        }
      });
    }

    // Add sorting
    const sortOptions = {};
    switch (sortBy) {
      case 'name':
        sortOptions['user.firstName'] = 1;
        break;
      case 'totalBookings':
        sortOptions.totalBookings = -1;
        break;
      case 'totalSpent':
        sortOptions.totalSpent = -1;
        break;
      default:
        sortOptions.lastBooking = -1;
    }
    pipeline.push({ $sort: sortOptions });

    // Add pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    pipeline.push({ $skip: skip });
    pipeline.push({ $limit: parseInt(limit) });

    const [customers, totalCustomers] = await Promise.all([
      Booking.aggregate(pipeline),
      Booking.aggregate([
        ...pipeline.slice(0, -2), // Remove skip and limit
        { $count: 'total' }
      ])
    ]);

    const total = totalCustomers[0]?.total || 0;
    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        customers: customers.map(customer => ({
          user: {
            _id: customer.user._id,
            firstName: customer.user.firstName,
            lastName: customer.user.lastName,
            email: customer.user.email,
            phone: customer.user.phone
          },
          stats: {
            totalBookings: customer.totalBookings,
            totalSpent: customer.totalSpent,
            averageBookingValue: customer.averageBookingValue,
            firstBooking: customer.firstBooking,
            lastBooking: customer.lastBooking
          }
        })),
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

// Generate referral report
export const generateReferralReport = async (req, res, next) => {
  try {
    const business = req.business; // From requireBusiness middleware
    const { startDate, endDate } = req.query;

    // Build date filter for referral bookings
    const dateFilter = { 'referral.referralCode': business.referralCode };
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    const [
      referralBookings,
      referralStats
    ] = await Promise.all([
      // Get all referral bookings
      Booking.find(dateFilter)
        .populate('userId', 'firstName lastName email')
        .populate('packageId', 'name')
        .sort({ createdAt: -1 }),

      // Get referral statistics
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: null,
            totalReferrals: { $sum: 1 },
            totalReferralRevenue: { $sum: '$pricing.totalAmount' },
            totalCommissionEarned: { $sum: '$referral.referralCommission' },
            avgBookingValue: { $avg: '$pricing.totalAmount' }
          }
        }
      ])
    ]);

    const stats = referralStats[0] || {
      totalReferrals: 0,
      totalReferralRevenue: 0,
      totalCommissionEarned: 0,
      avgBookingValue: 0
    };

    res.status(200).json({
      success: true,
      data: {
        referralCode: business.referralCode,
        dateRange: { startDate, endDate },
        stats,
        referralBookings: referralBookings.map(booking => ({
          bookingNumber: booking.bookingNumber,
          customerName: booking.contactFullName,
          packageName: booking.packageId.name,
          bookingDate: booking.createdAt,
          bookingValue: booking.pricing.totalAmount,
          commissionEarned: booking.referral.referralCommission,
          status: booking.status
        }))
      }
    });

  } catch (error) {
    next(error);
  }
};

// Update commission rate (Admin only)
export const updateCommissionRate = async (req, res, next) => {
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
    const { commissionRate, reason } = req.body;

    const business = await Business.findByIdAndUpdate(
      id,
      { commissionRate },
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
      note: `Commission rate updated to ${(commissionRate * 100).toFixed(1)}%. Reason: ${reason || 'No reason provided'}`,
      addedBy: req.user.id,
      addedAt: new Date()
    });
    await business.save();

    // Send notification email
    try {
      await emailService.sendEmail({
        to: business.userId.email,
        subject: 'Cập nhật tỷ lệ hoa hồng - Coral Farm',
        html: `
          <h2>Tỷ lệ hoa hồng được cập nhật</h2>
          <p>Tỷ lệ hoa hồng mới: <strong>${(commissionRate * 100).toFixed(1)}%</strong></p>
          ${reason ? `<p>Lý do: ${reason}</p>` : ''}
          <p>Thay đổi này có hiệu lực từ ngày ${new Date().toLocaleDateString('vi-VN')}</p>
        `
      });
    } catch (emailError) {
      console.error('Failed to send commission update email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: 'Cập nhật tỷ lệ hoa hồng thành công',
      data: { business }
    });

  } catch (error) {
    next(error);
  }
};