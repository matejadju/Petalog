export class DemoError extends Error {}

export function localDatabaseUrl() {
  let url: URL;
  try {
    url = new URL(process.env.DATABASE_URL ?? "");
  } catch {
    throw new DemoError("DATABASE_URL mora kazati na lokalno bazo Docker Compose.");
  }
  if (
    process.env.NODE_ENV !== "development" ||
    url.protocol !== "postgresql:" ||
    url.hostname !== "db" ||
    url.port !== "5432" ||
    !/^\/[^/]+$/.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new DemoError("Uporabi razvojni backend Docker Compose z bazo na db:5432.");
  }
  return url.href;
}
