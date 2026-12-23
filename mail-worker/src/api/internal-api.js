import { sql } from 'drizzle-orm';
import app from '../hono/hono';
import orm from '../entity/orm';
import user from '../entity/user';
import account from '../entity/account';
import userService from '../service/user-service';
import accountService from '../service/account-service';
import KvConst from '../const/kv-const';
import result from '../model/result';

const WORKSPACE_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?){2,}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function timingSafeEqualString(a, b) {
	if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

function extractPlatformToken(c) {
	const headerToken = c.req.header('X-CyberSMA-Platform-Token');
	if (headerToken) return headerToken.trim();
	const auth = c.req.header('Authorization') || '';
	if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
	return auth.trim();
}

function matchesTarget(emailValue, domain, exact) {
	const normalized = String(emailValue || '').trim().toLowerCase();
	if (!normalized) return false;
	if (domain && normalized.endsWith(`@${domain}`)) return true;
	if (exact && normalized === exact) return true;
	return false;
}

app.post('/internal/platform/destroy', async (c) => {
	const expected = String(c.env.MAIL_RUNTIME_ADMIN_TOKEN || c.env.PLATFORM_ADMIN_TOKEN || '').trim();
	if (!expected) {
		return c.json(result.fail('Platform destroy token is not configured', 503), 503);
	}
	const provided = extractPlatformToken(c);
	if (!provided || !timingSafeEqualString(provided, expected)) {
		return c.json(result.fail('Unauthorized platform destroy request', 401), 401);
	}

	let body = {};
	try {
		body = await c.req.json();
	} catch {
		return c.json(result.fail('Invalid JSON body', 400), 400);
	}

	const domain = String(body?.workspaceDomain || '').trim().toLowerCase().replace(/^@/, '');
	const exact = String(body?.mailboxAddress || '').trim().toLowerCase();

	if (domain && !WORKSPACE_DOMAIN_RE.test(domain)) {
		return c.json(result.fail('Invalid workspaceDomain', 400), 400);
	}
	if (exact && !EMAIL_RE.test(exact)) {
		return c.json(result.fail('Invalid mailboxAddress', 400), 400);
	}
	if (!domain && !exact) {
		return c.json(result.fail('workspaceDomain or mailboxAddress is required', 400), 400);
	}

	const adminEmail = String(c.env.admin || '').trim().toLowerCase();
	const condition = domain && exact
		? sql`LOWER(${user.email}) LIKE ${'%@' + domain} OR LOWER(${user.email}) = ${exact}`
		: domain
			? sql`LOWER(${user.email}) LIKE ${'%@' + domain}`
			: sql`LOWER(${user.email}) = ${exact}`;

	const matchingUsers = (await orm(c)
		.select({ userId: user.userId, email: user.email })
		.from(user)
		.where(condition)
		.all())
		.filter((row) => {
			const email = String(row.email || '').trim().toLowerCase();
			if (adminEmail && email === adminEmail) return false;
			return matchesTarget(email, domain, exact);
		});

	const deletedUserIds = matchingUsers.map((row) => row.userId);
	if (deletedUserIds.length > 0) {
		if (c.env.kv) {
			await Promise.all(deletedUserIds.map((userId) => c.env.kv.delete(KvConst.AUTH_INFO + userId)));
		}
		await userService.physicsDelete(c, { userIds: deletedUserIds.join(',') });
	}

	const accountCondition = domain && exact
		? sql`LOWER(${account.email}) LIKE ${'%@' + domain} OR LOWER(${account.email}) = ${exact}`
		: domain
			? sql`LOWER(${account.email}) LIKE ${'%@' + domain}`
			: sql`LOWER(${account.email}) = ${exact}`;

	const remainingAccounts = (await orm(c)
		.select({ accountId: account.accountId, email: account.email })
		.from(account)
		.where(accountCondition)
		.all())
		.filter((row) => {
			const email = String(row.email || '').trim().toLowerCase();
			if (adminEmail && email === adminEmail) return false;
			return matchesTarget(email, domain, exact);
		});

	const deletedAccountIds = [];
	for (const row of remainingAccounts) {
		await accountService.physicsDelete(c, { accountId: row.accountId });
		deletedAccountIds.push(row.accountId);
	}

	return c.json(result.ok({
		status: 'ready',
		deletedUserIds: deletedUserIds.map(String),
		deletedAccountIds: deletedAccountIds.map(String),
	}));
});
