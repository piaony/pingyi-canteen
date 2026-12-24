/** @type {import('next').NextConfig} */
const isExport = process.env.NEXT_OUTPUT === 'export';
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  ...(isExport ? { output: 'export', trailingSlash: true, images: { unoptimized: true } } : {}),
};
export default nextConfig;
