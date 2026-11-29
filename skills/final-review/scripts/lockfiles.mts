/**
 * Lockfiles of any language, which a package manager writes: the one list that final-review's scope commands, its gate
 * script and second-opinion's diff all leave out.
 */
export const LOCKFILES = [
	'*.lock',
	'*.lockb',
	'*.lockfile',
	'*-lock.json',
	'*-lock.yaml',
	'*-lock.yml',
	'packages.lock.json',
	'npm-shrinkwrap.json',
	'go.sum',
];

/** Git pathspecs that leave every lockfile out, in any directory. */
export const SKIP_LOCKS = LOCKFILES.map((name) => `:(exclude,glob)**/${name}`);

/** Git pathspecs that match only lockfiles, in any directory. */
export const ONLY_LOCKS = LOCKFILES.map((name) => `:(glob)**/${name}`);
