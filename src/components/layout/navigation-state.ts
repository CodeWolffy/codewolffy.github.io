export function normalizePathname(path: string): string {
  if (!path || path === '/') return '/';
  return path.replace(/\/+$/, '') || '/';
}

export function isNavItemActive(pathname: string, href: string, activeNavHref?: string): boolean {
  const effectivePath = activeNavHref || pathname;
  if (!effectivePath) return false;

  const normalizedHref = normalizePathname(href);
  const normalizedPath = normalizePathname(effectivePath);

  if (normalizedHref === '/') {
    return normalizedPath === '/';
  }

  if (normalizedHref === '/categories') {
    return (
      normalizedPath === '/categories' ||
      normalizedPath.startsWith('/categories/') ||
      normalizedPath === '/tags' ||
      normalizedPath.startsWith('/tags/')
    );
  }

  return normalizedPath === normalizedHref || normalizedPath.startsWith(`${normalizedHref}/`);
}
