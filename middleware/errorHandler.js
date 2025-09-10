// middleware/errorHandler.js - Error handling middleware
import mongoose from 'mongoose';

// Custom error class
export class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Create AppError instance
export const createError = (message, statusCode) => {
  return new AppError(message, statusCode);
};

// Handle Mongoose Cast Error
const handleCastErrorDB = (err) => {
  const message = `Giá trị không hợp lệ ${err.value} cho trường ${err.path}`;
  return new AppError(message, 400);
};

// Handle Mongoose Duplicate Key Error
const handleDuplicateFieldsDB = (err) => {
  const field = Object.keys(err.keyValue)[0];
  const value = err.keyValue[field];
  let message = '';

  switch (field) {
    case 'email':
      message = 'Email này đã được sử dụng';
      break;
    case 'phone':
      message = 'Số điện thoại này đã được sử dụng';
      break;
    case 'taxId':
      message = 'Mã số thuế này đã được sử dụng';
      break;
    case 'bookingNumber':
      message = 'Mã đặt chỗ đã tồn tại';
      break;
    default:
      message = `Trường ${field} với giá trị "${value}" đã tồn tại`;
  }

  return new AppError(message, 400);
};

// Handle Mongoose Validation Error
const handleValidationErrorDB = (err) => {
  const errors = Object.values(err.errors).map(el => el.message);
  const message = `Dữ liệu không hợp lệ: ${errors.join('. ')}`;
  return new AppError(message, 400);
};

// Handle JWT Error
const handleJWTError = () =>
  new AppError('Token không hợp lệ, vui lòng đăng nhập lại', 401);

// Handle JWT Expired Error
const handleJWTExpiredError = () =>
  new AppError('Token đã hết hạn, vui lòng đăng nhập lại', 401);

// Send error in development
const sendErrorDev = (err, req, res) => {
  // API
  if (req.originalUrl.startsWith('/api')) {
    return res.status(err.statusCode).json({
      success: false,
      error: err,
      message: err.message,
      stack: err.stack,
      details: {
        statusCode: err.statusCode,
        status: err.status,
        isOperational: err.isOperational
      }
    });
  }

  // Rendered website
  console.error('ERROR 💥', err);
  return res.status(err.statusCode).json({
    success: false,
    message: 'Đã xảy ra lỗi!',
    error: err.message
  });
};

// Send error in production
const sendErrorProd = (err, req, res) => {
  // API
  if (req.originalUrl.startsWith('/api')) {
    // Operational, trusted error: send message to client
    if (err.isOperational) {
      return res.status(err.statusCode).json({
        success: false,
        message: err.message
      });
    }

    // Programming or other unknown error: don't leak error details
    console.error('ERROR 💥', err);
    return res.status(500).json({
      success: false,
      message: 'Đã xảy ra lỗi hệ thống!'
    });
  }

  // Rendered website
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message
    });
  }

  // Programming or other unknown error
  console.error('ERROR 💥', err);
  return res.status(500).json({
    success: false,
    message: 'Đã xảy ra lỗi hệ thống!'
  });
};

// Main error handling middleware
export const errorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(err, req, res);
  } else {
    let error = { ...err };
    error.message = err.message;

    // Handle specific error types
    if (error.name === 'CastError') error = handleCastErrorDB(error);
    if (error.code === 11000) error = handleDuplicateFieldsDB(error);
    if (error.name === 'ValidationError') error = handleValidationErrorDB(error);
    if (error.name === 'JsonWebTokenError') error = handleJWTError();
    if (error.name === 'TokenExpiredError') error = handleJWTExpiredError();

    sendErrorProd(error, req, res);
  }
};

// Async error wrapper
export const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log('Unhandled Promise Rejection! 💥 Shutting down...');
  console.log(err.name, err.message);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.log('Uncaught Exception! 💥 Shutting down...');
  console.log(err.name, err.message);
  process.exit(1);
});

// Validation error helper
export const validateRequest = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body, { abortEarly: false });
    
    if (error) {
      const errors = error.details.map(detail => detail.message);
      return res.status(400).json({
        success: false,
        message: 'Validation Error',
        errors
      });
    }
    
    next();
  };
};