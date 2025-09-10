// controllers/reportController.js - Reporting and analytics controller
import { validationResult } from 'express-validator';
import User from '../models/User.js';
import Package from '../models/Package.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Review from '../models/Review.js';
import Business from '../models/Business.js';
import { createError } from '../middleware/errorHandler.js';

// Get dashboard report
export const getDashboardReport = async (req, res, next) => {
  try {
    const { startDate, endDate, period = 'month' } = req.query;

    // Build date filter
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    const [
      userMetrics,
      bookingMetrics,
      revenueMetrics,
      packageMetrics,
      trendsData
    ] = await Promise.all([
      // User metrics
      User.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: null,
            totalUsers: { $sum: 1 },
            newCustomers: { $sum: { $cond: [{ $eq: ['$role', 'customer'] }, 1, 0] } },
            newBusinesses: { $sum: { $cond: [{ $eq: ['$role', 'business'] }, 1, 0] } },
            activeUsers: { $sum: { $cond: ['$isActive', 1, 0] } }
          }
        }
      ]),

      // Booking metrics
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: null,
            totalBookings: { $sum: 1 },
            completedBookings: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            cancelledBookings: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
            totalParticipants: { $sum: '$bookingDetails.participantCount' },
            avgParticipants: { $avg: '$bookingDetails.participantCount' }
          }
        }
      ]),

      // Revenue metrics
      Payment.aggregate([
        { $match: { ...dateFilter, status: 'completed' } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$amount' },
            totalFees: { $sum: '$fees.totalFees' },
            netRevenue: { $sum: '$netAmount' },
            avgTransactionValue: { $avg: '$amount' },
            totalTransactions: { $sum: 1 }
          }
        }
      ]),

      // Package metrics
      Package.aggregate([
        {
          $group: {
            _id: null,
            totalPackages: { $sum: 1 },
            activePackages: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            avgRating: { $avg: '$stats.averageRating' },
            totalCoralSpecies: { $sum: { $size: '$coralDetails.species' } }
          }
        }
      ]),

      // Trends data
      Booking.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: period === 'day' ? '%Y-%m-%d' : period === 'week' ? '%Y-%U' : '%Y-%m',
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
        dateRange: { startDate, endDate, period },
        metrics: {
          users: userMetrics[0] || { totalUsers: 0, newCustomers: 0, newBusinesses: 0, activeUsers: 0 },
          bookings: bookingMetrics[0] || { totalBookings: 0, completedBookings: 0, cancelledBookings: 0, totalParticipants: 0, avgParticipants: 0 },
          revenue: revenueMetrics[0] || { totalRevenue: 0, totalFees: 0, netRevenue: 0, avgTransactionValue: 0, totalTransactions: 0 },
          packages: packageMetrics[0] || { totalPackages: 0, activePackages: 0, avgRating: 0, totalCoralSpecies: 0 }
        },
        trends: trendsData
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get booking report
export const getBookingReport = async (req, res, next) => {
  try {
    const { startDate, endDate, status, packageId, groupBy = 'date' } = req.query;

    // Build match query
    const matchQuery = {};
    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate);
    }
    if (status) matchQuery.status = status;
    if (packageId) matchQuery.packageId = new mongoose.Types.ObjectId(packageId);

    let groupField;
    switch (groupBy) {
      case 'status':
        groupField = '$status';
        break;
      case 'package':
        groupField = '$packageId';
        break;
      case 'location':
        groupField = '$packageLocation';
        break;
      default:
        groupField = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
    }

    const pipeline = [
      { $match: matchQuery },
      {
        $lookup: {
          from: 'packages',
          localField: 'packageId',
          foreignField: '_id',
          as: 'package'
        }
      },
      { $unwind: { path: '$package', preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          packageLocation: '$package.location.province'
        }
      },
      {
        $group: {
          _id: groupField,
          totalBookings: { $sum: 1 },
          totalRevenue: { $sum: '$pricing.totalAmount' },
          totalParticipants: { $sum: '$bookingDetails.participantCount' },
          avgBookingValue: { $avg: '$pricing.totalAmount' },
          completedBookings: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          cancelledBookings: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
          }
        }
      },
      { $sort: { '_id': 1 } }
    ];

    const reportData = await Booking.aggregate(pipeline);

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        filters: { status, packageId, groupBy },
        reportData
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get revenue report
export const getRevenueReport = async (req, res, next) => {
  try {
    const { startDate, endDate, breakdown = 'daily', includeRefunds = false } = req.query;

    // Build date filter
    const dateFilter = { status: 'completed' };
    if (startDate || endDate) {
      dateFilter.completedAt = {};
      if (startDate) dateFilter.completedAt.$gte = new Date(startDate);
      if (endDate) dateFilter.completedAt.$lte = new Date(endDate);
    }

    let groupId;
    switch (breakdown) {
      case 'weekly':
        groupId = { $dateToString: { format: '%Y-%U', date: '$completedAt' } };
        break;
      case 'monthly':
        groupId = { $dateToString: { format: '%Y-%m', date: '$completedAt' } };
        break;
      case 'by-package':
        groupId = '$bookingPackage';
        break;
      case 'by-payment-method':
        groupId = '$paymentMethod.type';
        break;
      default:
        groupId = { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } };
    }

    const pipeline = [
      { $match: dateFilter }
    ];

    // Add package lookup if grouping by package
    if (breakdown === 'by-package') {
      pipeline.push(
        {
          $lookup: {
            from: 'bookings',
            localField: 'bookingId',
            foreignField: '_id',
            as: 'booking'
          }
        },
        { $unwind: '$booking' },
        {
          $lookup: {
            from: 'packages',
            localField: 'booking.packageId',
            foreignField: '_id',
            as: 'package'
          }
        },
        { $unwind: '$package' },
        { $addFields: { bookingPackage: '$package.name' } }
      );
    }

    pipeline.push(
      {
        $group: {
          _id: groupId,
          totalRevenue: { $sum: '$amount' },
          totalFees: { $sum: '$fees.totalFees' },
          netRevenue: { $sum: '$netAmount' },
          transactionCount: { $sum: 1 },
          avgTransactionValue: { $avg: '$amount' }
        }
      },
      { $sort: { '_id': 1 } }
    );

    const revenueData = await Payment.aggregate(pipeline);

    // Get refund data if requested
    let refundData = [];
    if (includeRefunds === 'true') {
      refundData = await Payment.aggregate([
        { 
          $match: { 
            ...dateFilter,
            'refund.refundAmount': { $gt: 0 }
          } 
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$refund.refundedAt' } },
            totalRefunds: { $sum: '$refund.refundAmount' },
            refundCount: { $sum: 1 }
          }
        },
        { $sort: { '_id': 1 } }
      ]);
    }

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        breakdown,
        includeRefunds: includeRefunds === 'true',
        revenueData,
        refundData
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get customer report
export const getCustomerReport = async (req, res, next) => {
  try {
    const { startDate, endDate, segment, sortBy = 'totalSpent' } = req.query;

    // Build date filter for bookings
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.$lte = new Date(endDate);
    }

    // Base pipeline for customer analysis
    const pipeline = [
      { $match: dateFilter },
      {
        $group: {
          _id: '$userId',
          totalBookings: { $sum: 1 },
          totalSpent: { $sum: '$pricing.totalAmount' },
          avgBookingValue: { $avg: '$pricing.totalAmount' },
          firstBooking: { $min: '$createdAt' },
          lastBooking: { $max: '$createdAt' },
          completedBookings: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          cancelledBookings: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
          }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' }
    ];

    // Add segment filtering
    if (segment) {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      
      switch (segment) {
        case 'new':
          pipeline.push({
            $match: { 'user.createdAt': { $gte: thirtyDaysAgo } }
          });
          break;
        case 'returning':
          pipeline.push({
            $match: { totalBookings: { $gt: 1 } }
          });
          break;
        case 'high-value':
          pipeline.push({
            $match: { totalSpent: { $gte: 5000000 } } // 5M VND
          });
          break;
        case 'at-risk':
          pipeline.push({
            $match: { 
              lastBooking: { $lt: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) }, // No booking in 90 days
              totalBookings: { $gte: 1 }
            }
          });
          break;
      }
    }

    // Add sorting
    const sortOptions = {};
    sortOptions[sortBy] = -1;
    pipeline.push({ $sort: sortOptions });

    const customerData = await Booking.aggregate(pipeline);

    // Calculate summary statistics
    const summary = {
      totalCustomers: customerData.length,
      totalRevenue: customerData.reduce((sum, customer) => sum + customer.totalSpent, 0),
      avgCustomerValue: customerData.length > 0 ? 
        customerData.reduce((sum, customer) => sum + customer.totalSpent, 0) / customerData.length : 0,
      avgBookingsPerCustomer: customerData.length > 0 ?
        customerData.reduce((sum, customer) => sum + customer.totalBookings, 0) / customerData.length : 0,
      retentionRate: customerData.length > 0 ?
        (customerData.filter(customer => customer.totalBookings > 1).length / customerData.length * 100) : 0
    };

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        segment,
        summary,
        customers: customerData.map(customer => ({
          userId: customer._id,
          name: `${customer.user.firstName} ${customer.user.lastName}`,
          email: customer.user.email,
          stats: {
            totalBookings: customer.totalBookings,
            totalSpent: customer.totalSpent,
            avgBookingValue: customer.avgBookingValue,
            firstBooking: customer.firstBooking,
            lastBooking: customer.lastBooking,
            completedBookings: customer.completedBookings,
            cancelledBookings: customer.cancelledBookings,
            retentionStatus: customer.totalBookings > 1 ? 'returning' : 'new'
          }
        }))
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get package performance report
export const getPackagePerformanceReport = async (req, res, next) => {
  try {
    const { startDate, endDate, category, metrics = ['bookings', 'revenue', 'rating'] } = req.query;

    // Build match query
    const matchQuery = { status: 'active' };
    if (category) matchQuery.category = category;

    const pipeline = [
      { $match: matchQuery },
      {
        $lookup: {
          from: 'bookings',
          let: { packageId: '$_id' },
          pipeline: [
            { 
              $match: { 
                $expr: { $eq: ['$packageId', '$packageId'] },
                ...(startDate || endDate ? {
                  createdAt: {
                    ...(startDate && { $gte: new Date(startDate) }),
                    ...(endDate && { $lte: new Date(endDate) })
                  }
                } : {})
              }
            }
          ],
          as: 'bookings'
        }
      },
      {
        $addFields: {
          periodBookings: { $size: '$bookings' },
          periodRevenue: {
            $sum: {
              $map: {
                input: '$bookings',
                as: 'booking',
                in: '$booking.pricing.totalAmount'
              }
            }
          },
          periodParticipants: {
            $sum: {
              $map: {
                input: '$bookings',
                as: 'booking',
                in: '$booking.bookingDetails.participantCount'
              }
            }
          },
          conversionRate: {
            $cond: [
              { $gt: ['$stats.totalBookings', 0] },
              { $multiply: [{ $divide: ['$periodBookings', '$stats.totalBookings'] }, 100] },
              0
            ]
          }
        }
      },
      {
        $project: {
          name: 1,
          category: 1,
          price: 1,
          'location.province': 1,
          'stats.averageRating': 1,
          'stats.totalReviews': 1,
          'stats.totalBookings': 1,
          periodBookings: 1,
          periodRevenue: 1,
          periodParticipants: 1,
          conversionRate: 1,
          performance: {
            $multiply: ['$periodBookings', '$stats.averageRating']
          }
        }
      },
      { $sort: { performance: -1 } }
    ];

    const packagePerformance = await Package.aggregate(pipeline);

    // Calculate category performance if not filtered by category
    let categoryPerformance = [];
    if (!category) {
      categoryPerformance = await Package.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$category',
            packageCount: { $sum: 1 },
            totalBookings: { $sum: '$stats.totalBookings' },
            avgRating: { $avg: '$stats.averageRating' },
            avgPrice: { $avg: '$price' }
          }
        },
        { $sort: { totalBookings: -1 } }
      ]);
    }

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        filters: { category },
        packagePerformance,
        categoryPerformance,
        summary: {
          totalPackages: packagePerformance.length,
          totalBookings: packagePerformance.reduce((sum, pkg) => sum + pkg.periodBookings, 0),
          totalRevenue: packagePerformance.reduce((sum, pkg) => sum + pkg.periodRevenue, 0),
          avgRating: packagePerformance.length > 0 ?
            packagePerformance.reduce((sum, pkg) => sum + pkg.stats.averageRating, 0) / packagePerformance.length : 0
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get coral progress report
export const getCoralProgressReport = async (req, res, next) => {
  try {
    const { startDate, endDate, location, species, trackingCode } = req.query;

    // Build match query for bookings with coral assignments
    const matchQuery = {
      status: { $in: ['in-progress', 'completed'] },
      'coralAssignment.trackingCode': { $exists: true, $ne: null }
    };

    if (startDate || endDate) {
      matchQuery['coralAssignment.assignedAt'] = {};
      if (startDate) matchQuery['coralAssignment.assignedAt'].$gte = new Date(startDate);
      if (endDate) matchQuery['coralAssignment.assignedAt'].$lte = new Date(endDate);
    }

    if (location) {
      matchQuery['coralAssignment.farmingArea'] = new RegExp(location, 'i');
    }

    if (species) {
      matchQuery['coralAssignment.coralSpecies'] = { $in: [new RegExp(species, 'i')] };
    }

    if (trackingCode) {
      matchQuery['coralAssignment.trackingCode'] = trackingCode;
    }

    const pipeline = [
      { $match: matchQuery },
      {
        $lookup: {
          from: 'packages',
          localField: 'packageId',
          foreignField: '_id',
          as: 'package'
        }
      },
      { $unwind: '$package' },
      {
        $project: {
          trackingCode: '$coralAssignment.trackingCode',
          farmingArea: '$coralAssignment.farmingArea',
          coralSpecies: '$coralAssignment.coralSpecies',
          coordinates: '$coralAssignment.coordinates',
          assignedAt: '$coralAssignment.assignedAt',
          expectedCompletion: '$coralAssignment.expectedCompletionDate',
          status: 1,
          participantCount: '$bookingDetails.participantCount',
          packageName: '$package.name',
          farmingMethod: '$package.coralDetails.farmingMethod',
          expectedDuration: '$package.coralDetails.expectedDuration',
          reports: 1,
          progressReports: {
            $filter: {
              input: '$reports',
              as: 'report',
              cond: { $eq: ['$report.type', 'progress'] }
            }
          }
        }
      },
      {
        $addFields: {
          progressPercentage: {
            $cond: [
              { $eq: ['$status', 'completed'] },
              100,
              {
                $multiply: [
                  {
                    $divide: [
                      { $subtract: [new Date(), '$assignedAt'] },
                      { $subtract: ['$expectedCompletion', '$assignedAt'] }
                    ]
                  },
                  100
                ]
              }
            ]
          },
          totalReports: { $size: '$reports' },
          progressReports: { $size: '$progressReports' }
        }
      },
      { $sort: { assignedAt: -1 } }
    ];

    const coralProjects = await Booking.aggregate(pipeline);

    // Summary statistics
    const summary = {
      totalProjects: coralProjects.length,
      completedProjects: coralProjects.filter(p => p.status === 'completed').length,
      inProgressProjects: coralProjects.filter(p => p.status === 'in-progress').length,
      totalCoralCount: coralProjects.reduce((sum, p) => sum + p.participantCount, 0),
      averageProgress: coralProjects.length > 0 ?
        coralProjects.reduce((sum, p) => sum + (p.progressPercentage || 0), 0) / coralProjects.length : 0,
      locationDistribution: coralProjects.reduce((acc, project) => {
        const area = project.farmingArea;
        acc[area] = (acc[area] || 0) + 1;
        return acc;
      }, {}),
      speciesDistribution: coralProjects.reduce((acc, project) => {
        project.coralSpecies.forEach(species => {
          acc[species] = (acc[species] || 0) + 1;
        });
        return acc;
      }, {})
    };

    res.status(200).json({
      success: true,
      data: {
        dateRange: { startDate, endDate },
        filters: { location, species, trackingCode },
        summary,
        projects: coralProjects
      }
    });

  } catch (error) {
    next(error);
  }
};

// Export report
export const exportReport = async (req, res, next) => {
  try {
    const { reportType } = req.params;
    const { startDate, endDate, format = 'csv' } = req.query;

    // This is a simplified implementation
    // In production, you would generate actual CSV/Excel files
    
    let reportData;
    let filename;

    switch (reportType) {
      case 'bookings':
        reportData = await Booking.find({
          ...(startDate && { createdAt: { $gte: new Date(startDate) } }),
          ...(endDate && { createdAt: { $lte: new Date(endDate) } })
        }).populate('userId packageId').lean();
        filename = `bookings-report-${Date.now()}.${format}`;
        break;

      case 'revenue':
        reportData = await Payment.find({
          status: 'completed',
          ...(startDate && { completedAt: { $gte: new Date(startDate) } }),
          ...(endDate && { completedAt: { $lte: new Date(endDate) } })
        }).populate('bookingId userId').lean();
        filename = `revenue-report-${Date.now()}.${format}`;
        break;

      case 'customers':
        reportData = await User.find({
          role: 'customer',
          ...(startDate && { createdAt: { $gte: new Date(startDate) } }),
          ...(endDate && { createdAt: { $lte: new Date(endDate) } })
        }).select('-password').lean();
        filename = `customers-report-${Date.now()}.${format}`;
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Loại báo cáo không hợp lệ'
        });
    }

    // For demo purposes, return JSON data
    // In production, convert to CSV/Excel format
    res.status(200).json({
      success: true,
      data: {
        reportType,
        format,
        filename,
        recordCount: reportData.length,
        generatedAt: new Date(),
        downloadUrl: `/api/reports/download/${filename}`,
        data: format === 'json' ? reportData : `${reportData.length} records ready for download`
      }
    });

  } catch (error) {
    next(error);
  }
};