import mainApi, { routeTags } from './mainApi';
import { BACKEND } from '../../config/lib/constants/panel';

/**
 * The tenant panel's own calls (backend routes-tenant; docs:
 * backend/docs/multi-tenancy): organizations, members, roles, invitations
 * and projects. Everything else the tenant panel does goes through the same
 * hooks as the admin panel — `auth/self`, tables, the builder — at the tenant
 * API (config/lib/constants/panel.ts picks the base per request).
 */

/** A project in another organization's list (WO-47): enough to show it and open it. */
export type ProjectRef = { _id: string; name: string; publicSlug: string; type: ProjectType; description?: string };

export type OrgRef = {
	_id: string;
	name: string;
	slug: string;
	logo?: string;
	role?: string;
	system?: SystemRole;
	/** Invited into its projects only (WO-47). */
	guest?: boolean;
	/** The projects this account opens there (auth/self, WO-47). */
	projects?: ProjectRef[];
};
export type SystemRole = 'owner' | 'admin' | 'member' | 'developer' | null;

export type Onboarding = {
	businessName?: string;
	industry?: string;
	teamSize?: string;
	role?: string;
	website?: string;
	country?: string;
	heardFrom?: string;
	heardFromOther?: string;
	goals?: string[];
};

export type Organization = {
	_id: string;
	name: string;
	slug: string;
	logo?: string;
	plan?: string;
	/** Its country's code (docs/widgets W-02) — decides `paymentProviders`. */
	country?: string;
	paymentProviders?: string[];
	owner: string;
	onboarding?: Onboarding;
	/** Its business details (backend docs/pdf-templates D14); `logo` is the organization's logo. */
	business?: BusinessDetails;
	counts?: { members: number; projects: number; websites: number };
	createdAt?: string;
};

/** Business details: what invoices print as {{business.*}} (docs/pdf-templates D14). */
export type BusinessDetails = { name: string; logo: string; address: string; phone: string; email: string; website: string; taxId: string };

export type ProjectType = 'app' | 'website' | 'api' | 'ecommerce' | 'accounting';
/** Whose media library a project uses (WO-23). */
export type MediaScope = 'project' | 'organization';

/** Which projects a member (or invitation) opens (WO-22): every one, or these ids. */
export type ProjectAccess = { allProjects: boolean; projects: string[] };

/** A project address as checked (backend docs/spaces): cleaned, free or why not, and a free one to offer. */
export type ProjectAddressCheck = { address: string; available: boolean; reason?: string; suggestion?: string; url?: string };

export type TenantProject = {
	_id: string;
	name: string;
	slug: string;
	publicSlug: string;
	/** Its own address, where its panel logins sign in (backend docs/spaces): https://<publicSlug>.mintapp.dev, or null. */
	spaceUrl?: string | null;
	/** Addresses it had before (backend docs/spaces SP-07): old links to them still lead here. */
	previousSlugs?: string[];
	/** When its address last changed, and when it may change next (once a month); none when it may now. */
	addressChangedAt?: string;
	nextAddressChangeAt?: string;
	type: ProjectType;
	/** A website's edition (backend docs/seo-panel D1): `seo` = an existing site connected to Mint SEO. An app's: `hades` = a Hades (docs/hades-panel). */
	edition?: 'seo' | 'hades';
	description?: string;
	icon?: string;
	/** The project's own logo (its business details), from the list only; empty when it has none. */
	logo?: string;
	color?: string;
	domains?: string[];
	mediaScope?: MediaScope;
	/** Comments on records and @mentions in them (WO-49): both on unless turned off. */
	collaboration?: { comments: boolean; mentions: boolean };
	isActive: boolean;
	models?: number;
	/** When this account pinned it to the top of its projects board (WO-57), from the list only; absent when not pinned. */
	pinnedAt?: string;
	/** Its business details — only from GET /projects/:id and PUT (the organization's until it has its own). */
	business?: BusinessDetails;
	/** A template preview in the sandbox (docs/templates T-04). */
	preview?: { expiresAt: string; from: 'draft' | 'published' };
	/** A website template's starter code, filled for this project (docs/templates T-10). */
	starter?: { repoUrl: string; framework?: string; deployUrl?: string; env: { key: string; value: string }[] };
	/** What this account may do in it, when its role here isn't the organization one (auth/self, WO-47). */
	permissions?: string[];
	createdAt?: string;
	/* Only from GET /projects/:id (WO-48): */
	updatedAt?: string;
	/** How many people open it. */
	people?: number;
	createdBy?: { _id: string; name: string } | null;
	organizationName?: string;
	/** The template it was built from (docs/templates T-03). */
	fromTemplate?: { name: string; version?: number; appliedAt?: string };
};

/* Automations (backend docs/automations). */
export type AutomationEvent = 'create' | 'update' | 'delete' | 'date';
/** "When a date is reached" (EC-42): the record's date field, or `amount` `unit` before / after it. */
export type AutomationDate = { field: string; amount: number; unit: 'minutes' | 'hours' | 'days'; when: 'before' | 'after' };
export type AutomationCondition = { field: string; op: string; value?: any };
export type AutomationSet = { field: string; value?: any; from?: string; clear?: boolean };
export type AutomationAction =
	| { type: 'notify'; to: { people?: string[]; actor?: boolean }; title: string; message?: string }
	| { type: 'email'; to: { people?: string[]; actor?: boolean; fields?: string[]; emails?: string[] }; subject: string; body: string; design?: string; attach?: string[] }
	| { type: 'webhook'; url: string }
	| { type: 'update'; target: string; set: AutomationSet[] }
	| { type: 'updateLinked'; route: string; via: string; set: AutomationSet[]; when?: AutomationCondition[]; match?: 'all' | 'any' }
	| { type: 'create'; route: string; set: AutomationSet[] }
	/** Only the store's own automations (backend docs/ecommerce DISCOUNTS.md DS5): the store does it. */
	| { type: 'storeAction'; action: 'workOutDiscounts' };
export type Automation = {
	_id: string;
	name: string;
	description?: string;
	enabled: boolean;
	/** Installed by the platform (a store's tax automations): only the on/off switch is the owner's. */
	system?: string;
	key?: string;
	route: string;
	on: AutomationEvent[];
	/** With on ['date'] (on its own). */
	date?: AutomationDate;
	changed: string[];
	when: AutomationCondition[];
	match: 'all' | 'any';
	actions: AutomationAction[];
	stats: { runs: number; failures: number; lastRunAt?: string; lastStatus?: string; lastError?: string };
	/** Signs its webhook calls — only from GET /:id and saves. */
	secret?: string;
	createdAt?: string;
	updatedAt?: string;
};
export type AutomationInput = Omit<Automation, '_id' | 'stats' | 'secret' | 'createdAt' | 'updatedAt' | 'system' | 'key'>;
export type AutomationStep = { type: string; ok: boolean; detail: string };
export type AutomationRun = {
	/** The emails its email actions sent (first attempts; a resend shows on its failed one). */
	emails?: MailLogEntry[];
	_id: string;
	automation: string | null;
	name: string;
	route: string;
	record: string | null;
	recordName: string;
	event: AutomationEvent;
	status: 'success' | 'failed' | 'skipped';
	steps: AutomationStep[];
	error: string;
	depth: number;
	actorName: string;
	createdAt: string;
};

/**
 * A comment on a record (WO-49). `mentions`: the people it @mentions, by the names they had then.
 * `parent`: the top-level comment it replies to (WO-53), null for a top-level one.
 */
export type RecordComment = {
	_id: string;
	route: string;
	record: string;
	author: { _id: string; name: string };
	body: string;
	mentions: { _id: string; name: string }[];
	parent?: string | null;
	createdAt: string;
	editedAt?: string | null;
};
export type MentionPerson = { _id: string; name: string; email: string };
/** Who can be @mentioned on a record: everyone on the page, the private record's people, or no one (Only me). */
export type Mentionable = { enabled: boolean; mode: 'everyone' | 'private' | 'none'; people: MentionPerson[]; blocked: MentionPerson[] };

export type Member = ProjectAccess & {
	_id: string;
	user: { _id: string; name: string; email: string; image?: string; twoFactorEnabled?: boolean };
	role: { _id: string; name: string; system: SystemRole };
	/** Invited into projects, not the organization (WO-47), and their role in each. */
	guest?: boolean;
	projectRoles?: { project: string; role: string }[];
	status: 'active' | 'removed';
	joinedAt: string;
};

export type OrgRole = {
	_id: string;
	name: string;
	description?: string;
	permissions: string[];
	system: SystemRole;
	members: number;
};

export type Invitation = ProjectAccess & {
	_id: string;
	email: string;
	name?: string;
	role?: { _id: string; name: string };
	/** An invitation into one project (WO-47). */
	project?: { _id: string; name: string } | null;
	invitedBy?: { _id: string; name: string } | null;
	expiresAt: string;
	expired: boolean;
	lastSentAt?: string;
	createdAt: string;
};

/** The standard permissions (WO-21), in their groups: Records, Projects, Organization. */
export type PermissionCatalog = {
	organization: { key: string; group: string; label: string; description: string }[];
};

export type InvitationInfo = {
	email: string;
	name?: string;
	organization: { name: string; logo?: string };
	role?: string;
	/** Into one project (WO-47), named in `projects`. */
	project?: boolean;
	allProjects: boolean;
	projects: string[];
	existingAccount: boolean;
	/** The reader is signed in to the invited account: joining takes one click. */
	signedInAsInvitee?: boolean;
	expiresAt: string;
};

/** An invitation to the signed-in account's (verified) email, shown in the app (WO-24). */
export type MyInvitation = {
	_id: string;
	organization: { _id: string; name: string; logo?: string };
	role?: string;
	invitedBy?: string;
	/** Into one project (WO-47), named in `projects`. */
	project?: boolean;
	allProjects: boolean;
	projects: string[];
	expiresAt: string;
};

/** One invitation's own page (WO-50): what it offers, and whether it can still be answered. */
export type MyInvitationDetail = MyInvitation & {
	state: 'open' | 'accepted' | 'declined' | 'cancelled' | 'expired' | 'joined';
	roleDescription?: string;
	/** The project's address once it's theirs. */
	address?: string | null;
	createdAt?: string;
};

/** Someone who opens the current project (its People page, WO-47). */
export type ProjectPerson = {
	_id: string;
	user: { _id: string; name: string; email: string; image?: string };
	/** Their role here: the project's own, or their organization role. */
	role: { _id: string; name: string; system: SystemRole };
	organizationRole: { _id: string; name: string; system: SystemRole };
	/** 'organization': opens every project; 'project': this one was given to them. */
	access: 'organization' | 'project';
	guest: boolean;
	joinedAt: string;
};

/** The standard roles a project's invitation gives (WO-47, WO-50) — or a project role's id. */
export type ProjectInviteRole = 'full' | 'member' | 'developer' | (string & {});

/** A role offered in a project: a standard one, or the project's own with its per-model keys (WO-50). */
export type ProjectRoleOption = { _id: string; name: string; system: string | null; description?: string; custom?: boolean; permissions?: string[] };

/** What a project's own role can name (WO-50): each model, the media library, History. */
export type ProjectRoleTarget = { route: string; name: string; actions: ('view' | 'create' | 'edit' | 'delete' | 'publish')[] };

export type ProjectRoleInput = { name: string; description?: string; permissions: string[] };

export type RegisterBody = {
	name: string;
	email: string;
	password: string;
	organization: string;
	/** The organization's country code, e.g. BD (left out only when the server has no countries list). */
	country?: string;
	onboarding?: Onboarding;
};

/** avgDuration: seconds per visit (visits the tracker timed — WO-56). */
export type AnalyticsTotals = { pageviews: number; visitors: number; sessions: number; pagesPerSession: number; bounceRate: number; avgDuration: number };
export type AnalyticsDim =
	| 'paths'
	| 'referrers'
	| 'devices'
	| 'browsers'
	| 'os'
	| 'countries'
	| 'clicks'
	| 'events'
	// WO-56 — the first four count visits.
	| 'channels'
	| 'sources'
	| 'campaigns'
	| 'entries'
	| 'cities'
	| 'regions'
	| 'isps'
	| 'languages'
	| 'screens'
	| 'models';
