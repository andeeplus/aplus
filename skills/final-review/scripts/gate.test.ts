import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import {
	MAX_FILES,
	MAX_LINES,
	SCAN_FILE,
	SCAN_PATTERNS,
	addedLines,
	blockers,
	changeId,
	countLines,
	diffPath,
	entryContent,
	gateFile,
	isFull,
	isProsePath,
	isTestPath,
	run as gate,
	parseNameStatus,
	parseNumstat,
	parseReviews,
	parseStamp,
	reusable,
	scanLines,
	scanPatterns,
	withCounts,
	type DiffFile,
} from './gate.mts';

const SCRIPT = path.join(import.meta.dirname, 'gate.mts');

function file(overrides: Partial<DiffFile> & Pick<DiffFile, 'path'>): DiffFile {
	return { status: 'M', additions: 1, deletions: 0, binary: false, ...overrides };
}

test('parses a rename and a binary file from git -z output', () => {
	const status = 'A\0bin.dat\0R050\0old.ts\0dir/new.ts\0';
	const numstat = '-\t-\tbin.dat\0' + '1\t0\t\0old.ts\0dir/new.ts\0';
	expect(withCounts(parseNameStatus(status), parseNumstat(numstat))).toEqual([
		{ status: 'A', path: 'bin.dat', additions: 0, deletions: 0, binary: true },
		{ status: 'R050', path: 'dir/new.ts', oldPath: 'old.ts', additions: 1, deletions: 0, binary: false },
	]);
});

test('a change is small only inside the file and line limits', () => {
	expect(blockers([])).toEqual([]);
	expect(blockers([file({ path: 'src/a.ts', additions: MAX_LINES })])).toEqual([]);
	expect(blockers([file({ path: 'src/a.ts', additions: MAX_LINES + 1 })])).toEqual([
		`${MAX_LINES + 1} lines, over ${MAX_LINES}`,
	]);
	const many = Array.from({ length: MAX_FILES + 1 }, (_, index) => file({ path: `src/f${index}.ts`, additions: 0 }));
	expect(blockers(many)).toEqual([`${MAX_FILES + 1} files, over ${MAX_FILES}`]);
});

test('a new test, doc or release note is small; new source, binaries, copies and moves across directories are not', () => {
	const fix = file({ path: 'src/a.ts' });
	expect(
		blockers([
			fix,
			file({ status: 'A', path: 'src/a.test.ts' }),
			file({ status: 'A', path: '.changeset/fix.md' }),
			file({ status: 'R100', path: 'src/b.ts', oldPath: 'src/old.ts', additions: 0 }),
		]),
	).toEqual([]);
	expect(blockers([fix, file({ status: 'A', path: 'src/b.ts' })])).toEqual(['new source file: src/b.ts']);
	expect(blockers([file({ path: 'logo.png', binary: true })])).toEqual(['binary file: logo.png']);
	expect(blockers([file({ status: 'C100', path: 'src/b.ts', oldPath: 'src/a.ts' })])).toEqual([
		'copied file: src/a.ts -> src/b.ts',
	]);
	expect(blockers([file({ status: 'R100', path: 'lib/a.ts', oldPath: 'src/a.ts' })])).toEqual([
		'moved across directories: src/a.ts -> lib/a.ts',
	]);
});

test('reviews parse as all, none or a list in a fixed order, and an unknown name fails', () => {
	expect(parseReviews('all')).toEqual(['tests', 'quality', 'docs', 'second-opinion']);
	expect(parseReviews('none')).toEqual([]);
	expect(parseReviews('docs, tests')).toEqual(['tests', 'docs']);
	expect(() => parseReviews('tests,lint')).toThrow(/Unknown review "lint"/);
	expect(isFull(parseReviews('all'))).toBe(true);
	expect(isFull(parseReviews('tests,quality,docs'))).toBe(false);
});

