// utils/payment.js - Payment gateway integration (MoMo)
import crypto from 'crypto';
import axios from 'axios';

// MoMo payment configuration
const MOMO_CONFIG = {
  partnerCode: process.env.MOMO_PARTNER_CODE,
  accessKey: process.env.MOMO_ACCESS_KEY,
  secretKey: process.env.MOMO_SECRET_KEY,
  endpoint: process.env.MOMO_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api/create'
};

// Create MoMo signature
const createMoMoSignature = (rawSignature) => {
  return crypto.createHmac('sha256', MOMO_CONFIG.secretKey)
    .update(rawSignature)
    .digest('hex');
};

// MoMo Payment Service
export class MoMoPaymentService {
  constructor() {
    this.partnerCode = MOMO_CONFIG.partnerCode;
    this.accessKey = MOMO_CONFIG.accessKey;
    this.secretKey = MOMO_CONFIG.secretKey;
    this.endpoint = MOMO_CONFIG.endpoint;
  }

  // Create payment request
  async createPayment({
    orderId,
    amount,
    orderInfo,
    redirectUrl,
    ipnUrl,
    extraData = '',
    requestType = 'captureWallet',
    autoCapture = true,
    lang = 'vi'
  }) {
    try {
      const requestId = orderId;
      
      // Create raw signature
      const rawSignature = `accessKey=${this.accessKey}&amount=${amount}&extraData=${extraData}&ipnUrl=${ipnUrl}&orderId=${orderId}&orderInfo=${orderInfo}&partnerCode=${this.partnerCode}&redirectUrl=${redirectUrl}&requestId=${requestId}&requestType=${requestType}`;
      
      const signature = createMoMoSignature(rawSignature);
      
      const requestBody = {
        partnerCode: this.partnerCode,
        partnerName: 'Coral Farm',
        storeId: 'CoralFarmStore',
        requestId,
        amount,
        orderId,
        orderInfo,
        redirectUrl,
        ipnUrl,
        lang,
        requestType,
        autoCapture,
        extraData,
        signature
      };

      console.log('MoMo payment request:', JSON.stringify(requestBody, null, 2));

      const response = await axios.post(this.endpoint, requestBody, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      console.log('MoMo response:', JSON.stringify(response.data, null, 2));

      if (response.data.resultCode === 0) {
        return {
          success: true,
          payUrl: response.data.payUrl,
          qrCodeUrl: response.data.qrCodeUrl,
          deeplink: response.data.deeplink,
          deeplinkMiniApp: response.data.deeplinkMiniApp,
          transactionId: orderId,
          message: response.data.message
        };
      } else {
        return {
          success: false,
          message: response.data.message || 'Tạo thanh toán thất bại',
          errorCode: response.data.resultCode
        };
      }

    } catch (error) {
      console.error('MoMo payment creation error:', error);
      return {
        success: false,
        message: 'Lỗi kết nối đến cổng thanh toán',
        error: error.message
      };
    }
  }

  // Verify IPN (Instant Payment Notification)
  verifyIPN(ipnData) {
    try {
      const {
        partnerCode,
        orderId,
        requestId,
        amount,
        orderInfo,
        orderType,
        transId,
        resultCode,
        message,
        payType,
        responseTime,
        extraData,
        signature
      } = ipnData;

      // Create signature for verification
      const rawSignature = `accessKey=${this.accessKey}&amount=${amount}&extraData=${extraData}&message=${message}&orderId=${orderId}&orderInfo=${orderInfo}&orderType=${orderType}&partnerCode=${partnerCode}&payType=${payType}&requestId=${requestId}&responseTime=${responseTime}&resultCode=${resultCode}&transId=${transId}`;
      
      const expectedSignature = createMoMoSignature(rawSignature);

      const isValid = signature === expectedSignature;

      return {
        isValid,
        data: {
          orderId,
          transId,
          amount: parseInt(amount),
          resultCode: parseInt(resultCode),
          message,
          payType,
          responseTime,
          isSuccess: resultCode === '0'
        }
      };

    } catch (error) {
      console.error('MoMo IPN verification error:', error);
      return {
        isValid: false,
        error: error.message
      };
    }
  }

  // Query transaction status
  async queryTransactionStatus(orderId) {
    try {
      const requestId = orderId + '_query';
      const rawSignature = `accessKey=${this.accessKey}&orderId=${orderId}&partnerCode=${this.partnerCode}&requestId=${requestId}`;
      const signature = createMoMoSignature(rawSignature);

      const requestBody = {
        partnerCode: this.partnerCode,
        requestId,
        orderId,
        signature,
        lang: 'vi'
      };

      const queryEndpoint = process.env.MOMO_QUERY_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api/query';
      
      const response = await axios.post(queryEndpoint, requestBody, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      return {
        success: response.data.resultCode === 0,
        data: response.data
      };

    } catch (error) {
      console.error('MoMo query transaction error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Refund transaction
  async refundTransaction({
    orderId,
    amount,
    transId,
    description = 'Hoàn tiền đơn hàng'
  }) {
    try {
      const refundId = `RF_${orderId}_${Date.now()}`;
      const rawSignature = `accessKey=${this.accessKey}&amount=${amount}&description=${description}&orderId=${orderId}&partnerCode=${this.partnerCode}&refundId=${refundId}&transId=${transId}`;
      const signature = createMoMoSignature(rawSignature);

      const requestBody = {
        partnerCode: this.partnerCode,
        orderId,
        refundId,
        amount,
        transId,
        description,
        signature
      };

      const refundEndpoint = process.env.MOMO_REFUND_ENDPOINT || 'https://test-payment.momo.vn/v2/gateway/api/refund';
      
      const response = await axios.post(refundEndpoint, requestBody, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      return {
        success: response.data.resultCode === 0,
        data: response.data,
        refundId
      };

    } catch (error) {
      console.error('MoMo refund error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

// Bank Transfer Service (for manual bank transfer)
export class BankTransferService {
  constructor() {
    this.bankInfo = {
      bankName: 'Ngân hàng TMCP Á Châu (ACB)',
      accountNumber: '123456789',
      accountHolder: 'CONG TY CORAL FARM',
      branch: 'Chi nhánh Hồ Chí Minh'
    };
  }

  // Generate bank transfer info
  generateTransferInfo(bookingData) {
    const transferCode = `CF${bookingData.bookingNumber}`;
    
    return {
      ...this.bankInfo,
      amount: bookingData.pricing.totalAmount,
      transferContent: `${transferCode} ${bookingData.contactInfo.phone}`,
      transferCode,
      qrCode: this.generateQRCode(bookingData),
      instructions: [
        'Chuyển khoản chính xác số tiền và nội dung chuyển khoản',
        'Sau khi chuyển khoản, hệ thống sẽ tự động xác nhận trong 5-10 phút',
        'Nếu không tự động xác nhận, vui lòng liên hệ hotline'
      ]
    };
  }

  // Generate QR code for bank transfer (simplified)
  generateQRCode(bookingData) {
    const qrData = {
      bankId: '970416', // ACB bank ID
      accountNo: this.bankInfo.accountNumber,
      amount: bookingData.pricing.totalAmount,
      addInfo: `CF${bookingData.bookingNumber} ${bookingData.contactInfo.phone}`
    };
    
    // In production, use a proper QR code generation service
    return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(JSON.stringify(qrData))}`;
  }

  // Verify bank transfer (mock - in production, integrate with bank API)
  async verifyTransfer(transferInfo) {
    // This is a mock implementation
    // In production, integrate with bank's API to verify transfers
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          success: Math.random() > 0.3, // 70% success rate for demo
          transactionId: `BT_${Date.now()}`,
          amount: transferInfo.amount,
          transferTime: new Date()
        });
      }, 2000);
    });
  }
}

// Payment service factory
export class PaymentService {
  constructor() {
    this.momoService = new MoMoPaymentService();
    this.bankTransferService = new BankTransferService();
  }

  // Create payment based on method
  async createPayment(paymentData, method = 'momo') {
    const baseUrls = {
      redirectUrl: `${process.env.FRONTEND_URL}/payment/callback`,
      ipnUrl: `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/payments/webhook`
    };

    switch (method.toLowerCase()) {
      case 'momo':
        return await this.momoService.createPayment({
          orderId: paymentData.transactionId,
          amount: paymentData.amount,
          orderInfo: paymentData.orderInfo,
          ...baseUrls
        });

      case 'bank-transfer':
        return {
          success: true,
          method: 'bank-transfer',
          transferInfo: this.bankTransferService.generateTransferInfo(paymentData)
        };

      default:
        throw new Error('Phương thức thanh toán không được hỗ trợ');
    }
  }

  // Verify payment callback
  async verifyPaymentCallback(method, callbackData) {
    switch (method.toLowerCase()) {
      case 'momo':
        return this.momoService.verifyIPN(callbackData);

      case 'bank-transfer':
        return await this.bankTransferService.verifyTransfer(callbackData);

      default:
        throw new Error('Phương thức thanh toán không được hỗ trợ');
    }
  }

  // Process refund
  async processRefund(paymentData, refundAmount, reason) {
    switch (paymentData.paymentMethod.type) {
      case 'momo':
        return await this.momoService.refundTransaction({
          orderId: paymentData.transactionId,
          amount: refundAmount,
          transId: paymentData.gatewayResponse.transactionNo,
          description: reason
        });

      case 'bank-transfer':
        // For bank transfer, manual refund process
        return {
          success: true,
          method: 'manual',
          message: 'Yêu cầu hoàn tiền đã được ghi nhận. Chúng tôi sẽ xử lý trong 3-5 ngày làm việc.',
          refundAmount
        };

      default:
        throw new Error('Phương thức hoàn tiền không được hỗ trợ');
    }
  }

  // Calculate fees
  calculateFees(amount, method) {
    const feeRates = {
      momo: 0.025,        // 2.5%
      'bank-transfer': 0, // Free
      card: 0.029         // 2.9%
    };

    const feeRate = feeRates[method] || 0;
    const gatewayFee = Math.round(amount * feeRate);
    const serviceFee = 0; // No additional service fee

    return {
      gatewayFee,
      serviceFee,
      totalFees: gatewayFee + serviceFee
    };
  }
}

// Create singleton instance
export const paymentService = new PaymentService();