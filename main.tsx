import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
type Tour = {
  id: number;
  title: string;
  region: string;
  days: number;
  price: number;
};
type Departure = {
  id: number;
  tour_id: number;
  starts: string;
  capacity: number;
  available: string;
};
type Booking = {
  id: number;
  title: string;
  email: string;
  starts: string;
  seats: number;
  rate: number;
  payment_method: Method;
};
type User = { email: string; role: string; token: string };
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const date = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const methods = {
  upi: "UPI",
  card: "Credit or debit card",
  arrival: "Pay on arrival",
} as const;
type Method = keyof typeof methods;
function App() {
  const [payment, setPayment] = useState<Method>("arrival");
  const [decline, setDecline] = useState(false);
  const [user, U] = useState<User | null>(
    JSON.parse(sessionStorage.user || "null"),
  );
  const [tours, T] = useState<Tour[]>([]),
    [deps, D] = useState<Departure[]>([]),
    [bookings, B] = useState<Booking[]>([]);
  const [view, V] = useState("Explore"),
    [search, S] = useState(""),
    [from, F] = useState(""),
    [count, C] = useState(1);
  const [chosen, A] = useState(0),
    [dep, P] = useState(0),
    [msg, M] = useState(""),
    [busy, L] = useState(false),
    [edit, E] = useState(0);
  const admin = user?.role === "admin";
  const tour = tours.find((t) => t.id === chosen);
  const options = (id: number) =>
    deps.filter(
      (d) =>
        d.tour_id === id && d.starts >= from && Number(d.available) >= count,
    );
  const results = tours.filter(
    (t) =>
      (t.title + " " + t.region)
        .toLowerCase()
        .includes(search.toLowerCase().trim()) && options(t.id).length,
  );
  function go(v: string) {
    V(v);
    M("");
    E(0);
    window.scrollTo(0, 0);
  }
  function session(u: User | null) {
    U(u);
    sessionStorage.user = JSON.stringify(u);
    B([]);
  }
  async function api(r: string, method = "GET", data?: unknown, id = 0) {
    const res = await fetch("/api/index.php?r=" + r + "&id=" + id, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (user?.token || ""),
      },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) {
      if (res.status === 401 && user) {
        session(null);
        go("Sign in");
      }
      throw Error(json.error);
    }
    return json;
  }
  async function refresh() {
    T(await api("tours"));
    D(await api("departures"));
    if (user) B(await api("bookings"));
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    L(true);
    M("");
    try {
      await fn();
    } catch (e) {
      M((e as Error).message);
    } finally {
      L(false);
    }
  }
  useEffect(() => {
    refresh().catch((e) => M(e.message));
  }, [user]);
  const views = [
    "Explore",
    ...(user ? ["Bookings"] : ["Sign in"]),
    ...(admin ? ["Tours", "Departures"] : []),
  ];
  const managing = view === "Tours" || view === "Departures";
  const items = view === "Tours" ? tours : deps;
  const record = items.find((x) => x.id === edit);
  const fields =
    view === "Tours"
      ? ["title", "region", "days", "price"]
      : ["tour_id", "starts", "capacity"];
  return (
    <main className="max-w-6xl mx-auto px-5 pb-16">
      <header className="row py-5">
        <h2 className="text-3xl font-bold">✳ Wayfare</h2>
        <nav className="flex flex-wrap">
          {views.map((v) => (
            <button
              key={v}
              className={v === view ? "primary" : ""}
              onClick={() => {
                A(0);
                go(v);
                run(refresh);
              }}
            >
              {v}
            </button>
          ))}
          {user && (
            <button
              onClick={() => {
                session(null);
                A(0);
                go("Explore");
              }}
            >
              Sign out
            </button>
          )}
        </nav>
      </header>
      {msg && (
        <p
          role="status"
          className="sticky top-2 z-10 bg-amber-100 p-4 rounded-xl mb-4"
        >
          {msg}
        </p>
      )}
      {view === "Explore" && (
        <>
          <section
            className="rounded-[2rem] bg-cover bg-center text-white px-7 md:px-12 pt-14 pb-24"
            style={{
              backgroundImage:
                "linear-gradient(90deg,#092e29db,transparent),url(/3.jpg)",
            }}
          >
            <p className="text-xs tracking-[.28em] font-bold">
              SMALL GROUP TOURS • INDIA
            </p>
            <h1 className="text-5xl md:text-7xl mt-4">Where to next?</h1>
          </section>
          <div className="panel shadow-md relative -mt-14 mx-3 md:mx-10 grid md:grid-cols-[2fr_1fr_1fr_auto] items-end gap-4">
            <label>
              Destination
              <input
                placeholder="Search by place or tour"
                value={search}
                onChange={(e) => S(e.target.value)}
              />
            </label>
            <label>
              Depart on or after
              <input
                type="date"
                value={from}
                onChange={(e) => F(e.target.value)}
              />
            </label>
            <label>
              Travellers
              <select value={count} onChange={(e) => C(+e.target.value)}>
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(refresh)}
            >
              Refresh seats
            </button>
          </div>
          <div className="row mt-10 mb-5">
            <h2 className="text-3xl">Available trips ({results.length})</h2>
            <button
              onClick={() => {
                S("");
                F("");
                C(1);
              }}
            >
              Clear filters
            </button>
          </div>
          {!results.length && !busy && (
            <p>No matching trips. Try another date or fewer travellers.</p>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {results.map((t) => {
              const d = options(t.id)[0];
              return (
                <article
                  key={t.id}
                  className="rounded-3xl bg-white border overflow-hidden"
                >
                  <div
                    className="h-48 bg-cover bg-center p-4"
                    style={{
                      backgroundImage:
                        "url(/" + (((t.id - 1) % 6) + 1) + ".jpg)",
                    }}
                  >
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">
                      {t.days} days
                    </span>
                  </div>
                  <div className="p-5">
                    <p className="uppercase text-xs tracking-widest text-teal-700">
                      {t.region}
                    </p>
                    <h3 className="text-3xl mt-1">{t.title}</h3>
                    <p className="text-sm my-3">
                      {date(d.starts)} · {d.available} seats left
                    </p>
                    <div className="row border-t pt-4">
                      <div>
                        <strong>{money(t.price)}</strong> / person
                      </div>
                      <button
                        className="primary"
                        onClick={() => {
                          A(t.id);
                          setPayment("arrival");
                          setDecline(false);
                          P(d.id);
                          go(user ? "Checkout" : "Sign in");
                        }}
                      >
                        Book →
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      {["Sign in", "Register"].includes(view) && (
        <form
          className="panel max-w-md mx-auto mt-12"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              session(
                await api(
                  view === "Register" ? "register" : "login",
                  "POST",
                  data,
                ),
              );
              go(chosen ? "Checkout" : "Bookings");
            });
          }}
        >
          <h2 className="text-4xl">{view}</h2>
          {tour && <p>Continue to {tour.title}</p>}
          <label>
            Email
            <input required type="email" name="email" />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              minLength={8}
              name="password"
              placeholder="At least 8 characters"
            />
          </label>
          <button disabled={busy} className="primary">
            {view}
          </button>
          <button
            type="button"
            onClick={() => go(view === "Register" ? "Sign in" : "Register")}
          >
            {view === "Register"
              ? "Already registered? Sign in"
              : "Create a free account"}
          </button>
        </form>
      )}
      {view === "Checkout" && tour && (
        <section className="panel max-w-lg mx-auto grid gap-5">
          <h2 className="text-4xl">{tour.title}</h2>
          <p>
            {tour.region} · {tour.days} days · {user?.email}
          </p>
          <label>
            Departure
            <select value={dep} onChange={(e) => P(+e.target.value)}>
              <option
                disabled
                value={
                  dep && options(chosen).some((d) => d.id === dep) ? 0 : dep
                }
              >
                Select an available date
              </option>
              {options(chosen).map((d) => (
                <option key={d.id} value={d.id}>
                  {date(d.starts)} · {d.available} left
                </option>
              ))}
            </select>
          </label>
          <p className="row">
            {count} × {money(tour.price)}{" "}
            <b>Total {money(count * tour.price)}</b>
          </p>
          <fieldset className="grid gap-2" disabled={busy}>
            <legend className="mb-3 font-semibold">Payment method</legend>
            {(Object.keys(methods) as Method[]).map((key) => (
              <label
                key={key}
                className={
                  "flex items-center gap-3 border rounded-xl p-4 cursor-pointer " +
                  (payment === key ? "bg-emerald-50 border-emerald-700" : "")
                }
              >
                <input
                  className="w-4 h-4 accent-emerald-800"
                  type="radio"
                  name="method"
                  checked={payment === key}
                  onChange={() => {
                    setPayment(key);
                    setDecline(false);
                    M("");
                  }}
                />
                <span className="grow">{methods[key]}</span>
                {key !== "arrival" && (
                  <span className="text-xs text-teal-800">Demo</span>
                )}
              </label>
            ))}
          </fieldset>
          {payment === "arrival" ? (
            <p>Pay the operator when you arrive.</p>
          ) : (
            <div className="grid gap-2 bg-stone-100 p-4 rounded-xl text-sm">
              <b>
                {payment === "upi"
                  ? "Test UPI • traveller@demo"
                  : "Test card •••• 4242"}
              </b>
              <p>Simulation only. No money will be transferred.</p>
              <label>
                Test result
                <select
                  disabled={busy}
                  value={decline ? "no" : "yes"}
                  onChange={(e) => {
                    setDecline(e.target.value === "no");
                    M("");
                  }}
                >
                  <option value="yes">Approved</option>
                  <option value="no">Declined</option>
                </select>
              </label>
            </div>
          )}
          <button
            className="primary"
            disabled={busy || !options(chosen).some((d) => d.id === dep)}
            onClick={() =>
              run(async () => {
                try {
                  if (payment !== "arrival" && decline)
                    throw Error(
                      "Demo payment declined. No seats booked. Choose Approved or another payment method.",
                    );
                  const b = await api("bookings", "POST", {
                    payment_method: payment,
                    expected_rate: tour.price,
                    departure_id: dep,
                    seats: count,
                  });
                  go("Bookings");
                  A(0);
                  M(
                    "Reservation #" +
                      b.id +
                      " confirmed." +
                      (payment === "arrival"
                        ? " Payment due on arrival."
                        : " Demo payment approved. No money charged."),
                  );
                } finally {
                  await refresh();
                }
              })
            }
          >
            {payment === "arrival"
              ? "Confirm reservation"
              : "Simulate payment · " + money(count * tour.price)}
          </button>
        </section>
      )}
      {view === "Bookings" && user && (
        <>
          <h2 className="text-4xl mb-4">{admin ? "All" : "My"} bookings</h2>
          <p>{user.email}</p>
          {!bookings.length && <p>No bookings yet.</p>}
          {bookings.map((b) => (
            <article key={b.id} className="panel row mt-4">
              <div>
                <h3 className="text-2xl">
                  #{b.id} {b.title}
                </h3>
                {admin && b.email}
                <p>
                  {date(b.starts)} · {b.seats} travellers ·{" "}
                  {money(b.rate * b.seats)}
                </p>
                <p className="mt-1 text-sm text-teal-700">
                  {methods[b.payment_method]}
                  {b.payment_method !== "arrival"
                    ? " · Demo only, no charge"
                    : ""}
                </p>
              </div>
              <button
                onClick={() => {
                  const n = prompt("New number of travellers", String(b.seats));
                  if (n)
                    run(async () => {
                      await api("bookings", "PUT", { seats: +n }, b.id);
                      await refresh();
                    });
                }}
              >
                Change seats
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Cancel this booking?") &&
                  run(async () => {
                    await api("bookings", "DELETE", undefined, b.id);
                    await refresh();
                  })
                }
              >
                Cancel booking
              </button>
            </article>
          ))}
        </>
      )}
      {managing && admin && (
        <>
          <h2 className="text-4xl mb-6">{view}</h2>
          <form
            key={view + edit}
            className="panel md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = Object.fromEntries(
                [...new FormData(form)].map(([k, v]) => [
                  k,
                  ["title", "region", "starts"].includes(k) ? v : Number(v),
                ]),
              );
              run(async () => {
                await api(
                  view.toLowerCase(),
                  edit ? "PUT" : "POST",
                  data,
                  edit,
                );
                form.reset();
                E(0);
                await refresh();
              });
            }}
          >
            {fields.map((k) => (
              <label key={k}>
                {k === "tour_id" ? "Tour" : k === "price" ? "Price in INR" : k}
                {k === "tour_id" ? (
                  <select
                    name={k}
                    defaultValue={
                      record && "tour_id" in record ? record.tour_id : undefined
                    }
                  >
                    {tours.map((t) => (
                      <option value={t.id} key={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    name={k}
                    required
                    defaultValue={record && Reflect.get(record, k)}
                    type={
                      k === "starts"
                        ? "date"
                        : ["days", "price", "capacity"].includes(k)
                          ? "number"
                          : "text"
                    }
                  />
                )}
              </label>
            ))}
            <button className="primary" disabled={busy}>
              {edit ? "Save changes" : "Add record"}
            </button>
            {!!edit && (
              <button type="button" onClick={() => E(0)}>
                Cancel edit
              </button>
            )}
          </form>
          {items.map((i) => (
            <div className="row border-b py-3" key={i.id}>
              <span>
                #{i.id}{" "}
                {"title" in i
                  ? i.title + " · " + money(i.price)
                  : tours.find((t) => t.id === i.tour_id)?.title +
                    " · " +
                    date(i.starts) +
                    " · " +
                    i.available +
                    "/" +
                    i.capacity +
                    " left"}
              </span>
              <div>
                <button
                  onClick={() => {
                    E(i.id);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
                <button
                  onClick={() =>
                    confirm("Delete record?") &&
                    run(async () => {
                      await api(view.toLowerCase(), "DELETE", undefined, i.id);
                      E(0);
                      await refresh();
                    })
                  }
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
