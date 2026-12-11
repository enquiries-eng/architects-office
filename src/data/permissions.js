// Module permissions. Managers have everything; workers get what a manager ticks.
export const MODULES = [
  { key: 'checklist', label: 'Checklist' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'brief', label: 'Design brief' },
  { key: 'research', label: 'Research and existing' },
  { key: 'concept', label: 'Concept development' },
  { key: 'design', label: 'Design execution' },
  { key: 'review', label: 'Feedback and review' },
  { key: 'revisions', label: 'Revisions and drawing register' },
  { key: 'approvals', label: 'Client approvals' },
  { key: 'pack', label: 'Planning pack and delivery' },
  { key: 'submissions', label: 'Council submissions' },
  { key: 'correspondence', label: 'Correspondence' },
  { key: 'documents', label: 'Documents and drawings' },
  { key: 'checkers', label: 'Planning and regulation checkers' },
  { key: 'partywall', label: 'Party wall notices' },
  { key: 'providers', label: 'Providers and subcontractors' },
  { key: 'utilities', label: 'Utilities and statutory authorities' },
  { key: 'forms', label: 'Forms, contracts and certificates' },
  { key: 'visits', label: 'Site visit reports and snagging' },
  { key: 'portal', label: 'Client portal (turn on, share documents)' },
  { key: 'requests', label: 'Client requests (reply, mark done)' },
  { key: 'time', label: 'Time recording' },
  { key: 'newproject', label: 'Create new projects' },
  { key: 'accounts', label: 'Accounts and fees', managerOnly: true },
  { key: 'reports', label: 'Profitability reports', managerOnly: true },
  { key: 'users', label: 'Users and permissions', managerOnly: true },
];

export const DEFAULT_WORKER_PERMS = MODULES.filter(m => !m.managerOnly && m.key !== 'newproject').map(m => m.key);

export function can(user, key) {
  if (!user) return false;
  if (user.role === 'manager') return true;
  const m = MODULES.find(x => x.key === key);
  if (m && m.managerOnly) return false;
  return (user.perms || []).includes(key);
}

export function canSeeProject(user, project) {
  if (!user || !project) return false;
  return user.role === 'manager' || (project.members || []).includes(user.id);
}
