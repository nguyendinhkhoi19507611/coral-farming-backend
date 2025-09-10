// models/Review.js - Review and rating schema
import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  // Liên kết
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
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: [true, 'Booking ID is required']
  },
  
  // Rating và review content
  rating: {
    overall: {
      type: Number,
      required: [true, 'Overall rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5']
    },
    // Chi tiết rating theo từng tiêu chí
    criteria: {
      service: { type: Number, min: 1, max: 5 },
      value: { type: Number, min: 1, max: 5 },
      experience: { type: Number, min: 1, max: 5 },
      staff: { type: Number, min: 1, max: 5 },
      environment: { type: Number, min: 1, max: 5 }
    }
  },
  
  // Nội dung review
  title: {
    type: String,
    required: [true, 'Review title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  comment: {
    type: String,
    required: [true, 'Review comment is required'],
    trim: true,
    maxlength: [2000, 'Comment cannot exceed 2000 characters']
  },
  
  // Ảnh và video đính kèm
  media: {
    images: [{
      url: String,
      caption: String,
      uploadedAt: { type: Date, default: Date.now }
    }],
    videos: [{
      url: String,
      thumbnail: String,
      caption: String,
      uploadedAt: { type: Date, default: Date.now }
    }]
  },
  
  // Thông tin trải nghiệm
  experienceDetails: {
    visitDate: Date,
    groupSize: Number,
    weather: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor']
    },
    highlights: [String],
    improvements: [String]
  },
  
  // Trạng thái review
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'hidden'],
    default: 'pending'
  },
  
  // Thông tin verification
  verified: {
    type: Boolean,
    default: false
  },
  verifiedPurchase: {
    type: Boolean,
    default: true // True vì phải có booking mới review được
  },
  
  // Response từ business/admin
  response: {
    comment: String,
    respondedAt: Date,
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  
  // Helpful votes
  helpfulVotes: {
    helpful: { type: Number, default: 0 },
    notHelpful: { type: Number, default: 0 },
    voters: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      vote: {
        type: String,
        enum: ['helpful', 'not-helpful']
      },
      votedAt: { type: Date, default: Date.now }
    }]
  },
  
  // Flags và reports
  flags: [{
    reason: {
      type: String,
      enum: ['inappropriate', 'fake', 'spam', 'offensive', 'other']
    },
    description: String,
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    flaggedAt: { type: Date, default: Date.now }
  }],
  
  // Moderation
  moderation: {
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reviewedAt: Date,
    moderationNotes: String,
    autoModerated: { type: Boolean, default: false }
  },
  
  // Language và location
  language: {
    type: String,
    default: 'en',
    enum: ['vi', 'en', 'fr', 'de', 'ja', 'ko', 'zh']
  },
  
  // Metadata
  metadata: {
    ipAddress: String,
    userAgent: String,
    deviceType: String,
    source: {
      type: String,
      enum: ['web', 'mobile-app', 'email-survey'],
      default: 'web'
    }
  }

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for helpfulness ratio
reviewSchema.virtual('helpfulnessRatio').get(function() {
  const total = this.helpfulVotes.helpful + this.helpfulVotes.notHelpful;
  if (total === 0) return 0;
  return (this.helpfulVotes.helpful / total * 100).toFixed(1);
});

// Virtual for average criteria rating
reviewSchema.virtual('averageCriteriaRating').get(function() {
  const criteria = this.rating.criteria;
  const values = Object.values(criteria).filter(v => v > 0);
  if (values.length === 0) return 0;
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
});

// Virtual for review age
reviewSchema.virtual('reviewAge').get(function() {
  const diffTime = Math.abs(new Date() - this.createdAt);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 1) return '1 ngày trước';
  if (diffDays < 7) return `${diffDays} ngày trước`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} tuần trước`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} tháng trước`;
  return `${Math.floor(diffDays / 365)} năm trước`;
});

// Indexes
reviewSchema.index({ packageId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });
reviewSchema.index({ 'rating.overall': -1 });
reviewSchema.index({ status: 1, verified: 1 });

// Compound index for filtering
reviewSchema.index({ 
  packageId: 1, 
  status: 1, 
  'rating.overall': -1, 
  createdAt: -1 
});

// Text index for search (using default language)
reviewSchema.index({
  title: 'text',
  comment: 'text'
}, {
  default_language: 'none'
});

// Unique constraint - one review per booking
reviewSchema.index({ bookingId: 1 }, { unique: true });

// Static method để lấy reviews theo package
reviewSchema.statics.findByPackage = function(packageId, options = {}) {
  const {
    status = 'approved',
    limit = 20,
    page = 1,
    sortBy = 'createdAt',
    sortOrder = -1,
    minRating = 1,
    maxRating = 5
  } = options;
  
  const query = {
    packageId,
    status,
    'rating.overall': { $gte: minRating, $lte: maxRating }
  };
  
  return this.find(query)
    .populate('userId', 'firstName lastName avatar')
    .sort({ [sortBy]: sortOrder })
    .skip((page - 1) * limit)
    .limit(limit);
};

// Static method để lấy thống kê reviews
reviewSchema.statics.getReviewStats = function(packageId) {
  return this.aggregate([
    { 
      $match: { 
        packageId: new mongoose.Types.ObjectId(packageId),
        status: 'approved'
      } 
    },
    {
      $group: {
        _id: null,
        totalReviews: { $sum: 1 },
        averageRating: { $avg: '$rating.overall' },
        ratingDistribution: {
          $push: '$rating.overall'
        },
        totalHelpfulVotes: { $sum: '$helpfulVotes.helpful' }
      }
    },
    {
      $addFields: {
        ratingCounts: {
          5: { $size: { $filter: { input: '$ratingDistribution', cond: { $eq: ['$$this', 5] } } } },
          4: { $size: { $filter: { input: '$ratingDistribution', cond: { $eq: ['$$this', 4] } } } },
          3: { $size: { $filter: { input: '$ratingDistribution', cond: { $eq: ['$$this', 3] } } } },
          2: { $size: { $filter: { input: '$ratingDistribution', cond: { $eq: ['$$this', 2] } } } },
          1: { $size: { $filter: { input: '$ratingDistribution', cond: { $eq: ['$$this', 1] } } } }
        }
      }
    }
  ]);
};

// Instance method để vote helpful
reviewSchema.methods.voteHelpful = function(userId, vote) {
  // Remove existing vote from this user
  this.helpfulVotes.voters = this.helpfulVotes.voters.filter(
    v => !v.userId.equals(userId)
  );
  
  // Add new vote
  this.helpfulVotes.voters.push({
    userId,
    vote,
    votedAt: new Date()
  });
  
  // Recalculate vote counts
  const helpfulCount = this.helpfulVotes.voters.filter(v => v.vote === 'helpful').length;
  const notHelpfulCount = this.helpfulVotes.voters.filter(v => v.vote === 'not-helpful').length;
  
  this.helpfulVotes.helpful = helpfulCount;
  this.helpfulVotes.notHelpful = notHelpfulCount;
  
  return this.save();
};

// Instance method để flag review
reviewSchema.methods.flagReview = function(userId, reason, description = '') {
  this.flags.push({
    reason,
    description,
    flaggedBy: userId,
    flaggedAt: new Date()
  });
  
  // Auto-hide if too many flags
  if (this.flags.length >= 3) {
    this.status = 'hidden';
  }
  
  return this.save();
};

// Instance method để respond to review
reviewSchema.methods.respondToReview = function(comment, respondedBy) {
  this.response = {
    comment,
    respondedAt: new Date(),
    respondedBy
  };
  
  return this.save();
};

export default mongoose.model('Review', reviewSchema);