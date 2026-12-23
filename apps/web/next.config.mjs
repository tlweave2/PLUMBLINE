/** @type {import('next').NextConfig} */
export default {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "libsodium-wrappers", "@onplan/planner"],
  poweredByHeader: false,
};
