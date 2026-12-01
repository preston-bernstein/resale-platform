import type { ChannelId, ItemCategory, ItemStatus } from '#product/coreTypes.js';

export type { ChannelId, ItemCategory, ItemStatus };

export interface CanonicalItem {
  id: string;
  tenant_id: string;
  internal_sku: string | null;
  category: ItemCategory;
  title: string;
  description: string | null;
  status: ItemStatus;
  location_id: string | null;
  weight_oz: number | null;
  length_in: string | null;
  width_in: string | null;
  height_in: string | null;
  acquisition_cost_cents: number;
  acquisition_date: string;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  auto_accept_price_cents: number | null;
  target_net_floor_cents: number | null;
  sale_price_cents: number | null;
  sale_platform: ChannelId | null;
  sale_date: string | null;
  notes: string | null;
}

export interface BookDetails {
  isbn?: string | null;
  author: string;
  publisher?: string | null;
  edition_notes?: string | null;
  condition: 'Poor' | 'Acceptable' | 'Good' | 'Very Good' | 'Like New';
}

export interface ClothingDetails {
  brand: string;
  size_label: string;
  color_name?: string | null;
  material_name?: string | null;
  department_name?: string | null;
  pit_to_pit_in?: number | null;
  length_in?: number | null;
  sleeve_length_in?: number | null;
  waist_in?: number | null;
  rise_in?: number | null;
  inseam_in?: number | null;
  leg_opening_in?: number | null;
  hip_in?: number | null;
  condition: 'NWT' | 'NWOT' | 'EUC' | 'GUC' | 'Fair';
}

export interface ElectronicsDetails {
  device_type?: string;
  brand: string;
  model: string;
  serial_or_imei?: string | null;
  processor?: string | null;
  ram_gb?: number | null;
  storage_gb?: number | null;
  screen_size_in?: number | null;
  battery_health_pct?: number | null;
  battery_cycle_count?: number | null;
  accessories_included?: string | null;
  condition: 'New' | 'Excellent' | 'Good' | 'Fair' | 'For Parts';
}

export interface MusicMediaDetails {
  discogs_release_id?: number | null;
  artist: string;
  release_title: string;
  format?: string;
  label?: string | null;
  catalog_number?: string | null;
  release_year?: number | null;
  condition: 'M' | 'NM' | 'VG+' | 'VG' | 'G+' | 'G' | 'F' | 'P';
  sleeve_condition?:
    | 'M'
    | 'NM'
    | 'VG+'
    | 'VG'
    | 'G+'
    | 'G'
    | 'F'
    | 'P'
    | 'Generic'
    | 'Not Graded'
    | 'No Cover'
    | null;
}

export interface MusicGearDetails {
  make: string;
  model: string;
  year_or_era?: string | null;
  finish?: string | null;
  serial_number?: string | null;
  functional_notes?: string | null;
  includes_case?: boolean;
  condition:
    | 'Brand New'
    | 'Mint'
    | 'Excellent'
    | 'Very Good'
    | 'Good'
    | 'Fair'
    | 'Poor'
    | 'Non Functioning';
}

export interface GeneralDetails {
  brand?: string | null;
  model_or_maker?: string | null;
  era_or_year?: string | null;
  material?: string | null;
  attributes_json?: Record<string, string | number | boolean>;
  condition: 'New' | 'Like New' | 'Very Good' | 'Good' | 'Acceptable' | 'For Parts';
}

export type SatelliteDetails =
  | BookDetails
  | ClothingDetails
  | ElectronicsDetails
  | MusicMediaDetails
  | MusicGearDetails
  | GeneralDetails;

export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ItemPhoto {
  id: string;
  item_id: string;
  storage_key: string;
  mime_type: SupportedImageMime;
  sort_order: number;
  alt_tag: string | null;
}