export type AnalyticsRange = { from?: string; to?: string };
/** A breakdown row; `code` is a country code (countries, cities), `avgDuration` seconds on the page (paths). */
export type AnalyticsTopRow = { value: string; count: number; visitors: number; code?: string | null; avgDuration?: number | null };
/** Where a visitor is (backend WebsiteVisitor.place) — ip as Site setup → Tracking keeps it. */
export type VisitorPlace = { ip?: string; country?: string; countryCode?: string; region?: string; city?: string; timezone?: string; lat?: number; lng?: number; isp?: string; org?: string; asn?: number };
/** One visitor's summary (backend websiteVisitor.model.ts, docs/multi-tenancy WO-56). */
export type AnalyticsVisitor = {
	_id?: string;
	visitorId: string;
	firstSeen: string;
	lastSeen: string;
	visits: number;
	pageviews: number;
	events?: number;
	lastPath?: string;
	first?: { channel?: string; source?: string; referrer?: string; landing?: string; utmSource?: string; utmMedium?: string; utmCampaign?: string; clickId?: string };
	lastChannel?: string;
	lastSource?: string;
	place?: VisitorPlace;
	device?: string;
	os?: string;
	browser?: string;
	deviceModel?: string;
	language?: string;
	screen?: string;
	customer?: string;
	name?: string;
	email?: string;
	userId?: string;
};
export type AnalyticsStep = {
	type: 'pageview' | 'click' | 'event';
	at: string;
	path?: string;
	title?: string;
	name?: string;
	/** Seconds on the page. */
	duration?: number;
	scroll?: number;
	element?: { tag?: string; text?: string; href?: string; id?: string };
	props?: Record<string, string | number | boolean>;
};
/** One visit (session) of a visitor, page by page. */
export type AnalyticsVisit = {
	sessionId: string;
	start: string;
	/** Seconds. */
	duration: number;
	pageviews: number;
	channel?: string;
	source?: string;
	referrer?: string;
	utmCampaign?: string;
	landing?: string;
	exit?: string;
	city?: string;
	country?: string;
	countryCode?: string;
	ip?: string;
	isp?: string;
	device?: string;
	browser?: string;
	os?: string;
	steps: AnalyticsStep[];
};
export type AnalyticsVisitorsQuery = AnalyticsRange & { q?: string; channel?: string; country?: string; known?: boolean; sort?: 'lastSeen' | 'firstSeen' | 'visits' | 'pageviews'; page?: number; limit?: number };
/** Bots on Analytics (backend routes-tenant/analytics.router.ts /bots, WO-61). */
export type AnalyticsBotKind = 'search' | 'ai' | 'seo' | 'preview' | 'monitor' | 'automation' | 'cloud' | 'other';
export type AnalyticsBotRow = {
	name: string;
	kind: AnalyticsBotKind;
	hits: number;
	pages: number;
	lastSeen: string;
	lastPath?: string;
	verified: number;
	unverified: number;
	via: string[];
	by?: 'agent' | 'browser' | 'network';
	isp?: string;
	country?: string;
	countryCode?: string;
};
export type AnalyticsBots = {
	hits: number;
	bots: number;
	people: number;
	share: number;
	kinds: { kind: AnalyticsBotKind; hits: number; bots: number }[];
	list: AnalyticsBotRow[];
	indexed: { path: string; hits: number; lastCrawled: string; bots: string[] }[];
	pages: { path: string; hits: number; bots: number }[];
	days: ({ date: string; hits: number } & Partial<Record<AnalyticsBotKind, number>>)[];
};
export type AnalyticsBotHit = {
	_id: string;
	createdAt: string;
	path?: string;
	title?: string;
	bot: { name: string; kind: AnalyticsBotKind; verified?: boolean; by?: string; via?: string; status?: number };
	ip?: string;
	isp?: string;
	org?: string;
	country?: string;
	countryCode?: string;
	city?: string;
	visitorId?: string;
	browser?: string;
	os?: string;
	device?: string;
};
export type AnalyticsBotHitsQuery = AnalyticsRange & { bot?: string; kind?: string; path?: string; page?: number; limit?: number };
export type AnalyticsLiveVisitor = {
	visitorId: string;
	lastSeen: string;
	path?: string;
	title?: string;
	city?: string;
	country?: string;
	countryCode?: string;
	device?: string;
	browser?: string;
	events: number;
	name?: string;
	email?: string;
	source?: string;
	channel?: string;
};
/** An outgoing webhook (backend routes-tenant/webhooks.router.ts, docs/templates T-09). Its secret is never read back. */
/** publish / unpublish: a drafts model's record went live or was taken off (backend docs/cms CMS-09). */
export type WebhookEvent = 'create' | 'update' | 'delete' | 'publish' | 'unpublish';
/* Site widgets (backend functions/widgets.function.ts, docs/widgets W-03/W-04). */
export type WidgetOption = {
	key: string;
	label: string;
	/** group: a Marketing group (the Sign-up form's, ES-14). */
	kind: 'select' | 'boolean' | 'text' | 'number' | 'group';
	options?: { value: string; label: string }[];
	default: any;
	help: string;
	min?: number;
	max?: number;
};
export type WidgetType = {
	name: string;
	title: string;
	summary: string;
	description: string;
	guide: string;
	options: WidgetOption[];
	texts: { key: string; label: string; default: string }[];
	snippet: string;
};
/** added: on the project's Widgets screen (W-24, put there by the setup wizard); only an added widget can be on. */
export type WidgetSettings = { added: boolean; enabled: boolean; addedAt?: string | null; options: Record<string, any>; texts: Record<string, string> };
export type WidgetTheme = { primaryColor: string; fontFamily: string; radius: number; colorMode: 'auto' | 'light' | 'dark' };
export type WidgetsView = {
	catalog: WidgetType[];
	widgets: Record<string, WidgetSettings>;
	theme: WidgetTheme;
	/** The tag a site adds once per page. */
	script: string;
	updatedAt: string | null;
};
export type WidgetsPatch = { widgets?: Record<string, Partial<WidgetSettings>>; theme?: Partial<WidgetTheme> };
/** The shop behind the cart (backend functions/shop.function.ts, docs/widgets W-05): which model is the catalogue and what its fields mean. */
export type ShopMapping = {
	product: {
		model: string;
		fields: { name: string; price: string; compareAtPrice?: string; image?: string; stock?: string; status?: string; variants?: string; sku?: string };
		activeValues?: (string | boolean)[];
		variant?: { name: string; price?: string; priceChange?: string; stock?: string };
	};
	cart: { model: string; fields: { product: string; quantity: string; variant?: string; label?: string } } | null;
	/** Where checkout writes orders (W-06). */
	order?: ShopOrderMapping | null;
	currency: string;
};
export type ShopOrderMapping = {
	model: string;
	fields: { items: string; status: string; email?: string; name?: string; phone?: string; address?: string; note?: string; shippingCost?: string; total?: string; paymentReference?: string };
	item: { name: string; quantity: string; unitPrice: string; variant?: string; sku?: string; product?: string };
	statuses: { pending: string; paid: string; cancelled?: string };
};
export type ShopModelField = { key: string; label: string; kind: string; ref?: string; options?: { value: string; label: string }[]; default?: string; fields?: { key: string; label: string; kind: string }[] };
export type ShopModel = { name: string; title: string; route: string; publicApi: { enabled: boolean; ownerOnly: boolean; auth: string }; fields: ShopModelField[] };
export type ShopView = {
	shop: ShopMapping | null;
	/** What's saved, when it no longer fits the models (`problem` says why). */
	saved: ShopMapping | null;
	problem: string | null;
	/** A suggestion from the models' names and fields. */
	guess: ShopMapping | null;
	models: ShopModel[];
};

/**
 * Login & account's customer model (backend functions/authMapping.function.ts,
 * docs/widgets W-24): which of the project's models has the customers, and
 * which fields are its email, name and phone. `accounts`: 'mint' — accounts in
 * MINT's Customers, each with a linked copy in the model; 'model' — the model
 * holds the accounts (a record is an account). Passwords never go there.
 */
export type AuthMapping = {
	model: string;
	accounts: 'mint' | 'model';
	fields: { email: string; name?: string; phone?: string; role?: string };
	/** Customer roles people may sign up as themselves on a role login (docs/widgets W-27); the default always may. */
	signUpRoles?: string[];
};
export type AuthView = {
	auth: AuthMapping | null;
	/** What's saved, when it no longer fits the models (`problem` says why). */
	saved: AuthMapping | null;
	problem: string | null;
	/** A model that looks like customers, to start from. */
	guess: AuthMapping | null;
	/** Only models switched on for sign-in (their Advanced tab, docs/widgets W-25). */
	models: ShopModel[];
	/** How many other lists there are, not switched on for sign-in. */
	closed?: number;
};

/* The organization's own email server (backend routes-tenant/org/mail.router.ts, docs/messaging M-02). */
export type MailSettings = {
	host: string;
	port: number;
	secure: boolean;
	username: string;
	/** The password is never sent back — only whether one is stored. */
	passwordSet: boolean;
	fromName: string;
	fromAddress: string;
	replyTo: string;
	customerWelcome: boolean;
	verifiedAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
	updatedAt?: string;
};
export type MailSettingsInput = Omit<MailSettings, 'passwordSet' | 'verifiedAt' | 'lastError' | 'lastErrorAt' | 'updatedAt'> & { password: string };
export type MailLogEntry = {
	_id: string;
	kind: string;
	to: string;
	subject: string;
	status: 'sent' | 'failed';
	error: string;
	project: string | null;
	account?: string | null;
	createdAt: string;
	/** Its body was kept (automation emails, backend docs/automations AU-03c): it can be shown, and resent when it failed. */
	kept?: boolean;
	files?: { filename: string; size: number }[];
	run?: string | null;
	route?: string | null;
	record?: string | null;
	/** A resend: the failed email it sent again. */
	resendOf?: string | null;
	/** On a failed email: its last resend and how that went. */
	resent?: { at: string; status: 'sent' | 'failed'; error: string; message: string | null } | null;
	canResend?: boolean;
};
/** One logged email with what was kept of its body. */
export type SentEmail = MailLogEntry & { text?: string; html?: string };
/** Where a logged email is read and resent: an automation's runs (Build) or Project → Email (manage projects). */
export type SentEmailBase = 'automations/emails' | 'mail-accounts/messages';
export type MailView = { settings: MailSettings | null; messages: MailLogEntry[]; ports: number[] };
/* A project's email accounts (backend routes-tenant/mailAccounts.router.ts, docs/messaging M-14). */
/** A store's own login for the commerce panel (backend docs/commerce-panel, CP-01). */
export type PanelAdmin = {
	_id: string;
	name: string;
	/** What they sign in with (PU-08); a login from before usernames shows its email. */
	username: string;
	/** Optional; signs in too. */
	email: string;
	phone: string;
	isActive: boolean;
	lastLoginAt: string | null;
	createdAt: string;
	/** Its panel role (docs/panel-users PU-01), or a super admin. A store's login may have neither. */
	role?: string | null;
	superAdmin?: boolean;
	/** The project's demo login (backend docs/panel-users/DEMO_LOGINS.md). */
	demo?: boolean;
};
/** The demo login with its key: its link is <app>/demo/<demoKey>. */
export type DemoLogin = PanelAdmin & { demoKey: string };

/** What a panel user may do (backend docs/panel-users PU-01). */
export type PanelRole = { _id: string; name: string; description: string; permissions: string[]; holders: number; createdAt?: string; updatedAt?: string };
export type PanelRoleTarget = { route: string; name: string; actions: string[] };
export type PanelRolesView = { doc: PanelRole[]; totalDocs: number; targets: PanelRoleTarget[]; reports: { key: string; label: string; description: string }[] };

/** A saved report (backend docs/panel-users RP-02). */
export type ReportType = 'list' | 'summary' | 'timeline';
export type ReportFormat = 'csv' | 'xlsx' | 'pdf';
export type ReportFilter = { field: string; op: string; value: any };
export type SavedReport = {
	_id: string;
	name: string;
	description: string;
	category: string;
	route: string;
	model: string;
	type: ReportType;
	columns: { key: string; label?: string }[];
	sort: string;
	totals: string[];
	groupBy: string;
	/** summary: a second field — one row per pair (an employee × a leave type). */
	thenBy?: string;
	/** summary: values of the record a row is grouped by ("leaveType.daysPerYear"). */
	lookups?: { key: string; label?: string }[];
	/** summary: a row for every linked record (every pair), even with nothing counted. */
	allRows?: boolean;
	/** Calculated columns: a formula on each row, in the formula fields' language. */
	calcs?: { key: string; label?: string; formula: string }[];
	interval: 'day' | 'week' | 'month' | 'year';
	sums: { field: string; label?: string }[];
	filters: ReportFilter[];
	/** Fields whoever runs the report can narrow it by. */
	readerFilters: string[];
	dateField: string;
	range: string;
	exportable: boolean;
	formats: ReportFormat[];
	canDownload: boolean;
	order: number;
	updatedAt?: string;
	/** Sent with one report (GET /:id): what the report page shows for each reader filter. */
	readerFilterFields?: ReaderFilterField[];
};
export type ReaderFilterField = {
	key: string;
	label: string;
	kind: string;
	options: { value: string; label: string }[];
	number: boolean;
	link: { route: string; name: string; displayField: string } | null;
};
export type ReportInput = Omit<SavedReport, '_id' | 'model' | 'canDownload' | 'updatedAt' | 'readerFilterFields'>;
export type ReportModelField = { key: string; label: string; kind: string; ref: string | null; options?: { value: string; label: string }[]; date: boolean; number: boolean };
/** `model` is the model's own name, what a field's `ref` points at. */
export type ReportModel = { route: string; name: string; model?: string; displayField: string; fields: ReportModelField[] };
export type ReportRun = {
	type: ReportType;
	columns: { key: string; label: string; kind: string }[];
	rows: any[][];
	footer: any[] | null;
	count: number;
	truncated: boolean;
	report: SavedReport;
};
/** A run's dates, and the reader's pick for each reader filter. */
/** A project's panel theme (panelAdmins.router /theme). */
export type PanelThemeView = { theme: string | null; locked: boolean };

