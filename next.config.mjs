/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["react-markdown", "remark-gfm"],
  output: "export",
  basePath: isProd ? "/ai-system-design" : "",
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "sharp$": false,
      "onnxruntime-node$": false,
    };
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
    };
    config.plugins.push({
      apply(compiler) {
        compiler.hooks.compilation.tap("SkipPreMinifiedMjs", (compilation) => {
          compilation.hooks.processAssets.tap(
            {
              name: "SkipPreMinifiedMjs",
              stage:
                compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONS,
            },
            (assets) => {
              for (const name of Object.keys(assets)) {
                if (/\.mjs$/i.test(name)) {
                  compilation.updateAsset(name, assets[name], {
                    minimized: true,
                  });
                }
              }
            }
          );
        });
      },
    });
    return config;
  },
};

export default nextConfig;