test('only a ready stamp answers, and never a run that wants every review or a stricter posture than it ran', () => {
	const skipped = parseStamp(
		'id=x\nverdict=ready to ship\nreviews=tests\nposture=balanced\nreason=typo in an error message\n',
	);
	expect(skipped).toEqual({
		id: 'x',
		verdict: 'ready to ship',
		reviews: ['tests'],
		posture: 'balanced',
		reason: 'typo in an error message',
	});
	expect(reusable(skipped, 'x')).toBe(true);
	expect(reusable(skipped, 'x', true)).toBe(false);
	expect(reusable(skipped, 'x', false, 'strict')).toBe(false);
	expect(reusable(skipped, 'y')).toBe(false);
	const strict = parseStamp('id=x\nverdict=ready to ship\nreviews=all\nposture=strict\n');
	expect(reusable(strict, 'x', true, 'strict')).toBe(true);
	expect(reusable(strict, 'x', true, 'balanced')).toBe(true);
	expect(reusable(parseStamp('id=x\nverdict=not ready\nreviews=all\nposture=strict\n'), 'x')).toBe(false);
	expect(parseStamp('id=x\nverdict=maybe\nreviews=all\nposture=strict\n')).toBeUndefined();
	expect(parseStamp('id=x\nverdict=ready to ship\nreviews=lint\nposture=strict\n')).toBeUndefined();
	expect(parseStamp('id=x\nverdict=ready to ship\nreviews=all\n')).toBeUndefined();
});

test('the change id follows the bytes, not the path order', () => {
	const first = { path: 'b.ts', content: Buffer.from('b') };
	const second = { path: 'a.ts', content: Buffer.from('a') };
	expect(changeId([first, second])).toBe(changeId([second, first]));
	expect(changeId([second])).not.toBe(changeId([{ path: 'a.ts', content: null }]));
	expect(countLines(Buffer.from('a\nb\n'))).toBe(2);
	expect(countLines(Buffer.from('a\nb'))).toBe(2);
});

test('a test file is recognised across languages and layouts', () => {
	for (const file of [
		'src/a.test.ts',
		'src/a.spec.js',
		'pkg/a_test.go',
		'app/test_models.py',
		'app/conftest.py',
		'src/main/java/FooTest.java',
		'src/FooTests.cs',
		'src/TestFoo.java',
		'spec/models/user_spec.rb',
		'tests/helpers.py',
		'src/test/java/Helper.java',
		'web/__tests__/a.ts',
	]) {
		expect(isTestPath(file), file).toBe(true);
	}
	for (const file of ['src/latest.ts', 'src/contest.py', 'src/Testament.java', 'src/attest.go', 'src/testing.ts']) {
		expect(isTestPath(file), file).toBe(false);
	}
});

test('the stamp file is a plain name inside the gate directory', () => {
	expect(gateFile('/repo/.git', 'a1b2')).toBe(path.resolve('/repo/.git/gate/a1b2'));
	expect(() => gateFile('/repo/.git', '../outside')).toThrow(/Refusing stamp key/);
	expect(() => gateFile('/repo/.git', 'fix/thing')).toThrow(/Refusing stamp key/);
});

