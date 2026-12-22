import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  mpesa: {
    consumerKey: process.env.MPESA_CONSUMER_KEY || '',
    consumerSecret: process.env.MPESA_CONSUMER_SECRET || '',
    // BusinessShortCode: Paybill number, or Head Office (store) number for Buy Goods
    shortcode: process.env.MPESA_SHORTCODE || '',
    // PartyB for Buy Goods STK: the operating till number (defaults to shortcode)
    tillNumber: process.env.MPESA_TILL_NUMBER || '',
    // 'CustomerPayBillOnline' (paybill) or 'CustomerBuyGoodsOnline' (till).
    // Accepts shorthand values: till / buygoods / paybill
    transactionType: ['customerbuygoodsonline', 'buygoods', 'buy_goods', 'till'].includes(
      (process.env.MPESA_TRANSACTION_TYPE || '').trim().toLowerCase()
    )
      ? 'CustomerBuyGoodsOnline'
      : 'CustomerPayBillOnline',
    passkey: process.env.MPESA_PASSKEY || '',
    callbackUrl: process.env.MPESA_CALLBACK_URL || '',
    // Normalize so 'Live', 'live', 'prod', 'PRODUCTION' etc. all count as production
    env: ['production', 'live', 'prod'].includes(
      (process.env.MPESA_ENV || 'sandbox').trim().toLowerCase()
    )
      ? 'production'
      : 'sandbox',
  },
  email: {
    user: process.env.EMAIL_USER || '',
    /** App password — prefer EMAIL_PASSWORD; EMAIL_PASS is supported as an alias */
    pass: process.env.EMAIL_PASSWORD || process.env.EMAIL_PASS || '',
  },
  frontendUrl:
    process.env.FRONTEND_URL || 'https://www.thikaroadfitnesscommunity.co.ke/',
  contact: {
    email:
      process.env.CONTACT_EMAIL ||
      process.env.VITE_CONTACT_EMAIL ||
      'thikaroadfitness@gmail.com',
    phone:
      process.env.CONTACT_PHONE ||
      process.env.VITE_CONTACT_PHONE ||
      '+254 762 550214',
  },
  whatsapp: {
    token: process.env.WHATSAPP_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'trfc_signup_welcome',
    welcomeTemplateName: process.env.WHATSAPP_WELCOME_TEMPLATE || 'trfc_account_welcome',
    installmentTemplateName: process.env.WHATSAPP_INSTALLMENT_TEMPLATE || '',
    creditCreatedTemplateName: process.env.WHATSAPP_CREDIT_CREATED_TEMPLATE || '',
    creditExpiringTemplateName: process.env.WHATSAPP_CREDIT_EXPIRING_TEMPLATE || '',
    waitlistTemplateName: process.env.WHATSAPP_WAITLIST_TEMPLATE || '',
    checkinTemplateName: process.env.WHATSAPP_CHECKIN_TEMPLATE || '',
    membershipTemplateName: process.env.WHATSAPP_MEMBERSHIP_TEMPLATE || '',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v20.0',
  },
  meta: {
    pixelId: process.env.META_PIXEL_ID || '1069156702175878',
    /** Conversions API access token from Events Manager → Settings → Conversions API. Events are skipped when empty. */
    capiAccessToken: process.env.META_CAPI_ACCESS_TOKEN || '',
    /** Optional: routes events to Events Manager → Test events while verifying the setup. */
    testEventCode: process.env.META_TEST_EVENT_CODE || '',
    apiVersion: process.env.META_API_VERSION || 'v20.0',
  },
  afrikasTalking: {
    apiKey: process.env.AT_API_KEY || '',
    username: process.env.AT_USERNAME || 'sandbox',
  },
  paystack: {
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
  },
};

// Validate required env vars
const requiredVars = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];
const missing = requiredVars.filter((v) => !process.env[v]);

if (missing.length > 0) {
  console.warn(`Missing required environment variables: ${missing.join(', ')}`);
}
