# Doctor Backend API

## Contents

- [Overview](#overview)
- [Implemented capabilities](#implemented-capabilities)
- [Technology stack](#technology-stack)
- [Architecture and request flow](#architecture-and-request-flow)
- [Repository map](#repository-map)
- [Runtime configuration](#runtime-configuration)
- [Local development](#local-development)
- [API reference](#api-reference)
- [Data model](#data-model)
- [Authentication and security](#authentication-and-security)
- [Integrations and file handling](#integrations-and-file-handling)
- [Scripts and testing](#scripts-and-testing)
- [Operations, limitations, and troubleshooting](#operations-limitations-and-troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Overview

This repository implements a single-process Node.js REST API for a doctor appointment application. It provides separate route groups for administrators, doctors, and patients (called “users” in the code). The API stores users, doctors, and appointments in MongoDB through Mongoose. It supports account login, profile operations, doctor directory and administration, appointment booking/cancellation/completion, and Razorpay order creation and status checking.

The repository contains only the backend. There is no frontend application, worker process, scheduled job, message queue, or deployment definition here. The code implies three client roles, but does not include client UI or a formal role/permission model.

## Implemented capabilities

- Admin login compares credentials against environment configuration and issues a JWT.
- Admin doctor creation validates selected fields, hashes the doctor password, and uploads the doctor image to Cloudinary.
- Public doctor listing omits doctor password and email; admin listing omits password.
- Doctors can log in, retrieve their profile and appointments, update profile fields, toggle availability through the admin route, and mark their own appointments complete or cancelled.
- Users can register and log in, retrieve/update their profile, optionally upload a profile image, book a doctor/date/time slot, list appointments, and cancel an appointment.
- Users can request a Razorpay order for a non-cancelled appointment and ask the API to fetch that order’s status.
- Admin dashboard and doctor dashboard aggregate basic counts and recent appointments.

There is no implemented payment signature verification or webhook route. `verifyRazorpay` fetches an order from Razorpay and checks its status; it does not verify a payment signature in this code.

## Technology stack

| Technology | Declared version | Purpose | Location |
|---|---:|---|---|
| JavaScript (ES modules) | Runtime version unspecified | Application and API implementation | `server.js`, `config/`, `controllers/`, `middlewares/`, `models/`, `routes/` |
| Node.js | Unspecified | JavaScript runtime | `package.json` (`type: module`) |
| Express | `^5.1.0` | HTTP server, middleware, routing | `server.js`, `routes/` |
| Mongoose | `^8.18.2` | MongoDB connection and schemas/models | `config/mongodb.js`, `models/` |
| MongoDB | Server version unspecified | Persistent application data | Configured by `MONGODB_URI` |
| JSON Web Token (`jsonwebtoken`) | `^9.0.2` | Signed login tokens | Controllers and auth middleware |
| bcrypt | `^6.0.0` | Password hashing and comparison | User/admin-doctor/doctor controllers |
| Cloudinary SDK | `^2.7.0` | Remote image upload | `config/cloudinary.js`, controllers |
| Multer | `^2.0.2` | Multipart image intake to local disk | `middlewares/multer.js` |
| Razorpay SDK | `^2.9.6` | Order creation and fetching | `controllers/userController.js` |
| validator | `^13.15.15` | Email format checks | User and admin controllers |
| cors | `^2.8.5` | CORS middleware | `server.js` |
| dotenv | `^17.2.2` | Loads `.env` at startup | `server.js` via `dotenv/config` |
| nodemon | `^3.1.10` | Restart server during development | `npm run server` |
| `nod` | `^0.2.0` | Declared dependency; usage not found in application source | `package.json` |

Versions above are manifest ranges, not guarantees of the exact installed versions. No frontend stack is present in this repository.

## Architecture and request flow

`server.js` loads environment variables, initializes MongoDB and Cloudinary configuration, installs JSON parsing and CORS middleware, mounts three Express routers, exposes a root response, and starts listening. MongoDB setup is asynchronous but is not awaited before the HTTP listener starts. Cloudinary setup only configures the SDK; it does not establish a network connection.

```mermaid
flowchart LR
  Client[API client] --> Express[Express server]
  Express --> Common[JSON parser and CORS]
  Common --> Admin[/api/admin router/]
  Common --> Doctor[/api/doctor router/]
  Common --> User[/api/user router/]
  Admin --> AuthA[Admin JWT middleware]
  Doctor --> AuthD[Doctor JWT middleware]
  User --> AuthU[User JWT middleware]
  Admin --> Controllers[Controllers]
  Doctor --> Controllers
  User --> Controllers
  Controllers --> Models[Mongoose models]
  Models --> Mongo[(MongoDB)]
  Controllers --> Cloudinary[Cloudinary image API]
  Controllers --> Razorpay[Razorpay orders API]
```

A typical protected request passes through the router’s role-specific JWT middleware, which reads and verifies a token and attaches an identifier to the request. The controller then performs database work and returns JSON. There is no centralized error middleware or common response envelope beyond the frequently used `success` property.

```mermaid
sequenceDiagram
  participant C as Client
  participant R as Express route
  participant A as Auth middleware
  participant H as Controller
  participant M as Mongoose
  participant DB as MongoDB
  C->>R: HTTP request (Bearer token for protected routes)
  R->>A: Verify JWT (protected routes only)
  A-->>C: 401 JSON if missing/invalid
  A->>H: Attach req.user.id or continue admin request
  H->>M: Query or update model
  M->>DB: MongoDB operation
  DB-->>M: Result
  M-->>H: Documents/result
  H-->>C: JSON response
```

There is no frontend route configuration or client-side state management in this project. Clients communicate directly with the HTTP API.

## Repository map

```text
.
├── config/
│   ├── cloudinary.js       Cloudinary SDK configuration
│   └── mongodb.js          Mongoose connection setup
├── controllers/
│   ├── adminController.js  Admin login, doctors, appointments, dashboard
│   ├── doctorController.js Doctor login, profile, availability, appointments
│   └── userController.js   User profile, booking, cancellation, payment
├── middlewares/
│   ├── authAdmin.js        Admin bearer-token verification
│   ├── authDoctor.js       Doctor bearer/custom-token verification
│   ├── authUser.js         User bearer/custom-token verification
│   └── multer.js           Local disk upload configuration
├── models/
│   ├── appointmentModel.js Appointment schema
│   ├── doctorModel.js      Doctor schema
│   └── userModel.js        User schema
├── routes/
│   ├── adminRoute.js       `/api/admin` endpoints
│   ├── doctorRoute.js      `/api/doctor` endpoints
│   └── userRoute.js        `/api/user` endpoints
├── uploads/                Local staging directory for Multer uploads
├── server.js               Application bootstrap and listener
├── package.json            Dependencies and npm scripts
├── package-lock.json       npm dependency lockfile
├── .env                    Local environment configuration (not documented by value)
└── .gitignore              Ignores `node_modules`
```

`uploads/` is a runtime staging location; controllers pass file paths to Cloudinary. The project does not include a frontend, tests, migrations, seed files, container definitions, CI workflow, or separate documentation set. `.DS_Store` is present in the repository workspace but is not application code.

## Runtime configuration

The source reads the following environment variables. Secret values are intentionally omitted. No `.env` values are reproduced here.

| Variable | Purpose | Required for relevant functionality | Default in source | Used by |
|---|---|---:|---|---|
| `PORT` | HTTP listen port | No | `4002` | `server.js` |
| `MONGODB_URI` | MongoDB connection URI | Yes | None | `config/mongodb.js` |
| `JWT_SECRET` | Signs and verifies JWTs | Yes for token operations | None | Login controllers and auth middleware |
| `ADMIN_EMAIL` | Admin login email | Yes for admin login | None | `adminController.js` |
| `ADMIN_PASSWORD` | Admin login password | Yes for admin login | None | `adminController.js` |
| `CLOUDINARY_NAME` | Cloudinary cloud name | Yes for image uploads | None | `config/cloudinary.js` |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Yes for image uploads | None | `config/cloudinary.js` |
| `CLOUDINARY_SECRET_KEY` | Cloudinary API secret | Yes for image uploads | None | `config/cloudinary.js` |
| `RAZORPAY_KEY_ID` | Razorpay key ID | Yes for payment operations | None | `userController.js` |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret | Yes for payment operations | None | `userController.js` |
| `CURRENCY` | Currency passed to Razorpay order creation | Yes for order creation | None | `userController.js` |

`dotenv/config` is imported by the entry point, so a local `.env` file can supply values. The code does not validate configuration at startup. Set credentials in the deployment environment or a local untracked `.env`; do not commit real secrets. No example env file or documented variable formats are present.

## Local development

Prerequisites: Node.js and npm compatible with the listed dependencies, a reachable MongoDB instance, and (for corresponding features) Cloudinary and Razorpay accounts/credentials. Exact Node.js and npm versions are not declared.

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Configure the variables in the preceding table in your shell or local `.env`. A valid `MONGODB_URI` and `JWT_SECRET` are needed for normal account flows. Admin and external-service variables are required when those features are used.

3. Start the API with automatic restart during development:

   ```sh
   npm run server
   ```

   Or run the ordinary Node process:

   ```sh
   npm start
   ```

4. By default, the listener uses port `4002`. Check `GET /` for the text response `API is working`.

There are no migration or seed commands: Mongoose models are created/managed by the application, and no seed mechanism is included. No Docker startup or separate frontend startup is available in this repository. MongoDB connection failures are logged, but the server still begins listening; successful startup therefore does not establish database readiness.

## API reference

All routes are mounted on the same origin as the server. JSON endpoints generally accept `Content-Type: application/json`; upload endpoints use `multipart/form-data`. Protected user and doctor routes accept `Authorization: Bearer <JWT>` or the custom `token` / `Token` header. Admin middleware accepts a bearer token in `Authorization` only. No endpoint defines query parameters.

Response shapes below describe controller behavior; error status codes are not consistent. Unless stated, successful operations return HTTP 200. Many errors also return HTTP 200 with `{ success: false, message }`, so clients should inspect both status and body.

### Root

| Method | Endpoint | Authentication | Request | Response |
|---|---|---|---|---|
| GET | `/` | None | None | `API is working` (text) |

### Admin

| Method | Endpoint | Authentication | Request | Response |
|---|---|---|---|---|
| POST | `/api/admin/login` | None | JSON `{ "email": string, "password": string }` | Success: `{ success: true, token }`; failure: `{ success: false, message }` |
| POST | `/api/admin/add-doctor` | Admin | Multipart fields `name`, `email`, `password`, `speciality`, `degree`, `experience`, `about`, `fees`, `address` (address is parsed as JSON text); file field `image` required | `201 { success: true, message }`; validation errors or `409` duplicate email; caught errors return `500` with message |
| POST | `/api/admin/all-doctors` | Admin | No body required | `{ success: true, doctors }`, passwords excluded |
| POST | `/api/admin/change-availability` | Admin | JSON `{ "docId": string }` | `{ success: true, message: "Availability Changed" }` or `{ success: false, message }` |
| GET | `/api/admin/appointments` | Admin | None | `{ success: true, appointments }`; attempts to populate `userId` and `docId` |
| POST | `/api/admin/cancel-appointment` | Admin | JSON `{ "appointmentId": string }` | `{ success: true, message: "Appointment Cancelled" }`; caught failures use `500` |
| GET | `/api/admin/dashboard` | Admin | None | `{ success: true, dashData: { doctors, appointments, patients, latestAppointments } }`; latest list is at most five |

Admin doctor creation checks required values and image presence, email format, password length of at least eight, duplicate email, and positive parsed integer fees. Some validation responses use default HTTP 200 despite returning failure. `address` must be valid JSON text. The admin login token is generated from the concatenated configured email and password; unlike doctor/user token payloads, it is not an `{ id }` object.

### Doctor

| Method | Endpoint | Authentication | Request | Response |
|---|---|---|---|---|
| GET | `/api/doctor/list` | None | None | `{ success: true, doctors }`, password and email excluded |
| POST | `/api/doctor/login` | None | JSON `{ "email": string, "password": string }` | `{ success: true, token }` or `{ success: false, message }` |
| GET | `/api/doctor/appointments` | Doctor | None | `{ success: true, appointments }` for authenticated doctor |
| POST | `/api/doctor/complete-appointment` | Doctor | JSON `{ "appointmentId": string }` | Success message if appointment belongs to doctor; otherwise `success: false` |
| POST | `/api/doctor/cancel-appointment` | Doctor | JSON `{ "appointmentId": string }` | Success message if appointment belongs to doctor; otherwise `success: false` |
| GET | `/api/doctor/dashboard` | Doctor | None | `{ success: true, dashData: { earning, appointment, patient, latestAppointments } }` |
| GET | `/api/doctor/profile` | Doctor | None | `{ success: true, profileData }`, password excluded |
| POST | `/api/doctor/update-profile` | Doctor | JSON fields `docId` and optional `fees`, `address`, `available`, `about`, `name`, `degree` | `{ success: true, message, profileData }` |

Doctor login compares the supplied password to the stored bcrypt hash. Doctor appointment cancellation marks the appointment cancelled but does not release its slot from `doctor.slots_booked` (unlike the user/admin cancellation paths). Profile update uses the submitted `docId`; the controller does not verify that it equals the authenticated doctor ID.

### User

| Method | Endpoint | Authentication | Request | Response |
|---|---|---|---|---|
| POST | `/api/user/register` | None | JSON: required `name`, `email`, `password`; optional `phone`, `dob`, `gender`, `address` (object or JSON string). Optional image is not attached through this route because no upload middleware is configured here. | `201 { success: true, token, user }`; validation can return `400`; caught errors `500` |
| POST | `/api/user/login` | None | JSON `{ "email": string, "password": string }` | `{ success: true, token, user }`; nonexistent user or wrong password returns `400`; caught errors `500` |
| GET | `/api/user/get-profile` | User | None | `{ success: true, userData }`, password excluded; missing user returns `404` |
| POST | `/api/user/update-profile` | User | Multipart form fields `name`, `phone`, `address`, `dob`, `gender` all required; optional file field `image` | `{ success: true, message, user }`; caught errors `500` |
| POST | `/api/user/book-appointment` | User | JSON `{ "docId": string, "slotDate": string, "slotTime": string }` | `{ success: true, message: "Appointment Booked" }`; missing values `400`, unavailable doctor/slot `400`, missing doctor/user `404`, unauthenticated `401`, caught errors `500` |
| GET | `/api/user/appointments` | User | None | `{ success: true, appointments }`, sorted by stored numeric date descending |
| POST | `/api/user/cancel-appointment` | User | JSON `{ "appointmentId": string }` | `{ success: true, message }`; ownership failure returns `success: false`; caught failures `500` |
| POST | `/api/user/payment-razorpay` | User | JSON `{ "appointmentId": string }` | `{ success: true, order }`; missing/cancelled appointment returns failure; caught errors `500` |
| POST | `/api/user/verifyRazorpay` | User | JSON `{ "razorpay_order_id": string }` | Fetches order; if status is `paid`, marks appointment identified by order receipt as paid; otherwise returns `{ success: true, message: "Payment Failed" }` |

User registration requires name/email/password, validates email and minimum eight-character password, hashes with bcrypt, and creates a token. The response includes the saved Mongoose user document, which includes its password hash field; login likewise returns the user document. Treat this as a data exposure to address in a future code change. Registration does not pre-check duplicate email, so database uniqueness errors are caught as `500`.

Booking copies user and doctor data into appointment snapshots, stores the fee as `amount`, and records the requested slot on the doctor. These are separate database writes without a transaction or atomic slot reservation, so simultaneous booking requests can race. Payment order creation does not check that the authenticated user owns the requested appointment. The verification endpoint likewise does not establish ownership from the authenticated user; it trusts the fetched order receipt to identify an appointment. These behaviors are documented as implemented, not guarantees of safe payment processing.

## Data model

MongoDB collections are managed by Mongoose model names (`user`, `doctor`, and `appointment`; MongoDB may apply its normal collection-name pluralization). There are no migration files. The appointment ID fields are strings rather than Mongoose `ObjectId` references; the schema declares no `ref` relationships. No explicit indexes are declared except `unique: true` on user and doctor email fields (which requests unique indexes through Mongoose/MongoDB).

| Model | Fields and schema behavior |
|---|---|
| `user` | `name`, `email`, `password` required strings; `email` unique; optional string `image`; `address` Object default `{ line1: "", line2: "" }`; `gender` and `dob` strings default `"Not Selected"`; `phone` Number default `0`. |
| `doctor` | Required strings `name`, `email`, `password`, `image`, `speciality`, `degree`, `experience`, `about`; unique email; `available` Boolean default `true`; required numeric `fees`; required Object `address`; `date` Date default `Date.now`; `slots_booked` Object default `{}`. `minimize: false` preserves empty objects. |
| `appointment` | Required string `userId`, `docId`, `slotDate`, `slotTime`; required Object snapshots `userData` and `docData`; required numeric `amount` and numeric epoch-millisecond `date`; `cancelled`, `payment`, and `isCompleted` Booleans default `false`. |

```mermaid
erDiagram
  USER ||--o{ APPOINTMENT : "userId string (not declared ref)"
  DOCTOR ||--o{ APPOINTMENT : "docId string (not declared ref)"
  USER {
    string name
    string email UK
    string password
    object address
    string image
  }
  DOCTOR {
    string name
    string email UK
    string password
    number fees
    boolean available
    object slots_booked
  }
  APPOINTMENT {
    string userId
    string docId
    string slotDate
    string slotTime
    object userData
    object docData
    number amount
    number date
    boolean cancelled
    boolean payment
    boolean isCompleted
  }
```

Appointment records embed snapshots of user and doctor information as generic objects. Admin appointment listing calls Mongoose `populate()` on the string `userId` and `docId`, but the schemas do not declare references, so the expected population is not established by the model definitions. Dashboard “latest” lists are formed by reversing fetched arrays and slicing; they are not explicitly sorted by date at the database query layer (the user appointment list is explicitly sorted).

## Authentication and security

- User and doctor credentials are compared with bcrypt hashes. New user passwords and admin-created doctor passwords use bcrypt with a generated salt (10 rounds).
- User and doctor JWTs contain `{ id }`, are signed with `JWT_SECRET`, and have no explicit expiry option in the signing calls.
- User and doctor middleware accept bearer authorization or a custom `token` / `Token` header, verify the signature, and expose the ID as `req.user.id`.
- Admin login compares plaintext configured values and creates a JWT from concatenated email and password. Admin middleware verifies the JWT but does not check a role claim; it sets `req.adminId` from `decoded.id`, although the admin token payload is a string. Admin authentication is therefore structurally different from user/doctor authentication.
- The API applies `cors()` without an origin restriction and has no configured rate limiter, centralized validation layer, security headers middleware, or explicit request size policy in the source examined.
- Multer has no file type or size limits. Uploaded files use a timestamp plus original filename in the local `uploads` directory.
- Error messages from caught exceptions are often returned directly to clients. The register and login success responses include full user documents (including password hashes).
- Appointment cancellation and booking perform multiple writes without transactions. Payment endpoints do not verify appointment ownership and payment verification has no signature check or webhook.

These are implementation observations, not a security certification. Credentials and secret values must remain outside source control.

## Integrations and file handling

### MongoDB

Mongoose connects to `MONGODB_URI` during startup. The connection helper logs success or an error message and catches failures without rethrowing. The listener starts without awaiting the connection, and no health/readiness route checks database state.

### Cloudinary and uploads

The Cloudinary SDK is configured from environment variables. Multer stores uploads to disk in `uploads/`, creating the directory if absent when its module is loaded. User profile update and admin doctor creation send the local path to Cloudinary and persist the returned secure URL. Cloudinary upload failures are handled by each controller’s catch path. User registration does not install the upload middleware, so despite controller code checking `req.file`, the route cannot receive the optional image via Multer as currently wired. Temporary local files are not explicitly deleted after upload.

### Razorpay

A Razorpay client is created at module load using `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. The payment route creates an order with amount `appointment.amount * 100`, configured `CURRENCY`, and appointment ID as receipt. The verification route fetches an order by ID and marks the receipt appointment paid only when the returned order status is `paid`. No callback/webhook route is present.

## Scripts and testing

| Command | Actual behavior |
|---|---|
| `npm start` | Runs `node server.js`. |
| `npm run server` | Runs `nodemon server.js` for restart-on-change development. |
| `npm test` | Deliberately prints `Error: no test specified` and exits with failure. |

No test files/framework configuration, build, lint, format, migration, seed, code generation, or deploy scripts were found. Do not treat `npm test` as a test suite.

## Operations, limitations, and troubleshooting

### Existing operational behavior

- The only health-like endpoint is `GET /`, which returns a fixed text response and does not check MongoDB, Cloudinary, or Razorpay.
- Logging uses `console.log` / `console.error`; there is no structured logging, metrics, tracing, or monitoring integration in this repository.
- No Dockerfile, compose file, process-manager config, CI/CD workflow, deployment manifest, or production build step was found. Production operation therefore requires an externally managed Node.js runtime and environment configuration.
- The API has no explicit pagination, schema-level appointment references, migration history, or seed data.

### Known implementation limitations

- Admin “latest” appointment output and doctor dashboard output rely on reversing query result arrays without an explicit sort.
- Admin populate calls target string IDs without declared Mongoose references.
- User and doctor/admin cancellation paths differ: doctor cancellation does not release the booked slot.
- The admin dashboard counts all records, including cancelled appointments; the doctor earnings calculation adds amounts where an appointment is completed **or** marked paid.
- Appointment slot reservation and release can fail partway or race because updates are not transactional.
- Several handlers return failure JSON with HTTP 200, and there is no central error handler.
- Doctor profile update accepts a body `docId` without checking it against the JWT identity.
- User registration/login expose the stored password hash in the returned user document.
- Some missing-record paths dereference the absent appointment/user/doctor and fall into a generic error response.
- User registration route does not attach Multer although its controller checks `req.file`.

### Troubleshooting

| Symptom | Check |
|---|---|
| API starts but database-backed calls fail | Confirm `MONGODB_URI` is set and MongoDB is reachable. The process can listen even after a connection failure. Inspect startup logs. |
| JWT operations fail | Confirm `JWT_SECRET` is present and identical between issuing and verifying requests. Send the expected bearer token (or supported custom token header). |
| Image endpoint errors | Confirm Cloudinary variables, network access, and that multipart file field is named `image` on routes with Multer configured. Check write access to `uploads/`. |
| Admin login returns invalid credentials | Compare submitted values to `ADMIN_EMAIL` / `ADMIN_PASSWORD` in the runtime environment. |
| Razorpay calls fail | Confirm both Razorpay key variables and `CURRENCY`; inspect the controller’s returned error and server log. |
| `npm test` fails | This is expected: the manifest contains a placeholder script, not an executable test suite. |
| A “latest appointments” list looks out of order | Dashboard controllers do not sort records before reversing/slicing. |

### Potential improvements (not currently implemented)

Add startup configuration validation and a database readiness check; define explicit model references and indexes; use atomic/transactional slot reservation; enforce ownership on profile/payment operations; verify payment signatures and add a verified webhook flow; omit password hashes from all responses; configure upload limits and cleanup; standardize status codes and errors; and add automated tests and deployment/monitoring configuration.

## Contributing

No contribution guide, branch naming convention, formatter/linter configuration, or pull request policy was found. For changes, follow the existing ES module style, keep API behavior and schema changes explicit, and add appropriate tests when a test setup is introduced. The current repository has no working test command.

## License

`package.json` declares the ISC license. No separate license file was found in the repository listing.
