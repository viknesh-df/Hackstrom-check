
import axios from 'axios';

// Use relative path in development so Vite's proxy forwards requests to the backend.
// This eliminates CORS entirely — the browser always talks to the same origin.
// In production, set VITE_API_URL to the deployed backend URL.
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 0,
    headers: {
        'Content-Type': 'application/json',
    },
});

apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default apiClient;
