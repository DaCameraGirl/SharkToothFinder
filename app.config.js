// The web preview lives under a folder on GitHub Pages. Phone builds must not get that
// prefix: on iOS it has the same name as the app's executable, which breaks the build.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.WEB_BASE_URL ? { baseUrl: process.env.WEB_BASE_URL } : {}),
  },
});
