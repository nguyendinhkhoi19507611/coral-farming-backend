// utils/email.js - Email service utilities
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Create transporter
const createTransporter = () => {
  if (process.env.NODE_ENV === 'production') {
    // Production email service (Gmail, SendGrid, etc.)
    return nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      secure: false, // true for 465, false for other ports
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });
  } else {
    // Development - use Ethereal Email
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: {
        user: 'ethereal.user@ethereal.email',
        pass: 'ethereal.pass'
      }
    });
  }
};

// Email templates
const emailTemplates = {
  // Welcome email
  welcome: (userData) => ({
    subject: 'Chào mừng bạn đến với Coral Farm! 🐠',
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); padding: 40px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 28px;">Chào mừng ${userData.firstName}! 🌊</h1>
          <p style="margin: 10px 0 0; font-size: 16px; opacity: 0.9;">
            Cảm ơn bạn đã tham gia cộng đồng bảo tồn san hô
          </p>
        </div>
        <div style="padding: 40px; background: #f8fafc;">
          <h2 style="color: #0d9488; margin-bottom: 20px;">Bạn có thể làm gì với tài khoản mới?</h2>
          <ul style="color: #374151; line-height: 1.6;">
            <li>🏖️ Khám phá các gói nuôi trồng san hô</li>
            <li>📱 Đặt trải nghiệm lặn ngắm san hô</li>
            <li>📊 Theo dõi tiến độ san hô của bạn</li>
            <li>🎓 Nhận chứng nhận bảo tồn biển</li>
          </ul>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/packages" 
               style="background: #14b8a6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
              Khám phá ngay
            </a>
          </div>
        </div>
        <div style="padding: 20px; text-align: center; color: #6b7280; font-size: 14px;">
          <p>© 2024 Coral Farm. Bảo vệ và phát triển hệ sinh thái biển Việt Nam.</p>
        </div>
      </div>
    `
  }),

  // Email verification
  emailVerification: (userData, verificationUrl) => ({
    subject: 'Xác thực email của bạn - Coral Farm',
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: #14b8a6; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0;">Xác thực email</h1>
        </div>
        <div style="padding: 40px;">
          <p>Xin chào <strong>${userData.firstName}</strong>,</p>
          <p>Vui lòng nhấp vào nút bên dưới để xác thực địa chỉ email của bạn:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${verificationUrl}" 
               style="background: #14b8a6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
              Xác thực email
            </a>
          </div>
          <p style="color: #6b7280; font-size: 14px;">
            Liên kết này sẽ hết hạn sau 24 giờ. Nếu bạn không yêu cầu xác thực này, vui lòng bỏ qua email này.
          </p>
        </div>
      </div>
    `
  }),

  // Booking confirmation
  bookingConfirmation: (bookingData) => ({
    subject: `Xác nhận đặt chỗ #${bookingData.bookingNumber} - Coral Farm`,
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: #14b8a6; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0;">Đặt chỗ thành công! 🎉</h1>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #0d9488;">Chi tiết đặt chỗ</h2>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Mã đặt chỗ:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${bookingData.bookingNumber}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Gói dịch vụ:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${bookingData.packageName}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Ngày thực hiện:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${new Date(bookingData.scheduledDate).toLocaleDateString('vi-VN')}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Số người tham gia:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${bookingData.participantCount}</td></tr>
            <tr><td style="padding: 10px 0;"><strong>Tổng tiền:</strong></td><td style="padding: 10px 0; color: #059669; font-weight: bold;">${bookingData.totalAmount.toLocaleString('vi-VN')} VNĐ</td></tr>
          </table>
          
          <div style="background: #f0fdfa; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #0d9488; margin: 0 0 10px;">Bước tiếp theo:</h3>
            <p style="margin: 0;">✅ Thanh toán để xác nhận đặt chỗ<br>
            📧 Nhận thông tin chi tiết qua email<br>
            🐠 Chuẩn bị cho trải nghiệm tuyệt vời!</p>
          </div>

          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/bookings/${bookingData._id}" 
               style="background: #14b8a6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
              Xem chi tiết đặt chỗ
            </a>
          </div>
        </div>
      </div>
    `
  }),

  // Payment success
  paymentSuccess: (paymentData) => ({
    subject: `Thanh toán thành công #${paymentData.transactionId} - Coral Farm`,
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: #059669; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0;">Thanh toán thành công! ✅</h1>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #059669;">Thông tin thanh toán</h2>
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Mã giao dịch:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${paymentData.transactionId}</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Số tiền:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${paymentData.amount.toLocaleString('vi-VN')} VNĐ</td></tr>
            <tr><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;"><strong>Phương thức:</strong></td><td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb;">${paymentData.paymentMethod}</td></tr>
            <tr><td style="padding: 10px 0;"><strong>Thời gian:</strong></td><td style="padding: 10px 0;">${new Date(paymentData.completedAt).toLocaleString('vi-VN')}</td></tr>
          </table>
          
          <div style="background: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0; color: #166534;">
              🌊 Cảm ơn bạn đã đóng góp vào việc bảo tồn san hô! Chúng tôi sẽ gửi báo cáo tiến độ định kỳ về san hô mà bạn tài trợ.
            </p>
          </div>
        </div>
      </div>
    `
  }),

  // Coral progress update
  coralProgress: (progressData) => ({
    subject: `Cập nhật tiến độ san hô của bạn - ${progressData.trackingCode}`,
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: linear-gradient(135deg, #14b8a6 0%, #059669 100%); padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0;">San hô của bạn đang phát triển! 🐠</h1>
        </div>
        <div style="padding: 40px;">
          <h2 style="color: #0d9488;">Báo cáo tình trạng</h2>
          <p><strong>Mã theo dõi:</strong> ${progressData.trackingCode}</p>
          <p><strong>Vị trí:</strong> ${progressData.location}</p>
          <p><strong>Ngày báo cáo:</strong> ${new Date(progressData.reportDate).toLocaleDateString('vi-VN')}</p>
          
          <div style="background: #f0fdfa; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="color: #0d9488; margin: 0 0 10px;">Tình trạng hiện tại:</h3>
            <p style="margin: 0; line-height: 1.6;">${progressData.description}</p>
          </div>

          ${progressData.images ? progressData.images.map(img => `
            <div style="text-align: center; margin: 20px 0;">
              <img src="${img.url}" alt="${img.caption}" style="max-width: 100%; border-radius: 8px;">
              <p style="margin: 10px 0 0; color: #6b7280; font-style: italic;">${img.caption}</p>
            </div>
          `).join('') : ''}
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/tracking/${progressData.trackingCode}" 
               style="background: #14b8a6; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
              Xem chi tiết trực tuyến
            </a>
          </div>
        </div>
      </div>
    `
  }),

  // Password reset
  passwordReset: (userData, resetUrl) => ({
    subject: 'Đặt lại mật khẩu - Coral Farm',
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: #dc2626; padding: 30px; text-align: center; color: white;">
          <h1 style="margin: 0;">Đặt lại mật khẩu</h1>
        </div>
        <div style="padding: 40px;">
          <p>Xin chào <strong>${userData.firstName}</strong>,</p>
          <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.</p>
          <p>Nhấp vào nút bên dưới để đặt mật khẩu mới:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetUrl}" 
               style="background: #dc2626; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
              Đặt lại mật khẩu
            </a>
          </div>
          <p style="color: #6b7280; font-size: 14px;">
            Liên kết này sẽ hết hạn sau 10 phút. Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.
          </p>
        </div>
      </div>
    `
  })
};

// Email sending class
export class EmailService {
  constructor() {
    this.transporter = createTransporter();
  }

  // Send email
  async sendEmail(options) {
    try {
      const mailOptions = {
        from: `Coral Farm <${process.env.EMAIL_USER}>`,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text
      };

      const result = await this.transporter.sendMail(mailOptions);
      
      console.log('Email sent successfully:', result.messageId);
      return result;
    } catch (error) {
      console.error('Email sending failed:', error);
      throw error;
    }
  }

  // Send template email
  async sendTemplateEmail(to, templateName, data) {
    try {
      const template = emailTemplates[templateName];
      if (!template) {
        throw new Error(`Template ${templateName} not found`);
      }

      const emailContent = template(data);
      
      return await this.sendEmail({
        to,
        subject: emailContent.subject,
        html: emailContent.html
      });
    } catch (error) {
      console.error(`Failed to send template email ${templateName}:`, error);
      throw error;
    }
  }

  // Send welcome email
  async sendWelcomeEmail(userData) {
    return await this.sendTemplateEmail(userData.email, 'welcome', userData);
  }

  // Send email verification
  async sendEmailVerification(userData, verificationToken) {
    const verificationUrl = `${process.env.FRONTEND_URL}/auth/verify-email?token=${verificationToken}`;
    return await this.sendTemplateEmail(userData.email, 'emailVerification', { ...userData, verificationUrl });
  }

  // Send booking confirmation
  async sendBookingConfirmation(bookingData) {
    return await this.sendTemplateEmail(bookingData.contactInfo.email, 'bookingConfirmation', bookingData);
  }

  // Send payment success
  async sendPaymentSuccess(paymentData, userEmail) {
    return await this.sendTemplateEmail(userEmail, 'paymentSuccess', paymentData);
  }

  // Send coral progress update
  async sendCoralProgress(progressData, userEmail) {
    return await this.sendTemplateEmail(userEmail, 'coralProgress', progressData);
  }

  // Send password reset
  async sendPasswordReset(userData, resetToken) {
    const resetUrl = `${process.env.FRONTEND_URL}/auth/reset-password?token=${resetToken}`;
    return await this.sendTemplateEmail(userData.email, 'passwordReset', { ...userData, resetUrl });
  }

  // Bulk email sending
  async sendBulkEmails(emails) {
    const results = [];
    const batchSize = 10; // Send 10 emails at a time
    
    for (let i = 0; i < emails.length; i += batchSize) {
      const batch = emails.slice(i, i + batchSize);
      const promises = batch.map(email => this.sendEmail(email));
      
      try {
        const batchResults = await Promise.allSettled(promises);
        results.push(...batchResults);
        
        // Delay between batches to avoid rate limiting
        if (i + batchSize < emails.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      } catch (error) {
        console.error('Batch email sending error:', error);
      }
    }
    
    return results;
  }
}

// Create singleton instance
export const emailService = new EmailService();