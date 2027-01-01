import type { OfferWithCard } from '@/shared/api/apiClient';
import type { RespondParams } from './useOffersPage';

export interface OfferCardProps {
  offer: OfferWithCard;
  counterValue: string;
  onCounterChange: (value: string) => void;
  copied: boolean;
  onCopyReply: (text: string) => void;
  onRespond: (params: RespondParams) => void;
  responding: boolean;
}
