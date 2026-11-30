'use client';

import { useEffect, useState } from 'react';
import { NextPage } from 'next';
import { Layout } from '@/components/library';
import ProjectWizard from '@/components/library/tenant/ProjectWizard';
import type { ProjectType } from '@/components/library/store/services/tenantApi';

const KINDS: ProjectType[] = ['app', 'website', 'api', 'ecommerce', 'accounting'];

/** New project, in steps (backend docs/spaces SP-04). `?type=website` opens with that kind picked. */
const NewProjectPage: NextPage = () => {
	const [type, setType] = useState<ProjectType>();
	useEffect(() => {
		const t = new URLSearchParams(window.location.search).get('type') as ProjectType;
		if (KINDS.includes(t)) setType(t);
	}, []);
	return (
		<Layout
			title='New project'
			path='projects'>
			<ProjectWizard initialType={type} />
		</Layout>
	);
};

export default NewProjectPage;
