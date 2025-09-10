// utils/jwt.js - JWT token utilities
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// Generate JWT token
export const generateToken = (payload, expiresIn = process.env.JWT_EXPIRE || '7d') => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn,
    issuer: 'coral-farm-api',
    audience: 'coral-farm-users'
  });
};

// Verify JWT token
export const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('Token đã hết hạn');
    }
    if (error.name === 'JsonWebTokenError') {
      throw new Error('Token không hợp lệ');
    }
    throw new Error('Lỗi xác thực token');
  }
};

// Generate refresh token
export const generateRefreshToken = () => {
  return crypto.randomBytes(64).toString('hex');
};

// Generate access token for user
export const generateAccessToken = (user) => {
  const payload = {
    id: user._id,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified
  };
  
  return generateToken(payload, '15m'); // Short-lived access token
};

// Generate tokens pair
export const generateTokenPair = (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken();
  
  return {
    accessToken,
    refreshToken,
    expiresIn: 900 // 15 minutes in seconds
  };
};

// Extract token from request
export const extractTokenFromRequest = (req) => {
  let token = null;
  
  // Check Authorization header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.substring(7);
  }
  
  // Check cookies (for web app)
  else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  
  // Check query parameter (for email links)
  else if (req.query.token) {
    token = req.query.token;
  }
  
  return token;
};

// Create secure cookie options
export const getCookieOptions = (isProduction = false) => {
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  
  return {
    expires,
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    path: '/'
  };
};

// Generate email verification token
export const generateEmailVerificationToken = (userId, email) => {
  const payload = {
    userId,
    email,
    type: 'email-verification',
    timestamp: Date.now()
  };
  
  return generateToken(payload, '24h');
};

// Generate password reset token
export const generatePasswordResetToken = (userId, email) => {
  const payload = {
    userId,
    email,
    type: 'password-reset',
    timestamp: Date.now()
  };
  
  return generateToken(payload, '10m'); // Short-lived for security
};

// Verify special tokens (email verification, password reset)
export const verifySpecialToken = (token, expectedType) => {
  try {
    const decoded = verifyToken(token);
    
    if (decoded.type !== expectedType) {
      throw new Error('Loại token không đúng');
    }
    
    // Check if token is too old (additional security check)
    const tokenAge = Date.now() - decoded.timestamp;
    const maxAge = expectedType === 'password-reset' ? 10 * 60 * 1000 : 24 * 60 * 60 * 1000;
    
    if (tokenAge > maxAge) {
      throw new Error('Token đã hết hạn');
    }
    
    return decoded;
  } catch (error) {
    throw error;
  }
};

// Generate API key
export const generateApiKey = (prefix = 'cf') => {
  const randomBytes = crypto.randomBytes(32);
  const timestamp = Date.now().toString(36);
  const random = randomBytes.toString('hex');
  
  return `${prefix}_${timestamp}_${random}`;
};

// Token blacklist (for logout functionality)
class TokenBlacklist {
  constructor() {
    this.blacklist = new Set();
    this.cleanupInterval = setInterval(() => this.cleanup(), 60 * 60 * 1000); // Cleanup every hour
  }
  
  add(token, expiresAt) {
    this.blacklist.add(JSON.stringify({ token, expiresAt }));
  }
  
  isBlacklisted(token) {
    for (const item of this.blacklist) {
      const { token: blacklistedToken, expiresAt } = JSON.parse(item);
      if (blacklistedToken === token) {
        // Check if token has expired
        if (new Date() > new Date(expiresAt)) {
          this.blacklist.delete(item);
          return false;
        }
        return true;
      }
    }
    return false;
  }
  
  cleanup() {
    const now = new Date();
    for (const item of this.blacklist) {
      const { expiresAt } = JSON.parse(item);
      if (now > new Date(expiresAt)) {
        this.blacklist.delete(item);
      }
    }
  }
}

export const tokenBlacklist = new TokenBlacklist();

// Middleware to check blacklisted tokens
export const checkBlacklist = (req, res, next) => {
  const token = extractTokenFromRequest(req);
  
  if (token && tokenBlacklist.isBlacklisted(token)) {
    return res.status(401).json({
      success: false,
      message: 'Token đã bị vô hiệu hóa'
    });
  }
  
  next();
};