import React from 'react';

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  const cls =
    normalized === 'approved'
      ? 'badge badge-approved'
      : normalized === 'published' || normalized === 'graded' || normalized === 'present' || normalized === 'active'
      ? 'badge badge-published'
      : normalized === 'absent' || normalized === 'removed'
      ? 'badge badge-danger'
      : normalized === 'archived'
      ? 'badge badge-archived'
      : 'badge badge-draft';

  return <span className={cls}>{status}</span>;
};
