import { createContext, useContext, useState } from "react";
import api from "../api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem("user") || "null"),
  );

  const save = ({ token, user }) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    setUser(user);
  };
  const login = async (email, password) =>
    save((await api.post("/auth/login", { email, password })).data);
  const register = async (data) =>
    save((await api.post("/auth/register", data)).data);
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  const isManager =
    !!user && ["content_admin", "sys_admin"].includes(user.role);

  return (
    <AuthContext.Provider value={{ user, login, register, logout, isManager }}>
      {children}
    </AuthContext.Provider>
  );
}
