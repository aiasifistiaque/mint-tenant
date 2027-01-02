import { SIDEBAR_TAGS } from './commerceApi';
import mainApi from './mainApi';
import { saveFile } from './bulkApi';
import type { MailDomain } from './tenantApi';
import type { Brand as EmailBrand, EmailDoc, Product as EmailProduct, Row as EmailRow } from '@/app/marketing/_email/types';

/**
 * SMS and email marketing (backend docs/marketing/EMAIL_SMS.md): the widget's set-up, contacts, groups, campaigns, saved
 * messages and emails, the dashboard and the calendar. Backend: routes-tenant/marketing.router.ts at /p/:project/marketing.
 */

const TAGS = ['marketing', 'marketing-contacts', 'marketing-groups', 'marketing-campaigns', 'marketing-templates', 'marketing-sources', 'marketing-emails', 'marketing-brand', 'marketing-sections'] as const;

/* ----------------------------------------------------------- set-up */

export type MarketingGateway = {
	id: string;
	name: string;
	/** Countries it sends to; '*' = everywhere without a gateway of its own. */
	countries: string[];
	ready: boolean;
	summary: string;
	needs: string;
	price: { from: number; to: number; currency: string; note: string };
	links: { signUp: string; help?: string };
	fields: { key: string; label: string; secret: boolean; helper: string; placeholder?: string }[];
	/** Its section in the guide. */
	guide: string;
	/** It says whether each SMS arrived. */
	reports: boolean;
};

export type MarketingBalance = { amount: number | null; error: string; at?: string; currency?: string };
export type SmsBalance = MarketingBalance & { gateway: string; name: string };

/** What goes in a field of an SMS company filled in by hand (backend gateways/own.ts). */
export type OwnSmsRole = 'to' | 'text' | 'sender' | 'key' | 'fixed' | 'letters' | 'id';
/** `set`: a key is saved, and never shown. `other`: for a message in other letters. `raw`: in JSON, without quotes. */
export type OwnSmsPart = { id: string; in: 'query' | 'body' | 'header'; name: string; role: OwnSmsRole; value: string; other?: string; raw?: boolean; set?: boolean };
export type OwnSms = { name: string; method: 'GET' | 'POST'; url: string; body: 'form' | 'json'; numbers: 'plus' | 'plain' | 'local' | 'bare'; parts: OwnSmsPart[]; /** What its yes looks like, in words. */ yes: string };

/** An account SMS go through. The sender, keys, test and balance only for those who may write or set up. */
export type SmsAccount = {
	gateway: string;
	name: string;
	countries: string[];
	tested: boolean;
	currency: string;
	reports: boolean;
	sender?: { kind: 'number' | 'name' | 'service'; show: string } | null;
	keys?: Record<string, { set: boolean; value?: string }>;
	/** An own one's answer, and whether we still have to hear if the SMS arrived: `marks` can show that it did. */
	test?: { ok: boolean; message: string; at: string; to: string; status?: number; answer?: string; asking?: boolean; marks?: string[] } | null;
	/** Filled in by the owner; only for those who set it up. */
	own?: OwnSms;
	balance?: MarketingBalance | null;
	/** Whether people's answers (STOP) come to Mint; null where they can't answer. */
	replies?: { state: 'on' | 'taken' | 'off'; message: string; url: string } | null;
};

/** How people stop: a link in the SMS, answering STOP, or no line at all. */
export type SmsStop = 'link' | 'reply' | 'none';
/** A country it sends to, and the gateway that does it. `hours`: when SMS may arrive there, if it's limited. */
export type SmsCountry = { code: string; name: string; gateway: string; price: number; currency: string; stop: SmsStop; links: boolean; saysWho: boolean; hours: string };
/** What a country asks for, read before it's added. */
export type SmsCountryRules = { code: string; name: string; hours: string; before: string[]; dear: string; page: string };

export type MailLimits = { perHour: number; perDay: number; own: boolean; usual: { perHour: number; perDay: number } };
/** One of the project's email accounts, as set-up offers it. */
export type MarketingMailChoice = { _id: string; name: string; email: string; fromName: string; provider: string; bulk: boolean; isDefault: boolean; limits: MailLimits };
/** The one campaigns go out through; only the name, address and `tested` for those who can't write. */
export type MarketingMail = { name: string; email: string; fromName: string; tested: boolean } & Partial<Omit<MarketingMailChoice, 'name' | 'email' | 'fromName'>> & { account?: string; test?: { ok: boolean; message: string; at: string; to: string } | null };

