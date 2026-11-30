/**
 * Merges the bottom pull request of a stack on Bitbucket: first retargets every open PR stacked on it to its
 * destination, reads each back to confirm, then merges.
 *
 * Usage: node --experimental-strip-types merge-stack.mts <repo> <pr id> --strategy merge_commit|squash|fast_forward
 *        [--workspace <slug>] [--apply]
 *
 * Without `--apply` it only prints the plan. Run it again for the next PR, which is then the bottom of what is
 * left. Needs `atlassian-cli` with a Bitbucket profile, or, when atlassian-cli is not logged in, the Teamwork Graph
 * CLI (`twg`) with a Bitbucket token.
 */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { exec, payload, pickCli, rows, twg } from './cli.mts';

export type PullRequest = {
	id: number;
	title: string;
	state: string;
	source: { branch: { name: string } };
	destination: { branch: { name: string } };
};

/** Why `pr` cannot be the bottom of a stack to merge, if it cannot. */
export function problem(pr: PullRequest): string | undefined {
	return pr.state === 'OPEN' ? undefined : `#${pr.id} is ${pr.state}, not OPEN`;
}

/** The open PRs that target `pr`'s source branch, which `pr` merging would leave pointing at a deleted base. */
export function stackedOn(pr: PullRequest, open: PullRequest[]): PullRequest[] {
	return open.filter(
		(candidate) => candidate.id !== pr.id && candidate.destination.branch.name === pr.source.branch.name,
	);
}

export type Target = { repo: string; workspace?: string };

export type Bitbucket = {
	get(id: number): PullRequest;
	open(): PullRequest[];
	retarget(id: number, base: string): void;
	merge(id: number, strategy: string, message: string): void;
};

export function atlassianCli(target: Target): Bitbucket {
	const workspace = target.workspace ? ['--workspace', target.workspace] : [];
	const bb = (...args: string[]) => exec('atlassian-cli', ['-f', 'json', 'bb', ...args, ...workspace]);
	const api = <T,>(endpoint: string, ...options: string[]) =>
		JSON.parse(
			bb(
				'api',
				`/2.0/repositories/{workspace}/${target.repo}/pullrequests${endpoint}`,
				'--repo',
				target.repo,
				...options,
			),
		) as T;
	return {
		get: (id) => api<PullRequest>(`/${id}`),
		// ponytail: one page of 50 open PRs; page through `next` if a repository has more.
		open: () => api<{ values: PullRequest[] }>('', '--query', 'state=OPEN', '--query', 'pagelen=50').values,
		retarget(id, base) {
			api(`/${id}`, '-X', 'put', '-d', JSON.stringify({ destination: { branch: { name: base } } }));
		},
		merge(id, strategy, message) {
			bb('pr', 'merge', target.repo, String(id), '--strategy', strategy, '--message', message);
		},
	};
}

export function teamworkGraph(target: Target): Bitbucket {
	const scope = ['--repo', target.repo, ...(target.workspace ? ['--workspace', target.workspace] : [])];
	const prs = (...args: string[]) => twg('bitbucket', 'pull-requests', ...args, ...scope);
	return {
		get(id) {
			const value = payload(prs('get', String(id)));
			return (Array.isArray(value) ? value[0] : value) as PullRequest;
		},
		// ponytail: one page of 50 open PRs, as above.
		open: () => rows<PullRequest>(prs('query', '--state', 'OPEN', '--limit', '50')),
		retarget(id, base) {
			prs('update', '--pull-request', String(id), '--dest', base);
		},
		merge(id, strategy, message) {
			prs(
				'merge',
				'--pull-request',
				String(id),
				'--merge-strategy',
				strategy,
				'--merge-message',
				message,
				'--wait',
			);
		},
	};
}

function main(): void {
	const { values, positionals } = parseArgs({
		args: process.argv.slice(2).filter((arg) => arg !== '--'),
		options: {
			strategy: { type: 'string' },
			workspace: { type: 'string' },
			apply: { type: 'boolean', default: false },
		},
		allowPositionals: true,
	});
	const [repo, idText] = positionals;
	if (!repo || !idText || !['merge_commit', 'squash', 'fast_forward'].includes(values.strategy ?? '')) {
		throw new Error(
			'Usage: merge-stack.mts <repo> <pr id> --strategy merge_commit|squash|fast_forward [--workspace <slug>] [--apply]',
		);
	}
	const target: Target = { repo, workspace: values.workspace };
	const bitbucket = pickCli() === 'twg' ? teamworkGraph(target) : atlassianCli(target);
	const pr = bitbucket.get(Number(idText));
	const blocked = problem(pr);
	if (blocked) throw new Error(blocked);

	const children = stackedOn(pr, bitbucket.open());
	const base = pr.destination.branch.name;
	for (const child of children)
		console.log(`retarget #${child.id} ${child.title}: ${child.destination.branch.name} -> ${base}`);
	console.log(`merge    #${pr.id} ${pr.title} into ${base} (${values.strategy})`);
	if (!values.apply) {
		console.log('\nDry run. Add --apply to do it.');
		return;
	}

	for (const child of children) {
		bitbucket.retarget(child.id, base);
		const now = bitbucket.get(child.id).destination.branch.name;
		if (now !== base) throw new Error(`#${child.id} still targets ${now}, not ${base}. Nothing was merged.`);
	}
	bitbucket.merge(pr.id, values.strategy!, pr.title);
	console.log(`merged #${pr.id}`);
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === import.meta.filename) {
	try {
		main();
	} catch (error) {
		console.error(`[error] ${error instanceof Error ? error.message : error}`);
		process.exit(1);
	}
}
