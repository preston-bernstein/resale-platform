import { useState } from 'react';
import { parseUsdToCents } from '../../api/apiClient';

export interface IntakeFields {
  title: string;
  category: string;
  description: string;
  locationId: string;
  costUsd: string;
  priceUsd: string;
  floorUsd: string;
}

const EMPTY_FIELDS: IntakeFields = {
  title: '',
  category: 'music_gear',
  description: '',
  locationId: '',
  costUsd: '',
  priceUsd: '',
  floorUsd: '',
};

export function useIntakeFields() {
  const [fields, setFields] = useState<IntakeFields>(EMPTY_FIELDS);
  const setField = (key: keyof IntakeFields, value: string) =>
    setFields((prev) => ({ ...prev, [key]: value }));
  return { fields, setField };
}

export function toCreateItemBody(fields: IntakeFields) {
  return {
    title: fields.title,
    category: fields.category,
    description: fields.description || null,
    locationId: fields.locationId || null,
    acquisitionCostCents: parseUsdToCents(fields.costUsd) ?? 0,
    listingPriceCents: parseUsdToCents(fields.priceUsd) ?? null,
    floorPriceCents: parseUsdToCents(fields.floorUsd) ?? null,
  };
}
