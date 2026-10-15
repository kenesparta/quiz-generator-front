export const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8008";

export function handleUnauthorized(response: Response): void {
  if (response.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("expires_in");
    // Staff (the pages under /admin) and candidates have different logins.
    window.location.href = window.location.pathname.startsWith("/admin/")
      ? "/admin/login"
      : "/login";
    throw new Error("Sesión expirada");
  }
}
