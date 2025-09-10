// controllers/packageController.js - Package management controller
import { validationResult } from 'express-validator';
import Package from '../models/Package.js';
import { createError } from '../middleware/errorHandler.js';
import { uploadService } from '../utils/upload.js';

// Get all packages with filtering and pagination
export const getAllPackages = async (req, res, next) => {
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

    const {
      page = 1,
      limit = 12,
      category,
      packageType,
      province,
      minPrice,
      maxPrice,
      featured,
      status = 'active',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = { status };
    
    if (category) query.category = category;
    if (packageType) query.packageType = packageType;
    if (province) query['location.province'] = new RegExp(province, 'i');
    if (featured !== undefined) query.featured = featured === 'true';
    
    // Price range filter
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = parseFloat(minPrice);
      if (maxPrice) query.price.$lte = parseFloat(maxPrice);
    }

    // Sort options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    // Add secondary sort for consistency
    if (sortBy !== 'createdAt') {
      sortOptions.createdAt = -1;
    }

    // Execute query with pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [packages, total] = await Promise.all([
      Package.find(query)
        .populate('createdBy', 'firstName lastName')
        .sort(sortOptions)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Package.countDocuments(query)
    ]);

    // Calculate pagination info
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    res.status(200).json({
      success: true,
      data: {
        packages,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalItems: total,
          itemsPerPage: parseInt(limit),
          hasNextPage,
          hasPrevPage
        }
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get package by ID
export const getPackageById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const package_ = await Package.findById(id)
      .populate('createdBy', 'firstName lastName')
      .populate('lastModifiedBy', 'firstName lastName');

    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    // If not admin and package is not active, don't show
    if (package_.status !== 'active' && (!req.user || req.user.role !== 'admin')) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    res.status(200).json({
      success: true,
      data: { package: package_ }
    });

  } catch (error) {
    next(error);
  }
};

// Get package by slug
export const getPackageBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const package_ = await Package.findBySlug(slug)
      .populate('createdBy', 'firstName lastName');

    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    res.status(200).json({
      success: true,
      data: { package: package_ }
    });

  } catch (error) {
    next(error);
  }
};

// Search packages
export const searchPackages = async (req, res, next) => {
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

    const {
      q,
      category,
      packageType,
      province,
      minPrice,
      maxPrice,
      page = 1,
      limit = 12
    } = req.query;

    // Build search filters
    const filters = { status: 'active' };
    
    if (category) filters.category = category;
    if (packageType) filters.packageType = packageType;
    if (province) filters['location.province'] = new RegExp(province, 'i');
    
    // Price range
    if (minPrice || maxPrice) {
      filters.price = {};
      if (minPrice) filters.price.$gte = parseFloat(minPrice);
      if (maxPrice) filters.price.$lte = parseFloat(maxPrice);
    }

    let packages;
    let total;

    if (q) {
      // Text search
      packages = await Package.searchPackages(q, filters)
        .populate('createdBy', 'firstName lastName')
        .skip((page - 1) * limit)
        .limit(parseInt(limit));
      
      total = await Package.searchPackages(q, filters).countDocuments();
    } else {
      // Regular filtering
      packages = await Package.find(filters)
        .populate('createdBy', 'firstName lastName')
        .sort({ featured: -1, priority: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit));
      
      total = await Package.countDocuments(filters);
    }

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      data: {
        packages,
        searchQuery: q,
        filters: {
          category,
          packageType,
          province,
          minPrice,
          maxPrice
        },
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

// Get featured packages
export const getFeaturedPackages = async (req, res, next) => {
  try {
    const { limit = 6 } = req.query;

    const packages = await Package.find({
      status: 'active',
      featured: true
    })
      .populate('createdBy', 'firstName lastName')
      .sort({ priority: -1, 'stats.averageRating': -1 })
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      data: { packages }
    });

  } catch (error) {
    next(error);
  }
};

// Get packages by category
export const getPackagesByCategory = async (req, res, next) => {
  try {
    const { category } = req.params;
    const { limit = 10 } = req.query;

    const packages = await Package.findByCategory(category, parseInt(limit));

    res.status(200).json({
      success: true,
      data: { 
        packages,
        category
      }
    });

  } catch (error) {
    next(error);
  }
};

