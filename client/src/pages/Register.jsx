import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { errMsg } from "../api";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    email: "",
    phone: "",
    password: "",
  });
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await register(form);
      navigate("/");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <div className="col-md-5 mx-auto auth-card">
      <p className="eyebrow">RCPDL account</p>
      <h3>Create Account</h3>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <input
          className="form-control mb-3"
          placeholder="Username"
          required
          value={form.username}
          onChange={set("username")}
        />
        <input
          className="form-control mb-3"
          type="email"
          placeholder="Email"
          required
          value={form.email}
          onChange={set("email")}
        />
        <input
          className="form-control mb-3"
          placeholder="Phone"
          value={form.phone}
          onChange={set("phone")}
        />
        <input
          className="form-control mb-3"
          type="password"
          placeholder="Password (min 8 characters)"
          required
          minLength={8}
          value={form.password}
          onChange={set("password")}
        />
        <button className="btn btn-primary">Register</button>
      </form>
    </div>
  );
}
