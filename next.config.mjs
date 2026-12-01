/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: no server code at all. Output goes to ./out (deployed to Cloudflare Pages).
  output: "export",
  // /drawings/ -> drawings/index.html, which static hosts serve without rewrites.
  trailingSlash: true,
  // The built-in image optimizer needs a server, so it is off.
  images: { unoptimized: true },
};
export default nextConfig;
