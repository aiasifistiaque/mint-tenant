'use client';

import { FC, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Field, Flex, Grid, Input, Link, Skeleton, Text, Textarea } from '@chakra-ui/react';
import { ExternalLink, Link2 } from 'lucide-react';
import {
	Dialog,
	DialogBody,
	DialogCloseButton,
	DialogFooter,
	DialogHeader,
	DiscardButton,
	Layout,
	useChangeProjectAddressMutation,
	useGetTenantProjectQuery,
	useLazyCheckProjectAddressQuery,
	useUpdateProjectMutation,
} from '@/components/library';
import { CopyValue, EmptyState, Panel, date } from '@/components/library/cl';
import { styles } from '@/components/library/config';
import { useWorkspace } from '@/components/library/tenant';
import { openProject } from '@/components/library/tenant/useWorkspace';
import { AddressField, SPACE_DOMAIN } from '@/components/library/tenant/ProjectWizard';
import GuideLink from '@/components/library/tenant/GuideLink';
import BusinessFields, { Business, EMPTY_BUSINESS } from '@/components/library/tenant/BusinessDetails';
import { API_ORIGIN, IS_TENANT_PANEL, projectHref } from '@/components/library/config/lib/constants/panel';
import { useProjectKey } from '@/components/library/tenant/useProjectKey';
import type { ProjectAddressCheck, TenantProject } from '@/components/library/store/services/tenantApi';

/**
 * A project's settings (tenant panel, inside a project): what it is — kind,
 * address, who made it, its members (WO-48) — its name and description, and
 * its business details — logo, address, phone… — that its invoices and
 * receipts print (backend docs/pdf-templates D14). A new project starts with
 * the organization's; these are the project's own. Everyone in the project
 * sees them; `manage-projects` changes them.
 */

const errorText = (e: any) => e?.data?.message || 'Something went wrong — try again.';
const labelCss: any = { fontSize: '13px', fontWeight: '600', m: 0 };

/** Save, with what came of it. */
const SaveRow: FC<{ saving: boolean; error: any; saved: boolean; savedText?: ReactNode; disabled?: boolean }> = ({ saving, error, saved, savedText = 'Saved', disabled }) => (
	<Flex
		align='center'
		justify='flex-end'
		gap={3}>
		{error && (
			<Text
				fontSize='13px'
				color='red.fg'>
				{errorText(error)}
			</Text>
		)}
		{saved && (
			<Text
				fontSize='13px'
				color='fg.muted'>
				{savedText}
			</Text>
		)}
		<Button
			type='submit'
			size='sm'
			loading={saving}
			disabled={disabled}>
			Save
		</Button>
	</Flex>
);

const KIND: Record<string, string> = { app: 'App', website: 'Website', api: 'API' };

/** One line of About: a label, and what it is. */
const Fact: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
	<>
		<Text
			fontSize='13px'
			color='fg.muted'>
			{label}
		</Text>
		<Box
			fontSize='13px'
			minW={0}>
			{children}
		</Box>
	</>
);

