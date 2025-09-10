// controllers/authController.js - Authentication controller
import { validationResult } from 'express-validator';
import crypto from 'crypto';
import User from '../models/User.js';
import { createError } from '../middleware/errorHandler.js';
import { 
  generateTokenPair, 
  generateEmailVerificationToken,
  generatePasswordResetToken,
  verifySpecialToken,
  getCookieOptions,
  tokenBlacklist
} from '../utils/jwt.js';
import { emailService } from '../utils/email.js';

// Register new user
export const register = async (req, res, next) => {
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

    const { firstName, lastName, email, phone, password, role = 'customer' } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { phone }]
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: existingUser.email === email ? 'Email đã được sử dụng' : 'Số điện thoại đã được sử dụng'
      });
    }

    // Create user
    const user = await User.create({
      firstName,
      lastName,
      email,
      phone,
      password,
      role: role === 'admin' ? 'customer' : role // Prevent direct admin creation
    });

    // Generate tokens
    const tokens = generateTokenPair(user);
    
    // Generate email verification token
    const verificationToken = generateEmailVerificationToken(user._id, user.email);

    // Send welcome email
    try {
      await emailService.sendWelcomeEmail(user);
      await emailService.sendEmailVerification(user, verificationToken);
    } catch (emailError) {
      console.error('Email sending error:', emailError);
      // Don't fail registration if email fails
    }

    // Set cookie
    const cookieOptions = getCookieOptions(process.env.NODE_ENV === 'production');
    res.cookie('token', tokens.accessToken, cookieOptions);

    // Remove password from response
    user.password = undefined;

    res.status(201).json({
      success: true,
      message: 'Đăng ký thành công',
      data: {
        user,
        tokens,
        emailVerificationSent: true
      }
    });

  } catch (error) {
    next(error);
  }
};

// Login user
export const login = async (req, res, next) => {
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

    const { identifier, password, rememberMe = false } = req.body;

    // Find user by email or phone (including password field)
    const user = await User.findByEmailOrPhone(identifier).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Thông tin đăng nhập không chính xác'
      });
    }

    // Check if account is locked
    if (user.isLocked) {
      return res.status(423).json({
        success: false,
        message: 'Tài khoản bị khóa do đăng nhập sai quá nhiều lần',
        lockUntil: user.lockUntil
      });
    }

    // Check if account is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản đã bị vô hiệu hóa'
      });
    }

    // Check password
    const isPasswordValid = await user.matchPassword(password);

    if (!isPasswordValid) {
      // Increment login attempts
      await user.incLoginAttempts();
      
      return res.status(401).json({
        success: false,
        message: 'Thông tin đăng nhập không chính xác'
      });
    }

    // Reset login attempts on successful login
    await user.resetLoginAttempts();

    // Generate tokens
    const tokenExpiry = rememberMe ? '30d' : '7d';
    const tokens = generateTokenPair(user);

    // Set cookie
    const cookieOptions = getCookieOptions(process.env.NODE_ENV === 'production');
    if (rememberMe) {
      cookieOptions.expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    }
    res.cookie('token', tokens.accessToken, cookieOptions);

    // Remove password from response
    user.password = undefined;

    res.status(200).json({
      success: true,
      message: 'Đăng nhập thành công',
      data: {
        user,
        tokens
      }
    });

  } catch (error) {
    next(error);
  }
};

