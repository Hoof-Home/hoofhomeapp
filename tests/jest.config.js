// How the tests of the iPhone and Android apps are run. `npm test` starts what they need first: see run.js and README.md.
const path = require('path');
const { APP, OUT } = require('./support/places');

const phone = (system, displayName) => ({
  displayName,
  preset: `jest-expo/${system}`,
  rootDir: __dirname,
  roots: ['<rootDir>/phone', path.join(APP, 'src')],
  testMatch: ['<rootDir>/phone/*.js'],
  testEnvironment: '<rootDir>/support/phone-environment.js',
  setupFiles: ['<rootDir>/support/phone-setup.js'],
  // The app's own packages find the tests' ones in here.
  modulePaths: ['<rootDir>/node_modules'],
  moduleNameMapper: {
    '^@/assets/(.*)$': path.join(APP, 'assets/$1'),
    '^@/(.*)$': path.join(APP, 'src/$1'),
    // Expo keeps these to itself.
    '^(expo-asset|expo-file-system|expo-keep-awake)$': path.join(APP, 'node_modules/expo/node_modules/$1'),
  },
  cacheDirectory: path.join(OUT, 'jest'),
});

module.exports = {
  // One and then the other, as iPhone and Android.
  projects: [phone('ios', 'iPhone'), phone('android', 'Android')],
};
