// models/Payment.js - Payment transaction schema
import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  // Thông tin cơ bản
  transactionId: {
    type: String,
    required: [true, 'Transaction ID is required'],
    unique: true
  },
  
  // Liên kết
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: [true, 'Booking ID is required']
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  
  // Thông tin thanh toán
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount must be positive']
  },
  currency: {
    type: String,
    default: 'VND',
    enum: ['VND', 'USD']
  },
  
  // Payment method details
  paymentMethod: {
    type: {
      type: String,
      required: [true, 'Payment method is required'],
      enum: ['momo', 'zalopay', 'vnpay', 'bank-transfer', 'cash', 'card']
    },
    provider: String, // MoMo, ZaloPay, VNPay, etc.
    accountInfo: String, // Last 4 digits or account info
    metadata: mongoose.Schema.Types.Mixed // Additional payment method data
  },
  
  // Transaction status
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded', 'partially-refunded'],
    default: 'pending'
  },
  
  // Gateway response
  gatewayResponse: {
    responseCode: String,
    responseMessage: String,
    transactionNo: String, // Gateway transaction number
    paymentTime: Date,
    rawResponse: mongoose.Schema.Types.Mixed
  },
  
  // Timing
  initiatedAt: {
    type: Date,
    default: Date.now
  },
  completedAt: Date,
  failedAt: Date,
  expiresAt: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    }
  },
  
  // Refund information
  refund: {
    refundAmount: { type: Number, default: 0 },
    refundedAt: Date,
    refundReason: String,
    refundTransactionId: String,
    refundedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  
  // Fee information
  fees: {
    gatewayFee: { type: Number, default: 0 },
    serviceFee: { type: Number, default: 0 },
    totalFees: { type: Number, default: 0 }
  },
  
  // Additional details
  description: String,
  orderInfo: String,
  ipAddress: String,
  userAgent: String,
  
  // Retry information
  retryCount: {
    type: Number,
    default: 0
  },
  lastRetryAt: Date,
  
  // Notes and logs
  notes: [{
    note: String,
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    addedAt: { type: Date, default: Date.now }
  }],
  
  // Webhooks and callbacks
  webhookEvents: [{
    eventType: String,
    receivedAt: { type: Date, default: Date.now },
    data: mongoose.Schema.Types.Mixed,
    processed: { type: Boolean, default: false }
  }]

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for net amount (amount - fees)
paymentSchema.virtual('netAmount').get(function() {
  return this.amount - this.fees.totalFees;
});

// Virtual for status display
paymentSchema.virtual('statusDisplay').get(function() {
  const statusMap = {
    'pending': 'Đang chờ',
    'processing': 'Đang xử lý',
    'completed': 'Thành công',
    'failed': 'Thất bại',
    'cancelled': 'Đã hủy',
    'refunded': 'Đã hoàn tiền',
    'partially-refunded': 'Hoàn một phần'
  };
  return statusMap[this.status] || this.status;
});

// Virtual for is expired
paymentSchema.virtual('isExpired').get(function() {
  return this.status === 'pending' && new Date() > this.expiresAt;
});

// Indexes
paymentSchema.index({ bookingId: 1 });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ 'paymentMethod.type': 1 });
paymentSchema.index({ completedAt: -1 });
paymentSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Pre-save middleware
paymentSchema.pre('save', function(next) {
  // Calculate total fees
  this.fees.totalFees = this.fees.gatewayFee + this.fees.serviceFee;
  
  // Set completion time
  if (this.isModified('status')) {
    if (this.status === 'completed' && !this.completedAt) {
      this.completedAt = new Date();
    } else if (this.status === 'failed' && !this.failedAt) {
      this.failedAt = new Date();
    }
  }
  
  next();
});

// Static method để tìm payment theo booking
paymentSchema.statics.findByBooking = function(bookingId) {
  return this.find({ bookingId }).sort({ createdAt: -1 });
};

// Static method để lấy thống kê payment
paymentSchema.statics.getPaymentStats = function(startDate, endDate) {
  const matchQuery = { status: 'completed' };
  if (startDate && endDate) {
    matchQuery.completedAt = { $gte: startDate, $lte: endDate };
  }
  
  return this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: '$paymentMethod.type',
        totalAmount: { $sum: '$amount' },
        totalFees: { $sum: '$fees.totalFees' },
        count: { $sum: 1 },
        avgAmount: { $avg: '$amount' }
      }
    },
    { $sort: { totalAmount: -1 } }
  ]);
};

// Instance method để update status
paymentSchema.methods.updateStatus = function(newStatus, gatewayResponse = null) {
  this.status = newStatus;
  
  if (gatewayResponse) {
    this.gatewayResponse = {
      ...this.gatewayResponse,
      ...gatewayResponse
    };
  }
  
  return this.save();
};

// Instance method để process refund
paymentSchema.methods.processRefund = function(refundAmount, reason, refundedBy) {
  if (this.status !== 'completed') {
    throw new Error('Can only refund completed payments');
  }
  
  const totalRefunded = this.refund.refundAmount + refundAmount;
  
  if (totalRefunded > this.amount) {
    throw new Error('Refund amount exceeds original payment amount');
  }
  
  this.refund.refundAmount = totalRefunded;
  this.refund.refundReason = reason;
  this.refund.refundedBy = refundedBy;
  this.refund.refundedAt = new Date();
  
  // Update status based on refund amount
  if (totalRefunded === this.amount) {
    this.status = 'refunded';
  } else if (totalRefunded > 0) {
    this.status = 'partially-refunded';
  }
  
  return this.save();
};

export default mongoose.model('Payment', paymentSchema);