export type MarketingRules = { from: number; to: number; skipRecent: boolean; monthlyLimit: number; stopWord: string };
export type MarketingDetail = { key: string; label: string };

export type MarketingView = {
	status: 'none' | 'setup' | 'on' | 'off';
	can: { view: boolean; write: boolean; send: boolean; setup: boolean };
	channels: { sms: boolean; email: boolean };
	business: { name: string; address: string; timeZone: string; country: string };
	rules: MarketingRules;
	details: MarketingDetail[];
	country: { code: string; name: string; dialCode: string };
	gateways: MarketingGateway[];
	/** How many SMS companies can still be filled in by hand. */
	ownGateways?: { most: number; left: number };
	smsAccounts: SmsAccount[];
	sending: SmsCountry[];
	mail: MarketingMail | null;
	/** For those who set it up. */
	mailAccounts?: MarketingMailChoice[];
	mayConnect?: boolean;
	linkBase: string;
	contacts: number;
	turnedOnAt: string | null;
	problems: { step: 'sms' | 'email' | 'business'; text: string }[];
};

/* --------------------------------------------------------- contacts */

export type Consent = { can: 'yes' | 'off' | 'none'; at: string | null; how: string };
/** An address that doesn't exist gets no more email until it's changed. */
export type MailConsent = Omit<Consent, 'can'> & { can: Consent['can'] | 'bounced' };

export type MarketingContact = {
	_id: string;
	name: string;
	phone: string;
	phoneText: string;
	email: string;
	country: string;
	details: Record<string, string | number>;
	groups: string[];
	sms: Consent;
	mail: MailConsent;
	/** Signed up with the website's form, and hasn't pressed the button in the email yet. */
	waiting?: boolean;
	source: { how: 'typed' | 'import' | 'page' | 'form' | 'api'; file?: string; route?: string; title?: string; record?: string };
	lastSmsAt: string | null;
	lastMailAt: string | null;
	lastOpenAt: string | null;
	lastClickAt: string | null;
	createdAt: string;
	sent?: { _id: string; channel: Channel; campaign: string; name: string; state: RecipientState; reason: string; at: string; opened: boolean; clicked: boolean; stopped: boolean }[];
};

export type ContactInput = { name?: string; phone?: string; email?: string; details?: Record<string, any>; groups?: string[]; sms?: Consent['can']; mail?: MailConsent['can']; confirmed?: boolean };

export type ImportRow = { name?: any; phone?: any; email?: any; details?: Record<string, any> };
export type ImportState = { state: 'new' | 'have' | 'again' | 'bad'; phone?: string; email?: string; why?: string; off?: boolean };

export type MarketingRule = { field: string; op: string; value?: string | number };
export type MarketingGroup = { _id: string; name: string; kind: 'hand' | 'auto'; match: 'all' | 'any'; rules: MarketingRule[]; people: number; sms: number; mail: number; updatedAt: string };

export type MarketingSource = { _id: string; route: string; title: string; fields: { name: string; phone: string; email: string }; details: { key: string; from: string }[]; group: string; agreed: boolean; lastAt: string | null; lastError: string; people: number; skipped: number };
export type SourceChoice = { route: string; title: string; guess: { name: string; phone: string; email: string }; fields: { key: string; label: string; kind: string }[] };
type Sources = { doc: MarketingSource[]; choices: SourceChoice[] };

/* -------------------------------------------------------- campaigns */

export type Channel = 'sms' | 'email';
export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'paused' | 'sent' | 'stopped';
export type RecipientState = 'pending' | 'sending' | 'sent' | 'failed' | 'unsure' | 'skipped';

export type Money = { currency: string; amount: number };

