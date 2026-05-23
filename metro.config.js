const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ajustes para Node v26 e EMFILE issues
config.resolver.sourceExts = ['jsx', 'js', 'json', 'ts', 'tsx', 'cjs'];

// Limitar workers para evitar EMFILE
config.maxWorkers = 1;

module.exports = config;
