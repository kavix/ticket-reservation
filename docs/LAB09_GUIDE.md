# Lab Sheet 09 — Full-Stack Ticket Reservation System (TicketHub)

## 1. Overview of Lab 09 Changes

Lab 09 extends the Lab 08 Spring Boot + MongoDB + JWT API into a full-stack application with a responsive single-page Web UI served directly by Spring Boot, full CRUD endpoints, local-network mobile access, and public HTTPS tunneling via `ngrok`.

### New & Modified Files
| Location | File | Change / Purpose |
| :--- | :--- | :--- |
| `resources/static/` | `index.html` | Single-page responsive HTML UI with mobile viewport meta tag |
| `resources/static/assets/` | `styles.css` | Mobile-first responsive styles and dark mode |
| `resources/static/assets/` | `app.js` | Fetch API client, login/register, events, bookings, admin, JWT inspector |
| `resources/` | `application.properties` | `server.address=0.0.0.0`, `server.forward-headers-strategy=framework`, env-var overrides (`MONGODB_URI`, `JWT_SECRET`) |
| `security/` | `SecurityConfig.java` | Public static UI routes (`/`, `/index.html`, `/assets/**`) and CORS configuration |
| `dto/` | `UserUpdateRequest.java` | Request body for `PUT /api/admin/users/{id}` |
| `dto/` | `ReservationUpdateRequest.java` | Request body for `PUT /api/reservations/{id}` |
| `service/` | `AuthService.java` | Added `updateUser()` and `deleteUser()` with safety checks (no self-delete, no delete if confirmed reservations exist) |
| `service/` | `ReservationService.java` | Added `updateReservation()` to atomically reserve/release seats |
| `controller/` | `AdminController.java` | Added `PUT /api/admin/users/{id}` and `DELETE /api/admin/users/{id}` |
| `controller/` | `ReservationController.java` | Added `PUT /api/reservations/{id}` |
| `repository/` | `ReservationRepository.java` | Added `existsByCustomerUsernameAndStatus()` |

---

## 2. Key Questions & Answers

### Why is it safe to make `/assets/**` public, but not `/api/events`?
- `/assets/**` (and `/`, `/index.html`) only contain static frontend code (HTML, CSS, JavaScript) that the browser must download *before* the user can see the login form and authenticate. They contain no sensitive data or user/event records.
- `/api/events` returns application data from MongoDB. Keeping it protected behind `JwtAuthenticationFilter` ensures only authenticated users with a valid JWT can query events.

### Why does the server reject a tampered JWT?
- A JWT consists of `Header.Payload.Signature`. The signature is computed using HMAC-SHA384 (`HS384`) over `Header.Payload` with the server's secret key (`app.jwt.secret`).
- If any character in the payload is modified (e.g. changing `role` from `CUSTOMER` to `ADMIN`), the recomputed signature on the server no longer matches the signature in the token, so `JwtService` / `JwtAuthenticationFilter` rejects it with `401 Unauthorized`.

---

## 3. Running the Application

### Prerequisites
- MongoDB running on `localhost:27017`
- Java 17+ and Maven

### Start Locally
```bash
mvn spring-boot:run
```
Open `http://localhost:8080` in your browser.

### Mobile Access over Local Wi-Fi (LAN IP)
1. Ensure your computer and phone are on the same Wi-Fi network.
2. Find your computer's IPv4 address (`ifconfig` on macOS/Linux, `ipconfig` on Windows).
3. Open `http://<YOUR_IP>:8080` on your phone's browser.

### Public Access with ngrok
1. Keep Spring Boot running on port `8080`.
2. In a second terminal, run:
   ```bash
   ngrok http 8080
   ```
3. Open the `https://....ngrok-free.app` forwarding URL on your phone (even on mobile data).
4. Inspect requests at `http://127.0.0.1:4040` to observe `X-Forwarded-For` and `X-Forwarded-Proto` headers.

---

## 4. Production Hardening Checklist
- **Secrets**: Override `JWT_SECRET` and `MONGODB_URI` via environment variables instead of using default values.
- **Default Passwords**: Change or remove seeded demo account passwords before public deployment.
- **CORS**: Restrict `allowedOriginPatterns` in `SecurityConfig.java` to your specific frontend domain if serving UI from a separate origin.
- **HTTPS**: Always terminate TLS/HTTPS in front of the app (as `ngrok` or a reverse proxy does) so Bearer tokens are never sent in plaintext.
