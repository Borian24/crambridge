import type { MouseEventHandler, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from './Navbar';
import '../../pages/TutorDashboardPage.css';
import './WorkspacePage.css';

export function WorkspacePage({ title, description, back, action, children }: {
  title: string;
  description?: string;
  back?: { to: string; label: string; onClick?: MouseEventHandler<HTMLAnchorElement> };
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="cb-dashboard-page cb-workspace">
      <Navbar />
      <header className="cb-dashboard__banner">
        <div className="cb-dashboard__container cb-dashboard__banner-content">
          <div>
            {back && <Link className="cb-workspace__back" to={back.to} onClick={back.onClick}>← {back.label}</Link>}
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {action && <div className="cb-dashboard__actions">{action}</div>}
        </div>
      </header>
      <main className="cb-dashboard__container cb-dashboard__main">{children}</main>
    </div>
  );
}

export type CatalogueChoice = { id: number; name: string };

export function SubjectPicker({ choices, selected, onChange }: {
  choices: CatalogueChoice[];
  selected: number[];
  onChange: (selection: number[]) => void;
}) {
  return (
    <fieldset className="cb-workspace__field">
      <legend>Subjects (select at least one)</legend>
      <div className="cb-workspace__choices">
        {choices.filter(choice => selected.includes(choice.id)).map(choice => (
          <button key={choice.id} type="button" className="cb-workspace__tag"
            aria-label={`Remove ${choice.name}`} onClick={() => onChange(selected.filter(id => id !== choice.id))}>
            {choice.name} <span aria-hidden="true">×</span>
          </button>
        ))}
        <select aria-label="Add Subject" value="" onChange={event => {
          if (event.target.value) onChange([...selected, Number(event.target.value)]);
        }}>
          <option value="">+ Add Subject</option>
          {choices.filter(choice => !selected.includes(choice.id)).map(choice => (
            <option key={choice.id} value={choice.id}>{choice.name}</option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
