export const MANAGERS = ['content_admin', 'sys_admin', 'super_admin'];
export const STAFF = ['sales', 'content_admin', 'sys_admin', 'super_admin'];

export const LEAD_STATUSES = [
  'new',
  'assigned',
  'contacted',
  'interested',
  'site_visit_scheduled',
  'negotiation',
  'booked',
  'closed',
];

export const LEAD_STATUS_LABELS = {
  new: 'New Inquiry',
  assigned: 'Assigned',
  contacted: 'Contacted',
  interested: 'Interested',
  site_visit_scheduled: 'Site Visit Scheduled',
  negotiation: 'Negotiation',
  booked: 'Booked',
  closed: 'Closed / Lost',
};

export const ACTIVITY_TYPES = ['phone_call', 'meeting', 'email', 'site_visit', 'note'];

export const ACTIVITY_TYPE_LABELS = {
  phone_call: 'Phone Call',
  meeting: 'Meeting',
  email: 'Email',
  site_visit: 'Site Visit',
  note: 'General Note',
};

export function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPhone(phone) {
  return typeof phone === 'string' && /^[0-9+\-()\s]{6,20}$/.test(phone);
}

export function parseOptionalTimestamp(value) {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NaN;
  return date.toISOString();
}
