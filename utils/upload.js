// utils/upload.js - File upload service với Cloudinary
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// File type validation
const allowedFileTypes = {
  images: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  videos: ['video/mp4', 'video/webm', 'video/mov'],
  documents: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
};

// File size limits (in bytes)
const fileSizeLimits = {
  image: 5 * 1024 * 1024,    // 5MB
  video: 100 * 1024 * 1024,  // 100MB
  document: 10 * 1024 * 1024  // 10MB
};

// Multer configuration for temporary storage
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = join(dirname(__dirname), 'uploads', 'temp');
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + '.' + file.originalname.split('.').pop());
  }
});

// File filter function
const fileFilter = (req, file, cb) => {
  const fileType = getFileType(file.mimetype);
  
  if (!fileType) {
    return cb(new Error('Loại file không được hỗ trợ'), false);
  }
  
  // Check file size
  if (file.size > fileSizeLimits[fileType]) {
    return cb(new Error(`File ${fileType} không được vượt quá ${fileSizeLimits[fileType] / (1024 * 1024)}MB`), false);
  }
  
  cb(null, true);
};

// Get file type from mimetype
const getFileType = (mimetype) => {
  if (allowedFileTypes.images.includes(mimetype)) return 'image';
  if (allowedFileTypes.videos.includes(mimetype)) return 'video';
  if (allowedFileTypes.documents.includes(mimetype)) return 'document';
  return null;
};

// Create multer instance
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: Math.max(...Object.values(fileSizeLimits))
  }
});

// Upload to Cloudinary
export const uploadToCloudinary = async (filePath, options = {}) => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: options.folder || 'coral-farm',
      public_id: options.public_id,
      resource_type: options.resource_type || 'auto',
      transformation: options.transformation,
      tags: options.tags
    });
    
    // Delete temporary file
    await fs.unlink(filePath).catch(() => {});
    
    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      size: result.bytes
    };
  } catch (error) {
    // Delete temporary file on error
    await fs.unlink(filePath).catch(() => {});
    throw error;
  }
};

// Upload multiple files
export const uploadMultipleToCloudinary = async (files, options = {}) => {
  const uploadPromises = files.map(file => 
    uploadToCloudinary(file.path, {
      ...options,
      public_id: options.public_id ? `${options.public_id}_${Date.now()}` : undefined
    })
  );
  
  try {
    const results = await Promise.allSettled(uploadPromises);
    return results.map((result, index) => ({
      originalname: files[index].originalname,
      success: result.status === 'fulfilled',
      data: result.status === 'fulfilled' ? result.value : null,
      error: result.status === 'rejected' ? result.reason.message : null
    }));
  } catch (error) {
    throw error;
  }
};

// Delete from Cloudinary
export const deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result.result === 'ok';
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    return false;
  }
};

// Generate image transformations
export const generateImageTransformations = () => ({
  thumbnail: [
    { width: 300, height: 200, crop: 'fill', quality: 'auto', format: 'webp' }
  ],
  medium: [
    { width: 800, height: 600, crop: 'limit', quality: 'auto', format: 'webp' }
  ],
  large: [
    { width: 1200, height: 800, crop: 'limit', quality: 'auto', format: 'webp' }
  ],
  avatar: [
    { width: 150, height: 150, crop: 'fill', gravity: 'face', quality: 'auto', format: 'webp' }
  ]
});

// Upload service class
export class UploadService {
  constructor() {
    this.cloudinary = cloudinary;
  }
  
  // Upload single image with transformations
  async uploadImage(file, folder = 'images', transformations = null) {
    const options = {
      folder: `coral-farm/${folder}`,
      resource_type: 'image',
      transformation: transformations || generateImageTransformations().medium
    };
    
    return await uploadToCloudinary(file.path, options);
  }
  
  // Upload video
  async uploadVideo(file, folder = 'videos') {
    const options = {
      folder: `coral-farm/${folder}`,
      resource_type: 'video'
    };
    
    return await uploadToCloudinary(file.path, options);
  }
  
  // Upload document
  async uploadDocument(file, folder = 'documents') {
    const options = {
      folder: `coral-farm/${folder}`,
      resource_type: 'raw'
    };
    
    return await uploadToCloudinary(file.path, options);
  }
  
  // Upload package images
  async uploadPackageImages(files) {
    const results = await uploadMultipleToCloudinary(files, {
      folder: 'coral-farm/packages',
      transformation: generateImageTransformations().large
    });
    
    return results.filter(result => result.success).map(result => ({
      url: result.data.url,
      publicId: result.data.publicId,
      width: result.data.width,
      height: result.data.height,
      alt: '',
      isPrimary: false
    }));
  }
  
  // Upload user avatar
  async uploadAvatar(file, userId) {
    const options = {
      folder: 'coral-farm/avatars',
      public_id: `avatar_${userId}`,
      transformation: generateImageTransformations().avatar,
      overwrite: true
    };
    
    return await uploadToCloudinary(file.path, options);
  }
  
  // Upload business logo
  async uploadBusinessLogo(file, businessId) {
    const options = {
      folder: 'coral-farm/business/logos',
      public_id: `logo_${businessId}`,
      transformation: [
        { width: 400, height: 400, crop: 'limit', quality: 'auto', format: 'png' }
      ],
      overwrite: true
    };
    
    return await uploadToCloudinary(file.path, options);
  }
  
  // Upload coral progress images
  async uploadCoralProgress(files, trackingCode) {
    const results = await uploadMultipleToCloudinary(files, {
      folder: 'coral-farm/coral-progress',
      tags: [`tracking_${trackingCode}`, 'coral-progress'],
      transformation: generateImageTransformations().large
    });
    
    return results.filter(result => result.success).map(result => ({
      url: result.data.url,
      publicId: result.data.publicId,
      caption: '',
      uploadedAt: new Date()
    }));
  }
  
  // Clean up old files
  async cleanupOldFiles(folder, days = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      
      const { resources } = await this.cloudinary.api.resources({
        type: 'upload',
        prefix: folder,
        max_results: 500
      });
      
      const oldFiles = resources.filter(resource => {
        const createdAt = new Date(resource.created_at);
        return createdAt < cutoffDate;
      });
      
      if (oldFiles.length > 0) {
        const publicIds = oldFiles.map(file => file.public_id);
        await this.cloudinary.api.delete_resources(publicIds);
        console.log(`Cleaned up ${oldFiles.length} old files from ${folder}`);
      }
      
      return oldFiles.length;
    } catch (error) {
      console.error('Cleanup error:', error);
      return 0;
    }
  }
}

// Create singleton instance
export const uploadService = new UploadService();

// Middleware for handling upload errors
export const handleUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    let message = 'Lỗi upload file';
    
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File quá lớn';
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Quá nhiều file';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Trường file không hợp lệ';
        break;
    }
    
    return res.status(400).json({
      success: false,
      message
    });
  }
  
  if (error.message) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
  
  next(error);
};