// middleware/notFound.js - 404 Not Found handler
export const notFound = (req, res, next) => {
  const message = `Route ${req.originalUrl} không tồn tại trên server này!`;
  
  res.status(404).json({
    success: false,
    message,
    availableRoutes: {
      auth: '/api/auth',
      users: '/api/users',
      packages: '/api/packages',
      bookings: '/api/bookings',
      payments: '/api/payments',
      admin: '/api/admin',
      business: '/api/business',
      reviews: '/api/reviews',
      reports: '/api/reports',
      notifications: '/api/notifications'
    }
  });
};