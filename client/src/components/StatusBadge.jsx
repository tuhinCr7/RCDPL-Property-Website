const colors = {
  available: 'success',
  booked: 'success',
  sold: 'danger',
  new: 'primary',
  assigned: 'info',
  contacted: 'warning',
  interested: 'success',
  site_visit_scheduled: 'primary',
  negotiation: 'warning',
  closed: 'secondary',
  active: 'success',
  inactive: 'secondary',
  pending: 'warning',
  completed: 'success',
};

const labels = {
  new: 'New Inquiry',
  assigned: 'Assigned',
  contacted: 'Contacted',
  interested: 'Interested',
  site_visit_scheduled: 'Site Visit Scheduled',
  negotiation: 'Negotiation',
  booked: 'Booked',
  closed: 'Closed / Lost',
};

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  const label = labels[key] || String(status || '—').replaceAll('_', ' ');
  return (
    <span className={`badge bg-${colors[key] || 'secondary'} text-capitalize`}>
      {label}
    </span>
  );
}
