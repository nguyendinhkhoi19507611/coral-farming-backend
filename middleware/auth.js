// middleware/auth.js - Authentication và authorization middleware
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Business from '../models/Business.js';

// Protect routes - Require authentication
export const protect = async (req, res, next) => {
  try {
    let token;

    // Get token from header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Make sure token exists
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Không có quyền truy cập, vui lòng đăng nhập'
      });
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      // Get user from token
      const user = await User.findById(decoded.id).select('+password');
      
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Không tìm thấy người dùng với token này'
        });
      }

      // Check if user is active
      if (!user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'Tài khoản đã bị vô hiệu hóa'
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

      // Add user to request
      req.user = user;
      next();
      
    } catch (error) {
      console.error('Token verification error:', error);
      return res.status(401).json({
        success: false,
        message: 'Token không hợp lệ'
      });
    }
    
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi xác thực'
    });
  }
};

// Grant access to specific roles
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập để truy cập'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Vai trò ${req.user.role} không được phép truy cập`
      });
    }

    next();
  };
};

// Optional authentication - không bắt buộc đăng nhập
export const optionalAuth = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id);
        
        if (user && user.isActive && !user.isLocked) {
          req.user = user;
        }
      } catch (error) {
        // Token invalid, continue without user
        console.log('Invalid token in optional auth:', error.message);
      }
    }

    next();
  } catch (error) {
    console.error('Optional auth error:', error);
    next(); // Continue even if there's an error
  }
};

// Business authentication - check if user has business profile
export const requireBusiness = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Vui lòng đăng nhập'
      });
    }

    if (req.user.role !== 'business' && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Chỉ doanh nghiệp mới có thể truy cập'
      });
    }

    // Get business profile if user is business
    if (req.user.role === 'business') {
      const business = await Business.findOne({ userId: req.user._id });
      
      if (!business) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy thông tin doanh nghiệp'
        });
      }

      if (business.status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'Doanh nghiệp chưa được duyệt',
          businessStatus: business.status
        });
      }

      req.business = business;
    }

    next();
  } catch (error) {
    console.error('Business auth error:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi xác thực doanh nghiệp'
    });
  }
};

// Check if user owns the resource
export const checkOwnership = (model, paramName = 'id') => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[paramName];
      const Model = model;
      
      const resource = await Model.findById(resourceId);
      
      if (!resource) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tài nguyên'
        });
      }

      // Admin can access everything
      if (req.user.role === 'admin') {
        req.resource = resource;
        return next();
      }

      // Check ownership
      const userId = req.user._id;
      let isOwner = false;

      // Different ownership checks based on model
      if (resource.userId && resource.userId.equals(userId)) {
        isOwner = true;
      } else if (resource.createdBy && resource.createdBy.equals(userId)) {
        isOwner = true;
      } else if (resource.businessId && req.business && resource.businessId.equals(req.business._id)) {
        isOwner = true;
      }

      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'Không có quyền truy cập tài nguyên này'
        });
      }

      req.resource = resource;
      next();
      
    } catch (error) {
      console.error('Ownership check error:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi kiểm tra quyền sở hữu'
      });
    }
  };
};

// Rate limiting per user
export const userRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const requests = new Map();

  return (req, res, next) => {
    if (!req.user) return next();

    const userId = req.user._id.toString();
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get user's requests
    let userRequests = requests.get(userId) || [];
    
    // Filter requests within window
    userRequests = userRequests.filter(time => time > windowStart);

    if (userRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        message: 'Quá nhiều yêu cầu, vui lòng thử lại sau',
        retryAfter: Math.ceil((userRequests[0] + windowMs - now) / 1000)
      });
    }

    // Add current request
    userRequests.push(now);
    requests.set(userId, userRequests);

    // Clean up old entries periodically
    if (Math.random() < 0.01) { // 1% chance to clean up
      for (const [key, value] of requests.entries()) {
        const filtered = value.filter(time => time > windowStart);
        if (filtered.length === 0) {
          requests.delete(key);
        } else {
          requests.set(key, filtered);
        }
      }
    }

    next();
  };
};

// Check email verification
export const requireEmailVerification = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập'
    });
  }

  if (!req.user.isEmailVerified) {
    return res.status(403).json({
      success: false,
      message: 'Vui lòng xác thực email trước khi sử dụng chức năng này',
      requiresEmailVerification: true
    });
  }

  next();
};

// API key authentication (for webhooks, etc.)
export const requireApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  
  if (!apiKey) {
    return res.status(401).json({
      success: false,
      message: 'API key is required'
    });
  }

  // In production, store API keys in database
  const validApiKeys = process.env.API_KEYS ? process.env.API_KEYS.split(',') : [];
  
  if (!validApiKeys.includes(apiKey)) {
    return res.status(401).json({
      success: false,
      message: 'Invalid API key'
    });
  }

  next();
};