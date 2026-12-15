'use client';

import { FC, FormEvent, ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Center, Field, Flex, Grid, Input, SegmentGroup, Skeleton, Text, Textarea } from '@chakra-ui/react';
import { Archive, ArchiveRestore, Bot, Boxes, Calculator, Globe, Store, LayoutGrid, LayoutTemplate, MoreHorizontal, Pencil, Pin, PinOff, PlugZap, Plus, Search, Trash2, Wrench, X } from 'lucide-react';
import {
	Dialog,
	DialogBody,
	DialogCloseButton,
	DialogFooter,
	DialogHeader,
	DiscardButton,
	PromptDialog,
	useCreateProjectMutation,
	useDeleteProjectMutation,
	useGetNewProjectTemplatesQuery,
	useGetProjectsQuery,
	usePinProjectMutation,
	useUpdateProjectMutation,
} from '..';
import type { MediaScope, ProjectTemplateCard, ProjectType, TenantProject } from '../store/services/tenantApi';
import { styles } from '../config';
import { openProject, useWorkspace } from './useWorkspace';
import GuideLink from './GuideLink';
import Workspaces from './Workspaces';
import OtherOrgProjects from './OtherOrgProjects';
import FirstSteps from './FirstSteps';
import CardSection from './CardSection';
import { Menu } from '@chakra-ui/react';
import CustomMenuItem, { MenuItemStyle } from '../menu/CustomMenuItem';
import { MenuContainer } from '../menu';
import { GLYPH, TONES, Tone } from '@/theme/tones';

const errorText = (e: any) => e?.data?.message || 'Something went wrong — try again.';

export const TYPES: { value: ProjectType; title: string; hint: string; icon: ReactNode }[] = [
	{ value: 'app', title: 'App', hint: 'Your own models, pages, sidebar and dashboard — an internal tool, a CRM.', icon: <LayoutGrid size={18} /> },
	{ value: 'website', title: 'Website', hint: 'Pages, SEO, content blocks and site settings, with a site API and analytics.', icon: <Globe size={18} /> },
	{ value: 'api', title: 'API', hint: 'A backend for your own app or site: models behind endpoints, customer sign-in, webhooks.', icon: <PlugZap size={18} /> },
	{ value: 'ecommerce', title: 'E-commerce', hint: 'A store set up for you: products, stock per outlet, orders, a POS, returns and refunds.', icon: <Store size={18} /> },
	{ value: 'accounting', title: 'Accounting', hint: 'Books set up for you: sales, purchases, payments, stock, expenses, vouchers and reports.', icon: <Calculator size={18} /> },
];

/** Each kind's colour, from the website's tones. */
export const KIND_TONE: Record<string, Tone> = { app: 'emerald', website: 'sky', api: 'violet', ecommerce: 'amber', accounting: 'rose' };

/** A project's kind, as a word and an icon. */
const KIND: Record<ProjectType, { label: string; icon: ReactNode }> = Object.fromEntries(TYPES.map(t => [t.value, { label: t.title, icon: t.icon }])) as any;
/** A Mint SEO website (backend docs/seo-panel SP-11) and a Hades (docs/hades-panel HD-02) show as their own kinds. */
const kindOf = (p: TenantProject) =>
	p.edition === 'seo' ? { label: 'Mint SEO', icon: <Search size={18} /> } : p.edition === 'hades' ? { label: 'Hades', icon: <Bot size={18} /> } : KIND[p.type] || KIND.app;

/** The Hades panel, where a Hades project is set up and run (backend docs/hades-panel). */
export const HADES_URL = (process.env.NEXT_PUBLIC_HADES_URL || 'https://hades.mintapp.dev').replace(/\/+$/, '');
/** Opens a project: a Hades in the Hades panel, anything else here. */
const openCard = (p: TenantProject) => (p.edition === 'hades' ? window.open(`${HADES_URL}/${p.publicSlug}/chatbot`, '_blank', 'noopener') : openProject(p.publicSlug));

