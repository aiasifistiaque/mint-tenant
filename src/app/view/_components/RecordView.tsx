'use client';

import PublishControls, { PublishBadge, nextScheduled } from '@/components/library/components/view/record/PublishControls';
import React, { ReactNode, useEffect, useState } from 'react';
import NextLink from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Column, CreateModal, ViewTabTable, HistoryTimeline, Layout } from '@/components/library';
import { ConsoleTabs, PageHeader } from '@/components/library/cl';
import { Badge, Button, FlexProps, Tabs } from '@chakra-ui/react';
import { Pencil } from 'lucide-react';
import useRecordView from '@/components/library/components/view/record/useRecordView';
import RecordOverview from '@/components/library/components/view/record/RecordOverview';
import RecordStackNav from '@/components/library/components/view/record/RecordStackNav';
import { stackOf, withQuery } from '@/components/library/functions/recordStack';
import { StatusPill, ago } from '@/components/library/modals/CreateModal/CreateModal';
import { HOME, IS_TENANT_PANEL, pagePath } from '@/components/library/config/lib/constants/panel';
import RecordComments from '@/components/library/tenant/RecordComments';
import { useGetRecordCommentsQuery } from '@/components/library/store/services/tenantApi';
import { DownloadPdfButton } from '@/components/library/pdf/DownloadPdf';
import KeyValueTab, { keyValueFieldsOf } from '@/components/library/components/view/record/KeyValueTab';

/** A page's own tab, shown ahead of Overview. */
export type RecordViewTab = {
	/** Goes in `?tab=`, so keep it a stable word — not 'overview', 'history' or a number. */
	value: string;
	label: ReactNode;
	content: ReactNode;
};

export type RecordViewProps = {
	slug: string;
	id: string;
	/**
	 * A custom record page's own tabs. They come first and the first one opens
	 * by default; Overview, the linked-record tabs and History follow, exactly
	 * as on the generic view page.
	 */
	tabs?: RecordViewTab[];
	/** Header extras. The title defaults to the record's name. */
	title?: ReactNode;
	badge?: ReactNode;
	meta?: ReactNode;
	/** Buttons before Edit. */
	actions?: ReactNode;
	/** No Edit dialog: the page edits the record itself (an SEO record's page, docs/seo SEO-20). */
	noEdit?: boolean;
	/** Rendered after the page, for the custom page's own dialogs. */
	children?: ReactNode;
};

/**
 * A record's page: header with Edit, then Overview (the route builder's view
 * config, or the default layout), the tabs of records linking to it, and
 * History, with the open tab kept in `?tab=`.
 *
 * `/view/<slug>/<id>` is just this. A route with its own page in code
 * (`/repos/<id>`) wraps this too and passes its console as `tabs`, so the
 * table's "Open" lands on the same overview and tabs either way.
 */