export type ReportDates = { from?: string; to?: string; tz?: string; filters?: Record<string, string> };

/** Saves a downloaded file under its server-given name (Content-Disposition), or `fallback`. */
const saveBlob = async (response: Response, fallback: string) => {
	if (!response.ok) {
		const text = await response.text();
		try {
			return JSON.parse(text);
		} catch {
			return { message: text };
		}
	}
	const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(response.headers.get('content-disposition') || '')?.[1];
	const blob = await response.blob();
	const url = window.URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = name ? decodeURIComponent(name) : fallback;
	document.body.appendChild(a);
	a.click();
	a.remove();
	window.URL.revokeObjectURL(url);
	return { ok: true };
};

export type MailAccount = {
	_id: string;
	name: string;
	fromName: string;
	host: string;
	port: number;
	secure: boolean;
	email: string;
	/** The login when it isn't the address (Amazon SES, SendGrid, Brevo…). */
	username: string;
	isDefault: boolean;
	verifiedAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
	createdAt: string;
	updatedAt: string;
};
export type MailAccountInput = { name: string; fromName: string; host: string; port: number; email: string; username: string; password: string };
/** Is an address ready for sending to many people (backend mailDomain.function.ts, docs/marketing ES-10). */
export type MailDomainItem = { key: string; state: 'good' | 'fix' | 'look'; title: string; text: string; record?: { type: string; name: string; value: string } };
export type MailDomain = { domain: string; provider: string; ready: boolean; summary: string; items: MailDomainItem[]; at: string };
export type MailAccountsView = { doc: MailAccount[]; messages: MailLogEntry[]; ports: number[]; fallback: string | null };
/* How a project's emails look (backend routes-tenant/mailDesigns.router.ts, docs/messaging M-03a). */
export type MailDesignInput = {
	name: string;
	style: 'plain' | 'designed';
	font: string;
	width: number;
	header: { show: boolean; logo: string; logoHeight: number; title: string; align: 'left' | 'center'; background: string; color: string };
	colors: { page: string; card: string; text: string; heading: string; button: string; buttonText: string };
	radius: number;
	footer: { text: string; align: 'left' | 'center' };
};
export type MailDesign = MailDesignInput & { _id: string; isDefault: boolean; createdAt: string; updatedAt: string };
export type MailDesignsView = {
	doc: MailDesign[];
	business: Record<'name' | 'logo' | 'address' | 'phone' | 'email' | 'website' | 'taxId', string>;
	projectName: string;
	fonts: { value: string; label: string }[];
	widths: number[];
	placeholders: string[];
	defaults: Omit<MailDesignInput, 'name'> & { name: string };
};

/* A project's payments (backend routes-tenant/payments.router.ts, docs/widgets W-06/W-07). Keys are never sent back. */
export type SitePaymentSettings = {
	stripe: { enabled: boolean; mode: 'test' | 'live'; publishableKey: string; secretKeySet: boolean; webhookSecretSet: boolean; webhookUrl: string };
	sslcommerz: { enabled: boolean; mode: 'test' | 'live'; storeId: string; storePasswordSet: boolean; ipnUrl: string; currencies: string[] };
	bkash: { enabled: boolean; mode: 'test' | 'live'; username: string; appKey: string; passwordSet: boolean; appSecretSet: boolean; currencies: string[] };
	/** The shop's currency (empty until the shop is set up). */
	currency: string;
	successUrl: string;
	cancelUrl: string;
	/** The providers the organization's country offers. */
	offered: string[];
	providers: Record<string, { name: string; ready: boolean }>;
	siteOrigin: string;
};
export type SitePaymentSettingsInput = {
	stripe?: { enabled: boolean; mode: 'test' | 'live'; publishableKey: string; secretKey?: string; webhookSecret?: string };
	sslcommerz?: { enabled: boolean; mode: 'test' | 'live'; storeId: string; storePassword?: string };
	bkash?: { enabled: boolean; mode: 'test' | 'live'; username: string; appKey: string; password?: string; appSecret?: string };
	successUrl?: string;
	cancelUrl?: string;
};
export type SitePayment = {
	_id: string;
	ref: string;
	order: string;
	orderModel: string;
	orderCode: string;
	provider: string;
	mode: 'test' | 'live';
	amount: number;
	currency: string;
	status: 'created' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded';
	email: string;
	error: string;
	paidAt: string | null;
	createdAt: string;
	events: { type: string; at: string; note?: string }[];
};

/** A published template a new project can start from (backend routes-tenant/templates.router.ts). */
export type TemplateQuestion = {
	key: string;
	label: string;
	help: string;
	kind: 'text' | 'textarea' | 'select' | 'currency' | 'locale' | 'color' | 'image' | 'email' | 'url';
	options?: { value: string; label: string }[];
	default: string;
	required: boolean;
};
export type ProjectTemplateCard = {
	key: string;
	name: string;
	summary: string;
	icon: string;
	version: number;
	inside: { models: string[]; pages: string[]; sidebar?: string[]; widgets?: number; roles?: string[]; sampleRecords: number };
	questions: TemplateQuestion[];
};
export type TemplateApplying = {
	status: 'building' | 'ready' | 'failed' | null;
	key?: string;
	name?: string;
	error?: string;
	problems?: string[];
	result?: {
		models: { name: string; title: string; route: string }[];
		pages: string[];
		categories?: string[];
		widgets?: number;
		roles?: { created: string[]; skipped: string[] };
		endpoints?: string[];
		records: Record<string, number>;
		warnings: string[];
	};
};

export type Webhook = {
	_id: string;
	route: string;
	events: WebhookEvent[];
	url: string;
	note: string;
	active: boolean;
	lastDelivery: { at: string; event: string; ok: boolean; status?: number; error?: string; test?: boolean } | null;
	createdAt: string;
	updatedAt: string;
};
export type WebhookDelivery = {
	_id: string;
	delivery: string;
	event: string;
	route: string;
	record: string | null;
	source: 'panel' | 'api' | 'test' | 'schedule';
	url: string;
	body: string;
	ok: boolean;
	pending: boolean;
	status: number | null;
	response: string;
	error: string;
	attempts: number;
	durationMs: number | null;
	createdAt: string;
	finishedAt: string | null;
};
export type WebhookInput = { route?: string; events?: WebhookEvent[]; url?: string; note?: string; active?: boolean };
/** What an API project's dashboard shows (GET /api-overview). */
export type ApiOverview = {
	endpoints: { route: string; title: string; actions: string[]; auth: 'none' | 'customer'; ownerOnly: boolean }[];
	calls: { method: string; path: string; route: string; status: number; ms: number; customer: boolean; at: string }[];
	day: { calls: number; failed: number };
	webhooks: { total: number; active: number };
	deliveries: WebhookDelivery[];
};

export type PublicApi = {
	enabled: boolean;
	actions: ('list' | 'get' | 'create' | 'update' | 'delete')[];
	auth: 'none' | 'customer';
	ownerOnly: boolean;
	/** Fields the public API never writes (an order's status) — creates get the default, updates ignore them. */
	readOnlyFields?: string[];
};

/** A website project's settings (WO-34, WO-38; backend siteConfig.function.ts → WebsiteSettings). */
export type SiteTracking = {
	mintAnalytics: boolean;
	/** Visitors' IP addresses in Analytics (WO-56): whole, last part zeroed, or not kept. */
	visitorIp: 'full' | 'masked' | 'off';
	ga4: string;
	gtm: string;
	googleAds: string;
	metaPixel: string;
	tiktokPixel: string;
	linkedinPartner: string;
	pinterestTag: string;
	xPixel: string;
	snapPixel: string;
	clarity: string;
	hotjar: string;
};
export type SiteTag = { _id?: string; name: string; location: 'head' | 'bodyStart' | 'bodyEnd'; content: string; enabled: boolean };
/** A page's words for the SEO editor's score (backend seoPage.function.ts, docs/seo SEO-01). */
export type SeoPageWords = {
	path: string;
	source: 'builder' | 'live' | 'none';
	note?: string;
	headings: string[];
	h1?: number;
	text: string;
	keywords: { path: string; keyword: string }[];
	/** A template page: its model's fields, for {{record.…}} in the structured data form (SEO-04). */
	record?: { model: string; title: string; fields: { key: string; label: string; kind: string }[] };
};
/** Website → SEO's health card (backend seoIssues.function.ts, docs/seo SEO-03). */
export type SeoHealthLevel = 'error' | 'warning' | 'notice';
export type SeoHealth = {
	checkedAt: string;
	checked: number;
	counts: Record<SeoHealthLevel, number>;
	groups: { key: string; level: SeoHealthLevel; label: string; advice: string; pages: { path: string; name: string; page: string; seo?: string; detail?: string }[] }[];
};
/** Website setup → Existing website → Test connection (backend siteConnection.function.ts). */
export type SiteConnection = {
	checkedAt: string;
	url: string;
	connected: boolean;
	message: string;
	items: { key: 'domain' | 'snippet' | 'visits' | 'seo'; label: string; status: 'ok' | 'warning' | 'missing' | 'idle'; message: string }[];
};

export type SiteCheck = {
	checkedAt: string;
	origin: string;
	reachable: boolean;
	status?: number;
	url?: string;
	message: string;
	script?: { found: boolean; tags: boolean };
	items: { key: string; label: string; configured: string; inHtml: string[]; status: 'ok' | 'warning' | 'missing' | 'idle'; message: string }[];
	extra: { key: string; label: string; ids: string[] }[];
	serverSide: { meta?: { ok: boolean | null; note: string }; ga4?: { ok: boolean | null; note: string } };
};
export type RobotsInput = { indexing: boolean; sitemap: boolean; robots: string; robotsMode: 'built' | 'custom'; robotsFile: string; robotsBlock: string[] };
export type RobotsCrawler = { id: string; agent: string; owner: string; kind: 'search' | 'ai'; about: string };
export type RobotsPreview = {
	mode: 'built' | 'custom';
	text: string;
	problems: { level: 'error' | 'warning'; message: string; line?: number }[];
	notes: string[];
	crawlers: RobotsCrawler[];
	origin: string;
};
/** The link preview checker (backend linkPreview.function.ts, docs/seo SEO-14). */
export type PreviewApp = 'facebook' | 'linkedin' | 'whatsapp' | 'x' | 'slack';
export type PreviewLevel = 'error' | 'warning' | 'notice';
export type PreviewImage = { url: string; ok: boolean; width?: number; height?: number; bytes?: number; type?: string; message?: string };
export type LinkPreview = {
	checkedAt: string;
	url: string;
	finalUrl?: string;
	status?: number;
	ok: boolean;
	/** Why there are no cards (ok false). */
	message?: string;
	tags?: Record<
		| 'title'
		| 'description'
		| 'ogTitle'
		| 'ogDescription'
		| 'ogImage'
		| 'ogImageAlt'
		| 'ogUrl'
		| 'ogType'
		| 'ogSiteName'
		| 'twitterCard'
		| 'twitterTitle'
		| 'twitterDescription'
		| 'twitterImage'
		| 'canonical'
		| 'icon',
		string
	>;
	image?: PreviewImage | null;
	twitterImage?: PreviewImage | null;
	cards?: { app: PreviewApp; title: string; description: string; image: string; domain: string; siteName: string; layout: 'large' | 'small' | 'text' }[];
	problems?: { key: string; level: PreviewLevel; message: string; apps?: PreviewApp[] }[];
	counts?: Record<PreviewLevel, number>;
	/** One of the project's pages: its SEO record (null when it has none yet). */
	mint?: { page: { name: string; path: string }; seo: string | null; template: boolean; builder: boolean; browserOnly: boolean } | null;
};
/** A site's colours by role (backend WebsiteSettings identity.palette). */
export type SitePalette = { primary: string; onPrimary: string; secondary: string; accent: string; background: string; surface: string; border: string; text: string; mutedText: string };

