// The same destination is used for server redirects and client navigation.
export function signInPath(value: unknown): string {
  if (typeof value !== "string" || !/^\/(?!\/)/.test(value) || /[\\\x00-\x1f\x7f]/.test(value)) {
    return "/classroom";
  }
  return value;
}
