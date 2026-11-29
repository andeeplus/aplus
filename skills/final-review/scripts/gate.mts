/**
 * Measures a change for final-review, and keeps its verdict so a later run on the same diff can reuse it.
 *
 * Usage: node --experimental-strip-types gate.mts facts --base <ref>
 *        node --experimental-strip-types gate.mts read --base <ref> [--all] [--posture <balanced|strict>]
 *        node --experimental-strip-types gate.mts write --base <ref> --verdict "<ready to ship|not ready>" --reviews <all|none|list> [--posture <balanced|strict>] [--reason "<one line>"]
 *        node --experimental-strip-types gate.mts scan --base <ref>
 *        node --experimental-strip-types gate.mts locks
 *
 * Run it from inside the repository. `<ref>` is the base the change targets, such as `origin/<integration branch>`.
 * The change is the working tree below the current directory against the merge base, plus untracked files there, with
 * paths from the repository root. `facts` prints its size without lockfiles, as advice for the agent's choice of
 * reviews; the stamp covers lockfiles too, so a lockfile change runs the gate again. `--reviews` is `all`, `none`, or a comma-separated list of `tests`, `quality`, `docs`
 * and `second-opinion`. `--posture` is `balanced` (the default) or `strict`. `write` stamps a verdict with its posture,
 * and refuses to skip a review without a reason. `read` prints a `ready to ship` stamp's verdict, reviews, posture and
 * reason when the change is the one stamped, and exits 1 otherwise; with `--all`, a stamp that skipped a review does
 * not count, and at `strict`, a `balanced` stamp does not. The stamp lives under the common git dir, one per branch
 * shared by every worktree, or one per worktree on a detached HEAD. `scan` prints each added line, outside lockfiles
 * and prose, that matches a workaround pattern, as leads for the quality reviewer; it never decides. `locks` prints the
 * pathspecs that leave lockfiles out of the scope commands, one per line.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ONLY_LOCKS, SKIP_LOCKS } from './lockfiles.mts';

export const MAX_FILES = 4;
export const MAX_LINES = 60;

export const REVIEWS = ['tests', 'quality', 'docs', 'second-opinion'] as const;
export type Review = (typeof REVIEWS)[number];

const VERDICTS = ['ready to ship', 'not ready'] as const;
export type Verdict = (typeof VERDICTS)[number];

export type DiffFile = {
	status: string;
	path: string;
	oldPath?: string;
	additions: number;
	deletions: number;
	binary: boolean;
};

/** How much of code-quality's standard the reviews apply; `strict` covers `balanced`. */
export const POSTURES = ['balanced', 'strict'] as const;
export type Posture = (typeof POSTURES)[number];

export type Stamp = { id: string; verdict: Verdict; reviews: Review[]; posture: Posture; reason?: string };

/** A named regular expression the scan matches against each added line. */
export type Pattern = { name: string; regex: RegExp };

export type AddedLine = { path: string; line: number; text: string };

/**
 * The default scan, one pattern per kind of workaround, across languages.
 *
 * @remarks
 * A pattern errs toward a false hit: the scan feeds a reviewer, who dismisses a hit that is not a workaround. Each
 * pattern sees one line, so a handler split across lines, such as an empty `catch` block, is left to the reviewer.
 * An unbound `catch {` counts, since it discards the error.
 */
