import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:8080";
async function call(r, method = "GET", body, token = "", id = 0, status = 200) {
  const res = await fetch(base + "/api/index.php?r=" + r + "&id=" + id, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const value = await res.json();
  if (status) assert.equal(res.status, status, r + JSON.stringify(value));
  return { ...value, status: res.status };
}
const password = process.env.ADMIN_PASSWORD;
if (!password)
  throw Error("Load ADMIN_PASSWORD with node --env-file=.env test.mjs");
const admin = (
  await call("login", "POST", { email: "admin@example.test", password })
).token;
const users = await Promise.all(
  [0, 1].map(
    async (i) =>
      (
        await call("register", "POST", {
          email: "demo" + Date.now() + i + "@example.test",
          password: crypto.randomUUID(),
        })
      ).token,
  ),
);
const tour = { title: "Race test", region: "India", days: 2, price: 3000 };
await call("tours", "POST", tour, users[0], 0, 403);
const t = (await call("tours", "POST", tour, admin, 0, 201)).id;
await call("tours", "PUT", { ...tour, price: 3100 }, admin, t);
const dep = { tour_id: t, starts: "2099-01-01", capacity: 1 };
const d = (await call("departures", "POST", dep, admin, 0, 201)).id;
for (const method of ["upi", "card", "arrival", "unknown"]) {
  const created = await call(
    "bookings",
    "POST",
    { departure_id: d, seats: 1, payment_method: method },
    users[0],
    0,
    method === "unknown" ? 422 : 201,
  );
  if (method === "unknown") continue;
  const saved = Object.values(
    await call("bookings", "GET", undefined, users[0]),
  ).find((x) => x.id === created.id);
  assert.equal(saved.payment_method, method);
  await call("bookings", "DELETE", undefined, users[0], created.id);
}
const race = await Promise.all(
  users.map((token) =>
    call("bookings", "POST", { departure_id: d, seats: 1 }, token, 0, 0),
  ),
);
console.log(
  "Last seat HTTP results",
  race.map((x) => x.status),
);
assert.deepEqual(race.map((x) => x.status).sort(), [201, 409]);
const i = race.findIndex((x) => x.status === 201),
  b = race[i].id;
const remaining = async () =>
  Number(
    Object.values(await call("departures")).find((x) => x.id === d).available,
  );
assert.equal(await remaining(), 0);
await call("bookings", "DELETE", undefined, users[1 - i], b, 404);
await call("bookings", "PUT", { seats: 2 }, users[i], b, 409);
await call("departures", "PUT", { ...dep, capacity: 2 }, admin, d);
await call("bookings", "PUT", { seats: 2 }, users[i], b);
await call("departures", "PUT", dep, admin, d, 409);
await call("bookings", "DELETE", undefined, users[i], b);
assert.equal(await remaining(), 2);
await call("departures", "DELETE", undefined, admin, d);
await call("tours", "DELETE", undefined, admin, t);
console.log("PASS: permissions, CRUD, concurrency and seat recovery");