// Logout user
export const logout = async (req, res, next) => {
  try {
    // Add token to blacklist
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      // Calculate token expiry (assuming 15 minutes for access token)
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      tokenBlacklist.add(token, expiresAt);
    }

    // Clear cookie
    res.clearCookie('token');

    res.status(200).json({
      success: true,
      message: 'Đăng xuất thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Get current user
export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    res.status(200).json({
      success: true,
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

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

    const allowedFields = ['firstName', 'lastName', 'phone', 'dateOfBirth', 'gender', 'address', 'interests'];
    const updates = {};

    // Only include allowed fields
    Object.keys(req.body).forEach(key => {
      if (allowedFields.includes(key)) {
        updates[key] = req.body[key];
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
      req.user.id,
      updates,
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Cập nhật hồ sơ thành công',
      data: { user }
    });

  } catch (error) {
    next(error);
  }
};

// Change password
export const changePassword = async (req, res, next) => {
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

    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    const isCurrentPasswordValid = await user.matchPassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu hiện tại không chính xác'
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Đổi mật khẩu thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Forgot password
export const forgotPassword = async (req, res, next) => {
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

    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      // Don't reveal whether email exists or not
      return res.status(200).json({
        success: true,
        message: 'Nếu email tồn tại trong hệ thống, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu'
      });
    }

    // Generate reset token
    const resetToken = generatePasswordResetToken(user._id, user.email);

    // Save reset token to user
    user.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
    await user.save({ validateBeforeSave: false });

    try {
      // Send reset email
      await emailService.sendPasswordReset(user, resetToken);

      res.status(200).json({
        success: true,
        message: 'Email đặt lại mật khẩu đã được gửi'
      });

    } catch (emailError) {
      console.error('Password reset email error:', emailError);
      
      // Clear reset token if email fails
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save({ validateBeforeSave: false });

      return res.status(500).json({
        success: false,
        message: 'Không thể gửi email đặt lại mật khẩu'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Reset password
export const resetPassword = async (req, res, next) => {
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

    const { token } = req.params;
    const { password } = req.body;

    try {
      // Verify token
      const decoded = verifySpecialToken(token, 'password-reset');
      
      // Get user with reset token
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
      const user = await User.findOne({
        _id: decoded.userId,
        passwordResetToken: hashedToken,
        passwordResetExpires: { $gt: Date.now() }
      });

      if (!user) {
        return res.status(400).json({
          success: false,
          message: 'Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn'
        });
      }

      // Set new password
      user.password = password;
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save();

      res.status(200).json({
        success: true,
        message: 'Đặt lại mật khẩu thành công'
      });

    } catch (tokenError) {
      return res.status(400).json({
        success: false,
        message: 'Token đặt lại mật khẩu không hợp lệ'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Verify email
export const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.params;

    try {
      // Verify token
      const decoded = verifySpecialToken(token, 'email-verification');
      
      // Find and update user
      const user = await User.findByIdAndUpdate(
        decoded.userId,
        { 
          isEmailVerified: true,
          emailVerificationToken: undefined,
          emailVerificationExpires: undefined
        },
        { new: true }
      );

      if (!user) {
        return res.status(400).json({
          success: false,
          message: 'Người dùng không tồn tại'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Xác thực email thành công'
      });

    } catch (tokenError) {
      return res.status(400).json({
        success: false,
        message: 'Token xác thực email không hợp lệ hoặc đã hết hạn'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Resend verification email
export const resendVerificationEmail = async (req, res, next) => {
  try {
    const user = req.user;

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email đã được xác thực'
      });
    }

    // Generate new verification token
    const verificationToken = generateEmailVerificationToken(user._id, user.email);

    try {
      // Send verification email
      await emailService.sendEmailVerification(user, verificationToken);

      res.status(200).json({
        success: true,
        message: 'Email xác thực đã được gửi lại'
      });

    } catch (emailError) {
      console.error('Verification email error:', emailError);
      return res.status(500).json({
        success: false,
        message: 'Không thể gửi email xác thực'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Refresh token
export const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token không được cung cấp'
      });
    }

    // In production, store refresh tokens in database and validate them
    // For now, we'll generate new tokens based on existing user session
    
    // This is a simplified implementation
    // In production, you should store refresh tokens in database with expiration
    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        message: 'Refresh token functionality needs to be implemented with database storage'
      }
    });

  } catch (error) {
    next(error);
  }
};