/** Mint SEO's address, where an SEO project's logins sign in. */
export const SEO_URL = (process.env.NEXT_PUBLIC_SEO_URL || 'https://seo.tcrypt.site').replace(/\/+$/, '');
/** Where an accounting project's logins sign in (backend docs/accounting D7). */
export const ACCOUNTING_URL = (process.env.NEXT_PUBLIC_ACCOUNTING_URL || 'https://accounting.tcrypt.site').replace(/\/+$/, '');

export const domainList = (text: string) =>
	text
		.split(/[\s,]+/)
		.map(d => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
		.filter(Boolean);

/** "5 models · 4 pages · sample data" — what a template card builds. */
const insideLine = (t: ProjectTemplateCard) =>
	[
		t.inside.models.length && `${t.inside.models.length} model${t.inside.models.length === 1 ? '' : 's'}`,
		t.inside.pages.length && `${t.inside.pages.length} page${t.inside.pages.length === 1 ? '' : 's'}`,
		t.inside.sampleRecords && 'sample data',
	]
		.filter(Boolean)
		.join(' · ');

/** One choice in New project's "Start from": a template, or setting it up yourself. */
const StartCard: FC<{ on: boolean; onClick: () => void; icon: ReactNode; title: string; body: string; foot?: string }> = ({ on, onClick, icon, title, body, foot }) => (
	<Flex
		as='button'
		// @ts-ignore — Flex as button
		type='button'
		aria-pressed={on}
		onClick={onClick}
		direction='column'
		align='flex-start'
		gap={1}
		p={3}
		minW={0}
		textAlign='left'
		borderRadius='lg'
		borderWidth={on ? '2px' : '1px'}
		borderColor={on ? 'accent.solid' : 'border'}
		m={on ? 0 : '1px'}
		bg={on ? 'bg.subtle' : 'bg.panel'}
		cursor='pointer'
		_hover={{ bg: 'bg.muted' }}>
		<Flex
			align='center'
			gap={2}
			color={on ? 'fg' : 'fg.muted'}
			minW={0}>
			{icon}
			<Text
				fontSize='13.5px'
				fontWeight='600'
				color='fg'
				truncate>
				{title}
			</Text>
		</Flex>
		<Text
			fontSize='12px'
			color='fg.muted'
			lineClamp={2}>
			{body}
		</Text>
		{foot && (
			<Text
				fontSize='11.5px'
				color='fg.subtle'>
				{foot}
			</Text>
		)}
	</Flex>
);

/**
 * New project's template gallery (docs/templates T-14): the published
 * templates of the chosen kind, and setting it up yourself. Nothing is built
 * here — the new project's Get started asks the template's questions and
 * builds it. `value` is a template key, 'own', or '' (choose on Get started).
 */
export const StartFrom: FC<{ type: ProjectType; value: string; onChange: (v: string, t?: ProjectTemplateCard) => void }> = ({ type, value, onChange }) => {
	const { data, isFetching, isError } = useGetNewProjectTemplatesQuery(type);
	const templates = data?.doc || [];
	// Nothing published for this kind (or an older server without the route): Get started takes it from here.
	if (isError || (!isFetching && !templates.length)) return null;
	const kind = type === 'api' ? 'API' : type;
	return (
		<Box>
			<Flex
				align='baseline'
				justify='space-between'
				gap={2}>
				<Text {...labelCss}>Start from</Text>
				<GuideLink section='templates' />
			</Flex>
			<Text
				{...helperCss}
				mb={1.5}>
				A ready-made {kind}, built whole after a few questions — or set it up yourself. Pick now, or choose on the next page.
			</Text>
			{isFetching && !templates.length ? (
				<Skeleton
					h='120px'
					borderRadius='lg'
				/>
			) : (
				<Grid
					templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)' }}
					gap={2}
					maxH='300px'
					overflowY='auto'
					p='1px'>
					{templates.map(t => (
						<StartCard
							key={t.key}
							on={value === t.key}
							onClick={() => (value === t.key ? onChange('') : onChange(t.key, t))}
							icon={<LayoutTemplate size={16} />}
							title={t.name}
							body={t.summary}
							foot={insideLine(t)}
						/>
					))}
					<StartCard
						on={value === 'own'}
						onClick={() => onChange(value === 'own' ? '' : 'own')}
						icon={<Wrench size={16} />}
						title='Set it up yourself'
						body={type === 'website' ? 'Your brand, a home page and going live, step by step.' : 'Build your models step by step, or with your AI.'}
					/>
				</Grid>
			)}
		</Box>
	);
};

