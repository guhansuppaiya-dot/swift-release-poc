import { useQuery } from "@tanstack/react-query";
import { ApiError, getMe, type UserIdentity } from "./api";

// Groups every workspace user has; anything else counts as an "additional" group.
const DEFAULT_GROUPS = new Set(["users"]);

function Groups({ me }: { me: UserIdentity }) {
  if (me.groups_status === "unavailable") {
    return <p className="text-amber-700">Your groups could not be loaded.</p>;
  }
  const extra = me.groups.filter((g) => !DEFAULT_GROUPS.has(g));
  return (
    <div>
      <ul className="flex max-h-48 flex-wrap gap-2 overflow-y-auto" aria-label="groups">
        {me.groups.map((g) => (
          <li key={g} className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-800">
            {g}
          </li>
        ))}
      </ul>
      {extra.length === 0 && (
        <p className="mt-2 text-sm text-slate-500">No additional groups.</p>
      )}
    </div>
  );
}

function IdentityCard() {
  const { data, error, isPending } = useQuery({ queryKey: ["me"], queryFn: getMe });

  if (isPending) return <p className="text-slate-500">Loading your identity…</p>;
  if (error) {
    const msg =
      error instanceof ApiError && error.status === 401
        ? "You are not signed in through the workspace."
        : "Could not load your identity.";
    return (
      <p role="alert" className="text-red-700">
        {msg}
      </p>
    );
  }
  return (
    <dl className="grid gap-4">
      <div>
        <dt className="text-xs uppercase tracking-wide text-slate-500">Name</dt>
        <dd className="text-xl font-semibold text-slate-900">{data.display_name}</dd>
      </div>
      <div>
        <dt className="text-xs uppercase tracking-wide text-slate-500">Email</dt>
        <dd className="text-slate-800">{data.email}</dd>
      </div>
      <div>
        <dt className="mb-1 text-xs uppercase tracking-wide text-slate-500">Groups</dt>
        <dd>
          <Groups me={data} />
        </dd>
      </div>
    </dl>
  );
}

export default function App() {
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <header className="mb-6">
        <p className="text-sm font-medium text-indigo-700">Swift Release · POC 1</p>
        <h1 className="text-2xl font-bold text-slate-900">Who am I</h1>
      </header>
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <IdentityCard />
      </section>
    </main>
  );
}
