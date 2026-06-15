import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findDiffscopeConfigPath, parseDiffscopeConfig, resolveDiffscopeConfig } from './config';

let tempDir: string;

beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'diffscope-config-test-'));
});

afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
});

const writeConfig = (dir: string, content: string): string => {
    mkdirSync(dir, { recursive: true });
    const path = join(dir, '.diffscope.yml');
    writeFileSync(path, content);
    return path;
};

describe('findDiffscopeConfigPath', () => {
    it('returns the config in the same directory', () => {
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\n');
        expect(findDiffscopeConfigPath(tempDir)).toBe(path);
    });

    it('walks up parent directories', () => {
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\n');
        const child = join(tempDir, 'src', 'utils');
        expect(findDiffscopeConfigPath(child)).toBe(path);
    });

    it('returns null when no config exists in the chain', () => {
        expect(findDiffscopeConfigPath(tempDir)).toBeNull();
    });

    it('stops at the first match when multiple exist on the chain', () => {
        writeConfig(tempDir, 'model: parent\n');
        const childDir = join(tempDir, 'sub');
        const childPath = writeConfig(childDir, 'model: child\n');
        expect(findDiffscopeConfigPath(childDir)).toBe(childPath);
    });

    it('finds the config when the start dir is nested more than 10 levels deep', () => {
        // Regression test: the previous MAX_WALK_DEPTH = 10 guard would
        // incorrectly return null for starts deeper than 10 levels.
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\n');
        // Build a 15-level deep child path: tempDir / a / a / a / a / a / a / a / a / a / a / a / a / a / a
        let deep = tempDir;
        for (let i = 0; i < 15; i++) deep = join(deep, 'a');
        // Create the deepest dir so existsSync on the candidate path resolves correctly.
        mkdirSync(deep, { recursive: true });
        expect(findDiffscopeConfigPath(deep)).toBe(path);
    });
});

describe('parseDiffscopeConfig', () => {
    it('parses a minimal config', () => {
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\n');
        expect(parseDiffscopeConfig(path)).toEqual({
            model: 'ollama:qwen3.5:latest',
        });
    });

    it('parses config with base_url', () => {
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\nbase_url: http://10.0.0.1:11434\n');
        expect(parseDiffscopeConfig(path)).toEqual({
            model: 'ollama:qwen3.5:latest',
            base_url: 'http://10.0.0.1:11434',
        });
    });

    it('passes through unknown keys without error', () => {
        const path = writeConfig(tempDir, 'model: ollama:qwen3.5:latest\nmodel_weak: ollama:other\nstrictness: 2\n');
        const parsed = parseDiffscopeConfig(path);
        expect(parsed.model).toBe('ollama:qwen3.5:latest');
    });

    it('throws a wrapped error on malformed YAML', () => {
        const path = writeConfig(tempDir, 'this is: not valid: yaml: [[[\n');
        expect(() => parseDiffscopeConfig(path)).toThrow(/Diffscope config: Unable to parse YAML/);
    });

    it('throws when model is an empty string', () => {
        const path = writeConfig(tempDir, 'model: ""\n');
        expect(() => parseDiffscopeConfig(path)).toThrow();
    });
});

describe('resolveDiffscopeConfig', () => {
    it('returns model and baseUrl with default baseUrl when not set', () => {
        writeConfig(tempDir, 'model: ollama:qwen3.5:latest\n');
        const resolved = resolveDiffscopeConfig(tempDir);
        expect(resolved.model).toBe('ollama:qwen3.5:latest');
        expect(resolved.baseUrl).toBe('http://localhost:11434');
        expect(resolved.configPath).toBe(join(tempDir, '.diffscope.yml'));
    });

    it('honors a custom base_url from the config', () => {
        writeConfig(tempDir, 'model: ollama:qwen3.5:latest\nbase_url: http://192.168.1.5:11434\n');
        const resolved = resolveDiffscopeConfig(tempDir);
        expect(resolved.baseUrl).toBe('http://192.168.1.5:11434');
    });

    it('throws with a clear message when no config file exists in the chain', () => {
        expect(() => resolveDiffscopeConfig(tempDir)).toThrow(/No \.diffscope\.yml found/);
    });

    it('throws with a clear message when the model field is absent', () => {
        writeConfig(tempDir, 'base_url: http://localhost:11434\n');
        expect(() => resolveDiffscopeConfig(tempDir)).toThrow(/missing required `model:`/);
    });
});