export type Campaign = {
	_id: string;
	channel: Channel;
	name: string;
	status: CampaignStatus;
	everyone: boolean;
	groups: string[];
	exclude: string[];
	text: string;
	/** Only an email has these. `rev` goes up with every change to the email, and saving needs the one it was opened with. */
	subject?: string;
	preview?: string;
	rev?: number;
	from?: { name: string; address: string } | null;
	at: string | null;
	skipRecent: boolean;
	sendAt: string | null;
	startedAt: string | null;
	finishedAt: string | null;
	reason: string;
	waiting: string | null;
	counts: { people: number; sent: number; failed: number; unsure: number; skipped: number; parts: number; opened: number; clicked: number; clicks: number; stopped: number; delivered: number; undelivered: number };
	estimate: { people: number; parts: number; cost: number; costs?: Money[]; endsAt: string } | null;
	/** What it has cost: a sum for each currency. */
	costs: Money[];
	currency: string;
	/** Whether its gateways say what arrived: for everyone, some, or nobody. */
	reports: 'all' | 'some' | 'none';
	askedBy: string;
	createdByName: string;
	scheduledBy: string;
	createdAt: string;
	updatedAt: string;
};

export type CampaignReport = Campaign & { links: { url: string; clicks: number; people: number }[]; reasons: { state: RecipientState | 'undelivered'; reason: string; people: number }[] };
/** One that's still written, with the design of its email. */
export type CampaignDraft = Campaign & { design?: EmailDoc | null };
export type CampaignInput = Partial<Pick<Campaign, 'name' | 'text' | 'everyone' | 'groups' | 'exclude' | 'skipRecent' | 'at' | 'subject' | 'preview' | 'rev'>> & { channel?: Channel; design?: EmailDoc; copyOf?: string };

export type Who = { total: number; reach: number; nophone: number; noemail: number; off: number; none: number; abroad: number; bounced: number; recent: number; /** An SMS with a web link can't go to their country. */ links: number };

export type CampaignCheck = {
	who: Who;
	/** One of the two, by what the campaign is. */
	sms?: {
		parts: number;
		most: number;
		over: number;
		accounts: { gateway: string; name: string; parts: number; cost: number; currency: string; balance: MarketingBalance; enough: boolean | null }[];
		countries: { code: string; name: string; gateway: string; people: number; parts: number; price: number; currency: string; cost: number; stop: SmsStop; opensAt: string | null }[];
	};
	mail?: { from: { name: string; address: string } | null; pace: { perHour: number; perDay: number } | null; advice: EmailCheck[]; links: number };
	when: { now: boolean; sendAt: string; moved: boolean; hours: string; endsAt: string; timeZone: string };
	typeNumber: boolean;
	problems: { step: 'who' | 'message' | 'when' | 'setup'; text: string; block?: string }[];
	notes: string[];
};

export type CampaignPerson = { _id: string; contact: string; name: string; phone?: string; email?: string; state: RecipientState; reason: string; delivery?: 'delivered' | 'undelivered'; at: string | null; opened?: boolean; clicked: boolean; stopped: boolean };
export type CalendarEntry = { _id: string; channel: Channel; name: string; status: CampaignStatus; at: string; people: number };
export type SavedMessage = { _id: string; name: string; text: string; updatedAt: string };

type Totals = { costs: Money[] } & Record<'messages' | 'parts' | 'delivered' | 'undelivered' | 'failed' | 'unsure' | 'clicked' | 'clicks' | 'stopped' | 'added' | 'tests' | 'emails' | 'mailFailed' | 'mailUnsure' | 'opened' | 'mailClicked' | 'mailClicks' | 'unsubscribed', number>;

export type MarketingDashboard = {
	days: number;
	timeZone: string;
	channels: { sms: boolean; email: boolean };
	/** People who can get an SMS, and an email. */
	reach: number;
	mailReach: number;
	contacts: number;
	now: Totals;
	before: Totals;
	series: { day: string; messages: number; clicked: number; emails: number; opened: number; mailClicked: number }[];
	balances: SmsBalance[];
	attention: { kind: string; text: string; href: string; action: string }[];
	open: Campaign[];
	last: Campaign[];
	links: { url: string; people: number; campaign: string; id: string }[];
	groups: { _id: string; name: string; sent: number; clicked: number }[];
	fresh: boolean;
};

type Page<T> = { doc: T[]; total: number; page: number; limit: number };

