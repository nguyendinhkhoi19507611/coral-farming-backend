// controllers/paymentController.js - Payment processing controller
import { validationResult } from 'express-validator';
import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { paymentService } from '../utils/payment.js';
import { emailService } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

// Create payment
export const createPayment = async (req, res, next) => {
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

    const { bookingId, paymentMethod, returnUrl } = req.body;

    // Get booking details
    const booking = await Booking.findById(bookingId).populate('packageId', 'name');
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy booking'
      });
    }

    // Check if user owns this booking
    if (!booking.userId.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền thanh toán booking này'
      });
    }

    // Check if booking can be paid
    if (!['pending', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Booking không thể thanh toán ở trạng thái hiện tại'
      });
    }

    // Check if payment already exists and is not failed/expired
    const existingPayment = await Payment.findOne({ 
      bookingId,
      status: { $nin: ['failed', 'cancelled'] }
    });

    if (existingPayment) {
      return res.status(400).json({
        success: false,
        message: 'Đã tồn tại giao dịch thanh toán cho booking này'
      });
    }

    // Calculate fees
    const fees = paymentService.calculateFees(booking.pricing.totalAmount, paymentMethod);

    // Create payment record
    const transactionId = `CF${Date.now()}${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    
    const paymentData = {
      transactionId,
      bookingId,
      userId: req.user._id,
      amount: booking.pricing.totalAmount,
      currency: booking.pricing.currency,
      paymentMethod: {
        type: paymentMethod,
        provider: paymentMethod === 'momo' ? 'MoMo' : paymentMethod
      },
      fees,
      description: `Thanh toán gói ${booking.packageId.name}`,
      orderInfo: `Coral Farm - Booking ${booking.bookingNumber}`,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    };

    const payment = await Payment.create(paymentData);

    // Create payment with gateway
    try {
      const paymentResult = await paymentService.createPayment({
        ...paymentData,
        ...booking.toObject(),
        packageName: booking.packageId.name,
        contactInfo: booking.contactInfo
      }, paymentMethod);

      if (!paymentResult.success) {
        await payment.updateStatus('failed', {
          responseCode: 'GATEWAY_ERROR',
          responseMessage: paymentResult.message
        });

        return res.status(400).json({
          success: false,
          message: paymentResult.message || 'Tạo thanh toán thất bại'
        });
      }

      // Update payment status
      await payment.updateStatus('processing');

      // Update booking payment info
      booking.payment.transactionId = transactionId;
      booking.payment.status = 'processing';
      await booking.save();

      res.status(201).json({
        success: true,
        message: 'Tạo thanh toán thành công',
        data: {
          payment: {
            transactionId: payment.transactionId,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            method: payment.paymentMethod.type
          },
          paymentUrl: paymentResult.payUrl,
          qrCode: paymentResult.qrCodeUrl,
          deeplink: paymentResult.deeplink
        }
      });

    } catch (gatewayError) {
      console.error('Payment gateway error:', gatewayError);
      
      await payment.updateStatus('failed', {
        responseCode: 'GATEWAY_ERROR',
        responseMessage: gatewayError.message
      });

      return res.status(500).json({
        success: false,
        message: 'Lỗi kết nối cổng thanh toán'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Get payment by ID
export const getPaymentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const payment = await Payment.findById(id)
      .populate('bookingId', 'bookingNumber packageId contactInfo')
      .populate('userId', 'firstName lastName email');

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giao dịch'
      });
    }

    // Check ownership (user can only see their own payments, admin can see all)
    if (!payment.userId.equals(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xem giao dịch này'
      });
    }

    res.status(200).json({
      success: true,
      data: { payment }
    });

  } catch (error) {
    next(error);
  }
};

// Get user's payments
export const getUserPayments = async (req, res, next) => {
  try {
    const {
      status,
      page = 1,
      limit = 10
    } = req.query;

    // Build query
    const query = { userId: req.user._id };
    if (status) query.status = status;

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [payments, total] = await Promise.all([
      Payment.find(query)
        .populate('bookingId', 'bookingNumber packageId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Payment.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        payments,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get all payments (Admin only)
export const getAllPayments = async (req, res, next) => {
  try {
    const {
      status,
      method,
      startDate,
      endDate,
      page = 1,
      limit = 20
    } = req.query;

    // Build query
    const query = {};
    if (status) query.status = status;
    if (method) query['paymentMethod.type'] = method;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [payments, total] = await Promise.all([
      Payment.find(query)
        .populate('userId', 'firstName lastName email')
        .populate('bookingId', 'bookingNumber packageId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Payment.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        payments,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Process webhook from payment gateway
export const processWebhook = async (req, res, next) => {
  try {
    const webhookData = req.body;
    const paymentMethod = req.headers['x-payment-method'] || 'momo';

    console.log('Received webhook:', JSON.stringify(webhookData, null, 2));

    // Verify webhook signature
    const verificationResult = await paymentService.verifyPaymentCallback(paymentMethod, webhookData);
    
    if (!verificationResult.isValid) {
      console.error('Invalid webhook signature:', verificationResult.error);
      return res.status(400).json({
        success: false,
        message: 'Invalid webhook signature'
      });
    }

    const { orderId, transId, amount, resultCode, message, isSuccess } = verificationResult.data;

    // Find payment
    const payment = await Payment.findOne({ transactionId: orderId });
    if (!payment) {
      console.error('Payment not found:', orderId);
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    // Update payment status
    const gatewayResponse = {
      responseCode: resultCode.toString(),
      responseMessage: message,
      transactionNo: transId,
      paymentTime: new Date(),
      rawResponse: webhookData
    };

    if (isSuccess) {
      await payment.updateStatus('completed', gatewayResponse);
      
      // Update booking status
      const booking = await Booking.findById(payment.bookingId);
      if (booking) {
        booking.payment.status = 'completed';
        booking.payment.paidAt = new Date();
        booking.payment.transactionId = transId;
        booking.status = 'paid';
        await booking.save();

        // Send confirmation email
        try {
          const user = await User.findById(payment.userId);
          await emailService.sendPaymentSuccess(payment, user.email);
        } catch (emailError) {
          console.error('Payment success email error:', emailError);
        }
      }
    } else {
      await payment.updateStatus('failed', gatewayResponse);
      
      // Update booking status
      const booking = await Booking.findById(payment.bookingId);
      if (booking) {
        booking.payment.status = 'failed';
        await booking.save();
      }
    }

    res.status(200).json({
      success: true,
      message: 'Webhook processed successfully'
    });

  } catch (error) {
    console.error('Webhook processing error:', error);
    next(error);
  }
};

// Verify payment status
export const verifyPayment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giao dịch'
      });
    }

    // Check ownership
    if (!payment.userId.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xác thực giao dịch này'
      });
    }

    // Query payment status from gateway
    try {
      const queryResult = await paymentService.momoService.queryTransactionStatus(payment.transactionId);
      
      if (queryResult.success) {
        const { resultCode, message, transId } = queryResult.data;
        
        if (resultCode === 0 && payment.status !== 'completed') {
          // Payment was successful, update status
          await payment.updateStatus('completed', {
            responseCode: resultCode.toString(),
            responseMessage: message,
            transactionNo: transId,
            paymentTime: new Date()
          });

          // Update booking
          const booking = await Booking.findById(payment.bookingId);
          if (booking) {
            booking.payment.status = 'completed';
            booking.payment.paidAt = new Date();
            booking.payment.transactionId = transId;
            booking.status = 'paid';
            await booking.save();
          }
        }
      }

      res.status(200).json({
        success: true,
        message: 'Xác thực thanh toán thành công',
        data: {
          payment: {
            transactionId: payment.transactionId,
            status: payment.status,
            amount: payment.amount,
            completedAt: payment.completedAt
          }
        }
      });

    } catch (queryError) {
      console.error('Payment verification error:', queryError);
      res.status(500).json({
        success: false,
        message: 'Không thể xác thực trạng thái thanh toán'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Process refund (Admin only)
export const processRefund = async (req, res, next) => {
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

    const { id } = req.params;
    const { amount, reason } = req.body;

    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy giao dịch'
      });
    }

    if (payment.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể hoàn tiền giao dịch thành công'
      });
    }

    if (amount > (payment.amount - payment.refund.refundAmount)) {
      return res.status(400).json({
        success: false,
        message: 'Số tiền hoàn trả vượt quá số tiền có thể hoàn'
      });
    }

    try {
      // Process refund through payment service
      const refundResult = await paymentService.processRefund(payment, amount, reason);

      if (refundResult.success) {
        // Update payment record
        await payment.processRefund(amount, reason, req.user._id);

        // Update booking if fully refunded
        if (payment.refund.refundAmount === payment.amount) {
          const booking = await Booking.findById(payment.bookingId);
          if (booking) {
            booking.payment.status = 'refunded';
            booking.status = 'refunded';
            await booking.save();
          }
        }

        res.status(200).json({
          success: true,
          message: 'Xử lý hoàn tiền thành công',
          data: {
            refundAmount: amount,
            totalRefunded: payment.refund.refundAmount,
            refundId: refundResult.refundId
          }
        });
      } else {
        res.status(400).json({
          success: false,
          message: refundResult.message || 'Xử lý hoàn tiền thất bại'
        });
      }

    } catch (refundError) {
      console.error('Refund processing error:', refundError);
      res.status(500).json({
        success: false,
        message: 'Lỗi xử lý hoàn tiền'
      });
    }

  } catch (error) {
    next(error);
  }
};

// Get payment statistics (Admin only)
export const getPaymentStats = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    // Build date filter
    let dateFilter = {};
    if (startDate || endDate) {
      dateFilter.completedAt = {};
      if (startDate) dateFilter.completedAt.$gte = new Date(startDate);
      if (endDate) dateFilter.completedAt.$lte = new Date(endDate);
    }

    const [
      methodStats,
      statusStats,
      revenueStats,
      trendsStats
    ] = await Promise.all([
      // Payment method statistics
      Payment.getPaymentStats(startDate ? new Date(startDate) : null, endDate ? new Date(endDate) : null),
      
      // Status distribution
      Payment.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalAmount: { $sum: '$amount' }
          }
        }
      ]),
      
      // Revenue overview
      Payment.aggregate([
        { $match: { ...dateFilter, status: 'completed' } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$amount' },
            totalFees: { $sum: '$fees.totalFees' },
            netRevenue: { $sum: '$netAmount' },
            totalTransactions: { $sum: 1 },
            avgTransactionValue: { $avg: '$amount' }
          }
        }
      ]),
      
      // Daily trends
      Payment.aggregate([
        { $match: { ...dateFilter, status: 'completed' } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$completedAt'
              }
            },
            revenue: { $sum: '$amount' },
            transactions: { $sum: 1 },
            fees: { $sum: '$fees.totalFees' }
          }
        },
        { $sort: { '_id': 1 } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        methodStats,
        statusStats,
        revenueStats: revenueStats[0] || {
          totalRevenue: 0,
          totalFees: 0,
          netRevenue: 0,
          totalTransactions: 0,
          avgTransactionValue: 0
        },
        trendsStats
      }
    });

  } catch (error) {
    next(error);
  }
};