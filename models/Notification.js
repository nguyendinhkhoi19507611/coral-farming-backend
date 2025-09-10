// models/Notification.js - Notification system schema
import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  // Recipient information
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  
  // Notification content
  title: {
    type: String,
    required: [true, 'Notification title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  message: {
    type: String,
    required: [true, 'Notification message is required'],
    trim: true,
    maxlength: [500, 'Message cannot exceed 500 characters']
  },
  
  // Notification type and category
  type: {
    type: String,
    required: [true, 'Notification type is required'],
    enum: [
      'booking-confirmation',
      'payment-success',
      'payment-failed',
      'booking-reminder',
      'coral-progress',
      'certificate-ready',
      'review-request',
      'promotion',
      'system-announcement',
      'weather-alert',
      'booking-cancelled',
      'refund-processed'
    ]
  },
  category: {
    type: String,
    enum: ['booking', 'payment', 'coral-farming', 'marketing', 'system', 'reminder'],
    required: true
  },
  
  // Priority and urgency
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  
  // Status
  status: {
    type: String,
    enum: ['pending', 'sent', 'delivered', 'read', 'failed'],
    default: 'pending'
  },
  
  // Read status
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: Date,
  
  // Delivery channels
  channels: {
    inApp: {
      enabled: { type: Boolean, default: true },
      sent: { type: Boolean, default: false },
      sentAt: Date
    },
    email: {
      enabled: { type: Boolean, default: false },
      sent: { type: Boolean, default: false },
      sentAt: Date,
      emailId: String,
      opened: { type: Boolean, default: false },
      openedAt: Date
    },
    sms: {
      enabled: { type: Boolean, default: false },
      sent: { type: Boolean, default: false },
      sentAt: Date,
      messageId: String
    },
    push: {
      enabled: { type: Boolean, default: false },
      sent: { type: Boolean, default: false },
      sentAt: Date,
      pushId: String,
      clicked: { type: Boolean, default: false },
      clickedAt: Date
    }
  },
  
  // Related entities
  relatedEntities: {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking'
    },
    packageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Package'
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment'
    }
  },
  
  // Action buttons/links
  actions: [{
    label: String,
    url: String,
    type: {
      type: String,
      enum: ['primary', 'secondary', 'danger']
    },
    clicked: { type: Boolean, default: false },
    clickedAt: Date
  }],
  
  // Scheduling
  scheduledFor: Date, // When to send the notification
  expiresAt: Date,    // When the notification expires
  
  // Template and personalization
  template: {
    name: String,
    version: String,
    variables: mongoose.Schema.Types.Mixed
  },
  
  // Localization
  language: {
    type: String,
    default: 'vi',
    enum: ['vi', 'en']
  },
  
  // Retry logic
  retryCount: {
    type: Number,
    default: 0
  },
  maxRetries: {
    type: Number,
    default: 3
  },
  lastRetryAt: Date,
  
  // Error handling
  deliveryErrors: [{
    channel: {
      type: String,
      enum: ['email', 'sms', 'push']
    },
    error: String,
    occurredAt: { type: Date, default: Date.now }
  }],
  
  // Analytics
  analytics: {
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    conversions: { type: Number, default: 0 },
    lastInteraction: Date
  },
  
  // Metadata
  metadata: {
    source: String,        // Where the notification was triggered from
    campaign: String,      // Marketing campaign ID
    segment: String,       // User segment
    abTestVariant: String, // A/B test variant
    tags: [String]
  }

}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for delivery status
notificationSchema.virtual('deliveryStatus').get(function() {
  const channels = this.channels;
  let totalEnabled = 0;
  let totalSent = 0;
  
  Object.keys(channels).forEach(channel => {
    if (channels[channel].enabled) {
      totalEnabled++;
      if (channels[channel].sent) {
        totalSent++;
      }
    }
  });
  
  if (totalEnabled === 0) return 'not-configured';
  if (totalSent === 0) return 'pending';
  if (totalSent === totalEnabled) return 'delivered';
  return 'partial';
});

// Virtual for is actionable
notificationSchema.virtual('isActionable').get(function() {
  return this.actions && this.actions.length > 0;
});

// Virtual for time until expiry
notificationSchema.virtual('timeUntilExpiry').get(function() {
  if (!this.expiresAt) return null;
  const diffTime = this.expiresAt - new Date();
  return Math.max(0, diffTime);
});

// Indexes
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ type: 1, status: 1 });
notificationSchema.index({ priority: 1, scheduledFor: 1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
notificationSchema.index({ 'relatedEntities.bookingId': 1 });
notificationSchema.index({ scheduledFor: 1, status: 1 });

// Static method để lấy notifications của user
notificationSchema.statics.findByUser = function(userId, options = {}) {
  const {
    unreadOnly = false,
    limit = 50,
    page = 1,
    types = null,
    priority = null
  } = options;
  
  const query = { userId };
  
  if (unreadOnly) {
    query.isRead = false;
  }
  
  if (types && types.length > 0) {
    query.type = { $in: types };
  }
  
  if (priority) {
    query.priority = priority;
  }
  
  return this.find(query)
    .populate('relatedEntities.bookingId', 'bookingNumber status')
    .populate('relatedEntities.packageId', 'name')
    .sort({ priority: -1, createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
};

// Static method để đếm unread notifications
notificationSchema.statics.countUnread = function(userId) {
  return this.countDocuments({ userId, isRead: false });
};

// Static method để lấy notifications cần gửi
notificationSchema.statics.getPendingNotifications = function() {
  return this.find({
    status: 'pending',
    $or: [
      { scheduledFor: { $lte: new Date() } },
      { scheduledFor: { $exists: false } }
    ],
    retryCount: { $lt: this.maxRetries }
  }).sort({ priority: -1, createdAt: 1 });
};

// Instance method để mark as read
notificationSchema.methods.markAsRead = function() {
  this.isRead = true;
  this.readAt = new Date();
  this.analytics.lastInteraction = new Date();
  return this.save();
};

// Instance method để mark as sent for specific channel
notificationSchema.methods.markAsSent = function(channel, messageId = null) {
  if (this.channels[channel]) {
    this.channels[channel].sent = true;
    this.channels[channel].sentAt = new Date();
    
    if (messageId) {
      this.channels[channel][`${channel}Id`] = messageId;
    }
  }
  
  // Check if all enabled channels are sent
  const enabledChannels = Object.keys(this.channels).filter(
    ch => this.channels[ch].enabled
  );
  const sentChannels = enabledChannels.filter(
    ch => this.channels[ch].sent
  );
  
  if (sentChannels.length === enabledChannels.length) {
    this.status = 'sent';
  }
  
  return this.save();
};

// Instance method để record error
notificationSchema.methods.recordError = function(channel, error) {
  this.errors.push({
    channel,
    error,
    occurredAt: new Date()
  });
  
  this.retryCount++;
  this.lastRetryAt = new Date();
  
  if (this.retryCount >= this.maxRetries) {
    this.status = 'failed';
  }
  
  return this.save();
};

// Instance method để click action
notificationSchema.methods.clickAction = function(actionIndex) {
  if (this.actions[actionIndex]) {
    this.actions[actionIndex].clicked = true;
    this.actions[actionIndex].clickedAt = new Date();
    this.analytics.clicks++;
    this.analytics.lastInteraction = new Date();
  }
  
  return this.save();
};

export default mongoose.model('Notification', notificationSchema);