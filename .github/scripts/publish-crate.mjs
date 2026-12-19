import { execFileSync } from 'node:child_process';

export async function publish(core, cwd) {
	const endpoint = 'https://crates.io/api/v1/trusted_publishing/tokens';
	const jwt = await core.getIDToken('crates.io');
	const response = await fetch(endpoint, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'User-Agent': 'kjanat/actions-rs (GitHub Actions)' },
		body: JSON.stringify({ jwt }),
		redirect: 'error',
		signal: AbortSignal.timeout(30_000),
	});
	if (!response.ok) throw new Error(`crates.io token exchange failed (HTTP ${response.status})`);
	const { token } = await response.json();
	if (typeof token !== 'string' || !token.trim()) throw new Error('crates.io returned no token');
	core.setSecret(token);

	try {
		const env = { ...process.env, CARGO_REGISTRY_TOKEN: token };
		delete env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
		delete env.ACTIONS_ID_TOKEN_REQUEST_URL;
		execFileSync('cargo', ['publish', '--locked'], { cwd, stdio: 'inherit', env });
	} finally {
		try {
			const revoked = await fetch(endpoint, {
				method: 'DELETE',
				headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'kjanat/actions-rs (GitHub Actions)' },
				redirect: 'error',
				signal: AbortSignal.timeout(10_000),
			});
			if (!revoked.ok) core.warning(`Could not revoke crates.io token (HTTP ${revoked.status})`);
		} catch {
			core.warning('Could not revoke crates.io token');
		}
	}
}
