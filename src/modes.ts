export type Mode = 'working' | 'staged' | 'last-commit' | 'branch';

export const MODES: Record<Mode, () => string[]> = {
    working: () => ['git', 'diff'],
    staged: () => ['git', 'diff', '--cached'],
    'last-commit': () => ['git', 'diff', 'HEAD~1'],
    branch: () => ['git', 'diff', `${process.env.BASE ?? 'main'}...HEAD`],
};

export const isMode = (value: string): value is Mode => value in MODES;
