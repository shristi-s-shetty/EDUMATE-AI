import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS } from '../../lib/demoStore';
import { StatusBadge } from '../../components/StatusBadge';
import type { MaterialTier, MaterialType } from '../../types/database';

interface LibraryMaterial {
  id: string;
  class_id: string;
  className: string;
  title: string;
  material_type: MaterialType;
  tier: MaterialTier;
  status: string;
  content_text: string | null;
}

export const MaterialsLibraryPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [materials, setMaterials] = useState<LibraryMaterial[]>([]);
  const [packs, setPacks] = useState<{ id: string; topic: string; subject: string; status: string }[]>([]);

  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [materialType, setMaterialType] = useState<MaterialType>('notes');
  const [tier, setTier] = useState<MaterialTier>('core');
  const [contentText, setContentText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    if (isDemoMode) {
      setClasses([{ id: DEMO_IDS.classId, name: 'Biology 10A' }]);
      setClassId(DEMO_IDS.classId);
      setPacks([{ id: DEMO_IDS.packId, topic: 'Photosynthesis', subject: 'Biology', status: 'published' }]);
      setMaterials([
        {
          id: 'm-1',
          class_id: DEMO_IDS.classId,
          className: 'Biology 10A',
          title: 'Photosynthesis Revision Summary',
          material_type: 'notes',
          tier: 'support',
          status: 'published',
          content_text: 'Plants use light energy, carbon dioxide, and water to produce glucose and oxygen.',
        },
      ]);
      return;
    }

    if (!supabase || !profile) return;
    const [clsRes, matRes, packRes] = await Promise.all([
      supabase.from('classes').select('id, name').eq('teacher_id', profile.id),
      supabase.from('materials').select('*, classes(name)').eq('teacher_id', profile.id).order('created_at', { ascending: false }),
      supabase.from('lesson_packs').select('id, topic, subject, status').eq('teacher_id', profile.id).order('created_at', { ascending: false }),
    ]);

    if (clsRes.data) {
      setClasses(clsRes.data);
      if (!classId && clsRes.data.length > 0) setClassId(clsRes.data[0].id);
    }
    if (matRes.data) {
      setMaterials(
        matRes.data.map((m) => ({
          id: m.id,
          class_id: m.class_id,
          className: (m.classes as unknown as { name?: string } | null)?.name || 'Class',
          title: m.title,
          material_type: m.material_type,
          tier: m.tier,
          status: m.status,
          content_text: m.content_text,
        }))
      );
    }
    if (packRes.data) setPacks(packRes.data);
  };

  useEffect(() => {
    void load();
  }, [profile?.id, isDemoMode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !title.trim() || !profile) return;
    setNotice(null);

    if (isDemoMode) {
      setMaterials((prev) => [
        {
          id: `demo-${Date.now()}`,
          class_id: classId,
          className: 'Biology 10A',
          title: title.trim(),
          material_type: materialType,
          tier,
          status: 'draft',
          content_text: contentText,
        },
        ...prev,
      ]);
      setTitle('');
      setContentText('');
      return;
    }

    if (!supabase) return;
    const { error } = await supabase.from('materials').insert({
      class_id: classId,
      teacher_id: profile.id,
      title: title.trim(),
      material_type: materialType,
      tier,
      content_text: contentText.trim() || null,
      status: 'draft',
    });

    if (error) setNotice(error.message);
    else {
      setTitle('');
      setContentText('');
      setNotice('Draft material saved. Approve & publish when ready.');
      await load();
    }
  };

  const setStatus = async (id: string, next: 'approved' | 'published') => {
    if (isDemoMode) {
      setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, status: next } : m)));
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from('materials').update({ status: next }).eq('id', id);
    if (error) setNotice(error.message);
    else await load();
  };

  return (
    <>
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Materials Library</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Create, edit, approve, and publish notes, topic summaries, worksheets, revision materials, and homework.
        </p>
      </div>

      {notice && (
        <div className="p-gutter-md rounded-md bg-blue-tint text-on-blue-tint font-body text-body-sm">{notice}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-sm text-light-on-surface">Create Study Material Draft</h2>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Class</span>
            <select
              className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Title</span>
            <input
              className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Photosynthesis Revision Notes"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Type</span>
              <select
                className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value as MaterialType)}
              >
                <option value="notes">Notes / Summary</option>
                <option value="worksheet">Worksheet</option>
                <option value="handout">Revision / Handout</option>
                <option value="slides">Slides</option>
                <option value="other">Homework / Other</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Differentiation Tier</span>
              <select
                className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                value={tier}
                onChange={(e) => setTier(e.target.value as MaterialTier)}
              >
                <option value="all">All Students</option>
                <option value="support">Support</option>
                <option value="core">Core</option>
                <option value="challenge">Challenge</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md">Content / Instructions</span>
            <textarea
              rows={4}
              className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              placeholder="Write or paste study notes, homework instructions, or revision prompts..."
            />
          </label>

          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90"
          >
            Save Draft Material
          </button>
        </form>

        <div className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Lesson Packs &amp; Tiered Activities</h2>
            {packs.map((p) => (
              <div
                key={p.id}
                className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm"
              >
                <div>
                  <strong className="font-title text-title-md">{p.subject}: {p.topic}</strong>
                  <div className="font-body text-body-sm text-light-on-surface-variant">Support • Core • Challenge</div>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <StatusBadge status={p.status} />
                  <Link
                    to={`/teacher/materials/${p.id}`}
                    className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
                  >
                    Open Editor
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Notes, Worksheets &amp; Homework</h2>
            {materials.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">No standalone materials created yet.</p>
            ) : (
              materials.map((m) => (
                <div key={m.id} className="p-gutter-md rounded border border-light-outline-variant flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <strong className="font-title text-title-md">{m.title}</strong>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant">
                    {m.className} • {m.material_type} • Tier: {m.tier}
                  </div>
                  {m.content_text && <p className="font-body text-body-sm text-light-on-surface">{m.content_text}</p>}
                  <div className="flex gap-gutter-sm pt-1">
                    {m.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => setStatus(m.id, 'approved')}
                        className="px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md"
                      >
                        Approve
                      </button>
                    )}
                    {m.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => setStatus(m.id, 'published')}
                        className="px-gutter-sm py-gutter-xs rounded bg-success text-on-success font-label text-label-md"
                      >
                        Publish
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
};