/** What the project is, read-only (WO-48): kind, API, who made it and when, members, models, media, template. */
const About: FC<{ project: TenantProject }> = ({ project: p }) => {
	const api = `${API_ORIGIN}/public/api`;
	// The project key names the project on it (docs/api-builder D14).
	const apiKey = useProjectKey();
	const link = (href: string, text: ReactNode) => (
		<Link
			asChild
			color='fg'
			textDecoration='underline'
			textUnderlineOffset='3px'>
			<NextLink href={projectHref(href)}>{text}</NextLink>
		</Link>
	);
	return (
		<Panel
			title='About this project'
			subtitle={p.organizationName ? `In ${p.organizationName}` : undefined}
			actions={<GuideLink section='project-settings' />}>
			<Grid
				templateColumns={{ base: '1fr', sm: '160px 1fr' }}
				columnGap={4}
				rowGap={{ base: 1, sm: 3 }}
				alignItems='center'>
				<Fact label='Kind'>{KIND[p.type] || 'App'}{p.isActive ? '' : ' · archived'}</Fact>
				<Fact label='Public API'>
					<CopyValue value={api} />
				</Fact>
				<Fact label='Project key'>
					<CopyValue value={apiKey} />
				</Fact>
				{p.type === 'website' && (
					<Fact label='Domains'>{p.domains?.length ? p.domains.join(', ') : <Text color='fg.muted'>None yet — add them in Site setup</Text>}</Fact>
				)}
				<Fact label='Members'>{link('/project-people', `${p.people ?? '—'} ${p.people === 1 ? 'person opens' : 'people open'} it`)}</Fact>
				<Fact label='Models'>{link('/model-builder', `${p.models ?? 0} model${p.models === 1 ? '' : 's'}`)}</Fact>
				<Fact label='Media library'>{p.mediaScope === 'organization' ? 'Shared with the organization' : 'Its own'}</Fact>
				{p.fromTemplate && (
					<Fact label='Built from'>
						{p.fromTemplate.name}
						{p.fromTemplate.version ? ` (version ${p.fromTemplate.version})` : ''}
					</Fact>
				)}
				<Fact label='Created'>
					{p.createdAt ? date(p.createdAt) : '—'}
					{p.createdBy?.name ? ` by ${p.createdBy.name}` : ''}
				</Fact>
				{p.updatedAt && <Fact label='Last changed'>{date(p.updatedAt)}</Fact>}
			</Grid>
		</Panel>
	);
};

