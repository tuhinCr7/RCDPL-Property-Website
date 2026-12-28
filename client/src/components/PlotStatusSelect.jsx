import { useState } from 'react';
import api, { errMsg } from '../api';

const COLORS = { available: 'success', booked: 'warning', sold: 'danger' };

export default function PlotStatusSelect({ plot, onChanged }) {
  const [busy, setBusy] = useState(false);

  const change = async (e) => {
    setBusy(true);
    try {
      // API call: PATCH /api/plots/{plot.id}/status -> server/routes/manage.js; change plot availability status.
      await api.patch(`/plots/${plot.id}/status`, { status: e.target.value });
      onChanged && onChanged();
    } catch (err) {
      alert(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <select
      className={`form-select form-select-sm border-${COLORS[plot.status] || 'secondary'}`}
      style={{ width: 120 }}
      value={plot.status}
      onChange={change}
      disabled={busy}
    >
      <option value="available">Available</option>
      <option value="booked">Booked</option>
      <option value="sold">Sold</option>
    </select>
  );
}
