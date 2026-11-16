const webOrigin = typeof window !== 'undefined' && /^https?:$/.test(window.location?.protocol) ? window.location.origin : null;
export const mainUri = process.env.EXPO_PUBLIC_API_URL || webOrigin || 'https://clpiran.com';
export const uri = mainUri.replace(/\/$/, '') + '/api';
export const imageUri = mainUri.replace(/\/$/, '') + '/storage';

// Technician API URLs
export const Technician_Orders = `${uri}/technician/orders`;
export const Technician_DeliveryReports = `${uri}/technician/delivery-reports`;