/** A date as people say it: 5 January 2027. */
const longDate = (v?: string) => (v ? new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/**
 * Its addresses (backend docs/spaces SP-07): its own panel, <address>.mintapp.dev, where its panel users sign in, and
 * its place in this tenant panel, /<address>. One name makes both; it can change once a month. Old links keep
 * leading here and no other project can take an old address.
 */
const Addresses: FC<{ project: TenantProject; editable: boolean }> = ({ project: p, editable }) => {
	const [open, setOpen] = useState(false);
	const origin = typeof window === 'undefined' ? '' : window.location.origin;
	const next = p.nextAddressChangeAt;
	return (
		<Panel
			title='Addresses'
			subtitle='Where this project opens. One name makes both, and you can change it once a month.'
			actions={<GuideLink section='project-address' />}>
			<Flex
				direction='column'
				gap={4}>
				<Grid
					templateColumns={{ base: '1fr', sm: '160px 1fr' }}
					columnGap={4}
					rowGap={{ base: 1, sm: 3 }}
					alignItems='center'>
					<Fact label='Panel'>
						{p.spaceUrl ? (
							<Flex
								align='center'
								gap={2}
								minW={0}>
								<Box
									flex='1'
									minW={0}>
									<CopyValue value={p.spaceUrl} />
								</Box>
								<Button
									asChild
									size='xs'
									variant='outline'
									flexShrink={0}>
									<a
										href={p.spaceUrl}
										target='_blank'
										rel='noreferrer'>
										Open <ExternalLink size={13} />
									</a>
								</Button>
							</Flex>
						) : (
							<Text color='fg.muted'>None — this address is too long to be one. Change it to get one.</Text>
						)}
					</Fact>
					<Fact label=''>
						<Text
							fontSize='12.5px'
							color='fg.muted'
							mt={{ base: 0, sm: -2 }}>
							Its panel users sign in here. Only this project’s logins work at this address.
						</Text>
					</Fact>
					<Fact label='Tenant panel'>
						<CopyValue value={`${origin}/${p.publicSlug}`} />
					</Fact>
					{!!p.previousSlugs?.length && (
						<Fact label='Old addresses'>
							<Text color='fg.muted'>
								{p.previousSlugs.join(', ')} — old links still lead here, and no other project can take them.
							</Text>
						</Fact>
					)}
				</Grid>
				{editable && (
					<Flex
						align='center'
						justify='flex-end'
						gap={3}
						wrap='wrap'>
						<Text
							fontSize='13px'
							color='fg.muted'>
							{next
								? `Changed on ${longDate(p.addressChangedAt)}. You can change it again on ${longDate(next)}.`
								: p.addressChangedAt
								? `Last changed on ${longDate(p.addressChangedAt)}.`
								: 'You can change it once a month.'}
						</Text>
						<Button
							size='sm'
							variant='outline'
							disabled={!!next || p.isActive === false}
							onClick={() => setOpen(true)}>
							Change address
						</Button>
					</Flex>
				)}
			</Flex>
			{open && (
				<ChangeAddressDialog
					project={p}
					onClose={() => setOpen(false)}
				/>
			)}
		</Panel>
	);
};

/** Pick a new address, checked as it's typed; on save the panel reopens at it. */
const ChangeAddressDialog: FC<{ project: TenantProject; onClose: () => void }> = ({ project: p, onClose }) => {
	const [value, setValue] = useState('');
	const [check, setCheck] = useState<ProjectAddressCheck>();
	const [checking, setChecking] = useState(false);
	const [runCheck] = useLazyCheckProjectAddressQuery();
	const [change, { isLoading, error, reset }] = useChangeProjectAddressMutation();
	const final = value.replace(/-+$/, '');
	const same = final === p.publicSlug;

	// Asked 300 ms after the last key, as in New project.
	const latest = useRef('');
	useEffect(() => {
		latest.current = final;
		reset();
		if (!final || same) {
			setCheck(undefined);
			setChecking(false);
			return;
		}
		setChecking(true);
		const t = setTimeout(async () => {
			const res = await runCheck({ value: final, project: p._id }, false);
			if (latest.current !== final) return;
			if (res.data) setCheck(res.data);
			setChecking(false);
		}, 300);
		return () => clearTimeout(t);
	}, [final]);

	const ok = !!check && check.address === final && check.available && !checking && !same;
	const submit = async (e?: FormEvent) => {
		e?.preventDefault();
		if (!ok) return;
		const res = await change({ id: p._id, address: final });
		if ('data' in res && res.data) return openProject(res.data.publicSlug, '/project-settings');
		const err: any = (res as any).error;
		if (err?.data?.code === 'address_taken') setCheck({ address: final, available: false, reason: err.data.message, suggestion: err.data.suggestion });
	};

	return (
		<Dialog
			isOpen
			onClose={onClose}
			size='sm'
			forceModal>
			<DialogHeader
				divider
				icon={<Link2 size={17} strokeWidth={1.75} />}
				description={`Now ${p.publicSlug}.${SPACE_DOMAIN}. You can change it once a month.`}>
				Change the address
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<form
					id='change-address'
					onSubmit={submit}>
					<Flex
						direction='column'
						gap={4}>
						<AddressField
							value={value}
							onChange={setValue}
							check={check}
							checking={checking}
						/>
						{same && (
							<Text
								fontSize='12.5px'
								color='fg.muted'
								mt={-3}>
								That’s its address now.
							</Text>
						)}
						<Box
							fontSize='13px'
							color='fg.muted'
							borderWidth='1px'
							borderColor='border'
							borderRadius='md'
							bg='bg.subtle'
							px={3}
							py={2.5}>
							<Text
								fontWeight='600'
								color='fg'
								m={0}
								mb={1}>
								What changes
							</Text>
							<Box
								as='ul'
								pl={4}
								m={0}
								listStyleType='disc'
								css={{ '& li': { marginTop: '2px', display: 'list-item' } }}>
								<li>Its panel moves to the new address. Panel users sign in again there.</li>
								<li>Its pages here move to /{final || 'new-address'}/….</li>
								<li>Old links still work and lead to the new address. No other project can take the old one.</li>
								<li>The next change can be made after 30 days.</li>
							</Box>
						</Box>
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
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button
					{...(styles.MODAL_BUTTON as any)}
					type='submit'
					form='change-address'
					disabled={!ok}
					loading={isLoading}>
					Change address
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

const AddressesPanel: FC<{ id: string; editable: boolean }> = ({ id, editable }) => {
	const { data } = useGetTenantProjectQuery(id);
	return data ? (
		<Addresses
			project={data}
			editable={editable}
		/>
	) : null;
};

const General: FC<{ id: string; editable: boolean }> = ({ id, editable }) => {
	const { data: project } = useGetTenantProjectQuery(id);
	const [save, { isLoading, error, isSuccess, reset }] = useUpdateProjectMutation();
	const [name, setName] = useState('');
	const [description, setDescription] = useState('');
	useEffect(() => {
		if (!project) return;
		setName(project.name);
		setDescription(project.description || '');
	}, [project?._id, project?.name, project?.description]);

	if (!project)
		return (
			<Panel title='Project'>
				<Skeleton h='120px' />
			</Panel>
		);

	const submit = async (e: FormEvent) => {
		e.preventDefault();
		await save({ id, name: name.trim(), description: description.trim() });
	};
	return (
		<Panel
			title='Name and description'
			actions={<GuideLink section='project-settings' />}>
			<form onSubmit={submit}>
				<fieldset disabled={!editable}>
					<Flex
						direction='column'
						gap={4}>
						<Field.Root required>
							<Field.Label {...labelCss}>Name</Field.Label>
							<Input
								size='sm'
								maxLength={80}
								value={name}
								onChange={e => {
									reset();
									setName(e.target.value);
								}}
							/>
						</Field.Root>
						<Field.Root>
							<Field.Label {...labelCss}>Description</Field.Label>
							<Textarea
								size='sm'
								rows={2}
								maxLength={500}
								value={description}
								onChange={e => {
									reset();
									setDescription(e.target.value);
								}}
							/>
						</Field.Root>
						{editable && (
							<SaveRow
								saving={isLoading}
								error={error}
								saved={isSuccess}
								disabled={!name.trim()}
							/>
						)}
					</Flex>
				</fieldset>
			</form>
		</Panel>
	);
};

const BusinessPanel: FC<{ id: string; editable: boolean }> = ({ id, editable }) => {
	const { data: project } = useGetTenantProjectQuery(id);
	const [save, { isLoading, error, isSuccess, reset }] = useUpdateProjectMutation();
	const [b, setB] = useState<Business>(EMPTY_BUSINESS);
	useEffect(() => {
		if (project?.business) setB({ ...EMPTY_BUSINESS, ...project.business });
	}, [project?._id, JSON.stringify(project?.business)]);

	if (!project) return null;
	return (
		<Panel
			title='Business details'
			subtitle='Your logo, address and contacts — what this project’s invoices, bills and receipts print.'
			actions={<GuideLink section='project-settings' />}>
			<form
				onSubmit={async e => {
					e.preventDefault();
					await save({ id, business: b });
				}}>
				<Flex
					direction='column'
					gap={4}>
					<BusinessFields
						value={b}
						disabled={!editable}
						onChange={v => {
							reset();
							setB(v);
						}}
					/>
					{editable && (
						<SaveRow
							saving={isLoading}
							error={error}
							saved={isSuccess}
							savedText='Saved — every PDF prints these now'
						/>
					)}
				</Flex>
			</form>
		</Panel>
	);
};

const AboutPanel: FC<{ id: string }> = ({ id }) => {
	const { data } = useGetTenantProjectQuery(id);
	return data ? <About project={data} /> : <Skeleton h='200px' />;
};

export default function ProjectSettingsPage() {
	const { project, can, isLoading } = useWorkspace();
	const editable = can('manage-projects');
	return (
		<Layout
			title='Project settings'
			path='project-settings'>
			<Flex
				direction='column'
				gap={4}
				pt={2}>
				{!IS_TENANT_PANEL || (!isLoading && !project) ? (
					<EmptyState
						title='Open a project first'
						description='Each project keeps its own settings.'
					/>
				) : !project ? (
					<Skeleton h='240px' />
				) : !editable ? (
					// Only for those who can change it (WO-50) — hidden from the sidebar for everyone else.
					<EmptyState
						title='For people who manage this project'
						description='The owner, admins and roles that can manage projects see and change its settings.'
					/>
				) : (
					<>
						<AboutPanel id={project._id} />
						<AddressesPanel
							id={project._id}
							editable={editable}
						/>
						<General
							id={project._id}
							editable={editable}
						/>
						<BusinessPanel
							id={project._id}
							editable={editable}
						/>
					</>
				)}
			</Flex>
		</Layout>
	);
}