export type SiteConfig = {
	_id: string;
	identity: {
		siteName: string;
		tagline: string;
		logo: string;
		favicon: string;
		footerText: string;
		/** Older single fields, kept in step with palette.primary / .secondary and bodyFont by the server. */
		primaryColor: string;
		secondaryColor: string;
		fontFamily: string;
		/** The whole palette (Site setup → General → Theme). */
		palette?: SitePalette;
		/** The ready palette it started from, or '' when changed by hand. */
		paletteName?: string;
		/** Google Fonts names. */
		headingFont?: string;
		bodyFont?: string;
	};
	contact: { email: string; phone: string; whatsapp: string; address: string; mapEmbedUrl: string; hours: string };
	social: { facebook: string; instagram: string; x: string; linkedin: string; youtube: string; tiktok: string; pinterest: string };
	seo: {
		metaTitle: string;
		titleTemplate: string;
		metaDescription: string;
		ogImage: string;
		keywords: string[];
		indexing: boolean;
		sitemap: boolean;
		/** Addresses the sitemap lists besides Mint's pages (docs/seo SEO-08). */
		sitemapExtra: string[];
		/** robots.txt (docs/seo SEO-09): built from these settings, or the whole file as written. */
		robotsMode: 'built' | 'custom';
		robotsFile: string;
		/** Crawler ids blocked in built mode. */
		robotsBlock: string[];
		robots: string;
		canonicalDomain: string;
		googleVerification: string;
		bingVerification: string;
	};
	tracking: SiteTracking;
	/** Whether each key is set — the keys themselves never leave the server. */
	serverSide: { meta: { enabled: boolean; testEventCode: string; tokenSet: boolean }; ga4: { enabled: boolean; secretSet: boolean } };
	headTags: SiteTag[];
	redirects: { from: string; to: string; permanent: boolean }[];
	headers: { source: string; name: string; value: string }[];
	check: SiteCheck | null;
	domains: string[];
	origin: string;
	updatedAt: string;
	/** The old Site settings table (before WO-38), while the project still has it — its record was copied here. */
	legacy: { _id: string; title: string } | null;
};
/** A change to the settings: any sections, each with only the keys that change. */
export type SiteConfigPatch = {
	[K in 'identity' | 'contact' | 'social' | 'seo' | 'tracking']?: Partial<SiteConfig[K]>;
} & {
	serverSide?: { meta?: { enabled?: boolean; testEventCode?: string }; ga4?: { enabled?: boolean } };
	secrets?: { metaAccessToken?: string; ga4ApiSecret?: string };
	headTags?: SiteTag[];
	redirects?: SiteConfig['redirects'];
	headers?: SiteConfig['headers'];
	domains?: string[];
};
export type SiteOverview = {
	settings: { _id: string; siteName: string; logo: string; favicon: string; metaTitle: string; metaDescription: string } | null;
	pages: { _id: string; name: string; path: string; status: string; seo: boolean; contents: number; updatedAt: string }[];
	counts: { total: number; published: number; withSeo: number };
	checklist: { key: string; label: string; done: boolean }[];
	domains: string[];
	origin: string;
	kit: { settings: boolean; pages: boolean; seo: boolean; contents: boolean };
};

/** One entry of a project's History (WO-36, backend routes-tenant/history.router.ts). */
export type HistoryEntry = {
	_id: string;
	action: 'create' | 'update' | 'delete';
	model: string;
	modelPath: string;
	document: string | null;
	documentName: string;
	documentCode: string;
	text: string;
	changes: { field: string; label: string; from: string; to: string }[];
	user: { _id: string; name: string } | null;
	userName: string;
	createdAt: string;
};
export type HistoryQuery = { model?: string; action?: string; user?: string; from?: string; to?: string; search?: string; limit?: number };

const rangeQuery = (r: AnalyticsRange = {}) => new URLSearchParams(Object.entries(r).filter(([, v]) => v) as [string, string][]).toString();

const ORG = ['tenant-org', 'self'];


/* ------------------------------------------------------------ the chatbot (backend docs/chatbot) */

export type ChatbotProvider = 'anthropic' | 'openai' | 'gemini' | 'runpod';
/** `mode`: every record (newest first, up to `limit`), `only` the picked `records`, or all `except` them. */
export type ChatbotSourceMode = 'all' | 'only' | 'except';
export type ChatbotSource = { route: string; label?: string; fields?: string[]; limit?: number; mode?: ChatbotSourceMode; records?: string[] };
export type ChatbotSettings = {
	live: boolean;
	provider: ChatbotProvider;
	model: string;
	hasKey: boolean;
	apiKeyLast4: string;
	name: string;
	greeting: string;
	instructions: string;
	fallback: string;
	collectLeads: boolean;
	pauseHours: number;
	dailyLimit: number;
	sources: ChatbotSource[];
	/** Websites the bot reads, every page in their sitemaps (CB-06). */
	websites?: string[];
	/** The chat bubble chat.js draws on a website (CB-09). */
	bubble?: ChatbotBubble;
	updatedAt?: string;
};
/** The mint-chat Worker Mint put into the owner's Cloudflare account (CB-13). Never the token. */
export type ChatCloudflare = {
	account: string;
	zone: string;
	site: string;
	script: string;
	routes: string[];
	version: string;
	latest: string;
	updateAvailable: boolean;
	tokenEnds: string;
	installedAt: string | null;
	updatedAt: string | null;
	lastCheck: { ok: boolean; message: string; at: string } | null;
};
/** What a token opens, before anything changes: `taken` addresses on another Worker; `edge` one is Mint's SEO Worker. */
export type ChatCloudflarePreview = {
	site: string;
	zone: string;
	zoneActive: boolean;
	account: string;
	script: string;
	routes: string[];
	taken: { pattern: string; script: string }[];
	edge: boolean;
};
/** chat.js's bubble: shown at all, its colour, which corner, words beside the button, seconds before it opens itself. */
export type ChatbotBubbleIcon = '' | 'hades' | 'bubble' | 'round' | 'dots' | 'sparkle' | 'headset' | 'smile' | 'help';
export type ChatbotBubbleFont = '' | 'system' | 'serif' | 'rounded' | 'mono';
export type ChatbotBubbleRadius = 'square' | 'slight' | 'rounded' | 'pill';
export type ChatbotBubble = { show: boolean; color: string; position: 'right' | 'left'; label: string; openAfter: number; icon: ChatbotBubbleIcon; font: ChatbotBubbleFont; radius: ChatbotBubbleRadius };
/** The social bot: the chatbot on the project's Facebook Page and Instagram, through its own Meta app. Never the secrets. */
export type ChatbotSocial = {
	webhookUrl: string;
	verifyToken: string;
	appId: string;
	hasAppSecret: boolean;
	appSecretLast4: string;
	hasPageToken: boolean;
	pageTokenLast4: string;
	pageId: string;
	pageName: string;
	messenger: boolean;
	instagram: boolean;
	lastEventAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
};
/** A new secret / token in appSecret / pageToken ('' keeps the saved one). */
export type ChatbotSocialInput = { appId?: string; appSecret?: string; pageToken?: string; clearPageToken?: boolean; messenger?: boolean; instagram?: boolean };

/** What disconnecting a Page or WhatsApp number could delete (backend docs/social-connect MB-11). */
export type SocialChats = {
	/** Its own saved chats, `older` ones included. */
	chats: number;
	/** Chats from before Mint noted where they came from, counted because nothing else is connected. */
	older: number;
	/** The same, when they could be another Page's or number's: they stay. */
	unsure: number;
	/** The person also wrote to another of the project's numbers: they stay. */
	shared: number;
	canDelete: boolean;
};
/** A Facebook Page connected through Mint's own Meta app, Mint Social (backend docs/social-connect). Never the token. */
export type SocialPage = {
	pageId: string;
	pageName: string;
	pagePicture: string;
	igId: string;
	igUsername: string;
	messenger: boolean;
	instagram: boolean;
	status: 'active' | 'token_invalid' | 'disconnected';
	tokenLast4: string;
	connectedAt: string | null;
	lastEventAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
};
/** The Pages to pick from right after signing in with Facebook (kept 15 minutes). */
export type SocialPending = {
	id: string;
	expiresAt: string;
	pages: { id: string; name: string; picture: string; igId: string; igUsername: string; connected: '' | 'here' | 'elsewhere'; elsewhere?: string }[];
};

/** WhatsApp through the project's own Meta app (backend docs/social-connect/WHATSAPP.md). Never the secrets. */
export type ChatbotWhatsApp = {
	webhookUrl: string;
	verifyToken: string;
	appId: string;
	hasAppSecret: boolean;
	appSecretLast4: string;
	hasToken: boolean;
	tokenLast4: string;
	phoneNumberId: string;
	wabaId: string;
	number: string;
	name: string;
	on: boolean;
	lastEventAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
};
export type ChatbotWhatsAppInput = { appId?: string; appSecret?: string; token?: string; phoneNumberId?: string; wabaId?: string; on?: boolean; clear?: boolean };
/** A WhatsApp number connected through Mint's own Meta app (Connect WhatsApp, Embedded Signup). Never the token. */
export type WaNumber = {
	phoneNumberId: string;
	wabaId: string;
	number: string;
	name: string;
	quality: string;
	on: boolean;
	status: 'active' | 'token_invalid';
	tokenLast4: string;
	connectedAt: string | null;
	lastEventAt: string | null;
	lastError: string;
	lastErrorAt: string | null;
};
/** The numbers to pick from right after Embedded Signup (kept 15 minutes). */
export type WaPending = {
	id: string;
	expiresAt: string;
	numbers: { id: string; wabaId: string; wabaName: string; number: string; name: string; quality: string; verified: boolean; connected: '' | 'here' | 'elsewhere'; elsewhere?: string }[];
};

/** The voice agent's state (backend docs/voice): the switch, the two pickers, each provider's key status (never the key). */
export type VoiceProvider = 'openai' | 'elevenlabs' | 'deepgram' | 'groq' | 'google' | 'azure' | 'cartesia' | 'assemblyai';
export type ChatbotVoice = {
	on: boolean;
	hear: { provider: '' | 'browser' | VoiceProvider; model: string; language: string };
	speak: { provider: '' | 'browser' | VoiceProvider; model: string; voice: string; voiceName: string };
	dailyMinutes: number;
	keys: Partial<Record<VoiceProvider, { last4: string; region: string; ok: boolean; checkedAt: string | null; error: string }>>;
	can: Record<string, { hear: boolean; speak: boolean }>;
	ready: boolean;
	roles: { hear: boolean; speak: boolean };
};
export type ChatbotVoiceInput = { on?: boolean; hear?: Partial<ChatbotVoice['hear']>; speak?: Partial<ChatbotVoice['speak']>; dailyMinutes?: number };
export type VoiceChoice = { id: string; name: string; label?: string; lang?: string };

export type ChatbotView = {
	locked: boolean;
	settings: ChatbotSettings | null;
	social: ChatbotSocial | null;
	/** Absent until the backend with WhatsApp is deployed. */
	whatsapp?: ChatbotWhatsApp | null;
	/** Absent until the backend with the voice agent is deployed. */
	voice?: ChatbotVoice;
	models: { conversations: boolean; messages: boolean; knowledge: boolean };
	counts: { conversations: number; leads: number; articles: number } | null;
	choices: { providers: ChatbotProvider[]; models: Record<string, { value: string; label: string }[]> };
	routes: { conversations: string; messages: string; knowledge: string };
};
/** What the page sends: a new key in `apiKey` ('' keeps the saved one), `clearKey` removes it. */
export type ChatbotInput = Partial<Omit<ChatbotSettings, 'hasKey' | 'apiKeyLast4' | 'updatedAt'>> & { apiKey?: string; clearKey?: boolean };
export type ChatbotSourceModel = { route: string; title: string; fields: { key: string; label: string; kind: string }[] };
export type ChatbotKnowledge = { rules: string; text: string; chars: number; trimmed: boolean; counts: { articles: number; records: number; pages?: number } };
export type ChatbotTryReply = {
	reply: string;
	refused: boolean;
	leads: { name?: string; email?: string; phone?: string; interest?: string; status?: string }[];
	ms: number;
	knowledge: { chars: number; articles: number; records: number; trimmed: boolean };
};

