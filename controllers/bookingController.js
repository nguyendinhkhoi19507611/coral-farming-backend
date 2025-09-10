// controllers/bookingController.js - Booking management controller
import { validationResult } from 'express-validator';
import Booking from '../models/Booking.js';
import Package from '../models/Package.js';
import Payment from '../models/Payment.js';
import { createError } from '../middleware/errorHandler.js';
import { emailService } from '../utils/email.js';
import { paymentService } from '../utils/payment.js';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

// Create new booking
export const createBooking = async (req, res, next) => {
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

    const { packageId, contactInfo, bookingDetails, specialRequests } = req.body;

    // Get package details
    const package_ = await Package.findById(packageId);
    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    if (package_.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Gói dịch vụ không khả dụng'
      });
    }

    // Check availability
    const availabilityCheck = package_.checkAvailability(
      new Date(bookingDetails.scheduledDate),
      bookingDetails.participantCount
    );

    if (!availabilityCheck.available) {
      return res.status(400).json({
        success: false,
        message: availabilityCheck.reason
      });
    }

    // Calculate pricing
    const basePrice = package_.price * bookingDetails.participantCount;
    const taxes = {
      amount: Math.round(basePrice * 0.1), // 10% VAT
      rate: 0.1
    };

    // Create booking
    const bookingData = {
      userId: req.user._id,
      packageId,
      contactInfo,
      bookingDetails: {
        ...bookingDetails,
        scheduledDate: new Date(bookingDetails.scheduledDate),
        specialRequests
      },
      pricing: {
        basePrice,
        discount: { amount: 0, type: 'fixed' },
        taxes,
        totalAmount: basePrice + taxes.amount,
        currency: package_.currency || 'VND'
      },
      payment: {
        method: req.body.paymentMethod || 'momo',
        status: 'pending'
      },
      coralAssignment: {
        farmingArea: package_.location.name,
        coralSpecies: package_.coralDetails.species.map(s => s.name),
        coordinates: package_.location.coordinates,
        expectedCompletionDate: new Date(
          Date.now() + (package_.coralDetails.expectedDuration * 30 * 24 * 60 * 60 * 1000)
        )
      }
    };

    const booking = await Booking.create(bookingData);

    // Populate package info
    await booking.populate('packageId', 'name location images');

    // Send confirmation email
    try {
      await emailService.sendBookingConfirmation({
        ...booking.toObject(),
        packageName: package_.name
      });
    } catch (emailError) {
      console.error('Booking confirmation email error:', emailError);
    }

    // Update package stats
    await package_.updateBookingStats(bookingDetails.participantCount);

    res.status(201).json({
      success: true,
      message: 'Đặt chỗ thành công',
      data: { booking }
    });

  } catch (error) {
    next(error);
  }
};

