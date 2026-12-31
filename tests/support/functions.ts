// Runs the real supabase/functions on this computer, for connect.js: each at its own address, as Supabase has them.
import onboard from '../../supabase/functions/connect-onboard/handler.ts';
import status from '../../supabase/functions/connect-status/handler.ts';
import pay from '../../supabase/functions/pay-invoice/handler.ts';
import webhook from '../../supabase/functions/stripe-webhook/handler.ts';

const all: Record<string, (req: Request) => Promise<Response>> = {
  'connect-onboard': onboard,
  'connect-status': status,
  'pay-invoice': pay,
  'stripe-webhook': webhook,
};
Deno.serve({ hostname: '127.0.0.1', port: Number(Deno.env.get('PORT')) }, (req) => {
  const does = all[new URL(req.url).pathname.split('/').pop()!];
  return does ? does(req) : new Response('ready');
});
