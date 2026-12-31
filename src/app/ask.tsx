import { AskTheYard } from '@/components/AskTheYard';
import { only } from '@/components/guards';

export default only(['owner'], AskTheYard);
