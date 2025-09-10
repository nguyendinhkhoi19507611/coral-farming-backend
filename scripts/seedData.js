// scripts/seedData.js - Database seeding script
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Business from '../models/Business.js';
import Package from '../models/Package.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Review from '../models/Review.js';

dotenv.config();

// Sample data
const sampleUsers = [
  {
    firstName: 'Nguyen',
    lastName: 'Van A',
    email: 'admin@coralfarm.vn',
    phone: '0901234567',
    password: 'admin123',
    role: 'admin',
    isActive: true,
    isEmailVerified: true
  },
  {
    firstName: 'Tran',
    lastName: 'Thi B',
    email: 'customer1@example.com',
    phone: '0901234568',
    password: 'customer123',
    role: 'customer',
    isActive: true,
    isEmailVerified: true,
    interests: ['marine-conservation', 'diving'],
    address: {
      street: '123 Nguyen Hue',
      city: 'Ho Chi Minh City',
      province: 'Ho Chi Minh',
      country: 'Vietnam'
    }
  },
  {
    firstName: 'Le',
    lastName: 'Van C',
    email: 'business1@example.com',
    phone: '0901234569',
    password: 'business123',
    role: 'business',
    isActive: true,
    isEmailVerified: true
  }
];

const samplePackages = [
  {
    name: 'Gói Nuôi Trồng San Hô Cơ Bản',
    description: 'Trải nghiệm nuôi trồng san hô cho người mới bắt đầu. Bao gồm hướng dẫn chi tiết, theo dõi tiến độ và chứng nhận bảo tồn.',
    shortDescription: 'Gói cơ bản dành cho người mới bắt đầu với san hô',
    price: 500000,
    category: 'coral-farming',
    packageType: 'individual',
    coralDetails: {
      species: [
        {
          name: 'San hô não',
          scientificName: 'Acropora cervicornis',
          description: 'Loài san hô nhanh lớn, dễ nuôi trồng',
          quantity: 5,
          expectedGrowthRate: '2-3cm/tháng',
          conservationStatus: 'vulnerable'
        }
      ],
      farmingMethod: 'fragment-transplantation',
      expectedDuration: 6
    },
    location: {
      name: 'Vùng biển Nha Trang',
      coordinates: {
        latitude: 12.2388,
        longitude: 109.1967
      },
      depth: { min: 8, max: 15 },
      province: 'Khanh Hoa',
      marineProtectedArea: true,
      accessibility: 'moderate'
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1583212292454-1fe6229603b7',
        alt: 'San hô não đang phát triển',
        isPrimary: true
      }
    ],
    features: [
      { name: 'Hướng dẫn chi tiết', description: 'Video và tài liệu hướng dẫn', icon: 'book-open', included: true },
      { name: 'Theo dõi tiến độ', description: 'Báo cáo hàng tháng với ảnh', icon: 'trending-up', included: true },
      { name: 'Chứng nhận', description: 'Chứng nhận bảo tồn biển', icon: 'award', included: true },
      { name: 'Hỗ trợ 24/7', description: 'Tư vấn và hỗ trợ kỹ thuật', icon: 'phone', included: true }
    ],
    availability: {
      isActive: true,
      maxParticipants: 20,
      minParticipants: 1,
      advanceBookingDays: 3
    },
    status: 'active',
    featured: true,
    priority: 10,
    tags: ['beginner', 'coral-farming', 'nha-trang', 'conservation'],
    environmentalImpact: {
      co2Offset: 50,
      biodiversityIndex: 7.5,
      waterQualityImprovement: 'Tăng 15% độ trong của nước',
      habitatArea: 10
    }
  },
  {
    name: 'Trải Nghiệm Lặn Ngắm San Hô',
    description: 'Chương trình lặn ngắm san hô kết hợp với hoạt động bảo tồn. Phù hợp cho gia đình và nhóm bạn.',
    shortDescription: 'Lặn ngắm san hô và tham gia bảo tồn',
    price: 800000,
    originalPrice: 1000000,
    category: 'diving-experience',
    packageType: 'group',
    coralDetails: {
      species: [
        {
          name: 'San hô bàn',
          scientificName: 'Acropora hyacinthus',
          description: 'San hô hình bàn, tạo môi trường sống cho nhiều loài cá',
          quantity: 3,
          expectedGrowthRate: '1-2cm/tháng',
          conservationStatus: 'near-threatened'
        }
      ],
      farmingMethod: 'nursery-grown',
      expectedDuration: 4
    },
    location: {
      name: 'Đảo Hòn Mun, Nha Trang',
      coordinates: {
        latitude: 12.1636,
        longitude: 109.2497
      },
      depth: { min: 5, max: 12 },
      province: 'Khanh Hoa',
      marineProtectedArea: true,
      accessibility: 'easy'
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1559827260-dc66d52bef19',
        alt: 'Lặn ngắm san hô tại Hòn Mun',
        isPrimary: true
      }
    ],
    features: [
      { name: 'Thiết bị lặn', description: 'Đầy đủ thiết bị lặn chuyên nghiệp', icon: 'mask', included: true },
      { name: 'Hướng dẫn viên', description: 'Hướng dẫn viên có chứng chỉ', icon: 'user-check', included: true },
      { name: 'Ảnh kỷ niệm', description: 'Chụp ảnh dưới nước miễn phí', icon: 'camera', included: true },
      { name: 'Bữa trưa', description: 'Bữa trưa hải sản tươi sống', icon: 'utensils', included: true }
    ],
    availability: {
      isActive: true,
      maxParticipants: 15,
      minParticipants: 4,
      advanceBookingDays: 2
    },
    status: 'active',
    featured: true,
    priority: 8,
    tags: ['diving', 'experience', 'group', 'hon-mun'],
    terms: {
      ageRestrictions: {
        minimumAge: 12,
        maximumAge: 65,
        requiresGuardian: true
      },
      healthRequirements: 'Không có vấn đề tim mạch, hô hấp',
      cancellationPolicy: 'Hủy miễn phí trước 24h',
      weatherPolicy: 'Hoãn khi thời tiết xấu'
    }
  }
];

