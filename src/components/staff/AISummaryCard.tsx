'use client';

import React from 'react';
import { Sparkles, Stethoscope, Activity, CheckCircle2, Loader2 } from 'lucide-react';
import { aiService } from '@/services/aiService';

interface AISummaryCardProps {
    consultationText: string;
    loading?: boolean;
}

type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export const AISummaryCard: React.FC<AISummaryCardProps> = ({ consultationText, loading }) => {
    const [analysis, setAnalysis] = React.useState<{
        chiefComplaint: string;
        detectedSymptoms: string[];
        riskLevel: RiskLevel;
        suggestedActions: string[];
    }>({
        chiefComplaint: 'Analyzing...',
        detectedSymptoms: [],
        riskLevel: 'LOW',
        suggestedActions: []
    });
    const [isAnalyzing, setIsAnalyzing] = React.useState(false);

    React.useEffect(() => {
        let isMounted = true;

        const performAnalysis = async () => {
            if (!consultationText) return;

            setIsAnalyzing(true);
            try {
                const result = await aiService.analyzeConsultation(consultationText);
                if (isMounted) {
                    setAnalysis(result);
                }
            } catch (error) {
                if (isMounted) {
                    setAnalysis({
                        chiefComplaint: 'Analysis Unavailable',
                        detectedSymptoms: [],
                        riskLevel: 'LOW',
                        suggestedActions: [(error as Error).message || 'Service temporarily unavailable']
                    });
                }
            } finally {
                if (isMounted) setIsAnalyzing(false);
            }
        };

        performAnalysis();

        return () => { isMounted = false; };
    }, [consultationText]);

    const isLoading = loading || isAnalyzing;

    if (isLoading) {
        return (
            <div className="bg-gradient-to-br from-indigo-50/80 to-white p-6 rounded-3xl border border-indigo-100 animate-pulse space-y-4">
                <div className="flex items-center gap-2.5">
                    <Loader2 className="text-indigo-500 animate-spin" size={20} />
                    <div className="h-4 w-36 bg-indigo-200/70 rounded-lg" />
                </div>
                <div className="space-y-2.5">
                    <div className="h-3.5 w-full bg-indigo-100 rounded" />
                    <div className="h-3.5 w-2/3 bg-indigo-100 rounded" />
                </div>
            </div>
        );
    }

    const priorityStyle =
        analysis.riskLevel === 'HIGH'
            ? 'bg-red-50 text-red-700 border-red-200'
            : analysis.riskLevel === 'MEDIUM'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200';

    return (
        <div className="bg-gradient-to-br from-indigo-50/40 via-white to-white p-5 sm:p-6 rounded-3xl border border-indigo-100 shadow-sm relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <h3 className="font-bold text-indigo-950 flex items-center gap-2.5 text-base">
                    <span className="bg-indigo-100/80 text-indigo-600 p-2 rounded-xl border border-indigo-200/60">
                        <Sparkles size={16} />
                    </span>
                    Medlud AI Clinical Insight
                </h3>
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100 text-[10px] font-bold text-indigo-600 uppercase tracking-wide">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse" />
                        Live
                    </span>
                    <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border uppercase tracking-wide ${priorityStyle}`}>
                        {analysis.riskLevel} Priority
                    </span>
                </div>
            </div>

            <div className="space-y-4">
                <div className="bg-white p-4 rounded-2xl border border-indigo-100/70">
                    <label className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-1.5 block">
                        Chief Complaint
                    </label>
                    <p className="font-bold text-text-primary flex items-center gap-2 text-sm">
                        <Stethoscope size={16} className="text-indigo-400 shrink-0" />
                        {analysis.chiefComplaint}
                    </p>
                </div>

                <div>
                    <label className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-2 block ml-1">
                        Detected Clinical Markers
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                        {analysis.detectedSymptoms.length > 0 ? (
                            analysis.detectedSymptoms.map((sym, idx) => (
                                <span
                                    key={idx}
                                    className="bg-white border border-indigo-100 text-indigo-700 text-xs font-semibold px-3 py-1 rounded-full shadow-xs"
                                >
                                    {sym}
                                </span>
                            ))
                        ) : (
                            <span className="text-text-secondary text-xs italic ml-1">
                                Awaiting more clinical data...
                            </span>
                        )}
                    </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-indigo-100/80">
                    <label className="text-[10px] font-extrabold text-indigo-900 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                        <Activity size={13} className="text-indigo-600" />
                        AI Clinical Recommendations
                    </label>
                    <ul className="space-y-2">
                        {analysis.suggestedActions.map((action, idx) => (
                            <li key={idx} className="text-xs sm:text-sm text-text-secondary font-medium flex items-start gap-2.5 leading-relaxed">
                                <CheckCircle2 size={14} className="text-emerald-500 mt-0.5 shrink-0" />
                                <span>{action}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            <div className="mt-4 pt-3 border-t border-indigo-100/70 flex items-center justify-center gap-1.5">
                <Sparkles size={11} className="text-indigo-400" />
                <p className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wider">
                    Decision support only — clinician judgment applies
                </p>
            </div>
        </div>
    );
};
