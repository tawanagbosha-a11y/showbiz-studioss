import { Checkbox, Input } from "@/components/ui/Field";

/** Fields for starting a project by hand (no quote). Server component: plain inputs. */
export function NewProjectFields({ services, clients }: { services: { slug: string; name: string }[]; clients?: { id: string; clientId: string; name: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {clients && (
        <label className="flex flex-col gap-2 text-sm font-semibold text-ice sm:col-span-2">Client
          <select name="clientId" required className="w-full min-w-0 rounded-xs border-2 border-line bg-navy px-4 py-3 text-base text-mist">
            <option value="">Choose a client…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.clientId} · {c.name}</option>)}
          </select>
        </label>
      )}
      <Input label="Title" name="title" required className="sm:col-span-2" placeholder="e.g. Club crest refresh" />
      <Input label="Revision rounds included" name="revisionLimit" inputMode="numeric" defaultValue="2" required />
      <Input label="Deadline" name="dueDate" type="date" />
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-ice">Services (sets the brief questions)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => <Checkbox key={s.slug} name="services" value={s.slug} label={s.name} />)}
        </div>
      </fieldset>
    </div>
  );
}
