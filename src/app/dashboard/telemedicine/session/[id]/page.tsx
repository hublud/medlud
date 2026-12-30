import React from 'react';
import { UnifiedSessionRoom } from '@/components/telemedicine/UnifiedSessionRoom';

export default async function ConsultationSessionPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;

    return (
        <div className="min-h-screen bg-background">
            <div className="max-w-5xl mx-auto px-2 sm:px-4 py-3 sm:py-6">
                <UnifiedSessionRoom consultationId={id} />
            </div>
        </div>
    );
}
