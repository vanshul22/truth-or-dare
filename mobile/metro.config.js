/* eslint-disable @typescript-eslint/no-require-imports -- the bundler loads this file as CommonJS */
// The app reuses the website's rules, protocol and colours, which live outside this folder.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const repo = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [path.join(repo, "shared"), path.join(repo, "src", "theme")];
// Those files import packages (zod) which must come from the app's own install: cloud builds have no other.
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

module.exports = config;
