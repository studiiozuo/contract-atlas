import next from "eslint-config-next";

const config = [
  ...next,
  { ignores: [".next/**", "node_modules/**", "video-service/**", ".media/**", ".data/**", "public/sw.js"] },
];
export default config;
