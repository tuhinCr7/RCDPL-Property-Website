import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { errMsg } from "../api";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const user = await login(form.email, form.password);
      if (["content_admin", "sys_admin", "super_admin"].includes(user?.role)) {
        navigate("/admin");
      } else if (user?.role === "agent") {
        navigate("/agent");
      } else {
        navigate("/");
      }
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <div className="col-md-5 mx-auto auth-card">
      <p className="eyebrow">Welcome back</p>
      <h3>Sign in to RCPDL</h3>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <input
          className="form-control mb-3"
          type="email"
          placeholder="Email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <input
          className="form-control mb-3"
          type="password"
          placeholder="Password"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <button className="btn btn-primary">Login</button>
      </form>
      <p className="mt-3 mb-0">
        Don&apos;t have an account? <Link to="/register">Register</Link>
      </p>
    </div>
  );
}
