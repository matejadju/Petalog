export function validateTarget(connection) {
  const target = new URL(connection);
  const match = /^\/petalog_e2e_([a-f0-9]{24})$/.exec(target.pathname);
  if (
    !match ||
    target.hostname !== "127.0.0.1" ||
    !target.port ||
    target.port === "0" ||
    target.search ||
    target.hash ||
    target.protocol !== "postgresql:" ||
    target.username !== `e2e_${match[1]}` ||
    !/^[a-f0-9]{64}$/.test(target.password)
  ) {
    throw new Error("Invalid isolated PostgreSQL target");
  }
  return target;
}