// Database connection
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected for seeding...');
  } catch (error) {
    console.error('Database connection error:', error);
    process.exit(1);
  }
};

// Clear existing data
const clearData = async () => {
  try {
    await Promise.all([
      User.deleteMany({}),
      Business.deleteMany({}),
      Package.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      Review.deleteMany({})
    ]);
    console.log('✅ Cleared existing data');
  } catch (error) {
    console.error('Error clearing data:', error);
  }
};

// Seed users
const seedUsers = async () => {
  try {
    const users = await User.create(sampleUsers);
    console.log(`✅ Created ${users.length} users`);
    return users;
  } catch (error) {
    console.error('Error seeding users:', error);
    throw error;
  }
};

// Seed business
const seedBusiness = async (users) => {
  try {
    const businessUser = users.find(u => u.role === 'business');
    if (!businessUser) return null;

    const businessData = {
      businessName: 'Ocean Adventures Tour',
      businessType: 'tour-operator',
      taxId: '0123456789',
      businessLicense: 'GP-001-2024',
      contactPerson: {
        name: 'Le Van C',
        position: 'General Manager',
        phone: '0901234569',
        email: 'business1@example.com'
      },
      address: {
        street: '456 Tran Hung Dao',
        city: 'Nha Trang',
        province: 'Khanh Hoa',
        country: 'Vietnam'
      },
      userId: businessUser._id,
      description: 'Công ty tour du lịch biển chuyên nghiệp với 10 năm kinh nghiệm',
      website: 'https://oceanadventures.vn',
      status: 'approved',
      partnershipLevel: 'silver',
      commissionRate: 0.15
    };

    const business = await Business.create(businessData);
    console.log('✅ Created business profile');
    return business;
  } catch (error) {
    console.error('Error seeding business:', error);
    throw error;
  }
};

// Seed packages
const seedPackages = async (users) => {
  try {
    const adminUser = users.find(u => u.role === 'admin');
    if (!adminUser) throw new Error('Admin user not found');

    const packagesWithCreator = samplePackages.map(pkg => ({
      ...pkg,
      createdBy: adminUser._id
    }));

    const packages = await Package.create(packagesWithCreator);
    console.log(`✅ Created ${packages.length} packages`);
    return packages;
  } catch (error) {
    console.error('Error seeding packages:', error);
    throw error;
  }
};

// Seed sample bookings
const seedBookings = async (users, packages, business) => {
  try {
    const customerUser = users.find(u => u.role === 'customer');
    if (!customerUser || packages.length === 0) return [];

    // Tạo booking number thủ công
    const today = new Date();
    const dateStr = today.getFullYear().toString() + 
                   (today.getMonth() + 1).toString().padStart(2, '0') + 
                   today.getDate().toString().padStart(2, '0');
    const bookingNumber = `CF-${dateStr}-00001`;

    const sampleBookings = [
      {
        bookingNumber: bookingNumber,
        userId: customerUser._id,
        packageId: packages[0]._id,
        businessId: business?._id,
        contactInfo: {
          firstName: customerUser.firstName,
          lastName: customerUser.lastName,
          email: customerUser.email,
          phone: customerUser.phone,
          address: customerUser.address
        },
        bookingDetails: {
          scheduledDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
          participantCount: 2,
          participants: [
            {
              fullName: 'Tran Thi B',
              age: 28,
              gender: 'female'
            },
            {
              fullName: 'Nguyen Van D',
              age: 30,
              gender: 'male'
            }
          ],
          specialRequests: 'Cần hỗ trợ cho người mới học lặn'
        },
        pricing: {
          basePrice: packages[0].price * 2,
          discount: { amount: 0, type: 'fixed' },
          taxes: { amount: packages[0].price * 2 * 0.1, rate: 0.1 },
          totalAmount: packages[0].price * 2 + (packages[0].price * 2 * 0.1),
          currency: 'VND'
        },
        payment: {
          method: 'momo',
          status: 'completed'
        },
        status: 'completed',
        coralAssignment: {
          farmingArea: packages[0].location.name,
          coralSpecies: packages[0].coralDetails.species.map(s => s.name),
          coordinates: packages[0].location.coordinates,
          assignedAt: new Date(),
          expectedCompletionDate: new Date(Date.now() + 6 * 30 * 24 * 60 * 60 * 1000),
          trackingCode: `CR-${dateStr}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`
        }
      }
    ];

    const bookings = await Booking.create(sampleBookings);
    console.log(`✅ Created ${bookings.length} sample bookings`);
    return bookings;
  } catch (error) {
    console.error('Error seeding bookings:', error);
    throw error;
  }
};

