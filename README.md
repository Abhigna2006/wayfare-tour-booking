# Wayfare | India tour booking portal

## Run on Windows
Extract the entire folder or clone the repository. Create a file named `.env` beside compose.yaml. Add these two lines with different private random values of 32 letters and digits after each equals sign. Keep this file local and keep the database value unchanged while using an existing volume.

    DB_PASSWORD=
    ADMIN_PASSWORD=

 Install Docker Desktop with Linux containers and open it. Wait for the engine to start. Double-click Start-Windows.bat or run the following from this folder in the VS Code terminal.

    docker compose up --build -d

Visit http://localhost:8080 after the build. First run requires internet for the images and packages. No separate PHP, Node or MySQL installation is required for the app. If startup fails, use `docker compose logs`. Stop with `docker compose down`. Data survives restarts. Only for a disposable demo, `docker compose down -v` erases the entire demo database and regenerates dates on next start.

## Two-minute demo
1. Search Kerala, choose two travellers and select Book. Create a test account with a fictional email and a password of 8 or more characters. Choose a date and confirm the INR total. Choose pay on arrival or simulate a UPI or card payment. A simulated decline leaves seats untouched. Approved demos save the method alongside the booking. No real payment or card data is collected. The container creates checkout_methods during startup for both new and existing databases.

   For local VS Code diagnostics with Node 22+, run `npm.cmd ci` then `npm.cmd run build`. Docker installs its own dependencies separately.
2. Change seats in Bookings, then cancel. Refresh seats to see the inventory return.
3. Sign out. Log in as **admin@example.test** with your local `ADMIN_PASSWORD`. Add a tour and a future departure with capacity 1. Use two separate browser profiles with different traveller accounts to open checkout on the same date. Confirm in both windows. Only one should receive a reservation number.
4. With Node.js 22+ installed, run `node --env-file=.env test.mjs` to send simultaneous requests for one seat and verify the HTTP 201 and 409 responses. Import Wayfare.postman_collection.json in Postman, set the local environment variable `adminPassword` to your local admin password, and run the whole collection in order. Both tests create throwaway test users and clean up their sample trips on success.

## Design
React 19 + TypeScript in main.tsx, Tailwind in style.css, Vite build, PHP 8.4 Apache and PDO in api/index.php, MySQL 8.4 InnoDB in schema.sql. A tour has many departures. Each booking links one user and one departure and snapshots the unit price. The API locks the departure inside a transaction before summing other reservations. The next writer waits for commit and then sees the updated sum. Edits and cancellations use the same lock. Capacity cannot drop below booked seats.

API path /api/index.php?r=RESOURCE with JSON bodies. POST register or login with email and password. Send Authorization: Bearer TOKEN for protected actions. GET tours and departures is public. GET bookings returns the caller's bookings or all for admins. POST creates, PUT replaces editable fields and DELETE removes. Append &id=NUMBER for PUT and DELETE. Only admins can modify tours and departures. Booking updates take seats only. See the collection for payloads.

Local portfolio demo only. Keep secrets out of Git. JWTs expire after two hours or a web container restart. Sign out clears the browser session. Use fake data. Before public deployment use managed secrets, HTTPS, login throttling and production monitoring. No public hosting or third-party payments are configured. The sample tour names and prices are illustrative. Photos are representative and repeat for extra tours.
