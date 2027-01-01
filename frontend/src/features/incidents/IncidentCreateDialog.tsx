import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import type { ReactNode } from 'react';
import { useCreateIncident } from '../../lib/incidents';
import { incidentCreateSchema, type IncidentCreateFormInput, type IncidentCreateFormValues } from '../../lib/forms';
import { ErrorNotice } from '../../components/feedback';

export function IncidentCreateDialog({ onClose }: { onClose: () => void }) {
  const createIncident = useCreateIncident();
  const form = useForm<IncidentCreateFormInput, unknown, IncidentCreateFormValues>({
    resolver: zodResolver(incidentCreateSchema),
    defaultValues: {
      title: '',
      description: '',
      severity: 'SEV3',
      priority: 3,
      service_name: '',
    },
  });

  async function submit(values: IncidentCreateFormValues) {
    try {
      await createIncident.mutateAsync(values);
      onClose();
    } catch {
      return;
    }
  }

  return (
    <div className="dialog-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="create-incident-title" aria-modal="true" className="dialog-panel" role="dialog">
        <div className="dialog-heading">
          <div><div className="eyebrow">INCIDENT OPERATIONS</div><h2 id="create-incident-title">Create incident</h2></div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </div>
        {createIncident.error && <ErrorNotice message={createIncident.error.message} />}
        <form className="form-stack" onSubmit={form.handleSubmit(submit)}>
          <FormField error={form.formState.errors.title?.message} label="Title">
            <input autoFocus id="incident-title" maxLength={255} {...form.register('title')} />
          </FormField>
          <FormField error={form.formState.errors.description?.message} label="Description">
            <textarea id="incident-description" rows={4} {...form.register('description')} />
          </FormField>
          <div className="form-row">
            <FormField error={form.formState.errors.severity?.message} label="Severity">
              <select id="incident-severity" {...form.register('severity')}>
                <option value="SEV1">SEV1 · Critical</option>
                <option value="SEV2">SEV2 · High</option>
                <option value="SEV3">SEV3 · Moderate</option>
                <option value="SEV4">SEV4 · Low</option>
              </select>
            </FormField>
            <FormField error={form.formState.errors.priority?.message} label="Priority">
              <select id="incident-priority" {...form.register('priority')}>
                {[1, 2, 3, 4, 5].map((priority) => <option key={priority} value={priority}>P{priority}</option>)}
              </select>
            </FormField>
          </div>
          <FormField error={form.formState.errors.service_name?.message} label="Service name">
            <input id="incident-service" placeholder="Enter the affected service" {...form.register('service_name')} />
          </FormField>
          <p className="muted-note">The incident API accepts a service label; a service catalog is not available yet.</p>
          <div className="dialog-actions">
            <button className="button button-secondary" onClick={onClose} type="button">Cancel</button>
            <button className="button button-primary" disabled={createIncident.isPending} type="submit">
              {createIncident.isPending ? 'Creating…' : 'Create incident'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}
