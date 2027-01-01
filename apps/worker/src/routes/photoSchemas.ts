import { z } from 'zod';

const MAX_CROP_PERCENT = 45;
const QUARTER_TURN = 90;
const LAST_TURN = 270;

const insetSchema = z.number().min(0).max(MAX_CROP_PERCENT);
const photoParamsSchema = z.object({ photoId: z.string().uuid() });

export const EDIT_PHOTO_SCHEMA = {
  operationId: 'editItemPhoto',
  tags: ['Inventory'],
  description:
    'Rotates, auto crops or crops a photo from its untouched original. An empty body restores it.',
  params: photoParamsSchema,
  body: z.object({
    auto: z.boolean().optional(),
    rotate: z.number().int().min(0).max(LAST_TURN).multipleOf(QUARTER_TURN).optional(),
    crop: z
      .object({ top: insetSchema, right: insetSchema, bottom: insetSchema, left: insetSchema })
      .optional(),
  }),
};

export const DELETE_PHOTO_SCHEMA = {
  operationId: 'deleteItemPhoto',
  tags: ['Inventory'],
  description: 'Deletes a photo and its stored files.',
  params: photoParamsSchema,
};
