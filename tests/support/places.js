// Where things run on this computer while the tests are going, and where what they make is kept.
const path = require('path');

module.exports = {
  /** The app's own folder. */
  APP: path.join(__dirname, '../..'),
  /** The builds, and a picture of any page a test failed on. Not saved with the code; delete it whenever you like. */
  OUT: path.join(__dirname, '../.out'),
  /** The app as anyone sees it before they sign up: the sample yard, kept in their browser. */
  SAMPLE: 4200,
  /** The app as the live site has it, talking to a server. */
  LIVE: 4400,
  /** That server: a stand-in for Supabase (server.js). Its address is built into the app, so it can't just be any port. */
  SERVER: 4300,
  /** The stand-in for Stripe that supabase/functions talk to (connect.js), and those functions themselves (functions.ts). */
  CONNECT: 4310,
  FUNCTIONS: 4320,
};
