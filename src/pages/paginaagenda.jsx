import React from 'react';
import PageShell from '../common/PageShell.jsx';
import AgendaWorkspace from '../components/agenda2/AgendaWorkspace.jsx';

export default function AgendaPage() {
    return (
        <PageShell maxWidth="max-w-[1500px]" className="agenda2-page-shell cjm-phase5c-agenda">
            <AgendaWorkspace initialTab="hoy" />
        </PageShell>
    );
}
