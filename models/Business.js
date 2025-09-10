// models/Business.js - Business/Enterprise schema
import mongoose from 'mongoose';

const businessSchema = new mongoose.Schema({
  // Thông tin doanh nghiệp
  businessName: {
    type: String,
    required: [true, 'Vui lòng nhập tên doanh nghiệp'],
    trim: true,
    maxlength: [100, 'Tên doanh nghiệp không được vượt quá 100 ký tự']
  },
  businessType: {
    type: String,
    required: [true, 'Vui lòng chọn loại hình doanh nghiệp'],
    enum: ['tour-operator', 'hotel-resort', 'diving-center', 'travel-agency', 'marine-research', 'ngo', 'other']
  },
  
  // Thông tin đăng ký kinh doanh
  taxId: {
    type: String,
    required: [true, 'Vui lòng nhập mã số thuế'],
    unique: true,
    trim: true
  },
  businessLicense: {
    type: String,
    required: [true, 'Vui lòng nhập số giấy phép kinh doanh'],
    trim: true
  },
  
  // Thông tin liên hệ
  contactPerson: {
    name: {
      type: String,
      required: [true, 'Vui lòng nhập tên người đại diện'],
      trim: true
    },
    position: {
      type: String,
      required: [true, 'Vui lòng nhập chức vụ'],
      trim: true
    },
    phone: {
      type: String,
      required: [true, 'Vui lòng nhập số điện thoại người đại diện'],
      match: [/^[0-9]{10,11}$/, 'Số điện thoại không hợp lệ']
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập email người đại diện'],
      lowercase: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Vui lòng nhập email hợp lệ'
      ]
    }
  },
  
  // Địa chỉ doanh nghiệp
  address: {
    street: {
      type: String,
      required: [true, 'Vui lòng nhập địa chỉ'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'Vui lòng nhập thành phố'],
      trim: true
    },
    province: {
      type: String,
      required: [true, 'Vui lòng nhập tỉnh/thành phố'],
      trim: true
    },
    country: {
      type: String,
      default: 'Vietnam',
      trim: true
    },
    zipCode: {
      type: String,
      trim: true
    }
  },
  
  // Thông tin ngân hàng
  bankInfo: {
    bankName: String,
    accountNumber: String,
    accountHolder: String,
    branch: String
  },
  
  // User ID liên kết
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Logo và hình ảnh
  logo: {
    type: String,
    default: null
  },
  images: [{
    url: String,
    description: String,
    isPrimary: { type: Boolean, default: false }
  }],
  
  // Mô tả doanh nghiệp
  description: {
    type: String,
    maxlength: [1000, 'Mô tả không được vượt quá 1000 ký tự']
  },
  website: {
    type: String,
    validate: {
      validator: function(v) {
        return !v || /^https?:\/\/.+/.test(v);
      },
      message: 'Website phải có định dạng URL hợp lệ'
    }
  },
  
  // Trạng thái doanh nghiệp
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'suspended'],
    default: 'pending'
  },
  verifiedAt: Date,
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Thông tin hợp tác
  partnershipLevel: {
    type: String,
    enum: ['bronze', 'silver', 'gold', 'platinum'],
    default: 'bronze'
  },
  commissionRate: {
    type: Number,
    default: 0.1, // 10% commission mặc định
    min: 0,
    max: 0.3
  },
  
  // Mã giới thiệu doanh nghiệp
  referralCode: {
    type: String,
    unique: true,
    uppercase: true
  },
  
  // Thống kê kinh doanh
  stats: {
    totalBookings: { type: Number, default: 0 },
    totalRevenue: { type: Number, default: 0 },
    totalCommission: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0 },
    totalReviews: { type: Number, default: 0 }
  },
  
  // Cài đặt
  settings: {
    autoApproveBookings: { type: Boolean, default: false },
    emailNotifications: { type: Boolean, default: true },
    smsNotifications: { type: Boolean, default: false },
    monthlyReports: { type: Boolean, default: true }
  },
  
  // Documents uploaded
  documents: [{
    type: {
      type: String,
      enum: ['business-license', 'tax-certificate', 'tourism-license', 'insurance', 'other']
    },
    url: String,
    fileName: String,
    uploadedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    }
  }],
  
  // Notes từ admin
  adminNotes: [{
    note: String,
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    addedAt: { type: Date, default: Date.now }
  }]

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual để lấy thông tin user
businessSchema.virtual('userInfo', {
  ref: 'User',
  localField: 'userId',
  foreignField: '_id',
  justOne: true
});

// Virtual để tính tổng đơn hàng trong tháng
businessSchema.virtual('monthlyBookings', {
  ref: 'Booking',
  localField: '_id',
  foreignField: 'businessId',
  match: {
    createdAt: {
      $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    }
  },
  count: true
});

// Indexes
businessSchema.index({ userId: 1 });
businessSchema.index({ status: 1 });
businessSchema.index({ businessType: 1 });
businessSchema.index({ 'stats.totalRevenue': -1 });

// Pre-save middleware để tạo referral code
businessSchema.pre('save', function(next) {
  if (this.isNew && !this.referralCode) {
    // Tạo mã giới thiệu từ tên doanh nghiệp và số random
    const businessCode = this.businessName
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 4)
      .toUpperCase();
    const randomCode = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.referralCode = `${businessCode}${randomCode}`;
  }
  next();
});

// Static method để tìm business theo referral code
businessSchema.statics.findByReferralCode = function(code) {
  return this.findOne({ referralCode: code.toUpperCase() });
};

// Static method để lấy thống kê doanh nghiệp
businessSchema.statics.getBusinessStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalRevenue: { $sum: '$stats.totalRevenue' }
      }
    }
  ]);
};

// Instance method để cập nhật thống kê
businessSchema.methods.updateStats = async function(bookingAmount) {
  this.stats.totalBookings += 1;
  this.stats.totalRevenue += bookingAmount;
  this.stats.totalCommission += bookingAmount * this.commissionRate;
  return this.save();
};

// Instance method để tính toán level dựa trên doanh thu
businessSchema.methods.calculatePartnershipLevel = function() {
  const revenue = this.stats.totalRevenue;
  if (revenue >= 500000000) { // 500 triệu VND
    this.partnershipLevel = 'platinum';
  } else if (revenue >= 200000000) { // 200 triệu VND
    this.partnershipLevel = 'gold';
  } else if (revenue >= 50000000) { // 50 triệu VND
    this.partnershipLevel = 'silver';
  } else {
    this.partnershipLevel = 'bronze';
  }
  return this.save();
};

export default mongoose.model('Business', businessSchema);