import type { z } from 'zod';

/**
 * Parses `data` with a Zod schema and throws a clear, contextual error on failure.
 * Use this at untyped boundaries (file I/O, network, env vars) where raw `schema.parse`
 * would give a `ZodError` that lacks the source context the user needs to debug.
 */
export const safeZodParser = <T>(data: unknown, schema: z.ZodType<T>, context: string): T => {
    const result = schema.safeParse(data);
    if (!result.success) {
        throw new Error(`${context}: Unable to parse schema`, { cause: result.error });
    }
    return result.data;
};
