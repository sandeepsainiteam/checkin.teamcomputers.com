/** @type {import('next').NextConfig} */
const nextConfig = {
  // Each build knows its own commit, so open copies of the app can spot a newer deployment and reload.
  env: { NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' },
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }];
  },
};
export default nextConfig;