const RecordView = ({ slug, id, tabs: ownTabs = [], title, badge, meta, actions, noEdit, children }: RecordViewProps) => {
	const rv = useRecordView({ slug, id });
	// The table's filters this record was opened under, kept through its edit page and back.
	const stack = stackOf(useSearchParams());
	const { name, code, recordTitle, routeTitle, single, drafts, tabs, historyTotal, editProps: modalProps, canEdit, editHref, status, updatedAt } = rv;
	// Key-value fields (backend docs/key-values) get a tab each, after the page's own, with their own Edit;
	// Overview leaves them out.
	const kvFields = keyValueFieldsOf(rv.schema);
	const kvTabs: RecordViewTab[] = kvFields.map(f => ({
			value: `kv-${f.key}`,
			label: f.label,
			content: (
				<KeyValueTab
					slug={slug}
					id={id}
					fieldKey={f.key}
					label={f.label}
					field={f.field}
					schema={rv.schema}
					canEdit={canEdit && !noEdit}
				/>
			),
		}));
	const pageTabs = [...ownTabs, ...kvTabs];
	// Like the edit dialog's header: the code, then how fresh the record is.
	const updated = ago(updatedAt);
	// A drafts record: when it last went live, and who put it there (docs/cms CMS-07).
	const live = drafts?.publishedAt ? `Published ${ago(drafts.publishedAt)}${drafts.publishedBy ? ` by ${drafts.publishedBy}` : ''}` : drafts ? 'Not published yet' : '';
	// …and what's set to happen next (CMS-11) — for those who can't open the Schedule button too.
	const scheduled = nextScheduled(drafts?.schedule);
	const defaultMeta = [name && code ? code : '', updated && `Updated ${updated}`, live, scheduled].filter(Boolean).join(' · ') || undefined;

	// Tabs after Overview: records of other routes that link to this one, as
	// set in the route builder's view, then Comments (tenant projects), then History, which every record has.
	// The open tab lives in `?tab=`.
	// The page's own first tab opens by default; the key-value tabs come after Overview.
	const firstTab = ownTabs[0]?.value || 'overview';
	const [tab, setTab] = useState(firstTab);
	useEffect(() => {
		const t = new URLSearchParams(window.location.search).get('tab');
		if (t) setTab(t);
	}, []);
	const goTo = (t: string) => {
		setTab(t);
		const url = new URL(window.location.href);
		if (t === firstTab) url.searchParams.delete('tab');
		else url.searchParams.set('tab', t);
		window.history.replaceState(null, '', url.toString());
	};
	// Comments (WO-49): tenant projects only, while the project has them on (or the record has some).
	const { data: commentData } = useGetRecordCommentsQuery({ route: slug, record: id }, { skip: !IS_TENANT_PANEL });
	const showComments = IS_TENANT_PANEL && !!commentData && (commentData.settings?.comments !== false || commentData.total > 0);
	const openTab =
		tab === 'overview' ||
		tab === 'history' ||
		(tab === 'comments' && showComments) ||
		pageTabs.some(t => t.value === tab) ||
		tabs.some(t => String(t.index) === tab)
			? tab
			: firstTab;

	const overview = (
		<RecordOverview
			slug={slug}
			id={id}
			schema={rv.schema}
			moduleData={rv.moduleData}
			configured={rv.configured}
			configuredLoading={rv.configuredLoading}
			configuredFetching={rv.configuredFetching}
			omitTypes={kvFields.length ? ['keyvalue'] : undefined}
		/>
	);

	const countBadge = (n: number) => (
		<Badge
			ml={1.5}
			size='xs'
			variant='subtle'
			borderRadius='full'>
			{n.toLocaleString()}
		</Badge>
	);

	return (
		<Layout
			title={routeTitle}
			path={slug}>
			<Column
				className='panel-record'
				{...containerCss}>
				<PageHeader
					breadcrumbs={[
						{ href: HOME, title: 'Home' },
						// A single type has no table to go back to.
						...(single ? [] : [{ href: pagePath(slug), title: routeTitle }]),
						{ href: '#', title: recordTitle },
					]}
					beside={
						single ? undefined : (
							<RecordStackNav
								slug={slug}
								id={id}
							/>
						)
					}
					title={title || recordTitle}
					badge={
						badge ??
						(drafts ? (
							<PublishBadge
								status={drafts.status}
								publishedAt={drafts.publishedAt}
							/>
						) : (
							<StatusPill value={status} />
						))
					}
					meta={meta ?? defaultMeta}
					actions={
						<>
							{actions}
							{/* Drafts and publishing (docs/cms D5). */}
							{drafts && (
								<PublishControls
									path={slug}
									id={id}
									status={drafts.status}
									canEdit={canEdit}
									schedule={drafts.schedule}
								/>
							)}
							{/* The page's PDF templates (docs/pdf-templates) — nothing when it has none. */}
							<DownloadPdfButton
								route={slug}
								id={id}
							/>
							{canEdit && !noEdit && editHref && (
								<Button
									asChild
									size='sm'
									variant='outline'>
									<NextLink href={withQuery(editHref, stack)}>
										<Pencil size={14} />
										Edit
									</NextLink>
								</Button>
							)}
							{canEdit && !noEdit && !editHref && (
								<CreateModal {...modalProps}>
									<Button
										size='sm'
										variant='outline'>
										<Pencil size={14} />
										Edit
									</Button>
								</CreateModal>
							)}
						</>
					}
				/>

				<ConsoleTabs
					value={openTab}
					onChange={goTo}
					tabs={[
						...ownTabs.map(t => ({ value: t.value, label: t.label })),
						{ value: 'overview', label: 'Overview' },
						...kvTabs.map(t => ({ value: t.value, label: t.label })),
						...tabs.map(t => ({
							value: String(t.index),
							label: (
								<>
									{t.title}
									{t.allowed && countBadge(t.total)}
								</>
							),
						})),
						...(showComments
							? [
									{
										value: 'comments',
										label: (
											<>
												Comments
												{!!commentData?.total && countBadge(commentData.total)}
											</>
										),
									},
							  ]
							: []),
						{
							value: 'history',
							label: (
								<>
									History
									{!!historyTotal && countBadge(historyTotal)}
								</>
							),
						},
					]}>
					{pageTabs.map(t => (
						<Tabs.Content
							key={t.value}
							value={t.value}>
							{t.content}
						</Tabs.Content>
					))}
					<Tabs.Content value='overview'>{overview}</Tabs.Content>
					{tabs.map(t => (
						<Tabs.Content
							key={t.index}
							value={String(t.index)}>
							<ViewTabTable
								path={slug}
								id={id}
								index={t.index}
								title={t.title}
							/>
						</Tabs.Content>
					))}
					{showComments && (
						<Tabs.Content value='comments'>
							<RecordComments
								route={slug}
								record={id}
							/>
						</Tabs.Content>
					)}
					<Tabs.Content value='history'>
						<HistoryTimeline id={id} />
					</Tabs.Content>
				</ConsoleTabs>
			</Column>
			{children}
		</Layout>
	);
};

// No top padding: the page body already starts 16px under the navbar, level
// with the sidebar's Find field — the trail sits there, as on table pages.
const containerCss: FlexProps = {
	gap: 5,
};

export default RecordView;
