// What a phone test runs in: Expo's own, with a few changes.
const path = require('path');
const Environment = require('jest-expo/src/preset/nativeEnvironment');
const { SERVER } = require('./places');

module.exports = class extends (Environment.default ?? Environment) {
  constructor(config, context) {
    super(config, context);
    // Which server the app talks to: the stand-in one for server.js, and for the rest none, which makes it the sample yard.
    // Whatever this computer has set is ignored. The tests must never reach the real server.
    const { env } = this.global.process;
    for (const key of Object.keys(env)) if (key.startsWith('EXPO_PUBLIC_')) delete env[key];
    if (path.basename(context.testPath) === 'server.js') {
      env.EXPO_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${SERVER}`;
      env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
    }
    // Expo swaps the network for a pretend one. This is the real one, for talking to that server.
    this.global.realFetch = (...args) => fetch(...args);
    // How the app hears of other people's changes. Every phone has it, but Node only from version 22.
    this.global.WebSocket ??= require('ws');
  }
};
