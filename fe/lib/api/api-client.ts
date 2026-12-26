import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { logger } from '../utils/logger';
import { API_BASE_URL } from './base-url';

// Create axios instance
const apiClient: AxiosInstance = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor to add JWT token
apiClient.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        // Get token from localStorage
        const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

        logger.debug('🌐 [API] Request:', {
            method: config.method?.toUpperCase(),
            url: config.url,
            hasToken: !!token,
            tokenPreview: token ? `${token.substring(0, 20)}...` : null
        });

        if (token && token !== 'undefined' && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    (error) => {
        logger.error('❌ [API] Request error:', error);
        return Promise.reject(error);
    }
);

type ApiErrorData = {
    error?: string;
    message?: string;
    errors?: { msg?: string }[] | Record<string, unknown>;
};

type FailedRequest = {
    resolve: (token: string | null) => void;
    reject: (reason?: unknown) => void;
};

let isRefreshing = false;
let failedQueue: FailedRequest[] = [];

const processQueue = (error: unknown, token: string | null = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });

    failedQueue = [];
};

// Response interceptor to handle errors and token refresh
apiClient.interceptors.response.use(
    (response) => {
        return response;
    },
    async (error: AxiosError<ApiErrorData>) => {
        const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
        const requestUrl = originalRequest?.url || '';
        const isAuthHandshakeRequest =
            requestUrl.includes('/auth/login') ||
            requestUrl.includes('/auth/register') ||
            requestUrl.includes('/auth/refresh-token');

        // Prevent infinite loops
        if (originalRequest?._retry) {
            return Promise.reject(error);
        }

        const hadAuthHeader = Boolean(originalRequest?.headers?.Authorization);

        if (error.response?.status === 401 && !isAuthHandshakeRequest) {
            logger.debug('🚨 [API] 401 Unauthorized - Token may be expired');

            if (isRefreshing && originalRequest) {
                logger.debug('⏳ [API] Token refresh already in progress, queuing request');
                return new Promise<string | null>(function (resolve, reject) {
                    failedQueue.push({ resolve, reject });
                }).then(token => {
                    if (token && originalRequest.headers) {
                        originalRequest.headers['Authorization'] = 'Bearer ' + token;
                    }
                    return apiClient(originalRequest as InternalAxiosRequestConfig);
                }).catch(err => {
                    return Promise.reject(err);
                });
            }

            if (!originalRequest) {
                return Promise.reject(error);
            }

            originalRequest._retry = true;
            isRefreshing = true;

            const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;
            const accessToken = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

            logger.debug('🔄 [API] Attempting token refresh:', { hasRefreshToken: !!refreshToken });

            if (!refreshToken || refreshToken === 'undefined') {
                logger.debug('❌ [API] No refresh token available');
                // If the user was never logged in (no tokens or no auth header), don't force a redirect on public pages
                if (!accessToken || !hadAuthHeader) {
                    return Promise.reject(error);
                }
                handleLogout();
                return Promise.reject(error);
            }

            try {
                logger.debug('🔄 [API] Calling refresh token endpoint');
                // Determine the refresh URL - avoid circular dependency if possible, but basic fetch works
                const response = await axios.post(`${API_BASE_URL}/auth/refresh-token`, {
                    refreshToken
                });

                const { accessToken, refreshToken: newRefreshToken } = response.data;

                logger.debug('✅ [API] Token refresh successful');

                if (typeof window !== 'undefined') {
                    localStorage.setItem('access_token', accessToken);
                    localStorage.setItem('refresh_token', newRefreshToken);
                    logger.debug('💾 [API] New tokens saved to localStorage');
                }

                // Update zustand store if possible, but local storage is enough for the retried request
                // We dispatch a custom event or rely on auth store syncing? 
                // For now, simple localStorage update is fine for headers.

                apiClient.defaults.headers.common['Authorization'] = 'Bearer ' + accessToken;
                if (originalRequest.headers) {
                    originalRequest.headers['Authorization'] = 'Bearer ' + accessToken; // Update failed request
                }

                processQueue(null, accessToken);
                return apiClient(originalRequest as InternalAxiosRequestConfig);

            } catch (err) {
                logger.error('❌ [API] Token refresh failed:', err);
                processQueue(err, null);
                handleLogout();
                return Promise.reject(err);
            } finally {
                isRefreshing = false;
            }
        }

        // Transform error for better handling
        const responseData = (error.response?.data || {}) as ApiErrorData;
        // Form checks on the server answer with a list; the first one is enough to act on.
        const firstFieldError = Array.isArray(responseData.errors) ? responseData.errors[0]?.msg : undefined;
        const message =
            responseData.error ||
            responseData.message ||
            firstFieldError ||
            (error.response ? 'Something went wrong. Please try again.' : 'Cannot reach the server. Check your internet connection.');

        return Promise.reject(
            Object.assign(new Error(message), {
                errors: responseData.errors || {},
                status: error.response?.status,
                response: error.response && {
                    status: error.response.status,
                    data: { ...responseData, message },
                },
            })
        );
    }
);

const handleLogout = () => {
    logger.debug('🚪 [API] handleLogout called - clearing tokens and redirecting');
    if (typeof window !== 'undefined') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('auth_user');
        logger.debug('🗑️ [API] Tokens cleared, redirecting to /login');
        window.location.href = '/login';
    }
};

export default apiClient;
