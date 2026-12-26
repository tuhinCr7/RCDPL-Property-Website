export const LEAD_STATUSES = [
  { value: 'new', label: 'New Inquiry', badge: 'primary' },
  { value: 'assigned', label: 'Assigned', badge: 'info' },
  { value: 'contacted', label: 'Contacted', badge: 'warning' },
  { value: 'interested', label: 'Interested', badge: 'success' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled', badge: 'primary' },
  { value: 'negotiation', label: 'Negotiation', badge: 'warning' },
  { value: 'booked', label: 'Booked', badge: 'success' },
  { value: 'closed', label: 'Closed / Lost', badge: 'secondary' },
];

export const LEAD_STATUS_MAP = Object.fromEntries(
  LEAD_STATUSES.map((s) => [s.value, s]),
);

export const leadStatusLabel = (status) =>
  LEAD_STATUS_MAP[status]?.label || String(status || '').replaceAll('_', ' ');

export const ACTIVITY_TYPES = [
  { value: 'phone_call', label: 'Phone Call' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'email', label: 'Email' },
  { value: 'site_visit', label: 'Site Visit' },
  { value: 'note', label: 'General Note' },
];

export const ACTIVITY_TYPE_MAP = Object.fromEntries(
  ACTIVITY_TYPES.map((t) => [t.value, t.label]),
);

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString() : '—';

export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString() : '—';

export const toDatetimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
