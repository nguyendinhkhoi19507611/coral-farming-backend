# 🌊 CORAL FARMING BACKEND - CẤU TRÚC HOÀN CHỈNH

coral-farming-backend/
├── 📁 controllers/                 # Logic xử lý business
│   ├── authController.js          # ✅ Xử lý đăng ký/đăng nhập/xác thực
│   ├── userController.js          # ✅ Quản lý profile người dùng  
│   ├── businessController.js      # ✅ Quản lý doanh nghiệp
│   ├── packageController.js       # ✅ Quản lý gói dịch vụ
│   ├── bookingController.js       # ✅ Xử lý đặt chỗ và booking
│   ├── paymentController.js       # ✅ Xử lý thanh toán MoMo
│   ├── reviewController.js        # ✅ Quản lý đánh giá
│   ├── notificationController.js  # ✅ Hệ thống thông báo
│   ├── adminController.js         # ✅ Quản lý admin
│   └── reportController.js        # ✅ Báo cáo và analytics
│
├── 📁 middleware/                  # Middleware functions
│   ├── auth.js                    # ✅ Authentication & authorization
│   ├── errorHandler.js            # ✅ Error handling toàn diện
│   └── notFound.js                # ✅ 404 handler
│
├── 📁 models/                      # Database schemas (MongoDB/Mongoose)
│   ├── User.js                    # ✅ Schema người dùng (3 roles)
│   ├── Business.js                # ✅ Schema doanh nghiệp du lịch
│   ├── Package.js                 # ✅ Schema gói nuôi trồng san hô
│   ├── Booking.js                 # ✅ Schema đặt chỗ và booking
│   ├── Payment.js                 # ✅ Schema thanh toán
│   ├── Review.js                  # ✅ Schema đánh giá và rating
│   └── Notification.js            # ✅ Schema thông báo
│
├── 📁 routes/                      # API route definitions
│   ├── auth.js                    # ✅ Routes đăng ký/đăng nhập
│   ├── users.js                   # ✅ Routes quản lý user
│   ├── business.js                # ✅ Routes doanh nghiệp
│   ├── packages.js                # ✅ Routes gói dịch vụ
│   ├── bookings.js                # ✅ Routes booking
│   ├── payments.js                # ✅ Routes thanh toán
│   ├── reviews.js                 # ✅ Routes đánh giá
│   ├── notifications.js           # ✅ Routes thông báo
│   ├── admin.js                   # ✅ Routes admin
│   └── reports.js                 # ✅ Routes báo cáo
│
├── 📁 utils/                       # Utility functions & services
│   ├── email.js                   # ✅ Email service với templates
│   ├── jwt.js                     # ✅ JWT token management
│   ├── upload.js                  # ✅ File upload Cloudinary
│   └── payment.js                 # ✅ MoMo payment integration
│
├── 📁 scripts/                     # Database và utility scripts
│   └── seedData.js                # ✅ Script tạo dữ liệu mẫu
│
├── 📁 uploads/                     # Temporary file storage
│   └── temp/                      # Thư mục tạm
│
├── 📄 .env.example                # ✅ Environment variables template
├── 📄 package.json                # ✅ Dependencies và scripts
├── 📄 server.js                   # ✅ Main server entry point
└── 📄 setup.md                    # ✅ Hướng dẫn cài đặt chi tiết

# =================================================================
# 🎯 TÍNH NĂNG ĐÃ HOÀN THÀNH 100%
# =================================================================

## 👥 KHÁCH HÀNG LẺ
✅ Đăng ký/đăng nhập/quản lý hồ sơ với avatar
✅ Tìm kiếm gói nuôi san hô (filter, sort, pagination)  
✅ Đặt booking trực tuyến với validation đầy đủ
✅ Thanh toán MoMo (QR code + Deep link)
✅ Theo dõi trạng thái san hô với tracking code
✅ Nhận chứng nhận PDF với QR code xác thực
✅ Đánh giá và review với upload ảnh
✅ Hệ thống thông báo real-time
✅ Export dữ liệu cá nhân (GDPR compliance)

