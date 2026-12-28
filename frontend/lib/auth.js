import { getSession } from "./api";

export function hasPermission(user, code) {
  const perms = user?.permissions || [];
  return perms.includes("*") || perms.includes(code);
}

export function getActiveUser() {
  return getSession()?.user || null;
}
