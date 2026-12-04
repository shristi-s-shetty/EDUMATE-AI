import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Copy, RefreshCw, Upload, UserMinus } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS, generateJoinCode } from '../../lib/demoStore';
import { StatusBadge } from '../../components/StatusBadge';
import type { AttendanceStatus, MaterialTier, MaterialType } from '../../types/database';

interface ClassInfo {
  id: string;
  name: string;
  subject: string;
  education_level: string;
  join_code: string;
}

interface RosterMember {
  id: string;
  student_id: string;
  status: string;
  display_name: string;
}

interface MaterialItem {
  id: string;
  title: string;
  material_type: MaterialType;
  tier: MaterialTier;
  status: string;
  storage_bucket: string | null;
  storage_path: string | null;
}

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  status: string;
  is_pinned: boolean;
}

export const TeacherClassDetailPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const { profile, isDemoMode } = useAuth();

  const [tab, setTab] = useState<'roster' | 'materials' | 'announcements' | 'attendance'>('roster');
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceStatus>>({});

  // Upload material form
  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<MaterialType>('worksheet');
  const [matTier, setMatTier] = useState<MaterialTier>('all');
  const [matBucket, setMatBucket] = useState<'learning-materials' | 'worksheets-pdfs' | 'teacher-resources'>('worksheets-pdfs');
  const [matFile, setMatFile] = useState<File | null>(null);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = async () => {
    if (!classId) return;
    if (isDemoMode) {
      setClassInfo({
        id: classId,
        name: 'Biology 10A',
        subject: 'Biology',
        education_level: 'Secondary',
        join_code: 'BIO10A7K',
      });
      setRoster([
        { id: 'm1', student_id: DEMO_IDS.studentId, status: 'active', display_name: 'Amina Patel (Sample)' },
        { id: 'm2', student_id: '33333333-3333-4333-8333-333333333333', status: 'active', display_name: 'Lucas Rivera (Sample)' },
      ]);
      setMaterials([
        {
          id: 'mat1',
          title: 'Photosynthesis Labelled Worksheet (PDF)',
          material_type: 'worksheet',
          tier: 'support',
          status: 'published',
          storage_bucket: 'worksheets-pdfs',
          storage_path: `${classId}/photosynthesis-support.pdf`,
        },
      ]);
      setAnnouncements([
        {
          id: 'ann1',
          title: 'Quiz Opens This Week',
          body: 'Review the Support/Core/Challenge Photosynthesis pack before Friday.',
          status: 'published',
          is_pinned: true,
        },
      ]);
      return;
    }

    if (!supabase) return;
    const [clsRes, memRes, matRes, annRes, attRes] = await Promise.all([
      supabase.from('classes').select('id, name, subject, education_level, join_code').eq('id', classId).single(),
      supabase
        .from('class_members')
        .select('id, student_id, status, profiles(display_name)')
        .eq('class_id', classId)
        .eq('status', 'active'),
      supabase
        .from('materials')
        .select('id, title, material_type, tier, status, storage_bucket, storage_path')
        .eq('class_id', classId)
        .order('created_at', { ascending: false }),
      supabase
        .from('announcements')
        .select('id, title, body, status, is_pinned')
        .eq('class_id', classId)
        .order('created_at', { ascending: false }),
      supabase
        .from('attendance_records')
        .select('student_id, status')
        .eq('class_id', classId)
        .eq('attendance_date', attendanceDate),
    ]);

    if (clsRes.data) setClassInfo(clsRes.data);
    if (memRes.data) {
      setRoster(
        memRes.data.map((m) => {
          const prof = m.profiles as unknown as { display_name?: string } | null;
          return {
            id: m.id,
            student_id: m.student_id,
            status: m.status,
            display_name: prof?.display_name || 'Student',
          };
        })
      );
    }
    if (matRes.data) setMaterials(matRes.data as MaterialItem[]);
    if (annRes.data) setAnnouncements(annRes.data);
    if (attRes.data) {
      const next: Record<string, AttendanceStatus> = {};
      attRes.data.forEach((r) => {
        next[r.student_id] = r.status;
      });
      setAttendanceMap(next);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [classId, attendanceDate, isDemoMode]);

  const copyCode = async () => {
    if (!classInfo) return;
    await navigator.clipboard.writeText(classInfo.join_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const regenerateCode = async () => {
    if (!classInfo || !window.confirm('Regenerate join code? The old code will stop working.')) return;
    const nextCode = generateJoinCode(8);
    if (isDemoMode) {
      setClassInfo({ ...classInfo, join_code: nextCode });
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from('classes').update({ join_code: nextCode }).eq('id', classInfo.id);
    if (!error) setClassInfo({ ...classInfo, join_code: nextCode });
  };

  const removeStudent = async (member: RosterMember) => {
    if (!window.confirm(`Remove ${member.display_name} from this class?`)) return;
    if (isDemoMode) {
      setRoster((prev) => prev.filter((r) => r.id !== member.id));
      return;
    }
    if (!supabase) return;
    await supabase.from('class_members').update({ status: 'removed' }).eq('id', member.id);
    await loadAll();
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !profile || !matTitle.trim()) return;
    setNotice(null);

    let storagePath: string | null = null;
    if (!isDemoMode && supabase && matFile) {
      const folder = matBucket === 'teacher-resources' ? profile.id : classId;
      const safeName = `${Date.now()}-${matFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      storagePath = `${folder}/${safeName}`;
      const { error: upErr } = await supabase.storage.from(matBucket).upload(storagePath, matFile);
      if (upErr) {
        setNotice(`Upload failed: ${upErr.message}`);
        return;
      }
    }

    if (isDemoMode) {
      setMaterials((prev) => [
        {
          id: `demo-mat-${Date.now()}`,
          title: matTitle.trim(),
          material_type: matType,
          tier: matTier,
          status: 'draft',
          storage_bucket: matBucket,
          storage_path: storagePath,
        },
        ...prev,
      ]);
    } else if (supabase) {
      const { error: insErr } = await supabase.from('materials').insert({
        class_id: classId,
        teacher_id: profile.id,
        title: matTitle.trim(),
        material_type: matType,
        tier: matTier,
        storage_bucket: storagePath ? matBucket : null,
        storage_path: storagePath,
        mime_type: matFile?.type || null,
        file_size_bytes: matFile?.size || null,
        status: 'draft',
      });
      if (insErr) {
        setNotice(insErr.message);
        return;
      }
      await loadAll();
    }
    setMatTitle('');
    setMatFile(null);
    setNotice('Material saved as draft. Approve & publish when ready for students.');
  };

  const transitionMaterial = async (id: string, nextStatus: 'approved' | 'published') => {
    if (isDemoMode) {
      setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, status: nextStatus } : m)));
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from('materials').update({ status: nextStatus }).eq('id', id);
    if (error) setNotice(error.message);
    else await loadAll();
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !profile || !annTitle.trim() || !annBody.trim()) return;
    if (isDemoMode) {
      setAnnouncements((prev) => [
        { id: `ann-${Date.now()}`, title: annTitle, body: annBody, status: 'published', is_pinned: false },
        ...prev,
      ]);
    } else if (supabase) {
      const { error } = await supabase.from('announcements').insert({
        class_id: classId,
        teacher_id: profile.id,
        title: annTitle.trim(),
        body: annBody.trim(),
        status: 'published',
      });
      if (error) {
        setNotice(error.message);
        return;
      }
      await loadAll();
    }
    setAnnTitle('');
    setAnnBody('');
  };

  const saveAttendance = async () => {
    if (!classId || !profile) return;
    if (isDemoMode) {
      setNotice(`Saved sample attendance for ${attendanceDate}.`);
      return;
    }
    if (!supabase) return;
    const rows = roster.map((r) => ({
      class_id: classId,
      student_id: r.student_id,
      teacher_id: profile.id,
      attendance_date: attendanceDate,
      status: attendanceMap[r.student_id] || 'present',
    }));
    const { error } = await supabase
      .from('attendance_records')
      .upsert(rows, { onConflict: 'class_id,student_id,attendance_date' });
    setNotice(error ? error.message : `Attendance saved for ${attendanceDate}.`);
  };

  if (!classInfo) return <div className="card">Loading class...</div>;

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{classInfo.name}</h1>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            {classInfo.subject} • {classInfo.education_level}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Join Code: <code>{classInfo.join_code}</code></span>
          <button type="button" className="btn btn-sm" onClick={copyCode}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" className="btn btn-sm" onClick={regenerateCode}>
            <RefreshCw size={14} /> Regenerate
          </button>
        </div>
      </div>

      {notice && <div className="banner banner-info">{notice}</div>}

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'roster' ? 'active' : ''}`} onClick={() => setTab('roster')}>
          Student Roster ({roster.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'materials' ? 'active' : ''}`} onClick={() => setTab('materials')}>
          Materials &amp; Uploads ({materials.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'announcements' ? 'active' : ''}`} onClick={() => setTab('announcements')}>
          Announcements ({announcements.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'attendance' ? 'active' : ''}`} onClick={() => setTab('attendance')}>
          Attendance
        </button>
      </div>

      {tab === 'roster' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {roster.length === 0 ? (
                <tr><td colSpan={3}>No enrolled students yet. Share join code <code>{classInfo.join_code}</code>.</td></tr>
              ) : (
                roster.map((r) => (
                  <tr key={r.id}>
                    <td>{r.display_name}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={() => removeStudent(r)}>
                        <UserMinus size={14} /> Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'materials' && (
        <div className="grid grid-2">
          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Upload Worksheet / Resource (Private Storage)</h2>
            <form onSubmit={handleUploadMaterial}>
              <div className="form-group">
                <label className="form-label" htmlFor="mat-title">Title</label>
                <input id="mat-title" className="input" value={matTitle} onChange={(e) => setMatTitle(e.target.value)} required />
              </div>
              <div className="grid grid-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="mat-type">Type</label>
                  <select id="mat-type" className="select" value={matType} onChange={(e) => setMatType(e.target.value as MaterialType)}>
                    <option value="worksheet">Worksheet</option>
                    <option value="pdf">PDF Handout</option>
                    <option value="slides">Slides</option>
                    <option value="notes">Notes</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="mat-tier">Tier</label>
                  <select id="mat-tier" className="select" value={matTier} onChange={(e) => setMatTier(e.target.value as MaterialTier)}>
                    <option value="all">All Students</option>
                    <option value="support">Support</option>
                    <option value="core">Core</option>
                    <option value="challenge">Challenge</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="mat-bucket">Storage Bucket</label>
                <select
                  id="mat-bucket"
                  className="select"
                  value={matBucket}
                  onChange={(e) => setMatBucket(e.target.value as 'learning-materials' | 'worksheets-pdfs' | 'teacher-resources')}
                >
                  <option value="worksheets-pdfs">worksheets-pdfs (published to class)</option>
                  <option value="learning-materials">learning-materials (published to class)</option>
                  <option value="teacher-resources">teacher-resources (strictly teacher-only)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="mat-file">Attachment (optional)</label>
                <input id="mat-file" type="file" onChange={(e) => setMatFile(e.target.files?.[0] || null)} />
              </div>
              <button type="submit" className="btn btn-primary">
                <Upload size={15} /> Save Draft Material
              </button>
            </form>
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Class Materials</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {materials.map((m) => (
                <div key={m.id} style={{ padding: '0.65rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{m.title}</strong>
                    <StatusBadge status={m.status} />
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0.25rem 0 0.5rem' }}>
                    {m.material_type} • Tier: {m.tier} {m.storage_bucket ? `• Bucket: ${m.storage_bucket}` : ''}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    {m.status === 'draft' && (
                      <button type="button" className="btn btn-sm" onClick={() => transitionMaterial(m.id, 'approved')}>
                        Approve
                      </button>
                    )}
                    {m.status === 'approved' && (
                      <button type="button" className="btn btn-sm btn-success" onClick={() => transitionMaterial(m.id, 'published')}>
                        Publish to Class
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="grid grid-2">
          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Post Announcement</h2>
            <form onSubmit={handlePostAnnouncement}>
              <div className="form-group">
                <label className="form-label" htmlFor="ann-title">Title</label>
                <input id="ann-title" className="input" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="ann-body">Message</label>
                <textarea id="ann-body" className="textarea" value={annBody} onChange={(e) => setAnnBody(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary">Publish Announcement</button>
            </form>
          </div>
          <div className="card">
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Posted Announcements</h2>
            {announcements.map((a) => (
              <div key={a.id} style={{ padding: '0.65rem', border: '1px solid var(--border)', borderRadius: 8, marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{a.title}</strong>
                  <StatusBadge status={a.status} />
                </div>
                <p style={{ margin: '0.3rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>{a.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Class Attendance</h2>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="date"
                className="input"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                aria-label="Attendance date"
              />
              <button type="button" className="btn btn-primary" onClick={saveAttendance}>
                Save Attendance
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((r) => (
                  <tr key={r.id}>
                    <td>{r.display_name}</td>
                    <td>
                      <select
                        className="select"
                        value={attendanceMap[r.student_id] || 'present'}
                        onChange={(e) =>
                          setAttendanceMap((prev) => ({
                            ...prev,
                            [r.student_id]: e.target.value as AttendanceStatus,
                          }))
                        }
                      >
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                        <option value="excused">Excused</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
