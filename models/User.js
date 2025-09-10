// models/User.js - User schema định nghĩa cấu trúc người dùng
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  // Thông tin cơ bản
  firstName: {
    type: String,
    required: [true, 'Vui lòng nhập họ'],
    trim: true,
    maxlength: [50, 'Họ không được vượt quá 50 ký tự']
  },
  lastName: {
    type: String,
    required: [true, 'Vui lòng nhập tên'],
    trim: true,
    maxlength: [50, 'Tên không được vượt quá 50 ký tự']
  },
  email: {
    type: String,
    required: [true, 'Vui lòng nhập email'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Vui lòng nhập email hợp lệ'
    ]
  },
  phone: {
    type: String,
    required: [true, 'Vui lòng nhập số điện thoại'],
    match: [/^[0-9]{10,11}$/, 'Số điện thoại không hợp lệ']
  },
  password: {
    type: String,
    required: [true, 'Vui lòng nhập mật khẩu'],
    minlength: [6, 'Mật khẩu phải có ít nhất 6 ký tự'],
    select: false // Không trả về password khi query
  },
  
  // Thông tin địa chỉ
  address: {
    street: { type: String, trim: true },
    city: { type: String, trim: true },
    province: { type: String, trim: true },
    country: { type: String, default: 'Vietnam', trim: true },
    zipCode: { type: String, trim: true }
  },

  // Vai trò và quyền
  role: {
    type: String,
    enum: ['customer', 'business', 'admin'],
    default: 'customer'
  },
  
  // Trạng thái tài khoản
  isActive: {
    type: Boolean,
    default: true
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  
  // Avatar
  avatar: {
    type: String,
    default: null
  },
  
  // Thông tin bổ sung cho khách hàng
  dateOfBirth: {
    type: Date
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other']
  },
  
  // Sở thích và quan tâm
  interests: [{
    type: String,
    enum: ['marine-conservation', 'diving', 'photography', 'education', 'research', 'tourism']
  }],
  
  // Thống kê hoạt động
  totalBookings: {
    type: Number,
    default: 0
  },
  totalSpent: {
    type: Number,
    default: 0
  },
  loyaltyPoints: {
    type: Number,
    default: 0
  },
  
  // Thông tin xác thực
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  passwordResetToken: String,
  passwordResetExpires: Date,
  
  // Thông tin đăng nhập
  lastLogin: {
    type: Date,
    default: Date.now
  },
  loginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date,
  
  // Preferences
  preferences: {
    newsletter: { type: Boolean, default: true },
    smsNotifications: { type: Boolean, default: false },
    emailNotifications: { type: Boolean, default: true },
    language: { type: String, default: 'vi', enum: ['vi', 'en'] },
    currency: { type: String, default: 'VND', enum: ['VND', 'USD'] }
  },

  // Social links (optional)
  socialLinks: {
    facebook: String,
    instagram: String,
    website: String
  }

}, {
  timestamps: true, // Tự động thêm createdAt và updatedAt
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual cho trạng thái khóa tài khoản
userSchema.virtual('isLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Indexes for performance
userSchema.index({ phone: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });

// Pre-save middleware để hash password
userSchema.pre('save', async function(next) {
  // Chỉ hash password nếu nó được modified
  if (!this.isModified('password')) return next();
  
  try {
    // Hash password với cost 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Instance method để so sánh password
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Instance method để tăng số lần đăng nhập thất bại
userSchema.methods.incLoginAttempts = function() {
  // Nếu có lockUntil và đã hết hạn khóa
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $unset: { lockUntil: 1 },
      $set: { loginAttempts: 1 }
    });
  }
  
  const updates = { $inc: { loginAttempts: 1 } };
  
  // Nếu đạt tối đa 5 lần thất bại và chưa bị khóa, khóa tài khoản
  if (this.loginAttempts + 1 >= 5 && !this.isLocked) {
    updates.$set = { lockUntil: Date.now() + 2 * 60 * 60 * 1000 }; // Khóa 2 tiếng
  }
  
  return this.updateOne(updates);
};

// Instance method để reset login attempts khi đăng nhập thành công
userSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $unset: { loginAttempts: 1, lockUntil: 1 },
    $set: { lastLogin: Date.now() }
  });
};

// Static method để tìm user theo email hoặc phone
userSchema.statics.findByEmailOrPhone = function(identifier) {
  return this.findOne({
    $or: [
      { email: identifier },
      { phone: identifier }
    ]
  });
};

// Static method để lấy thống kê user
userSchema.statics.getStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        activeUsers: { 
          $sum: { $cond: ['$isActive', 1, 0] } 
        },
        customerCount: { 
          $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } 
        },
        businessCount: { 
          $sum: { $cond: [{ $eq: ['$role', 'business'] }, 1, 0] } 
        }
      }
    }
  ]);
};

export default mongoose.model('User', userSchema);