test('stamps a verdict with the reviews that ran, keeps it through the commit, and drops it on a further edit', () => {
	const repo = mkdtempSync(path.join(os.tmpdir(), 'gate-'));
	try {
		const sh = (...args: string[]) => execFileSync('git', args, { cwd: repo });
		sh('init', '-q', '-b', 'main');
		sh('config', 'user.email', 'a@b.c');
		sh('config', 'user.name', 't');
		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
		sh('add', 'a.ts');
		sh('commit', '-qm', 'init');
		sh('checkout', '-q', '-b', 'fix/thing');
		const run = (...args: string[]) => {
			const { code, stdout, stderr } = gate(args, repo);
			return { status: code, stdout, stderr };
		};
		const stamp = (...extra: string[]) =>
			run('write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'tests', ...extra);

		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 2;\n');
		writeFileSync(path.join(repo, 'note.md'), 'Fix a.\n');
		expect(run('facts', '--base', 'main').stdout).toBe(
			`files: 2 of at most ${MAX_FILES}\nlines: 3 of at most ${MAX_LINES}\nsmall: yes\n`,
		);
		expect(run('read', '--base', 'main').stderr).toContain('unstamped');
		expect(stamp().stderr).toContain('needs --reason');
		expect(stamp('--reason', 'one constant').status).toBe(0);
		expect(run('read', '--base', 'main').stdout).toBe('ready to ship\ntests\nbalanced\none constant\n');
		expect(run('read', '--base', 'main', '--all').stderr).toContain('run all of them');

		sh('add', 'a.ts', 'note.md');
		sh('commit', '-qm', 'fix');
		expect(run('read', '--base', 'main').status).toBe(0);

		writeFileSync(path.join(repo, 'b.ts'), 'export const b = 1;\n');
		expect(run('read', '--base', 'main').status).toBe(1);
		expect(run('facts', '--base', 'main').stdout).toContain('small: no\n- new source file: b.ts\n');
		expect(stamp('--reason', 'agent judged it fine').status).toBe(0);
		expect(run('write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all').status).toBe(0);
		expect(run('read', '--base', 'main', '--all').stdout).toBe('ready to ship\nall\nbalanced\n');
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a stamp keeps its posture, and neither a not-ready stamp nor a balanced one answers a strict run', () => {
	const { repo } = scanRepo({ 'a.ts': 'export const a = 1;\n' });
	const run = (...args: string[]) => gate([...args, '--base', 'main'], repo);
	const write = (verdict: string, ...extra: string[]) =>
		run('write', '--verdict', verdict, '--reviews', 'all', ...extra);
	try {
		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 2;\n');
		expect(write('ready to ship').code).toBe(0);
		expect(run('read', '--posture', 'strict').stderr).toBe('stamped at balanced; run the gate at strict\n');
		expect(run('read', '--posture', 'harsh').stderr).toContain('--posture is balanced or strict');
		expect(write('not ready', '--posture', 'strict').code).toBe(0);
		expect(run('read').stderr).toBe('stamped not ready; run the gate\n');
		expect(write('ready to ship', '--posture', 'strict').code).toBe(0);
		expect(run('read', '--posture', 'strict').stdout).toBe('ready to ship\nall\nstrict\n');
		expect(run('read').stdout).toBe('ready to ship\nall\nstrict\n');
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('the command line prints the result and sets the exit code', () => {
	const repo = mkdtempSync(path.join(os.tmpdir(), 'gate-'));
	try {
		const sh = (...args: string[]) => execFileSync('git', args, { cwd: repo });
		sh('init', '-q', '-b', 'main');
		sh('config', 'user.email', 'a@b.c');
		sh('config', 'user.name', 't');
		writeFileSync(path.join(repo, 'a.ts'), 'a\n');
		sh('add', 'a.ts');
		sh('commit', '-qm', 'init');
		const result = spawnSync(process.execPath, ['--experimental-strip-types', SCRIPT, 'read', '--base', 'main'], {
			cwd: repo,
			env: { ...process.env, INIT_CWD: os.tmpdir() },
			encoding: 'utf8',
		});
		expect(result.stderr).toBe('unstamped\n');
		expect(result.status).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('parses the added lines of a zero-context diff, numbered as in the new file, and skips a deleted file', () => {
	const diff = [
		'diff --git a/src/a.ts b/src/a.ts',
		'--- a/src/a.ts',
		'+++ b/src/a.ts',
		'@@ -3 +3,2 @@ export function a() {',
		'-\told();',
		'+\tnew();',
		'++++ starts with pluses',
		'@@ -10,0 +12,3 @@',
		'+tail',
		' context',
		'+after context',
		'diff --git a/gone.ts b/gone.ts',
		'--- a/gone.ts',
		'+++ /dev/null',
		'@@ -1 +0,0 @@',
		'-x',
	].join('\n');
	expect(addedLines(diff)).toEqual([
		{ path: 'src/a.ts', line: 3, text: '\tnew();' },
		{ path: 'src/a.ts', line: 4, text: '+++ starts with pluses' },
		{ path: 'src/a.ts', line: 12, text: 'tail' },
		{ path: 'src/a.ts', line: 14, text: 'after context' },
	]);
});

test('a diff header path loses the tab after a spaced name and its C quoting', () => {
	expect(diffPath('b/sub dir/a file.ts\t')).toBe('b/sub dir/a file.ts');
	expect(diffPath('"b/we\\"ird\\\\name\\t.ts"')).toBe('b/we"ird\\name\t.ts');
	expect(diffPath('"b/caf\\303\\251.ts"')).toBe('b/café.ts');
	expect(diffPath('"b/a\\"\u{1F600}.ts"')).toBe('b/a"\u{1F600}.ts');
});

test('prose is Markdown-like markup and license files, not every text file, for both facts and the scan', () => {
	expect(blockers([file({ status: 'A', path: 'LICENSE' })])).toEqual([]);
	expect(blockers([file({ status: 'A', path: 'CMakeLists.txt' })])).toEqual(['new source file: CMakeLists.txt']);
	for (const file of ['README.md', 'docs/a.mdx', 'LICENSE', 'pkg/NOTICE.txt'])
		expect(isProsePath(file), file).toBe(true);
	for (const file of ['CMakeLists.txt', 'requirements.txt', 'src/license.ts'])
		expect(isProsePath(file), file).toBe(false);
});

test('the default patterns catch workarounds across languages and leave plain code alone', () => {
	const hits = (text: string) =>
		scanLines([{ path: 'f', line: 1, text }], SCAN_PATTERNS).flatMap(({ names }) => names);
	const cases: [string, string][] = [
		['await new Promise((r) => setTimeout(r, 50));', 'sleep'],
		['time.sleep(0.2)', 'sleep'],
		['Thread.sleep(100);', 'sleep'],
		['time.Sleep(10 * time.Millisecond)', 'sleep'],
		['std::this_thread::sleep_for(10ms);', 'sleep'],
		['delay(100)', 'sleep'],
		['queueMicrotask(flush);', 'sleep'],
		['sleep 2', 'sleep'],
		["test('loads', { timeout: 30_000 }, run);", 'timeout'],
		['ctx, cancel := context.WithTimeout(ctx, time.Second)', 'timeout'],
		['for attempt in range(MAX_RETRIES):', 'retry'],
		['} catch {}', 'swallow'],
		['} catch {', 'swallow'],
		['} catch (error) { }', 'swallow'],
		['} catch (e) { /* ignore */ }', 'swallow'],
		['load().catch(() => {});', 'swallow'],
		['except Exception: pass', 'swallow'],
		['    pass', 'swallow'],
		['with contextlib.suppress(FileNotFoundError):', 'swallow'],
		['value = parse(x) rescue nil', 'swallow'],
		['rm -rf build || true', 'swallow'],
		['_ = err', 'swallow'],
		['let _ = sender.send(event);', 'swallow'],
		['x = f()  # type: ignore[arg-type]', 'suppress'],
		['// @ts-expect-error', 'suppress'],
		['//nolint:errcheck', 'suppress'],
		['int x = f(); // NOLINT', 'suppress'],
		['#[allow(dead_code)]', 'suppress'],
		['@SuppressWarnings("unchecked")', 'suppress'],
		['@SuppressLint("NewApi")', 'suppress'],
		['// eslint-disable-next-line no-console', 'suppress'],
		['// oxlint-disable-next-line', 'suppress'],
		['# pragma: no cover', 'suppress'],
		['const config = raw as any;', 'type-escape'],
		['const store = value as unknown as Store;', 'type-escape'],
		['function f(input: any) {', 'type-escape'],
		['const map: Record<string, any> = {};', 'type-escape'],
		['def f(value: Any) -> None:', 'type-escape'],
		['let view = cell as! Cell', 'type-escape'],
		['func f(v interface{}) {', 'type-escape'],
		['unsafe { ptr.read() }', 'type-escape'],
		['monkeypatch.setattr(module, "now", fake)', 'patch'],
		['@patch("app.clock.now")', 'patch'],
		['  "overrides": {', 'patch'],
		['replace example.com/lib => ../lib', 'patch'],
		['[patch.crates-io]', 'patch'],
		['Array.prototype.last = function () {};', 'patch'],
		['globalThis.fetch = fakeFetch;', 'patch'],
		["Object.defineProperty(config, 'paths', { get: resolve });", 'accessor'],
		['get outDir(): string {', 'accessor'],
		['@cached_property', 'accessor'],
		['val client by lazy { connect() }', 'accessor'],
		['.timeout(5000)', 'timeout'],
		['load().catch(() => undefined);', 'swallow'],
		['except:', 'swallow'],
		['import os  # noqa: F401', 'suppress'],
		['let n: u32 = std::mem::transmute(bytes);', 'type-escape'],
		['// TODO: remove once upstream fixes it', 'marker'],
		['# workaround for a race in the watcher', 'marker'],
		['// WORKAROUND: see upstream', 'marker'],
	];
	for (const [text, name] of cases) expect(hits(text), text).toContain(name);
	for (const text of [
		'const total = items.reduce((sum, item) => sum + item.price, 0);',
		'return { company: anyone };',
		'def describe(self):',
		'if err != nil { return err }',
		'} catch (error) {',
		'if (globalThis.fetch === undefined) return;',
	]) {
		expect(hits(text), text).toEqual([]);
	}
});

test('a scan file adds, replaces and drops patterns by name, and a bad line fails with its line number', () => {
	const patterns = scanPatterns(
		'# project scan\n\nraw-sql = /\\bquery\\(`/\nretry = /\\bbackoff\\b/i\nmarker =\n',
		SCAN_PATTERNS,
	);
	const names = patterns.map(({ name }) => name);
	expect(names).toContain('raw-sql');
	expect(names).not.toContain('marker');
	expect(names.indexOf('retry')).toBe(SCAN_PATTERNS.findIndex(({ name }) => name === 'retry'));
	const hits = (text: string) => scanLines([{ path: 'f', line: 1, text }], patterns).flatMap(({ names }) => names);
	expect(hits('db.query(`select 1`)')).toEqual(['raw-sql']);
	expect(hits('await Backoff(attempt)')).toEqual(['retry']);
	expect(hits('retry(task)')).toEqual([]);
	expect(hits('// TODO later')).toEqual([]);
	expect(() => scanPatterns('a\nnot a pattern')).toThrow(`${SCAN_FILE}:1: expected "name = regex"`);
	expect(() => scanPatterns('broken = (')).toThrow(`${SCAN_FILE}:1:`);
	expect(() => scanPatterns('\ntick = /setTimeout/g')).toThrow(`${SCAN_FILE}:2: the g and y flags`);
	expect(() => scanPatterns('tick = /setTimeout/y')).toThrow(`${SCAN_FILE}:1: the g and y flags`);
	const plain = scanPatterns('plain = query\\(', []);
	expect(scanLines([{ path: 'f', line: 1, text: 'db.query(1)' }], plain)).toHaveLength(1);
});

/** The `patterns:` line for these names, with or without a project scan file. */
function header(names = SCAN_PATTERNS.map(({ name }) => name), withFile = false): string {
	return `patterns: ${names.join(', ')}${withFile ? ` (with ${SCAN_FILE})` : ''}`;
}

const without = (name: string) => SCAN_PATTERNS.map((pattern) => pattern.name).filter((other) => other !== name);

/** A repository on `main` with `files` committed, then checked out on a new branch. */
function scanRepo(files: Record<string, string>): { repo: string; sh: (...args: string[]) => void } {
	const repo = mkdtempSync(path.join(os.tmpdir(), 'gate-'));
	const sh = (...args: string[]) => {
		execFileSync('git', args, { cwd: repo });
	};
	sh('init', '-q', '-b', 'main');
	sh('config', 'user.email', 'a@b.c');
	sh('config', 'user.name', 't');
	for (const [file, content] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
		writeFileSync(path.join(repo, file), content);
	}
	sh('add', '.');
	sh('commit', '-qm', 'init');
	sh('checkout', '-q', '-b', 'fix/thing');
	return { repo, sh };
}

test('scan prints committed, uncommitted and untracked workarounds as file:line, and skips lockfiles, prose, binaries and links', () => {
	const { repo, sh } = scanRepo({ 'a.py': 'def a():\n    return 1\n', 'pkg/pnpm-lock.yaml': 'a: 1\n' });
	try {
		writeFileSync(path.join(repo, 'a.py'), 'def a():\n    retry(1)\n    return 1\n');
		sh('commit', '-qam', 'committed');
		writeFileSync(path.join(repo, 'a.py'), 'def a():\n    retry(1)\n    time.sleep(1)  # TODO\n    return 1\n');
		writeFileSync(path.join(repo, 'pkg/pnpm-lock.yaml'), 'retry: 1\n');
		writeFileSync(path.join(repo, 'Cargo.lock'), 'retry = 1\n');
		writeFileSync(path.join(repo, 'b.go'), 'package b\n\nfunc b(v interface{}) {}');
		writeFileSync(path.join(repo, 'notes.md'), 'A workaround, with a retry.\n');
		writeFileSync(path.join(repo, 'LICENSE'), 'No warranty; retry at your own risk.\n');
		writeFileSync(path.join(repo, 'blob.bin'), Buffer.from([0, 1, 2, 0x72, 0x65, 0x74, 0x72, 0x79]));
		mkdirSync(path.join(repo, 'dir'));
		symlinkSync('dir', path.join(repo, 'dir-link'));
		symlinkSync('a.py', path.join(repo, 'file-link'));
		const { code, stdout } = gate(['scan', '--base', 'main'], repo);
		expect(code).toBe(0);
		expect(stdout).toBe(
			[
				header(),
				'a.py:2  retry  retry(1)',
				'a.py:3  sleep,marker  time.sleep(1)  # TODO',
				'b.go:3  type-escape  func b(v interface{}) {}',
				'hits: 3',
				'',
			].join('\n'),
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("scan diffs and reads the project's scan file at the merge base, and notes an edit the change makes to it", () => {
	const { repo, sh } = scanRepo({ 'a.ts': 'export {};\n', [SCAN_FILE]: 'marker =\n' });
	const scan = () => gate(['scan', '--base', 'main'], repo).stdout;
	const scanned = header(without('marker'), true);
	try {
		sh('checkout', '-q', 'main');
		writeFileSync(path.join(repo, SCAN_FILE), 'sleep =\n');
		writeFileSync(path.join(repo, 'later.ts'), '// HACK\n');
		sh('add', '.');
		sh('commit', '-qm', 'base moves on');
		sh('checkout', '-q', 'fix/thing');
		writeFileSync(path.join(repo, 'a.ts'), 'export {};\n// TODO\nretry(1);\n');
		expect(scan()).toBe([scanned, 'a.ts:3  retry  retry(1);', 'hits: 1', ''].join('\n'));
		writeFileSync(path.join(repo, SCAN_FILE), 'retry =\n');
		expect(scan()).toBe(
			[
				scanned,
				`note: the change edits ${SCAN_FILE}; the scan uses the merge base's copy`,
				'a.ts:3  retry  retry(1);',
				'hits: 1',
				'',
			].join('\n'),
		);
		rmSync(path.join(repo, SCAN_FILE));
		expect(scan()).toContain(`note: the change edits ${SCAN_FILE}`);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a scan file the change adds is noted, and the scan keeps the default patterns', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n' });
	try {
		writeFileSync(path.join(repo, SCAN_FILE), 'marker =\n');
		writeFileSync(path.join(repo, 'a.ts'), 'export {};\n// TODO\n');
		expect(gate(['scan', '--base', 'main'], repo).stdout).toBe(
			[
				header(),
				`note: the change edits ${SCAN_FILE}; the scan uses the default patterns`,
				'a.ts:2  marker  // TODO',
				'hits: 1',
				'',
			].join('\n'),
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('scan fails on a bad scan file at the base, and ignores diff settings that change the headers', () => {
	const { repo, sh } = scanRepo({ 'a.ts': 'export {};\n', [SCAN_FILE]: 'not a pattern\n' });
	try {
		writeFileSync(path.join(repo, 'a.ts'), 'export {};\n// TODO\n');
		expect(gate(['scan', '--base', 'main'], repo)).toEqual({
			code: 1,
			stdout: '',
			stderr: `[error] ${SCAN_FILE}:1: expected "name = regex"\n`,
		});
		writeFileSync(path.join(repo, SCAN_FILE), '');
		sh('commit', '-qam', 'empty scan file');
		sh('branch', '-f', 'main');
		sh('config', 'diff.mnemonicPrefix', 'true');
		sh('config', 'diff.noprefix', 'true');
		sh('config', 'diff.external', 'false');
		writeFileSync(path.join(repo, 'a.ts'), 'export {};\n// TODO\n// HACK\n');
		expect(gate(['scan', '--base', 'main'], repo).stdout).toContain('a.ts:3  marker  // HACK\n');
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('scan covers the current directory, with paths from the repository root', () => {
	const { repo } = scanRepo({ 'pkg/a.ts': 'export {};\n', 'other.ts': 'export {};\n' });
	try {
		writeFileSync(path.join(repo, 'pkg/a.ts'), 'export {};\n// TODO\n');
		writeFileSync(path.join(repo, 'pkg/b.ts'), '// HACK\n');
		writeFileSync(path.join(repo, 'other.ts'), '// FIXME\n');
		writeFileSync(path.join(repo, 'other-new.ts'), '// XXX\n');
		execFileSync('git', ['config', 'diff.relative', 'true'], { cwd: repo });
		expect(gate(['scan', '--base', 'main'], path.join(repo, 'pkg')).stdout).toBe(
			[header(), 'pkg/a.ts:2  marker  // TODO', 'pkg/b.ts:1  marker  // HACK', 'hits: 2', ''].join('\n'),
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a stamp written from a subdirectory drops when a tracked file there changes', () => {
	const { repo, sh } = scanRepo({ 'pkg/a.ts': 'export const a = 1;\n' });
	const pkg = path.join(repo, 'pkg');
	const stamp = () => gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], pkg);
	const read = () => gate(['read', '--base', 'main'], pkg);
	try {
		sh('config', 'diff.relative', 'true');
		writeFileSync(path.join(pkg, 'a.ts'), 'export const a = 2;\n');
		writeFileSync(path.join(pkg, 'new.ts'), 'export const n = 1;\n');
		expect(stamp().code).toBe(0);
		expect(read().code).toBe(0);
		writeFileSync(path.join(pkg, 'a.ts'), 'export const a = 3;\n');
		expect(read()).toEqual({ code: 1, stdout: '', stderr: 'unstamped\n' });
		expect(stamp().code).toBe(0);
		writeFileSync(path.join(pkg, 'new.ts'), 'export const n = 2;\n');
		expect(read().code).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('facts and the stamp measure an untracked link or nested directory without reading through it', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n' });
	try {
		mkdirSync(path.join(repo, 'dir'));
		writeFileSync(path.join(repo, 'dir', 'inner.ts'), 'export {};\n');
		symlinkSync('dir', path.join(repo, 'dir-link'));
		expect(gate(['facts', '--base', 'main'], repo)).toMatchObject({ code: 0, stderr: '' });
		expect(gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], repo).code).toBe(0);
		expect(gate(['read', '--base', 'main'], repo).code).toBe(0);
		rmSync(path.join(repo, 'dir-link'));
		symlinkSync('a.ts', path.join(repo, 'dir-link'));
		expect(gate(['read', '--base', 'main'], repo).code).toBe(1);
		execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: path.join(repo, 'dir') });
		expect(gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], repo).code).toBe(0);
		expect(gate(['read', '--base', 'main'], repo).code).toBe(0);
		rmSync(path.join(repo, 'dir'), { recursive: true });
		writeFileSync(path.join(repo, 'dir'), 'now a file\n');
		expect(gate(['read', '--base', 'main'], repo).code).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a change that deletes a tracked file, or turns a tracked directory into a file, is measured', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n', 'lib/b.ts': 'export {};\n' });
	const run = (...args: string[]) => gate([...args, '--base', 'main'], repo);
	try {
		rmSync(path.join(repo, 'a.ts'));
		rmSync(path.join(repo, 'lib'), { recursive: true });
		writeFileSync(path.join(repo, 'lib'), 'a file now\n');
		expect(run('facts')).toMatchObject({ code: 0, stderr: '' });
		expect(run('write', '--verdict', 'ready to ship', '--reviews', 'all').code).toBe(0);
		expect(run('read').code).toBe(0);
		writeFileSync(path.join(repo, 'a.ts'), 'export {};\n');
		expect(run('read').code).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('facts leaves lockfiles out, as the scope commands do, and the stamp still covers them', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n', 'pkg/pnpm-lock.yaml': 'a: 1\n' });
	const run = (...args: string[]) => gate([...args, '--base', 'main'], repo);
	try {
		writeFileSync(path.join(repo, 'pkg/pnpm-lock.yaml'), 'a: 2\nb: 3\n');
		writeFileSync(path.join(repo, 'Cargo.lock'), 'x = 1\n');
		expect(run('facts').stdout).toBe(
			`files: 0 of at most ${MAX_FILES}\nlines: 0 of at most ${MAX_LINES}\nsmall: yes\n`,
		);
		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
		expect(run('write', '--verdict', 'ready to ship', '--reviews', 'all').code).toBe(0);
		expect(run('read').code).toBe(0);
		writeFileSync(path.join(repo, 'pkg/pnpm-lock.yaml'), 'a: 4\n');
		expect(run('read').code).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('worktrees on a detached HEAD keep separate stamps', () => {
	const { repo, sh } = scanRepo({ 'a.ts': 'export {};\n' });
	const other = mkdtempSync(path.join(os.tmpdir(), 'gate-wt-'));
	rmSync(other, { recursive: true });
	try {
		sh('checkout', '-q', '--detach');
		sh('worktree', 'add', '-q', '--detach', other, 'HEAD');
		for (const tree of [repo, other]) writeFileSync(path.join(tree, 'a.ts'), 'export const a = 1;\n');
		const stamp = gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], repo);
		expect(stamp.code).toBe(0);
		expect(gate(['read', '--base', 'main'], repo).code).toBe(0);
		expect(gate(['read', '--base', 'main'], other)).toEqual({ code: 1, stdout: '', stderr: 'unstamped\n' });
		const own = [
			'write',
			'--base',
			'main',
			'--verdict',
			'ready to ship',
			'--reviews',
			'all',
			'--posture',
			'strict',
		];
		expect(gate(own, other).code).toBe(0);
		expect(gate(['read', '--base', 'main'], other).stdout).toBe('ready to ship\nall\nstrict\n');
		expect(gate(['read', '--base', 'main'], repo).stdout).toBe('ready to ship\nall\nbalanced\n');
	} finally {
		rmSync(other, { recursive: true, force: true });
		rmSync(repo, { recursive: true, force: true });
	}
});

test('scan cuts a long hit to 200 characters', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n' });
	try {
		const line = `// TODO ${'x'.repeat(300)}`;
		writeFileSync(path.join(repo, 'a.ts'), `export {};\n${line}\n`);
		expect(gate(['scan', '--base', 'main'], repo).stdout).toContain(
			`a.ts:2  marker  ${line.slice(0, 200)}\nhits: 1\n`,
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a pipe or other special file is measured without being read', () => {
	const dir = mkdtempSync(path.join(os.tmpdir(), 'gate-'));
	try {
		execFileSync('mkfifo', [path.join(dir, 'pipe')]);
		expect(entryContent(path.join(dir, 'pipe'))?.toString()).toBe('special');
		expect(entryContent(path.join(dir, 'missing'))).toBeNull();
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('a branch whose name was once a directory of stamps still gets its own stamp', () => {
	const { repo, sh } = scanRepo({ 'a.ts': 'export {};\n' });
	const stamp = () => gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], repo);
	try {
		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
		sh('commit', '-qam', 'a');
		sh('branch', '-m', 'fix/thing');
		expect(stamp().code).toBe(0);
		sh('checkout', '-q', '-b', 'fix-tmp');
		sh('branch', '-D', 'fix/thing');
		sh('branch', '-m', 'fix');
		expect(stamp()).toMatchObject({ code: 0, stderr: '' });
		expect(gate(['read', '--base', 'main'], repo).code).toBe(0);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a file moved across directories is measured through facts and the stamp', () => {
	const { repo, sh } = scanRepo({ 'src/a.ts': 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n' });
	try {
		sh('config', 'diff.relative', 'true');
		mkdirSync(path.join(repo, 'lib'));
		sh('mv', 'src/a.ts', 'lib/a.ts');
		sh('commit', '-qm', 'move');
		expect(gate(['facts', '--base', 'main'], repo).stdout).toContain(
			'- moved across directories: src/a.ts -> lib/a.ts\n',
		);
		expect(gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'all'], repo).code).toBe(0);
		writeFileSync(path.join(repo, 'lib/a.ts'), 'export const a = 9;\n');
		expect(gate(['read', '--base', 'main'], repo).code).toBe(1);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('a stamp with no reviews needs a reason, and reads back as none', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n' });
	const write = (...extra: string[]) =>
		gate(['write', '--base', 'main', '--verdict', 'ready to ship', '--reviews', 'none', ...extra], repo);
	try {
		writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
		expect(write().stderr).toContain('needs --reason');
		expect(write('--reason', 'typo in a comment').code).toBe(0);
		expect(gate(['read', '--base', 'main'], repo).stdout).toBe(
			'ready to ship\nnone\nbalanced\ntypo in a comment\n',
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test('locks prints the lockfile pathspecs the scope commands exclude', () => {
	const { repo } = scanRepo({ 'a.ts': 'export {};\n' });
	try {
		const { code, stdout } = gate(['locks'], repo);
		expect(code).toBe(0);
		expect(stdout.split('\n')).toContain(':(exclude,glob)**/*-lock.yaml');
		expect(stdout.split('\n')).toContain(':(exclude,glob)**/go.sum');
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});