// Get package statistics
export const getPackageStats = async (req, res, next) => {
  try {
    const [
      totalPackages,
      activePackages,
      categoryStats,
      typeStats,
      provinceStats
    ] = await Promise.all([
      Package.countDocuments(),
      Package.countDocuments({ status: 'active' }),
      Package.aggregate([
        { $match: { status: 'active' } },
        { 
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            avgPrice: { $avg: '$price' },
            avgRating: { $avg: '$stats.averageRating' }
          }
        },
        { $sort: { count: -1 } }
      ]),
      Package.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$packageType',
            count: { $sum: 1 },
            avgPrice: { $avg: '$price' }
          }
        },
        { $sort: { count: -1 } }
      ]),
      Package.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$location.province',
            count: { $sum: 1 },
            avgPrice: { $avg: '$price' }
          }
        },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ])
    ]);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalPackages,
          activePackages,
          inactivePackages: totalPackages - activePackages
        },
        categoryStats,
        typeStats,
        provinceStats
      }
    });

  } catch (error) {
    next(error);
  }
};

// Create new package (Admin only)
export const createPackage = async (req, res, next) => {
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

    const packageData = {
      ...req.body,
      createdBy: req.user.id,
      status: 'draft' // New packages start as draft
    };

    const package_ = await Package.create(packageData);

    // Populate creator info
    await package_.populate('createdBy', 'firstName lastName');

    res.status(201).json({
      success: true,
      message: 'Tạo gói dịch vụ thành công',
      data: { package: package_ }
    });

  } catch (error) {
    next(error);
  }
};

// Update package (Admin only)
export const updatePackage = async (req, res, next) => {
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

    const package_ = await Package.findById(id);
    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    // Update package
    const updatedPackage = await Package.findByIdAndUpdate(
      id,
      {
        ...req.body,
        lastModifiedBy: req.user.id
      },
      { new: true, runValidators: true }
    ).populate('createdBy lastModifiedBy', 'firstName lastName');

    res.status(200).json({
      success: true,
      message: 'Cập nhật gói dịch vụ thành công',
      data: { package: updatedPackage }
    });

  } catch (error) {
    next(error);
  }
};

// Delete package (Admin only)
export const deletePackage = async (req, res, next) => {
  try {
    const { id } = req.params;

    const package_ = await Package.findById(id);
    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    // Check if package has bookings (don't allow deletion if has bookings)
    const hasBookings = package_.stats.totalBookings > 0;
    if (hasBookings) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa gói dịch vụ đã có đặt chỗ. Vui lòng đặt trạng thái không hoạt động thay thế.'
      });
    }

    await Package.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Xóa gói dịch vụ thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Upload package images
export const uploadPackageImages = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn ít nhất một hình ảnh'
      });
    }

    const package_ = await Package.findById(id);
    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    // Upload images to Cloudinary
    const uploadedImages = await uploadService.uploadPackageImages(req.files);

    if (uploadedImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tải lên hình ảnh'
      });
    }

    // Add images to package
    package_.images.push(...uploadedImages);
    
    // Set first image as primary if no primary image exists
    if (!package_.images.some(img => img.isPrimary) && uploadedImages.length > 0) {
      package_.images[package_.images.length - uploadedImages.length].isPrimary = true;
    }

    await package_.save();

    res.status(200).json({
      success: true,
      message: `Tải lên ${uploadedImages.length} hình ảnh thành công`,
      data: { 
        uploadedImages,
        totalImages: package_.images.length
      }
    });

  } catch (error) {
    next(error);
  }
};

// Delete package image
export const deletePackageImage = async (req, res, next) => {
  try {
    const { id, imageId } = req.params;

    const package_ = await Package.findById(id);
    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    // Find image by publicId
    const imageIndex = package_.images.findIndex(img => img.publicId === imageId);
    if (imageIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy hình ảnh'
      });
    }

    const imageToDelete = package_.images[imageIndex];
    
    // Delete from Cloudinary
    await uploadService.deleteFromCloudinary(imageToDelete.publicId);

    // Remove from package
    package_.images.splice(imageIndex, 1);

    // If deleted image was primary, set another as primary
    if (imageToDelete.isPrimary && package_.images.length > 0) {
      package_.images[0].isPrimary = true;
    }

    await package_.save();

    res.status(200).json({
      success: true,
      message: 'Xóa hình ảnh thành công'
    });

  } catch (error) {
    next(error);
  }
};

// Update package availability
export const updatePackageAvailability = async (req, res, next) => {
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
    const availabilityData = req.body;

    const package_ = await Package.findByIdAndUpdate(
      id,
      { 
        availability: {
          ...availabilityData
        },
        lastModifiedBy: req.user.id
      },
      { new: true, runValidators: true }
    );

    if (!package_) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy gói dịch vụ'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Cập nhật tình trạng gói dịch vụ thành công',
      data: { 
        availability: package_.availability
      }
    });

  } catch (error) {
    next(error);
  }
};