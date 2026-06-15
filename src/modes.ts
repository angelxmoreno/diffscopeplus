export type Mode = 'working' | 'staged' | 'last-commit' | 'branch' | 'current';

/**
 * Each mode is a list of git commands. The wrapper runs them sequentially
 * and pipes the stdout of the LAST command to diffscope. Earlier commands
 * can do setup (e.g. `git add -N` to mark untracked as intent-to-add) without
 * their output going to diffscope.
 */
export const MODES: Record<Mode, () => string[][]> = {
    working: () => [['git', 'diff']],
    staged: () => [['git', 'diff', '--cached']],
    'last-commit': () => [['git', 'diff', 'HEAD~1']],
    branch: () => [['git', 'diff', `${process.env.BASE ?? 'main'}...HEAD`]],
    // 'current' includes untracked files by marking them as intent-to-add
    // (`git add -N`) before generating the diff. This is a no-op for already
    // tracked changes and reversible with `git reset` if you want to clear
    // the intent-to-add marks after the review.
    current: () => [
        ['git', 'add', '-N', '.'],
        ['git', 'diff'],
    ],
};

export const isMode = (value: string): value is Mode => Object.hasOwn(MODES, value);
