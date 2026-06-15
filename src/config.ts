import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { safeZodParser } from './utils/safe-zod-parser';

const DiffscopeConfigSchema = z
    .object({
        model: z.string().min(1).optional(),
        base_url: z.string().url().optional(),
    })
    .passthrough();

export type DiffscopeConfig = z.infer<typeof DiffscopeConfigSchema>;

const CONFIG_FILENAME = '.diffscope.yml';

/**
 * Walks up from `startDir` looking for `.diffscope.yml`, matching diffscope's own lookup behavior.
 * Stops at the first match or when the filesystem root is reached (parent === current).
 */
export const findDiffscopeConfigPath = (startDir: string): string | null => {
    let current = resolve(startDir);
    // The loop is bounded by the parent === current FS-root check below,
    // so it cannot run away indefinitely.
    while (true) {
        const candidate = join(current, CONFIG_FILENAME);
        if (existsSync(candidate)) return candidate;
        const parent = dirname(current);
        if (parent === current) return null;
        current = parent;
    }
};

/**
 * Parses a diffscope config file into a typed shape.
 * Throws with a wrapped Error if the file is malformed or the schema is violated.
 */
export const parseDiffscopeConfig = (configPath: string): DiffscopeConfig => {
    const raw = readFileSync(configPath, 'utf8');
    let parsed: unknown;
    try {
        parsed = Bun.YAML.parse(raw);
    } catch (error) {
        throw new Error(`Diffscope config: Unable to parse YAML`, { cause: error });
    }
    return safeZodParser(parsed, DiffscopeConfigSchema, 'Diffscope config');
};

export type ResolvedDiffscopeConfig = {
    model: string;
    baseUrl: string;
    configPath: string;
};

const DEFAULT_BASE_URL = 'http://localhost:11434';

/**
 * Reads the nearest `.diffscope.yml` (walking up from `startDir`), parses it, and resolves
 * the model + base URL with the documented fallbacks:
 *   - `model`: required, no default. Throws if missing because the diffscope `model:` field
 *     is the load-bearing one (see diffscope docs / 0.5.28 bug workaround notes).
 *   - `base_url`: falls back to ollama's local default.
 *
 * Throws with a clear message if no config is found or the model field is absent.
 */
export const resolveDiffscopeConfig = (startDir: string = process.cwd()): ResolvedDiffscopeConfig => {
    const configPath = findDiffscopeConfigPath(startDir);
    if (!configPath) {
        throw new Error(`No ${CONFIG_FILENAME} found walking up from ${startDir}`);
    }
    const parsed = parseDiffscopeConfig(configPath);
    if (!parsed.model) {
        throw new Error(
            `${configPath}: missing required \`model:\` field (diffscope's 0.5.28 bug ignores this YAML key, so the wrapper must read it and forward as --model on the CLI)`,
        );
    }
    return {
        model: parsed.model,
        baseUrl: parsed.base_url ?? DEFAULT_BASE_URL,
        configPath,
    };
};
