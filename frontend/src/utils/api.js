import axios from 'axios';

export const ADMIN_TOKEN_KEY = 'snera_admin_token';

const API_BASE =
  process.env.REACT_APP_ENVIRONMENT === "local"
    ? "http://localhost:5100/api"
    : process.env.REACT_APP_API_URL || "/api";

const IMAGE_BASE =
  process.env.REACT_APP_ENVIRONMENT === "local"
    ? "http://localhost:5100"
    : process.env.REACT_APP_API_URL?.replace(/\/api\/?$/, '') || "";

const API = axios.create({
  baseURL: API_BASE,
});

// Keep public reads anonymous even if an admin is signed in on this browser.
// Only attach credentials to requests under the configured API base.
API.interceptors.request.use(config => {
  if (!/^\/admin(?:\/|$)/i.test(window.location.pathname)) return config;
  const base = new URL(API_BASE, window.location.origin);
  const target = new URL(API.getUri(config), window.location.origin);
  const root = base.pathname.replace(/\/$/, '') + '/';
  if (target.origin !== base.origin || !target.pathname.startsWith(root)) {
    return config;
  }
  config.withCredentials = true;
  if (target.pathname === root + 'auth/login') return config;
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default API;

// Helpers

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0, maximumFractionDigits: 2
});
const withPaise = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
export const fmt = n => (Number.isInteger(Number(n)) ? inr : withPaise).format(n);

export const GLYPHS = ['◈', '◇', '△', '◯', '⬡', '◻', '◆'];

export const BKGS = [
  '#EDE8E0',
  '#E6E1D9',
  '#EBE6DE',
  '#E9E4DC',
  '#ECDDE5',
  '#E4E0D7'
];

export const getImageUrl = (p) => {
  if (!p) return null;

  if (p.startsWith('http://') || p.startsWith('https://')) {
    return p;
  }

  return `${IMAGE_BASE}${p}`;
};