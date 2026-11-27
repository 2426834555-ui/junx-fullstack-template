import React from 'react';
import { Layers3, type LucideIcon } from 'lucide-react';
import { BRAND } from '../lib/brand';

export function WorkspaceBrand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="workspace-brand">
      <span className="workspace-brand-mark"><Layers3 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
      {!compact && <span><strong>{BRAND.name}</strong><small>{BRAND.nameEn}</small></span>}
    </span>
  );
}

export function WorkspacePageHeading({ title, description, action }: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="workspace-page-heading">
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
      {action}
    </header>
  );
}

export function WorkspaceEmpty({ icon: Icon, title, description }: {
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <div className="workspace-empty">
      <span className="workspace-empty-icon"><Icon size={21} strokeWidth={1.7} aria-hidden="true" /></span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  );
}
