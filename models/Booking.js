// models/Booking.js - Booking schema cho việc đặt gói dịch vụ
import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema({
  // Thông tin booking cơ bản
  bookingNumber: {
    type: String,
    unique: true,
    required: true
  },
  
  // Liên kết với user và package
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  packageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Package',
    required: [true, 'Package ID is required']
  },
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: false // Chỉ có khi book qua business
  },
  
  // Thông tin người đặt (có thể khác với user)
  contactInfo: {
    firstName: {
      type: String,
      required: [true, 'Vui lòng nhập họ'],
      trim: true
    },
    lastName: {
      type: String,
      required: [true, 'Vui lòng nhập tên'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập email'],
      lowercase: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Email không hợp lệ']
    },
    phone: {
      type: String,
      required: [true, 'Vui lòng nhập số điện thoại'],
      match: [/^[0-9]{10,11}$/, 'Số điện thoại không hợp lệ']
    },
    address: {
      street: String,
      city: String,
      province: String,
      country: { type: String, default: 'Vietnam' }
    }
  },
  
  // Chi tiết booking
  bookingDetails: {
    scheduledDate: {
      type: Date,
      required: [true, 'Vui lòng chọn ngày thực hiện']
    },
    participantCount: {
      type: Number,
      required: [true, 'Vui lòng nhập số lượng người tham gia'],
      min: [1, 'Số lượng người tham gia phải ít nhất là 1']
    },
    participants: [{
      fullName: { type: String, required: true },
      age: { type: Number, min: 0, max: 120 },
      gender: { type: String, enum: ['male', 'female', 'other'] },
      specialRequirements: String,
      emergencyContact: {
        name: String,
        phone: String,
        relationship: String
      }
    }],
    specialRequests: String,
    dietaryRestrictions: [String],
    medicalConditions: String
  },
  
  // Thông tin giá cả
  pricing: {
    basePrice: {
      type: Number,
      required: [true, 'Base price is required'],
      min: 0
    },
    discount: {
      amount: { type: Number, default: 0, min: 0 },
      type: { type: String, enum: ['fixed', 'percentage'], default: 'fixed' },
      reason: String, // business discount, promo code, etc.
      code: String // mã giảm giá nếu có
    },
    taxes: {
      amount: { type: Number, default: 0, min: 0 },
      rate: { type: Number, default: 0.1 } // 10% VAT
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: 0
    },
    currency: {
      type: String,
      default: 'VND',
      enum: ['VND', 'USD']
    }
  },
  
  // Trạng thái booking
  status: {
    type: String,
    enum: [
      'pending',      // Đang chờ xác nhận
      'confirmed',    // Đã xác nhận
      'paid',        // Đã thanh toán
      'in-progress', // Đang thực hiện
      'completed',   // Hoàn thành
      'cancelled',   // Đã hủy
      'refunded'     // Đã hoàn tiền
    ],
    default: 'pending'
  },
  
  // Thông tin thanh toán
  payment: {
    method: {
      type: String,
      enum: ['momo', 'bank-transfer', 'cash', 'card'],
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'refunded'],
      default: 'pending'
    },
    transactionId: String,
    paidAt: Date,
    refundedAt: Date,
    refundAmount: Number,
    refundReason: String
  },
  
  // Thông tin hủy booking
  cancellation: {
    cancelledAt: Date,
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String,
    refundEligible: { type: Boolean, default: false },
    cancellationFee: { type: Number, default: 0 }
  },
  
  // Check-in/Check-out
  attendance: {
    checkedIn: { type: Boolean, default: false },
    checkedInAt: Date,
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    checkedOut: { type: Boolean, default: false },
    checkedOutAt: Date,
    actualParticipants: Number,
    noShowCount: { type: Number, default: 0 }
  },
  
  // Thông tin coral farming được giao
  coralAssignment: {
    farmingArea: String,
    coralSpecies: [String],
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    assignedAt: Date,
    trackingCode: String, // Mã theo dõi san hô
    expectedCompletionDate: Date
  },
  
  // Báo cáo và cập nhật
  reports: [{
    type: {
      type: String,
      enum: ['progress', 'milestone', 'completion', 'issue']
    },
    title: String,
    description: String,
    images: [String],
    videos: [String],
    reportedAt: { type: Date, default: Date.now },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  
  // Certificate thông tin
  certificate: {
    generated: { type: Boolean, default: false },
    certificateNumber: String,
    generatedAt: Date,
    downloadUrl: String,
    qrCode: String
  },
  
  // Reviews và feedback
  review: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String,
    reviewedAt: Date,
    response: {
      comment: String,
      respondedAt: Date,
      respondedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    }
  },
  
  // Referral information
  referral: {
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    referralCode: String,
    referralCommission: Number
  },
  
  // Communication logs
  communications: [{
    type: {
      type: String,
      enum: ['email', 'sms', 'system-notification', 'phone']
    },
    subject: String,
    content: String,
    sentAt: { type: Date, default: Date.now },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    delivered: { type: Boolean, default: false },
    opened: { type: Boolean, default: false }
  }],
  
  // Admin notes
  adminNotes: [{
    note: String,
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    addedAt: { type: Date, default: Date.now },
    isPrivate: { type: Boolean, default: false }
  }]

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual cho full name của người đặt
bookingSchema.virtual('contactFullName').get(function() {
  return `${this.contactInfo.firstName} ${this.contactInfo.lastName}`;
});

// Virtual cho trạng thái human-readable
bookingSchema.virtual('statusDisplay').get(function() {
  const statusMap = {
    'pending': 'Đang chờ xác nhận',
    'confirmed': 'Đã xác nhận',
    'paid': 'Đã thanh toán',
    'in-progress': 'Đang thực hiện',
    'completed': 'Hoàn thành',
    'cancelled': 'Đã hủy',
    'refunded': 'Đã hoàn tiền'
  };
  return statusMap[this.status] || this.status;
});

// Virtual cho payment status display
bookingSchema.virtual('paymentStatusDisplay').get(function() {
  const paymentStatusMap = {
    'pending': 'Chờ thanh toán',
    'processing': 'Đang xử lý',
    'completed': 'Đã thanh toán',
    'failed': 'Thanh toán thất bại',
    'refunded': 'Đã hoàn tiền'
  };
  return paymentStatusMap[this.payment.status] || this.payment.status;
});

// Virtual cho days until scheduled date
bookingSchema.virtual('daysUntilScheduled').get(function() {
  if (!this.bookingDetails.scheduledDate) return null;
  const diffTime = this.bookingDetails.scheduledDate - new Date();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Indexes
bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ packageId: 1, 'bookingDetails.scheduledDate': 1 });
bookingSchema.index({ businessId: 1, createdAt: -1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ 'payment.status': 1 });
bookingSchema.index({ 'coralAssignment.trackingCode': 1 });
bookingSchema.index({ 'bookingDetails.scheduledDate': 1 });

// Pre-save middleware để tạo booking number
bookingSchema.pre('save', async function(next) {
  try {
    if (this.isNew) {
      // Tạo booking number: CF-YYYYMMDD-XXXXX
      const today = new Date();
      const dateStr = today.getFullYear().toString() + 
                     (today.getMonth() + 1).toString().padStart(2, '0') + 
                     today.getDate().toString().padStart(2, '0');
      
      // Tạo start và end của ngày
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(today);
      endOfDay.setHours(23, 59, 59, 999);
      
      // Đếm số booking trong ngày
      const count = await this.constructor.countDocuments({
        createdAt: {
          $gte: startOfDay,
          $lt: endOfDay
        }
      });
      
      this.bookingNumber = `CF-${dateStr}-${(count + 1).toString().padStart(5, '0')}`;
      
      // Tạo tracking code cho coral assignment
      if (!this.coralAssignment) {
        this.coralAssignment = {};
      }
      if (!this.coralAssignment.trackingCode) {
        const trackingCode = `CR-${dateStr}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
        this.coralAssignment.trackingCode = trackingCode;
      }
    }
  } catch (error) {
    console.error('Error in booking pre-save middleware:', error);
    return next(error);
  }
  
  // Tính tổng tiền
  if (this.isModified('pricing.basePrice') || this.isModified('pricing.discount') || this.isModified('pricing.taxes')) {
    let total = this.pricing.basePrice;
    
    // Trừ discount
    if (this.pricing.discount.amount > 0) {
      if (this.pricing.discount.type === 'percentage') {
        total -= (total * this.pricing.discount.amount / 100);
      } else {
        total -= this.pricing.discount.amount;
      }
    }
    
    // Cộng thuế
    total += this.pricing.taxes.amount;
    
    this.pricing.totalAmount = Math.round(total);
  }
  
  next();
});

// Static method để lấy bookings theo trạng thái
bookingSchema.statics.findByStatus = function(status, limit = 50) {
  return this.find({ status })
    .populate('userId', 'firstName lastName email')
    .populate('packageId', 'name price location')
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Static method để lấy bookings trong khoảng thời gian
bookingSchema.statics.findByDateRange = function(startDate, endDate) {
  return this.find({
    'bookingDetails.scheduledDate': {
      $gte: startDate,
      $lte: endDate
    }
  }).populate('userId packageId');
};

// Static method để lấy thống kê booking
bookingSchema.statics.getBookingStats = function(startDate, endDate) {
  const matchQuery = {};
  if (startDate && endDate) {
    matchQuery.createdAt = { $gte: startDate, $lte: endDate };
  }
  
  return this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$pricing.totalAmount' },
        avgAmount: { $avg: '$pricing.totalAmount' }
      }
    }
  ]);
};

// Instance method để cập nhật trạng thái
bookingSchema.methods.updateStatus = async function(newStatus, updatedBy = null) {
  const oldStatus = this.status;
  this.status = newStatus;
  
  // Thêm admin note khi thay đổi trạng thái
  if (updatedBy) {
    this.adminNotes.push({
      note: `Status changed from ${oldStatus} to ${newStatus}`,
      addedBy: updatedBy,
      addedAt: new Date()
    });
  }
  
  // Cập nhật thời gian check-in/check-out
  if (newStatus === 'in-progress' && !this.attendance.checkedIn) {
    this.attendance.checkedIn = true;
    this.attendance.checkedInAt = new Date();
    this.attendance.checkedInBy = updatedBy;
  }
  
  if (newStatus === 'completed' && !this.attendance.checkedOut) {
    this.attendance.checkedOut = true;
    this.attendance.checkedOutAt = new Date();
  }
  
  return this.save();
};

// Instance method để thêm report
bookingSchema.methods.addReport = function(reportData, reportedBy) {
  this.reports.push({
    ...reportData,
    reportedBy,
    reportedAt: new Date()
  });
  return this.save();
};

// Instance method để tính refund amount
bookingSchema.methods.calculateRefund = function() {
  const now = new Date();
  const scheduledDate = this.bookingDetails.scheduledDate;
  const daysUntilScheduled = Math.ceil((scheduledDate - now) / (1000 * 60 * 60 * 24));
  
  let refundPercentage = 0;
  let cancellationFee = 0;
  
  // Refund policy based on days until scheduled date
  if (daysUntilScheduled >= 7) {
    refundPercentage = 100; // Full refund
  } else if (daysUntilScheduled >= 3) {
    refundPercentage = 75; // 75% refund
    cancellationFee = this.pricing.totalAmount * 0.25;
  } else if (daysUntilScheduled >= 1) {
    refundPercentage = 50; // 50% refund
    cancellationFee = this.pricing.totalAmount * 0.5;
  } else {
    refundPercentage = 0; // No refund
    cancellationFee = this.pricing.totalAmount;
  }
  
  const refundAmount = Math.round(this.pricing.totalAmount * (refundPercentage / 100));
  
  return {
    refundAmount,
    cancellationFee,
    refundPercentage
  };
};

export default mongoose.model('Booking', bookingSchema);