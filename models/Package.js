// models/Package.js - Package schema cho các gói nuôi trồng san hô
import mongoose from 'mongoose';

const packageSchema = new mongoose.Schema({
  // Thông tin cơ bản
  name: {
    type: String,
    required: [true, 'Vui lòng nhập tên gói dịch vụ'],
    trim: true,
    maxlength: [100, 'Tên gói không được vượt quá 100 ký tự']
  },
  description: {
    type: String,
    required: [true, 'Vui lòng nhập mô tả gói dịch vụ'],
    maxlength: [2000, 'Mô tả không được vượt quá 2000 ký tự']
  },
  shortDescription: {
    type: String,
    required: [true, 'Vui lòng nhập mô tả ngắn'],
    maxlength: [200, 'Mô tả ngắn không được vượt quá 200 ký tự']
  },
  
  // Thông tin giá cả
  price: {
    type: Number,
    required: [true, 'Vui lòng nhập giá gói dịch vụ'],
    min: [0, 'Giá không được âm']
  },
  originalPrice: {
    type: Number, // Giá gốc trước khi giảm giá
    min: [0, 'Giá gốc không được âm']
  },
  currency: {
    type: String,
    default: 'VND',
    enum: ['VND', 'USD']
  },
  
  // Loại gói và category
  category: {
    type: String,
    required: [true, 'Vui lòng chọn danh mục'],
    enum: ['coral-farming', 'coral-adoption', 'diving-experience', 'education-tour', 'research-support', 'group-package']
  },
  packageType: {
    type: String,
    required: [true, 'Vui lòng chọn loại gói'],
    enum: ['individual', 'group', 'family', 'corporate', 'educational']
  },
  
  // Thông tin san hô
  coralDetails: {
    species: [{
      name: { type: String, required: true }, // Tên loài san hô
      scientificName: String, // Tên khoa học
      description: String,
      quantity: { type: Number, min: 1 }, // Số lượng dự kiến trồng
      expectedGrowthRate: String, // Tỉ lệ tăng trưởng dự kiến
      conservationStatus: {
        type: String,
        enum: ['least-concern', 'near-threatened', 'vulnerable', 'endangered', 'critically-endangered']
      }
    }],
    farmingMethod: {
      type: String,
      enum: ['fragment-transplantation', 'larval-seeding', 'nursery-grown', 'artificial-reef'],
      required: true
    },
    expectedDuration: {
      type: Number, // Thời gian nuôi trồng tính bằng tháng
      required: [true, 'Vui lòng nhập thời gian nuôi trồng'],
      min: 1
    }
  },
  
  // Thông tin vị trí
  location: {
    name: {
      type: String,
      required: [true, 'Vui lòng nhập tên khu vực'],
      trim: true
    },
    coordinates: {
      latitude: {
        type: Number,
        required: [true, 'Vui lòng nhập tọa độ latitude'],
        min: [-90, 'Latitude phải từ -90 đến 90'],
        max: [90, 'Latitude phải từ -90 đến 90']
      },
      longitude: {
        type: Number,
        required: [true, 'Vui lòng nhập tọa độ longitude'], 
        min: [-180, 'Longitude phải từ -180 đến 180'],
        max: [180, 'Longitude phải từ -180 đến 180']
      }
    },
    depth: {
      min: Number, // Độ sâu tối thiểu (m)
      max: Number  // Độ sâu tối đa (m)
    },
    province: {
      type: String,
      required: [true, 'Vui lòng chọn tỉnh/thành phố']
    },
    marineProtectedArea: {
      type: Boolean,
      default: false
    },
    accessibility: {
      type: String,
      enum: ['easy', 'moderate', 'difficult'],
      default: 'moderate'
    }
  },
  
  // Hình ảnh và media
  images: [{
    url: {
      type: String,
      required: true
    },
    alt: String,
    caption: String,
    isPrimary: {
      type: Boolean,
      default: false
    }
  }],
  videos: [{
    url: String,
    title: String,
    description: String,
    thumbnail: String
  }],
  
  // Tính năng và dịch vụ bao gồm
  features: [{
    name: {
      type: String,
      required: true
    },
    description: String,
    icon: String, // Icon name cho frontend
    included: {
      type: Boolean,
      default: true
    }
  }],
  
  // Lịch trình và availability
  availability: {
    isActive: {
      type: Boolean,
      default: true
    },
    seasonalAvailability: [{
      startMonth: {
        type: Number,
        min: 1,
        max: 12
      },
      endMonth: {
        type: Number,
        min: 1,
        max: 12
      },
      description: String
    }],
    maxParticipants: {
      type: Number,
      min: 1,
      required: [true, 'Vui lòng nhập số lượng tối đa']
    },
    minParticipants: {
      type: Number,
      min: 1,
      default: 1
    },
    advanceBookingDays: {
      type: Number,
      default: 3, // Phải đặt trước ít nhất 3 ngày
      min: 0
    }
  },
  
  // Thống kê và rating
  stats: {
    totalBookings: {
      type: Number,
      default: 0
    },
    totalParticipants: {
      type: Number,
      default: 0
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    totalReviews: {
      type: Number,
      default: 0
    },
    successRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    }
  },
  
  // SEO và tags
  slug: {
    type: String,
    unique: true,
    lowercase: true,
    trim: true
  },
  tags: [{
    type: String,
    lowercase: true,
    trim: true
  }],
  metaTitle: String,
  metaDescription: String,
  
  // Trạng thái và quản lý
  status: {
    type: String,
    enum: ['draft', 'active', 'inactive', 'archived'],
    default: 'draft'
  },
  featured: {
    type: Boolean,
    default: false
  },
  priority: {
    type: Number,
    default: 0 // Số càng cao càng ưu tiên hiển thị
  },
  
  // Thông tin admin
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  lastModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  publishedAt: Date,
  
  // Certification và báo cáo
  certification: {
    issuer: String, // Tổ chức cấp chứng nhận
    certificateNumber: String,
    validUntil: Date,
    description: String
  },
  
  // Impact và environmental data
  environmentalImpact: {
    co2Offset: Number, // kg CO2 được hấp thụ
    biodiversityIndex: Number, // Chỉ số đa dạng sinh học
    waterQualityImprovement: String,
    habitatArea: Number // m2 môi trường sống được cải thiện
  },
  
  // Partnerships
  partners: [{
    name: String,
    logo: String,
    website: String,
    role: {
      type: String,
      enum: ['research-partner', 'funding-partner', 'implementation-partner', 'monitoring-partner']
    }
  }],
  
  // Terms and conditions
  terms: {
    cancellationPolicy: String,
    refundPolicy: String,
    weatherPolicy: String,
    ageRestrictions: {
      minimumAge: Number,
      maximumAge: Number,
      requiresGuardian: Boolean
    },
    healthRequirements: String,
    equipment: String
  }

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual cho discount percentage
packageSchema.virtual('discountPercentage').get(function() {
  if (this.originalPrice && this.originalPrice > this.price) {
    return Math.round(((this.originalPrice - this.price) / this.originalPrice) * 100);
  }
  return 0;
});

// Virtual cho average rating display
packageSchema.virtual('ratingDisplay').get(function() {
  return Math.round(this.stats.averageRating * 10) / 10;
});

// Virtual cho bookings trong tháng này
packageSchema.virtual('monthlyBookings', {
  ref: 'Booking',
  localField: '_id',
  foreignField: 'packageId',
  match: {
    createdAt: {
      $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    }
  },
  count: true
});

// Indexes for performance
packageSchema.index({ status: 1, featured: -1, priority: -1 });
packageSchema.index({ category: 1, packageType: 1 });
packageSchema.index({ 'location.province': 1 });
packageSchema.index({ price: 1 });
packageSchema.index({ 'stats.averageRating': -1 });
packageSchema.index({ createdAt: -1 });
packageSchema.index({ tags: 1 });

// Text index for search
packageSchema.index({
  name: 'text',
  shortDescription: 'text',
  description: 'text',
  'location.name': 'text',
  tags: 'text'
});

// Pre-save middleware để tạo slug
packageSchema.pre('save', function(next) {
  if (this.isModified('name') || this.isNew) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }
  next();
});

// Static method để tìm package theo slug
packageSchema.statics.findBySlug = function(slug) {
  return this.findOne({ slug, status: 'active' });
};

// Static method để lấy packages theo category
packageSchema.statics.findByCategory = function(category, limit = 10) {
  return this.find({ category, status: 'active' })
    .sort({ featured: -1, priority: -1, 'stats.averageRating': -1 })
    .limit(limit);
};

// Static method để search packages
packageSchema.statics.searchPackages = function(query, filters = {}) {
  const searchQuery = {
    status: 'active',
    ...filters
  };
  
  if (query) {
    searchQuery.$text = { $search: query };
  }
  
  return this.find(searchQuery)
    .sort({ 
      score: { $meta: 'textScore' },
      featured: -1, 
      priority: -1 
    });
};

// Instance method để cập nhật rating
packageSchema.methods.updateRating = async function(newRating) {
  const totalRating = (this.stats.averageRating * this.stats.totalReviews) + newRating;
  this.stats.totalReviews += 1;
  this.stats.averageRating = totalRating / this.stats.totalReviews;
  return this.save();
};

// Instance method để cập nhật booking stats
packageSchema.methods.updateBookingStats = async function(participantCount) {
  this.stats.totalBookings += 1;
  this.stats.totalParticipants += participantCount;
  return this.save();
};

// Instance method để check availability
packageSchema.methods.checkAvailability = function(date, participantCount) {
  if (!this.availability.isActive) {
    return { available: false, reason: 'Package is not active' };
  }
  
  if (participantCount > this.availability.maxParticipants) {
    return { available: false, reason: 'Exceeds maximum participants' };
  }
  
  if (participantCount < this.availability.minParticipants) {
    return { available: false, reason: 'Below minimum participants' };
  }
  
  // Check advance booking requirement
  const daysDifference = Math.ceil((date - new Date()) / (1000 * 60 * 60 * 24));
  if (daysDifference < this.availability.advanceBookingDays) {
    return { 
      available: false, 
      reason: `Must book at least ${this.availability.advanceBookingDays} days in advance` 
    };
  }
  
  return { available: true };
};

export default mongoose.model('Package', packageSchema);