/**
 * A project's name, kind, media library (WO-23) and (for a website) domains:
 * a new project, or — with `project` — editing one (its kind can't change).
 */
const ProjectDialog: FC<{ open: boolean; onClose: () => void; project?: TenantProject; initialType?: ProjectType }> = ({ open, onClose, project, initialType }) => {
	const [name, setName] = useState('');
	const [type, setType] = useState<ProjectType>('app');
	const [description, setDescription] = useState('');
	const [domains, setDomains] = useState('');
	const [mediaScope, setMediaScope] = useState<MediaScope>('project');
	/** New website only: SEO for a site they already have (Mint SEO, SP-11) instead of one made in Mint. */
	const [seo, setSeo] = useState(false);
	/** New project only: a template key, 'own', or '' — where Get started opens (StartFrom). */
	const [start, setStart] = useState('');
	const [startName, setStartName] = useState('');
	const [create, created] = useCreateProjectMutation();
	const [update, updated] = useUpdateProjectMutation();
	const { isLoading, error } = project ? updated : created;

	useEffect(() => {
		if (!open) return;
		setName(project?.name || '');
		setType(project?.type || initialType || 'app');
		setDescription(project?.description || '');
		setDomains((project?.domains || []).join(', '));
		setMediaScope(project?.mediaScope || 'project');
		setSeo(false);
		setStart('');
		setStartName('');
	}, [open, project?._id]);

	const close = () => {
		created.reset();
		updated.reset();
		onClose();
	};

	const submit = async (e?: FormEvent) => {
		e?.preventDefault();
		const projectName = name.trim() || (!project ? startName : '');
		if (!projectName) return;
		const forSeo = !project && type === 'website' && seo;
		const body = {
			name: projectName,
			description: description.trim(),
			mediaScope,
			...(type === 'website' && !forSeo && { domains: domainList(domains) }),
			...(forSeo && { edition: 'seo' as const }),
		};
		if (project) {
			const res = await update({ id: project._id, ...body });
			if ('data' in res) close();
			return;
		}
		const res = await create({ ...body, type });
		if ('data' in res && res.data) {
			close();
			// A store starts with its setup wizard (docs/ecommerce EC-04).
			if (type === 'ecommerce') return openProject(res.data.publicSlug, '/store/setup');
			// Mint SEO: its people sign in to the SEO app with logins made here (docs/seo-panel SP-11).
			if (forSeo) return openProject(res.data.publicSlug, '/panel-admins');
			// Accounting: its people sign in to Mint Accounting with logins made here (docs/accounting D7).
			if (type === 'accounting') return openProject(res.data.publicSlug, '/panel-users');
			// A new project starts with its Get started page (WO-35) — on the template picked here, if one was.
			openProject(res.data.publicSlug, `/get-started${start === 'own' ? '?start=own' : start ? `?template=${encodeURIComponent(start)}` : ''}`);
		}
	};

	return (
		<Dialog
			isOpen={open}
			onClose={close}
			size={project ? 'md' : 'lg'}
			forceModal>
			<DialogHeader
				divider
				icon={<Boxes size={17} strokeWidth={1.75} />}
				description={project ? 'Its kind stays as it is.' : 'A project holds its own models, pages, sidebar and dashboard.'}>
				{project ? `Edit ${project.name}` : 'New project'}
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<form
					id='new-project'
					onSubmit={submit}>
					<Flex
						direction='column'
						gap={4}>
						{/* Left empty with a template picked, the project takes the template's name. */}
						<Field.Root required={!(!project && startName)}>
							<Field.Label {...labelCss}>Name</Field.Label>
							<Input
								size='sm'
								value={name}
								autoFocus
								maxLength={80}
								placeholder={startName || 'e.g. Customer portal'}
								onChange={e => setName(e.target.value)}
							/>
						</Field.Root>
						{!project && (
							<Box>
								<Text {...labelCss}>Kind</Text>
								<Grid
									mt={1.5}
									templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)' }}
									gap={2}>
									{TYPES.map(t => {
										const on = type === t.value;
										return (
											<Flex
												key={t.value}
												as='button'
												// @ts-ignore — Flex as button
												type='button'
												aria-pressed={on}
												onClick={() => {
													if (t.value === type) return;
													setType(t.value);
													setStart('');
													setStartName('');
												}}
												direction='column'
												align='flex-start'
												gap={1.5}
												p={3}
												textAlign='left'
												borderRadius='lg'
												borderWidth={on ? '2px' : '1px'}
												borderColor={on ? 'accent.solid' : 'border'}
												m={on ? 0 : '1px'}
												bg={on ? 'bg.subtle' : 'bg.panel'}
												cursor='pointer'
												_hover={{ bg: 'bg.muted' }}>
												<Flex
													align='center'
													gap={2}
													color={on ? 'fg' : 'fg.muted'}>
													{t.icon}
													<Text
														fontSize='14px'
														fontWeight='600'
														color='fg'>
														{t.title}
													</Text>
												</Flex>
												<Text
													fontSize='12.5px'
													color='fg.muted'>
													{t.hint}
												</Text>
											</Flex>
										);
									})}
								</Grid>
							</Box>
						)}
						{!project && type === 'website' && (
							<Box>
								<Flex
									align='baseline'
									justify='space-between'
									gap={2}>
									<Text {...labelCss}>The site</Text>
									<GuideLink section='mint-seo' />
								</Flex>
								<SegmentGroup.Root
									size='sm'
									mt={1.5}
									value={seo ? 'seo' : 'mint'}
									onValueChange={d => {
										setSeo(d.value === 'seo');
										setStart('');
										setStartName('');
									}}
									w='fit-content'>
									<SegmentGroup.Indicator />
									<SegmentGroup.Items
										items={[
											{ value: 'mint', label: 'Made in Mint' },
											{ value: 'seo', label: 'SEO for a site I already have' },
										]}
									/>
								</SegmentGroup.Root>
								<Text
									{...helperCss}
									mt={1.5}>
									{seo
										? `Mint SEO: the people who look after the site sign in at ${SEO_URL.replace(/^https?:\/\//, '')} with logins you make next, connect the site in a few steps, then manage its SEO and see its visits. The site stays where it is.`
										: 'Pages, content and settings made here, served to your site through its site API.'}
								</Text>
							</Box>
						)}
						{!project && type === 'accounting' && (
							<Text
								{...helperCss}
								mt={-1}>
								{`Mint Accounting: the people who keep the books sign in at ${ACCOUNTING_URL.replace(/^https?:\/\//, '')} with logins you make next.`}
							</Text>
						)}
						{!project && open && type !== 'ecommerce' && type !== 'accounting' && !(type === 'website' && seo) && (
							<StartFrom
								type={type}
								value={start}
								onChange={(v, t) => {
									setStart(v);
									setStartName(t?.name || '');
								}}
							/>
						)}
						{type === 'website' && !(!project && seo) && (
							<Field.Root>
								<Field.Label {...labelCss}>Domains</Field.Label>
								<Input
									size='sm'
									value={domains}
									placeholder='example.com, www.example.com'
									onChange={e => setDomains(e.target.value)}
								/>
								<Field.HelperText {...helperCss}>Where the site runs. Analytics only counts visits from these. You can add them later.</Field.HelperText>
							</Field.Root>
						)}
						<Box>
							<Text {...labelCss}>Media library</Text>
							<SegmentGroup.Root
								size='sm'
								mt={1.5}
								value={mediaScope}
								onValueChange={d => setMediaScope((d.value as MediaScope) || 'project')}
								w='fit-content'>
								<SegmentGroup.Indicator />
								<SegmentGroup.Items
									items={[
										{ value: 'project', label: 'This project only' },
										{ value: 'organization', label: 'Shared with the organization' },
									]}
								/>
							</SegmentGroup.Root>
							<Text
								{...helperCss}
								mt={1.5}>
								{mediaScope === 'organization'
									? 'Uses the organization’s shared library — the same images and files as every project that shares it.'
									: 'Its own images and files, apart from the other projects.'}
								{project && project.mediaScope !== mediaScope && ' Files stay where they were uploaded; switching back shows them again.'}
							</Text>
						</Box>
						<Field.Root>
							<Field.Label {...labelCss}>Description</Field.Label>
							<Textarea
								size='sm'
								rows={2}
								maxLength={500}
								value={description}
								placeholder='What it’s for (optional)'
								onChange={e => setDescription(e.target.value)}
							/>
						</Field.Root>
						{error && (
							<Text
								role='alert'
								fontSize='13px'
								color='red.fg'>
								{errorText(error)}
							</Text>
						)}
					</Flex>
				</form>
			</DialogBody>
			<DialogFooter>
				<DiscardButton onClick={close}>Cancel</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					type='submit'
					form='new-project'
					disabled={!name.trim() && !(!project && startName)}
					loading={isLoading}>
					{project ? 'Save' : 'Create project'}
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

/** One project: open it, pin it to the top (WO-57), or archive / restore / delete it from its menu. */
const ProjectCard: FC<{ project: TenantProject; current: boolean; canManage: boolean; isOwner: boolean }> = ({ project, current, canManage, isOwner }) => {
	const [update] = useUpdateProjectMutation();
	const [pin] = usePinProjectMutation();
	const pinned = !!project.pinnedAt;
	const [remove, removing] = useDeleteProjectMutation();
	const [confirm, setConfirm] = useState(false);
	const [editing, setEditing] = useState(false);
	const archived = !project.isActive;
	const hasData = (project.models || 0) > 0;

	return (
		<Box
			position='relative'
			borderWidth='1px'
			borderColor={current ? 'accent.solid' : 'border'}
			borderRadius='2xl'
			bg='bg.panel'
			opacity={archived ? 0.7 : 1}
			boxShadow='0 1px 2px rgb(16 24 40 / 0.04)'
			transition='border-color .12s ease, box-shadow .12s ease'
			_hover={{ borderColor: current ? 'accent.solid' : 'border.emphasized', boxShadow: '0 4px 12px rgb(16 24 40 / 0.06)' }}>
			<Flex
				as='button'
				// @ts-ignore — Flex as button
				type='button'
				onClick={() => !archived && openCard(project)}
				direction='column'
				align='flex-start'
				gap={3}
				w='full'
				p={4}
				textAlign='left'
				cursor={archived ? 'default' : 'pointer'}>
				{project.logo ? (
					<Center
						boxSize='36px'
						borderRadius='10px'
						borderWidth='1px'
						borderColor='border'
						bg='white'
						overflow='hidden'>
						<img
							src={project.logo}
							alt=''
							style={{ width: '100%', height: '100%', objectFit: 'contain' }}
						/>
					</Center>
				) : (
					<Center
						{...GLYPH}
						boxSize='36px'
						borderRadius='10px'
						color={TONES[KIND_TONE[project.type] || 'emerald'].fg}>
						{kindOf(project).icon}
					</Center>
				)}
				<Box minW={0}>
					<Text
						fontSize='14px'
						fontWeight='600'
						truncate>
						{project.name}
					</Text>
					<Text
						fontSize='12.5px'
						color='fg.muted'
						lineClamp={2}
						minH='2lh'>
						{project.description || kindOf(project).label}
					</Text>
				</Box>
				<Flex
					gap={3}
					fontSize='12px'
					color='fg.muted'>
					<Text>{kindOf(project).label}</Text>
					<Text>
						{project.models || 0} model{project.models === 1 ? '' : 's'}
					</Text>
					{pinned && (
						<Flex
							align='center'
							gap={1}>
							<Pin size={12} />
							Pinned
						</Flex>
					)}
					{archived && <Text>Archived</Text>}
					{current && <Text color='fg'>Open</Text>}
				</Flex>
			</Flex>

			{/* Anyone can pin; editing, archiving and deleting need manage-projects. */}
			{(canManage || !archived) && (
				<Box
					position='absolute'
					top={2}
					right={2}>
					<Menu.Root positioning={{ placement: 'bottom-end' }}>
						<Menu.Trigger
							aria-label={`${project.name} actions`}
							asChild>
							<Center
								as='button'
								boxSize='28px'
								borderRadius='md'
								color='fg.muted'
								_hover={{ bg: 'bg.muted', color: 'fg' }}>
								<MoreHorizontal size={16} />
							</Center>
						</Menu.Trigger>
						<MenuContainer
							p='6px'
							gap={0}
							boxShadow={undefined}>
							<MenuItemStyle compact>
								{!archived && (
									<CustomMenuItem
										value='pin'
										icon={pinned ? <PinOff size={15} /> : <Pin size={15} />}
										onClick={() => pin({ id: project._id, pinned: !pinned })}>
										{pinned ? 'Unpin' : 'Pin to top'}
									</CustomMenuItem>
								)}
								{canManage && (
									<CustomMenuItem
										value='edit'
										icon={<Pencil size={15} />}
										onClick={() => setEditing(true)}>
										Edit…
									</CustomMenuItem>
								)}
								{canManage && (
									<CustomMenuItem
										value='archive'
										icon={archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
										onClick={() => update({ id: project._id, isActive: archived })}>
										{archived ? 'Restore' : 'Archive'}
									</CustomMenuItem>
								)}
								{canManage && (!hasData || isOwner) && (
									<CustomMenuItem
										value='delete'
										icon={<Trash2 size={15} />}
										danger
										onClick={() => setConfirm(true)}>
										Delete…
									</CustomMenuItem>
								)}
							</MenuItemStyle>
						</MenuContainer>
					</Menu.Root>
				</Box>
			)}

			<ProjectDialog
				open={editing}
				onClose={() => setEditing(false)}
				project={project}
			/>
			<PromptDialog
				open={confirm}
				onClose={() => setConfirm(false)}
				onConfirm={async () => {
					const res = await remove({ id: project._id, force: hasData });
					if ('data' in res) setConfirm(false);
				}}
				title={`Delete ${project.name}?`}
				description={
					hasData
						? 'Its models, every record in them, its pages, sidebar, dashboard, files and keys are deleted for good.'
						: 'The project and its sidebar and dashboard are deleted.'
				}
				subject={project.name}
				typeToConfirm={hasData ? project.name : undefined}
				loading={removing.isLoading}
				confirmLabel='Delete project'
			/>
		</Box>
	);
};

/**
 * The organization's projects, as cards: open one, or start a new one. The
 * tenant panel's home before a project is open, and /projects.
 */
const ProjectsBoard: FC<{ welcome?: boolean }> = ({ welcome }) => {
	const { organization, project, can, role } = useWorkspace();
	const [showArchived, setShowArchived] = useState(false);
	const [kind, setKind] = useState<'all' | ProjectType>('all');
	const { data, isLoading } = useGetProjectsQuery({ archived: showArchived });
	const [q, setQ] = useState('');
	const all = data?.doc || [];
	const needle = q.trim().toLowerCase();
	// By kind, then by the search: its name, address, description or domains.
	const projects = (kind === 'all' ? all : all.filter(p => p.type === kind)).filter(
		p => !needle || [p.name, p.publicSlug, p.description, ...(p.domains || [])].some(v => String(v || '').toLowerCase().includes(needle))
	);
	// Pinned ones lead, latest pin first (WO-57); the rest keep their order below.
	const pinned = projects.filter(p => p.pinnedAt).sort((a, b) => String(b.pinnedAt).localeCompare(String(a.pinnedAt)));
	const others = projects.filter(p => !p.pinnedAt);
	const cards = (list: TenantProject[]) => (
		<Grid
			templateColumns='repeat(auto-fill, minmax(240px, 1fr))'
			gap={3}>
			{list.map(p => (
				<ProjectCard
					key={p._id}
					project={p}
					current={p._id === project?._id}
					canManage={can('manage-projects')}
					isOwner={role?.system === 'owner'}
				/>
			))}
		</Grid>
	);
	const canCreate = can('create-projects');
	// Home, before the organization's first project: the first steps take the page (FirstSteps).
	const firstRun = welcome && !isLoading && !showArchived && !all.length && canCreate;
	// New project is a page in steps (backend docs/spaces SP-04).
	const router = useRouter();
	const create = (type: ProjectType = 'app') => router.push(`/projects/new${type === 'app' ? '' : `?type=${type}`}`);

	return (
		<Flex
			direction='column'
			gap={4}
			pt={2}>
			{welcome && !isLoading && (
				<FirstSteps
					projects={all}
					onCreate={create}
				/>
			)}
			{welcome && organization && !firstRun && (
				<Box>
					<Text
						fontSize='20px'
						fontWeight='600'>
						{organization.name}
					</Text>
					<Text
						fontSize='13.5px'
						color='fg.muted'>
						Open a project to work in it, or start a new one.
					</Text>
				</Box>
			)}
			{!firstRun && (
				<CardSection
					title='Projects'
					subtitle='Apps, websites, APIs and stores in this organization'
					actions={
						<Flex
							align='center'
							gap={2}>
							<GuideLink section='projects' />
							<Button
								size='xs'
								variant='ghost'
								color='fg.muted'
								onClick={() => setShowArchived(a => !a)}>
								{showArchived ? 'Hide archived' : 'Show archived'}
							</Button>
							{canCreate && (
								<Button
									size='xs'
									onClick={() => create()}>
									<Plus size={14} />
									New project
								</Button>
							)}
						</Flex>
					}>
					{all.length > 0 && (
						<Flex
							align='center'
							gap={3}
							wrap='wrap'
							mb={3}>
							{all.length > 1 && (
								<Flex
									display={{ base: 'flex', md: 'none' }}
									w='full'
									gap={2}
									overflowX='auto'
									pb={1}
									css={{ scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
									{[
										{ value: 'all', title: 'All', icon: <Boxes size={20} />, n: all.length },
										...TYPES.map(t => ({ value: t.value as string, title: t.title, icon: t.icon, n: all.filter(p => p.type === t.value).length })),
									]
										.filter(c => c.value === 'all' || c.n > 0 || c.value === kind)
										.map(c => {
											const on = kind === c.value;
											return (
												<Flex
													key={c.value}
													as='button'
													flexShrink={0}
													direction='column'
													align='center'
													justify='space-between'
													gap={2}
													w='76px'
													h='76px'
													px={1}
													py={2.5}
													borderWidth='1px'
													borderColor={on ? 'fg' : 'border'}
													bg={on ? 'bg.muted' : 'transparent'}
													borderRadius='lg'
													color={on ? 'fg' : 'fg.muted'}
													aria-pressed={on}
													onClick={() => setKind(c.value as any)}>
													{c.icon}
													<Text fontSize='11px' lineHeight='1.2' textAlign='center' lineClamp={1}>
														{c.title} ({c.n})
													</Text>
												</Flex>
											);
										})}
								</Flex>
							)}
							{all.length > 1 && (
								<SegmentGroup.Root
									display={{ base: 'none', md: 'inline-flex' }}
									size='sm'
									value={kind}
									onValueChange={d => setKind((d.value as any) || 'all')}
									w='fit-content'>
									<SegmentGroup.Indicator />
									<SegmentGroup.Items
										items={[
											{ value: 'all', label: `All (${all.length})` },
											...TYPES.map(t => ({ value: t.value, label: `${t.title} (${all.filter(p => p.type === t.value).length})` })),
										]}
									/>
								</SegmentGroup.Root>
							)}
							<Flex
								align='center'
								gap={2}
								px={3}
								h='32px'
								w={{ base: 'full', md: '260px' }}
								ml={{ md: 'auto' }}
								borderWidth='1px'
								borderColor='border'
								borderRadius='full'
								color='fg.muted'>
								<Search size={14} />
								<Input
									size='sm'
									variant='flushed'
									border='none'
									h='full'
									px={0}
									color='fg'
									css={{ '--focus-color': 'transparent' }}
									aria-label='Search projects'
									placeholder='Search projects'
									value={q}
									onChange={e => setQ(e.target.value)}
									onKeyDown={e => {
										if (e.key === 'Escape') setQ('');
										// Enter opens the only match.
										if (e.key === 'Enter' && projects.length === 1 && projects[0].isActive !== false) openCard(projects[0]);
									}}
								/>
								{q && (
									<Box
										as='button'
										aria-label='Clear the search'
										display='flex'
										onClick={() => setQ('')}>
										<X size={14} />
									</Box>
								)}
							</Flex>
						</Flex>
					)}
					{isLoading ? (
						<Grid
							templateColumns='repeat(auto-fill, minmax(240px, 1fr))'
							gap={3}>
							{[0, 1, 2].map(i => (
								<Skeleton
									key={i}
									h='150px'
									borderRadius='lg'
								/>
							))}
						</Grid>
					) : pinned.length ? (
						<Flex
							direction='column'
							gap={5}>
							<Box>
								<GroupLabel icon={<Pin size={13} />}>Pinned</GroupLabel>
								{cards(pinned)}
							</Box>
							{others.length > 0 && (
								<Box>
									<GroupLabel>All projects</GroupLabel>
									{cards(others)}
								</Box>
							)}
						</Flex>
					) : projects.length ? (
						cards(projects)
					) : needle && all.length ? (
						<Text
							fontSize='13.5px'
							color='fg.muted'
							py={6}
							textAlign='center'>
							No project matches “{q.trim()}”{kind !== 'all' ? ' in this kind' : ''}.
						</Text>
					) : (
						<Flex
							direction='column'
							align='center'
							textAlign='center'
							gap={2}
							py={10}
							px={4}
							borderWidth='1px'
							borderStyle='dashed'
							borderColor='border'
							borderRadius='2xl'>
							<Center
								boxSize='44px'
								borderRadius='full'
								bg='bg.muted'
								color='fg.muted'>
								<Boxes size={20} />
							</Center>
							<Text
								fontSize='14px'
								fontWeight='600'>
								No projects yet
							</Text>
							<Text
								fontSize='13px'
								color='fg.muted'
								maxW='360px'>
								A project is an app, a website, an API or a store: its own models, pages, sidebar and dashboard.
							</Text>
							{canCreate && (
								<Button
									mt={2}
									size='sm'
									onClick={() => create()}>
									<Plus size={15} />
									Create your first project
								</Button>
							)}
						</Flex>
					)}
				</CardSection>
			)}
			{/* Projects in this account's other organizations, under their names (WO-47). */}
			<OtherOrgProjects />
			<Workspaces />
		</Flex>
	);
};

/** A small heading over one group of cards: Pinned, All projects. */
const GroupLabel: FC<{ icon?: ReactNode; children: ReactNode }> = ({ icon, children }) => (
	<Flex
		align='center'
		gap={1.5}
		mb={2}
		fontSize='12px'
		fontWeight='600'
		color='fg.muted'
		textTransform='uppercase'
		letterSpacing='0.04em'>
		{icon}
		{children}
	</Flex>
);

export const labelCss: any = { fontSize: '13px', fontWeight: '600', m: 0 };
export const helperCss: any = { fontSize: '12px', color: 'fg.muted', m: 0 };

export default ProjectsBoard;
