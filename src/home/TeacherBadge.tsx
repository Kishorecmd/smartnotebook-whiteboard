import { Avatar } from '../dashboard/Avatar';

/** A teacher's ERP photo and name, or their initial when the ERP has no photo. */
export function TeacherBadge({ role, name, photo }: { role: string; name: string; photo?: string | null }) {
  if (!name) return null;
  return <div className="sc-teacher"><Avatar name={name} photo={photo} className="sc-teacher-photo" /><span><small>{role}</small><b>{name}</b></span></div>;
}
