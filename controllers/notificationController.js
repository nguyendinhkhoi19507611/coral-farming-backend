// controllers/notificationController.js - Notification management controller
import { validationResult } from 'express-validator';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { emailService } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

// Get user notifications
export const getUserNotifications = async (req, res, next) => {
  try {
    const {
      unreadOnly = false,
      types,
      priority,
      page = 1,
      limit = 50
    } = req.query;

    const options = {
      unreadOnly: unreadOnly === 'true',
      types: types ? types.split(',') : null,
      priority,
      page: parseInt(page),
      limit: parseInt(limit)
    };

    const notifications = await Notification.findByUser(req.user._id, options);

    // Get total count for pagination
    const queryForCount = { userId: req.user._id };
    if (options.unreadOnly) queryForCount.isRead = false;
    if (options.types) queryForCount.type = { $in: options.types };
    if (options.priority) queryForCount.priority = options.priority;

    const total = await Notification.countDocuments(queryForCount);
    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        notifications,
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

// Get notification by ID
export const getNotificationById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    }).populate('relatedEntities.bookingId relatedEntities.packageId');

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông báo'
      });
    }

    // Auto-mark as read when viewed
    if (!notification.isRead) {
      await notification.markAsRead();
    }

    res.status(200).json({
      success: true,
      data: { notification }
    });

  } catch (error) {
    next(error);
  }
};

// Mark notification as read
export const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông báo'
      });
    }

    await notification.markAsRead();

    res.status(200).json({
      success: true,
      message: 'Đánh dấu đã đọc thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Mark all notifications as read
export const markAllAsRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, isRead: false },
      { 
        isRead: true, 
        readAt: new Date(),
        'analytics.lastInteraction': new Date()
      }
    );

    res.status(200).json({
      success: true,
      message: `Đánh dấu đã đọc ${result.modifiedCount} thông báo`,
      data: {
        updatedCount: result.modifiedCount
      }
    });

  } catch (error) {
    next(error);
  }
};

// Delete notification
export const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await Notification.findOneAndDelete({
      _id: id,
      userId: req.user._id
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông báo'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Xóa thông báo thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Get unread count
export const getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countUnread(req.user._id);

    res.status(200).json({
      success: true,
      data: { unreadCount }
    });

  } catch (error) {
    next(error);
  }
};

// Update notification settings
export const updateNotificationSettings = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const { preferences, types } = req.body;

    // Update user preferences
    const updateData = {};
    if (preferences) {
      updateData['preferences.emailNotifications'] = preferences.email;
      updateData['preferences.smsNotifications'] = preferences.sms;
    }

    await User.findByIdAndUpdate(req.user._id, updateData);

    res.status(200).json({
      success: true,
      message: 'Cập nhật cài đặt thông báo thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Create system notification (Admin)
export const createSystemNotification = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const {
      title,
      message,
      type,
      priority = 'medium',
      targetUsers = 'all', // 'all', 'customers', 'businesses', 'active-users'
      scheduledFor,
      expiresAt,
      channels = { inApp: true, email: false, sms: false }
    } = req.body;

    // Get target users
    let userQuery = {};
    switch (targetUsers) {
      case 'customers':
        userQuery.role = 'customer';
        break;
      case 'businesses':
        userQuery.role = 'business';
        break;
      case 'active-users':
        userQuery.isActive = true;
        userQuery.lastLogin = { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }; // Active in last 30 days
        break;
      default:
        userQuery = { isActive: true };
    }

    const targetUserIds = await User.find(userQuery).distinct('_id');

    if (targetUserIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Không tìm thấy người dùng phù hợp'
      });
    }

    // Create notifications for all target users
    const notifications = targetUserIds.map(userId => ({
      userId,
      title,
      message,
      type,
      category: getCategoryFromType(type),
      priority,
      channels,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      metadata: {
        source: 'admin-panel',
        createdBy: req.user._id
      }
    }));

    const createdNotifications = await Notification.insertMany(notifications);

    res.status(201).json({
      success: true,
      message: `Tạo ${createdNotifications.length} thông báo thành công`,
      data: {
        notificationCount: createdNotifications.length,
        targetUsers: targetUsers,
        scheduledFor: scheduledFor || new Date()
      }
    });

  } catch (error) {
    next(error);
  }
};

// Send bulk notifications (Admin)
export const sendBulkNotifications = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu không hợp lệ',
        errors: errors.array()
      });
    }

    const {
      title,
      message,
      type,
      recipients, // Array of user IDs
      channels,
      priority = 'medium',
      scheduledFor
    } = req.body;

    // Validate recipients
    const validUsers = await User.find({
      _id: { $in: recipients },
      isActive: true
    }).select('_id email firstName lastName preferences');

    if (validUsers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Không tìm thấy người dùng hợp lệ'
      });
    }

    // Create notifications
    const notifications = validUsers.map(user => ({
      userId: user._id,
      title,
      message,
      type,
      category: getCategoryFromType(type),
      priority,
      channels: {
        inApp: channels.inApp || true,
        email: channels.email && user.preferences.emailNotifications,
        sms: channels.sms && user.preferences.smsNotifications,
        push: channels.push || false
      },
      scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
      metadata: {
        source: 'bulk-send',
        createdBy: req.user._id
      }
    }));

    const createdNotifications = await Notification.insertMany(notifications);

    // Send emails immediately if email channel is enabled
    if (channels.email) {
      const emailPromises = validUsers
        .filter(user => user.preferences.emailNotifications)
        .map(user => 
          emailService.sendEmail({
            to: user.email,
            subject: title,
            html: `
              <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
                <div style="background: #14b8a6; padding: 30px; text-align: center; color: white;">
                  <h1 style="margin: 0;">${title}</h1>
                </div>
                <div style="padding: 40px;">
                  <p>Xin chào ${user.firstName},</p>
                  <p>${message}</p>
                  <div style="text-align: center; margin: 30px 0;">
                    <a href="${process.env.FRONTEND_URL}/notifications" 
                       style="background: #14b8a6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px;">
                      Xem thông báo
                    </a>
                  </div>
                </div>
              </div>
            `
          }).catch(error => console.error(`Email failed for user ${user._id}:`, error))
        );

      await Promise.allSettled(emailPromises);
    }

    res.status(201).json({
      success: true,
      message: `Gửi ${createdNotifications.length} thông báo thành công`,
      data: {
        notificationCount: createdNotifications.length,
        emailsSent: channels.email ? validUsers.filter(u => u.preferences.emailNotifications).length : 0
      }
    });

  } catch (error) {
    next(error);
  }
};

// Helper function to get category from type
function getCategoryFromType(type) {
  const categoryMap = {
    'booking-confirmation': 'booking',
    'payment-success': 'payment',
    'payment-failed': 'payment',
    'booking-reminder': 'reminder',
    'coral-progress': 'coral-farming',
    'certificate-ready': 'coral-farming',
    'review-request': 'booking',
    'promotion': 'marketing',
    'system-announcement': 'system',
    'weather-alert': 'system',
    'booking-cancelled': 'booking',
    'refund-processed': 'payment'
  };
  return categoryMap[type] || 'system';
}