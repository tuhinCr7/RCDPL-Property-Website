import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Save } from 'lucide-react';
import api, { errMsg } from '../api';

export default function AdminAgentForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
    is_active: true,
  });
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    api
      .get(`/admin/agents/${id}`)
      .then(({ data }) => {
        if (!active) return;
        setForm({
          username: data.agent.username || '',
          email: data.agent.email || '',
          phone: data.agent.phone || '',
          password: '',
          is_active: data.agent.is_active !== false,
        });
      })
      .catch((err) => active && setError(errMsg(err)))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id, isEdit]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (isEdit) {
        // API call: PATCH /api/admin/agents/{id} -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
        await api.patch(`/admin/agents/${id}`, {
          username: form.username,
          email: form.email,
          phone: form.phone,
          is_active: form.is_active,
        });
        setNotice('Agent profile updated successfully.');
      } else {
        // API call: POST /api/admin/agents -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
        const { data } = await api.post('/admin/agents', form);
        navigate(`/admin/agents/${data.id}`);
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setResetting(true);
    setError('');
    setNotice('');
    try {
      // API call: POST /api/admin/agents/{id}/reset-password -> server/routes/agents.js; create, read, update, or deactivate agent accounts.
      const { data } = await api.post(`/admin/agents/${id}/reset-password`, { password: newPassword });
      setNewPassword('');
      setNotice(data.message || 'Password reset successfully.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <header className="admin-page-header">
        <div>
          <Link to="/admin/agents" className="text-link d-inline-flex align-items-center gap-1 mb-2">
            <ArrowLeft size={15} /> Back to Agent List
          </Link>
          <p className="eyebrow">Agent Management</p>
          <h1>{isEdit ? 'Edit Agent' : 'Create Agent'}</h1>
          <p>
            {isEdit
              ? 'Update agent details, account status, or securely reset their password.'
              : 'Create a new sales agent account. Agents sign in through the standard login page.'}
          </p>
        </div>
      </header>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="admin-panel">Loading agent…</div>
      ) : (
        <div className="row g-4">
          <div className={isEdit ? 'col-lg-7' : 'col-lg-8'}>
            <form className="admin-panel" onSubmit={submit}>
              <h3 className="mb-3">{isEdit ? 'Account Information' : 'New Agent Details'}</h3>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">Agent Name *</label>
                  <input
                    className="form-control"
                    required
                    maxLength={50}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="e.g. Rahim Uddin"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Email Address *</label>
                  <input
                    type="email"
                    className="form-control"
                    required
                    maxLength={120}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="agent@rcpdl.com"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Phone Number</label>
                  <input
                    className="form-control"
                    maxLength={20}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="e.g. 01700000000"
                  />
                </div>
                {!isEdit ? (
                  <div className="col-md-6">
                    <label className="form-label">Initial Password *</label>
                    <input
                      type="password"
                      className="form-control"
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Minimum 8 characters"
                    />
                  </div>
                ) : (
                  <div className="col-md-6 d-flex align-items-end">
                    <div className="form-check form-switch mb-2">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id="agentActive"
                        checked={form.is_active}
                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      />
                      <label className="form-check-label" htmlFor="agentActive">
                        Account is {form.is_active ? 'Active' : 'Inactive'}
                      </label>
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-4 d-flex gap-2">
                <button className="btn btn-primary d-inline-flex align-items-center gap-2" disabled={saving}>
                  <Save size={16} /> {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Agent Account'}
                </button>
                <Link className="btn btn-outline-secondary" to={isEdit ? `/admin/agents/${id}` : '/admin/agents'}>
                  Cancel
                </Link>
              </div>
            </form>
          </div>

          {isEdit && (
            <div className="col-lg-5">
              <form className="admin-panel" onSubmit={resetPassword}>
                <h3 className="mb-2 d-flex align-items-center gap-2">
                  <KeyRound size={18} /> Reset Password
                </h3>
                <p className="text-muted small">
                  Set a new password securely for this agent. Share it through a private channel.
                </p>
                <label className="form-label">New Password *</label>
                <input
                  type="password"
                  className="form-control mb-3"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
                <button className="btn btn-outline-primary" disabled={resetting}>
                  {resetting ? 'Resetting…' : 'Reset Agent Password'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </>
  );
}