// Get user's bookings
export const getUserBookings = async (req, res, next) => {
  try {
    const {
      status,
      startDate,
      endDate,
      page = 1,
      limit = 10
    } = req.query;

    // Build query
    const query = { userId: req.user._id };
    
    if (status) query.status = status;
    if (startDate || endDate) {
      query['bookingDetails.scheduledDate'] = {};
      if (startDate) query['bookingDetails.scheduledDate'].$gte = new Date(startDate);
      if (endDate) query['bookingDetails.scheduledDate'].$lte = new Date(endDate);
    }

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [bookings, total] = await Promise.all([
      Booking.find(query)
        .populate('packageId', 'name location images')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Booking.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        bookings,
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

// Get booking by ID
export const getBookingById = async (req, res, next) => {
  try {
    const booking = req.resource; // From checkOwnership middleware

    await booking.populate([
      { path: 'packageId', select: 'name description location images coralDetails' },
      { path: 'userId', select: 'firstName lastName email phone' }
    ]);

    res.status(200).json({
      success: true,
      data: { booking }
    });

  } catch (error) {
    next(error);
  }
};

// Update booking
export const updateBooking = async (req, res, next) => {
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

    const booking = req.resource; // From checkOwnership middleware

    // Only allow updates if booking is pending or confirmed
    if (!['pending', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể cập nhật booking ở trạng thái hiện tại'
      });
    }

    // Update allowed fields
    const allowedUpdates = ['contactInfo', 'bookingDetails', 'specialRequests'];
    const updates = {};

    allowedUpdates.forEach(field => {
      if (req.body[field]) {
        updates[field] = req.body[field];
      }
    });

    // If scheduled date is changed, check availability
    if (updates.bookingDetails?.scheduledDate) {
      const package_ = await Package.findById(booking.packageId);
      const availabilityCheck = package_.checkAvailability(
        new Date(updates.bookingDetails.scheduledDate),
        updates.bookingDetails?.participantCount || booking.bookingDetails.participantCount
      );

      if (!availabilityCheck.available) {
        return res.status(400).json({
          success: false,
          message: availabilityCheck.reason
        });
      }
    }

    const updatedBooking = await Booking.findByIdAndUpdate(
      booking._id,
      updates,
      { new: true, runValidators: true }
    ).populate('packageId', 'name location');

    res.status(200).json({
      success: true,
      message: 'Cập nhật booking thành công',
      data: { booking: updatedBooking }
    });

  } catch (error) {
    next(error);
  }
};

// Cancel booking
export const cancelBooking = async (req, res, next) => {
  try {
    const booking = req.resource; // From checkOwnership middleware
    const { reason } = req.body;

    // Check if booking can be cancelled
    if (!['pending', 'confirmed', 'paid'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể hủy booking ở trạng thái hiện tại'
      });
    }

    // Calculate refund
    const refundInfo = booking.calculateRefund();

    // Update booking status
    await booking.updateStatus('cancelled', req.user._id);

    booking.cancellation = {
      cancelledAt: new Date(),
      cancelledBy: req.user._id,
      reason: reason || 'Khách hàng yêu cầu hủy',
      refundEligible: refundInfo.refundAmount > 0,
      cancellationFee: refundInfo.cancellationFee
    };

    await booking.save();

    // Process refund if payment was completed
    if (booking.payment.status === 'completed' && refundInfo.refundAmount > 0) {
      try {
        const payment = await Payment.findOne({ bookingId: booking._id });
        if (payment) {
          await payment.processRefund(
            refundInfo.refundAmount,
            'Booking cancellation',
            req.user._id
          );
        }
      } catch (refundError) {
        console.error('Refund processing error:', refundError);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Hủy booking thành công',
      data: { 
        booking,
        refundInfo
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get all bookings (Admin only)
export const getAllBookings = async (req, res, next) => {
  try {
    const {
      status,
      startDate,
      endDate,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = {};
    if (status) query.status = status;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [bookings, total] = await Promise.all([
      Booking.find(query)
        .populate('userId', 'firstName lastName email')
        .populate('packageId', 'name location')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit)),
      Booking.countDocuments(query)
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        bookings,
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

// Get booking statistics
export const getBookingStats = async (req, res, next) => {
  try {
    const { startDate, endDate, groupBy = 'day' } = req.query;

    // Base query
    let matchQuery = {};
    if (req.business) {
      matchQuery.businessId = req.business._id;
    }
    
    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
    }

    const [
      statusStats,
      revenueStats,
      trendsStats
    ] = await Promise.all([
      // Status distribution
      Booking.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalRevenue: { $sum: '$pricing.totalAmount' }
          }
        }
      ]),
      
      // Revenue statistics
      Booking.aggregate([
        { $match: { ...matchQuery, status: { $in: ['paid', 'completed'] } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$pricing.totalAmount' },
            totalBookings: { $sum: 1 },
            avgBookingValue: { $avg: '$pricing.totalAmount' },
            totalParticipants: { $sum: '$bookingDetails.participantCount' }
          }
        }
      ]),
      
      // Trends over time
      Booking.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              $dateToString: {
                format: groupBy === 'month' ? '%Y-%m' : '%Y-%m-%d',
                date: '$createdAt'
              }
            },
            bookings: { $sum: 1 },
            revenue: { $sum: '$pricing.totalAmount' },
            participants: { $sum: '$bookingDetails.participantCount' }
          }
        },
        { $sort: { '_id': 1 } }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        statusStats,
        revenueStats: revenueStats[0] || {
          totalRevenue: 0,
          totalBookings: 0,
          avgBookingValue: 0,
          totalParticipants: 0
        },
        trendsStats
      }
    });

  } catch (error) {
    next(error);
  }
};

// Check-in booking (Admin only)
export const checkInBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { actualParticipants } = req.body;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy booking'
      });
    }

    if (booking.status !== 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể check-in booking đã thanh toán'
      });
    }

    // Update booking status and attendance
    await booking.updateStatus('in-progress', req.user._id);
    
    booking.attendance.checkedIn = true;
    booking.attendance.checkedInAt = new Date();
    booking.attendance.checkedInBy = req.user._id;
    booking.attendance.actualParticipants = actualParticipants || booking.bookingDetails.participantCount;
    
    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Check-in thành công',
      data: { booking }
    });

  } catch (error) {
    next(error);
  }
};

