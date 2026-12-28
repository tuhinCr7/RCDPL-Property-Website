import axios from "axios";

// Shared Axios client for every browser-to-Express API request.
// The request interceptor below adds the saved JWT; assetUrl resolves API-hosted uploads.
const apiBaseUrl = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const assetBaseUrl = apiBaseUrl.endsWith("/api")
  ? apiBaseUrl.slice(0, -4)
  : apiBaseUrl;

const api = axios.create({ baseURL: apiBaseUrl });

export const assetUrl = (value) => {
  if (!value || /^(https?:|data:|blob:)/i.test(value)) return value;
  if (value.startsWith("/project-images/")) return value;
  return `${assetBaseUrl}${value.startsWith("/") ? value : `/${value}`}`;
};

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export const errMsg = (e) =>
  e.response?.data?.message || "Something went wrong";
export default api;