// Seed sample payments
const seedPayments = async (users, bookings) => {
  try {
    if (bookings.length === 0) return [];

    const samplePayments = bookings.map(booking => ({
      transactionId: `CF${Date.now()}${Math.random().toString(36).substr(2, 4).toUpperCase()}`,
      bookingId: booking._id,
      userId: booking.userId,
      amount: booking.pricing.totalAmount,
      currency: 'VND',
      paymentMethod: {
        type: 'momo',
        provider: 'MoMo'
      },
      status: 'completed',
      completedAt: new Date(),
      gatewayResponse: {
        responseCode: '0',
        responseMessage: 'Success',
        transactionNo: `MOMO${Date.now()}`,
        paymentTime: new Date()
      },
      fees: {
        gatewayFee: Math.round(booking.pricing.totalAmount * 0.025),
        serviceFee: 0,
        totalFees: Math.round(booking.pricing.totalAmount * 0.025)
      }
    }));

    const payments = await Payment.create(samplePayments);
    console.log(`✅ Created ${payments.length} sample payments`);
    return payments;
  } catch (error) {
    console.error('Error seeding payments:', error);
    throw error;
  }
};

// Seed sample reviews
const seedReviews = async (users, packages, bookings) => {
  try {
    if (bookings.length === 0) return [];

    const customerUser = users.find(u => u.role === 'customer');
    if (!customerUser) return [];

    const sampleReviews = [
      {
        userId: customerUser._id,
        packageId: packages[0]._id,
        bookingId: bookings[0]._id,
        rating: {
          overall: 5,
          criteria: {
            service: 5,
            value: 4,
            experience: 5,
            staff: 5,
            environment: 5
          }
        },
        title: 'Trải nghiệm tuyệt vời!',
        comment: 'Chuyến trải nghiệm nuôi trồng san hô thật sự tuyệt vời. Đội ngũ hướng dẫn rất chuyên nghiệp và nhiệt tình. Tôi đã học được rất nhiều về bảo tồn biển và cảm thấy mình đã đóng góp cho môi trường. Chắc chắn sẽ quay lại!',
        experienceDetails: {
          visitDate: bookings[0].bookingDetails.scheduledDate,
          groupSize: 2,
          weather: 'excellent',
          highlights: ['Nhìn thấy san hô phát triển', 'Học được nhiều kiến thức', 'Đội ngũ tuyệt vời'],
          improvements: ['Có thể thêm thời gian trải nghiệm']
        },
        status: 'approved',
        verified: true
      }
    ];

    const reviews = await Review.create(sampleReviews);
    console.log(`✅ Created ${reviews.length} sample reviews`);

    // Update package stats
    for (const review of reviews) {
      await Package.findByIdAndUpdate(review.packageId, {
        $inc: {
          'stats.totalReviews': 1,
          'stats.totalBookings': 1
        },
        $set: {
          'stats.averageRating': review.rating.overall
        }
      });
    }

    return reviews;
  } catch (error) {
    console.error('Error seeding reviews:', error);
    throw error;
  }
};

// Main seeding function
const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Connect to database
    await connectDB();
    
    // Clear existing data
    await clearData();
    
    // Seed data in order
    console.log('📝 Seeding users...');
    const users = await seedUsers();
    
    console.log('🏢 Seeding business...');
    const business = await seedBusiness(users);
    
    console.log('📦 Seeding packages...');
    const packages = await seedPackages(users);
    
    console.log('📅 Seeding bookings...');
    const bookings = await seedBookings(users, packages, business);
    
    console.log('💳 Seeding payments...');
    const payments = await seedPayments(users, bookings);
    
    console.log('⭐ Seeding reviews...');
    const reviews = await seedReviews(users, packages, bookings);
    
    console.log('\n🎉 Database seeding completed successfully!');
    console.log(`📊 Summary:`);
    console.log(`   - Users: ${users.length}`);
    console.log(`   - Businesses: ${business ? 1 : 0}`);
    console.log(`   - Packages: ${packages.length}`);
    console.log(`   - Bookings: ${bookings.length}`);
    console.log(`   - Payments: ${payments.length}`);
    console.log(`   - Reviews: ${reviews.length}`);
    
    console.log('\n🔐 Sample login credentials:');
    console.log('   Admin: admin@coralfarm.vn / admin123');
    console.log('   Customer: customer1@example.com / customer123');
    console.log('   Business: business1@example.com / business123');
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
};

// Run seeding if called directly
seedDatabase();

export default seedDatabase;