// Check-out booking (Admin only)
export const checkOutBooking = async (req, res, next) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy booking'
      });
    }

    if (booking.status !== 'in-progress') {
      return res.status(400).json({
        success: false,
        message: 'Booking chưa được check-in'
      });
    }

    // Update booking status
    await booking.updateStatus('completed', req.user._id);
    
    booking.attendance.checkedOut = true;
    booking.attendance.checkedOutAt = new Date();
    
    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Check-out thành công',
      data: { booking }
    });

  } catch (error) {
    next(error);
  }
};

// Add booking report (Admin only)
export const addBookingReport = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { type, title, description, images, videos } = req.body;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy booking'
      });
    }

    const reportData = {
      type,
      title,
      description,
      images: images || [],
      videos: videos || []
    };

    await booking.addReport(reportData, req.user._id);

    // Send notification to user
    try {
      const user = await User.findById(booking.userId);
      if (user) {
        await emailService.sendCoralProgress({
          trackingCode: booking.coralAssignment.trackingCode,
          location: booking.coralAssignment.farmingArea,
          reportDate: new Date(),
          description,
          images
        }, user.email);
      }
    } catch (emailError) {
      console.error('Progress email error:', emailError);
    }

    res.status(200).json({
      success: true,
      message: 'Thêm báo cáo thành công',
      data: { 
        report: reportData,
        totalReports: booking.reports.length 
      }
    });

  } catch (error) {
    next(error);
  }
};

// Generate certificate
export const generateCertificate = async (req, res, next) => {
  try {
    const booking = req.resource; // From checkOwnership middleware

    if (booking.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể tạo chứng nhận cho booking đã hoàn thành'
      });
    }

    // Generate QR code for verification
    const qrData = {
      bookingId: booking._id,
      trackingCode: booking.coralAssignment.trackingCode,
      verifyUrl: `${process.env.FRONTEND_URL}/verify/${booking.coralAssignment.trackingCode}`
    };
    
    const qrCodeBuffer = await QRCode.toBuffer(JSON.stringify(qrData));

    // Create PDF certificate
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="certificate-${booking.bookingNumber}.pdf"`);
    
    doc.pipe(res);

    // Header
    doc.fillColor('#14b8a6')
       .fontSize(28)
       .text('CHỨNG NHẬN BẢO TỒN SAN HÔ', { align: 'center' });
    
    doc.moveDown(2);

    // Certificate content
    doc.fillColor('black')
       .fontSize(16)
       .text('Chứng nhận này được cấp cho:', { align: 'center' });
    
    doc.moveDown(1);
    
    doc.fillColor('#0d9488')
       .fontSize(24)
       .text(booking.contactFullName, { align: 'center' });
    
    doc.moveDown(1);
    
    doc.fillColor('black')
       .fontSize(14)
       .text(`đã đóng góp vào việc bảo tồn và phát triển san hô tại ${booking.coralAssignment.farmingArea}`, { align: 'center' });
    
    doc.moveDown(2);
    
    // Details
    doc.text(`Mã theo dõi: ${booking.coralAssignment.trackingCode}`);
    doc.text(`Ngày thực hiện: ${new Date(booking.bookingDetails.scheduledDate).toLocaleDateString('vi-VN')}`);
    doc.text(`Số lượng người tham gia: ${booking.bookingDetails.participantCount}`);
    doc.text(`Loài san hô: ${booking.coralAssignment.coralSpecies.join(', ')}`);
    
    doc.moveDown(2);
    
    // QR Code
    doc.text('Quét mã QR để xác thực:', 50, doc.y);
    doc.image(qrCodeBuffer, 50, doc.y + 10, { width: 100 });
    
    // Footer
    doc.text(`Cấp ngày: ${new Date().toLocaleDateString('vi-VN')}`, 400, doc.y - 50);
    doc.text('Coral Farm Vietnam', 400, doc.y + 20);
    
    doc.end();

    // Update booking certificate status
    booking.certificate = {
      generated: true,
      certificateNumber: `CF-${booking.bookingNumber}`,
      generatedAt: new Date(),
      qrCode: qrData.verifyUrl
    };
    
    await booking.save();

  } catch (error) {
    next(error);
  }
};