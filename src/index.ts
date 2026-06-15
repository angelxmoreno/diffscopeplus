#!/usr/bin/env bun
/**
 * diffscopeplus — wrapper around `diffscope review` that works around the
 * diffscope 0.5.28 bug where the top-level `model:` field in `.diffscope.yml`
 * is silently ignored. This binary reads `model:` and `base_url` from the
 * nearest `.diffscope.yml` (walking up from cwd) and forwards them to
 * diffscope as `--model` and `--base-url` on the command line.
 *
 * Modes (positional arg, default "working"):
 *   working       — `git diff` (unstaged working-tree changes)
 *   staged        — `git diff --cached`
 *   last-commit   — `git diff HEAD~1`
 *   branch        — `git diff main...HEAD` (or BASE env var)
 *
 * All extra CLI args are passed through to `diffscope review`. The first
 * positional arg is treated as the mode only when it does not look like a
 * diffscope flag, so you can do `diffscopeplus --strictness 3` without
 * having to spell out the mode.
 *
 * Examples:
 *   diffscopeplus                            # working mode
 *   diffscopeplus staged                     # staged mode
 *   diffscopeplus --strictness 3             # working mode + flag
 *   diffscopeplus branch -- --strictness 3   # branch mode + flag
 *   BASE=develop diffscopeplus branch        # custom base branch
 */

import { resolveDiffscopeConfig } from './config';
import { isMode, MODES, type Mode } from './modes';

const main = async (): Promise<void> => {
    const args = process.argv.slice(2);
    // Honor the standard `--` separator: if the user wrote `diffscopeplus -- --foo bar`,
    // the shell passes `--` as args[0] to signal "everything after this is a passthrough
    // argument, not a wrapper option". Strip it before doing mode detection.
    const cleanedArgs = args[0] === '--' ? args.slice(1) : args;
    // First arg is the mode only if it doesn't look like a diffscope flag.
    // Lets users do `diffscopeplus --strictness 3` without having to spell out the mode.
    const looksLikeFlag = (value: string | undefined): boolean => typeof value === 'string' && value.startsWith('--');
    // Pick the mode candidate: an arg that is present, not flag-shaped, and a valid mode name.
    // Default to 'working' when the first arg is a flag, missing, or not a recognized mode.
    const candidate = cleanedArgs[0];
    const modeArg: Mode = !looksLikeFlag(candidate) && isMode(candidate ?? '') ? (candidate as Mode) : 'working';
    // Passthrough is everything after the mode. If the first passthrough arg
    // is the standard `--` separator, strip it — the user wrote it to mark
    // the boundary between wrapper args and diffscope args, and we should
    // not forward it.
    const afterMode = looksLikeFlag(cleanedArgs[0]) ? cleanedArgs : cleanedArgs.slice(1);
    const passthrough = afterMode[0] === '--' ? afterMode.slice(1) : afterMode;
    if (!isMode(modeArg)) {
        console.error(`Unknown mode: ${modeArg}. Valid: ${Object.keys(MODES).join(', ')}`);
        process.exit(2);
    }

    const config = resolveDiffscopeConfig();
    console.error(`[diffscopeplus] using model ${config.model} via ${config.baseUrl}`);
    console.error(`[diffscopeplus] mode: ${modeArg}`);

    const diffCmds = MODES[modeArg]();
    // Run all git commands sequentially. The stdout of the LAST command is piped
    // to diffscope; earlier commands can be setup steps (e.g. `git add -N`)
    // whose output we discard.
    let diffProc: Bun.Subprocess | null = null;
    for (let i = 0; i < diffCmds.length; i++) {
        const isLast = i === diffCmds.length - 1;
        const cmd = diffCmds[i] as string[];
        const proc = Bun.spawn(cmd, {
            stdout: isLast ? 'pipe' : 'ignore',
            stderr: 'inherit',
        });
        if (!isLast) {
            // Setup command — wait for it to finish, then propagate failures.
            const setupExit = await proc.exited;
            if (setupExit !== 0) {
                throw new Error(`git setup command failed with exit code ${setupExit}: ${cmd.join(' ')}`);
            }
        } else {
            diffProc = proc;
        }
    }
    if (!diffProc) {
        // Unreachable: every mode has at least one command. Guarded for type narrowing.
        throw new Error(`Mode ${modeArg} produced no diff command`);
    }

    const reviewArgs = ['review', '--model', config.model, '--base-url', config.baseUrl, ...passthrough];
    const reviewProc = Bun.spawn(['diffscope', ...reviewArgs], {
        stdin: diffProc.stdout,
        stdout: 'inherit',
        stderr: 'inherit',
    });

    const exitCode = await reviewProc.exited;
    const diffExit = await diffProc.exited; // ensure both drained
    if (diffExit !== 0) {
        console.error(`git diff failed with exit code ${diffExit}`);
        process.exit(diffExit);
    }
    process.exit(exitCode);
};

await main();
