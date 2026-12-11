async function request(path, options = {}) {
  const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  let data = null;
  try {
    data = await response.json();
  } catch {
    // response had no JSON body
  }
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  return data;
}

const post = (path, body) => request(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const api = {
  health: () => request("/api/health"),
  accounts: () => request("/api/accounts"),
  testAccount: (body) => post("/api/accounts/test", body),
  addAccount: (body) => post("/api/accounts", body),
  deleteAccount: (id) => request(`/api/accounts/${id}`, { method: "DELETE" }),
  sendEmail: (body) => post("/api/emails", body),
  emails: () => request("/api/emails"),
  email: (id) => request(`/api/emails/${id}`),
  checkReplies: () => post("/api/emails/check-replies"),
};
