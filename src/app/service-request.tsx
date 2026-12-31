import { AskTheYard } from '@/components/AskTheYard';
import { only } from '@/components/guards';

/** With an id, changes a request for an extra that's been sent. Without one it's the same as /ask. */
export default only(['owner'], () => <AskTheYard changing="extra" />, 'services');