export const tenantApi = mainApi.injectEndpoints({
	endpoints: builder => ({
		/* ---------------------------------------------------------- sign-up */
		tenantRegister: builder.mutation<{ token: string }, RegisterBody>({
			query: body => ({ url: 'auth/register', method: 'POST', body }),
		}),

		/* ---------------------------------------------------- organizations */
		getOrganization: builder.query<Organization, void>({
			query: () => 'org',
			providesTags: ['tenant-org'],
		}),
		updateOrganization: builder.mutation<Organization, { name?: string; logo?: string; country?: string; onboarding?: Onboarding; business?: Partial<BusinessDetails> }>({
			query: body => ({ url: 'org', method: 'PUT', body }),
			invalidatesTags: ORG,
		}),
		getMyOrganizations: builder.query<{ doc: OrgRef[] }, void>({
			query: () => 'org/list',
			providesTags: ['tenant-org'],
		}),
		createOrganization: builder.mutation<{ token: string; organization: Organization }, { name: string; country?: string; onboarding?: Onboarding }>({
			query: body => ({ url: 'org', method: 'POST', body }),
		}),
		switchOrganization: builder.mutation<{ token: string }, string>({
			query: id => ({ url: `org/switch/${id}`, method: 'POST' }),
		}),
		transferOwnership: builder.mutation<{ message: string }, { member: string }>({
			query: body => ({ url: 'org/transfer-ownership', method: 'POST', body }),
			invalidatesTags: [...ORG, 'tenant-members', 'tenant-roles'],
		}),

		/* ---------------------------------------------------------- members */
		getMembers: builder.query<{ doc: Member[]; total: number }, void>({
			query: () => 'org/members',
			providesTags: ['tenant-members'],
		}),
		updateMember: builder.mutation<Member, { id: string; role?: string } & Partial<ProjectAccess>>({
			query: ({ id, ...body }) => ({ url: `org/members/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-members', 'tenant-roles'],
		}),
		removeMember: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `org/members/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-members', 'tenant-roles', 'tenant-org'],
		}),

		/* ------------------------------------------------------------ roles */
		getOrgRoles: builder.query<{ doc: OrgRole[] }, void>({
			query: () => 'org/roles',
			providesTags: ['tenant-roles'],
		}),
		getOrgPermissions: builder.query<PermissionCatalog, void>({
			query: () => 'org/permissions',
			providesTags: ['tenant-roles', 'tenant-projects'],
		}),
		createOrgRole: builder.mutation<OrgRole, { name: string; description?: string; permissions: string[] }>({
			query: body => ({ url: 'org/roles', method: 'POST', body }),
			invalidatesTags: ['tenant-roles'],
		}),
		updateOrgRole: builder.mutation<OrgRole, { id: string; name: string; description?: string; permissions: string[] }>({
			query: ({ id, ...body }) => ({ url: `org/roles/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-roles', 'self'],
		}),
		deleteOrgRole: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `org/roles/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-roles'],
		}),

		/* ------------------------------------------------------ invitations */
		getInvitations: builder.query<{ doc: Invitation[] }, void>({
			query: () => 'org/invitations',
			providesTags: ['tenant-invitations'],
		}),
		inviteMember: builder.mutation<Invitation, { email: string; name?: string; role: string } & Partial<ProjectAccess>>({
			query: body => ({ url: 'org/invitations', method: 'POST', body }),
			invalidatesTags: ['tenant-invitations'],
		}),
		resendInvitation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `org/invitations/${id}/resend`, method: 'POST' }),
			invalidatesTags: ['tenant-invitations'],
		}),
		cancelInvitation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `org/invitations/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-invitations'],
		}),
		getTenantInvitation: builder.query<InvitationInfo, string>({
			query: token => `invitations/${token}`,
		}),
		/** `project`: a project's invitation (WO-47) — its address, to open next. */
		acceptTenantInvitation: builder.mutation<{ token: string; message: string; project?: string | null }, { token: string; name?: string; phone?: string; password?: string }>({
			query: ({ token, ...body }) => ({ url: `invitations/${token}/accept`, method: 'POST', body }),
		}),

		/* ------------------------------------ invitations for me (WO-24) */
		getMyInvitations: builder.query<{ verified: boolean; email: string; doc: MyInvitation[] }, void>({
			query: () => 'invitations/for-me',
			providesTags: ['tenant-invitations', 'self'],
		}),
		acceptMyInvitation: builder.mutation<{ token: string; message: string; project?: string | null }, string>({
			query: id => ({ url: `invitations/for-me/${id}/accept`, method: 'POST' }),
		}),
		getMyInvitation: builder.query<{ verified: boolean; email: string; invitation: MyInvitationDetail | null }, string>({
			query: id => `invitations/for-me/${id}`,
			providesTags: ['tenant-invitations', 'self'],
		}),
		declineMyInvitation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `invitations/for-me/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-invitations'],
		}),
		sendEmailCode: builder.mutation<{ message: string; verified?: boolean }, void>({
			query: () => ({ url: 'auth/verify-email/send', method: 'POST' }),
		}),
		verifyEmail: builder.mutation<{ message: string; verified: boolean }, { code: string }>({
			query: body => ({ url: 'auth/verify-email', method: 'POST', body }),
			invalidatesTags: ['self', 'tenant-invitations'],
		}),

		/* --------------------------------------------------------- projects */
		/** One project, with its business details. */
		getTenantProject: builder.query<TenantProject, string>({
			query: id => ({ url: `projects/${id}` }),
			providesTags: ['tenant-projects'],
		}),
		getProjects: builder.query<{ doc: TenantProject[] }, { archived?: boolean } | void>({
			query: arg => `projects${arg && arg.archived ? '?archived=1' : ''}`,
			providesTags: ['tenant-projects'],
		}),
		createProject: builder.mutation<
			TenantProject,
			{ name: string; type: ProjectType; edition?: 'seo' | 'hades'; address?: string; description?: string; domains?: string[]; color?: string; icon?: string; mediaScope?: MediaScope }
		>({
			query: body => ({ url: 'projects', method: 'POST', body }),
			invalidatesTags: ['tenant-projects', 'self', 'tenant-org'],
		}),
		/** Is this address free for a new project (backend docs/spaces SP-01)? Asked as it's typed. */
		checkProjectAddress: builder.query<ProjectAddressCheck, string | { value: string; project?: string }>({
			// `project`: changing that project's address (SP-07) — its own addresses count as free.
			query: arg => {
				const { value, project } = typeof arg === 'string' ? { value: arg, project: undefined } : arg;
				return `projects/address?value=${encodeURIComponent(value)}${project ? `&project=${encodeURIComponent(project)}` : ''}`;
			},
			keepUnusedDataFor: 5,
		}),
		updateProject: builder.mutation<TenantProject, { id: string } & Partial<Omit<TenantProject, '_id'>>>({
			query: ({ id, ...body }) => ({ url: `projects/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-projects', 'self', 'tenant-org'],
		}),
		/** A new address for the project (backend docs/spaces SP-07): its panel addresses and <address>.mintapp.dev move. Once a month. */
		changeProjectAddress: builder.mutation<TenantProject, { id: string; address: string }>({
			query: ({ id, address }) => ({ url: `projects/${id}/address`, method: 'PUT', body: { address } }),
			invalidatesTags: ['tenant-projects', 'self', 'tenant-org'],
		}),
		/** Pin a project to the top of your own board, or unpin it (WO-57). */
		pinProject: builder.mutation<{ pinnedAt?: string }, { id: string; pinned: boolean }>({
			query: ({ id, pinned }) => ({ url: `projects/${id}/pin`, method: pinned ? 'PUT' : 'DELETE' }),
			invalidatesTags: ['tenant-projects'],
		}),
		deleteProject: builder.mutation<{ message: string }, { id: string; force?: boolean }>({
			query: ({ id, force }) => ({ url: `projects/${id}${force ? '?force=1' : ''}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-projects', 'self', 'tenant-org'],
		}),

		/* --------------------------------- automations (docs/automations) */
		getAutomations: builder.query<{ doc: Automation[]; total: number }, void>({
			query: () => 'automations',
			providesTags: ['automations'],
		}),
		getAutomation: builder.query<Automation, string>({
			query: id => `automations/${id}`,
			providesTags: ['automations'],
		}),
		getAutomationRuns: builder.query<{ doc: AutomationRun[] }, { automation?: string; status?: string; limit?: number } | void>({
			query: arg => {
				const q = new URLSearchParams();
				if (arg?.automation) q.set('automation', arg.automation);
				if (arg?.status) q.set('status', arg.status);
				q.set('limit', String(arg?.limit || 100));
				return `automations/runs?${q}`;
			},
			providesTags: ['automations'],
		}),
		createAutomation: builder.mutation<Automation, AutomationInput>({
			query: body => ({ url: 'automations', method: 'POST', body }),
			invalidatesTags: ['automations'],
		}),
		updateAutomation: builder.mutation<Automation, { id: string } & AutomationInput>({
			query: ({ id, ...body }) => ({ url: `automations/${id}`, method: 'PUT', body }),
			invalidatesTags: ['automations'],
		}),
		toggleAutomation: builder.mutation<Automation, { id: string; enabled: boolean }>({
			query: ({ id, enabled }) => ({ url: `automations/${id}`, method: 'PATCH', body: { enabled } }),
			invalidatesTags: ['automations'],
		}),
		testAutomation: builder.mutation<
			{ record: { _id: string; name: string }; event: AutomationEvent; conditions: boolean; status: string; steps: AutomationStep[]; error?: string },
			{ id: string; record: string; event?: AutomationEvent }
		>({
			query: ({ id, ...body }) => ({ url: `automations/${id}/test`, method: 'POST', body }),
		}),
		/** A logged email as sent — to, subject, body, files, error (AU-03c). */
		getSentEmail: builder.query<SentEmail, { base: SentEmailBase; id: string }>({
			query: ({ base, id }) => `${base}/${id}`,
			providesTags: ['automations', 'tenant-mail-accounts'],
		}),
		/** Sends a failed email again; answers the new attempt (an error with the reason when it fails too). */
		resendEmail: builder.mutation<SentEmail, { base: SentEmailBase; id: string }>({
			query: ({ base, id }) => ({ url: `${base}/${id}/resend`, method: 'POST' }),
			invalidatesTags: ['automations', 'tenant-mail-accounts'],
		}),
		deleteAutomation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `automations/${id}`, method: 'DELETE' }),
			invalidatesTags: ['automations'],
		}),

		/* --------------------------------- comments on a record (WO-49) */
		getRecordComments: builder.query<
			{ doc: RecordComment[]; total: number; settings: { comments: boolean; mentions: boolean }; canModerate: boolean },
			{ route: string; record: string }
		>({
			query: ({ route, record }) => `comments?route=${encodeURIComponent(route)}&record=${record}`,
			providesTags: ['record-comments'],
		}),
		getMentionable: builder.query<Mentionable, { route: string; record: string }>({
			query: ({ route, record }) => `comments/mentionable?route=${encodeURIComponent(route)}&record=${record}`,
			providesTags: ['record-comments'],
		}),
		addRecordComment: builder.mutation<RecordComment, { route: string; record: string; body: string; mentions: string[]; parent?: string }>({
			query: body => ({ url: 'comments', method: 'POST', body }),
			invalidatesTags: ['record-comments'],
		}),
		updateRecordComment: builder.mutation<RecordComment, { id: string; body: string; mentions: string[] }>({
			query: ({ id, ...body }) => ({ url: `comments/${id}`, method: 'PUT', body }),
			invalidatesTags: ['record-comments'],
		}),
		deleteRecordComment: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `comments/${id}`, method: 'DELETE' }),
			invalidatesTags: ['record-comments'],
		}),

		/* ------------------------------------- inside the open project */
		/** Who opens the project (everyone in it, WO-48); for those who manage it, its pending invitations and the roles it invites with (WO-47). */
		getProjectPeople: builder.query<
			{ doc: ProjectPerson[]; invitations: Invitation[]; roles: ProjectRoleOption[]; models?: ProjectRoleTarget[]; canManage?: boolean },
			void
		>({
			query: () => 'people',
			providesTags: ['tenant-people'],
		}),
		inviteToProject: builder.mutation<Invitation & { added?: boolean; message?: string }, { email: string; name?: string; role: ProjectInviteRole }>({
			query: body => ({ url: 'people/invitations', method: 'POST', body }),
			// tenant-projects: Settings counts the project's members (WO-48).
			invalidatesTags: ['tenant-people', 'tenant-invitations', 'tenant-members', 'tenant-projects'],
		}),
		resendProjectInvitation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `people/invitations/${id}/resend`, method: 'POST' }),
			invalidatesTags: ['tenant-people'],
		}),
		cancelProjectInvitation: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `people/invitations/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-people', 'tenant-invitations'],
		}),
		setProjectRole: builder.mutation<{ message: string }, { id: string; role: ProjectInviteRole }>({
			query: ({ id, ...body }) => ({ url: `people/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-people', 'tenant-members'],
		}),
		/* The project's own roles (WO-50). */
		createProjectRole: builder.mutation<ProjectRoleOption, ProjectRoleInput>({
			query: body => ({ url: 'people/roles', method: 'POST', body }),
			invalidatesTags: ['tenant-people'],
		}),
		updateProjectRole: builder.mutation<ProjectRoleOption, ProjectRoleInput & { id: string }>({
			query: ({ id, ...body }) => ({ url: `people/roles/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-people', 'self'],
		}),
		deleteProjectRole: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `people/roles/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-people'],
		}),
		removeFromProject: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `people/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-people', 'tenant-members', 'tenant-projects'],
		}),
		getAnalyticsSummary: builder.query<{ current: AnalyticsTotals; previous: AnalyticsTotals; bots?: number; from: string; to: string }, AnalyticsRange>({
			query: r => `analytics/summary?${rangeQuery(r)}`,
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsSeries: builder.query<{ days: { date: string; pageviews: number; visitors: number }[] }, AnalyticsRange>({
			query: r => `analytics/timeseries?${rangeQuery(r)}`,
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsTop: builder.query<{ rows: AnalyticsTopRow[] }, AnalyticsRange & { dim: AnalyticsDim; limit?: number }>({
			query: ({ dim, limit, ...r }) => `analytics/top?dim=${dim}&limit=${limit || 8}&${rangeQuery(r)}`,
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsVisitors: builder.query<{ rows: AnalyticsVisitor[]; total: number; page: number; pages: number }, AnalyticsVisitorsQuery>({
			query: ({ q, channel, country, known, sort, page, limit, ...r }) => {
				const p = new URLSearchParams(rangeQuery(r));
				if (q) p.set('q', q);
				if (channel) p.set('channel', channel);
				if (country) p.set('country', country);
				if (known) p.set('known', 'true');
				if (sort) p.set('sort', sort);
				p.set('page', String(page || 1));
				p.set('limit', String(limit || 25));
				return `analytics/visitors?${p}`;
			},
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsVisitor: builder.query<{ visitor: AnalyticsVisitor; visits: AnalyticsVisit[]; truncated: boolean }, string>({
			query: id => `analytics/visitors/${encodeURIComponent(id)}`,
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsLive: builder.query<{ now: number; visitors: AnalyticsLiveVisitor[] }, void>({
			query: () => 'analytics/live',
			providesTags: ['tenant-analytics'],
		}),
		// Bots and search-engine crawls, kept out of every other number (WO-61).
		getAnalyticsBots: builder.query<AnalyticsBots, AnalyticsRange>({
			query: r => `analytics/bots?${rangeQuery(r)}`,
			providesTags: ['tenant-analytics'],
		}),
		getAnalyticsBotHits: builder.query<{ rows: AnalyticsBotHit[]; total: number; page: number; pages: number }, AnalyticsBotHitsQuery>({
			query: ({ bot, kind, path, page, limit, ...r }) => {
				const p = new URLSearchParams(rangeQuery(r));
				if (bot) p.set('bot', bot);
				if (kind) p.set('kind', kind);
				if (path) p.set('path', path);
				p.set('page', String(page || 1));
				p.set('limit', String(limit || 25));
				return `analytics/bots/hits?${p}`;
			},
			providesTags: ['tenant-analytics'],
		}),
		// The sites visits came from (30 days), offered as the project's domains on Analytics.
		getAnalyticsHosts: builder.query<{ hosts: { host: string; pageviews: number; lastSeen: string; added: boolean }[] }, void>({
			query: () => 'analytics/hosts',
			providesTags: ['tenant-analytics', 'tenant-site'],
		}),
		getSiteConfig: builder.query<SiteConfig, void>({
			query: () => 'site-config',
			providesTags: ['tenant-site'],
		}),
		updateSiteConfig: builder.mutation<SiteConfig, SiteConfigPatch>({
			query: body => ({ url: 'site-config', method: 'PUT', body }),
			invalidatesTags: ['tenant-site'],
		}),
		checkSite: builder.mutation<SiteCheck, void>({
			query: () => ({ url: 'site-config/check', method: 'POST' }),
			invalidatesTags: ['tenant-site'],
		}),
		testSiteConnection: builder.mutation<SiteConnection, { url?: string }>({
			query: body => ({ url: 'site-config/connection', method: 'POST', body }),
		}),
		// The robots.txt the settings being edited make, and its mistakes (backend docs/seo SEO-09).
		previewRobots: builder.mutation<RobotsPreview, Partial<RobotsInput>>({
			query: body => ({ url: 'site-config/robots-preview', method: 'POST', body }),
		}),
		// What Facebook, LinkedIn, WhatsApp, X and Slack show for an address (backend docs/seo SEO-14).
		checkLinkPreview: builder.mutation<LinkPreview, { url: string }>({
			query: body => ({ url: 'site-config/link-preview', method: 'POST', body }),
		}),
		getSeoPageWords: builder.query<SeoPageWords, { path?: string; page?: string }>({
			query: ({ path, page }) => `site-config/seo-page?${page ? `page=${encodeURIComponent(page)}` : `path=${encodeURIComponent(path || '/')}`}`,
			providesTags: () => routeTags('tenant-site', 'seo', 'web-contents'),
		}),
		getSeoHealth: builder.query<SeoHealth, void>({
			query: () => 'site-config/seo-health',
			providesTags: () => routeTags('tenant-site', 'pages', 'seo'),
		}),
		getSiteOverview: builder.query<SiteOverview, void>({
			query: () => 'site-overview',
			// The kit's own tables too, so editing a page or its SEO refreshes it (routeTags registers them).
			providesTags: () => routeTags('tenant-site', 'pages', 'seo', 'web-contents'),
		}),
		getProjectHistory: builder.query<{ doc: HistoryEntry[]; totalDocs: number; totalPages: number }, HistoryQuery>({
			query: q => `history?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString()}`,
			providesTags: ['history'],
		}),
		getHistoryFacets: builder.query<{ models: string[]; people: { _id: string; name: string }[] }, void>({
			query: () => 'history/facets',
			providesTags: ['history'],
		}),
		updatePublicApi: builder.mutation<{ publicApi: PublicApi }, { id: string } & PublicApi>({
			query: ({ id, ...body }) => ({ url: `builder/models/${id}/public-api`, method: 'PUT', body }),
			invalidatesTags: ['builder', 'tenant-webhooks'],
		}),

		/* ---------------------------------------- site widgets (docs/widgets) */
		getWidgets: builder.query<WidgetsView, void>({
			// The Sign-up form is only offered to a panel that has Marketing.
			query: () => 'widgets?with=marketing',
			providesTags: ['tenant-widgets'],
		}),
		saveWidgets: builder.mutation<WidgetsView, WidgetsPatch>({
			query: body => ({ url: 'widgets?with=marketing', method: 'PUT', body }),
			invalidatesTags: ['tenant-widgets'],
		}),
		getWidgetsShop: builder.query<ShopView, void>({
			query: () => 'widgets/shop',
			providesTags: ['tenant-widgets'],
		}),
		saveWidgetsShop: builder.mutation<ShopView, { shop: ShopMapping | null }>({
			query: body => ({ url: 'widgets/shop', method: 'PUT', body }),
			invalidatesTags: ['tenant-widgets'],
		}),
		getWidgetsAuth: builder.query<AuthView, void>({
			query: () => 'widgets/auth',
			providesTags: ['tenant-widgets'],
		}),
		saveWidgetsAuth: builder.mutation<AuthView, { auth: AuthMapping | null }>({
			query: body => ({ url: 'widgets/auth', method: 'PUT', body }),
			invalidatesTags: ['tenant-widgets'],
		}),

		/* ------------------------------------- site payments (docs/widgets W-06) */
		getSitePaymentSettings: builder.query<SitePaymentSettings, void>({
			query: () => 'payments/settings',
			providesTags: ['tenant-payments'],
		}),
		saveSitePaymentSettings: builder.mutation<SitePaymentSettings, SitePaymentSettingsInput>({
			query: body => ({ url: 'payments/settings', method: 'PUT', body }),
			invalidatesTags: ['tenant-payments'],
		}),
		checkSitePaymentKeys: builder.mutation<{ ok: boolean; mode: string; provider: string }, { provider: 'stripe' | 'sslcommerz' | 'bkash' } | void>({
			query: body => ({ url: 'payments/settings/check', method: 'POST', body: body || {} }),
		}),
		getSitePayments: builder.query<{ doc: SitePayment[] }, void>({
			query: () => 'payments',
			providesTags: ['tenant-payments'],
		}),

		/* ------------------------ the organization's email (docs/messaging M-02) */
		getOrgMail: builder.query<MailView, void>({
			query: () => 'org/mail',
			providesTags: ['tenant-mail'],
		}),
		saveOrgMail: builder.mutation<{ settings: MailSettings }, MailSettingsInput>({
			query: body => ({ url: 'org/mail', method: 'PUT', body }),
			invalidatesTags: ['tenant-mail'],
		}),
		testOrgMail: builder.mutation<{ message: string; settings: MailSettings }, { to?: string }>({
			query: body => ({ url: 'org/mail/test', method: 'POST', body }),
			invalidatesTags: ['tenant-mail'],
		}),
		removeOrgMail: builder.mutation<{ message: string }, void>({
			query: () => ({ url: 'org/mail', method: 'DELETE' }),
			invalidatesTags: ['tenant-mail'],
		}),

		/* ------------------------ a project's email accounts (docs/messaging M-14) */
		getMailAccounts: builder.query<MailAccountsView, void>({
			query: () => 'mail-accounts',
			providesTags: ['tenant-mail-accounts'],
		}),
		/** Connects and signs in, sending nothing; a refusal comes back as `ok: false`. `id` reuses a saved account's password. */
		testMailAccount: builder.mutation<{ ok: boolean; message: string }, MailAccountInput & { id?: string }>({
			query: body => ({ url: 'mail-accounts/test', method: 'POST', body }),
		}),
		addMailAccount: builder.mutation<{ doc: MailAccount[] }, MailAccountInput>({
			query: body => ({ url: 'mail-accounts', method: 'POST', body }),
			invalidatesTags: ['tenant-mail-accounts', 'history', 'marketing' as any],
		}),
		updateMailAccount: builder.mutation<{ doc: MailAccount[] }, MailAccountInput & { id: string }>({
			query: ({ id, ...body }) => ({ url: `mail-accounts/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-mail-accounts', 'history', 'marketing' as any],
		}),
		getMailDomain: builder.query<MailDomain, string>({ query: id => `mail-accounts/${id}/domain`, keepUnusedDataFor: 0 }),
		setDefaultMailAccount: builder.mutation<{ doc: MailAccount[] }, string>({
			query: id => ({ url: `mail-accounts/${id}/default`, method: 'POST' }),
			invalidatesTags: ['tenant-mail-accounts', 'history'],
		}),
		sendMailAccountTest: builder.mutation<{ message: string; doc: MailAccount[] }, { id: string; to?: string }>({
			query: ({ id, ...body }) => ({ url: `mail-accounts/${id}/send-test`, method: 'POST', body }),
			invalidatesTags: ['tenant-mail-accounts'],
		}),
		removeMailAccount: builder.mutation<{ doc: MailAccount[] }, string>({
			query: id => ({ url: `mail-accounts/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-mail-accounts', 'history', 'marketing' as any],
		}),
		/* ------------------------ the project's AI chatbot (backend docs/chatbot) */
		getChatbot: builder.query<ChatbotView, void>({
			query: () => 'chatbot',
			providesTags: ['tenant-chatbot'],
		}),
		saveChatbot: builder.mutation<{ settings: ChatbotSettings; models: ChatbotView['models']; built: string[] }, ChatbotInput>({
			query: body => ({ url: 'chatbot', method: 'PUT', body }),
			invalidatesTags: ['tenant-chatbot', 'tenant-chatbot-knowledge', 'history', '/sidebar/crm/server', 'sidebaritems', 'sidebarcategories'],
		}),
		/* ------------------------ the voice agent (backend docs/voice) */
		saveChatbotVoice: builder.mutation<{ voice: ChatbotVoice }, ChatbotVoiceInput>({
			query: body => ({ url: 'chatbot/voice', method: 'PUT', body }),
			invalidatesTags: ['tenant-chatbot', 'history'],
		}),
		saveVoiceKey: builder.mutation<{ voice: ChatbotVoice }, { provider: VoiceProvider; key: string; region?: string }>({
			query: ({ provider, ...body }) => ({ url: `chatbot/voice/keys/${provider}`, method: 'POST', body }),
			invalidatesTags: ['tenant-chatbot', 'history'],
		}),
		removeVoiceKey: builder.mutation<{ voice: ChatbotVoice }, VoiceProvider>({
			query: provider => ({ url: `chatbot/voice/keys/${provider}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-chatbot', 'history'],
		}),
		getVoiceChoices: builder.query<{ doc: VoiceChoice[] }, { provider: VoiceProvider; language?: string }>({
			query: ({ provider, language }) => `chatbot/voice/voices/${provider}${language ? `?language=${encodeURIComponent(language)}` : ''}`,
		}),
		/** A sample of the picked voice: the audio comes back as an object URL to play. */
		previewVoice: builder.mutation<string, { text?: string }>({
			query: body => ({
				url: 'chatbot/voice/preview',
				method: 'POST',
				body,
				responseHandler: async (r: Response) => (r.ok ? window.URL.createObjectURL(await r.blob()) : r.json().catch(() => ({ message: 'No sample — try again.' }))),
			}),
		}),
		/** A recording (16 kHz mono WAV) turned into text with the Hearing provider. */
		hearVoice: builder.mutation<{ text: string }, Blob>({
			query: body => ({ url: 'chatbot/voice/hear', method: 'POST', body, headers: { 'content-type': 'audio/wav' } }),
		}),
		saveChatbotSocial: builder.mutation<{ social: ChatbotSocial; subscribed: { ok: boolean; error?: string } | null }, ChatbotSocialInput>({
			query: body => ({ url: 'chatbot/meta', method: 'PUT', body }),
			invalidatesTags: ['tenant-chatbot', 'history'],
		}),
		newChatbotVerifyToken: builder.mutation<{ social: ChatbotSocial }, void>({
			query: () => ({ url: 'chatbot/meta/verify-token', method: 'POST' }),
			invalidatesTags: ['tenant-chatbot'],
		}),
		/* ------------------------ WhatsApp (backend docs/social-connect/WHATSAPP.md) */
		saveChatbotWhatsApp: builder.mutation<{ whatsapp: ChatbotWhatsApp; subscribed: { ok: boolean; error?: string } | null }, ChatbotWhatsAppInput>({
			query: body => ({ url: 'chatbot/whatsapp', method: 'PUT', body }),
			invalidatesTags: ['tenant-chatbot', 'history'],
		}),
		newWaVerifyToken: builder.mutation<{ whatsapp: ChatbotWhatsApp }, void>({
			query: () => ({ url: 'chatbot/whatsapp/verify-token', method: 'POST' }),
			invalidatesTags: ['tenant-chatbot'],
		}),
		getWaConnect: builder.query<{ ready: boolean; appId: string; configId: string; graphVersion: string }, void>({
			query: () => 'chatbot/whatsapp/connect',
		}),
		waSignup: builder.mutation<WaPending, { code: string; wabaId?: string; phoneNumberId?: string }>({
			query: body => ({ url: 'chatbot/whatsapp/signup', method: 'POST', body }),
		}),
		getWaPending: builder.query<WaPending, string>({
			query: id => `chatbot/whatsapp/pending/${encodeURIComponent(id)}`,
			providesTags: ['tenant-wa-numbers'],
		}),
		getWaNumbers: builder.query<{ numbers: WaNumber[]; ready: boolean }, void>({
			query: () => 'chatbot/whatsapp/numbers',
			providesTags: ['tenant-wa-numbers'],
		}),
		connectWaNumber: builder.mutation<{ connected: WaNumber; moved: boolean; numbers: WaNumber[] }, { pending: string; phoneNumberId: string; pin: string; move?: boolean }>({
			query: body => ({ url: 'chatbot/whatsapp/numbers', method: 'POST', body }),
			invalidatesTags: ['tenant-wa-numbers', 'history'],
		}),
		updateWaNumber: builder.mutation<{ number: WaNumber }, { id: string; on: boolean }>({
			query: ({ id, ...body }) => ({ url: `chatbot/whatsapp/numbers/${id}`, method: 'PATCH', body }),
			invalidatesTags: ['tenant-wa-numbers'],
		}),
		getWaNumberChats: builder.query<SocialChats, string>({
			query: id => `chatbot/whatsapp/numbers/${id}/chats`,
		}),
		disconnectWaNumber: builder.mutation<{ unsubscribed: boolean; deletedChats?: number; numbers: WaNumber[] }, { id: string; deleteChats?: boolean }>({
			query: ({ id, deleteChats }) => ({ url: `chatbot/whatsapp/numbers/${id}`, method: 'DELETE', params: deleteChats ? { chats: 'delete' } : undefined }),
			invalidatesTags: (_r, _e, { deleteChats }) => ['tenant-wa-numbers', 'history', ...(deleteChats ? routeTags('chat-conversations', 'chat-messages') : [])],
		}),
		/* ------------------------ Mint's own Meta app: Connect Facebook (backend docs/social-connect) */
		getSocialPages: builder.query<{ pages: SocialPage[]; ready: boolean }, void>({
			query: () => 'chatbot/meta/pages',
			providesTags: ['tenant-social-pages'],
		}),
		getSocialConnectUrl: builder.mutation<{ url: string }, void>({
			query: () => ({ url: 'chatbot/meta/connect-url', method: 'GET' }),
		}),
		getSocialPending: builder.query<SocialPending, string>({
			query: id => `chatbot/meta/pending/${encodeURIComponent(id)}`,
			providesTags: ['tenant-social-pages'],
		}),
		connectSocialPages: builder.mutation<
			{ connected: SocialPage[]; failed: { pageId: string; name: string; error: string }[]; moved: { pageId: string; from: string }[]; pages: SocialPage[] },
			{ pending: string; pages: string[]; move?: boolean }
		>({
			query: body => ({ url: 'chatbot/meta/pages', method: 'POST', body }),
			invalidatesTags: ['tenant-social-pages', 'history'],
		}),
		updateSocialPage: builder.mutation<{ page: SocialPage }, { pageId: string; messenger?: boolean; instagram?: boolean }>({
			query: ({ pageId, ...body }) => ({ url: `chatbot/meta/pages/${pageId}`, method: 'PATCH', body }),
			invalidatesTags: ['tenant-social-pages'],
		}),
		getSocialPageChats: builder.query<SocialChats, string>({
			query: pageId => `chatbot/meta/pages/${pageId}/chats`,
		}),
		disconnectSocialPage: builder.mutation<{ pageId: string; unsubscribed: boolean; deletedChats?: number; pages: SocialPage[] }, { pageId: string; deleteChats?: boolean }>({
			query: ({ pageId, deleteChats }) => ({ url: `chatbot/meta/pages/${pageId}`, method: 'DELETE', params: deleteChats ? { chats: 'delete' } : undefined }),
			invalidatesTags: (_r, _e, { deleteChats }) => ['tenant-social-pages', 'history', ...(deleteChats ? routeTags('chat-conversations', 'chat-messages') : [])],
		}),
		getChatbotSources: builder.query<{ doc: ChatbotSourceModel[] }, void>({
			query: () => 'chatbot/sources',
		}),
		getChatbotSourceRecords: builder.query<{ doc: { _id: string; label: string }[] }, { route: string; search?: string; ids?: string[] }>({
			query: ({ route, search = '', ids = [] }) => ({
				url: `chatbot/sources/${encodeURIComponent(route)}/records`,
				params: { search, ...(ids.length ? { ids: ids.join(',') } : {}) },
			}),
		}),
		getChatbotKnowledge: builder.query<ChatbotKnowledge, void>({
			query: () => 'chatbot/knowledge',
			providesTags: ['tenant-chatbot-knowledge'],
		}),
		uploadChatbotDocument: builder.mutation<{ article: { _id: string; title: string }; chars: number; trimmed: boolean }, FormData>({
			query: body => ({ url: 'chatbot/documents', method: 'POST', body }),
			invalidatesTags: ['tenant-chatbot', 'tenant-chatbot-knowledge'],
		}),
		tryChatbot: builder.mutation<ChatbotTryReply, { messages: { role: 'user' | 'assistant'; text: string }[]; draft?: ChatbotInput }>({
			query: body => ({ url: 'chatbot/try', method: 'POST', body }),
		}),
		/* the chat Worker in the owner's Cloudflare account (docs/chatbot CB-13) */
		getChatCloudflare: builder.query<{ tokenUrl: string; domains: string[]; cloudflare: ChatCloudflare | null }, void>({
			query: () => 'chatbot/cloudflare',
			providesTags: ['tenant-chatbot-cloudflare'],
		}),
		previewChatCloudflare: builder.mutation<ChatCloudflarePreview, { token: string; address?: string }>({
			query: body => ({ url: 'chatbot/cloudflare/preview', method: 'POST', body }),
		}),
		connectChatCloudflare: builder.mutation<{ cloudflare: ChatCloudflare; check: ChatCloudflare['lastCheck'] }, { token: string; address?: string; replace?: boolean }>({
			query: body => ({ url: 'chatbot/cloudflare/connect', method: 'POST', body }),
			invalidatesTags: ['tenant-chatbot-cloudflare', 'history'],
		}),
		updateChatCloudflare: builder.mutation<{ cloudflare: ChatCloudflare }, void>({
			query: () => ({ url: 'chatbot/cloudflare/update', method: 'POST' }),
			invalidatesTags: ['tenant-chatbot-cloudflare', 'history'],
		}),
		checkChatCloudflare: builder.mutation<{ cloudflare: ChatCloudflare; check: ChatCloudflare['lastCheck'] }, void>({
			query: () => ({ url: 'chatbot/cloudflare/check', method: 'POST' }),
			invalidatesTags: ['tenant-chatbot-cloudflare'],
		}),
		removeChatCloudflare: builder.mutation<{ removed: boolean; note: string }, void>({
			query: () => ({ url: 'chatbot/cloudflare/remove', method: 'POST' }),
			invalidatesTags: ['tenant-chatbot-cloudflare', 'history'],
		}),
		/* ------------------ a store's commerce panel logins (docs/commerce-panel CP-03) */
		getPanelAdmins: builder.query<{ doc: PanelAdmin[]; totalDocs: number; roles?: { _id: string; name: string }[]; demo?: DemoLogin | null }, void>({
			query: () => 'panel-admins',
			providesTags: ['tenant-panel-admins'],
		}),
		addPanelAdmin: builder.mutation<PanelAdmin, { name: string; username: string; email?: string; password: string; phone?: string; role?: string | null; superAdmin?: boolean }>({
			query: body => ({ url: 'panel-admins', method: 'POST', body }),
			invalidatesTags: ['tenant-panel-admins', 'history'],
		}),
		updatePanelAdmin: builder.mutation<PanelAdmin, { id: string; name?: string; username?: string; email?: string; phone?: string; isActive?: boolean; password?: string; role?: string | null; superAdmin?: boolean }>({
			query: ({ id, ...body }) => ({ url: `panel-admins/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-panel-admins', 'history'],
		}),
		removePanelAdmin: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `panel-admins/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-panel-admins', 'history'],
		}),
		/** The project's one demo login (tenant managers only). */
		addDemoLogin: builder.mutation<{ demo: DemoLogin }, { role?: string | null; superAdmin?: boolean }>({
			query: body => ({ url: 'panel-admins/demo', method: 'POST', body }),
			invalidatesTags: ['tenant-panel-admins', 'history'],
		}),
		/** A new demo link: the old one stops and its demos are signed out. */
		newDemoLink: builder.mutation<{ demo: DemoLogin }, void>({
			query: () => ({ url: 'panel-admins/demo/new-link', method: 'POST' }),
			invalidatesTags: ['tenant-panel-admins', 'history'],
		}),
		/** The panel apps' theme for this project (default, or with `locked` the only one). */
		getPanelTheme: builder.query<PanelThemeView, void>({
			query: () => 'panel-admins/theme',
			providesTags: ['tenant-panel-theme'],
		}),
		setPanelTheme: builder.mutation<PanelThemeView, { theme?: string | null; locked?: boolean }>({
			query: body => ({ url: 'panel-admins/theme', method: 'PUT', body }),
			invalidatesTags: ['tenant-panel-theme', 'history'],
		}),
		/* ------------------ panel users' roles (docs/panel-users PU-01) */
		getPanelRoles: builder.query<PanelRolesView, void>({
			query: () => 'panel-roles',
			providesTags: ['tenant-panel-roles'],
		}),
		addPanelRole: builder.mutation<PanelRole, { name: string; description?: string; permissions: string[] }>({
			query: body => ({ url: 'panel-roles', method: 'POST', body }),
			invalidatesTags: ['tenant-panel-roles', 'tenant-panel-admins', 'history'],
		}),
		updatePanelRole: builder.mutation<PanelRole, { id: string; name: string; description?: string; permissions: string[] }>({
			query: ({ id, ...body }) => ({ url: `panel-roles/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-panel-roles', 'tenant-panel-admins', 'history'],
		}),
		removePanelRole: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `panel-roles/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-panel-roles', 'history'],
		}),
		/* ------------------ reports (docs/panel-users RP-02/03) */
		getSavedReports: builder.query<{ doc: SavedReport[]; totalDocs: number; canBuild: boolean }, void>({
			query: () => 'saved-reports',
			providesTags: ['tenant-reports'],
		}),
		getSavedReport: builder.query<SavedReport, string>({
			query: id => `saved-reports/${id}`,
			providesTags: ['tenant-reports'],
		}),
		getReportModels: builder.query<{ doc: ReportModel[] }, void>({
			query: () => 'saved-reports/models',
		}),
		previewSavedReport: builder.mutation<ReportRun, ReportInput & Omit<ReportDates, 'filters'>>({
			query: body => ({ url: 'saved-reports/preview', method: 'POST', body }),
		}),
		addSavedReport: builder.mutation<SavedReport, ReportInput>({
			query: body => ({ url: 'saved-reports', method: 'POST', body }),
			invalidatesTags: ['tenant-reports', 'history'],
		}),
		updateSavedReport: builder.mutation<SavedReport, ReportInput & { id: string }>({
			query: ({ id, ...body }) => ({ url: `saved-reports/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-reports', 'history'],
		}),
		removeSavedReport: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `saved-reports/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-reports', 'history'],
		}),
		runSavedReport: builder.mutation<ReportRun, ReportDates & { id: string }>({
			query: ({ id, ...body }) => ({ url: `saved-reports/${id}/run`, method: 'POST', body }),
		}),
		exportSavedReport: builder.mutation<{ ok: true }, ReportDates & { id: string; format: ReportFormat }>({
			query: ({ id, ...body }) => ({ url: `saved-reports/${id}/export`, method: 'POST', body, responseHandler: (r: Response) => saveBlob(r, `report.${body.format}`) }),
		}),
		getMailDesigns: builder.query<MailDesignsView, void>({
			query: () => 'mail-designs',
			providesTags: ['tenant-mail-designs'],
		}),
		previewMailDesign: builder.mutation<{ html: string }, Partial<MailDesignInput>>({
			query: design => ({ url: 'mail-designs/preview', method: 'POST', body: { design } }),
		}),
		addMailDesign: builder.mutation<{ _id: string; doc: MailDesign[] }, MailDesignInput>({
			query: body => ({ url: 'mail-designs', method: 'POST', body }),
			invalidatesTags: ['tenant-mail-designs', 'history'],
		}),
		updateMailDesign: builder.mutation<{ _id: string; doc: MailDesign[] }, MailDesignInput & { id: string }>({
			query: ({ id, ...body }) => ({ url: `mail-designs/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-mail-designs', 'history'],
		}),
		setDefaultMailDesign: builder.mutation<{ doc: MailDesign[] }, string>({
			query: id => ({ url: `mail-designs/${id}/default`, method: 'POST' }),
			invalidatesTags: ['tenant-mail-designs', 'history'],
		}),
		sendMailDesignTest: builder.mutation<{ message: string }, { id: string; to?: string }>({
			query: ({ id, ...body }) => ({ url: `mail-designs/${id}/send-test`, method: 'POST', body }),
			invalidatesTags: ['tenant-mail-accounts'],
		}),
		removeMailDesign: builder.mutation<{ doc: MailDesign[] }, string>({
			query: id => ({ url: `mail-designs/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-mail-designs', 'history'],
		}),

		/* ------------------------- start from a template (docs/templates T-14) */
		getProjectTemplates: builder.query<{ doc: ProjectTemplateCard[] }, void>({
			query: () => 'templates',
		}),
		applyProjectTemplate: builder.mutation<{ status: 'building'; key: string; name: string }, { key: string; answers: Record<string, string>; sampleData: boolean }>({
			query: ({ key, ...body }) => ({ url: `templates/${key}/apply`, method: 'POST', body }),
		}),
		getTemplateApplying: builder.query<TemplateApplying, void>({
			query: () => 'templates/applying',
		}),
		/** New project's gallery, before there's a project: the organization-level route, so the full address (a bare path would go to the current project). */
		getNewProjectTemplates: builder.query<{ doc: ProjectTemplateCard[] }, ProjectType>({
			query: type => `${BACKEND}/templates?type=${type}`,
		}),

		/* ---------------------------- webhooks and the API overview (T-09) */
		getWebhooks: builder.query<{ doc: Webhook[]; models: { route: string; title: string; drafts?: boolean }[]; events: WebhookEvent[] }, void>({
			query: () => 'webhooks',
			providesTags: ['tenant-webhooks'],
		}),
		createWebhook: builder.mutation<{ doc: Webhook; secret: string }, WebhookInput>({
			query: body => ({ url: 'webhooks', method: 'POST', body }),
			invalidatesTags: ['tenant-webhooks', 'history'],
		}),
		updateWebhook: builder.mutation<Webhook, { id: string } & WebhookInput>({
			query: ({ id, ...body }) => ({ url: `webhooks/${id}`, method: 'PUT', body }),
			invalidatesTags: ['tenant-webhooks', 'history'],
		}),
		deleteWebhook: builder.mutation<{ message: string }, string>({
			query: id => ({ url: `webhooks/${id}`, method: 'DELETE' }),
			invalidatesTags: ['tenant-webhooks', 'history'],
		}),
		replaceWebhookSecret: builder.mutation<{ secret: string }, string>({
			query: id => ({ url: `webhooks/${id}/secret`, method: 'POST' }),
			invalidatesTags: ['history'],
		}),
		testWebhook: builder.mutation<WebhookDelivery, string>({
			query: id => ({ url: `webhooks/${id}/test`, method: 'POST' }),
			invalidatesTags: ['tenant-webhooks'],
		}),
		getWebhookDeliveries: builder.query<{ doc: WebhookDelivery[] }, string>({
			query: id => `webhooks/${id}/deliveries`,
			providesTags: ['tenant-webhooks'],
		}),
		getApiOverview: builder.query<ApiOverview, void>({
			query: () => 'api-overview',
			providesTags: ['tenant-webhooks', 'builder'],
		}),
	}),
});

export const {
	useGetChatbotQuery,
	useGetSocialPagesQuery,
	useGetSocialConnectUrlMutation,
	useGetSocialPendingQuery,
	useConnectSocialPagesMutation,
	useUpdateSocialPageMutation,
	useDisconnectSocialPageMutation,
	useGetSocialPageChatsQuery,
	useSaveChatbotMutation,
	useSaveChatbotVoiceMutation,
	useSaveVoiceKeyMutation,
	useRemoveVoiceKeyMutation,
	useGetVoiceChoicesQuery,
	usePreviewVoiceMutation,
	useHearVoiceMutation,
	useGetChatbotSourcesQuery,
	useGetChatbotSourceRecordsQuery,
	useGetChatbotKnowledgeQuery,
	useUploadChatbotDocumentMutation,
	useTryChatbotMutation,
	useGetChatCloudflareQuery,
	usePreviewChatCloudflareMutation,
	useConnectChatCloudflareMutation,
	useUpdateChatCloudflareMutation,
	useCheckChatCloudflareMutation,
	useRemoveChatCloudflareMutation,
	useSaveChatbotSocialMutation,
	useNewChatbotVerifyTokenMutation,
	useSaveChatbotWhatsAppMutation,
	useNewWaVerifyTokenMutation,
	useGetWaConnectQuery,
	useWaSignupMutation,
	useGetWaPendingQuery,
	useGetWaNumbersQuery,
	useConnectWaNumberMutation,
	useUpdateWaNumberMutation,
	useDisconnectWaNumberMutation,
	useGetWaNumberChatsQuery,
	useTenantRegisterMutation,
	useGetOrganizationQuery,
	useUpdateOrganizationMutation,
	useGetMyOrganizationsQuery,
	useCreateOrganizationMutation,
	useGetWidgetsQuery,
	useSaveWidgetsMutation,
	useGetWidgetsShopQuery,
	useGetOrgMailQuery,
	useGetSitePaymentSettingsQuery,
	useSaveSitePaymentSettingsMutation,
	useCheckSitePaymentKeysMutation,
	useGetSitePaymentsQuery,
	useSaveOrgMailMutation,
	useTestOrgMailMutation,
	useRemoveOrgMailMutation,
	useGetMailAccountsQuery,
	useTestMailAccountMutation,
	useAddMailAccountMutation,
	useUpdateMailAccountMutation,
	useGetMailDomainQuery,
	useSetDefaultMailAccountMutation,
	useSendMailAccountTestMutation,
	useRemoveMailAccountMutation,
	useGetPanelAdminsQuery,
	useAddPanelAdminMutation,
	useUpdatePanelAdminMutation,
	useRemovePanelAdminMutation,
	useAddDemoLoginMutation,
	useNewDemoLinkMutation,
	useGetPanelThemeQuery,
	useSetPanelThemeMutation,
	useGetPanelRolesQuery,
	useAddPanelRoleMutation,
	useUpdatePanelRoleMutation,
	useRemovePanelRoleMutation,
	useGetSavedReportsQuery,
	useGetSavedReportQuery,
	useGetReportModelsQuery,
	usePreviewSavedReportMutation,
	useAddSavedReportMutation,
	useUpdateSavedReportMutation,
	useRemoveSavedReportMutation,
	useRunSavedReportMutation,
	useExportSavedReportMutation,
	useGetMailDesignsQuery,
	usePreviewMailDesignMutation,
	useAddMailDesignMutation,
	useUpdateMailDesignMutation,
	useSetDefaultMailDesignMutation,
	useSendMailDesignTestMutation,
	useRemoveMailDesignMutation,
	useSaveWidgetsShopMutation,
	useGetWidgetsAuthQuery,
	useSaveWidgetsAuthMutation,
	useGetProjectTemplatesQuery,
	useGetNewProjectTemplatesQuery,
	useApplyProjectTemplateMutation,
	useGetTemplateApplyingQuery,
	useSwitchOrganizationMutation,
	useTransferOwnershipMutation,
	useGetMembersQuery,
	useUpdateMemberMutation,
	useRemoveMemberMutation,
	useGetOrgRolesQuery,
	useGetOrgPermissionsQuery,
	useCreateOrgRoleMutation,
	useUpdateOrgRoleMutation,
	useDeleteOrgRoleMutation,
	useGetInvitationsQuery,
	useInviteMemberMutation,
	useResendInvitationMutation,
	useCancelInvitationMutation,
	useGetTenantInvitationQuery,
	useAcceptTenantInvitationMutation,
	useGetMyInvitationsQuery,
	useAcceptMyInvitationMutation,
	useDeclineMyInvitationMutation,
	useGetMyInvitationQuery,
	useGetProjectPeopleQuery,
	useGetRecordCommentsQuery,
	useGetAutomationsQuery,
	useGetAutomationQuery,
	useGetAutomationRunsQuery,
	useCreateAutomationMutation,
	useUpdateAutomationMutation,
	useToggleAutomationMutation,
	useTestAutomationMutation,
	useGetSentEmailQuery,
	useResendEmailMutation,
	useDeleteAutomationMutation,
	useGetMentionableQuery,
	useAddRecordCommentMutation,
	useUpdateRecordCommentMutation,
	useDeleteRecordCommentMutation,
	useInviteToProjectMutation,
	useResendProjectInvitationMutation,
	useCancelProjectInvitationMutation,
	useSetProjectRoleMutation,
	useCreateProjectRoleMutation,
	useUpdateProjectRoleMutation,
	useDeleteProjectRoleMutation,
	useRemoveFromProjectMutation,
	useSendEmailCodeMutation,
	useVerifyEmailMutation,
	useGetProjectsQuery,
	useGetTenantProjectQuery,
	useCreateProjectMutation,
	useLazyCheckProjectAddressQuery,
	useUpdateProjectMutation,
	useChangeProjectAddressMutation,
	usePinProjectMutation,
	useDeleteProjectMutation,
	useGetAnalyticsSummaryQuery,
	useGetAnalyticsSeriesQuery,
	useGetAnalyticsTopQuery,
	useGetAnalyticsVisitorsQuery,
	useGetAnalyticsVisitorQuery,
	useGetAnalyticsLiveQuery,
	useGetAnalyticsHostsQuery,
	useGetAnalyticsBotsQuery,
	useGetAnalyticsBotHitsQuery,
	useUpdatePublicApiMutation,
	useGetSiteConfigQuery,
	useUpdateSiteConfigMutation,
	useCheckSiteMutation,
	useTestSiteConnectionMutation,
	usePreviewRobotsMutation,
	useCheckLinkPreviewMutation,
	useGetSeoPageWordsQuery,
	useGetSeoHealthQuery,
	useGetSiteOverviewQuery,
	useGetProjectHistoryQuery,
	useGetHistoryFacetsQuery,
	useGetWebhooksQuery,
	useCreateWebhookMutation,
	useUpdateWebhookMutation,
	useDeleteWebhookMutation,
	useReplaceWebhookSecretMutation,
	useTestWebhookMutation,
	useGetWebhookDeliveriesQuery,
	useGetApiOverviewQuery,
} = tenantApi;
