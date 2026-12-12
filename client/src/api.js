export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

async function request(path, { method = "GET", body, signal } = {}) {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    signal,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    // the response had no JSON body
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/api/auth/")) onUnauthorized();
    throw new ApiError(data?.error || `Request failed (${response.status})`, response.status);
  }
  return data;
}

export const api = {
  me: () => request("/api/auth/me"),
  login: (body) => request("/api/auth/login", { method: "POST", body }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  trackingStatus: () => request("/api/tracking/status"),
  accounts: () => request("/api/accounts"),
  testAccount: (body) => request("/api/accounts/test", { method: "POST", body }),
  addAccount: (body) => request("/api/accounts", { method: "POST", body }),
  deleteAccount: (id) => request(`/api/accounts/${id}`, { method: "DELETE" }),
  preview: (body, signal) => request("/api/emails/preview", { method: "POST", body, signal }),
  sendEmail: (body) => request("/api/emails", { method: "POST", body }),
  emails: () => request("/api/emails"),
  email: (id) => request(`/api/emails/${id}`),
  checkReplies: () => request("/api/emails/check-replies", { method: "POST" }),
};
