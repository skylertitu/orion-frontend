import type { User } from "../auth";
import { request } from "./client";
import type { AuthData } from "./types";

export const authApi = {
  login: (email: string, password: string, rememberMe = false) =>
    request<AuthData>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, rememberMe }),
    }),
  google: (idToken: string, rememberMe = false) =>
    request<AuthData>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken, rememberMe }),
    }),
  register: (data: {
    username?: string;
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    termsAccepted?: boolean;
  }) =>
    request<AuthData>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getMe: () => request<User>("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" }),
  forgotPassword: (email: string) =>
    request<{
      resetToken?: string;
      resetUrl?: string;
      emailSent?: boolean;
      googleAccount?: boolean;
    }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    request("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),
  resetPasswordFromFirebase: (idToken: string, newPassword: string) =>
    request("/auth/reset-password-firebase", {
      method: "POST",
      body: JSON.stringify({ idToken, newPassword }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request("/auth/change-password", {
      method: "PUT",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  updateProfile: (profileData: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    country?: string;
    language?: string;
    timezone?: string;
  }) =>
    request<User>("/auth/profile", {
      method: "PUT",
      body: JSON.stringify(profileData),
    }),
  requestEmailVerification: () =>
    request<{ verifyUrl?: string; emailSent?: boolean }>("/auth/verify-email/request", {
      method: "POST",
    }),
  confirmEmailVerification: (token: string) =>
    request<User>("/auth/verify-email/confirm", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),
};