const clean = (o: Record<string, any>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
/** A change to what goes out: the campaign, the lists it's on, and the dashboard. */
const CAMPAIGN = ['marketing-campaigns'] as any[];
const PEOPLE = ['marketing-contacts', 'marketing-groups'] as any[];

/* ---------------------------------------------- emails (ES-12) */

/** A saved email. `rev` goes up with every save, and saving needs the one it was opened with. */
export type SavedEmail = { _id: string; name: string; subject: string; preview: string; design: EmailDoc; rev: number; updatedAt: string; updatedBy: string };
export type EmailStarter = { key: string; name: string; about: string; subject: string; preview: string; design: EmailDoc };
/** `brand`: what emails get; `own`: what was set here; `standard`: what it'd be without that. */
export type EmailBrandView = { brand: EmailBrand; own: Partial<EmailBrand>; standard: EmailBrand };
export type EmailCheck = { stop: boolean; code: string; text: string; block?: string };
export type EmailPreview = { html: string; text: string; subject: string; preview: string; for: { _id: string; name: string; email: string } | null; bytes: number; checks: EmailCheck[] };
type EmailParts = { doc: EmailDoc; subject: string; preview: string };
export type ReadySection = { key: string; group: string; name: string; row: EmailRow };
export type KeptSection = { _id: string; name: string; row: EmailRow; by: string; createdAt: string };
/** An email as it was; `design` only when one is opened. */
export type EmailVersion = { _id: string; subject: string; by: string; savedAt: string };
export type PictureChange = { crop?: { x: number; y: number; width: number; height: number }; turn?: number; flip?: boolean };

export const marketingApi = mainApi.enhanceEndpoints({ addTagTypes: [...TAGS] }).injectEndpoints({
	endpoints: builder => ({
		getMarketing: builder.query<MarketingView, void>({ query: () => 'marketing', providesTags: ['marketing'] as any }),
		saveMarketing: builder.mutation<MarketingView, { channels?: { sms?: boolean; email?: boolean }; business?: Partial<MarketingView['business']>; rules?: Partial<MarketingRules>; home?: string }>({
			query: body => ({ url: 'marketing', method: 'PUT', body }),
			invalidatesTags: ['marketing', ...CAMPAIGN],
		}),
		saveMarketingSms: builder.mutation<MarketingView, { gateway: string; countries: string[]; keys?: Record<string, string>; prices?: Record<string, number | string>; takeReplies?: boolean; own?: Omit<OwnSms, 'yes'>; currency?: string }>({
			query: body => ({ url: 'marketing/sms', method: 'PUT', body }),
			invalidatesTags: ['marketing', ...CAMPAIGN],
		}),
		removeMarketingSms: builder.mutation<MarketingView, string>({ query: gateway => ({ url: `marketing/sms/${gateway}`, method: 'DELETE' }), invalidatesTags: ['marketing', ...CAMPAIGN] as any }),
		getSmsCountry: builder.query<SmsCountryRules, string>({ query: code => `marketing/sms/country/${code}` }),
		testMarketingSms: builder.mutation<{ ok: boolean; message: string; view: MarketingView }, { to: string; gateway: string }>({
			query: body => ({ url: 'marketing/sms/test', method: 'POST', body }),
			invalidatesTags: ['marketing', ...CAMPAIGN],
		}),
		confirmMarketingSms: builder.mutation<{ ok: boolean; message: string; view: MarketingView }, { gateway: string; arrived: boolean; mark?: number; text?: string }>({
			query: body => ({ url: 'marketing/sms/confirm', method: 'POST', body }),
			invalidatesTags: ['marketing', ...CAMPAIGN],
		}),
		saveMarketingMail: builder.mutation<MarketingView, { account: string; perHour?: number | null; perDay?: number | null }>({
			query: body => ({ url: 'marketing/mail', method: 'PUT', body }),
			invalidatesTags: ['marketing', 'tenant-mail-accounts' as any, ...CAMPAIGN],
		}),
		testMarketingMail: builder.mutation<{ ok: boolean; message: string; view: MarketingView }, { to: string }>({
			query: body => ({ url: 'marketing/mail/test', method: 'POST', body }),
			invalidatesTags: ['marketing', 'tenant-mail-accounts' as any, ...CAMPAIGN],
		}),
		getMarketingMailDomain: builder.query<MailDomain, string>({ query: account => ({ url: 'marketing/mail/domain', params: { account } }), keepUnusedDataFor: 0 }),
		getMarketingBalance: builder.query<{ balances: SmsBalance[] }, void>({ query: () => 'marketing/sms/balance', keepUnusedDataFor: 0 }),
		getMarketingOpen: builder.query<{ doc: { _id: string; name: string; status: CampaignStatus; sendAt: string }[] }, void>({ query: () => 'marketing/open', keepUnusedDataFor: 0 }),
		// On, off and removed show and hide the sidebar's section.
		switchMarketing: builder.mutation<MarketingView, 'on' | 'off' | 'remove'>({
			query: to => ({ url: `marketing/${to}`, method: 'POST' }),
			invalidatesTags: ['marketing', ...CAMPAIGN, ...SIDEBAR_TAGS] as any,
		}),
		deleteMarketingData: builder.mutation<MarketingView, void>({
			query: () => ({ url: 'marketing/data', method: 'DELETE' }),
			invalidatesTags: ['marketing', ...CAMPAIGN, ...PEOPLE, 'marketing-templates', 'marketing-sources'] as any,
		}),

		getMarketingDashboard: builder.query<MarketingDashboard, number>({ query: days => ({ url: 'marketing/dashboard', params: { days } }), providesTags: [...CAMPAIGN, ...PEOPLE] }),
		getMarketingCalendar: builder.query<{ doc: CalendarEntry[] }, { from: string; to: string }>({ query: params => ({ url: 'marketing/calendar', params }), providesTags: CAMPAIGN }),

		/* contacts */
		getMarketingContacts: builder.query<Page<MarketingContact>, { search?: string; group?: string; sms?: string; mail?: string; page?: number; limit?: number }>({
			query: q => ({ url: 'marketing/contacts', params: clean(q) }),
			providesTags: ['marketing-contacts'] as any,
		}),
		getMarketingContact: builder.query<MarketingContact, string>({ query: id => `marketing/contacts/${id}`, providesTags: ['marketing-contacts'] as any }),
		saveMarketingContact: builder.mutation<MarketingContact, { id?: string; body: ContactInput }>({
			query: ({ id, body }) => ({ url: `marketing/contacts${id ? `/${id}` : ''}`, method: id ? 'PUT' : 'POST', body }),
			invalidatesTags: PEOPLE,
		}),
		// Sent in pieces, so the lists are refreshed once at the end (finishMarketingImport).
		importMarketingContacts: builder.mutation<{ results: ImportState[] }, { rows: ImportRow[]; agreed: boolean; groups: string[]; file: string; check?: boolean }>({
			query: body => ({ url: 'marketing/contacts/import', method: 'POST', body }),
		}),
		finishMarketingImport: builder.mutation<{ ok: true }, { file: string; people: number }>({
			query: body => ({ url: 'marketing/contacts/imported', method: 'POST', body }),
			invalidatesTags: ['marketing', ...PEOPLE, ...CAMPAIGN],
		}),
		addMarketingDetails: builder.mutation<{ keys: Record<string, string> }, string[]>({ query: labels => ({ url: 'marketing/details', method: 'POST', body: { labels } }), invalidatesTags: ['marketing'] as any }),
		groupMarketingContacts: builder.mutation<{ changed: number }, { ids: string[]; group: string; put: boolean }>({ query: body => ({ url: 'marketing/contacts/groups', method: 'POST', body }), invalidatesTags: PEOPLE }),
		deleteMarketingContacts: builder.mutation<{ deleted: number }, string[]>({ query: ids => ({ url: 'marketing/contacts/delete', method: 'POST', body: { ids } }), invalidatesTags: ['marketing', ...PEOPLE] as any }),
		exportMarketingContacts: builder.mutation<{ ok: true }, void>({
			query: () => ({
				url: 'marketing/contacts/export.csv',
				responseHandler: async (response: Response) => {
					if (!response.ok) return response.json();
					saveFile({ blob: await response.blob(), name: 'contacts.csv' });
					return { ok: true };
				},
			}),
		}),

		getMarketingSources: builder.query<Sources, void>({ query: () => 'marketing/sources', providesTags: ['marketing-sources'] as any }),
		saveMarketingSource: builder.mutation<Sources, { route: string; fields: MarketingSource['fields']; details: string[]; group: string; agreed: boolean }>({
			query: body => ({ url: 'marketing/sources', method: 'POST', body }),
			invalidatesTags: ['marketing', 'marketing-sources', ...PEOPLE] as any,
		}),
		syncMarketingSource: builder.mutation<Sources, string>({ query: id => ({ url: `marketing/sources/${id}/sync`, method: 'POST' }), invalidatesTags: ['marketing-sources', ...PEOPLE] as any }),
		removeMarketingSource: builder.mutation<Sources, string>({ query: id => ({ url: `marketing/sources/${id}`, method: 'DELETE' }), invalidatesTags: ['marketing-sources'] as any }),

		/* groups */
		getMarketingGroups: builder.query<{ doc: MarketingGroup[]; everyone: { people: number; sms: number; mail: number } }, void>({ query: () => 'marketing/groups', providesTags: ['marketing-groups'] as any }),
		lookMarketingGroup: builder.mutation<{ people: number; sms: number; mail: number; some: MarketingContact[] }, { match: 'all' | 'any'; rules: MarketingRule[] }>({ query: body => ({ url: 'marketing/groups/look', method: 'POST', body }) }),
		saveMarketingGroup: builder.mutation<MarketingGroup, { id?: string; body: { name: string; kind?: 'hand' | 'auto'; match?: 'all' | 'any'; rules?: MarketingRule[] } }>({
			query: ({ id, body }) => ({ url: `marketing/groups${id ? `/${id}` : ''}`, method: id ? 'PUT' : 'POST', body }),
			invalidatesTags: PEOPLE,
		}),
		deleteMarketingGroup: builder.mutation<{ ok: true }, string>({ query: id => ({ url: `marketing/groups/${id}`, method: 'DELETE' }), invalidatesTags: [...PEOPLE, ...CAMPAIGN] }),

		/* campaigns */
		getMarketingCampaigns: builder.query<Page<Campaign>, { status?: string; channel?: string; search?: string; page?: number; limit?: number }>({ query: q => ({ url: 'marketing/campaigns', params: clean(q) }), providesTags: CAMPAIGN }),
		getMarketingCampaign: builder.query<CampaignReport, string>({ query: id => `marketing/campaigns/${id}/report`, providesTags: CAMPAIGN }),
		/** Always asked again: what's written goes on from what's saved now. */
		getCampaignDraft: builder.query<CampaignDraft, string>({ query: id => `marketing/campaigns/${id}`, providesTags: CAMPAIGN, keepUnusedDataFor: 0 }),
		/** The email itself, as the first person gets it, or as it went out. */
		getCampaignEmail: builder.query<{ subject: string; preview: string; html: string; for: string }, string>({ query: id => `marketing/campaigns/${id}/email`, providesTags: CAMPAIGN }),
		getCampaignPeople: builder.query<Page<CampaignPerson>, { id: string; state?: string; page?: number }>({ query: ({ id, ...q }) => ({ url: `marketing/campaigns/${id}/people`, params: clean(q) }), providesTags: CAMPAIGN }),
		whoGetsCampaign: builder.query<Who, { channel: Channel; everyone: boolean; groups: string[]; exclude: string[]; skipRecent: boolean }>({
			query: body => ({ url: 'marketing/campaigns/who', method: 'POST', body }),
			providesTags: PEOPLE,
		}),
		checkMarketingCampaign: builder.query<CampaignCheck, string>({ query: id => `marketing/campaigns/${id}/check`, keepUnusedDataFor: 0 }),
		createMarketingCampaign: builder.mutation<CampaignDraft, CampaignInput>({ query: body => ({ url: 'marketing/campaigns', method: 'POST', body }), invalidatesTags: CAMPAIGN }),
		// Saved as they type: only the lists need to know, once they're opened again.
		saveMarketingCampaign: builder.mutation<CampaignDraft, { id: string; body: CampaignInput }>({ query: ({ id, body }) => ({ url: `marketing/campaigns/${id}`, method: 'PUT', body }), invalidatesTags: CAMPAIGN }),
		deleteMarketingCampaign: builder.mutation<{ ok: true }, string>({ query: id => ({ url: `marketing/campaigns/${id}`, method: 'DELETE' }), invalidatesTags: CAMPAIGN }),
		sendMarketingCampaign: builder.mutation<Campaign, { id: string; at: string | null; people?: number }>({ query: ({ id, ...body }) => ({ url: `marketing/campaigns/${id}/send`, method: 'POST', body }), invalidatesTags: CAMPAIGN }),
		moveMarketingCampaign: builder.mutation<Campaign, { id: string; at: string }>({ query: ({ id, at }) => ({ url: `marketing/campaigns/${id}/move`, method: 'POST', body: { at } }), invalidatesTags: CAMPAIGN }),
		steerMarketingCampaign: builder.mutation<Campaign, { id: string; to: 'cancel' | 'pause' | 'resume' | 'ask' }>({ query: ({ id, to }) => ({ url: `marketing/campaigns/${id}/${to}`, method: 'POST' }), invalidatesTags: CAMPAIGN }),
		testMarketingCampaign: builder.mutation<{ ok: true; message: string }, { id: string; to: string }>({ query: ({ id, to }) => ({ url: `marketing/campaigns/${id}/test`, method: 'POST', body: { to } }) }),

		/* saved messages */
		getSavedMessages: builder.query<{ doc: SavedMessage[] }, void>({ query: () => 'marketing/templates', providesTags: ['marketing-templates'] as any }),
		saveSavedMessage: builder.mutation<SavedMessage, { id?: string; name: string; text: string }>({
			query: ({ id, ...body }) => ({ url: `marketing/templates${id ? `/${id}` : ''}`, method: id ? 'PUT' : 'POST', body }),
			invalidatesTags: ['marketing-templates'] as any,
		}),
		deleteSavedMessage: builder.mutation<{ ok: true }, string>({ query: id => ({ url: `marketing/templates/${id}`, method: 'DELETE' }), invalidatesTags: ['marketing-templates'] as any }),

		/* emails */
		getMarketingEmails: builder.query<{ doc: SavedEmail[]; total: number; page: number; limit: number }, { page?: number; search?: string }>({
			query: params => ({ url: 'marketing/email/designs', params }),
			providesTags: ['marketing-emails'] as any,
		}),
		// Always asked again: the designer starts from what's saved now.
		getMarketingEmail: builder.query<SavedEmail, string>({ query: id => `marketing/email/designs/${id}`, keepUnusedDataFor: 0 }),
		createMarketingEmail: builder.mutation<SavedEmail, { name?: string; subject?: string; preview?: string; design?: EmailDoc }>({ query: body => ({ url: 'marketing/email/designs', method: 'POST', body }), invalidatesTags: ['marketing-emails'] as any }),
		saveMarketingEmail: builder.mutation<SavedEmail, { id: string; rev: number; name?: string; subject?: string; preview?: string; design?: EmailDoc }>({
			query: ({ id, ...body }) => ({ url: `marketing/email/designs/${id}`, method: 'PUT', body }),
			invalidatesTags: ['marketing-emails'] as any,
		}),
		deleteMarketingEmail: builder.mutation<{ ok: true }, string>({ query: id => ({ url: `marketing/email/designs/${id}`, method: 'DELETE' }), invalidatesTags: ['marketing-emails'] as any }),
		getEmailStarters: builder.query<{ doc: EmailStarter[] }, 'en' | 'bn'>({ query: lang => `marketing/email/starters?lang=${lang}`, providesTags: ['marketing-brand'] as any }),
		getEmailProducts: builder.query<{ store: boolean; doc: EmailProduct[]; address: string }, string>({ query: search => ({ url: 'marketing/email/products', params: { search } }), providesTags: ['marketing-brand'] as any }),
		getEmailBrand: builder.query<EmailBrandView, void>({ query: () => 'marketing/email/brand', providesTags: ['marketing-brand', 'marketing'] as any }),
		saveEmailBrand: builder.mutation<EmailBrandView, Partial<Record<keyof EmailBrand, any>>>({ query: body => ({ url: 'marketing/email/brand', method: 'PUT', body }), invalidatesTags: ['marketing-brand'] as any }),
		previewMarketingEmail: builder.mutation<EmailPreview, EmailParts & { contact?: string }>({ query: body => ({ url: 'marketing/email/preview', method: 'POST', body }) }),
		getEmailSections: builder.query<{ ready: ReadySection[]; mine: KeptSection[] }, 'en' | 'bn'>({ query: lang => `marketing/email/sections?lang=${lang}`, providesTags: ['marketing-sections', 'marketing-brand'] as any }),
		keepEmailSection: builder.mutation<KeptSection, { name: string; row: EmailRow }>({ query: body => ({ url: 'marketing/email/sections', method: 'POST', body }), invalidatesTags: ['marketing-sections'] as any }),
		nameEmailSection: builder.mutation<KeptSection, { id: string; name: string }>({ query: ({ id, name }) => ({ url: `marketing/email/sections/${id}`, method: 'PUT', body: { name } }), invalidatesTags: ['marketing-sections'] as any }),
		deleteEmailSection: builder.mutation<{ ok: true }, string>({ query: id => ({ url: `marketing/email/sections/${id}`, method: 'DELETE' }), invalidatesTags: ['marketing-sections'] as any }),
		// Kept as the work goes on, so always asked again.
		getEmailVersions: builder.query<{ doc: EmailVersion[] }, string>({ query: of => `marketing/email/versions?of=${of}`, keepUnusedDataFor: 0 }),
		getEmailVersion: builder.query<EmailVersion & { preview: string; design: EmailDoc }, string>({ query: id => `marketing/email/versions/${id}` }),
		/** A file (`image` in a FormData), or the address of one that's online already: the copy an email uses. */
		makeEmailPicture: builder.mutation<{ url: string; width: number; height: number; size: number }, FormData | ({ src: string } & PictureChange)>({ query: body => ({ url: 'marketing/email/pictures', method: 'POST', body }) }),
		readEmailDesign: builder.mutation<{ design: EmailDoc; subject: string; preview: string }, { design: unknown; subject?: string; preview?: string }>({ query: body => ({ url: 'marketing/email/read', method: 'POST', body }) }),
		testMarketingEmail: builder.mutation<{ ok: true; message: string }, EmailParts & { to: string; contact?: string }>({ query: body => ({ url: 'marketing/email/test', method: 'POST', body }) }),
	}),
});

export const {
	useGetMarketingQuery,
	useSaveMarketingMutation,
	useSaveMarketingSmsMutation,
	useRemoveMarketingSmsMutation,
	useGetSmsCountryQuery,
	useTestMarketingSmsMutation,
	useConfirmMarketingSmsMutation,
	useSaveMarketingMailMutation,
	useTestMarketingMailMutation,
	useGetMarketingMailDomainQuery,
	useGetMarketingBalanceQuery,
	useGetMarketingOpenQuery,
	useSwitchMarketingMutation,
	useDeleteMarketingDataMutation,
	useGetMarketingDashboardQuery,
	useGetMarketingCalendarQuery,
	useGetMarketingContactsQuery,
	useGetMarketingContactQuery,
	useSaveMarketingContactMutation,
	useImportMarketingContactsMutation,
	useFinishMarketingImportMutation,
	useAddMarketingDetailsMutation,
	useGroupMarketingContactsMutation,
	useDeleteMarketingContactsMutation,
	useExportMarketingContactsMutation,
	useGetMarketingSourcesQuery,
	useSaveMarketingSourceMutation,
	useSyncMarketingSourceMutation,
	useRemoveMarketingSourceMutation,
	useGetMarketingGroupsQuery,
	useLookMarketingGroupMutation,
	useSaveMarketingGroupMutation,
	useDeleteMarketingGroupMutation,
	useGetMarketingCampaignsQuery,
	useGetMarketingCampaignQuery,
	useGetCampaignDraftQuery,
	useLazyGetCampaignDraftQuery,
	useGetCampaignEmailQuery,
	useGetCampaignPeopleQuery,
	useWhoGetsCampaignQuery,
	useCheckMarketingCampaignQuery,
	useCreateMarketingCampaignMutation,
	useSaveMarketingCampaignMutation,
	useDeleteMarketingCampaignMutation,
	useSendMarketingCampaignMutation,
	useMoveMarketingCampaignMutation,
	useSteerMarketingCampaignMutation,
	useTestMarketingCampaignMutation,
	useGetSavedMessagesQuery,
	useSaveSavedMessageMutation,
	useDeleteSavedMessageMutation,
	useGetMarketingEmailsQuery,
	useGetMarketingEmailQuery,
	useLazyGetMarketingEmailQuery,
	useCreateMarketingEmailMutation,
	useSaveMarketingEmailMutation,
	useDeleteMarketingEmailMutation,
	useGetEmailStartersQuery,
	useGetEmailProductsQuery,
	useGetEmailBrandQuery,
	useSaveEmailBrandMutation,
	usePreviewMarketingEmailMutation,
	useTestMarketingEmailMutation,
	useGetEmailSectionsQuery,
	useKeepEmailSectionMutation,
	useNameEmailSectionMutation,
	useDeleteEmailSectionMutation,
	useGetEmailVersionsQuery,
	useGetEmailVersionQuery,
	useMakeEmailPictureMutation,
	useReadEmailDesignMutation,
} = marketingApi;
