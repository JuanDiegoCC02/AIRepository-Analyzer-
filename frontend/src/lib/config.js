// Base URL of the Django API (no trailing slash)
// Change it with VITE_API_URL in frontend/.env (see .env.example).

const raw = import.meta.env?.VITE_API_URL ?? "http://127.0.0.1:8000/api";

export const API_BASE_URL = String(raw).replace(/\/+$/, "");
