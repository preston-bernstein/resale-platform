import { z } from 'zod';

/** A field a provider may leave out or send as `null`; both read as `undefined`. */
export const maybe = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? undefined);

/** A list a provider may leave out. */
export const listOf = <T extends z.ZodType>(item: T) => maybe(z.array(item));

/** A provider ID, sent as text or as a number, read as text. */
export const wireId = z.union([z.string().min(1), z.number()]).transform(String);

/** An untrusted JSON object. Anything else, such as `null` or a list, reads as empty. */
export const jsonObject = z.record(z.string(), z.unknown()).catch({});

export const text = maybe(z.string());
export const number = maybe(z.number());
/** A decimal money amount, sent as text or as a number. */
export const amount = maybe(z.union([z.string(), z.number()]));
