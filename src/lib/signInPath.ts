// The same destination is used for server redirects and client navigation.
export function signInPath(value: unknown): string {
  if (typeof value !== "string" || !/^\/(?!\/)/.test(value) ||
    /[\\\x00-\x20\x7f]/.test(value) || /%(?:25|2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return "/classroom";
  try {
    const url = new URL(value, "https://covenantquest.invalid");
    if (url.origin !== "https://covenantquest.invalid" || !/^\/(?!\/)/.test(url.pathname) ||
      /^\/(?:auth(?:\/|$)|login(?:\/|$))/.test(url.pathname)) return "/classroom";
    return url.pathname + url.search + url.hash;
  } catch { return "/classroom"; }
}
