import { createContext, useContext, useState } from "react";
import api from "../api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const MANAGER_ROLES = ["content_admin", "sys_admin", "super_admin"];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem("user") || "null"),
  );

  const save = ({ token, user: nextUser }) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return nextUser;
  };
  const updateUser = (nextUser) => {
    localStorage.setItem("user", JSON.stringify(nextUser));
    setUser(nextUser);
    return nextUser;
  };
  const login = async (email, password) =>
    // API call: POST /api/auth/login -> server/routes/auth.js; sign in and issue JWT.
    save((await api.post("/auth/login", { email, password })).data);
  const register = async (data) =>
    // API call: POST /api/auth/register -> server/routes/auth.js; create customer account.
    save((await api.post("/auth/register", data)).data);
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  const isManager = !!user && MANAGER_ROLES.includes(user.role);
  const isAgent = !!user && user.role === "agent";

  return (
    <AuthContext.Provider
      value={{ user, login, register, logout, updateUser, isManager, isAgent }}
    >
      {children}
    </AuthContext.Provider>
  );
}
