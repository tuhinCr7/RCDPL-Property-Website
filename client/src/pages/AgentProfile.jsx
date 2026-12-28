import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/crm';

export default function AgentProfile() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ username: user?.username || '', phone: user?.phone || '' });
  const [meta, setMeta] = useState({ email: user?.email || '', created_at: '' });
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api
      .get('/auth/me')
      .then(({ data }) => {
        setForm({ username: data.username || '', phone: data.phone || '' });
        setMeta({ email: data.email || '', created_at: data.created_at || '' });
      })
      .catch(() => {});
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: PATCH /api/auth/me -> server/routes/auth.js; read or update the signed-in profile.
      const { data } = await api.patch('/auth/me', {
        username: form.username,
        phone: form.phone,
      });
      updateUser(data);
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwords.new_password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // API call: PATCH /api/auth/me -> server/routes/auth.js; read or update the signed-in profile.
      await api.patch('/auth/me', passwords);
      setPasswords({ current_password: '', new_password: '' });
      setNotice('Password changed successfully.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <header className="admin-page-header">
        <div>
          <p className="eyebrow">Account</p>
          <h1>My Profile</h1>
          <p>Manage your contact details and password.</p>
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-4">
        <div className="col-lg-6">
          <form className="admin-panel" onSubmit={saveProfile}>
            <h5 className="mb-3">Personal Information</h5>
            <label className="form-label small fw-semibold">Full Name</label>
            <input
              className="form-control mb-3"
              required
              maxLength={50}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
            <label className="form-label small fw-semibold">Email (managed by Admin)</label>
            <input className="form-control mb-3" value={meta.email} disabled />
            <label className="form-label small fw-semibold">Phone Number</label>
            <input
              className="form-control mb-3"
              maxLength={20}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            {meta.created_at && (
              <p className="small text-muted">Member since {formatDate(meta.created_at)}</p>
            )}
            <button className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving}>
              <Save size={15} /> Save Profile
            </button>
          </form>
        </div>

        <div className="col-lg-6">
          <form className="admin-panel" onSubmit={changePassword}>
            <h5 className="mb-3">Change Password</h5>
            <label className="form-label small fw-semibold">Current Password</label>
            <input
              type="password"
              className="form-control mb-3"
              required
              value={passwords.current_password}
              onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
            />
            <label className="form-label small fw-semibold">New Password (min 8 characters)</label>
            <input
              type="password"
              className="form-control mb-3"
              required
              minLength={8}
              value={passwords.new_password}
              onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
            />
            <button className="btn btn-outline-primary" disabled={saving}>Update Password</button>
          </form>
        </div>
      </div>
    </>
  );
}