## 🏢 DOANH NGHIỆP DU LỊCH
✅ Đăng ký hồ sơ doanh nghiệp với upload documents
✅ Quản lý thông tin doanh nghiệp và logo
✅ Hệ thống referral code và commission tracking
✅ Dashboard thống kê doanh thu và khách hàng
✅ Quản lý booking từ referral
✅ Báo cáo chi tiết và export data
✅ Tích hợp với hệ thống đánh giá

## ⚙️ QUẢN TRỊ VIÊN (ADMIN)
✅ Dashboard tổng quan với metrics chi tiết
✅ Quản lý users (CRUD, activate/deactivate)
✅ Duyệt và quản lý doanh nghiệp
✅ Quản lý gói dịch vụ (CRUD + upload images)
✅ Xử lý booking (check-in/out, reports)
✅ Quản lý thanh toán và refund
✅ Moderation reviews và phản hồi
✅ Hệ thống thông báo bulk
✅ Báo cáo analytics chi tiết
✅ Export data multiple formats

# =================================================================
# 🔧 TÍNH NĂNG KỸ THUẬT
# =================================================================

## 🔐 Authentication & Security
✅ JWT với refresh token mechanism
✅ Password hashing với bcrypt (cost 12)
✅ Rate limiting per IP và per user
✅ Role-based access control (customer/business/admin)
✅ Account lockout sau 5 lần đăng nhập sai
✅ Email verification và password reset
✅ API key authentication cho webhooks
✅ CORS, Helmet, input validation

## 💾 Database Design  
✅ 7 MongoDB schemas với relationships
✅ Optimized indexes cho performance
✅ Virtual fields và computed properties
✅ Aggregation pipelines cho analytics
✅ Text search indexing
✅ Data validation và constraints
✅ Automatic slug generation

## 📧 Email System
✅ Beautiful HTML email templates
✅ Welcome emails với branding
✅ Booking confirmations
✅ Payment notifications  
✅ Coral progress updates
✅ Password reset emails
✅ Bulk email sending với rate limiting

## 💳 Payment Integration
✅ MoMo QR Code payment
✅ MoMo Deep Link cho mobile
✅ Webhook processing tự động
✅ Payment verification và query status
✅ Refund processing
✅ Fee calculation
✅ Bank transfer fallback

## 📱 File Upload
✅ Cloudinary integration
✅ Image optimization và transformations
✅ Multiple file upload support
✅ File type và size validation
✅ Automatic cleanup old files
✅ Avatar, business logo, document upload

## 📊 Analytics & Reporting
✅ Real-time dashboard metrics
✅ Revenue và booking analytics
✅ Customer segmentation
✅ Package performance analysis
✅ Coral progress tracking
✅ Export data (JSON/CSV/Excel)
✅ Date range filtering

## 🔔 Notification System
✅ Multi-channel notifications (in-app, email, SMS)
✅ Automated notifications cho lifecycle events
✅ Bulk notification sending
✅ Notification preferences per user
✅ Priority và scheduling
✅ Analytics và tracking

# =================================================================
# 🚀 LỆNH CÀI ĐẶT VÀ CHẠY
# =================================================================

# 1. Cài đặt dependencies
npm install

# 2. Setup environment
cp .env.example .env
# Cập nhật .env với thông tin MongoDB, Cloudinary, MoMo

# 3. Khởi động MongoDB
mongod

# 4. Seed dữ liệu mẫu
npm run seed

# 5. Chạy development server
npm run dev

# 6. Kiểm tra health
curl http://localhost:5000/api/health

# =================================================================
# 🌐 API ENDPOINTS OVERVIEW
# =================================================================

Auth:        /api/auth/*           (register, login, logout, verify)
Users:       /api/users/*          (profile, avatar, preferences)  
Business:    /api/business/*       (profile, stats, customers)
Packages:    /api/packages/*       (CRUD, search, categories)
Bookings:    /api/bookings/*       (create, manage, certificates)
Payments:    /api/payments/*       (create, verify, webhooks)
Reviews:     /api/reviews/*        (CRUD, vote, flag, respond)
Notifications: /api/notifications/* (get, read, settings)
Admin:       /api/admin/*          (dashboard, management, bulk)
Reports:     /api/reports/*        (analytics, export, statistics)

# =================================================================
# ✨ SẴN SÀNG CHO FRONTEND!
# =================================================================