export const SCAN_PATTERNS: Pattern[] = [
	{
		name: 'sleep',
		regex: /\b(?:u|nano)?[Ss]leep(?:_for|_until)?\s*\(|\bsleep\s+\d|\bdelay\s*\(\s*\d|\b(?:setTimeout|setInterval|setImmediate|queueMicrotask|requestAnimationFrame|waitForTimeout|Task\.Delay|process\.nextTick)\s*\(/,
	},
	{
		name: 'timeout',
		regex: /(?:[Tt]imeout|TIMEOUT|[Dd]eadline|DEADLINE)\w*["']?\s*[:=]\s*\d|\.timeout\s*\(\s*\d|\bWith(?:Timeout|Deadline)\s*\(/,
	},
	{ name: 'retry', regex: /[Rr]etr(?:y|ies|ied|ying)|RETR(?:Y|IES)/ },
	{
		name: 'swallow',
		regex: /\bcatch\s*\{|\bcatch\s*\([^)]*\)\s*\{\s*(?:\/\*.*\*\/\s*)?\}|\.catch\(\s*(?:\(\s*\w*\s*\)|\w+)\s*=>\s*(?:\{\s*\}|undefined|null)\s*\)|\bexcept\b[^:]*:\s*(?:pass|\.\.\.)\s*$|^\s*except\s*:|^\s*pass\s*$|\bsuppress\(\s*\w*(?:Exception|Error)|\brescue\s+nil\b|\|\|\s*true\b|\b_\s*=\s*err\b|\blet\s+_\s*=/,
	},
	{
		name: 'suppress',
		regex: /@ts-(?:ignore|nocheck|expect-error)|#\s*type:\s*ignore|#\s*(?:noqa|nosec|pyright:\s*ignore|pylint:\s*disable|pragma:\s*no\s+cover)|\/\/\s*(?:nolint|ignore:)|NOLINT|#!?\[allow\(|@Suppress\w*|\b(?:eslint|oxlint|stylelint|swiftlint)[-:]disable|\b(?:biome|deno-lint)-ignore|rubocop:disable|shellcheck\s+disable|@phpstan-ignore|phpcs:ignore|\b(?:istanbul|c8|v8)\s+ignore|#pragma\s+warning\s+disable|NOSONAR/,
	},
	{
		name: 'type-escape',
		regex: /\bas\s+any\b|\bas\s+unknown\s+as\b|:\s*any(?:\[\])?\s*(?:[;,)=|>\]}]|$)|[<,]\s*any\s*>|:\s*Any\b|\bas!|\binterface\s*\{\s*\}|\bunsafe\b|\btransmute\b|\breinterpret_cast\b|\b(?:typing\.)?cast\(/,
	},
	{
		name: 'patch',
		regex: /[Mm]onkey.?[Pp]atch|\.prototype\.\w+\s*=|__proto__|\b(?:globalThis|window|global)\.\w+\s*=(?!=)|\bsetattr\(|\bmock\.patch\b|@patch\(|patchedDependencies|patch-package|"(?:overrides|resolutions)"\s*:|^\s*replace\s+\S+.*=>|^\s*\[patch\./,
	},
	{
		name: 'accessor',
		regex: /\bObject\.defineProperty\(|\bnew\s+Proxy\(|\bget\s+\w+\s*\(\s*\)\s*(?::[^{]*)?\{|@(?:cached_)?property\b|\bby\s+lazy\b|\bLazy<|__getattr__|\bmethod_missing\b|\b__get\s*\(/,
	},
	{ name: 'marker', regex: /\b(?:TODO|FIXME|HACK|XXX)\b|\b[Ww]ork[- ]?[Aa]round|\bWORK[- ]?AROUND/ },
];

/** The project's scan file, read from the merge base so a change cannot edit its own scan. */
export const SCAN_FILE = '.final-review-scan';

/**
 * Applies a scan file to the defaults. Each line is `name = regex`, or `name = /regex/flags`: a new name adds a
 * pattern, a default's name replaces it, and `name =` alone drops it. Blank lines and lines starting with `#` are skipped.
 * The `g` and `y` flags are refused: they make `test` stateful.
 */
export function scanPatterns(text: string, defaults: Pattern[] = SCAN_PATTERNS): Pattern[] {
	const patterns = new Map(defaults.map((pattern) => [pattern.name, pattern]));
	for (const [index, raw] of text.split('\n').entries()) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		const match = /^([\w-]+)\s*=\s*(.*)$/.exec(line);
		if (!match) throw new Error(`${SCAN_FILE}:${index + 1}: expected "name = regex"`);
		const [, name, source] = match;
		if (!source) {
			patterns.delete(name);
			continue;
		}
		const literal = /^\/(.+)\/([a-z]*)$/.exec(source);
		if (literal && /[gy]/.test(literal[2])) {
			throw new Error(`${SCAN_FILE}:${index + 1}: the g and y flags make a pattern skip matches; drop them`);
		}
		try {
			patterns.set(name, { name, regex: literal ? new RegExp(literal[1], literal[2]) : new RegExp(source) });
		} catch (error) {
			throw new Error(`${SCAN_FILE}:${index + 1}: ${error instanceof Error ? error.message : error}`);
		}
	}
	return [...patterns.values()];
}

/**
 * A path from a diff header: git quotes a name with unusual characters, C-style with octal bytes, and ends an
 * unquoted name that holds a space with a tab.
 */
export function diffPath(raw: string): string {
	if (!raw.startsWith('"')) return raw.replace(/\t$/, '');
	const bytes: number[] = [];
	const escapes: Record<string, number> = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11 };
	const chars = [...raw.slice(1)];
	for (let i = 0; i < chars.length && chars[i] !== '"'; i++) {
		if (chars[i] !== '\\') {
			bytes.push(...Buffer.from(chars[i]));
			continue;
		}
		const octal = /^[0-7]{3}/.exec(chars.slice(i + 1, i + 4).join(''));
		if (octal) {
			bytes.push(Number.parseInt(octal[0], 8));
			i += 3;
		} else {
			const next = chars[++i];
			bytes.push(escapes[next] ?? next.charCodeAt(0));
		}
	}
	return Buffer.from(bytes).toString('utf8');
}

/** Parses `git diff --unified=0` into its added lines, numbered as in the new file. A deleted file adds none. */
export function addedLines(diff: string): AddedLine[] {
	const added: AddedLine[] = [];
	let file: string | undefined;
	let line = 0;
	let inHunk = false;
	for (const text of diff.split('\n')) {
		if (text.startsWith('diff --git ')) {
			inHunk = false;
			file = undefined;
		} else if (!inHunk && text.startsWith('+++ ')) {
			const target = diffPath(text.slice(4));
			file = target.startsWith('b/') ? target.slice(2) : undefined;
		} else if (text.startsWith('@@ ')) {
			const start = /^@@ -\S+ \+(\d+)/.exec(text);
			if (!start) throw new Error(`Bad hunk header: ${text}`);
			line = Number(start[1]);
			inHunk = true;
		} else if (inHunk && text.startsWith('+')) {
			if (file) added.push({ path: file, line, text: text.slice(1) });
			line++;
		} else if (inHunk && text.startsWith(' ')) {
			line++;
		}
	}
	return added;
}

/** Each added line that matches a pattern, with the names of every pattern it matches. */
export function scanLines(lines: AddedLine[], patterns: Pattern[]): (AddedLine & { names: string[] })[] {
	return lines.flatMap((added) => {
		const names = patterns.filter(({ regex }) => regex.test(added.text)).map(({ name }) => name);
		return names.length > 0 ? [{ ...added, names }] : [];
	});
}

type NamedFile = { status: string; path: string; oldPath?: string };
type Counts = { additions: number; deletions: number; binary: boolean };

/** Drops the empty record a trailing NUL leaves. */
function records(raw: string): string[] {
	const parts = raw.split('\0');
	if (parts.at(-1) === '') parts.pop();
	return parts;
}

/** Parses `git diff -z --name-status`. A rename or copy is status, old path, new path. */
export function parseNameStatus(raw: string): NamedFile[] {
	const parts = records(raw);
	const files: NamedFile[] = [];
	for (let i = 0; i < parts.length;) {
		const status = parts[i++];
		const paired = status.startsWith('R') || status.startsWith('C');
		const oldPath = paired ? parts[i++] : undefined;
		const filePath = parts[i++];
		if (!status || !filePath || (paired && !oldPath)) throw new Error('Bad name-status record');
		files.push(oldPath ? { status, path: filePath, oldPath } : { status, path: filePath });
	}
	return files;
}

/** Parses `git diff -z --numstat`, keyed by the new path. A `-` count is a binary file. */
export function parseNumstat(raw: string): Map<string, Counts> {
	const parts = records(raw);
	const counts = new Map<string, Counts>();
	for (let i = 0; i < parts.length;) {
		const match = /^(-|\d+)\t(-|\d+)\t(.*)$/.exec(parts[i++]);
		if (!match) throw new Error('Bad numstat record');
		let filePath = match[3];
		if (filePath === '') {
			i++;
			filePath = parts[i++];
			if (!filePath) throw new Error('Bad numstat rename');
		}
		const binary = match[1] === '-';
		counts.set(filePath, {
			additions: binary ? 0 : Number(match[1]),
			deletions: binary ? 0 : Number(match[2]),
			binary,
		});
	}
	return counts;
}

/** Joins a name-status parse with its numstat. A path with no count fails, so no file goes unmeasured. */
export function withCounts(named: NamedFile[], counts: Map<string, Counts>): DiffFile[] {
	return named.map((file) => {
		const count = counts.get(file.path);
		if (!count) throw new Error(`No line count for ${file.path}`);
		return { ...file, ...count };
	});
}

/** A test file is `*.test.*`, `*.spec.*`, `*_test.*`, or anything under `__tests__`. */
export function isTestPath(file: string): boolean {
	const segments = file.replaceAll('\\', '/').split('/');
	const base = segments.pop() ?? '';
	return TEST_NAME.test(base) || segments.some((segment) => /^(?:__tests__|tests?|specs?)$/.test(segment));
}

/**
 * A test file's name across languages: `a.test.ts`, `a.spec.js`, `a_test.go`, `user_spec.rb`, `test_models.py`,
 * `conftest.py`, `FooTest.java`, `FooTests.cs` and `TestFoo.java`.
 */
const TEST_NAME =
	/\.(?:test|spec)\.[^.]+$|_(?:test|spec)\.[^.]+$|^test_[^.]+\.[^.]+$|^conftest\.py$|[a-z0-9]Tests?\.[^.]+$|^Test[A-Z]\w*\.[^.]+$/;

/**
 * Prose: Markdown and similar markup, and license or notice files. `facts` does not count a new one as new source;
 * `scan` skips it.
 */
export function isProsePath(file: string): boolean {
	const base = path.posix.basename(file.replaceAll('\\', '/'));
	return /\.(md|mdx|rst|adoc)$/i.test(base) || /^(?:LICEN[CS]E|NOTICE|COPYING|AUTHORS)\b[\w.-]*$/.test(base);
}

function directory(file: string): string {
	return path.posix.dirname(file.replaceAll('\\', '/'));
}

export function changedLines(files: DiffFile[]): number {
	return files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
}

/** What makes a change more than small, as advice; empty when it is small. A new test or prose file is not new source. */
export function blockers(files: DiffFile[]): string[] {
	const reasons: string[] = [];
	if (files.length > MAX_FILES) reasons.push(`${files.length} files, over ${MAX_FILES}`);
	const lines = changedLines(files);
	if (lines > MAX_LINES) reasons.push(`${lines} lines, over ${MAX_LINES}`);
	for (const file of files) {
		if (file.binary) reasons.push(`binary file: ${file.path}`);
		else if (file.status.startsWith('C')) reasons.push(`copied file: ${file.oldPath} -> ${file.path}`);
		else if (file.status.startsWith('R')) {
			if (directory(file.oldPath ?? '') !== directory(file.path))
				reasons.push(`moved across directories: ${file.oldPath} -> ${file.path}`);
		} else if (file.status.startsWith('A')) {
			if (!isTestPath(file.path) && !isProsePath(file.path)) reasons.push(`new source file: ${file.path}`);
		} else if (!/^[MD]/.test(file.status)) reasons.push(`${file.status} change: ${file.path}`);
	}
	return reasons;
}

/** `all`, `none`, or a comma-separated list of review names, without repeats. */
export function parseReviews(value: string): Review[] {
	if (value === 'all') return [...REVIEWS];
	if (value === 'none') return [];
	const names = value.split(',').map((name) => name.trim());
	for (const name of names) {
		if (!REVIEWS.includes(name as Review))
			throw new Error(`Unknown review "${name}"; use all, none or ${REVIEWS.join(', ')}.`);
	}
	return REVIEWS.filter((name) => names.includes(name));
}

export function isFull(reviews: Review[]): boolean {
	return REVIEWS.every((name) => reviews.includes(name));
}

/** The identity of a change: each path and its working-tree bytes, so committing the same bytes keeps it. */
export function changeId(entries: { path: string; content: Buffer | null }[]): string {
	const hash = createHash('sha256');
	for (const entry of [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
		hash.update(`${entry.path}\0${entry.content === null ? '0' : '1'}`);
		if (entry.content !== null) hash.update(entry.content);
		hash.update('\0');
	}
	return hash.digest('hex');
}

/** Line count of a file, a last line without a newline included. */
export function countLines(content: Buffer): number {
	if (content.length === 0) return 0;
	let lines = 0;
	for (const byte of content) if (byte === 10) lines++;
	return content[content.length - 1] === 10 ? lines : lines + 1;
}

/**
 * The stamp's key: a hash of the branch's name, or, on a detached HEAD, of the worktree's git dir, so detached
 * worktrees keep separate stamps.
 *
 * @remarks
 * A hash keeps every stamp a flat file, so a branch named like the directory of an earlier one, such as `fix` after
 * `fix/thing`, cannot collide with it.
 */
function stampKey(cwd: string): string {
	const branch = git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
	const owner =
		branch === 'HEAD' ? `worktree:${git(cwd, ['rev-parse', '--absolute-git-dir']).trim()}` : `branch:${branch}`;
	return createHash('sha256').update(owner).digest('hex').slice(0, 32);
}

/** The stamp file for a key from `stampKey`. A key that is not a plain file name is refused. */
export function gateFile(commonDir: string, key: string): string {
	if (!/^[\w-]+$/.test(key)) throw new Error(`Refusing stamp key ${key}`);
	return path.join(path.resolve(commonDir, 'gate'), key);
}

export function parseStamp(text: string): Stamp | undefined {
	const fields = new Map<string, string>();
	for (const line of text.split('\n')) {
		const split = line.indexOf('=');
		if (split > 0) fields.set(line.slice(0, split), line.slice(split + 1));
	}
	const id = fields.get('id');
	const verdict = fields.get('verdict');
	const reviews = fields.get('reviews');
	const posture = fields.get('posture');
	if (!id || !VERDICTS.includes(verdict as Verdict) || reviews === undefined) return undefined;
	if (!POSTURES.includes(posture as Posture)) return undefined;
	let parsed: Review[];
	try {
		parsed = parseReviews(reviews);
	} catch {
		return undefined;
	}
	const reason = fields.get('reason');
	return {
		id,
		verdict: verdict as Verdict,
		reviews: parsed,
		posture: posture as Posture,
		...(reason ? { reason } : {}),
	};
}

export function formatStamp(stamp: Stamp): string {
	const reviews = isFull(stamp.reviews) ? 'all' : stamp.reviews.length === 0 ? 'none' : stamp.reviews.join(',');
	const reason = stamp.reason ? `reason=${stamp.reason}\n` : '';
	return `id=${stamp.id}\nverdict=${stamp.verdict}\nreviews=${reviews}\nposture=${stamp.posture}\n${reason}`;
}

/**
 * A `ready to ship` stamp answers a run on the same change at the same or a lower posture, except that one that
 * skipped a review never answers a run of every review.
 */
export function reusable(
	stamp: Stamp | undefined,
	id: string,
	all = false,
	posture: Posture = 'balanced',
): stamp is Stamp {
	return (
		stamp !== undefined &&
		stamp.id === id &&
		stamp.verdict === 'ready to ship' &&
		(!all || isFull(stamp.reviews)) &&
		(posture === 'balanced' || stamp.posture === 'strict')
	);
}

/** Why a stamp on the same change does not answer this run. */
function unusable(stamp: Stamp, all: boolean): string {
	if (stamp.verdict !== 'ready to ship') return 'stamped not ready; run the gate\n';
	if (all && !isFull(stamp.reviews)) return 'stamped with a review skipped; run all of them\n';
	return 'stamped at balanced; run the gate at strict\n';
}

function git(cwd: string, args: string[]): string {
	return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/**
 * What git stores for a path in the working tree: a file's bytes, a link's target, a marker for a directory such as a
 * nested repository or for a special file such as a pipe, which is never read, or `null` when the path is gone.
 */
export function entryContent(absolute: string): Buffer | null {
	let stat;
	try {
		stat = lstatSync(absolute);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === 'ENOENT' || code === 'ENOTDIR') return null;
		throw error;
	}
	if (stat.isSymbolicLink()) return Buffer.from(`link:${readlinkSync(absolute)}`);
	if (stat.isDirectory()) return Buffer.from('directory');
	if (!stat.isFile()) return Buffer.from('special');
	return readFileSync(absolute);
}

/**
 * The working tree below `cwd` against the merge base, plus untracked files, and the identity of those bytes. Paths
 * are from the repository root, wherever `cwd` is.
 */
export function collect(cwd: string, base: string): { files: DiffFile[]; id: string } {
	const mergeBase = git(cwd, ['merge-base', base, 'HEAD']).trim();
	const root = git(cwd, ['rev-parse', '--show-toplevel']).trim();
	const diff = (format: string) =>
		git(cwd, ['diff', '-z', format, '--find-renames', '--no-relative', mergeBase, '--', '.', ...SKIP_LOCKS]);
	const files = withCounts(parseNameStatus(diff('--name-status')), parseNumstat(diff('--numstat')));
	for (const file of git(cwd, [
		'ls-files',
		'-z',
		'--full-name',
		'--others',
		'--exclude-standard',
		'--',
		'.',
		...SKIP_LOCKS,
	])
		.split('\0')
		.filter(Boolean)) {
		const content = entryContent(path.join(root, file)) ?? Buffer.alloc(0);
		const binary = content.includes(0);
		files.push({ status: 'A', path: file, additions: binary ? 0 : countLines(content), deletions: 0, binary });
	}
	const lockPaths = [
		...git(cwd, ['diff', '-z', '--name-only', '--no-relative', mergeBase, '--', ...ONLY_LOCKS]).split('\0'),
		...git(cwd, ['ls-files', '-z', '--full-name', '--others', '--exclude-standard', '--', ...ONLY_LOCKS]).split(
			'\0',
		),
	].filter(Boolean);
	const paths = new Set([
		...files.flatMap((file) => (file.oldPath ? [file.path, file.oldPath] : [file.path])),
		...lockPaths,
	]);
	const entries = [...paths].map((file) => ({ path: file, content: entryContent(path.join(root, file)) }));
	return { files, id: changeId(entries) };
}

/**
 * The added lines of the change below `cwd`: the diff from `mergeBase` to the working tree, and every line of each
 * untracked regular text file. Paths are from the repository `root`.
 *
 * @remarks
 * The prefix, context, rename, relative-path, submodule and text-conversion options override the user's diff
 * configuration, which would otherwise change the headers or the lines the parser reads.
 */
function collectAdded(cwd: string, root: string, mergeBase: string): AddedLine[] {
	const added = addedLines(
		git(cwd, [
			'-c',
			'core.quotePath=false',
			'diff',
			'--unified=0',
			'--inter-hunk-context=0',
			'--find-renames',
			'--src-prefix=a/',
			'--dst-prefix=b/',
			'--no-relative',
			'--submodule=short',
			'--no-color',
			'--no-ext-diff',
			'--no-textconv',
			mergeBase,
			'--',
			'.',
			...SKIP_LOCKS,
		]),
	);
	for (const file of git(cwd, [
		'ls-files',
		'-z',
		'--full-name',
		'--others',
		'--exclude-standard',
		'--',
		'.',
		...SKIP_LOCKS,
	])
		.split('\0')
		.filter(Boolean)) {
		const absolute = path.join(root, file);
		if (!lstatSync(absolute).isFile()) continue;
		const content = readFileSync(absolute);
		if (content.includes(0)) continue;
		content
			.toString('utf8')
			.split('\n')
			.forEach((text, index, all) => {
				if (index < all.length - 1 || text) added.push({ path: file, line: index + 1, text });
			});
	}
	return added;
}

/** The scan file at `ref`, or nothing when it has none. */
function scanFileAt(root: string, ref: string): string | undefined {
	if (!git(root, ['ls-tree', '--name-only', ref, '--', SCAN_FILE]).trim()) return undefined;
	return git(root, ['show', `${ref}:${SCAN_FILE}`]);
}

const USAGE =
	'Usage: gate.mts facts --base <ref>\n       gate.mts read --base <ref> [--all] [--posture <balanced|strict>]\n       gate.mts write --base <ref> --verdict "<ready to ship|not ready>" --reviews <all|none|list> [--posture <balanced|strict>] [--reason "<one line>"]\n       gate.mts scan --base <ref>\n       gate.mts locks';

export type Result = { code: number; stdout: string; stderr: string };

/** Runs one command against the repository at `cwd`; the command line below only prints its result. */
export function run(args: string[], cwd: string): Result {
	const out: string[] = [];
	const done = (code: number, stderr = ''): Result => ({
		code,
		stdout: out.map((line) => `${line}\n`).join(''),
		stderr,
	});
	try {
		const { values, positionals } = parseArgs({
			args: args.filter((arg) => arg !== '--'),
			options: {
				base: { type: 'string' },
				all: { type: 'boolean', default: false },
				verdict: { type: 'string' },
				reviews: { type: 'string' },
				reason: { type: 'string' },
				posture: { type: 'string', default: 'balanced' },
			},
			allowPositionals: true,
		});
		const [command] = positionals;
		if (command === 'locks') {
			out.push(...SKIP_LOCKS);
			return done(0);
		}
		if (!values.base || !['facts', 'read', 'write', 'scan'].includes(command)) throw new Error(USAGE);
		if (!POSTURES.includes(values.posture as Posture)) throw new Error(`--posture is ${POSTURES.join(' or ')}.`);
		const posture = values.posture as Posture;

		if (command === 'scan') {
			const mergeBase = git(cwd, ['merge-base', values.base, 'HEAD']).trim();
			const root = git(cwd, ['rev-parse', '--show-toplevel']).trim();
			const projectScan = scanFileAt(root, mergeBase);
			const local = path.join(root, SCAN_FILE);
			const edited = (existsSync(local) ? readFileSync(local, 'utf8') : undefined) !== projectScan;
			const patterns = projectScan === undefined ? SCAN_PATTERNS : scanPatterns(projectScan);
			const code = collectAdded(cwd, root, mergeBase).filter(
				(added) => added.path !== SCAN_FILE && !isProsePath(added.path),
			);
			const hits = scanLines(code, patterns);
			out.push(
				`patterns: ${patterns.map(({ name }) => name).join(', ') || 'none'}${projectScan === undefined ? '' : ` (with ${SCAN_FILE})`}`,
			);
			if (edited) {
				const used = projectScan === undefined ? 'the default patterns' : "the merge base's copy";
				out.push(`note: the change edits ${SCAN_FILE}; the scan uses ${used}`);
			}
			for (const hit of hits)
				out.push(`${hit.path}:${hit.line}  ${hit.names.join(',')}  ${hit.text.trim().slice(0, 200)}`);
			out.push(`hits: ${hits.length}`);
			return done(0);
		}

		const { files, id } = collect(cwd, values.base);

		if (command === 'facts') {
			const why = blockers(files);
			out.push(
				`files: ${files.length} of at most ${MAX_FILES}`,
				`lines: ${changedLines(files)} of at most ${MAX_LINES}`,
			);
			out.push(`small: ${why.length === 0 ? 'yes' : 'no'}`, ...why.map((reason) => `- ${reason}`));
			return done(0);
		}

		const file = gateFile(path.resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']).trim()), stampKey(cwd));
		if (command === 'read') {
			const stamp = existsSync(file) ? parseStamp(readFileSync(file, 'utf8')) : undefined;
			if (stamp?.id !== id) return done(1, 'unstamped\n');
			if (!reusable(stamp, id, values.all, posture)) return done(1, unusable(stamp, values.all));
			out.push(stamp.verdict, isFull(stamp.reviews) ? 'all' : stamp.reviews.join(',') || 'none', stamp.posture);
			if (stamp.reason) out.push(stamp.reason);
			return done(0);
		}

		if (values.reviews === undefined || !VERDICTS.includes(values.verdict as Verdict)) throw new Error(USAGE);
		const reviews = parseReviews(values.reviews);
		const reason = values.reason?.trim();
		if (reason?.includes('\n')) throw new Error('--reason is one line.');
		if (!isFull(reviews) && !reason) {
			throw new Error('Skipping a review needs --reason: why this change does not need it.');
		}
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(
			file,
			formatStamp({ id, verdict: values.verdict as Verdict, reviews, posture, ...(reason ? { reason } : {}) }),
		);
		return done(0);
	} catch (error) {
		return done(1, `[error] ${error instanceof Error ? error.message : error}\n`);
	}
}

const isMain = process.argv[1] !== undefined && realpathSync(process.argv[1]) === import.meta.filename;

if (isMain) {
	const result = run(process.argv.slice(2), process.cwd());
	process.stdout.write(result.stdout);
	process.stderr.write(result.stderr);
	process.exitCode = result.code;
}
