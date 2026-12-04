import React, { useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';

export const TeacherSettingsPage: React.FC = () => {
  const { profile, isDemoMode, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !displayName.trim()) return;
    if (isDemoMode) {
      setNotice('Display name updated in Demo Preview.');
      return;
    }
    if (!supabase) return;
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() })
      .eq('id', profile.id);
    if (error) setNotice(error.message);
    else {
      await refreshProfile();
      setNotice('Profile saved.');
    }
  };

  return (
    <div className="max-w-2xl flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Settings</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Manage your teacher display profile and workspace security rules.
        </p>
      </div>

      {notice && <div className="p-gutter-md rounded-md bg-blue-tint text-on-blue-tint text-body-sm">{notice}</div>}

      <form
        onSubmit={handleSave}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md">Display Name</span>
          <input
            className="rounded border border-light-outline-variant px-gutter-md py-gutter-sm"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </label>

        <div className="text-body-sm text-light-on-surface-variant">
          Account Role: <strong className="capitalize">{profile?.role}</strong> (protected by database trigger)
        </div>

        <button
          type="submit"
          className="self-start px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
        >
          Save Settings
        </button>
      </form>
    </div>
  );
};
