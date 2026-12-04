import React, { useEffect, useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { DifferentiationTier } from '../../types/database';

export const StudentMaterialsPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [tier, setTier] = useState<DifferentiationTier>('core');
  const [packs, setPacks] = useState<{ id: string; subject: string; topic: string; className: string; activities: { tier: DifferentiationTier; content: { instructions?: string; task?: string } }[] }[]>([]);
  const [files, setFiles] = useState<{ id: string; title: string; material_type: string; tier: string; storage_bucket: string | null; storage_path: string | null }[]>([]);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setPacks([
          {
            id: 'p1',
            subject: 'Biology',
            topic: 'Photosynthesis',
            className: 'Biology 10A',
            activities: [
              { tier: 'support', content: { instructions: 'Use a labelled diagram & word bank.', task: 'Label inputs and outputs.' } },
              { tier: 'core', content: { instructions: 'Complete the standard explanation.', task: 'Explain the role of light.' } },
              { tier: 'challenge', content: { instructions: 'Apply to a new situation.', task: 'Predict low-light effects and justify.' } },
            ],
          },
        ]);
        return;
      }
      if (!supabase || !profile) return;
      const [pRes, mRes] = await Promise.all([
        supabase
          .from('lesson_packs')
          .select('id, subject, topic, classes(name), differentiated_activities(tier, content)')
          .eq('status', 'published'),
        supabase
          .from('materials')
          .select('id, title, material_type, tier, storage_bucket, storage_path')
          .eq('status', 'published'),
      ]);

      if (pRes.data) {
        setPacks(
          pRes.data.map((p) => ({
            id: p.id,
            subject: p.subject,
            topic: p.topic,
            className: (p.classes as unknown as { name?: string } | null)?.name || 'Class',
            activities: (p.differentiated_activities || []) as unknown as { tier: DifferentiationTier; content: { instructions?: string; task?: string } }[],
          }))
        );
      }
      if (mRes.data) setFiles(mRes.data);
    };
    void load();
  }, [profile?.id, isDemoMode]);

  const downloadFile = async (bucket: string, path: string) => {
    if (!supabase) return;
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Study Materials</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Approved resources published by your teachers. Switch tiers to view Support, Core, or Challenge practice.
          </p>
        </div>

        <div className="inline-flex p-gutter-xs rounded-md bg-light-surface-container-low border border-light-outline-variant w-fit">
          {(['support', 'core', 'challenge'] as DifferentiationTier[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTier(t)}
              className={`px-gutter-md py-gutter-xs rounded font-label text-label-md capitalize ${
                tier === t
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {packs.map((p) => {
          const act = p.activities.find((a) => a.tier === tier);
          return (
            <div key={p.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-light-tertiary">{p.className} • {p.subject}</span>
              <h2 className="font-title text-title-md">{p.topic}</h2>
              {act ? (
                <div className="p-gutter-md rounded bg-light-surface-container-low text-body-sm flex flex-col gap-gutter-xs">
                  <div><strong>Instructions:</strong> {act.content.instructions}</div>
                  <div><strong>Task:</strong> {act.content.task}</div>
                </div>
              ) : (
                <p className="text-body-sm text-light-on-surface-variant">No {tier} activity published.</p>
              )}
            </div>
          );
        })}

        {files.map((f) => (
          <div key={f.id} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-title text-title-md">{f.title}</h2>
              <div className="text-body-sm text-light-on-surface-variant">{f.material_type} • Tier: {f.tier}</div>
            </div>
            {f.storage_bucket && f.storage_path && (
              <button
                type="button"
                onClick={() => downloadFile(f.storage_bucket!, f.storage_path!)}
                className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Download
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
};
