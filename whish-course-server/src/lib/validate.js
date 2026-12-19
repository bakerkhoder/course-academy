import { z } from 'zod';
import { badRequest } from './errors.js';

export { z };

/** Parse input with a zod schema, throwing a 400 with field errors on failure. */
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const fields = {};
    for (const issue of r.error.issues) fields[issue.path.join('.') || '_'] = issue.message;
    throw badRequest('Please check the highlighted fields', fields);
  }
  return r.data;
}

export const idParam = z.coerce.number().int().positive();
export const email = z.string().trim().toLowerCase().email('Enter a valid email').max(200);
export const password = z.string().min(8, 'Use at least 8 characters').max(200);
